import type { PoolClient } from "pg";
import { z } from "zod";
import type { AgentRun } from "./agent";
import { ApiError } from "./api-error";
import { pool, withTransaction } from "./db";
import { listOrders, type Order } from "./orders";
import { compareSuppliers } from "./stock";

// What the agent may send. It names ids and writes text. It never sends numbers:
// the backend computes every quantity and cost itself. Unknown keys are dropped.
const proposalInput = z.object({
  ingredientId: z.uuid(),
  type: z.enum(["out_of_stock", "price_increase", "low_stock"]),
  summary: z.string().trim().min(1).max(1_000),
  options: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("order"), supplierId: z.uuid() }),
        z.object({ type: z.literal("substitute"), ingredientId: z.uuid() }),
        z.object({ type: z.literal("menu_change") }),
      ]).and(
        z.object({ explanation: z.string().trim().min(1).max(1_000), isRecommended: z.boolean() }),
      ),
    )
    .min(1)
    .max(5)
    .refine((options) => options.filter((option) => option.isRecommended).length <= 1),
});

export type ProposalInput = {
  ingredientId: string;
  type: "out_of_stock" | "price_increase" | "low_stock";
  summary: string;
  options: {
    type: "order" | "substitute" | "menu_change";
    supplierId?: string;
    ingredientId?: string;
    explanation: string;
    isRecommended: boolean;
  }[];
};

export type ProposalSummary = {
  id: string;
  type: string;
  ingredientId: string;
  ingredientName: string;
  summary: string;
  createdAt: string;
};

export type ProposalDetail = ProposalSummary & {
  supplierMessage: string | null;
  options: {
    id: string;
    type: string;
    supplierId: string | null;
    ingredientId: string | null;
    orderQty: number | null;
    expectedWasteQty: number | null;
    totalCost: number | null;
    explanation: string;
    isRecommended: boolean;
    orders: Order[];
  }[];
};

// Saves the agent's proposal with its options, in one transaction.
export async function createProposal(run: AgentRun, input: ProposalInput) {
  const parsed = proposalInput.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "INVALID_INPUT", "Usulan tidak valid.");
  if (run.proposalId) {
    throw new ApiError(400, "INVALID_INPUT", "Usulan untuk pesan ini sudah dibuat.");
  }
  const { ingredientId, type, summary, options } = parsed.data;
  const { cafeId } = run;

  // Only the supplier that ran out is left out: the agent picks from all the others.
  await mustExist("ingredients", ingredientId, cafeId);
  const offers = await compareSuppliers(cafeId, {
    ingredientId,
    excludeSupplierId: run.excludeSupplierId ?? undefined,
  });
  // Without knowing who ran out, the cheapest offer may be that supplier's.
  const mustRecommendCheapest = type !== "out_of_stock" || run.excludeSupplierId !== null;

  const proposalId = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO proposals (cafe_id, ingredient_id, type, supplier_message, summary)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [cafeId, ingredientId, type, run.supplierMessage, summary],
    );
    const id: string = rows[0].id;

    for (const option of options) {
      let numbers = { supplierId: null as string | null, orderQty: null as number | null,
        wasteQty: null as number | null, totalCost: null as number | null };
      let substituteId: string | null = null;

      if (option.type === "order") {
        await mustExist("suppliers", option.supplierId, cafeId, db);
        if (option.supplierId.toLowerCase() === run.excludeSupplierId) {
          throw new ApiError(400, "INVALID_INPUT", "Pemasok ini sedang kehabisan stok. Pilih pemasok lain.");
        }
        const offer = offers.find((item) => item.supplierId === option.supplierId);
        if (!offer) {
          throw new ApiError(400, "INVALID_INPUT", "Biaya dari pemasok ini tidak bisa dihitung.");
        }
        // Offers are sorted by cost per usable unit. The owner can still pick any option.
        const [best] = offers;
        if (option.isRecommended && mustRecommendCheapest && offer.costPerUnit > best.costPerUnit) {
          throw new ApiError(
            400,
            "INVALID_INPUT",
            `Rekomendasi ini bukan yang termurah untuk bahan ini. Rekomendasikan ${best.supplierName} (supplierId ${best.supplierId}): ${best.packs} pak, total Rp${best.totalCost.toLocaleString("id-ID")}.`,
          );
        }
        numbers = { supplierId: offer.supplierId, orderQty: offer.orderQty,
          wasteQty: offer.wasteQty, totalCost: offer.totalCost };
      } else if (option.type === "substitute") {
        await mustExist("ingredients", option.ingredientId, cafeId, db);
        substituteId = option.ingredientId;
      }

      await db.query(
        `INSERT INTO proposal_options (proposal_id, type, supplier_id, ingredient_id, order_qty,
           expected_waste_qty, total_cost, explanation, is_recommended)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [id, option.type, numbers.supplierId, substituteId, numbers.orderQty, numbers.wasteQty,
          numbers.totalCost, option.explanation, option.isRecommended],
      );
    }

    // Tool calls logged before the proposal existed now point at it too.
    await db.query(
      "UPDATE agent_logs SET proposal_id = $1 WHERE cafe_id = $2 AND detail->>'runId' = $3",
      [id, cafeId, run.runId],
    );
    return id;
  });
  run.proposalId = proposalId;

  const saved = await getProposal(cafeId, proposalId);
  return {
    proposalId,
    options: saved.options.map(({ id, type, isRecommended }) => ({ id, type, isRecommended })),
  };
}

const summaryColumns = `p.id, p.type, p.ingredient_id, i.name AS ingredient_name, p.summary,
  p.created_at, p.supplier_message`;

export async function listProposals(cafeId: string): Promise<ProposalSummary[]> {
  const { rows } = await pool.query(
    `SELECT ${summaryColumns} FROM proposals p JOIN ingredients i ON i.id = p.ingredient_id
     WHERE p.cafe_id = $1 ORDER BY p.created_at DESC`,
    [cafeId],
  );
  return rows.map(toSummary);
}

export async function getProposal(cafeId: string, proposalId: string): Promise<ProposalDetail> {
  const { rows } = await pool.query(
    `SELECT ${summaryColumns} FROM proposals p JOIN ingredients i ON i.id = p.ingredient_id
     WHERE p.cafe_id = $1 AND p.id = $2`,
    [cafeId, proposalId],
  );
  if (!rows[0]) throw new ApiError(404, "NOT_FOUND", "Usulan tidak ditemukan.");

  // The recommended option first, then the cheapest.
  const options = await pool.query(
    `SELECT * FROM proposal_options WHERE proposal_id = $1
     ORDER BY is_recommended DESC, total_cost NULLS LAST, type`,
    [proposalId],
  );
  const orders = await listOrders(cafeId, options.rows.map((option) => option.id));

  return {
    ...toSummary(rows[0]),
    supplierMessage: rows[0].supplier_message,
    options: options.rows.map((option) => ({
      id: option.id,
      type: option.type,
      supplierId: option.supplier_id,
      ingredientId: option.ingredient_id,
      orderQty: option.order_qty,
      expectedWasteQty: option.expected_waste_qty,
      totalCost: option.total_cost,
      explanation: option.explanation,
      isRecommended: option.is_recommended,
      orders: orders.filter((order) => order.proposalOptionId === option.id),
    })),
  };
}

function toSummary(row: Record<string, never>): ProposalSummary {
  return {
    id: row.id,
    type: row.type,
    ingredientId: row.ingredient_id,
    ingredientName: row.ingredient_name,
    summary: row.summary,
    createdAt: (row.created_at as Date).toISOString(),
  };
}

// Ids from the model must belong to the run's cafe.
async function mustExist(
  table: "ingredients" | "suppliers",
  id: string,
  cafeId: string,
  db: PoolClient | typeof pool = pool,
) {
  const { rowCount } = await db.query(`SELECT 1 FROM ${table} WHERE id = $1 AND cafe_id = $2`, [
    id,
    cafeId,
  ]);
  if (!rowCount) throw new ApiError(404, "NOT_FOUND", "Data tidak ditemukan.");
}

import { z } from "zod";
import type { Access } from "./api";
import { ApiError } from "./api-error";
import { pool, withTransaction } from "./db";

// DeepSeek is paid and the app is public. Agreed default, until Fabian and Salman
// settle the numbers: runs in the last 24 hours.
export const AGENT_RUNS_PER_CAFE = 20;
// For accounts younger than a day, so a few new accounts cannot use up the total.
export const AGENT_RUNS_NEW_ACCOUNT = 5;
export const AGENT_RUNS_TOTAL = 300;

// One handling of one supplier message. The route builds it from the session and
// the request, never from the model, and passes it to every agent function.
export type AgentRun = {
  runId: string;
  cafeId: string;
  supplierMessage: string;
  sourceOrderId: string | null;
  // The supplier that ran out. compare_suppliers and create_proposal always leave it out.
  excludeSupplierId: string | null;
  proposalId?: string;
};

const runInput = z.object({
  supplierMessage: z.string().trim().min(1).max(2_000),
  sourceOrderId: z.uuid().optional(),
  // Lower case, as Postgres returns ids, so a plain comparison is enough.
  excludeSupplierId: z.uuid().toLowerCase().optional(),
});

// Checks the usage limit and records the start of a run. The supplier message is
// stored as text only: it is data, never an instruction. Without excludeSupplierId,
// the supplier of an out-of-stock source order is excluded.
export async function startAgentRun(
  { userId, cafeId }: Access,
  input: { supplierMessage: string; sourceOrderId?: string; excludeSupplierId?: string },
): Promise<AgentRun> {
  const parsed = runInput.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "INVALID_INPUT", "Pesan pemasok tidak valid.");
  const { supplierMessage, sourceOrderId = null } = parsed.data;
  let excludeSupplierId = parsed.data.excludeSupplierId ?? null;
  const runId = crypto.randomUUID();

  await withTransaction(async (db) => {
    // One run starts at a time, so two requests cannot both take the last slot.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('agent_run'))");
    const { rows } = await db.query(
      `SELECT count(*) FILTER (WHERE cafe_id = $1)::int AS cafe, count(*)::int AS total,
              (SELECT "createdAt" > now() - interval '24 hours' FROM "user" WHERE id = $2) AS is_new
       FROM agent_logs WHERE action = 'agent_run' AND created_at > now() - interval '24 hours'`,
      [cafeId, userId],
    );
    const cafeLimit = rows[0].is_new ? AGENT_RUNS_NEW_ACCOUNT : AGENT_RUNS_PER_CAFE;
    if (rows[0].cafe >= cafeLimit || rows[0].total >= AGENT_RUNS_TOTAL) {
      throw new ApiError(429, "AGENT_LIMIT", "Batas pemakaian AI hari ini sudah tercapai.");
    }

    if (sourceOrderId) {
      const order = await db.query(
        "SELECT supplier_id, status FROM purchase_orders WHERE id = $1 AND cafe_id = $2",
        [sourceOrderId, cafeId],
      );
      if (!order.rowCount) throw new ApiError(404, "NOT_FOUND", "Pesanan tidak ditemukan.");
      if (order.rows[0].status === "out_of_stock") excludeSupplierId ??= order.rows[0].supplier_id;
    }

    await db.query(
      `INSERT INTO agent_logs (cafe_id, purchase_order_id, actor, action, detail)
       VALUES ($1, $2, 'agent', 'agent_run', $3)`,
      [cafeId, sourceOrderId, { runId, sourceOrderId }],
    );
  });
  return { runId, cafeId, supplierMessage, sourceOrderId, excludeSupplierId };
}

// Wraps one agent tool call: runs it, then logs the input and whether it worked.
// A failure is logged and then thrown again, so the agent sees the error.
export async function logTool<T>(
  run: AgentRun,
  action: string,
  input: unknown,
  call: () => Promise<T>,
): Promise<T> {
  const write = (outcome: object) =>
    pool.query(
      `INSERT INTO agent_logs (cafe_id, proposal_id, actor, action, detail)
       VALUES ($1, $2, 'agent', $3, $4)`,
      [run.cafeId, run.proposalId ?? null, action, { runId: run.runId, input, ...outcome }],
    );
  try {
    const result = await call();
    await write({ ok: true });
    return result;
  } catch (error) {
    await write({ error: error instanceof ApiError ? error.code : "INTERNAL" });
    throw error;
  }
}

export type AgentLog = {
  id: string;
  actor: string;
  action: string;
  detail: Record<string, unknown>;
  proposalId: string | null;
  purchaseOrderId: string | null;
  createdAt: string;
};

export async function listLogs(cafeId: string, proposalId?: string): Promise<AgentLog[]> {
  const { rows } = await pool.query(
    `SELECT id, actor, action, detail, proposal_id, purchase_order_id, created_at
     FROM agent_logs WHERE cafe_id = $1 AND ($2::uuid IS NULL OR proposal_id = $2)
     ORDER BY id DESC LIMIT 100`,
    [cafeId, proposalId ?? null],
  );
  return rows.map((row) => ({
    id: row.id,
    actor: row.actor,
    action: row.action,
    detail: row.detail,
    proposalId: row.proposal_id,
    purchaseOrderId: row.purchase_order_id,
    createdAt: row.created_at.toISOString(),
  }));
}

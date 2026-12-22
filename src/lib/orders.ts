import type { PoolClient } from "pg";
import { z } from "zod";
import type { Access } from "./api";
import { ApiError } from "./api-error";
import { pool, withTransaction } from "./db";

export type Order = {
  id: string;
  supplierId: string;
  supplierName: string;
  proposalOptionId: string | null;
  replacesOrderId: string | null;
  status: string;
  version: number;
  shippingCost: number;
  note: string | null;
  items: {
    ingredientId: string;
    name: string;
    uom: string;
    packSize: number;
    packs: number;
    pricePerPack: number;
  }[];
  totalCost: number;
  approvedAt: string | null;
  sentAt: string | null;
};

// Request bodies, shared by the route handlers.
export const versionBody = z.object({ version: z.int().positive() });
export const editBody = versionBody
  .extend({
    note: z.string().trim().max(500).nullable().optional(),
    items: z
      .array(z.object({ ingredientId: z.uuid(), packs: z.int().min(1).max(10_000) }))
      .min(1)
      .refine((items) => new Set(items.map((item) => item.ingredientId)).size === items.length)
      .optional(),
  })
  .refine((body) => body.note !== undefined || body.items !== undefined);

const orderQuery = `
  SELECT o.id, o.supplier_id, s.name AS supplier_name, o.proposal_option_id,
         o.replaces_order_id, o.status, o.version, o.shipping_cost, o.note,
         o.approved_at, o.sent_at, coalesce(x.items, '[]') AS items,
         o.shipping_cost + coalesce(x.subtotal, 0) AS total_cost
  FROM purchase_orders o
  JOIN suppliers s ON s.id = o.supplier_id
  LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
             'ingredientId', i.ingredient_id, 'name', g.name, 'uom', g.uom,
             'packSize', i.pack_size, 'packs', i.packs, 'pricePerPack', i.price_per_pack
           ) ORDER BY g.name) AS items,
           sum(i.packs::float8 * i.price_per_pack) AS subtotal
    FROM purchase_order_items i JOIN ingredients g ON g.id = i.ingredient_id
    WHERE i.purchase_order_id = o.id
  ) x ON true
  WHERE o.cafe_id = $1 AND ($2::uuid IS NULL OR o.id = $2)
  ORDER BY o.created_at DESC`;

export async function listOrders(cafeId: string): Promise<Order[]> {
  const { rows } = await pool.query(orderQuery, [cafeId, null]);
  return rows.map(toOrder);
}

export async function getOrder(cafeId: string, orderId: string): Promise<Order> {
  const { rows } = await pool.query(orderQuery, [cafeId, orderId]);
  if (!rows[0]) throw notFound();
  return toOrder(rows[0]);
}

export async function approveOrder({ cafeId, userId }: Access, orderId: string, version: number) {
  await withTransaction(async (db) => {
    await lockOrder(db, cafeId, orderId, version, ["draft"]);
    // The version the owner saw is part of the condition, so an order that
    // changed in the meantime is never approved.
    await db.query(
      `UPDATE purchase_orders SET status = 'approved', approved_by = $3
       WHERE id = $1 AND cafe_id = $2 AND version = $4`,
      [orderId, cafeId, userId, version],
    );
    await log(db, cafeId, orderId, "approve_order", { version });
  });
  return getOrder(cafeId, orderId);
}

export async function rejectOrder({ cafeId }: Access, orderId: string, version: number) {
  return changeStatus(cafeId, orderId, version, ["draft", "approved"], "rejected", "reject_order");
}

// The supplier said a sent order cannot be filled.
export async function markOutOfStock({ cafeId }: Access, orderId: string, version: number) {
  return changeStatus(cafeId, orderId, version, ["sent"], "out_of_stock", "mark_out_of_stock");
}

// Marks the order as sent and returns a WhatsApp link with the message filled in.
// The owner still presses send in WhatsApp; the app never messages the supplier.
export async function sendOrder({ cafeId }: Access, orderId: string, version: number) {
  const whatsappUrl = await withTransaction(async (db) => {
    const order = await lockOrder(db, cafeId, orderId, version, ["approved"]);
    await db.query(
      "UPDATE purchase_orders SET status = 'sent' WHERE id = $1 AND cafe_id = $2 AND version = $3",
      [orderId, cafeId, version],
    );
    await log(db, cafeId, orderId, "send_order", { version });

    if (order.replaces_order_id) {
      const replaced = await db.query(
        `UPDATE purchase_orders SET status = 'replaced'
         WHERE id = $1 AND cafe_id = $2 AND status = 'out_of_stock' RETURNING id`,
        [order.replaces_order_id, cafeId],
      );
      if (replaced.rowCount) {
        await log(db, cafeId, order.replaces_order_id, "replace_order", { replacedBy: orderId });
      }
    }
    return whatsappLink(db, cafeId, orderId);
  });
  return { order: await getOrder(cafeId, orderId), whatsappUrl };
}

// Only packs and the note can change. Price and supplier stay as approved, and
// any change sends the order back to draft (the database does that part).
export async function editOrder(
  { cafeId }: Access,
  orderId: string,
  input: z.infer<typeof editBody>,
) {
  await withTransaction(async (db) => {
    await lockOrder(db, cafeId, orderId, input.version, ["draft", "approved"]);
    let changed = 0;

    if (input.items) {
      const { rows } = await db.query(
        "SELECT ingredient_id FROM purchase_order_items WHERE purchase_order_id = $1",
        [orderId],
      );
      const inOrder = new Set(rows.map((row) => row.ingredient_id));
      if (!input.items.every((item) => inOrder.has(item.ingredientId))) {
        throw new ApiError(400, "INVALID_INPUT", "Bahan itu tidak ada di pesanan ini.");
      }
      for (const item of input.items) {
        const result = await db.query(
          `UPDATE purchase_order_items SET packs = $3
           WHERE purchase_order_id = $1 AND ingredient_id = $2 AND packs <> $3`,
          [orderId, item.ingredientId, item.packs],
        );
        changed += result.rowCount ?? 0;
      }
    }
    if (input.note !== undefined) {
      const result = await db.query(
        `UPDATE purchase_orders SET note = $3
         WHERE id = $1 AND cafe_id = $2 AND note IS DISTINCT FROM $3`,
        [orderId, cafeId, input.note || null],
      );
      changed += result.rowCount ?? 0;
    }
    if (changed) {
      await log(db, cafeId, orderId, "edit_order", { note: input.note, items: input.items });
    }
  });
  return getOrder(cafeId, orderId);
}

async function changeStatus(
  cafeId: string,
  orderId: string,
  version: number,
  from: string[],
  to: string,
  action: string,
) {
  await withTransaction(async (db) => {
    await lockOrder(db, cafeId, orderId, version, from);
    await db.query(
      "UPDATE purchase_orders SET status = $3 WHERE id = $1 AND cafe_id = $2 AND version = $4",
      [orderId, cafeId, to, version],
    );
    await log(db, cafeId, orderId, action, { version });
  });
  return getOrder(cafeId, orderId);
}

// Locks the order until the transaction ends, so two clicks at once are handled
// one after the other: the second sees the first one's result and gets a 409.
async function lockOrder(
  db: PoolClient,
  cafeId: string,
  orderId: string,
  version: number,
  from: string[],
) {
  const { rows } = await db.query(
    `SELECT status, version, replaces_order_id FROM purchase_orders
     WHERE id = $1 AND cafe_id = $2 FOR UPDATE`,
    [orderId, cafeId],
  );
  const order = rows[0];
  if (!order) throw notFound();
  if (order.version !== version) {
    throw new ApiError(409, "ORDER_CHANGED", "Pesanan sudah berubah, cek lagi.");
  }
  if (!from.includes(order.status)) {
    throw new ApiError(409, "ORDER_STATUS_INVALID", "Status pesanan tidak memungkinkan aksi ini.");
  }
  return order;
}

async function log(db: PoolClient, cafeId: string, orderId: string, action: string, detail: object) {
  await db.query(
    `INSERT INTO agent_logs (cafe_id, purchase_order_id, actor, action, detail)
     VALUES ($1, $2, 'owner', $3, $4)`,
    [cafeId, orderId, action, detail],
  );
}

async function whatsappLink(db: PoolClient, cafeId: string, orderId: string) {
  const { rows } = await db.query(
    `SELECT s.name AS supplier, s.phone, c.name AS cafe
     FROM purchase_orders o
     JOIN suppliers s ON s.id = o.supplier_id
     JOIN cafes c ON c.id = o.cafe_id
     WHERE o.id = $1 AND o.cafe_id = $2`,
    [orderId, cafeId],
  );
  const { supplier, phone, cafe } = rows[0];
  const order = await getOrderWith(db, cafeId, orderId);
  const number = (value: number) => new Intl.NumberFormat("id-ID").format(value);
  const text = [
    `Halo ${supplier}, kami dari ${cafe} ingin memesan:`,
    ...order.items.map(
      (item) => `- ${item.name} ${number(item.packs)} x ${number(item.packSize)} ${item.uom}`,
    ),
    `Total Rp${number(order.totalCost)}, termasuk ongkir Rp${number(order.shippingCost)}.`,
    "Mohon konfirmasi ketersediaannya. Terima kasih.",
  ].join("\n");
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

// Reads the order through the transaction's own connection.
async function getOrderWith(db: PoolClient, cafeId: string, orderId: string) {
  const { rows } = await db.query(orderQuery, [cafeId, orderId]);
  return toOrder(rows[0]);
}

function toOrder(row: Record<string, never>): Order {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    proposalOptionId: row.proposal_option_id,
    replacesOrderId: row.replaces_order_id,
    status: row.status,
    version: row.version,
    shippingCost: row.shipping_cost,
    note: row.note,
    items: row.items,
    totalCost: row.total_cost,
    approvedAt: (row.approved_at as Date | null)?.toISOString() ?? null,
    sentAt: (row.sent_at as Date | null)?.toISOString() ?? null,
  };
}

function notFound() {
  return new ApiError(404, "NOT_FOUND", "Pesanan tidak ditemukan.");
}

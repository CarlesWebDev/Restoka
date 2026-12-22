import type { PoolClient } from "pg";
import { ApiError } from "./api-error";
import { pool, withTransaction } from "./db";
import * as demo from "./demo-data";

export type Cafe = { id: string; name: string; isDemo: boolean };

// Returns the user's cafe and creates it on first use: a demo for a guest, an
// empty one for anyone else. This is not done at sign-up, because a new Google
// user must have no cafe yet for a guest's cafe to move to them (see auth.ts).
export async function ensureCafe(user: {
  id: string;
  isAnonymous?: boolean | null;
}): Promise<string> {
  const { rows } = await pool.query("SELECT id FROM cafes WHERE user_id = $1", [user.id]);
  if (rows[0]) return rows[0].id;
  if (user.isAnonymous) return createDemoCafe(user.id);
  return withTransaction(async (db) => (await insertCafe(db, user.id, "Kafe Saya", false)).id);
}

export async function createDemoCafe(userId: string): Promise<string> {
  return withTransaction(async (db) => {
    const cafe = await insertCafe(db, userId, demo.DEMO_CAFE_NAME, true);
    if (cafe.isNew) await seedDemoData(db, cafe.id, userId);
    return cafe.id;
  });
}

// A page can send several first requests at once. user_id is unique, so the later
// ones wait here for the first to commit, insert nothing, and read its cafe.
async function insertCafe(db: PoolClient, userId: string, name: string, isDemo: boolean) {
  const created = await db.query(
    `INSERT INTO cafes (user_id, name, is_demo) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO NOTHING RETURNING id`,
    [userId, name, isDemo],
  );
  if (created.rows[0]) return { id: created.rows[0].id as string, isNew: true };
  const existing = await db.query("SELECT id FROM cafes WHERE user_id = $1", [userId]);
  return { id: existing.rows[0].id as string, isNew: false };
}

// Puts the demo data back.
export async function resetDemoCafe(userId: string): Promise<Cafe> {
  return withTransaction(async (db) => {
    const cafeId = await clearDemoCafe(db, userId);
    await db.query("UPDATE cafes SET name = $2 WHERE id = $1", [cafeId, demo.DEMO_CAFE_NAME]);
    await seedDemoData(db, cafeId, userId);
    return { id: cafeId, name: demo.DEMO_CAFE_NAME, isDemo: true };
  });
}

// Deletes the demo data. The cafe row stays, and so do the agent_run logs: the AI
// usage limit counts them, so a reset must not refill the limit.
async function clearDemoCafe(db: PoolClient, userId: string): Promise<string> {
  const { rows } = await db.query("SELECT id, is_demo FROM cafes WHERE user_id = $1 FOR UPDATE", [
    userId,
  ]);
  if (!rows[0]) throw new ApiError(404, "NOT_FOUND", "Data tidak ditemukan.");
  if (!rows[0].is_demo) throw new ApiError(409, "NOT_DEMO", "Ini bukan kafe demo.");
  const cafeId: string = rows[0].id;

  await db.query("DELETE FROM agent_logs WHERE cafe_id = $1 AND action <> 'agent_run'", [cafeId]);
  await db.query(
    "UPDATE agent_logs SET proposal_id = NULL, purchase_order_id = NULL WHERE cafe_id = $1",
    [cafeId],
  );
  // Sales, recipes, prices, substitutes, options, and order items cascade.
  for (const table of ["purchase_orders", "proposals", "menu_items", "suppliers", "ingredients"]) {
    await db.query(`DELETE FROM ${table} WHERE cafe_id = $1`, [cafeId]);
  }
  return cafeId;
}

// Runs inside the caller's transaction, so a failure leaves nothing behind.
// Each list goes in as one JSON parameter: one query per table.
export async function seedDemoData(db: PoolClient, cafeId: string, userId: string) {
  await db.query(
    `INSERT INTO ingredients (cafe_id, name, uom, stock_qty, lead_time_days, shelf_life_days)
     SELECT $1, d.* FROM jsonb_to_recordset($2)
       AS d(name text, uom text, stock_qty int, lead_time_days int, shelf_life_days int)`,
    [cafeId, JSON.stringify(demo.ingredients)],
  );
  await db.query(
    `INSERT INTO ingredient_substitutes (ingredient_id, substitute_id, ratio_percent, note)
     SELECT i.id, s.id, d.ratio_percent, d.note
     FROM jsonb_to_recordset($2)
       AS d(ingredient text, substitute text, ratio_percent int, note text)
     JOIN ingredients i ON i.cafe_id = $1 AND i.name = d.ingredient
     JOIN ingredients s ON s.cafe_id = $1 AND s.name = d.substitute`,
    [cafeId, JSON.stringify(demo.substitutes)],
  );
  await db.query(
    `INSERT INTO suppliers (cafe_id, name, phone, shipping_cost)
     SELECT $1, d.* FROM jsonb_to_recordset($2) AS d(name text, phone text, shipping_cost int)`,
    [cafeId, JSON.stringify(demo.suppliers)],
  );
  await db.query(
    `INSERT INTO supplier_prices
       (cafe_id, supplier_id, ingredient_id, pack_size, price_per_pack, min_order_packs)
     SELECT $1, s.id, i.id, d.pack_size, d.price_per_pack, d.min_order_packs
     FROM jsonb_to_recordset($2) AS d(supplier text, ingredient text, pack_size int,
       price_per_pack int, min_order_packs int)
     JOIN suppliers s ON s.cafe_id = $1 AND s.name = d.supplier
     JOIN ingredients i ON i.cafe_id = $1 AND i.name = d.ingredient`,
    [cafeId, JSON.stringify(demo.prices)],
  );
  await db.query(
    `INSERT INTO menu_items (cafe_id, name, price)
     SELECT $1, d.name, d.price FROM jsonb_to_recordset($2) AS d(name text, price int)`,
    [cafeId, JSON.stringify(demo.menuItems)],
  );
  await db.query(
    `INSERT INTO recipe_items (menu_item_id, ingredient_id, qty_per_serving)
     SELECT m.id, i.id, d.qty_per_serving
     FROM jsonb_to_recordset($2) AS d(menu text, ingredient text, qty_per_serving int)
     JOIN menu_items m ON m.cafe_id = $1 AND m.name = d.menu
     JOIN ingredients i ON i.cafe_id = $1 AND i.name = d.ingredient`,
    [cafeId, JSON.stringify(demo.recipes)],
  );
  // 14 days ending today in Indonesia. The server clock is UTC.
  await db.query(
    `INSERT INTO daily_sales (cafe_id, menu_item_id, sale_date, servings)
     SELECT $1, m.id, (now() AT TIME ZONE 'Asia/Jakarta')::date - day,
            d.servings + ($3::int[])[day % 7 + 1]
     FROM jsonb_to_recordset($2) AS d(name text, servings int)
     JOIN menu_items m ON m.cafe_id = $1 AND m.name = d.name
     CROSS JOIN generate_series(0, 13) AS day`,
    [cafeId, JSON.stringify(demo.menuItems), demo.dailyVariation],
  );
  await seedSentOrder(db, cafeId, userId);
}

// The schema makes every order start as a draft, so this one takes the same steps
// as a real order: draft, approved, sent.
async function seedSentOrder(db: PoolClient, cafeId: string, userId: string) {
  const { supplier, ingredient, packs } = demo.sentOrder;
  const { rows } = await db.query(
    `INSERT INTO purchase_orders (cafe_id, supplier_id, shipping_cost)
     SELECT cafe_id, id, shipping_cost FROM suppliers WHERE cafe_id = $1 AND name = $2
     RETURNING id, supplier_id`,
    [cafeId, supplier],
  );
  const order = rows[0];
  await db.query(
    `INSERT INTO purchase_order_items
       (purchase_order_id, ingredient_id, pack_size, packs, price_per_pack)
     SELECT $1, p.ingredient_id, p.pack_size, $4, p.price_per_pack
     FROM supplier_prices p JOIN ingredients i ON i.id = p.ingredient_id
     WHERE p.supplier_id = $2 AND i.name = $3`,
    [order.id, order.supplier_id, ingredient, packs],
  );
  await db.query("UPDATE purchase_orders SET status = 'approved', approved_by = $2 WHERE id = $1", [
    order.id,
    userId,
  ]);
  await db.query("UPDATE purchase_orders SET status = 'sent' WHERE id = $1", [order.id]);
}

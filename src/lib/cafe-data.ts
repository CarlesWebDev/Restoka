import type { PoolClient } from "pg";
import { z } from "zod";
import { ApiError, checkName } from "./api-error";
import { pool, withTransaction } from "./db";

// What the owner types into the data input forms. Every write is one transaction.

const name = z.string().trim().min(1).max(100);
// The upper limit keeps a value inside a Postgres integer.
const int = (min: number, max = 1_000_000_000) => z.int().min(min).max(max);
const atLeastOne = (value: object) => Object.keys(value).length > 0;

// Accepts 0812-3456-7890 or +62 812 3456 7890. Stores 62 and digits, which wa.me needs.
const phone = z
  .string()
  .regex(/^[0-9+\-\s().]+$/)
  .transform((value) => value.replace(/\D/g, "").replace(/^0/, "62"))
  .pipe(z.string().regex(/^62[0-9]{8,13}$/));

// z.iso.date() checks the shape; the round trip rejects dates like 30 February.
const date = z.iso.date().refine((value) => new Date(value).toISOString().startsWith(value));

const uniqueBy = <T>(key: keyof T) => (items: T[]) =>
  new Set(items.map((item) => item[key])).size === items.length;

export const cafeBody = z.object({ name });

const ingredientFields = {
  name,
  stockQty: int(0),
  leadTimeDays: int(0, 365),
  shelfLifeDays: int(1, 3_650),
};
export const newIngredientBody = z.object({ ...ingredientFields, uom: z.string() });
export const ingredientChangesBody = z.object(ingredientFields).partial().refine(atLeastOne);
export type IngredientChanges = z.infer<typeof ingredientChangesBody>;

const supplierFields = { name, phone, shippingCost: int(0) };
export const newSupplierBody = z.object(supplierFields);
export const supplierChangesBody = z.object(supplierFields).partial().refine(atLeastOne);

export const priceBody = z.object({
  ingredientId: z.uuid(),
  packSize: int(1),
  pricePerPack: int(1),
  minOrderPacks: int(1, 10_000),
});

const recipe = z
  .array(z.object({ ingredientId: z.uuid(), qtyPerServing: int(1, 1_000_000) }))
  .max(50)
  .refine(uniqueBy("ingredientId"));
const menuItemFields = { name, price: int(0), recipe };
export const newMenuItemBody = z.object(menuItemFields);
export const menuItemChangesBody = z.object(menuItemFields).partial().refine(atLeastOne);

export const salesBody = z.object({
  date,
  sales: z
    .array(z.object({ menuItemId: z.uuid(), servings: int(0, 1_000_000) }))
    .max(200)
    .refine(uniqueBy("menuItemId")),
});

const notFound = () => new ApiError(404, "NOT_FOUND", "Data tidak ditemukan.");

// ------------------------------------------------------------------ Cafe

export async function getCafe(cafeId: string) {
  const { rows } = await pool.query("SELECT id, name, is_demo FROM cafes WHERE id = $1", [cafeId]);
  return { id: rows[0].id as string, name: rows[0].name as string, isDemo: rows[0].is_demo as boolean };
}

export async function renameCafe(cafeId: string, newName: string) {
  await pool.query("UPDATE cafes SET name = $2 WHERE id = $1", [cafeId, newName]);
  return getCafe(cafeId);
}

// ----------------------------------------------------------- Ingredients

export async function createIngredient(cafeId: string, input: z.infer<typeof newIngredientBody>) {
  const { rows } = await pool.query("SELECT 1 FROM master_uoms WHERE code = $1", [input.uom]);
  if (!rows[0]) throw new ApiError(400, "INVALID_INPUT", "Satuan tidak dikenal.");
  return checkName(async () => {
    const created = await pool.query(
      `INSERT INTO ingredients (cafe_id, name, uom, stock_qty, lead_time_days, shelf_life_days)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [cafeId, input.name, input.uom, input.stockQty, input.leadTimeDays, input.shelfLifeDays],
    );
    return created.rows[0].id as string;
  });
}

// ------------------------------------------------------------- Suppliers

// Each supplier with its latest price per ingredient.
const supplierQuery = `
  SELECT s.id, s.name, s.phone, s.shipping_cost,
    (SELECT coalesce(json_agg(json_build_object(
              'ingredientId', p.ingredient_id, 'ingredientName', i.name,
              'packSize', p.pack_size, 'pricePerPack', p.price_per_pack,
              'minOrderPacks', p.min_order_packs, 'effectiveAt', p.effective_at) ORDER BY i.name), '[]')
     FROM (SELECT DISTINCT ON (ingredient_id) * FROM supplier_prices
           WHERE supplier_id = s.id ORDER BY ingredient_id, effective_at DESC) p
     JOIN ingredients i ON i.id = p.ingredient_id) AS prices
  FROM suppliers s
  WHERE s.cafe_id = $1 AND ($2::uuid IS NULL OR s.id = $2)
  ORDER BY s.name`;

export async function listSuppliers(cafeId: string, supplierId?: string) {
  const { rows } = await pool.query(supplierQuery, [cafeId, supplierId ?? null]);
  if (supplierId && !rows[0]) throw notFound();
  return rows.map((row) => ({
    id: row.id as string,
    name: row.name as string,
    phone: row.phone as string,
    shippingCost: row.shipping_cost as number,
    prices: row.prices,
  }));
}

export async function createSupplier(cafeId: string, input: z.infer<typeof newSupplierBody>) {
  const id = await checkName(async () => {
    const { rows } = await pool.query(
      "INSERT INTO suppliers (cafe_id, name, phone, shipping_cost) VALUES ($1, $2, $3, $4) RETURNING id",
      [cafeId, input.name, input.phone, input.shippingCost],
    );
    return rows[0].id as string;
  });
  return (await listSuppliers(cafeId, id))[0];
}

export async function updateSupplier(
  cafeId: string,
  supplierId: string,
  input: z.infer<typeof supplierChangesBody>,
) {
  const { rowCount } = await checkName(() =>
    pool.query(
      `UPDATE suppliers SET name = coalesce($3, name), phone = coalesce($4, phone),
         shipping_cost = coalesce($5::int, shipping_cost)
       WHERE id = $1 AND cafe_id = $2`,
      [supplierId, cafeId, input.name ?? null, input.phone ?? null, input.shippingCost ?? null],
    ),
  );
  if (!rowCount) throw notFound();
  return (await listSuppliers(cafeId, supplierId))[0];
}

// A new price is a new row, so older orders and proposals keep the price they used.
export async function addPrice(cafeId: string, supplierId: string, input: z.infer<typeof priceBody>) {
  const { rowCount } = await pool.query(
    `INSERT INTO supplier_prices
       (cafe_id, supplier_id, ingredient_id, pack_size, price_per_pack, min_order_packs)
     SELECT $1, s.id, i.id, $4, $5, $6
     FROM suppliers s JOIN ingredients i ON i.id = $3 AND i.cafe_id = $1
     WHERE s.id = $2 AND s.cafe_id = $1`,
    [cafeId, supplierId, input.ingredientId, input.packSize, input.pricePerPack, input.minOrderPacks],
  );
  if (!rowCount) throw notFound();
  return (await listSuppliers(cafeId, supplierId))[0];
}

// ------------------------------------------------------------ Menu items

const menuItemQuery = `
  SELECT m.id, m.name, m.price,
    (SELECT coalesce(json_agg(json_build_object(
              'ingredientId', i.id, 'name', i.name, 'uom', i.uom,
              'qtyPerServing', r.qty_per_serving) ORDER BY i.name), '[]')
     FROM recipe_items r JOIN ingredients i ON i.id = r.ingredient_id
     WHERE r.menu_item_id = m.id) AS recipe
  FROM menu_items m
  WHERE m.cafe_id = $1 AND ($2::uuid IS NULL OR m.id = $2)
  ORDER BY m.name`;

export async function listMenuItems(cafeId: string, menuItemId?: string) {
  const { rows } = await pool.query(menuItemQuery, [cafeId, menuItemId ?? null]);
  if (menuItemId && !rows[0]) throw notFound();
  return rows.map((row) => ({
    id: row.id as string,
    name: row.name as string,
    price: row.price as number,
    recipe: row.recipe,
  }));
}

export async function createMenuItem(cafeId: string, input: z.infer<typeof newMenuItemBody>) {
  const id = await checkName(() =>
    withTransaction(async (db) => {
      const { rows } = await db.query(
        "INSERT INTO menu_items (cafe_id, name, price) VALUES ($1, $2, $3) RETURNING id",
        [cafeId, input.name, input.price],
      );
      await setRecipe(db, cafeId, rows[0].id, input.recipe);
      return rows[0].id as string;
    }),
  );
  return (await listMenuItems(cafeId, id))[0];
}

export async function updateMenuItem(
  cafeId: string,
  menuItemId: string,
  input: z.infer<typeof menuItemChangesBody>,
) {
  await checkName(() =>
    withTransaction(async (db) => {
      const { rowCount } = await db.query(
        "UPDATE menu_items SET name = coalesce($3, name), price = coalesce($4::int, price) WHERE id = $1 AND cafe_id = $2",
        [menuItemId, cafeId, input.name ?? null, input.price ?? null],
      );
      if (!rowCount) throw notFound();
      if (input.recipe) await setRecipe(db, cafeId, menuItemId, input.recipe);
    }),
  );
  return (await listMenuItems(cafeId, menuItemId))[0];
}

// Replaces the whole recipe. The join drops ingredients of other cafes, so a count
// below the input's means one id was not ours, and the transaction rolls back.
async function setRecipe(
  db: PoolClient,
  cafeId: string,
  menuItemId: string,
  items: z.infer<typeof recipe>,
) {
  await db.query("DELETE FROM recipe_items WHERE menu_item_id = $1", [menuItemId]);
  const { rowCount } = await db.query(
    `INSERT INTO recipe_items (menu_item_id, ingredient_id, qty_per_serving)
     SELECT $1, i.id, d."qtyPerServing"
     FROM jsonb_to_recordset($3) AS d("ingredientId" uuid, "qtyPerServing" int)
     JOIN ingredients i ON i.id = d."ingredientId" AND i.cafe_id = $2`,
    [menuItemId, cafeId, JSON.stringify(items)],
  );
  if (rowCount !== items.length) throw notFound();
}

// ----------------------------------------------------------------- Sales

// The last 14 days in Indonesia, newest first.
export async function listSales(cafeId: string) {
  const { rows } = await pool.query(
    `SELECT to_char(s.sale_date, 'YYYY-MM-DD') AS date, s.menu_item_id, s.servings
     FROM daily_sales s JOIN menu_items m ON m.id = s.menu_item_id
     WHERE s.cafe_id = $1 AND s.sale_date > (now() AT TIME ZONE 'Asia/Jakarta')::date - 14
     ORDER BY s.sale_date DESC, m.name`,
    [cafeId],
  );
  return rows.map((row) => ({
    date: row.date as string,
    menuItemId: row.menu_item_id as string,
    servings: row.servings as number,
  }));
}

// Saving a day again replaces everything saved for that day.
export async function saveSales(cafeId: string, input: z.infer<typeof salesBody>) {
  await withTransaction(async (db) => {
    const { rows } = await db.query(
      "SELECT $1::date > (now() AT TIME ZONE 'Asia/Jakarta')::date AS future",
      [input.date],
    );
    if (rows[0].future) {
      throw new ApiError(400, "INVALID_INPUT", "Tanggal penjualan tidak boleh di masa depan.");
    }
    await db.query("DELETE FROM daily_sales WHERE cafe_id = $1 AND sale_date = $2", [cafeId, input.date]);
    const { rowCount } = await db.query(
      `INSERT INTO daily_sales (cafe_id, menu_item_id, sale_date, servings)
       SELECT $1, m.id, $2, d.servings
       FROM jsonb_to_recordset($3) AS d("menuItemId" uuid, servings int)
       JOIN menu_items m ON m.id = d."menuItemId" AND m.cafe_id = $1`,
      [cafeId, input.date, JSON.stringify(input.sales)],
    );
    if (rowCount !== input.sales.length) throw notFound();
  });
  return input;
}

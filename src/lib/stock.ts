import type { Access } from "./api";
import { ApiError, checkName } from "./api-error";
import {
  dailyUsage,
  daysLeft,
  orderCost,
  orderPacks,
  servingCostChange,
  stockOnArrival,
  stockStatus,
  type StockStatus,
} from "./calculations";
import type { IngredientChanges } from "./cafe-data";
import { pool, withTransaction } from "./db";

export type IngredientStock = {
  id: string;
  name: string;
  uom: string;
  stockQty: number;
  leadTimeDays: number;
  shelfLifeDays: number;
  dailyUsage: number | null;
  daysLeft: number | null;
  status: StockStatus | null;
  stockUpdatedAt: string;
  substitutes: {
    ingredientId: string;
    name: string;
    stockQty: number;
    ratioPercent: number;
    note: string | null;
  }[];
};

// Usage comes from the 14 days up to the latest sale date, not up to today, so a
// cafe that has not entered today's sales yet still gets a fair average.
// covered.days is how many of those days the sales span. A cafe with 3 days of
// sales is divided by 3.
const stockQuery = `
  WITH sales AS (
    SELECT menu_item_id, sale_date, servings FROM daily_sales
    WHERE cafe_id = $1
      AND sale_date > (SELECT max(sale_date) FROM daily_sales WHERE cafe_id = $1) - 14
  ), covered AS (
    SELECT max(sale_date) - min(sale_date) + 1 AS days FROM sales
  ), used AS (
    SELECT r.ingredient_id, sum(s.servings::float8 * r.qty_per_serving) AS qty
    FROM sales s JOIN recipe_items r ON r.menu_item_id = s.menu_item_id
    GROUP BY r.ingredient_id
  )
  SELECT i.*, coalesce(used.qty, 0) AS used_qty, coalesce(covered.days, 0) AS days,
    (SELECT coalesce(json_agg(json_build_object(
              'ingredientId', s.id, 'name', s.name, 'stockQty', s.stock_qty,
              'ratioPercent', x.ratio_percent, 'note', x.note) ORDER BY s.name), '[]')
     FROM ingredient_substitutes x JOIN ingredients s ON s.id = x.substitute_id
     WHERE x.ingredient_id = i.id AND s.cafe_id = $1) AS substitutes
  FROM ingredients i
  CROSS JOIN covered
  LEFT JOIN used ON used.ingredient_id = i.id
  WHERE i.cafe_id = $1 AND ($2::uuid IS NULL OR i.id = $2)
  ORDER BY i.name`;

// All ingredients of the cafe, or only the one asked for.
export async function getStock(cafeId: string, ingredientId?: string): Promise<IngredientStock[]> {
  const { rows } = await pool.query(stockQuery, [cafeId, ingredientId ?? null]);
  if (ingredientId && !rows[0]) throw notFound();
  return rows.map((row) => {
    const usage = dailyUsage(row.used_qty, row.days);
    const days = daysLeft(row.stock_qty, usage);
    return {
      id: row.id,
      name: row.name,
      uom: row.uom,
      stockQty: row.stock_qty,
      leadTimeDays: row.lead_time_days,
      shelfLifeDays: row.shelf_life_days,
      dailyUsage: usage,
      daysLeft: days,
      status: stockStatus(days, row.lead_time_days),
      stockUpdatedAt: row.stock_updated_at.toISOString(),
      substitutes: row.substitutes,
    };
  });
}

// Saves the fields sent. A stock count also logs the old and new values.
export async function updateIngredient(
  { cafeId }: Access,
  ingredientId: string,
  changes: IngredientChanges,
): Promise<IngredientStock> {
  const { name, stockQty, leadTimeDays, shelfLifeDays } = changes;
  await checkName(() =>
    withTransaction(async (db) => {
      // The lock keeps the logged old value right when two counts arrive together.
      const { rows } = await db.query(
        "SELECT stock_qty FROM ingredients WHERE id = $1 AND cafe_id = $2 FOR UPDATE",
        [ingredientId, cafeId],
      );
      if (!rows[0]) throw notFound();
      const updated = await db.query(
        `UPDATE ingredients SET name = coalesce($3, name), stock_qty = coalesce($4::int, stock_qty),
           lead_time_days = coalesce($5::int, lead_time_days),
           shelf_life_days = coalesce($6::int, shelf_life_days),
           stock_updated_at = CASE WHEN $4::int IS NULL THEN stock_updated_at ELSE now() END
         WHERE id = $1 AND cafe_id = $2 RETURNING name`,
        [ingredientId, cafeId, name ?? null, stockQty ?? null, leadTimeDays ?? null, shelfLifeDays ?? null],
      );
      if (stockQty === undefined) return;
      await db.query(
        `INSERT INTO agent_logs (cafe_id, actor, action, detail)
         VALUES ($1, 'owner', 'update_stock', $2)`,
        [cafeId, { ingredientId, name: updated.rows[0].name, from: rows[0].stock_qty, to: stockQty }],
      );
    }),
  );
  return (await getStock(cafeId, ingredientId))[0];
}

export type SupplierOffer = {
  supplierId: string;
  supplierName: string;
  packs: number;
  orderQty: number;
  wasteQty: number;
  totalCost: number;
  costPerUnit: number;
};

// What each supplier's latest price would cost for this ingredient, cheapest usable
// unit first. Empty when there is no usage to plan from or the stock is enough.
export async function compareSuppliers(
  cafeId: string,
  input: { ingredientId: string; excludeSupplierId?: string },
): Promise<SupplierOffer[]> {
  const [ingredient] = await getStock(cafeId, input.ingredientId);
  if (ingredient.dailyUsage === null) return [];
  const usage = ingredient.dailyUsage;
  const onArrival = stockOnArrival(ingredient.stockQty, usage, ingredient.leadTimeDays);

  const { rows } = await pool.query(
    `SELECT DISTINCT ON (p.supplier_id) p.supplier_id, s.name, s.shipping_cost,
            p.pack_size, p.price_per_pack, p.min_order_packs
     FROM supplier_prices p JOIN suppliers s ON s.id = p.supplier_id
     WHERE p.cafe_id = $1 AND p.ingredient_id = $2
       AND ($3::uuid IS NULL OR p.supplier_id <> $3)
     ORDER BY p.supplier_id, p.effective_at DESC`,
    [cafeId, input.ingredientId, input.excludeSupplierId ?? null],
  );

  const offers: SupplierOffer[] = [];
  for (const row of rows) {
    const plan = { usage, onArrival, shelfLifeDays: ingredient.shelfLifeDays, packSize: row.pack_size };
    const packs = orderPacks({ ...plan, minOrderPacks: row.min_order_packs });
    if (packs === null) continue;
    const cost = orderCost({ ...plan, packs, pricePerPack: row.price_per_pack, shippingCost: row.shipping_cost });
    if (cost) offers.push({ supplierId: row.supplier_id, supplierName: row.name, packs, ...cost });
  }
  return offers.sort((a, b) => a.costPerUnit - b.costPerUnit);
}

export type MenuImpact = { menuItemId: string; name: string; price: number; costChangePerServing: number };

// How much more (or less) each menu item costs to make per serving, comparing the
// supplier's latest price with the one before it. Empty when there is no earlier price.
export async function calculateMenuImpact(
  cafeId: string,
  input: { ingredientId: string; supplierId: string },
): Promise<MenuImpact[]> {
  const { rows: found } = await pool.query(
    `SELECT EXISTS (SELECT 1 FROM ingredients WHERE id = $2 AND cafe_id = $1) AS ingredient,
            EXISTS (SELECT 1 FROM suppliers WHERE id = $3 AND cafe_id = $1) AS supplier`,
    [cafeId, input.ingredientId, input.supplierId],
  );
  if (!found[0].ingredient) throw notFound();
  if (!found[0].supplier) throw new ApiError(404, "NOT_FOUND", "Pemasok tidak ditemukan.");

  const { rows: prices } = await pool.query(
    `SELECT pack_size, price_per_pack FROM supplier_prices
     WHERE cafe_id = $1 AND ingredient_id = $2 AND supplier_id = $3
     ORDER BY effective_at DESC LIMIT 2`,
    [cafeId, input.ingredientId, input.supplierId],
  );
  if (prices.length < 2) return [];
  const [newPrice, oldPrice] = prices.map((row) => ({ packSize: row.pack_size, pricePerPack: row.price_per_pack }));

  const { rows: menu } = await pool.query(
    `SELECT m.id, m.name, m.price, r.qty_per_serving
     FROM recipe_items r JOIN menu_items m ON m.id = r.menu_item_id
     WHERE m.cafe_id = $1 AND r.ingredient_id = $2
     ORDER BY m.name`,
    [cafeId, input.ingredientId],
  );
  return menu.map((row) => ({
    menuItemId: row.id,
    name: row.name,
    price: row.price,
    costChangePerServing: servingCostChange(row.qty_per_serving, oldPrice, newPrice),
  }));
}

function notFound() {
  return new ApiError(404, "NOT_FOUND", "Bahan tidak ditemukan.");
}

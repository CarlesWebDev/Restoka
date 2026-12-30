import type { Access } from "./api";
import { ApiError } from "./api-error";
import { withTransaction } from "./db";

export type SampleData = {
  milk: string;
  oat: string;
  cocoa: string;
  a: string;
  b: string;
  c: string;
  sentOrderId: string;
};

// Fills an empty business with the out-of-stock story, so a new owner can try the
// agent at once. One transaction: all of it is saved, or none of it.
//
// Milk: 24,000 ml in stock and 40 x 150 + 30 x 200 = 12,000 ml used per day, so
// it lasts 2 days and is critical. Oat milk is in no recipe. Cocoa (750 g per day)
// is sold only by A. Supplier C has a sent order for 36 packs of milk.
// Phones start with 620, which no real Indonesian number does.
export async function fillSampleData({ userId, cafeId }: Access): Promise<SampleData> {
  return withTransaction(async (db) => {
    // The lock makes a second click wait, then find that the data is there.
    const { rows } = await db.query(
      `SELECT EXISTS (SELECT 1 FROM ingredients WHERE cafe_id = c.id)
           OR EXISTS (SELECT 1 FROM suppliers WHERE cafe_id = c.id)
           OR EXISTS (SELECT 1 FROM menu_items WHERE cafe_id = c.id) AS used
       FROM (SELECT id FROM cafes WHERE id = $1 FOR UPDATE) c`,
      [cafeId],
    );
    if (rows[0].used) {
      throw new ApiError(409, "NOT_EMPTY", "Data contoh hanya bisa diisi saat datanya masih kosong.");
    }

    const insert = async (sql: string, values: unknown[]) =>
      (await db.query(`${sql} RETURNING id`, values)).rows[0].id as string;

    const ingredient = (name: string, uom: string, stockQty: number, leadTimeDays: number, shelfLifeDays: number) =>
      insert(
        `INSERT INTO ingredients (cafe_id, name, uom, stock_qty, lead_time_days, shelf_life_days)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [cafeId, name, uom, stockQty, leadTimeDays, shelfLifeDays],
      );
    const milk = await ingredient("Susu UHT", "ml", 24_000, 1, 5);
    const oat = await ingredient("Susu oat", "ml", 6_000, 2, 7);
    const cocoa = await ingredient("Bubuk cokelat", "gram", 3_500, 2, 180);
    await db.query(
      `INSERT INTO ingredient_substitutes (ingredient_id, substitute_id, ratio_percent, note)
       VALUES ($1, $2, 100, 'Rasa sedikit lebih manis')`,
      [milk, oat],
    );

    const supplier = (name: string, phone: string, shippingCost: number) =>
      insert("INSERT INTO suppliers (cafe_id, name, phone, shipping_cost) VALUES ($1, $2, $3, $4)", [
        cafeId, name, phone, shippingCost,
      ]);
    const a = await supplier("Pemasok A", "6200000000001", 0);
    const b = await supplier("Pemasok B", "6200000000002", 15_000);
    const c = await supplier("Pemasok C", "6200000000003", 10_000);

    const price = (supplierId: string, ingredientId: string, pricePerPack: number, minOrderPacks: number) =>
      db.query(
        `INSERT INTO supplier_prices
           (cafe_id, supplier_id, ingredient_id, pack_size, price_per_pack, min_order_packs)
         VALUES ($1, $2, $3, 1000, $4, $5)`,
        [cafeId, supplierId, ingredientId, pricePerPack, minOrderPacks],
      );
    await price(a, milk, 18_000, 60);
    await price(b, milk, 19_500, 1);
    await price(c, milk, 17_500, 12);
    await price(b, oat, 42_000, 1);
    await price(a, cocoa, 95_000, 2);

    // Each product with its recipe and 14 days of sales, up to today in Indonesia.
    const product = async (name: string, sellPrice: number, servings: number, recipe: [string, number][]) => {
      const id = await insert("INSERT INTO menu_items (cafe_id, name, price) VALUES ($1, $2, $3)", [
        cafeId, name, sellPrice,
      ]);
      for (const [ingredientId, qty] of recipe) {
        await db.query(
          "INSERT INTO recipe_items (menu_item_id, ingredient_id, qty_per_serving) VALUES ($1, $2, $3)",
          [id, ingredientId, qty],
        );
      }
      await db.query(
        `INSERT INTO daily_sales (cafe_id, menu_item_id, sale_date, servings)
         SELECT $1, $2, (now() AT TIME ZONE 'Asia/Jakarta')::date - day, $3 FROM generate_series(0, 13) AS day`,
        [cafeId, id, servings],
      );
    };
    await product("Kopi Susu", 22_000, 40, [[milk, 150]]);
    await product("Cokelat Susu", 24_000, 30, [[milk, 200], [cocoa, 25]]);

    const sentOrderId = await insert(
      "INSERT INTO purchase_orders (cafe_id, supplier_id, shipping_cost) VALUES ($1, $2, 10000)",
      [cafeId, c],
    );
    await db.query(
      `INSERT INTO purchase_order_items (purchase_order_id, ingredient_id, pack_size, packs, price_per_pack)
       VALUES ($1, $2, 1000, 36, 17500)`,
      [sentOrderId, milk],
    );
    // The schema makes every order start as a draft, so it takes the real steps.
    await db.query("UPDATE purchase_orders SET status = 'approved', approved_by = $2 WHERE id = $1", [
      sentOrderId, userId,
    ]);
    await db.query("UPDATE purchase_orders SET status = 'sent' WHERE id = $1", [sentOrderId]);

    return { milk, oat, cocoa, a, b, c, sentOrderId };
  });
}

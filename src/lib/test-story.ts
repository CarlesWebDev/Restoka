// Test data only. Builds the out-of-stock story in a test user's cafe through the
// same input functions the app uses. Import ./test-helpers first in the test file.
import { createTestUser } from "./test-helpers";
import { ensureCafe } from "./cafes";
import { addPrice, createIngredient, createMenuItem, createSupplier, saveSales } from "./cafe-data";
import { pool } from "./db";

export type Story = {
  milk: string;
  oat: string;
  cocoa: string;
  a: string;
  b: string;
  c: string;
  sentOrderId: string;
};

// A date in Indonesia, `daysAgo` days before today. Negative is the future.
export const jakartaDate = (daysAgo: number) =>
  new Date(Date.now() + 7 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);

// Milk: 24,000 ml in stock and 40 x 150 + 30 x 200 = 12,000 ml used per day, so
// it lasts 2 days and is critical. Oat milk is in no recipe. Cocoa (750 g per day)
// is sold only by A. Supplier C has a sent order for 36 packs of milk.
// Phones start with 620, which no real Indonesian number does.
export async function buildOutOfStockStory(cafeId: string, userId: string): Promise<Story> {
  const ingredient = (name: string, uom: string, stockQty: number, leadTimeDays: number, shelfLifeDays: number) =>
    createIngredient(cafeId, { name, uom, stockQty, leadTimeDays, shelfLifeDays });
  const milk = await ingredient("Susu UHT", "ml", 24_000, 1, 5);
  const oat = await ingredient("Susu oat", "ml", 6_000, 2, 7);
  const cocoa = await ingredient("Bubuk cokelat", "gram", 3_500, 2, 180);

  const supplier = async (name: string, phone: string, shippingCost: number) =>
    (await createSupplier(cafeId, { name, phone, shippingCost })).id;
  const a = await supplier("Pemasok A", "6200000000001", 0);
  const b = await supplier("Pemasok B", "6200000000002", 15_000);
  const c = await supplier("Pemasok C", "6200000000003", 10_000);

  const price = (supplierId: string, ingredientId: string, packSize: number, pricePerPack: number, minOrderPacks: number) =>
    addPrice(cafeId, supplierId, { ingredientId, packSize, pricePerPack, minOrderPacks });
  await price(a, milk, 1_000, 18_000, 60);
  await price(b, milk, 1_000, 19_500, 1);
  await price(c, milk, 1_000, 17_500, 12);
  await price(b, oat, 1_000, 42_000, 1);
  await price(a, cocoa, 1_000, 95_000, 2);

  const kopiSusu = await createMenuItem(cafeId, {
    name: "Kopi Susu",
    price: 22_000,
    recipe: [{ ingredientId: milk, qtyPerServing: 150 }],
  });
  const cokelatSusu = await createMenuItem(cafeId, {
    name: "Cokelat Susu",
    price: 24_000,
    recipe: [
      { ingredientId: milk, qtyPerServing: 200 },
      { ingredientId: cocoa, qtyPerServing: 25 },
    ],
  });
  await Promise.all(
    Array.from({ length: 14 }, (_, day) =>
      saveSales(cafeId, {
        date: jakartaDate(day),
        sales: [
          { menuItemId: kopiSusu.id, servings: 40 },
          { menuItemId: cokelatSusu.id, servings: 30 },
        ],
      }),
    ),
  );

  // No endpoint enters substitutes or an order without a proposal, so these use SQL.
  await pool.query(
    `INSERT INTO ingredient_substitutes (ingredient_id, substitute_id, ratio_percent, note)
     VALUES ($1, $2, 100, 'Rasa sedikit lebih manis')`,
    [milk, oat],
  );
  const { rows } = await pool.query(
    `WITH o AS (
       INSERT INTO purchase_orders (cafe_id, supplier_id, shipping_cost) VALUES ($1, $2, 10000) RETURNING id
     ), x AS (
       INSERT INTO purchase_order_items (purchase_order_id, ingredient_id, pack_size, packs, price_per_pack)
       SELECT id, $3, 1000, 36, 17500 FROM o
     )
     SELECT id FROM o`,
    [cafeId, c, milk],
  );
  const sentOrderId: string = rows[0].id;
  // The schema makes every order start as a draft, so it takes the real steps.
  await pool.query("UPDATE purchase_orders SET status = 'approved', approved_by = $2 WHERE id = $1", [
    sentOrderId,
    userId,
  ]);
  await pool.query("UPDATE purchase_orders SET status = 'sent' WHERE id = $1", [sentOrderId]);

  return { milk, oat, cocoa, a, b, c, sentOrderId };
}

// A signed-in test user whose cafe holds the story.
export async function createStoryUser() {
  const user = await createTestUser();
  try {
    const cafeId = await ensureCafe({ id: user.userId });
    return { ...user, cafeId, story: await buildOutOfStockStory(cafeId, user.userId) };
  } catch (error) {
    // The caller registers cleanup only after this returns, so clean up here.
    await user.cleanup();
    throw error;
  }
}

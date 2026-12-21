// The simulated cafe. Everything here is fictional.
// Rows refer to each other by name; cafes.ts turns the names into ids.

export const DEMO_CAFE_NAME = "Kafe Contoh";

// UHT milk is the demo story: 12,000 ml used per day, 24,000 ml in stock.
// Oat milk is in no recipe, so it also shows the "no estimate" state.
export const ingredients = [
  { name: "Susu UHT", uom: "ml", stock_qty: 24_000, lead_time_days: 1, shelf_life_days: 5 },
  { name: "Susu oat", uom: "ml", stock_qty: 6_000, lead_time_days: 2, shelf_life_days: 7 },
  { name: "Biji kopi arabika", uom: "gram", stock_qty: 5_000, lead_time_days: 2, shelf_life_days: 60 },
  { name: "Gula aren cair", uom: "ml", stock_qty: 2_800, lead_time_days: 2, shelf_life_days: 30 },
  { name: "Bubuk cokelat", uom: "gram", stock_qty: 3_500, lead_time_days: 2, shelf_life_days: 180 },
  { name: "Bubuk matcha", uom: "gram", stock_qty: 480, lead_time_days: 3, shelf_life_days: 120 },
  { name: "Teh hitam", uom: "gram", stock_qty: 1_500, lead_time_days: 2, shelf_life_days: 365 },
  { name: "Sirup vanila", uom: "ml", stock_qty: 1_400, lead_time_days: 2, shelf_life_days: 180 },
  { name: "Roti tawar", uom: "pcs", stock_qty: 50, lead_time_days: 1, shelf_life_days: 4 },
  { name: "Gelas plastik", uom: "pcs", stock_qty: 400, lead_time_days: 2, shelf_life_days: 365 },
];

export const substitutes = [
  { ingredient: "Susu UHT", substitute: "Susu oat", ratio_percent: 100, note: "Rasa sedikit lebih manis" },
];

// No Indonesian phone number starts with 620, so the WhatsApp link in the demo
// can never open a chat with a real person.
export const suppliers = [
  { name: "Pemasok A", phone: "6200000000001", shipping_cost: 0 },
  { name: "Pemasok B", phone: "6200000000002", shipping_cost: 15_000 },
  { name: "Pemasok C", phone: "6200000000003", shipping_cost: 10_000 },
];

export const prices = [
  { supplier: "Pemasok A", ingredient: "Susu UHT", pack_size: 1_000, price_per_pack: 18_000, min_order_packs: 60 },
  { supplier: "Pemasok B", ingredient: "Susu UHT", pack_size: 1_000, price_per_pack: 19_500, min_order_packs: 1 },
  { supplier: "Pemasok C", ingredient: "Susu UHT", pack_size: 1_000, price_per_pack: 17_500, min_order_packs: 12 },
  { supplier: "Pemasok B", ingredient: "Susu oat", pack_size: 1_000, price_per_pack: 42_000, min_order_packs: 1 },
  { supplier: "Pemasok C", ingredient: "Susu oat", pack_size: 1_000, price_per_pack: 40_000, min_order_packs: 6 },
  { supplier: "Pemasok A", ingredient: "Biji kopi arabika", pack_size: 1_000, price_per_pack: 165_000, min_order_packs: 5 },
  { supplier: "Pemasok C", ingredient: "Biji kopi arabika", pack_size: 1_000, price_per_pack: 175_000, min_order_packs: 1 },
  { supplier: "Pemasok A", ingredient: "Gula aren cair", pack_size: 1_000, price_per_pack: 38_000, min_order_packs: 10 },
  { supplier: "Pemasok B", ingredient: "Gula aren cair", pack_size: 1_000, price_per_pack: 45_000, min_order_packs: 1 },
  { supplier: "Pemasok A", ingredient: "Bubuk cokelat", pack_size: 1_000, price_per_pack: 95_000, min_order_packs: 2 },
  { supplier: "Pemasok B", ingredient: "Bubuk matcha", pack_size: 100, price_per_pack: 65_000, min_order_packs: 1 },
  { supplier: "Pemasok B", ingredient: "Teh hitam", pack_size: 500, price_per_pack: 45_000, min_order_packs: 1 },
  { supplier: "Pemasok B", ingredient: "Sirup vanila", pack_size: 750, price_per_pack: 78_000, min_order_packs: 1 },
  { supplier: "Pemasok B", ingredient: "Roti tawar", pack_size: 10, price_per_pack: 14_000, min_order_packs: 1 },
  { supplier: "Pemasok C", ingredient: "Roti tawar", pack_size: 10, price_per_pack: 12_000, min_order_packs: 2 },
  { supplier: "Pemasok A", ingredient: "Gelas plastik", pack_size: 50, price_per_pack: 22_000, min_order_packs: 20 },
  { supplier: "Pemasok C", ingredient: "Gelas plastik", pack_size: 50, price_per_pack: 25_000, min_order_packs: 2 },
];

// servings is the daily average. Milk per day: 32 x 150 + 14 x 200 + 8 x 150 +
// 8 x 200 + 8 x 200 = 12,000 ml. Changing a number here changes the demo story.
export const menuItems = [
  { name: "Kopi Susu Gula Aren", price: 22_000, servings: 32 },
  { name: "Cafe Latte", price: 26_000, servings: 14 },
  { name: "Cappuccino", price: 25_000, servings: 8 },
  { name: "Cokelat Susu", price: 24_000, servings: 8 },
  { name: "Matcha Latte", price: 28_000, servings: 8 },
  { name: "Es Teh", price: 10_000, servings: 20 },
  { name: "Roti Bakar Cokelat", price: 18_000, servings: 10 },
];

// Added to every menu item's daily average, one value per day. The week adds up
// to zero, so sales vary but the 14-day average stays exact.
export const dailyVariation = [-3, -2, 0, 1, 2, 3, -1];

export const recipes = [
  { menu: "Kopi Susu Gula Aren", ingredient: "Susu UHT", qty_per_serving: 150 },
  { menu: "Kopi Susu Gula Aren", ingredient: "Biji kopi arabika", qty_per_serving: 18 },
  { menu: "Kopi Susu Gula Aren", ingredient: "Gula aren cair", qty_per_serving: 25 },
  { menu: "Kopi Susu Gula Aren", ingredient: "Gelas plastik", qty_per_serving: 1 },
  { menu: "Cafe Latte", ingredient: "Susu UHT", qty_per_serving: 200 },
  { menu: "Cafe Latte", ingredient: "Biji kopi arabika", qty_per_serving: 18 },
  { menu: "Cafe Latte", ingredient: "Sirup vanila", qty_per_serving: 10 },
  { menu: "Cafe Latte", ingredient: "Gelas plastik", qty_per_serving: 1 },
  { menu: "Cappuccino", ingredient: "Susu UHT", qty_per_serving: 150 },
  { menu: "Cappuccino", ingredient: "Biji kopi arabika", qty_per_serving: 18 },
  { menu: "Cappuccino", ingredient: "Gelas plastik", qty_per_serving: 1 },
  { menu: "Cokelat Susu", ingredient: "Susu UHT", qty_per_serving: 200 },
  { menu: "Cokelat Susu", ingredient: "Bubuk cokelat", qty_per_serving: 25 },
  { menu: "Cokelat Susu", ingredient: "Gelas plastik", qty_per_serving: 1 },
  { menu: "Matcha Latte", ingredient: "Susu UHT", qty_per_serving: 200 },
  { menu: "Matcha Latte", ingredient: "Bubuk matcha", qty_per_serving: 6 },
  { menu: "Matcha Latte", ingredient: "Gelas plastik", qty_per_serving: 1 },
  { menu: "Es Teh", ingredient: "Teh hitam", qty_per_serving: 5 },
  { menu: "Es Teh", ingredient: "Gelas plastik", qty_per_serving: 1 },
  { menu: "Roti Bakar Cokelat", ingredient: "Roti tawar", qty_per_serving: 2 },
  { menu: "Roti Bakar Cokelat", ingredient: "Bubuk cokelat", qty_per_serving: 15 },
];

// The order that is already on its way when the demo starts.
export const sentOrder = { supplier: "Pemasok C", ingredient: "Susu UHT", packs: 36 };

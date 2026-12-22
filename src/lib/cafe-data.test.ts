import { createGuest, createTestUser, testDatabaseUrl } from "./test-helpers";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { GET as getCafe, PATCH as patchCafe } from "@/app/api/cafe/route";
import { PATCH as patchIngredient } from "@/app/api/ingredients/[id]/route";
import { GET as getIngredients, POST as postIngredient } from "@/app/api/ingredients/route";
import { PATCH as patchMenuItem } from "@/app/api/menu-items/[id]/route";
import { GET as getMenuItems, POST as postMenuItem } from "@/app/api/menu-items/route";
import { GET as getSales, PUT as putSales } from "@/app/api/sales/route";
import { POST as postPrice } from "@/app/api/suppliers/[id]/prices/route";
import { PATCH as patchSupplier } from "@/app/api/suppliers/[id]/route";
import { GET as getSuppliers, POST as postSupplier } from "@/app/api/suppliers/route";
import { ensureCafe } from "./cafes";
import { pool } from "./db";
import { compareSuppliers } from "./stock";

type Context = { params: Promise<{ id: string }> };
type Route = (request: Request, context: Context) => Promise<Response>;
type Guest = { userId: string; headers: Headers; cafeId: string };

// A date in Indonesia, `daysAgo` days before today. Negative is the future.
const jakartaDate = (daysAgo: number) =>
  new Date(Date.now() + 7 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!testDatabaseUrl)("cafe data input", () => {
  const cleanups: (() => Promise<void>)[] = [];
  let owner: Guest; // an email user, so the cafe starts empty
  let stranger: Guest; // a guest with the demo cafe, whose ids must stay out of reach

  async function newOwner(): Promise<Guest> {
    const user = await createTestUser();
    cleanups.push(user.cleanup);
    return { ...user, cafeId: await ensureCafe({ id: user.userId }) };
  }

  async function newGuest(): Promise<Guest> {
    const guest = await createGuest();
    cleanups.push(guest.cleanup);
    return { ...guest, cafeId: await ensureCafe({ id: guest.userId, isAnonymous: true }) };
  }

  async function call(guest: Guest, route: Route, method: string, body?: unknown, id = "", query = "") {
    const response = await route(
      new Request(`http://localhost:3000/api/x${query}`, {
        method,
        headers: guest.headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) },
    );
    return { status: response.status, json: await response.json() };
  }

  const count = async (sql: string, ...values: unknown[]) => (await pool.query(sql, values)).rowCount;

  beforeAll(async () => {
    [owner, stranger] = await Promise.all([newOwner(), newGuest()]);
  });
  afterAll(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  let ingredientSeq = 0;
  async function addIngredient(guest = owner, extra: object = {}) {
    const { status, json } = await call(guest, postIngredient as Route, "POST", {
      name: `Bahan ${++ingredientSeq}`,
      uom: "ml",
      stockQty: 5_000,
      leadTimeDays: 1,
      shelfLifeDays: 7,
      ...extra,
    });
    expect(status).toBe(201);
    return json.ingredient as { id: string; name: string };
  }

  let supplierSeq = 0;
  async function addSupplier(extra: object = {}) {
    const { status, json } = await call(owner, postSupplier as Route, "POST", {
      name: `Pemasok ${++supplierSeq}`,
      phone: "0812-3456-7890",
      shippingCost: 10_000,
      ...extra,
    });
    expect(status).toBe(201);
    return json.supplier as { id: string; phone: string };
  }

  async function strangerIds() {
    const { rows } = await pool.query(
      `SELECT (SELECT id FROM ingredients WHERE cafe_id = $1 LIMIT 1) AS ingredient,
              (SELECT id FROM suppliers WHERE cafe_id = $1 LIMIT 1) AS supplier,
              (SELECT id FROM menu_items WHERE cafe_id = $1 LIMIT 1) AS menu`,
      [stranger.cafeId],
    );
    return rows[0] as { ingredient: string; supplier: string; menu: string };
  }

  test("an empty cafe becomes usable", async () => {
    expect((await call(owner, getCafe as Route, "GET")).json.cafe).toMatchObject({ name: "Kafe Saya" });
    expect((await call(owner, getIngredients as Route, "GET")).json.ingredients).toEqual([]);
    const renamed = await call(owner, patchCafe as Route, "PATCH", { name: "Kopi Pagi" });
    expect(renamed.json.cafe).toMatchObject({ name: "Kopi Pagi" });

    const milk = await addIngredient(owner, { stockQty: 5_000, leadTimeDays: 1, shelfLifeDays: 7 });
    const [b, c] = [await addSupplier(), await addSupplier({ shippingCost: 0 })];
    for (const [supplier, price] of [[b, 19_500], [c, 18_000]] as const) {
      const saved = await call(owner, postPrice, "POST", {
        ingredientId: milk.id, packSize: 1_000, pricePerPack: price, minOrderPacks: 1,
      }, supplier.id);
      expect(saved.status).toBe(201);
    }

    const menu = await call(owner, postMenuItem as Route, "POST", {
      name: "Kopi Susu", price: 22_000, recipe: [{ ingredientId: milk.id, qtyPerServing: 200 }],
    });
    expect(menu.status).toBe(201);
    expect(menu.json.menuItem.recipe).toEqual([
      { ingredientId: milk.id, name: milk.name, uom: "ml", qtyPerServing: 200 },
    ]);

    for (const day of [2, 1, 0]) {
      const saved = await call(owner, putSales as Route, "PUT", {
        date: jakartaDate(day), sales: [{ menuItemId: menu.json.menuItem.id, servings: 10 }],
      });
      expect(saved.status).toBe(200);
    }

    // 3 days x 10 servings x 200 ml, divided by 3 days.
    const [stock] = (await call(owner, getIngredients as Route, "GET")).json.ingredients;
    expect(stock).toMatchObject({ dailyUsage: 2_000, daysLeft: 2.5, status: "low" });
    expect(await compareSuppliers(owner.cafeId, { ingredientId: milk.id })).toHaveLength(2);

    const { json } = await call(owner, getSales as Route, "GET");
    expect(json.sales).toHaveLength(3);
    expect(json.sales[0]).toEqual({ date: jakartaDate(0), menuItemId: menu.json.menuItem.id, servings: 10 });
  });

  test("saving a day again replaces its values", async () => {
    const milk = await addIngredient();
    const make = async (name: string) =>
      (await call(owner, postMenuItem as Route, "POST", {
        name, price: 1, recipe: [{ ingredientId: milk.id, qtyPerServing: 1 }],
      })).json.menuItem.id as string;
    const [x, y] = [await make("Menu X"), await make("Menu Y")];
    const date = jakartaDate(5);
    await call(owner, putSales as Route, "PUT", { date, sales: [{ menuItemId: x, servings: 3 }, { menuItemId: y, servings: 4 }] });
    await call(owner, putSales as Route, "PUT", { date, sales: [{ menuItemId: x, servings: 7 }] });
    const { rows } = await pool.query(
      "SELECT menu_item_id, servings FROM daily_sales WHERE cafe_id = $1 AND sale_date = $2",
      [owner.cafeId, date],
    );
    expect(rows).toEqual([{ menu_item_id: x, servings: 7 }]);
  });

  test("ingredient fields can be changed and a stock change is logged", async () => {
    const item = await addIngredient();
    const changed = await call(owner, patchIngredient, "PATCH", {
      name: "Gula", stockQty: 900, leadTimeDays: 3, shelfLifeDays: 30,
    }, item.id);
    expect(changed.json.ingredient).toMatchObject({
      name: "Gula", stockQty: 900, leadTimeDays: 3, shelfLifeDays: 30, uom: "ml",
    });
    await call(owner, patchIngredient, "PATCH", { leadTimeDays: 2 }, item.id);
    const { rows } = await pool.query(
      "SELECT detail FROM agent_logs WHERE cafe_id = $1 AND action = 'update_stock' AND detail->>'ingredientId' = $2",
      [owner.cafeId, item.id],
    );
    expect(rows.map((row) => row.detail)).toEqual([{ ingredientId: item.id, name: "Gula", from: 5_000, to: 900 }]);
    expect((await call(owner, patchIngredient, "PATCH", {}, item.id)).status).toBe(400);
    expect((await call(owner, postIngredient as Route, "POST", { name: "X", uom: "liter", stockQty: 0, leadTimeDays: 0, shelfLifeDays: 1 })).status).toBe(400);
  });

  test("phone is normalized", async () => {
    expect((await addSupplier({ phone: "0812-3456-7890" })).phone).toBe("6281234567890");
    expect((await addSupplier({ phone: "+62 812 3456 7890" })).phone).toBe("6281234567890");
    const bad = await call(owner, postSupplier as Route, "POST", { name: "Pemasok Salah", phone: "abc", shippingCost: 0 });
    expect(bad).toMatchObject({ status: 400, json: { error: { code: "INVALID_INPUT" } } });
    const supplier = await addSupplier();
    const changed = await call(owner, patchSupplier, "PATCH", { phone: "081298765432" }, supplier.id);
    expect(changed.json.supplier.phone).toBe("6281298765432");
  });

  test("a new price adds a row and the old row stays", async () => {
    const [item, supplier] = [await addIngredient(), await addSupplier()];
    const price = (pricePerPack: number) =>
      call(owner, postPrice, "POST", { ingredientId: item.id, packSize: 500, pricePerPack, minOrderPacks: 2 }, supplier.id);
    await price(10_000);
    await price(12_000);
    expect(await count("SELECT 1 FROM supplier_prices WHERE supplier_id = $1", supplier.id)).toBe(2);
    const { suppliers } = (await call(owner, getSuppliers as Route, "GET")).json;
    expect(suppliers.find((s: { id: string }) => s.id === supplier.id).prices).toEqual([
      { ingredientId: item.id, ingredientName: item.name, packSize: 500, pricePerPack: 12_000, minOrderPacks: 2, effectiveAt: expect.any(String) },
    ]);
  });

  test("duplicate names give 409 NAME_TAKEN", async () => {
    const item = await addIngredient();
    const other = await addIngredient();
    const taken = { status: 409, json: { error: { code: "NAME_TAKEN" } } };
    expect(await call(owner, postIngredient as Route, "POST", { name: item.name, uom: "ml", stockQty: 0, leadTimeDays: 0, shelfLifeDays: 1 })).toMatchObject(taken);
    expect(await call(owner, patchIngredient, "PATCH", { name: item.name }, other.id)).toMatchObject(taken);

    const supplier = await addSupplier();
    expect(await call(owner, postSupplier as Route, "POST", { name: `Pemasok ${supplierSeq}`, phone: "081234567890", shippingCost: 0 })).toMatchObject(taken);
    expect((await call(owner, patchSupplier, "PATCH", { name: `Pemasok ${supplierSeq}` }, supplier.id)).status).toBe(200);

    const menu = { name: "Teh", price: 5_000, recipe: [{ ingredientId: item.id, qtyPerServing: 1 }] };
    expect((await call(owner, postMenuItem as Route, "POST", menu)).status).toBe(201);
    expect(await call(owner, postMenuItem as Route, "POST", menu)).toMatchObject(taken);
    // Another cafe may use the same name.
    expect((await call(stranger, postMenuItem as Route, "POST", { ...menu, recipe: [] })).status).toBe(201);
  });

  test("another cafe's id gives 404 and saves nothing", async () => {
    const theirs = await strangerIds();
    const [item, supplier] = [await addIngredient(), await addSupplier()];
    const before = await Promise.all([
      count("SELECT 1 FROM supplier_prices WHERE cafe_id = $1", owner.cafeId),
      count("SELECT 1 FROM menu_items WHERE cafe_id = $1", owner.cafeId),
      count("SELECT 1 FROM daily_sales WHERE cafe_id = $1", owner.cafeId),
    ]);
    const notFound = { status: 404, json: { error: { code: "NOT_FOUND" } } };
    const price = { ingredientId: item.id, packSize: 1, pricePerPack: 1, minOrderPacks: 1 };

    expect(await call(owner, postPrice, "POST", { ...price, ingredientId: theirs.ingredient }, supplier.id)).toMatchObject(notFound);
    expect(await call(owner, postPrice, "POST", price, theirs.supplier)).toMatchObject(notFound);
    expect(await call(owner, postMenuItem as Route, "POST", {
      name: "Curang", price: 1, recipe: [{ ingredientId: item.id, qtyPerServing: 1 }, { ingredientId: theirs.ingredient, qtyPerServing: 1 }],
    })).toMatchObject(notFound);
    expect(await call(owner, patchMenuItem, "PATCH", { price: 1 }, theirs.menu)).toMatchObject(notFound);
    expect(await call(owner, patchSupplier, "PATCH", { shippingCost: 1 }, theirs.supplier)).toMatchObject(notFound);
    expect(await call(owner, patchIngredient, "PATCH", { leadTimeDays: 1 }, theirs.ingredient)).toMatchObject(notFound);
    expect(await call(owner, putSales as Route, "PUT", {
      date: jakartaDate(1), sales: [{ menuItemId: theirs.menu, servings: 1 }],
    })).toMatchObject(notFound);

    expect(await Promise.all([
      count("SELECT 1 FROM supplier_prices WHERE cafe_id = $1", owner.cafeId),
      count("SELECT 1 FROM menu_items WHERE cafe_id = $1", owner.cafeId),
      count("SELECT 1 FROM daily_sales WHERE cafe_id = $1", owner.cafeId),
    ])).toEqual(before);
  });

  test("a recipe is replaced as a whole", async () => {
    const [a, b] = [await addIngredient(), await addIngredient()];
    const created = await call(owner, postMenuItem as Route, "POST", {
      name: "Resep Ganti", price: 1, recipe: [{ ingredientId: a.id, qtyPerServing: 5 }],
    });
    const id = created.json.menuItem.id;
    const changed = await call(owner, patchMenuItem, "PATCH", { recipe: [{ ingredientId: b.id, qtyPerServing: 9 }] }, id);
    expect(changed.json.menuItem.recipe.map((r: { ingredientId: string }) => r.ingredientId)).toEqual([b.id]);
    const repeated = [{ ingredientId: a.id, qtyPerServing: 1 }, { ingredientId: a.id, qtyPerServing: 2 }];
    expect((await call(owner, patchMenuItem, "PATCH", { recipe: repeated }, id)).status).toBe(400);
    const list = (await call(owner, getMenuItems as Route, "GET")).json.menuItems;
    expect(list.find((m: { id: string }) => m.id === id).recipe).toHaveLength(1);
  });

  test("a future sale date gives 400", async () => {
    const res = await call(owner, putSales as Route, "PUT", { date: jakartaDate(-1), sales: [] });
    expect(res).toMatchObject({ status: 400, json: { error: { code: "INVALID_INPUT" } } });
    expect((await call(owner, putSales as Route, "PUT", { date: "2026-02-30", sales: [] })).status).toBe(400);
  });
});

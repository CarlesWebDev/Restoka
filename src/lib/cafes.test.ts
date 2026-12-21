import { createGuest, testDatabaseUrl } from "./test-helpers";
import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { z } from "zod";
import { POST as resetRoute } from "@/app/api/demo/reset/route";
import { handle, parseId, readJson, requireAccess } from "./api";
import { createDemoCafe, ensureCafe, seedDemoData } from "./cafes";
import { pool, withTransaction } from "./db";

const url = "http://localhost:3000/api/test";

describe("bad requests", () => {
  const schema = z.object({ stockQty: z.int() });
  const echo = handle(async (request: Request) => Response.json(await readJson(request, schema)));

  async function send(body: string) {
    const response = await echo(new Request(url, { method: "POST", body }), undefined);
    return { status: response.status, body: await response.json() };
  }

  test("broken JSON and wrong fields give 400", async () => {
    for (const body of ["{", "", "[]", '{"stockQty":1.5}']) {
      const result = await send(body);
      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe("INVALID_INPUT");
    }
    expect(await send('{"stockQty":5}')).toEqual({ status: 200, body: { stockQty: 5 } });
  });

  test("an id that is not a UUID gives 404", async () => {
    const route = handle(async () => Response.json(parseId("abc")));
    const response = await route(new Request(url), undefined);
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  test("an unexpected error is logged but its text is not returned", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    const route = handle(async () => {
      throw new Error("duplicate key in table secret_table");
    });
    const response = await route(new Request(url), undefined);
    const body = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(body).error.code).toBe("INTERNAL");
    expect(body).not.toContain("secret_table");
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});

describe.skipIf(!testDatabaseUrl)("cafes", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  async function guest() {
    const created = await createGuest();
    cleanups.push(created.cleanup);
    return { ...created, id: created.userId, isAnonymous: true };
  }

  async function rows(sql: string, ...values: unknown[]) {
    return (await pool.query(sql, values)).rows;
  }

  // Everything the seed writes, by name instead of id, so two seeds can be compared.
  async function snapshot(cafeId: string) {
    return {
      cafe: await rows("SELECT name, is_demo FROM cafes WHERE id = $1", cafeId),
      ingredients: await rows(
        `SELECT name, uom, stock_qty, lead_time_days, shelf_life_days
         FROM ingredients WHERE cafe_id = $1 ORDER BY name`,
        cafeId,
      ),
      substitutes: await rows(
        `SELECT i.name, s.name AS substitute, x.ratio_percent
         FROM ingredient_substitutes x
         JOIN ingredients i ON i.id = x.ingredient_id
         JOIN ingredients s ON s.id = x.substitute_id
         WHERE i.cafe_id = $1`,
        cafeId,
      ),
      suppliers: await rows(
        "SELECT name, phone, shipping_cost FROM suppliers WHERE cafe_id = $1 ORDER BY name",
        cafeId,
      ),
      prices: await rows(
        `SELECT s.name AS supplier, i.name, p.pack_size, p.price_per_pack, p.min_order_packs
         FROM supplier_prices p
         JOIN suppliers s ON s.id = p.supplier_id
         JOIN ingredients i ON i.id = p.ingredient_id
         WHERE p.cafe_id = $1 ORDER BY 1, 2`,
        cafeId,
      ),
      recipes: await rows(
        `SELECT m.name AS menu, m.price, i.name, r.qty_per_serving
         FROM menu_items m
         JOIN recipe_items r ON r.menu_item_id = m.id
         JOIN ingredients i ON i.id = r.ingredient_id
         WHERE m.cafe_id = $1 ORDER BY 1, 3`,
        cafeId,
      ),
      sales: await rows(
        `SELECT m.name, d.sale_date::text, d.servings
         FROM daily_sales d JOIN menu_items m ON m.id = d.menu_item_id
         WHERE d.cafe_id = $1 ORDER BY 1, 2`,
        cafeId,
      ),
      orders: await rows(
        `SELECT s.name, o.status, o.shipping_cost, i.name AS item, x.packs, x.pack_size, x.price_per_pack
         FROM purchase_orders o
         JOIN suppliers s ON s.id = o.supplier_id
         JOIN purchase_order_items x ON x.purchase_order_id = o.id
         JOIN ingredients i ON i.id = x.ingredient_id
         WHERE o.cafe_id = $1`,
        cafeId,
      ),
    };
  }

  const reset = (headers: Headers) =>
    resetRoute(new Request(url, { method: "POST", headers }), undefined);

  test("a guest gets a complete demo cafe", async () => {
    const user = await guest();
    const data = await snapshot(await ensureCafe(user));

    expect(data.cafe).toEqual([{ name: "Kafe Contoh", is_demo: true }]);
    expect(data.ingredients).toHaveLength(10);
    expect(data.suppliers).toHaveLength(3);
    expect(data.substitutes.length).toBeGreaterThanOrEqual(1);

    const menus = new Set(data.recipes.map((row) => row.menu));
    expect(menus.size).toBeGreaterThanOrEqual(5);
    expect(menus.size).toBeLessThanOrEqual(8);

    const dates = [...new Set(data.sales.map((row) => row.sale_date))].sort();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format();
    expect(dates).toHaveLength(14);
    expect(dates.at(-1)).toBe(today);
    expect(data.sales).toHaveLength(menus.size * 14);
    expect(data.sales.every((row) => row.servings > 0)).toBe(true);

    // Every ingredient can be bought somewhere.
    expect(new Set(data.prices.map((row) => row.name)).size).toBe(10);
  });

  test("the milk data matches the demo story", async () => {
    const user = await guest();
    const cafeId = await ensureCafe(user);
    const data = await snapshot(cafeId);

    expect(data.ingredients.find((row) => row.name === "Susu UHT")).toEqual({
      name: "Susu UHT",
      uom: "ml",
      stock_qty: 24_000,
      lead_time_days: 1,
      shelf_life_days: 5,
    });
    const [{ used }] = await rows(
      `SELECT sum(d.servings * r.qty_per_serving)::int AS used
       FROM daily_sales d
       JOIN recipe_items r ON r.menu_item_id = d.menu_item_id
       JOIN ingredients i ON i.id = r.ingredient_id
       WHERE d.cafe_id = $1 AND i.name = 'Susu UHT'`,
      cafeId,
    );
    expect(used).toBe(168_000);

    const milkPrices = data.prices.filter((row) => row.name === "Susu UHT");
    expect(milkPrices.map((row) => [row.supplier, row.price_per_pack, row.min_order_packs])).toEqual([
      ["Pemasok A", 18_000, 60],
      ["Pemasok B", 19_500, 1],
      ["Pemasok C", 17_500, 12],
    ]);
    expect(data.suppliers.map((row) => row.shipping_cost)).toEqual([0, 15_000, 10_000]);
    expect(data.orders).toEqual([
      {
        name: "Pemasok C",
        status: "sent",
        shipping_cost: 10_000,
        item: "Susu UHT",
        packs: 36,
        pack_size: 1_000,
        price_per_pack: 17_500,
      },
    ]);
  });

  test("demo phone numbers cannot reach a real person", async () => {
    const user = await guest();
    const { suppliers } = await snapshot(await ensureCafe(user));
    for (const supplier of suppliers) expect(supplier.phone).toStartWith("620");
  });

  test("two first requests create one cafe", async () => {
    const user = await guest();
    const [first, second] = await Promise.all([ensureCafe(user), ensureCafe(user)]);
    expect(first).toBe(second);
    expect((await snapshot(first)).ingredients).toHaveLength(10);
  });

  test("a user who is not a guest gets an empty cafe", async () => {
    const user = await guest();
    const data = await snapshot(await ensureCafe({ id: user.id, isAnonymous: false }));
    expect(data.cafe).toEqual([{ name: "Kafe Saya", is_demo: false }]);
    expect(data.ingredients).toHaveLength(0);
  });

  test("a failed seed leaves nothing behind", async () => {
    const user = await guest();
    const attempt = withTransaction(async (db) => {
      const { rows: created } = await db.query(
        "INSERT INTO cafes (user_id, name, is_demo) VALUES ($1, 'Gagal', true) RETURNING id",
        [user.id],
      );
      await seedDemoData(db, created[0].id, user.id);
      throw new Error("stop");
    });
    await expect(attempt).rejects.toThrow("stop");
    expect(await rows("SELECT 1 FROM cafes WHERE user_id = $1", user.id)).toHaveLength(0);
  });

  test("reset restores the same data and keeps the usage count", async () => {
    const user = await guest();
    const cafeId = await createDemoCafe(user.id);
    const before = await snapshot(cafeId);

    // Change something in every area, including a proposal that logs point at.
    await rows("UPDATE cafes SET name = 'Diubah' WHERE id = $1", cafeId);
    await rows("UPDATE ingredients SET stock_qty = 1 WHERE cafe_id = $1", cafeId);
    await rows("UPDATE purchase_orders SET status = 'out_of_stock' WHERE cafe_id = $1", cafeId);
    await rows("DELETE FROM daily_sales WHERE cafe_id = $1", cafeId);
    const [proposal] = await rows(
      `INSERT INTO proposals (cafe_id, ingredient_id, type, summary)
       SELECT cafe_id, id, 'out_of_stock', 'Uji' FROM ingredients
       WHERE cafe_id = $1 AND name = 'Susu UHT' RETURNING id`,
      cafeId,
    );
    await rows(
      `INSERT INTO agent_logs (cafe_id, proposal_id, actor, action)
       VALUES ($1, $2, 'agent', 'agent_run'), ($1, $2, 'agent', 'check_stock')`,
      cafeId,
      proposal.id,
    );

    const response = await reset(user.headers);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      cafe: { id: cafeId, name: "Kafe Contoh", isDemo: true },
    });

    expect(await snapshot(cafeId)).toEqual(before);
    expect(await rows("SELECT action, proposal_id FROM agent_logs WHERE cafe_id = $1", cafeId)).toEqual([
      { action: "agent_run", proposal_id: null },
    ]);
    expect(await rows("SELECT 1 FROM proposals WHERE cafe_id = $1", cafeId)).toHaveLength(0);
  });

  test("reset refuses a real cafe and changes nothing", async () => {
    const user = await guest();
    const cafeId = await ensureCafe({ id: user.id, isAnonymous: false });
    await rows(
      `INSERT INTO ingredients (cafe_id, name, uom, stock_qty, lead_time_days, shelf_life_days)
       VALUES ($1, 'Kopi asli', 'gram', 500, 1, 30)`,
      cafeId,
    );

    const response = await reset(user.headers);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("NOT_DEMO");
    expect((await snapshot(cafeId)).ingredients).toHaveLength(1);
  });

  test("no session gives 401", async () => {
    const response = await reset(new Headers());
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
  });

  test("access follows master_access", async () => {
    const user = await guest();
    const request = new Request(url, { headers: user.headers });

    const access = await requireAccess(request, "purchase_orders", "approve");
    expect(access).toEqual({ userId: user.id, cafeId: await ensureCafe(user) });

    await expect(requireAccess(request, "proposals", "update")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    await expect(requireAccess(request, "not_a_menu", "view")).rejects.toMatchObject({ status: 403 });
  });
});

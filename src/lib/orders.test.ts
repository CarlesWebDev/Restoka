import { createGuest, testDatabaseUrl } from "./test-helpers";
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import type { PoolClient } from "pg";
import { POST as approveRoute } from "@/app/api/purchase-orders/[id]/approve/route";
import { POST as outOfStockRoute } from "@/app/api/purchase-orders/[id]/out-of-stock/route";
import { POST as rejectRoute } from "@/app/api/purchase-orders/[id]/reject/route";
import { GET as getRoute, PATCH as editRoute } from "@/app/api/purchase-orders/[id]/route";
import { POST as sendRoute } from "@/app/api/purchase-orders/[id]/send/route";
import { GET as listRoute } from "@/app/api/purchase-orders/route";
import { ensureCafe } from "./cafes";
import { pool } from "./db";
import type { Order } from "./orders";

const url = "http://localhost:3000/api/purchase-orders";

describe.skipIf(!testDatabaseUrl)("purchase orders", () => {
  type Guest = Awaited<ReturnType<typeof createGuest>> & { cafeId: string };
  const cleanups: (() => Promise<void>)[] = [];
  let owner: Guest;
  let stranger: Guest;

  beforeAll(async () => {
    [owner, stranger] = await Promise.all(
      [1, 2].map(async () => {
        const guest = await createGuest();
        cleanups.push(guest.cleanup);
        return { ...guest, cafeId: await ensureCafe({ id: guest.userId, isAnonymous: true }) };
      }),
    );
  });
  afterAll(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;

  async function call(route: Route, id: string, body?: unknown, guest = owner) {
    const response = await route(
      new Request(`${url}/${id}`, {
        method: body === undefined ? "GET" : "POST",
        headers: guest.headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) },
    );
    return { status: response.status, body: await response.json() };
  }

  const okOrder = async (route: Route, id: string, body?: unknown) => {
    const result = await call(route, id, body);
    expect(result.status).toBe(200);
    return result.body.order as Order;
  };

  // A draft to Supplier B for 36 L of milk, optionally replacing another order.
  async function draft(guest = owner, replacesOrderId: string | null = null): Promise<string> {
    const { rows } = await pool.query(
      `WITH o AS (
         INSERT INTO purchase_orders (cafe_id, supplier_id, shipping_cost, replaces_order_id)
         SELECT cafe_id, id, shipping_cost, $2 FROM suppliers WHERE cafe_id = $1 AND name = 'Pemasok B'
         RETURNING id, supplier_id
       ), x AS (
         INSERT INTO purchase_order_items (purchase_order_id, ingredient_id, pack_size, packs, price_per_pack)
         SELECT o.id, p.ingredient_id, p.pack_size, 36, p.price_per_pack
         FROM o JOIN supplier_prices p ON p.supplier_id = o.supplier_id
         JOIN ingredients i ON i.id = p.ingredient_id AND i.name = 'Susu UHT'
       )
       SELECT id FROM o`,
      [guest.cafeId, replacesOrderId],
    );
    return rows[0].id;
  }

  const current = (id: string) => okOrder(getRoute, id);

  async function logs(orderId: string) {
    const { rows } = await pool.query(
      "SELECT actor, action FROM agent_logs WHERE purchase_order_id = $1 ORDER BY id",
      [orderId],
    );
    return rows;
  }

  // The demo's order to Supplier C, which starts as sent.
  async function sentOrderId(guest = owner): Promise<string> {
    const { rows } = await pool.query(
      `SELECT o.id FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id
       WHERE o.cafe_id = $1 AND s.name = 'Pemasok C'`,
      [guest.cafeId],
    );
    return rows[0].id;
  }

  test("an order shows its items and total with shipping", async () => {
    const id = await draft();
    expect(await current(id)).toMatchObject({
      id,
      supplierName: "Pemasok B",
      status: "draft",
      shippingCost: 15_000,
      items: [{ name: "Susu UHT", uom: "ml", packSize: 1_000, packs: 36, pricePerPack: 19_500 }],
      totalCost: 717_000,
      approvedAt: null,
      sentAt: null,
    });

    const response = await listRoute(new Request(url, { headers: owner.headers }), undefined);
    const { orders } = await response.json();
    expect(orders.map((order: Order) => order.id)).toContain(id);
    expect(orders.every((order: Order) => typeof order.totalCost === "number")).toBe(true);
  });

  test("approve records who approved it and logs once", async () => {
    const id = await draft();
    const { version } = await current(id);
    const order = await okOrder(approveRoute, id, { version });
    expect(order.status).toBe("approved");
    expect(order.approvedAt).not.toBeNull();
    const { rows } = await pool.query("SELECT approved_by FROM purchase_orders WHERE id = $1", [id]);
    expect(rows[0].approved_by).toBe(owner.userId);
    expect(await logs(id)).toEqual([{ actor: "owner", action: "approve_order" }]);
  });

  test("reject works from draft and from approved", async () => {
    const fromDraft = await draft();
    expect((await okOrder(rejectRoute, fromDraft, { version: (await current(fromDraft)).version })).status).toBe(
      "rejected",
    );

    const fromApproved = await draft();
    const { version } = await okOrder(approveRoute, fromApproved, {
      version: (await current(fromApproved)).version,
    });
    expect((await okOrder(rejectRoute, fromApproved, { version })).status).toBe("rejected");
  });

  test("editing an approved order sends it back to draft", async () => {
    const id = await draft();
    const approved = await okOrder(approveRoute, id, { version: (await current(id)).version });
    const milk = approved.items[0].ingredientId;

    const edited = await okOrder(editRoute, id, {
      version: approved.version,
      note: "Kirim pagi",
      items: [{ ingredientId: milk, packs: 40 }],
    });
    expect(edited).toMatchObject({ status: "draft", note: "Kirim pagi", approvedAt: null });
    expect(edited.version).toBeGreaterThan(approved.version);
    expect(edited.items[0].packs).toBe(40);
    expect(edited.totalCost).toBe(40 * 19_500 + 15_000);
    const { rows } = await pool.query("SELECT approved_by FROM purchase_orders WHERE id = $1", [id]);
    expect(rows[0].approved_by).toBeNull();
    expect(await logs(id)).toEqual([
      { actor: "owner", action: "approve_order" },
      { actor: "owner", action: "edit_order" },
    ]);
  });

  test("a stale version is refused by every action and changes nothing", async () => {
    const id = await draft();
    const before = await current(id);
    const stale = { version: before.version - 1 };
    const milk = before.items[0].ingredientId;

    for (const [route, body] of [
      [approveRoute, stale],
      [rejectRoute, stale],
      [sendRoute, stale],
      [editRoute, { ...stale, items: [{ ingredientId: milk, packs: 1 }] }],
    ] as const) {
      const result = await call(route, id, body);
      expect(result.status).toBe(409);
      expect(result.body.error.code).toBe("ORDER_CHANGED");
    }
    expect(await current(id)).toEqual(before);
    expect(await logs(id)).toEqual([]);
  });

  test("an order cannot be sent without approval", async () => {
    const id = await draft();
    const result = await call(sendRoute, id, { version: (await current(id)).version });
    expect(result.status).toBe(409);
    expect(result.body.error.code).toBe("ORDER_STATUS_INVALID");
    expect((await current(id)).status).toBe("draft");
  });

  test("a double click approves and sends only once", async () => {
    const id = await draft();
    const { version } = await current(id);
    const approvals = await Promise.all([
      call(approveRoute, id, { version }),
      call(approveRoute, id, { version }),
    ]);
    expect(approvals.map((result) => result.status).sort()).toEqual([200, 409]);

    const sends = await Promise.all([call(sendRoute, id, { version }), call(sendRoute, id, { version })]);
    expect(sends.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(await logs(id)).toEqual([
      { actor: "owner", action: "approve_order" },
      { actor: "owner", action: "send_order" },
    ]);
  });

  test("another user's order is not found by any action", async () => {
    const id = await draft();
    const before = await current(id);
    const body = { version: before.version };
    for (const route of [approveRoute, rejectRoute, sendRoute, outOfStockRoute, editRoute] as Route[]) {
      const result = await call(route, id, route === editRoute ? { ...body, note: "x" } : body, stranger);
      expect(result.status).toBe(404);
    }
    expect((await call(getRoute, id, undefined, stranger)).status).toBe(404);
    expect(await current(id)).toEqual(before);
  });

  test("send returns a prefilled WhatsApp link", async () => {
    const id = await draft();
    const approved = await okOrder(approveRoute, id, { version: (await current(id)).version });
    const result = await call(sendRoute, id, { version: approved.version });
    expect(result.status).toBe(200);
    expect(result.body.order).toMatchObject({ status: "sent" });
    expect(result.body.order.sentAt).not.toBeNull();

    const link = new URL(result.body.whatsappUrl);
    expect(`${link.origin}${link.pathname}`).toBe("https://wa.me/6200000000002");
    const text = link.searchParams.get("text")!;
    expect(text).toContain("Halo Pemasok B, kami dari Kafe Contoh");
    expect(text).toContain("Susu UHT 36 x 1.000 ml");
    expect(text).toContain("Total Rp717.000, termasuk ongkir Rp15.000.");
  });

  test("out of stock only applies to a sent order", async () => {
    const id = await draft();
    const result = await call(outOfStockRoute, id, { version: (await current(id)).version });
    expect(result.status).toBe(409);
    expect(result.body.error.code).toBe("ORDER_STATUS_INVALID");
  });

  test("sending a replacement marks the out-of-stock order as replaced", async () => {
    const old = await sentOrderId();
    const marked = await okOrder(outOfStockRoute, old, { version: (await current(old)).version });
    expect(marked.status).toBe("out_of_stock");

    const id = await draft(owner, old);
    expect((await current(id)).replacesOrderId).toBe(old);
    const approved = await okOrder(approveRoute, id, { version: (await current(id)).version });
    await okOrder(sendRoute, id, { version: approved.version });

    expect((await current(old)).status).toBe("replaced");
    expect(await logs(old)).toEqual([
      { actor: "owner", action: "mark_out_of_stock" },
      { actor: "owner", action: "replace_order" },
    ]);
  });

  test("if the log cannot be written, the status change is undone", async () => {
    const id = await draft();
    const { version } = await current(id);
    const connect = pool.connect.bind(pool);
    // Only transactions call connect() without a callback; pool.query passes one.
    // The first log insert fails, then the client gets its own query back, because
    // it returns to the pool and later tests reuse it.
    const spy = spyOn(pool, "connect").mockImplementation(((...args: unknown[]) => {
      if (args.length) return (connect as (...a: unknown[]) => unknown)(...args);
      return connect().then((client) => {
        const query = client.query;
        client.query = ((text: unknown, ...rest: unknown[]) => {
          if (typeof text === "string" && text.includes("INSERT INTO agent_logs")) {
            client.query = query;
            return Promise.reject(new Error("log failed"));
          }
          return (query as (...a: unknown[]) => unknown).call(client, text, ...rest);
        }) as PoolClient["query"];
        return client;
      });
    }) as unknown as typeof pool.connect);
    const log = spyOn(console, "error").mockImplementation(() => {});

    const result = await call(approveRoute, id, { version });
    spy.mockRestore();
    log.mockRestore();

    expect(result.status).toBe(500);
    expect((await current(id)).status).toBe("draft");
  });

  test("invalid edits give 400 and change nothing", async () => {
    const id = await draft();
    const before = await current(id);
    const milk = before.items[0].ingredientId;
    const v = before.version;
    for (const body of [
      { version: v },
      { version: v, items: [{ ingredientId: milk, packs: 0 }] },
      { version: v, items: [{ ingredientId: milk, packs: 10_001 }] },
      { version: v, items: [{ ingredientId: milk, packs: 2 }, { ingredientId: milk, packs: 3 }] },
      { version: v, items: [{ ingredientId: crypto.randomUUID(), packs: 2 }] },
      { version: v, items: [] },
      { version: "2", note: "x" },
    ]) {
      const result = await call(editRoute, id, body);
      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe("INVALID_INPUT");
    }
    expect(await current(id)).toEqual(before);
  });

  test("a sent order cannot be edited", async () => {
    const id = await sentOrderId(stranger);
    const order = await call(getRoute, id, undefined, stranger);
    const result = await call(editRoute, id, { version: order.body.order.version, note: "x" }, stranger);
    expect(result.status).toBe(409);
    expect(result.body.error.code).toBe("ORDER_STATUS_INVALID");
  });
});

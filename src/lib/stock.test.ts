import { createTestUser, testDatabaseUrl } from "./test-helpers";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { PATCH } from "@/app/api/ingredients/[id]/route";
import { GET } from "@/app/api/ingredients/route";
import { addPrice, createIngredient, createMenuItem, saveSales } from "./cafe-data";
import { ensureCafe } from "./cafes";
import { pool } from "./db";
import { calculateMenuImpact, getStock, type IngredientStock } from "./stock";
import { createStoryUser } from "./test-story";

const url = "http://localhost:3000/api/ingredients";

describe.skipIf(!testDatabaseUrl)("stock", () => {
  type Account = { userId: string; headers: Headers; cafeId: string };
  const cleanups: (() => Promise<void>)[] = [];
  type StoryAccount = Awaited<ReturnType<typeof createStoryUser>>;
  let story: StoryAccount; // the out-of-stock story
  let other: StoryAccount; // the same story in another cafe

  async function newStory(): Promise<StoryAccount> {
    const user = await createStoryUser();
    cleanups.push(user.cleanup);
    return user;
  }

  async function newEmpty(): Promise<Account> {
    const user = await createTestUser();
    cleanups.push(user.cleanup);
    return { ...user, cafeId: await ensureCafe({ id: user.userId }) };
  }

  beforeAll(async () => {
    [story, other] = await Promise.all([newStory(), newStory()]);
  }, 30_000); // building each story takes many database round trips
  afterAll(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  async function list(account: Account): Promise<IngredientStock[]> {
    const response = await GET(new Request(url, { headers: account.headers }), undefined);
    expect(response.status).toBe(200);
    return (await response.json()).ingredients;
  }

  const patch = (account: Account, id: string, body: unknown) =>
    PATCH(
      new Request(`${url}/${id}`, {
        method: "PATCH",
        headers: account.headers,
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) },
    );

  const byName = (items: IngredientStock[], name: string) =>
    items.find((item) => item.name === name)!;

  test("milk is critical and shows its substitute", async () => {
    const items = await list(story);
    expect(items).toHaveLength(3);
    const milk = byName(items, "Susu UHT");
    expect(milk).toMatchObject({
      uom: "ml",
      stockQty: 24_000,
      leadTimeDays: 1,
      shelfLifeDays: 5,
      dailyUsage: 12_000,
      daysLeft: 2,
      status: "critical",
      substitutes: [
        {
          ingredientId: byName(items, "Susu oat").id,
          name: "Susu oat",
          stockQty: 6_000,
          ratioPercent: 100,
          note: "Rasa sedikit lebih manis",
        },
      ],
    });
    expect(new Date(milk.stockUpdatedAt).toISOString()).toBe(milk.stockUpdatedAt);
    // 3,500 g at 750 g a day lasts more than 4 days.
    expect(byName(items, "Bubuk cokelat")).toMatchObject({ dailyUsage: 750, status: "safe" });
  });

  test("an ingredient without sales has no estimate", async () => {
    expect(byName(await list(story), "Susu oat")).toMatchObject({
      dailyUsage: null,
      daysLeft: null,
      status: null,
      substitutes: [],
    });
  });

  // A cafe with one ingredient (100 ml per serving) and the given sales.
  async function cafeWithSales(sales: Record<string, number>) {
    const account = await newEmpty();
    const milk = await createIngredient(account.cafeId, {
      name: "Susu", uom: "ml", stockQty: 24_000, leadTimeDays: 1, shelfLifeDays: 5,
    });
    const latte = await createMenuItem(account.cafeId, {
      name: "Latte", price: 20_000, recipe: [{ ingredientId: milk, qtyPerServing: 100 }],
    });
    for (const [date, servings] of Object.entries(sales)) {
      await saveSales(account.cafeId, { date, sales: [{ menuItemId: latte.id, servings }] });
    }
    return account;
  }

  test("three days of sales divide by three, not fourteen", async () => {
    const account = await cafeWithSales({ "2026-12-01": 100, "2026-12-02": 120, "2026-12-03": 140 });
    expect((await list(account))[0]).toMatchObject({ dailyUsage: 12_000, daysLeft: 2 });
  });

  test("a day without sales between two sale dates still counts as a day", async () => {
    const account = await cafeWithSales({ "2026-12-01": 100, "2026-12-04": 100 });
    expect((await list(account))[0].dailyUsage).toBe(5_000);
  });

  test("only the 14 days up to the latest sale date count", async () => {
    // 1 December is 14 days before the 15th, so it falls just outside the window.
    const account = await cafeWithSales({ "2026-12-01": 9_999, "2026-12-02": 70, "2026-12-15": 70 });
    expect((await list(account))[0].dailyUsage).toBe(1_000);
  });

  test("an empty cafe has an empty list", async () => {
    expect(await list(await newEmpty())).toEqual([]);
  });

  test("a stock count is saved and logged once", async () => {
    const before = byName(await list(other), "Susu UHT");
    const response = await patch(other, before.id, { stockQty: 30_000 });
    expect(response.status).toBe(200);
    const { ingredient } = await response.json();
    expect(ingredient).toMatchObject({ id: before.id, stockQty: 30_000, daysLeft: 2.5, status: "low" });
    expect(Date.parse(ingredient.stockUpdatedAt)).toBeGreaterThan(Date.parse(before.stockUpdatedAt));

    const { rows } = await pool.query(
      "SELECT actor, action, detail FROM agent_logs WHERE cafe_id = $1",
      [other.cafeId],
    );
    expect(rows).toEqual([
      {
        actor: "owner",
        action: "update_stock",
        detail: { ingredientId: before.id, name: "Susu UHT", from: 24_000, to: 30_000 },
      },
    ]);
  });

  test("an invalid count gives 400 and changes nothing", async () => {
    const milk = byName(await list(story), "Susu UHT");
    for (const stockQty of [-1, 1.5, 3_000_000_000, "10", null]) {
      expect((await patch(story, milk.id, { stockQty })).status).toBe(400);
    }
    expect(byName(await list(story), "Susu UHT").stockQty).toBe(24_000);
  });

  test("another cafe's ingredient gives 404 and stays unchanged", async () => {
    const milk = byName(await list(story), "Susu UHT");
    const response = await patch(other, milk.id, { stockQty: 1 });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
    expect(byName(await list(story), "Susu UHT").stockQty).toBe(24_000);
    await expect(getStock(other.cafeId, milk.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await getStock(story.cafeId, milk.id)).map((item) => item.name)).toEqual(["Susu UHT"]);
  });

  test("no session gives 401", async () => {
    expect((await GET(new Request(url), undefined)).status).toBe(401);
    const id = crypto.randomUUID();
    expect((await patch({ ...story, headers: new Headers() }, id, { stockQty: 1 })).status).toBe(401);
  });

  test("a price increase shows the extra cost per serving of each menu item", async () => {
    const { milk, a } = other.story;
    await addPrice(other.cafeId, a, { ingredientId: milk, packSize: 1_000, pricePerPack: 22_000, minOrderPacks: 60 });
    // 4 rupiah more per ml: 150 ml in Kopi Susu, 200 ml in Cokelat Susu.
    expect(await calculateMenuImpact(other.cafeId, { ingredientId: milk, supplierId: a })).toEqual([
      { menuItemId: expect.any(String), name: "Cokelat Susu", price: 24_000, costChangePerServing: 800 },
      { menuItemId: expect.any(String), name: "Kopi Susu", price: 22_000, costChangePerServing: 600 },
    ]);
  });

  test("a supplier with only one price has no impact to show", async () => {
    const { milk, b } = story.story;
    expect(await calculateMenuImpact(story.cafeId, { ingredientId: milk, supplierId: b })).toEqual([]);
  });

  test("another cafe's supplier or ingredient gives NOT_FOUND", async () => {
    const mine = story.story;
    const theirs = other.story;
    for (const input of [
      { ingredientId: mine.milk, supplierId: theirs.a },
      { ingredientId: theirs.milk, supplierId: mine.a },
    ]) {
      await expect(calculateMenuImpact(story.cafeId, input)).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    }
  });
});

import { createTestUser, testDatabaseUrl } from "./test-helpers";
import { afterAll, describe, expect, test } from "bun:test";
import { GET as ingredientsRoute, POST as addIngredient } from "@/app/api/ingredients/route";
import { GET as orderRoute } from "@/app/api/purchase-orders/[id]/route";
import { POST as sampleDataRoute } from "@/app/api/sample-data/route";

const url = "http://localhost:3000/api/sample-data";

describe.skipIf(!testDatabaseUrl)("sample data", () => {
  const cleanups: (() => Promise<unknown>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  async function user() {
    const created = await createTestUser();
    cleanups.push(created.cleanup);
    return created;
  }
  const fill = (headers?: Headers) => sampleDataRoute(new Request(url, { method: "POST", headers }), undefined);

  test("an empty business gets critical milk and a sent order to supplier C", async () => {
    const { headers } = await user();
    const response = await fill(headers);
    expect(response.status).toBe(201);
    const { sentOrderId } = await response.json();

    const { ingredients } = await (await ingredientsRoute(new Request(url, { headers }), undefined)).json();
    expect(ingredients.find((item: { name: string }) => item.name === "Susu UHT")).toMatchObject({
      stockQty: 24_000, dailyUsage: 12_000, daysLeft: 2, status: "critical",
    });
    const context = { params: Promise.resolve({ id: sentOrderId }) };
    const { order } = await (await orderRoute(new Request(url, { headers }), context)).json();
    expect(order).toMatchObject({ supplierName: "Pemasok C", status: "sent", totalCost: 640_000 });
  });

  test("a double click fills it once", async () => {
    const { headers } = await user();
    const statuses = (await Promise.all([fill(headers), fill(headers)])).map((response) => response.status);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  test("it never touches a business that has data", async () => {
    const { headers } = await user();
    const body = JSON.stringify({ name: "Oli mesin", uom: "ml", stockQty: 1, leadTimeDays: 1, shelfLifeDays: 3650 });
    await addIngredient(new Request(url, { method: "POST", headers, body }), undefined);
    const response = await fill(headers);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("NOT_EMPTY");
    const { ingredients } = await (await ingredientsRoute(new Request(url, { headers }), undefined)).json();
    expect(ingredients.map((item: { name: string }) => item.name)).toEqual(["Oli mesin"]);
  });

  test("no session gives 401", async () => {
    expect((await fill()).status).toBe(401);
  });
});

import { createTestUser, testDatabaseUrl } from "./test-helpers";
import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { z } from "zod";
import { GET as ingredientsRoute } from "@/app/api/ingredients/route";
import { handle, parseId, readJson, requireAccess } from "./api";
import { ensureCafe } from "./cafes";
import { pool } from "./db";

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

  async function user() {
    const created = await createTestUser();
    cleanups.push(created.cleanup);
    return { ...created, id: created.userId };
  }

  test("many first requests at once create one empty cafe", async () => {
    const owner = await user();
    const ids = await Promise.all(Array.from({ length: 8 }, () => ensureCafe(owner)));
    expect(new Set(ids).size).toBe(1);
    const { rows } = await pool.query(
      `SELECT c.name, (SELECT count(*)::int FROM ingredients WHERE cafe_id = c.id) AS ingredients
       FROM cafes c WHERE c.user_id = $1`,
      [owner.id],
    );
    expect(rows).toEqual([{ name: "Usaha Saya", ingredients: 0 }]);
  });

  test("no session gives 401", async () => {
    const response = await ingredientsRoute(new Request(url), undefined);
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
  });

  test("access follows master_access", async () => {
    const owner = await user();
    const request = new Request(url, { headers: owner.headers });

    const access = await requireAccess(request, "purchase_orders", "approve");
    expect(access).toEqual({ userId: owner.id, cafeId: await ensureCafe(owner) });

    await expect(requireAccess(request, "proposals", "update")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    await expect(requireAccess(request, "not_a_menu", "view")).rejects.toMatchObject({ status: 403 });
  });
});

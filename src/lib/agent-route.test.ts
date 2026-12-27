import { createTestUser, mockModel, testDatabaseUrl } from "./test-helpers";
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { POST } from "@/app/api/agent/route";
import { AGENT_RUNS_PER_CAFE } from "./agent";
import { pool } from "./db";
import { createStoryUser } from "./test-story";

describe.skipIf(!testDatabaseUrl)("POST /api/agent", () => {
  const cleanups: (() => Promise<void>)[] = [];
  let owner: Awaited<ReturnType<typeof createStoryUser>>;
  let stranger: Awaited<ReturnType<typeof createStoryUser>>;

  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createStoryUser(), createStoryUser()]);
    cleanups.push(owner.cleanup, stranger.cleanup);
  }, 30_000); // building each story takes many database round trips
  afterAll(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  const post = (body: unknown, headers = owner.headers) =>
    POST(
      new Request("http://localhost:3000/api/agent", { method: "POST", headers, body: JSON.stringify(body) }),
      undefined,
    );

  // For requests that must stop before the model: with no replies, any call fails.
  async function refused(body: unknown, headers?: Headers) {
    const model = mockModel([]);
    try {
      const response = await post(body, headers);
      expect(response.headers.get("content-type")).toContain("application/json");
      return { status: response.status, code: (await response.json()).error.code };
    } finally {
      model.restore();
    }
  }

  async function readEvents(response: Response) {
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    const text = await response.text();
    return text.trimEnd().split("\n\n").map((block) => {
      const [event, data] = block.split("\n");
      return { event: event.replace("event: ", ""), data: JSON.parse(data.replace("data: ", "")) };
    });
  }

  // Supplier C ran out. The model compares, proposes B, and drafts B.
  const restockReplies = (): Parameters<typeof mockModel>[0] => [
    { tool: "compare_suppliers", args: { ingredientId: owner.story.milk } },
    {
      tool: "create_proposal",
      args: {
        ingredientId: owner.story.milk,
        type: "out_of_stock",
        summary: "Pemasok C habis.",
        options: [{ type: "order", supplierId: owner.story.b, explanation: "Paling hemat.", isRecommended: true }],
      },
    },
    (results) => ({
      tool: "create_purchase_order_draft",
      args: { proposalOptionId: (results[1] as { options: { id: string }[] }).options[0].id },
    }),
    { text: "Pemasok B paling hemat." },
  ];
  const restockTools = ["compare_suppliers", "create_proposal", "create_purchase_order_draft"];

  test("no session gives 401", async () => {
    expect(await refused({}, new Headers())).toEqual({ status: 401, code: "UNAUTHENTICATED" });
  });

  test("viewing proposals is not enough: 403", async () => {
    // A role of its own, so the shared owner role is never touched.
    const role = `test-${crypto.randomUUID()}`;
    const viewer = await createTestUser();
    cleanups.push(async () => {
      await viewer.cleanup();
      await pool.query("DELETE FROM master_role WHERE code = $1", [role]);
    });
    await pool.query("INSERT INTO master_role (code, label) VALUES ($1, 'Uji')", [role]);
    await pool.query(
      `INSERT INTO master_access (role, menu, can_view)
       VALUES ($1, 'proposals', true), ($1, 'purchase_orders', true)`,
      [role],
    );
    await pool.query(`UPDATE "user" SET role = $2 WHERE id = $1`, [viewer.userId, role]);
    expect(await refused({}, viewer.headers)).toEqual({ status: 403, code: "FORBIDDEN" });
  }, 15_000);

  test("a bad body gives 400", async () => {
    for (const body of [
      [],
      { stream: "yes" },
      { sourceOrderId: "abc" },
      { excludeSupplierId: "" },
      { supplierMessage: "x".repeat(2_001) },
    ]) {
      expect(await refused(body)).toEqual({ status: 400, code: "INVALID_INPUT" });
    }
  }, 15_000);

  test("another cafe's order gives 404", async () => {
    expect(await refused({ sourceOrderId: stranger.story.sentOrderId })).toEqual({ status: 404, code: "NOT_FOUND" });
  });

  test("the usage limit is a normal 429, also when streaming is requested", async () => {
    await pool.query(
      `INSERT INTO agent_logs (cafe_id, actor, action)
       SELECT $1, 'agent', 'agent_run' FROM generate_series(1, $2)`,
      [stranger.cafeId, AGENT_RUNS_PER_CAFE],
    );
    expect(await refused({ stream: true }, stranger.headers)).toEqual({ status: 429, code: "AGENT_LIMIT" });
  });

  test("a run answers with JSON", async () => {
    const model = mockModel(restockReplies());
    try {
      const response = await post({ supplierMessage: "Susu habis.", excludeSupplierId: owner.story.c });
      expect(response.status).toBe(200);
      const { result } = await response.json();
      expect(result).toMatchObject({
        status: "action_proposed",
        proposalId: expect.any(String),
        draftOrder: { supplierId: owner.story.b, status: "draft", totalCost: 717_000 },
        summary: "Pemasok B paling hemat.",
        steps: restockTools.map((tool) => ({ tool, ok: true })),
      });
      // The supplier named in the request reached the tools.
      const offers = model.results()[0] as { supplierName: string }[];
      expect(offers.map((offer) => offer.supplierName)).toEqual(["Pemasok B", "Pemasok A"]);
    } finally {
      model.restore();
    }
  }, 15_000);

  test("a streamed run sends start, every step, then done", async () => {
    const model = mockModel(restockReplies());
    try {
      const events = await readEvents(await post({ stream: true, excludeSupplierId: owner.story.c }));
      expect(events.map(({ event, data }) => (event === "step" ? `${data.tool}:${data.status}` : event))).toEqual([
        "start",
        ...restockTools.flatMap((tool) => [`${tool}:running`, `${tool}:ok`]),
        "done",
      ]);
      const { result } = events.at(-1)!.data;
      expect(result).toMatchObject({ status: "action_proposed", draftOrder: { totalCost: 717_000 } });
      expect(result.runId).toBe(events[0].data.runId);
    } finally {
      model.restore();
    }
  }, 15_000);

  test("a gateway failure becomes an error event without the gateway's text", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    const model = mockModel([{ failure: "secret gateway detail" }]);
    try {
      const events = await readEvents(await post({ stream: true }));
      expect(events).toEqual([
        { event: "start", data: { runId: expect.any(String) } },
        {
          event: "error",
          data: { code: "INTERNAL", message: "Layanan AI sedang bermasalah. Coba lagi sebentar." },
        },
      ]);
    } finally {
      model.restore();
      log.mockRestore();
    }
  });
});

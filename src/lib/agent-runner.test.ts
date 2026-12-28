import { mockModel, testDatabaseUrl } from "./test-helpers";
import { afterAll, expect, spyOn, test } from "bun:test";
import { listLogs, startAgentRun } from "./agent";
import { parseSupplierMessage, runRestokaAgent } from "./agent-runner";
import { addPrice } from "./cafe-data";
import { getOrder, markOutOfStock } from "./orders";
import { getProposal } from "./proposals";
import { createStoryUser } from "./test-story";

const hasLlmKey = Boolean(process.env.DEEPSEEK_API_KEY);
const cleanups: (() => Promise<void>)[] = [];

afterAll(async () => {
  for (const cleanup of cleanups) await cleanup();
});

test.skipIf(!testDatabaseUrl || !hasLlmKey)(
  "story 1: low_stock proposes restock and drafts order",
  async () => {
    const account = await createStoryUser();
    cleanups.push(account.cleanup);
    const access = { userId: account.userId, cafeId: account.cafeId };

    const run = await startAgentRun(access, {
      supplierMessage: "Tolong periksa stok bahan yang kritis dan usulkan pemesanan ulang.",
    });
    const result = await runRestokaAgent(run);

    console.log("LOW_STOCK result:", JSON.stringify(result, null, 2));
    expect(result.proposalId).toBeTruthy();

    const proposal = await getProposal(account.cafeId, result.proposalId!);
    expect(proposal.type).toBe("low_stock");
    expect(proposal.options.length).toBeGreaterThanOrEqual(1);
    expect(proposal.options.some((o) => o.isRecommended)).toBe(true);
    expect(result.draftOrder).toBeTruthy();
    expect(result.draftOrder?.status).toBe("draft");

    const logs = await listLogs(account.cafeId, result.proposalId!);
    expect(logs.some((l) => l.action === "check_stock")).toBe(true);
    expect(logs.some((l) => l.action === "compare_suppliers")).toBe(true);
    expect(logs.some((l) => l.action === "create_proposal")).toBe(true);
  },
  60_000,
);

test.skipIf(!testDatabaseUrl || !hasLlmKey)(
  "story 2: out_of_stock excludes C, recommends B (Rp717,000), drafts B",
  async () => {
    const account = await createStoryUser();
    cleanups.push(account.cleanup);
    const access = { userId: account.userId, cafeId: account.cafeId };

    // Mark Supplier C's sent order as out of stock first.
    const oldOrder = await getOrder(account.cafeId, account.story.sentOrderId);
    await markOutOfStock(access, oldOrder.id, oldOrder.version);

    const run = await startAgentRun(access, {
      supplierMessage: "Maaf kak, susu UHT lagi kosong sampai minggu depan.",
      sourceOrderId: account.story.sentOrderId,
      excludeSupplierId: account.story.c,
    });
    const result = await runRestokaAgent(run);

    console.log("OUT_OF_STOCK result:", JSON.stringify(result, null, 2));
    expect(result.proposalId).toBeTruthy();

    const proposal = await getProposal(account.cafeId, result.proposalId!);
    expect(proposal.type).toBe("out_of_stock");

    const recommended = proposal.options.find((o) => o.isRecommended);
    expect(recommended).toBeTruthy();
    expect(recommended?.supplierId).toBe(account.story.b);
    expect(recommended?.totalCost).toBe(717_000);
    expect(recommended?.expectedWasteQty).toBe(0);

    const optionA = proposal.options.find((o) => o.supplierId === account.story.a);
    if (optionA) {
      expect(optionA.totalCost).toBe(1_080_000);
      expect(optionA.expectedWasteQty).toBe(12_000);
    }

    expect(result.draftOrder).toBeTruthy();
    expect(result.draftOrder?.supplierId).toBe(account.story.b);
    expect(result.draftOrder?.totalCost).toBe(717_000);
    expect(result.draftOrder?.replacesOrderId).toBe(account.story.sentOrderId);
  },
  60_000,
);

test.skipIf(!testDatabaseUrl || !hasLlmKey)(
  "story 3: price_increase calculates menu impact and proposes options",
  async () => {
    const account = await createStoryUser();
    cleanups.push(account.cleanup);
    const access = { userId: account.userId, cafeId: account.cafeId };

    // Owner saves the new price first (Supplier A raises milk 18,000 -> 22,000).
    await addPrice(account.cafeId, account.story.a, {
      ingredientId: account.story.milk,
      packSize: 1_000,
      pricePerPack: 22_000,
      minOrderPacks: 60,
    });

    const run = await startAgentRun(access, {
      supplierMessage: "Info kak, harga Susu UHT naik dari Rp18.000 menjadi Rp22.000 per liter.",
    });
    const result = await runRestokaAgent(run, {
      priceSupplierId: account.story.a,
    });

    console.log("PRICE_INCREASE result:", JSON.stringify(result, null, 2));
    expect(result.proposalId).toBeTruthy();

    const proposal = await getProposal(account.cafeId, result.proposalId!);
    expect(proposal.type).toBe("price_increase");
    expect(proposal.options.length).toBeGreaterThanOrEqual(1);

    const logs = await listLogs(account.cafeId, result.proposalId!);
    expect(logs.some((l) => l.action === "calculate_menu_impact")).toBe(true);
  },
  60_000,
);

// No key, network or database needed: fetch is replaced.
test("a gateway error is logged by status only and never reaches the user", async () => {
  const savedKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = "test-key";
  const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response("secret gateway detail", { status: 502 }),
  );
  const logSpy = spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(parseSupplierMessage("Susu habis")).rejects.toMatchObject({
      status: 500,
      code: "INTERNAL",
      message: "Layanan AI sedang bermasalah. Coba lagi sebentar.",
    });
    expect(fetchSpy.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    const logged = JSON.stringify(logSpy.mock.calls);
    expect(logged).toContain("502");
    expect(logged).not.toContain("secret gateway detail");
  } finally {
    fetchSpy.mockRestore();
    logSpy.mockRestore();
    if (savedKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = savedKey;
  }
});

test("a missing key does not show the variable name to the user", async () => {
  const savedKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = "";
  const logSpy = spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(parseSupplierMessage("Susu habis")).rejects.toMatchObject({
      code: "INTERNAL",
      message: "Layanan AI sedang bermasalah. Coba lagi sebentar.",
    });
  } finally {
    logSpy.mockRestore();
    if (savedKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = savedKey;
  }
});

test.skipIf(!testDatabaseUrl)(
  "the supplier that ran out stays excluded whatever the model sends",
  async () => {
    const account = await createStoryUser();
    cleanups.push(account.cleanup);
    const { milk, b, c } = account.story;
    const run = await startAgentRun(account, { supplierMessage: "Susu habis.", excludeSupplierId: c });
    const proposal = (supplierId: string) => ({
      tool: "create_proposal",
      args: {
        ingredientId: milk,
        type: "out_of_stock",
        summary: "Uji",
        options: [{ type: "order", supplierId, explanation: "Uji", isRecommended: true }],
      },
    });
    const model = mockModel([
      { tool: "compare_suppliers", args: { ingredientId: milk, excludeSupplierId: b } },
      { tool: "compare_suppliers", args: { ingredientId: milk, excludeSupplierId: "" } },
      { tool: "compare_suppliers", args: { ingredientId: milk } },
      proposal(c),
      proposal(b),
      { text: "Selesai." },
    ]);
    try {
      const result = await runRestokaAgent(run);
      const [other, empty, missing, refused] = model.results() as [
        { supplierName: string }[], { supplierName: string }[], { supplierName: string }[], object,
      ];
      for (const offers of [other, empty, missing]) {
        expect(offers.map((offer) => offer.supplierName)).toEqual(["Pemasok B", "Pemasok A"]);
      }
      expect(refused).toEqual({
        error: "INVALID_INPUT",
        message: "Pemasok ini sedang kehabisan stok. Pilih pemasok lain.",
      });
      // The model corrected itself, so the run still ends with a proposal.
      expect(result.status).toBe("action_proposed");
      expect(result.steps.map((step) => step.ok)).toEqual([true, true, true, false, true]);
    } finally {
      model.restore();
    }
  },
  30_000,
);

test.skipIf(!testDatabaseUrl)(
  "a low stock run without an excluded supplier drafts the cheapest one",
  async () => {
    const account = await createStoryUser();
    cleanups.push(account.cleanup);
    const { milk, c } = account.story;
    const run = await startAgentRun(account, { supplierMessage: "Cek stok." });
    const model = mockModel([
      { tool: "compare_suppliers", args: { ingredientId: milk, excludeSupplierId: "" } },
      {
        tool: "create_proposal",
        args: {
          ingredientId: milk,
          type: "low_stock",
          summary: "Uji",
          options: [{ type: "order", supplierId: c, explanation: "Uji", isRecommended: true }],
        },
      },
      (results) => ({
        tool: "create_purchase_order_draft",
        args: { proposalOptionId: (results[1] as { options: { id: string }[] }).options[0].id },
      }),
      { text: "Selesai." },
    ]);
    try {
      const result = await runRestokaAgent(run);
      expect(model.results()[0]).toHaveLength(3);
      expect(result.draftOrder).toMatchObject({ supplierId: c, totalCost: 640_000 });
    } finally {
      model.restore();
    }
  },
  30_000,
);

test.skipIf(!testDatabaseUrl)(
  "a tool name the model made up is not logged as an action",
  async () => {
    const account = await createStoryUser();
    cleanups.push(account.cleanup);
    const run = await startAgentRun(account, { supplierMessage: "Cek stok." });
    const model = mockModel([
      { tool: "agent_run", args: {} },
      { tool: "approve_order", args: {} },
      { text: "Selesai." },
    ]);
    try {
      const result = await runRestokaAgent(run);
      expect(result.steps).toEqual([
        { tool: "unknown_tool", ok: false },
        { tool: "unknown_tool", ok: false },
      ]);
      const logs = await listLogs(account.cafeId);
      // agent_run rows count toward the daily limit, so only the real start may be one.
      expect(logs.map((log) => log.action)).toEqual(["unknown_tool", "unknown_tool", "agent_run"]);
    } finally {
      model.restore();
    }
  },
  30_000,
);

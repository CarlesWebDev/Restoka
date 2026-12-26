import { testDatabaseUrl } from "./test-helpers";
import { afterAll, expect, test } from "bun:test";
import { listLogs, startAgentRun } from "./agent";
import { runRestokaAgent } from "./agent-runner";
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
    });
    const result = await runRestokaAgent(run, {
      excludeSupplierId: account.story.c,
    });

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

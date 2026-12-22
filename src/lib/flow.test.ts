import { createGuest, testDatabaseUrl } from "./test-helpers";
import { afterAll, expect, test } from "bun:test";
import { GET as logsRoute } from "@/app/api/agent-logs/route";
import { GET as ingredientsRoute } from "@/app/api/ingredients/route";
import { GET as proposalRoute } from "@/app/api/proposals/[id]/route";
import { POST as approveRoute } from "@/app/api/purchase-orders/[id]/approve/route";
import { POST as outOfStockRoute } from "@/app/api/purchase-orders/[id]/out-of-stock/route";
import { GET as orderRoute } from "@/app/api/purchase-orders/[id]/route";
import { POST as sendRoute } from "@/app/api/purchase-orders/[id]/send/route";
import { GET as ordersRoute } from "@/app/api/purchase-orders/route";
import { logTool, startAgentRun } from "./agent";
import { ensureCafe } from "./cafes";
import { createOrderDraft, type Order } from "./orders";
import { createProposal } from "./proposals";
import { compareSuppliers, getStock, type IngredientStock } from "./stock";

// The whole demo story, as the owner and the agent would go through it. The
// agent's choices are fixed here; the real agent makes them from the message.
const cleanups: (() => Promise<void>)[] = [];
afterAll(async () => {
  for (const cleanup of cleanups) await cleanup();
});

test.skipIf(!testDatabaseUrl)("from an out-of-stock order to a sent replacement", async () => {
  const guest = await createGuest();
  cleanups.push(guest.cleanup);
  const base = "http://localhost:3000/api";
  type Context = { params: Promise<{ id: string }> };
  type Route = (request: Request, context: Context) => Promise<Response>;

  async function call(route: Route, path: string, id?: string, body?: unknown) {
    const response = await route(
      new Request(`${base}/${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: guest.headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: id ?? "" }) },
    );
    expect(response.status).toBe(200);
    return response.json();
  }

  // 1. The owner opens the app. The demo cafe is created and milk is critical.
  const { ingredients } = await call(ingredientsRoute as Route, "ingredients");
  const milk = ingredients.find((item: IngredientStock) => item.name === "Susu UHT");
  expect(milk.status).toBe("critical");

  // 2. Supplier C cannot deliver. The owner marks the sent order out of stock.
  const { orders } = await call(ordersRoute as Route, "purchase-orders");
  const old: Order = orders[0];
  expect(old).toMatchObject({ supplierName: "Pemasok C", status: "sent" });
  await call(outOfStockRoute, `purchase-orders/${old.id}/out-of-stock`, old.id, { version: old.version });

  // 3. The agent works through the supplier message with its tools.
  const cafeId = await ensureCafe({ id: guest.userId, isAnonymous: true });
  const run = await startAgentRun(
    { userId: guest.userId, cafeId },
    { supplierMessage: "Maaf kak, susu UHT lagi kosong sampai minggu depan.", sourceOrderId: old.id },
  );
  await logTool(run, "check_stock", { ingredientId: milk.id }, () => getStock(cafeId, milk.id));
  const offers = await logTool(run, "compare_suppliers", { ingredientId: milk.id }, () =>
    compareSuppliers(cafeId, { ingredientId: milk.id, excludeSupplierId: old.supplierId }),
  );
  expect(offers.map((offer) => offer.supplierName)).toEqual(["Pemasok B", "Pemasok A"]);

  const proposalInput = {
    ingredientId: milk.id,
    type: "out_of_stock" as const,
    summary: "Pemasok C kehabisan susu. Pemasok B paling hemat untuk 4 hari.",
    options: offers.map((offer, index) => ({
      type: "order" as const,
      supplierId: offer.supplierId,
      explanation: `${offer.supplierName}: ${offer.wasteQty / 1_000} liter terbuang.`,
      isRecommended: index === 0,
    })),
  };
  const proposal = await logTool(run, "create_proposal", proposalInput, () =>
    createProposal(run, proposalInput),
  );
  const recommended = proposal.options.find((option) => option.isRecommended)!;
  const draft = await logTool(run, "create_purchase_order_draft", { proposalOptionId: recommended.id }, () =>
    createOrderDraft(cafeId, { proposalOptionId: recommended.id, actor: "agent" }),
  );
  expect(draft).toMatchObject({ supplierName: "Pemasok B", status: "draft", totalCost: 717_000 });

  // 4. The owner reads the proposal, approves the draft, and sends it.
  const { proposal: detail } = await call(proposalRoute, `proposals/${proposal.proposalId}`, proposal.proposalId);
  expect(detail.options[0].orders.map((order: Order) => order.id)).toEqual([draft.id]);

  const approved = await call(approveRoute, `purchase-orders/${draft.id}/approve`, draft.id, {
    version: draft.version,
  });
  const sent = await call(sendRoute, `purchase-orders/${draft.id}/send`, draft.id, {
    version: approved.order.version,
  });
  expect(sent.order).toMatchObject({ status: "sent", totalCost: 717_000, replacesOrderId: old.id });
  expect(sent.whatsappUrl).toStartWith("https://wa.me/6200000000002?text=");

  // 5. The old order is replaced, and the trail tells the whole story.
  const { order: oldNow } = await call(orderRoute, `purchase-orders/${old.id}`, old.id);
  expect(oldNow.status).toBe("replaced");

  const { logs } = await call(logsRoute as Route, `agent-logs?proposalId=${proposal.proposalId}`);
  expect(logs.map((log: { actor: string; action: string }) => `${log.actor}:${log.action}`).reverse()).toEqual([
    "agent:agent_run",
    "agent:check_stock",
    "agent:compare_suppliers",
    "agent:create_proposal",
    "agent:create_order_draft",
    "agent:create_purchase_order_draft",
  ]);
  const { logs: all } = await call(logsRoute as Route, "agent-logs");
  expect(all.map((log: { action: string }) => log.action).slice(0, 3)).toEqual([
    "replace_order",
    "send_order",
    "approve_order",
  ]);
}, 30_000); // about 20 database round trips, so the 5 s default is too tight

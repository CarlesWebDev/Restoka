import { z } from "zod";
import { handle, readJson, requireAccess } from "@/lib/api";
import { createOrderDraft, listOrders } from "@/lib/orders";

const createBody = z.object({ proposalOptionId: z.uuid() });

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "purchase_orders", "view");
  return Response.json({ orders: await listOrders(cafeId) });
});

// The owner picks an option, which may differ from the agent's recommendation.
export const POST = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "purchase_orders", "create");
  const { proposalOptionId } = await readJson(request, createBody);
  const order = await createOrderDraft(cafeId, { proposalOptionId, actor: "owner" });
  return Response.json({ order }, { status: 201 });
});

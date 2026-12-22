import { handle, requireAccess } from "@/lib/api";
import { listOrders } from "@/lib/orders";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "purchase_orders", "view");
  return Response.json({ orders: await listOrders(cafeId) });
});

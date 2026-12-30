import { handle, requireAccess } from "@/lib/api";
import { fillSampleData } from "@/lib/sample-data";

export const POST = handle(async (request) => {
  // It adds stock data and an order that is already approved, so it needs both rights.
  await requireAccess(request, "ingredients", "create");
  const access = await requireAccess(request, "purchase_orders", "approve");
  const { sentOrderId } = await fillSampleData(access);
  return Response.json({ sentOrderId }, { status: 201 });
});

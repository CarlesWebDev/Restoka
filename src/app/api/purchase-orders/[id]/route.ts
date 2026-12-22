import { handle, parseId, readJson, requireAccess, type IdContext } from "@/lib/api";
import { editBody, editOrder, getOrder } from "@/lib/orders";

export const GET = handle(async (request, { params }: IdContext) => {
  const { cafeId } = await requireAccess(request, "purchase_orders", "view");
  return Response.json({ order: await getOrder(cafeId, parseId((await params).id)) });
});

export const PATCH = handle(async (request, { params }: IdContext) => {
  const access = await requireAccess(request, "purchase_orders", "update");
  const id = parseId((await params).id);
  const body = await readJson(request, editBody);
  return Response.json({ order: await editOrder(access, id, body) });
});

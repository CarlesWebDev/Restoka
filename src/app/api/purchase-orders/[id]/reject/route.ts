import { handle, parseId, readJson, requireAccess, type IdContext } from "@/lib/api";
import { rejectOrder, versionBody } from "@/lib/orders";

export const POST = handle(async (request, { params }: IdContext) => {
  const access = await requireAccess(request, "purchase_orders", "approve");
  const id = parseId((await params).id);
  const { version } = await readJson(request, versionBody);
  return Response.json({ order: await rejectOrder(access, id, version) });
});

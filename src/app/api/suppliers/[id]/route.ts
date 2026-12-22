import { handle, parseId, readJson, requireAccess, type IdContext } from "@/lib/api";
import { supplierChangesBody, updateSupplier } from "@/lib/cafe-data";

export const PATCH = handle(async (request, { params }: IdContext) => {
  const { cafeId } = await requireAccess(request, "suppliers", "update");
  const id = parseId((await params).id);
  const changes = await readJson(request, supplierChangesBody);
  return Response.json({ supplier: await updateSupplier(cafeId, id, changes) });
});

import { handle, readJson, requireAccess } from "@/lib/api";
import { createSupplier, listSuppliers, newSupplierBody } from "@/lib/cafe-data";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "suppliers", "view");
  return Response.json({ suppliers: await listSuppliers(cafeId) });
});

export const POST = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "suppliers", "create");
  const supplier = await createSupplier(cafeId, await readJson(request, newSupplierBody));
  return Response.json({ supplier }, { status: 201 });
});

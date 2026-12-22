import { handle, parseId, readJson, requireAccess, type IdContext } from "@/lib/api";
import { addPrice, priceBody } from "@/lib/cafe-data";

export const POST = handle(async (request, { params }: IdContext) => {
  const { cafeId } = await requireAccess(request, "suppliers", "update");
  const id = parseId((await params).id);
  const supplier = await addPrice(cafeId, id, await readJson(request, priceBody));
  return Response.json({ supplier }, { status: 201 });
});

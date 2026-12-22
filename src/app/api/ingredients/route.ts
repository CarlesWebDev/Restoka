import { handle, requireAccess } from "@/lib/api";
import { getStock } from "@/lib/stock";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "ingredients", "view");
  return Response.json({ ingredients: await getStock(cafeId) });
});

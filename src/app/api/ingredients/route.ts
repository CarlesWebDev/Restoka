import { handle, readJson, requireAccess } from "@/lib/api";
import { createIngredient, newIngredientBody } from "@/lib/cafe-data";
import { getStock } from "@/lib/stock";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "ingredients", "view");
  return Response.json({ ingredients: await getStock(cafeId) });
});

export const POST = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "ingredients", "create");
  const id = await createIngredient(cafeId, await readJson(request, newIngredientBody));
  return Response.json({ ingredient: (await getStock(cafeId, id))[0] }, { status: 201 });
});

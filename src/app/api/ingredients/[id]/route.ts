import { handle, parseId, readJson, requireAccess, type IdContext } from "@/lib/api";
import { ingredientChangesBody } from "@/lib/cafe-data";
import { updateIngredient } from "@/lib/stock";

export const PATCH = handle(async (request, { params }: IdContext) => {
  const access = await requireAccess(request, "ingredients", "update");
  const id = parseId((await params).id);
  const changes = await readJson(request, ingredientChangesBody);
  return Response.json({ ingredient: await updateIngredient(access, id, changes) });
});

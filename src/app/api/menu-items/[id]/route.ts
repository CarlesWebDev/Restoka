import { handle, parseId, readJson, requireAccess, type IdContext } from "@/lib/api";
import { menuItemChangesBody, updateMenuItem } from "@/lib/cafe-data";

export const PATCH = handle(async (request, { params }: IdContext) => {
  const { cafeId } = await requireAccess(request, "menu_items", "update");
  const id = parseId((await params).id);
  const changes = await readJson(request, menuItemChangesBody);
  return Response.json({ menuItem: await updateMenuItem(cafeId, id, changes) });
});

import { handle, readJson, requireAccess } from "@/lib/api";
import { createMenuItem, listMenuItems, newMenuItemBody } from "@/lib/cafe-data";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "menu_items", "view");
  return Response.json({ menuItems: await listMenuItems(cafeId) });
});

export const POST = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "menu_items", "create");
  const menuItem = await createMenuItem(cafeId, await readJson(request, newMenuItemBody));
  return Response.json({ menuItem }, { status: 201 });
});

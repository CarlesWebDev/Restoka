import { handle, readJson, requireAccess } from "@/lib/api";
import { cafeBody, getCafe, renameCafe } from "@/lib/cafe-data";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "ingredients", "view");
  return Response.json({ cafe: await getCafe(cafeId) });
});

export const PATCH = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "ingredients", "update");
  const { name } = await readJson(request, cafeBody);
  return Response.json({ cafe: await renameCafe(cafeId, name) });
});

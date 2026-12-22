import { handle, readJson, requireAccess } from "@/lib/api";
import { listSales, salesBody, saveSales } from "@/lib/cafe-data";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "sales", "view");
  return Response.json({ sales: await listSales(cafeId) });
});

// PUT, because saving a day again replaces that day.
export const PUT = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "sales", "update");
  return Response.json(await saveSales(cafeId, await readJson(request, salesBody)));
});

import { handle, requireAccess } from "@/lib/api";
import { resetDemoCafe } from "@/lib/cafes";

export const POST = handle(async (request) => {
  const { userId } = await requireAccess(request, "ingredients", "update");
  return Response.json({ cafe: await resetDemoCafe(userId) });
});

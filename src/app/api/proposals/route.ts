import { handle, requireAccess } from "@/lib/api";
import { listProposals } from "@/lib/proposals";

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "proposals", "view");
  return Response.json({ proposals: await listProposals(cafeId) });
});

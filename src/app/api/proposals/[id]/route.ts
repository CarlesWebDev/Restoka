import { handle, parseId, requireAccess, type IdContext } from "@/lib/api";
import { getProposal } from "@/lib/proposals";

export const GET = handle(async (request, { params }: IdContext) => {
  const { cafeId } = await requireAccess(request, "proposals", "view");
  return Response.json({ proposal: await getProposal(cafeId, parseId((await params).id)) });
});

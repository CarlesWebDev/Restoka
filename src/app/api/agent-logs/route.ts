import { z } from "zod";
import { handle, requireAccess } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { listLogs } from "@/lib/agent";

const proposalId = z.uuid().optional();

export const GET = handle(async (request) => {
  const { cafeId } = await requireAccess(request, "agent_logs", "view");
  const filter = proposalId.safeParse(new URL(request.url).searchParams.get("proposalId") ?? undefined);
  if (!filter.success) throw new ApiError(400, "INVALID_INPUT", "Filter tidak valid.");
  return Response.json({ logs: await listLogs(cafeId, filter.data) });
});

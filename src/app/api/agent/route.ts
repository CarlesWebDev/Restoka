import { z } from "zod";
import { startAgentRun } from "@/lib/agent";
import { runRestokaAgent } from "@/lib/agent-runner";
import { handle, readJson, requireAccess } from "@/lib/api";

const agentRequestBody = z.object({
  supplierMessage: z.string().trim().max(2_000).optional(),
  sourceOrderId: z.uuid().optional(),
  excludeSupplierId: z.uuid().optional(),
  priceSupplierId: z.uuid().optional(),
});

const DEFAULT_LOW_STOCK_MESSAGE =
  "Tolong periksa stok bahan yang kritis dan usulkan pemesanan ulang.";

export const POST = handle(async (request) => {
  const access = await requireAccess(request, "proposals", "view");
  const body = await readJson(request, agentRequestBody);

  const supplierMessage = body.supplierMessage?.trim() || DEFAULT_LOW_STOCK_MESSAGE;
  const run = await startAgentRun(access, {
    supplierMessage,
    sourceOrderId: body.sourceOrderId,
  });

  const result = await runRestokaAgent(run, {
    excludeSupplierId: body.excludeSupplierId,
    priceSupplierId: body.priceSupplierId,
  });

  return Response.json({ result });
});

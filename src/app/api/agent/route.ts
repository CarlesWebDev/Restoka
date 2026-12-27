import { z } from "zod";
import { startAgentRun } from "@/lib/agent";
import { runRestokaAgent } from "@/lib/agent-runner";
import { ApiError } from "@/lib/api-error";
import { handle, readJson, requireAccess } from "@/lib/api";

const agentRequestBody = z.object({
  supplierMessage: z.string().trim().max(2_000).optional(),
  sourceOrderId: z.uuid().optional(),
  excludeSupplierId: z.uuid().optional(),
  priceSupplierId: z.uuid().optional(),
  stream: z.boolean().optional(),
});

const DEFAULT_LOW_STOCK_MESSAGE =
  "Tolong periksa stok bahan yang kritis dan usulkan pemesanan ulang.";

export const POST = handle(async (request) => {
  // The agent drafts purchase orders, so viewing proposals is not enough.
  const access = await requireAccess(request, "purchase_orders", "create");
  const body = await readJson(request, agentRequestBody);

  const supplierMessage = body.supplierMessage?.trim() || DEFAULT_LOW_STOCK_MESSAGE;
  const run = await startAgentRun(access, {
    supplierMessage,
    sourceOrderId: body.sourceOrderId,
  });

  const wantsStream =
    body.stream === true || request.headers.get("accept")?.includes("text/event-stream");

  if (!wantsStream) {
    const result = await runRestokaAgent(run, {
      excludeSupplierId: body.excludeSupplierId,
      priceSupplierId: body.priceSupplierId,
    });
    return Response.json({ result });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      send("start", { runId: run.runId });
      try {
        const result = await runRestokaAgent(run, {
          excludeSupplierId: body.excludeSupplierId,
          priceSupplierId: body.priceSupplierId,
          onProgress: (event) => send("step", event),
        });
        send("done", { result });
      } catch (error) {
        const payload =
          error instanceof ApiError
            ? { code: error.code, message: error.message }
            : { code: "INTERNAL", message: "Terjadi kesalahan. Coba lagi sebentar." };
        send("error", payload);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
});

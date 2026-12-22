import { z } from "zod";
import { handle, parseId, readJson, requireAccess } from "@/lib/api";
import { setStock } from "@/lib/stock";

// The limit keeps the value inside a Postgres integer.
const body = z.object({ stockQty: z.int().min(0).max(1_000_000_000) });

export const PATCH = handle(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const access = await requireAccess(request, "ingredients", "update");
  const id = parseId((await params).id);
  const { stockQty } = await readJson(request, body);
  return Response.json({ ingredient: await setStock(access, id, stockQty) });
});

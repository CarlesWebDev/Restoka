import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { ApiError } from "./api-error";
import { auth } from "./auth";
import { ensureCafe } from "./cafes";
import { pool } from "./db";

export type Access = { userId: string; cafeId: string };

// The second argument Next.js passes to a route handler under [id].
export type IdContext = { params: Promise<{ id: string }> };

// Fixed column names, so no caller can put its own text into the SQL below.
const accessColumns = {
  view: "can_view",
  create: "can_create",
  update: "can_update",
  approve: "can_approve",
} as const;

// Checks the session and the role's rights, then returns the ids every query must
// use. They come from the session, never from the request body or the model.
export async function requireAccess(
  request: Request,
  menu: string,
  action: keyof typeof accessColumns,
): Promise<Access> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Silakan masuk dulu.");

  const { rows } = await pool.query(
    `SELECT a.${accessColumns[action]} AS allowed
     FROM "user" u JOIN master_access a ON a.role = u.role
     WHERE u.id = $1 AND a.menu = $2`,
    [session.user.id, menu],
  );
  if (!rows[0]?.allowed) {
    throw new ApiError(403, "FORBIDDEN", "Kamu tidak punya akses untuk ini.");
  }

  return { userId: session.user.id, cafeId: await ensureCafe(session.user) };
}

// Wraps a route handler so every error has the same shape and no database error
// text reaches the browser.
export function handle<C>(run: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C): Promise<Response> => {
    try {
      return await run(request, context);
    } catch (error) {
      // Next.js uses thrown values as signals. Let those through.
      unstable_rethrow(error);
      if (error instanceof ApiError) {
        return errorResponse(error.status, error.code, error.message);
      }
      console.error("Unexpected API error", error);
      return errorResponse(500, "INTERNAL", "Terjadi kesalahan. Coba lagi sebentar.");
    }
  };
}

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

// Postgres raises an error for a malformed UUID, so check it before any query.
export function parseId(value: unknown): string {
  const id = z.uuid().safeParse(value);
  if (!id.success) throw new ApiError(404, "NOT_FOUND", "Data tidak ditemukan.");
  return id.data;
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body = await request.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError(400, "INVALID_INPUT", "Data yang dikirim tidak valid.");
  }
  return result.data;
}

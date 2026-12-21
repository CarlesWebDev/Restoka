import { connection } from "next/server";
import { pool } from "@/lib/db";

export async function GET() {
  // Run per request. Otherwise next build could store one result and keep serving it.
  await connection();
  try {
    await pool.query("SELECT 1");
    return Response.json({ database: "ok" });
  } catch (error) {
    console.error("Health check failed", error);
    return Response.json({ database: "error" }, { status: 503 });
  }
}

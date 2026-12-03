import { query } from "../../lib/db.mjs";

export async function GET() {
  const headers = { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" };
  try {
    await query("SELECT 1 FROM employees LIMIT 1");
    return new Response("ok\n", { headers });
  } catch {
    return new Response("unavailable\n", { status: 503, headers });
  }
}

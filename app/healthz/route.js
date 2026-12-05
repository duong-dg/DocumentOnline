import { query } from "../../lib/db.mjs";
import { releasePolicy } from "../../lib/release-policy.mjs";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";

export async function GET() {
  const headers = { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" };
  try {
    const migrationDirectory = releasePolicy ? "operations/db" : "db";
    const required = (await readdir(resolve(migrationDirectory))).filter(name => /^[0-9]+-[a-z-]+\.sql$/.test(name));
    const { rows:[state] } = await query("SELECT count(*)::int AS applied FROM schema_migrations WHERE name=ANY($1::text[])",[required]);
    if (required.length === 0 || state.applied !== required.length) return new Response("migration required\n", { status:503, headers });
    return new Response("ok\n", { headers });
  } catch {
    return new Response("unavailable\n", { status: 503, headers });
  }
}

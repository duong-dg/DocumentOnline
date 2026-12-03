import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import pg from "pg";

if (!process.env.DATABASE_URL && !process.env.PGHOST) {
  throw new Error("Cần DATABASE_URL hoặc thông số PGHOST, PGDATABASE, PGUSER, PGPASSWORD.");
}
const dir = new URL("../db/", import.meta.url);
const migrations = (await readdir(dir)).filter(name => /^[0-9]+-[a-z-]+\.sql$/.test(name)).sort();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(78110426)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL)");
  for (const name of migrations) {
    const sql = (await readFile(new URL(name, dir), "utf8")).replaceAll("\r\n", "\n");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const { rows: [applied] } = await client.query("SELECT checksum FROM schema_migrations WHERE name = $1", [name]);
    if (applied && applied.checksum !== checksum) throw new Error("Migration đã thay đổi: " + name);
    if (applied) continue;
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [name, checksum]);
  }
  await client.query("COMMIT");
  console.log("PostgreSQL đã đồng bộ schema.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

import pg from "pg";

let pool;
export function database() {
  if (!pool) pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, max: 10 });
  return pool;
}

export const query = (...args) => database().query(...args);
export async function transaction(run) {
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export const audit = (client, employee, action, document = null) =>
  client.query("INSERT INTO audit_events(actor_id, action, document_id) VALUES ($1,$2,$3)", [employee, action, document]);

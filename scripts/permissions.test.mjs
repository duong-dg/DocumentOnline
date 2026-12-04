import { strict as assert } from "node:assert";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import pg from "pg";

test("Quyền PostgreSQL mặc định từ chối, cấp theo người dùng hoặc nhóm và thu hồi", async () => {
  if (!process.env.DATABASE_URL && !process.env.PGHOST) throw new Error("Cần cấu hình cơ sở dữ liệu kiểm thử đã chạy migration.");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    const suffix = randomBytes(5).toString("hex");
    const add = async (sql, values) => (await client.query(sql, values)).rows[0].id;
    const employee = await add("INSERT INTO employees(username, display_name, password_hash, role) VALUES ($1, 'Fixture', 'fixture', 'employee') RETURNING id", ["fixture-" + suffix]);
    const folder = await add("INSERT INTO folders(name) VALUES ($1) RETURNING id", ["fixture-" + suffix]);
    const group = await add("INSERT INTO access_groups(name) VALUES ($1) RETURNING id", ["fixture-" + suffix]);
    const doc = await add("INSERT INTO documents(folder_id, title, created_by) VALUES ($1, 'Fixture', $2) RETURNING id", [folder, employee]);
    const allowed = async () => (await client.query("SELECT can_view_document($1, $2) AS allowed", [employee, doc])).rows[0].allowed;
    assert.equal(await allowed(), false);

    await client.query("INSERT INTO document_access VALUES ($1, $2)", [doc, employee]);
    assert.equal(await allowed(), true);
    await client.query("DELETE FROM document_access WHERE document_id = $1", [doc]);
    await client.query("INSERT INTO folder_access VALUES ($1, $2)", [folder, employee]);
    assert.equal(await allowed(), true);
    await client.query("DELETE FROM folder_access WHERE folder_id = $1", [folder]);

    await client.query("INSERT INTO document_group_access VALUES ($1, $2)", [doc, group]);
    assert.equal(await allowed(), false);
    await client.query("INSERT INTO group_members VALUES ($1, $2)", [group, employee]);
    assert.equal(await allowed(), true);
    await client.query("DELETE FROM document_group_access WHERE document_id = $1", [doc]);
    await client.query("INSERT INTO folder_group_access VALUES ($1, $2)", [folder, group]);
    assert.equal(await allowed(), true);
    const child = await add("INSERT INTO folders(name,parent_id) VALUES ('Child',$1) RETURNING id",[folder]);
    const grandchild = await add(`INSERT INTO folders(name,parent_id,inherit_parent_permissions)
      VALUES ('Grandchild',$1,true) RETURNING id`,[child]);
    await client.query("UPDATE documents SET folder_id=$1 WHERE id=$2",[grandchild,doc]);
    assert.equal(await allowed(), false);
    await client.query("UPDATE folders SET inherit_parent_permissions=true WHERE id=$1",[child]);
    assert.equal(await allowed(), true);
    await client.query("DELETE FROM folder_group_access WHERE folder_id=$1",[folder]);
    assert.equal(await allowed(), false);
    await client.query("UPDATE folders SET all_active=true WHERE id=$1",[folder]);
    assert.equal(await allowed(), true);
    await client.query("UPDATE employees SET active = false WHERE id = $1", [employee]);
    assert.equal(await allowed(), false);
    await client.query("UPDATE employees SET active = true WHERE id = $1", [employee]);
    await client.query("UPDATE documents SET trashed_at = now() WHERE id = $1", [doc]);
    assert.equal(await allowed(), false);
  } finally {
    try {
      await client.query("ROLLBACK");
    } finally {
      await client.end();
    }
  }
});

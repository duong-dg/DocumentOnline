import ExcelJS from "exceljs";
import yauzl from "yauzl";
import { randomBytes } from "node:crypto";
import { audit, query, transaction } from "./db.mjs";
import { passwordHash, validUsername, validEmail } from "./auth.mjs";
import { departmentPaths } from "./departments.mjs";

export const employeeColumns = ["Tên đăng nhập","Họ tên","Email","Phòng ban","Vai trò"];

export async function workbook(columns, rows, sheetName="Nhân viên") {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(sheetName);
  sheet.columns = columns.map(header => ({ header, width: 28 }));
  sheet.getRow(1).font = { bold:true };
  sheet.addRows(rows);
  return book.xlsx.writeBuffer();
}

async function checkZip(file) {
  const archive = await yauzl.fromBufferPromise(file,{ lazyEntries:true });
  let total = 0;
  try {
    if (archive.entryCount > 100) throw new Error("Too many entries");
    for await (const entry of archive.eachEntry()) {
      if (entry.fileName.endsWith("/")) continue;
      if (entry.uncompressedSize > 2 * 1024 * 1024) throw new Error("Large entry");
      const stream = await archive.openReadStreamPromise(entry);
      for await (const chunk of stream) {
        total += chunk.length;
        if (total > 4 * 1024 * 1024) throw new Error("Large archive");
      }
    }
  } finally {
    archive.close();
  }
}

export async function parseEmployees(bytes) {
  const data = Buffer.from(bytes);
  await checkZip(data);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(data);
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount > 101 || sheet.columnCount > 5 ||
      !employeeColumns.every((column, i) => sheet.getRow(1).getCell(i+1).value === column)) throw new Error("Invalid template");
  const entries = [];
  const seen = new Set();
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    const values = employeeColumns.map((_, i) => row.getCell(i+1).value);
    const fields = values.map(value => typeof value === "string" || typeof value === "number" ? String(value).trim() : "");
    if (!fields.some(Boolean) && values.every(value => value === null)) return;
    const [login, display, email, department, roleLabel] = fields;
    const username = login.toLowerCase();
    const role = {"nhân viên":"employee","người tải lên":"uploader",employee:"employee",uploader:"uploader"}[roleLabel.toLowerCase() || "employee"];
    let error = "";
    if (values.some(value => value !== null && typeof value === "object") || fields.some(value => value.includes("\0"))) error = "Dùng giá trị văn bản, không dùng công thức.";
    else if (!validUsername(username) || !display || display.length > 120) error = "Tên đăng nhập hoặc họ tên không hợp lệ.";
    else if (email && !validEmail(email)) error = "Email không hợp lệ.";
    else if (!["employee","uploader"].includes(role)) error = "Vai trò không hợp lệ.";
    else if (department.length > 1000) error = "Đường dẫn phòng ban quá dài.";
    else if (seen.has(username)) error = "Trùng tên đăng nhập trong file.";
    seen.add(username);
    entries.push({ index, username, display, email, department, role, error });
  });
  if (!entries.length) throw new Error("Empty worksheet");
  return entries;
}

export async function stageEmployees(user, file) {
  const entries = await parseEmployees(await file.arrayBuffer());
  const { rows:accounts } = await query("SELECT username FROM employees WHERE username=ANY($1::text[])", [entries.map(row => row.username.replaceAll("\0",""))]);
  const existing = new Set(accounts.map(row => row.username));
  const { rows:departments } = await query(`${departmentPaths} SELECT id,name,path FROM department_paths`);
  for (const row of entries) {
    const exact = departments.filter(department => department.path === row.department);
    const matches = exact.length ? exact : departments.filter(department => department.name === row.department);
    row.departmentId = matches.length === 1 ? matches[0].id : null;
    if (!row.error && existing.has(row.username)) row.error = "Tên đăng nhập đã tồn tại.";
    if (!row.error && row.department && !row.departmentId) row.error = matches.length > 1 ? "Có nhiều phòng ban trùng tên. Nhập đường dẫn đầy đủ." : "Phòng ban chưa tồn tại.";
  }
  const token = randomBytes(24).toString("hex");
  await query("DELETE FROM employee_imports WHERE expires_at<=now()");
  await query("INSERT INTO employee_imports(token,admin_id,rows) VALUES($1,$2,$3)", [token,user.id,JSON.stringify(entries)]);
  return "/?view=people&batch=" + token;
}

export async function readBatch(user, token) {
  if (!/^[0-9a-f]{48}$/.test(token || "")) return null;
  const { rows:[batch] } = await query("SELECT rows,completed FROM employee_imports WHERE token=$1 AND admin_id=$2 AND expires_at>now()", [token,user.id]);
  return batch || null;
}

export async function importEmployees(user, token) {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  return transaction(async client => {
    const { rows:[batch] } = await client.query("SELECT rows,completed FROM employee_imports WHERE token=$1 AND admin_id=$2 AND expires_at>now() FOR UPDATE", [token,user.id]);
    if (!batch || batch.completed) return null;
    const credentials = [];
    for (const entry of batch.rows) {
      if (entry.error) continue;
      const password = randomBytes(18).toString("base64url");
      const result = await client.query(`INSERT INTO employees(username,display_name,email,department_id,role,password_hash,must_change_password)
        VALUES($1,$2,$3,$4,$5,$6,true) ON CONFLICT(username) DO NOTHING`, [entry.username,entry.display,entry.email || null,
        entry.departmentId,entry.role,await passwordHash(password)]);
      if (!result.rowCount) entry.error = "Tên đăng nhập đã tồn tại khi xác nhận.";
      else credentials.push([entry.username,password]);
    }
    await client.query("UPDATE employee_imports SET rows=$2,completed=true WHERE token=$1", [token,JSON.stringify(batch.rows)]);
    await audit(client,user.id,"employee_import");
    return credentials;
  });
}

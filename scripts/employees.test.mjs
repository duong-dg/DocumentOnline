import assert from "node:assert/strict";
import test from "node:test";
import { employeeColumns, parseEmployees, workbook } from "../lib/employees.mjs";

test("Excel template supports optional email and reports invalid records", async () => {
  const file = await workbook(employeeColumns, [
    ["Reader.One","Hà Nguyễn","","","Nhân viên","Trưởng phòng"],
    ["reader.one","Tên trùng","staff@example.com","","employee"],
    ["writer","Người tải lên","not-email","","uploader"],
    ["admin.new","Không nhập admin","staff@example.com","","admin"]
  ]);
  const rows = await parseEmployees(file);
  assert.equal(rows[0].username,"reader.one");
  assert.equal(rows[0].email,"");
  assert.equal(rows[0].jobTitle,"Trưởng phòng");
  assert.equal(rows[0].error,"");
  assert.match(rows[1].error,/Trùng/);
  assert.match(rows[2].error,/Email/);
  assert.match(rows[3].error,/Vai trò/);
  const invalid = await workbook(["Wrong"], [["Value"]]);
  await assert.rejects(parseEmployees(invalid), /Invalid template/);
});

test("Excel accepts the previous five-column template",async()=>{
  const columns = employeeColumns.slice(0,-1);
  const [employee] = await parseEmployees(await workbook(columns,[["reader","Hà Nguyễn","","","Nhân viên"]]));
  assert.equal(employee.jobTitle,"");
  assert.equal(employee.error,"");
  const wrong = await workbook([...columns,"Cột khác"],[["reader","Hà Nguyễn","","","","A"]]);
  await assert.rejects(parseEmployees(wrong),/Invalid template/);
});

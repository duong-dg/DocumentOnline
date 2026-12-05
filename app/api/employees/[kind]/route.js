import { cookieName, sessionUser } from "../../../../lib/auth.mjs";
import { query } from "../../../../lib/db.mjs";
import { employeeColumns, readBatch, workbook } from "../../../../lib/employees.mjs";
import { departmentPaths } from "../../../../lib/departments.mjs";

export async function GET(request,{params}) {
  const user = await sessionUser(request.cookies.get(cookieName())?.value);
  if (user?.role !== "admin" || user.must_change_password) return new Response(null,{status:403});
  const {kind} = await params;
  let rows = [];
  let columns = employeeColumns;
  let jobTitles = [];
  if (kind === "list") {
    const { rows:accounts } = await query(`${departmentPaths} SELECT e.username,e.display_name,e.email,d.path AS department,e.role,e.job_title,e.active
      FROM employees e LEFT JOIN department_paths d ON d.id=e.department_id WHERE e.deleted_at IS NULL ORDER BY e.username`);
    columns = [...columns,"Trạng thái"];
    rows = accounts.map(e => [e.username,e.display_name,e.email,e.department,e.role,e.job_title,e.active ? "Hoạt động" : "Đã khóa"]);
  } else if (kind === "result") {
    const batch = await readBatch(user,request.nextUrl.searchParams.get("batch"));
    if (!batch?.completed) return new Response(null,{status:404});
    columns = [...columns,"Kết quả"];
    rows = batch.rows.map(e => [e.username,e.display,e.email,e.department,e.role,e.jobTitle || null,e.error || "Đã tạo"]);
  } else if (kind === "template") {
    jobTitles = (await query("SELECT name FROM job_titles ORDER BY name")).rows.map(title=>title.name);
  } else return new Response(null,{status:404});
  return new Response(await workbook(columns,rows,"Nhân viên",jobTitles),{headers:{
    "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition":`attachment; filename="employees-${kind}.xlsx"`,
    "Cache-Control":"private, no-store"
  }});
}

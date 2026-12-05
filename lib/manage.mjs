import { extname } from "node:path";
import { audit, query, transaction } from "./db.mjs";
import { passwordHash, validUsername, validPassword, validEmail } from "./auth.mjs";
import { departmentPaths } from "./departments.mjs";
import { notifyDocumentRecipients } from "./document-notices.mjs";
import { moduleEnabled } from "./modules.mjs";
import { imageExtensions, uploadImage } from "./upload-image.mjs";

export class AppError extends Error {}
export const invalid = message => { throw new AppError(message); };
export const id = value => typeof value === "string" && /^[1-9]\d{0,17}$/.test(value) ? value : null;
export const text = (form, key, max) => {
  const value = form.get(key);
  if (typeof value !== "string" || !value.trim() || value.trim().length > max || value.includes("\0")) invalid("Thông tin nhập không hợp lệ.");
  return value.trim();
};
export const optionalId = (form, key) => {
  const value = form.get(key);
  if (!value) return null;
  return id(value) || invalid("Mã hồ sơ không hợp lệ.");
};
export const selected = (form, key) => [...new Set(form.getAll(key).map(id))].filter(Boolean);
const uploadKinds = new Set([".pdf",".doc",".docx",".xls",".xlsx",".ppt",".pptx",".odt",".ods",".odp",".txt",".csv"]);
export const limit = 20 * 1024 * 1024;
export const admins = user => { if (user.role !== "admin") invalid("Bạn không có quyền thực hiện thao tác này."); };

async function employeeJobTitle(client,form) {
  const value = form.get("job_title");
  if (value === null) return null;
  if (typeof value !== "string" || value.includes("\0") || value.trim().length > 120) invalid("Chức vụ tối đa 120 ký tự.");
  const name = value.trim();
  if (!name) return null;
  const {rows:[title]} = await client.query("SELECT name FROM job_titles WHERE lower(name)=lower($1) FOR KEY SHARE",[name]);
  if (!title) invalid("Chọn chức vụ đã tạo trong danh mục.");
  return title.name;
}

export async function fileFrom(form, {allowImages=false}={}) {
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > limit) invalid("Chọn một tệp có dung lượng tối đa 20 MB.");
  const name = file.name.split(/[\\/]/).at(-1).replace(/[\x00-\x1f\x7f]/g, "").trim();
  const ext = extname(name).toLowerCase();
  if (name.length > 200) invalid("Tên tệp quá dài.");
  if (allowImages && Object.hasOwn(imageExtensions,ext)) {
    const image = await uploadImage(file,10 * 1024 * 1024);
    if (!image || image.media !== imageExtensions[ext]) invalid("Ảnh phải là PNG, JPEG hoặc WebP hợp lệ và tối đa 10 MB.");
    return [name,image.media,image.bytes];
  }
  if (!uploadKinds.has(ext)) invalid("Tên hoặc loại tệp không được hỗ trợ.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (ext === ".pdf" && bytes.subarray(0, 5).toString("ascii") !== "%PDF-") invalid("Nội dung tệp không có chữ ký PDF.");
  return [name, ext === ".pdf" ? "application/pdf" : "application/octet-stream", bytes];
}

export const actions = Object.freeze({
  async "catalog-delete"(user, form) {
    admins(user);
    const kind = form.get("kind");
    if (!moduleEnabled("documents") && ["folders","groups"].includes(kind)) invalid("Phân hệ Tài liệu chưa được bật.");
    const record = optionalId(form,"record");
    if (!record || !form.has("confirmed")) invalid("Xác nhận mục cần xóa.");
    const entries = { folders:["folders","folder"], people:["departments","department"], departments:["departments","department"],
      groups:["access_groups","group"], job_titles:["job_titles","job_title"] };
    if (!Object.hasOwn(entries,kind)) invalid("Mục cần xóa không hợp lệ.");
    const [table,event] = entries[kind];
    try {
      await transaction(async client => {
        const result = await client.query(`DELETE FROM ${table} WHERE id=$1`,[record]);
        if (!result.rowCount) invalid("Không tìm thấy mục cần xóa.");
        await audit(client,user.id,event + "_delete");
      });
    } catch (error) {
      if (error.code === "23503") invalid("Mục này vẫn đang được sử dụng. Hãy gỡ các liên kết trước khi xóa.");
      throw error;
    }
    return "/?view=" + (kind === "people" ? "departments" : kind === "job_titles" ? "job-titles" : kind);
  },
  async "job-title"(user,form) {
    admins(user);
    const name = text(form,"name",120);
    const selected = optionalId(form,"job_title_id");
    await transaction(async client => {
      const result = selected ? await client.query("UPDATE job_titles SET name=$2 WHERE id=$1",[selected,name]) :
        await client.query("INSERT INTO job_titles(name) VALUES($1)",[name]);
      if (!result.rowCount) invalid("Không tìm thấy chức vụ.");
      await audit(client,user.id,selected ? "job_title_update" : "job_title_create");
    });
    return "/?view=job-titles";
  },
  async department(user, form) {
    admins(user);
    const name = text(form,"name",120);
    const selected = optionalId(form,"department");
    const parent = optionalId(form,"parent");
    const reviewPolicy = moduleEnabled("proposals") && form.has("proposal_reviewer_id");
    const reviewer = reviewPolicy ? optionalId(form,"proposal_reviewer_id") : null;
    const workPolicy = moduleEnabled("tasks") && form.has("work_lead_id");
    const lead = workPolicy ? optionalId(form,"work_lead_id") : null;
    await transaction(async client => {
      await client.query("SELECT pg_advisory_xact_lock(78110429)");
      const { rows:[structure] } = await client.query(`${departmentPaths}
        SELECT (SELECT ancestors FROM department_paths WHERE id=$1) AS parent_path,
          (SELECT cardinality(ancestors) FROM department_paths WHERE id=$2) AS current_depth,
          (SELECT max(cardinality(ancestors)) FROM department_paths WHERE $2=ANY(ancestors)) AS branch_depth`,[parent,selected]);
      if (parent && !structure.parent_path) invalid("Phòng ban cấp trên không tồn tại.");
      if (selected && !structure.current_depth) invalid("Phòng ban không tồn tại.");
      if (selected && structure.parent_path?.includes(selected)) invalid("Không thể chuyển phòng ban vào chính nó hoặc một cấp dưới.");
      const height = selected ? structure.branch_depth - structure.current_depth + 1 : 1;
      if ((structure.parent_path?.length || 0) + height > 8) invalid("Cơ cấu tổ chức tối đa 8 cấp.");
      if (reviewer && !(await client.query("SELECT can_review_proposal($1) AS allowed",[reviewer])).rows[0].allowed) {
        invalid("Người duyệt phòng ban phải có quyền duyệt tờ trình.");
      }
      if (lead && !(await client.query("SELECT employee_module_access($1,'tasks') AS allowed",[lead])).rows[0].allowed) {
        invalid("Người phụ trách phòng ban phải có quyền Giao việc.");
      }
      if (selected) await client.query(`UPDATE departments SET name=$2,parent_id=$3,
        proposal_reviewer_id=CASE WHEN $4 THEN $5 ELSE proposal_reviewer_id END,
        work_lead_id=CASE WHEN $6 THEN $7 ELSE work_lead_id END WHERE id=$1`,[selected,name,parent,reviewPolicy,reviewer,workPolicy,lead]);
      else await client.query("INSERT INTO departments(name,parent_id,proposal_reviewer_id,work_lead_id) VALUES ($1,$2,$3,$4)",
        [name,parent,reviewer,lead]);
      await audit(client,user.id,selected ? "department_update" : "department_create");
    });
    return "/?view=departments";
  },
  async employee(user, form) {
    admins(user);
    const username = text(form, "username", 40).toLowerCase();
    const display = text(form, "display", 120);
    const password = form.get("password");
    const role = form.get("role");
    const email = String(form.get("email") || "").trim();
    if (email && !validEmail(email)) invalid("Email không hợp lệ.");
    if (!validUsername(username) || typeof password !== "string" || !validPassword(password) ||
        !["employee","uploader","admin"].includes(role)) invalid("Tên đăng nhập, mật khẩu hoặc vai trò không hợp lệ.");
    const hashed = await passwordHash(password);
    await transaction(async client => {
      const jobTitle = await employeeJobTitle(client,form);
      await client.query(`INSERT INTO employees(username,display_name,password_hash,department_id,role,email,job_title)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, [username, display, hashed, optionalId(form,"department"), role,email || null,jobTitle]);
      await audit(client, user.id, "employee_create");
    });
    return "/?view=people";
  },
  async "employee-update"(user, form) {
    admins(user);
    const employee = optionalId(form, "employee");
    const password = form.get("password");
    const email = String(form.get("email") || "").trim();
    const name = form.has("display_name") ? text(form,"display_name",120) : null;
    if (email && !validEmail(email)) invalid("Email không hợp lệ.");
    const reset = typeof password === "string" && password !== "";
    if (reset && !validPassword(password)) invalid("Mật khẩu mới phải dài 12–128 ký tự.");
    const hashed = reset ? await passwordHash(password) : null;
    await transaction(async client => {
      const jobTitle = await employeeJobTitle(client,form);
      const { rows:[before] } = await client.query("SELECT active,department_id FROM employees WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[employee]);
      const { rows } = await client.query(`UPDATE employees SET department_id=CASE WHEN $10 THEN $2 ELSE department_id END, active=CASE WHEN role='admin' THEN active ELSE $3 END,
        password_hash=CASE WHEN role='admin' THEN password_hash ELSE COALESCE($4,password_hash) END,
        email=CASE WHEN $5 THEN $6 ELSE email END, display_name=COALESCE($7,display_name),
        can_edit_profile=CASE WHEN $8 THEN $9 ELSE can_edit_profile END,
        job_title=CASE WHEN $11 THEN $12 ELSE job_title END WHERE id=$1 AND deleted_at IS NULL RETURNING role,active,department_id`,
        [employee, optionalId(form, "department"), form.has("active"), hashed,form.has("email"),email || null,name,
          form.has("profile_policy"),form.has("can_edit_profile"),form.has("department"),form.has("job_title"),jobTitle]);
      if (!rows.length) invalid("Không thể thay đổi tài khoản này.");
      if (rows[0].active && (!before.active || before.department_id !== rows[0].department_id)) await notifyDocumentRecipients(client,{employee});
      if (reset || form.has("email") || !form.has("active")) await client.query("DELETE FROM password_resets WHERE employee_id=$1", [employee]);
      if (rows[0].role !== "admin" && (reset || !form.has("active"))) await client.query("DELETE FROM sessions WHERE employee_id=$1", [employee]);
      await audit(client, user.id, "employee_update");
    });
    return "/?view=people";
  },
  async "employee-permissions"(user, form) {
    admins(user);
    const employee = optionalId(form,"employee");
    const department = optionalId(form,"department");
    const documents = moduleEnabled("documents");
    const role = documents ? form.get("role") : null;
    if (!employee || (role !== null && !["employee","uploader"].includes(role))) invalid("Tài khoản hoặc vai trò không hợp lệ.");
    await transaction(async client => {
      const { rows:[account] } = await client.query("SELECT role FROM employees WHERE id=$1 AND deleted_at IS NULL FOR NO KEY UPDATE",[employee]);
      if (!account || (account.role === "admin" && role !== null)) invalid("Không thể thay đổi vai trò của tài khoản này.");
      if (documents) {
        const groups = selected(form,"group");
        const { rows:lockedGroups } = await client.query(`SELECT id FROM access_groups WHERE id=ANY($2::bigint[])
          OR id IN (SELECT group_id FROM group_members WHERE employee_id=$1) ORDER BY id FOR UPDATE`,[employee,groups]);
        const available = new Set(lockedGroups.map(group => group.id));
        if (groups.some(group => !available.has(group))) invalid("Nhóm quyền không còn tồn tại.");
        await client.query("DELETE FROM group_members WHERE employee_id=$1 AND group_id<>ALL($2::bigint[])",[employee,groups]);
        await client.query("INSERT INTO group_members (group_id,employee_id) SELECT unnest($2::bigint[]),$1::bigint ON CONFLICT DO NOTHING",[employee,groups]);
      }
      await client.query("UPDATE employees SET department_id=$2, role=COALESCE($3,role), can_edit_profile=$4 WHERE id=$1",
        [employee,department,role,form.has("can_edit_profile")]);
      if (moduleEnabled("proposals") && form.has("proposal_review_policy")) {
        await client.query("UPDATE employees SET can_review_proposals=$2 WHERE id=$1",[employee,form.has("can_review_proposals")]);
      }
      if (moduleEnabled("proposals") && form.has("proposal_cancel_policy")) {
        await client.query("UPDATE employees SET can_cancel_after_approval=$2 WHERE id=$1",[employee,form.has("can_cancel_after_approval")]);
      }
      if (account.role !== "admin" && moduleEnabled("tasks") && form.has("task_access_policy")) {
        const allowTasks = form.has("allow_tasks");
        await client.query("UPDATE employees SET allow_tasks=$2,can_assign_tasks=$3 WHERE id=$1",
          [employee,allowTasks,allowTasks && form.has("can_assign_tasks")]);
      }
      if (account.role !== "admin" && form.has("module_access_policy")) {
        await client.query(`UPDATE employees SET allow_documents=COALESCE($2,allow_documents),
          allow_proposals=COALESCE($3,allow_proposals) WHERE id=$1`,[employee,
          documents ? form.has("allow_documents") : null,moduleEnabled("proposals") ? form.has("allow_proposals") : null]);
      }
      await notifyDocumentRecipients(client,{employee});
      await audit(client,user.id,"employee_permissions");
    });
    return "/?view=people&saved=permissions";
  },
});

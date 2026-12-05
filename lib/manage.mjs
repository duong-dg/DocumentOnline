import { extname } from "node:path";
import { audit, query, transaction } from "./db.mjs";
import { passwordHash, validUsername, validPassword, validEmail } from "./auth.mjs";
import { folderPaths } from "./folders.mjs";
import { departmentPaths } from "./departments.mjs";
import { notifyDocumentRecipients } from "./document-notices.mjs";
import { moduleEnabled } from "./modules.mjs";
import { imageExtensions, uploadImage } from "./upload-image.mjs";

export class AppError extends Error {}
export const invalid = message => { throw new AppError(message); };
export const id = value => typeof value === "string" && /^[1-9]\d{0,17}$/.test(value) ? value : null;
const text = (form, key, max) => {
  const value = form.get(key);
  if (typeof value !== "string" || !value.trim() || value.trim().length > max || value.includes("\0")) invalid("Thông tin nhập không hợp lệ.");
  return value.trim();
};
const optionalId = (form, key) => {
  const value = form.get(key);
  if (!value) return null;
  return id(value) || invalid("Mã hồ sơ không hợp lệ.");
};
const selected = (form, key) => [...new Set(form.getAll(key).map(id))].filter(Boolean);
const uploadKinds = new Set([".pdf",".doc",".docx",".xls",".xlsx",".ppt",".pptx",".odt",".ods",".odp",".txt",".csv"]);
export const limit = 20 * 1024 * 1024;
const admins = user => { if (user.role !== "admin") invalid("Bạn không có quyền thực hiện thao tác này."); };
const uploading = user => { if (user.role === "employee") invalid("Bạn không có quyền tải tệp."); };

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
    const entries = { folders:["folders","folder"], people:["departments","department"], departments:["departments","department"], groups:["access_groups","group"] };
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
    return "/?view=" + (kind === "people" ? "departments" : kind);
  },
  async "document-move"(user, form) {
    admins(user);
    const document = optionalId(form,"document");
    const folder = optionalId(form,"folder");
    if (!document) invalid("Không tìm thấy tài liệu.");
    await transaction(async client => {
      const result = await client.query("UPDATE documents SET folder_id=$2 WHERE id=$1",[document,folder]);
      if (!result.rowCount) invalid("Không tìm thấy tài liệu.");
      await notifyDocumentRecipients(client,{document});
      await audit(client,user.id,"document_move",document);
    });
    return "/?view=" + (form.get("from") === "trash" ? "trash" : "access");
  },
  async upload(user, form) {
    uploading(user);
    const title = text(form, "title", 200);
    const folder = optionalId(form, "folder");
    const file = await fileFrom(form);
    return transaction(async client => {
      if (folder && !(await client.query("SELECT id FROM folders WHERE id=$2 AND ($3='admin' OR can_use_folder($1,id))",
        [user.id, folder, user.role])).rowCount) invalid("Bạn không có quyền sử dụng thư mục này.");
      const notify = form.get("notify") === "1";
      const { rows: [doc] } = await client.query(`INSERT INTO documents(title,folder_id,created_by,notify_on_access)
        VALUES ($1,$2,$3,$4) RETURNING id`, [title,folder,user.id,notify]);
      await client.query(`INSERT INTO document_versions(document_id,version,file_name,media_type,file_content,uploaded_by)
        VALUES ($1,1,$2,$3,$4,$5)`, [doc.id, ...file, user.id]);
      await client.query(`INSERT INTO document_access SELECT $1,id FROM employees
        WHERE id=$2 OR (role='admin' AND active)`, [doc.id, user.id]);
      if (notify) await notifyDocumentRecipients(client,{document:doc.id});
      await audit(client, user.id, "upload", doc.id);
      return "/documents/" + doc.id;
    });
  },
  async version(user, form) {
    uploading(user);
    const doc = optionalId(form, "document");
    const file = await fileFrom(form);
    return transaction(async client => {
      const { rowCount } = await client.query(`SELECT id FROM documents WHERE id=$1 AND can_view_document($2,id)
        AND (created_by=$2 OR $3='admin') FOR UPDATE`, [doc, user.id, user.role]);
      if (!rowCount) invalid("Không có quyền thay thế tệp.");
      await client.query(`INSERT INTO document_versions(document_id,version,file_name,media_type,file_content,uploaded_by)
        SELECT $1,COALESCE(max(version),0)+1,$2,$3,$4,$5 FROM document_versions WHERE document_id=$1`, [doc, ...file, user.id]);
      await audit(client, user.id, "version", doc);
      return "/documents/" + doc;
    });
  },
  async folder(user, form) {
    uploading(user);
    const name = text(form, "name", 120);
    const folder = optionalId(form, "folder");
    const parent = optionalId(form,"parent");
    if (folder) admins(user);
    if (!folder && !parent && user.role !== "admin") invalid("Chọn thư mục cha mà bạn có quyền sử dụng.");
    await transaction(async client => {
      if (folder) await client.query("UPDATE folders SET name=$1 WHERE id=$2", [name, folder]);
      else {
        if (parent) {
          const { rows:[target] } = await client.query(`${folderPaths}
            SELECT cardinality(p.ancestors) AS depth FROM folder_paths p JOIN folders f ON f.id=p.id
            WHERE f.id=$1 AND ($3='admin' OR can_use_folder($2,f.id)) FOR UPDATE OF f`,[parent,user.id,user.role]);
          if (!target || target.depth >= 8) invalid("Thư mục cha không khả dụng hoặc đã đạt tối đa 8 cấp.");
        }
        await client.query("INSERT INTO folders(name,parent_id,inherit_parent_permissions) VALUES ($1,$2::bigint,$2::bigint IS NOT NULL)", [name,parent]);
      }
      await audit(client, user.id, folder ? "folder_rename" : "folder_create");
    });
    return "/?view=folders";
  },
  async department(user, form) {
    admins(user);
    const name = text(form,"name",120);
    const selected = optionalId(form,"department");
    const parent = optionalId(form,"parent");
    const reviewPolicy = moduleEnabled("proposals") && form.has("proposal_reviewer_id");
    const reviewer = reviewPolicy ? optionalId(form,"proposal_reviewer_id") : null;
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
      if (selected) await client.query(`UPDATE departments SET name=$2,parent_id=$3,
        proposal_reviewer_id=CASE WHEN $4 THEN $5 ELSE proposal_reviewer_id END WHERE id=$1`,[selected,name,parent,reviewPolicy,reviewer]);
      else await client.query("INSERT INTO departments(name,parent_id,proposal_reviewer_id) VALUES ($1,$2,$3)",[name,parent,reviewer]);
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
      await client.query(`INSERT INTO employees(username,display_name,password_hash,department_id,role,email)
        VALUES ($1,$2,$3,$4,$5,$6)`, [username, display, hashed, optionalId(form,"department"), role,email || null]);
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
      const { rows:[before] } = await client.query("SELECT active,department_id FROM employees WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[employee]);
      const { rows } = await client.query(`UPDATE employees SET department_id=CASE WHEN $10 THEN $2 ELSE department_id END, active=CASE WHEN role='admin' THEN active ELSE $3 END,
        password_hash=CASE WHEN role='admin' THEN password_hash ELSE COALESCE($4,password_hash) END,
        email=CASE WHEN $5 THEN $6 ELSE email END, display_name=COALESCE($7,display_name),
        can_edit_profile=CASE WHEN $8 THEN $9 ELSE can_edit_profile END WHERE id=$1 AND deleted_at IS NULL RETURNING role,active,department_id`,
        [employee, optionalId(form, "department"), form.has("active"), hashed,form.has("email"),email || null,name,
          form.has("profile_policy"),form.has("can_edit_profile"),form.has("department")]);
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
  async group(user, form) {
    admins(user);
    const group = optionalId(form, "group");
    await transaction(async client => {
      if (group) {
        const lock = await client.query("SELECT id FROM access_groups WHERE id=$1 FOR UPDATE", [group]);
        if (!lock.rowCount) invalid("Không tìm thấy nhóm.");
        await client.query("DELETE FROM group_members WHERE group_id=$1", [group]);
        await client.query("INSERT INTO group_members SELECT $1,id FROM employees WHERE id=ANY($2::bigint[])", [group, selected(form,"employee")]);
        await notifyDocumentRecipients(client,{group});
      } else await client.query("INSERT INTO access_groups(name) VALUES($1)", [text(form, "name", 120)]);
      await audit(client, user.id, group ? "group_members" : "group_create");
    });
    return "/?view=groups";
  },
  async permissions(user, form) {
    admins(user);
    const folder = optionalId(form, "folder");
    const doc = optionalId(form, "document");
    if (Boolean(folder) === Boolean(doc)) invalid("Chọn một tài liệu hoặc một thư mục.");
    const [base, column, table] = folder ? ["folder","folder_id","folders"] : ["document","document_id","documents"];
    const ref = folder || doc;
    await transaction(async client => {
      if (!(await client.query(`SELECT id FROM ${table} WHERE id=$1 FOR UPDATE`, [ref])).rowCount) invalid("Không tìm thấy mục cần cấp quyền.");
      await client.query(`DELETE FROM ${base}_access WHERE ${column}=$1`, [ref]);
      await client.query(`DELETE FROM ${base}_group_access WHERE ${column}=$1`, [ref]);
      await client.query(`INSERT INTO ${base}_access SELECT $1,id FROM employees WHERE id=ANY($2::bigint[])`, [ref, selected(form,"employee")]);
      await client.query(`INSERT INTO ${base}_group_access SELECT $1,id FROM access_groups WHERE id=ANY($2::bigint[])`, [ref, selected(form,"group")]);
      if (form.has("permission_scopes") || form.has("all_active") || form.has("department")) {
        await client.query(`UPDATE ${table} SET all_active=$2 WHERE id=$1`,[ref,form.get("all_active") === "1"]);
        await client.query(`DELETE FROM ${base}_department_access WHERE ${column}=$1`,[ref]);
        await client.query(`INSERT INTO ${base}_department_access SELECT $1,id FROM departments WHERE id=ANY($2::bigint[])`,[ref,selected(form,"department")]);
      }
      if (folder && form.has("folder_inheritance")) {
        await client.query("UPDATE folders SET inherit_parent_permissions=$2 AND parent_id IS NOT NULL WHERE id=$1",
          [folder,form.get("inherit_parent_permissions") === "1"]);
      }
      await notifyDocumentRecipients(client,{document:doc,folder});
      await audit(client, user.id, folder ? "folder_permissions" : "document_permissions", doc);
    });
    return folder ? "/?view=folders" : "/?view=access";
  },
  async trash(user, form) {
    admins(user);
    const doc = optionalId(form, "document");
    const restore = form.get("restore") === "1";
    await transaction(async client => {
      const { rowCount } = await client.query(`UPDATE documents SET trashed_at=CASE WHEN $2 THEN NULL ELSE now() END
        WHERE id=$1 AND ((trashed_at IS NULL) != $2)`, [doc, restore]);
      if (!rowCount) invalid("Không tìm thấy tài liệu ở trạng thái cần cập nhật.");
      await audit(client, user.id, restore ? "restore" : "trash", doc);
    });
    return restore ? "/?view=trash" : "/?view=access";
  }
});

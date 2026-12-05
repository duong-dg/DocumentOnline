import { audit,transaction } from "./db.mjs";
import { admins,fileFrom,invalid,optionalId,selected,text } from "./manage.mjs";
import { folderPaths } from "./folders.mjs";
import { notifyDocumentRecipients } from "./document-notices.mjs";

const uploading = user => { if (user.role === "employee") invalid("Bạn không có quyền tải tệp."); };

export const documentActionHandlers = Object.freeze({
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

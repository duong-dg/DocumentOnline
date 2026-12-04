import { audit, transaction } from "./db.mjs";
import { uploadImage } from "./upload-image.mjs";
import { id, invalid } from "./manage.mjs";
import { moduleView } from "./modules.mjs";

export async function updateProfile(user,form) {
  const name = String(form.get("display_name") || "").trim();
  if (!name || name.length > 120 || /[\x00-\x1f]/.test(name)) invalid("Họ tên phải dài từ 1 đến 120 ký tự.");
  await transaction(async client => {
    const result = await client.query("UPDATE employees SET display_name=$2 WHERE id=$1 AND active AND deleted_at IS NULL AND can_edit_profile",[user.id,name]);
    if (!result.rowCount) invalid("Tài khoản không có quyền tự sửa hồ sơ.");
    await audit(client,user.id,"profile_update");
  });
  return moduleView("account",form.get("module"),{saved:"profile"});
}

export async function updateAvatar(user,form) {
  const target = form.get("employee");
  const adminOverride = Boolean(target && user.role === "admin");
  const employee = target ? id(target) : user.id;
  if (!employee || (target && !adminOverride)) invalid("Bạn không có quyền đổi ảnh tài khoản này.");
  const image = await uploadImage(form.get("avatar"));
  if (!image || (!image.bytes && !form.has("remove"))) invalid("Chọn ảnh PNG, JPEG hoặc WebP tối đa 1 MB.");
  await transaction(async client => {
    const result = await client.query(`UPDATE employees SET avatar=$2,avatar_media_type=$3
      WHERE id=$1 AND deleted_at IS NULL AND ($4 OR active)`,[employee,image.bytes,image.media,adminOverride]);
    if (!result.rowCount) invalid("Tài khoản không tồn tại hoặc không còn hoạt động.");
    await audit(client,user.id,"avatar_update");
  });
  return target ? "/?view=people&avatar=saved" : moduleView("account",form.get("module"),{saved:"avatar"});
}

export async function deleteEmployee(user,form) {
  const employee = id(form.get("employee"));
  if (user.role !== "admin" || !employee || user.id === employee || !form.has("confirmed")) invalid("Xác nhận tài khoản cần xóa.");
  await transaction(async client => {
    const removed = await client.query(`UPDATE employees SET active=false,deleted_at=now(),department_id=NULL,email=NULL,
      avatar=NULL,avatar_media_type=NULL WHERE id=$1 AND role!='admin' AND deleted_at IS NULL`,[employee]);
    if (!removed.rowCount) invalid("Không thể xóa tài khoản này.");
    for (const table of ["sessions","password_resets","group_members","document_access","folder_access"]) {
      await client.query(`DELETE FROM ${table} WHERE employee_id=$1`,[employee]);
    }
    await audit(client,user.id,"employee_delete");
  });
  return "/?view=people&removed=1";
}

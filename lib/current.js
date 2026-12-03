import { cookies } from "next/headers";
import { cookieName, sessionUser } from "./auth.mjs";
import { query } from "./db.mjs";

export async function viewer() {
  return sessionUser((await cookies()).get(cookieName())?.value);
}

export const rows = async (...args) => (await query(...args)).rows;
export const canUpload = user => user.role === "admin" || user.role === "uploader";

export const folderAccess = `(
  f.all_active
  OR EXISTS (SELECT 1 FROM folder_department_access a JOIN employees e ON e.department_id=a.department_id
    WHERE a.folder_id=f.id AND e.id=$1 AND e.active AND NOT e.must_change_password)
  OR EXISTS (SELECT 1 FROM folder_access a WHERE a.folder_id=f.id AND a.employee_id=$1)
  OR EXISTS (SELECT 1 FROM folder_group_access a JOIN group_members gm USING(group_id)
    WHERE a.folder_id=f.id AND gm.employee_id=$1)
)`;

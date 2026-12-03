import { cookieName, sessionUser } from "../../../../lib/auth.mjs";
import { query } from "../../../../lib/db.mjs";
import { id } from "../../../../lib/manage.mjs";

export async function GET(request,{params}) {
  const employee = id((await params).id);
  const user = await sessionUser(request.cookies.get(cookieName())?.value);
  const headers = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  if (!employee || !user || user.must_change_password || (user.id !== employee && user.role !== "admin")) return new Response(null,{status:404,headers});
  const {rows:[image]} = await query("SELECT avatar,avatar_media_type FROM employees WHERE id=$1 AND deleted_at IS NULL AND avatar IS NOT NULL",[employee]);
  if (!image) return new Response(null,{status:404,headers});
  return new Response(image.avatar,{headers:{...headers,"Content-Type":image.avatar_media_type}});
}

import { cookieName, sessionUser } from "../../../../lib/auth.mjs";
import { query } from "../../../../lib/db.mjs";

export async function GET(request) {
  const user = await sessionUser(request.cookies.get(cookieName())?.value);
  const headers = { "Cache-Control":"private, no-store" };
  if (!user || user.must_change_password) return Response.json({count:0},{status:401,headers});
  const { rows:[row] } = await query("SELECT count(*)::int AS count FROM notifications WHERE recipient_id=$1 AND read_at IS NULL",[user.id]);
  return Response.json(row,{headers});
}

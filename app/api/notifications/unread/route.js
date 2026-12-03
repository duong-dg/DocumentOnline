import { cookieName, sessionUser } from "../../../../lib/auth.mjs";
import { unreadNotices } from "../../../../lib/document-notices.mjs";

export async function GET(request) {
  const user = await sessionUser(request.cookies.get(cookieName())?.value);
  const headers = { "Cache-Control":"private, no-store" };
  if (!user || user.must_change_password) return Response.json({count:0},{status:401,headers});
  return Response.json(await unreadNotices(user.id),{headers});
}

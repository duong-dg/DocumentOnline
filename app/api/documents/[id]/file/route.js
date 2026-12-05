import { audit, transaction } from "../../../../../lib/db.mjs";
import { cookieName, sessionUser } from "../../../../../lib/auth.mjs";
import { id } from "../../../../../lib/manage.mjs";
import { canUseModule, moduleEnabled } from "../../../../../lib/modules.mjs";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" };

export async function GET(request, { params }) {
  if (!moduleEnabled("documents")) return new Response("Không tìm thấy tệp.",{status:404,headers});
  const doc = id((await params).id);
  const user = await sessionUser(request.cookies.get(cookieName())?.value);
  if (!user) return new Response("Cần đăng nhập.", { status: 401, headers });
  if (user.must_change_password) return new Response("Cần đổi mật khẩu tạm.", { status: 403, headers });
  if (!canUseModule(user,"documents")) return new Response("Không tìm thấy tệp.",{status:404,headers});
  const version = request.nextUrl.searchParams.get("v");
  if (!doc || (version !== null && (!/^[1-9][0-9]{0,8}$/.test(version)))) {
    return new Response("Không tìm thấy tệp.", { status: 404, headers });
  }
  const download = request.nextUrl.searchParams.has("download");
  const file = await transaction(async client => {
    const { rows: [item] } = await client.query(`SELECT file_name, media_type, file_content
      FROM document_versions WHERE document_id=$1 AND can_view_document($2,document_id)
      AND ($3::int IS NULL OR (version=$3 AND ($4::boolean OR version=(
        SELECT max(version) FROM document_versions WHERE document_id=$1
      )))) ORDER BY version DESC LIMIT 1`, [doc, user.id, version, user.role === "admin"]);
    if (item) await audit(client, user.id, download || item.media_type !== "application/pdf" ? "download" : "preview", doc);
    return item;
  });
  if (!file) return new Response("Không tìm thấy tệp.", { status: 404, headers });
  const inline = !download && file.media_type === "application/pdf";
  const filename = encodeURIComponent(file.file_name.toWellFormed()).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
  return new Response(file.file_content, { headers: { ...headers,
    "Content-Type": inline ? "application/pdf" : "application/octet-stream",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${filename}`,
    "Content-Length": String(file.file_content.length)
  } });
}

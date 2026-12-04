import { viewer, rows } from "../../../../../../lib/current";
import { id } from "../../../../../../lib/manage.mjs";
import { moduleEnabled } from "../../../../../../lib/modules.mjs";
import { previewImageTypes } from "../../../../../../lib/upload-image.mjs";

const headers = {
  "Cache-Control":"private, no-store",
  "Cross-Origin-Resource-Policy":"same-origin",
  "Content-Security-Policy":"sandbox; default-src 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options":"nosniff"
};
const missing = () => new Response("Không tìm thấy tệp.",{status:404,headers});

export async function GET(request,{params}) {
  if (!moduleEnabled("proposals")) return missing();
  const user = await viewer();
  if (!user) return new Response("Cần đăng nhập.",{status:401,headers});
  if (user.must_change_password) return new Response("Cần đổi mật khẩu tạm.",{status:403,headers});
  const path = await params;
  const proposal = id(path.id);
  const file = id(path.file);
  if (!proposal || !file) return missing();
  const [item] = await rows(`SELECT file_name,media_type,file_content FROM proposal_attachments
    WHERE proposal_id=$1 AND id=$2 AND can_view_proposal($3,proposal_id)`,[proposal,file,user.id]);
  if (!item) return missing();
  const filename = encodeURIComponent(item.file_name.toWellFormed()).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
  const inline = request.nextUrl.searchParams.get("preview") === "1" && previewImageTypes.has(item.media_type);
  return new Response(item.file_content,{headers:{...headers,"Content-Type":inline ? item.media_type : "application/octet-stream",
    "Content-Disposition":`${inline ? "inline" : "attachment"}; filename*=UTF-8''${filename}`,"Content-Length":String(item.file_content.length)}});
}

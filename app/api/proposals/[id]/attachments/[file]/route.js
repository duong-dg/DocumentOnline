import { viewer, rows } from "../../../../../../lib/current";
import { id } from "../../../../../../lib/manage.mjs";
import { canUseModule, moduleEnabled } from "../../../../../../lib/modules.mjs";
import { previewImageTypes } from "../../../../../../lib/upload-image.mjs";

const headers = {
  "Cache-Control":"private, no-store",
  "Cross-Origin-Resource-Policy":"same-origin",
  "Content-Security-Policy":"sandbox; default-src 'none'; frame-ancestors 'none'",
  "X-Frame-Options":"DENY",
  "X-Content-Type-Options":"nosniff"
};
const missing = () => new Response("Không tìm thấy tệp.",{status:404,headers});

async function attachmentResponse(request,params,includeContent) {
  if (!moduleEnabled("proposals")) return missing();
  const user = await viewer();
  if (!user) return new Response("Cần đăng nhập.",{status:401,headers});
  if (user.must_change_password) return new Response("Cần đổi mật khẩu tạm.",{status:403,headers});
  if (!canUseModule(user,"proposals")) return missing();
  const path = await params;
  const proposal = id(path.id);
  const file = id(path.file);
  if (!proposal || !file) return missing();
  const rawSubmission = request.nextUrl.searchParams.get("submission");
  const submission = id(rawSubmission);
  if (rawSubmission !== null && !submission) return missing();
  const preview = submission ? null : request.nextUrl.searchParams.get("preview");
  const previewTypes = preview === "pdf" ? ["application/pdf"] : preview === "1" ? [...previewImageTypes] : [];
  const [item] = await rows(`WITH allowed AS MATERIALIZED (
      SELECT id,proposal_id,file_name,media_type,octet_length(file_content) AS bytes,
        CASE WHEN $5::boolean THEN file_content END AS content,
        media_type=ANY($4::text[]) AS inline
      FROM proposal_attachments a WHERE a.proposal_id=$1 AND a.id=$2 AND can_view_proposal($3,a.proposal_id)
        AND CASE WHEN $6::bigint IS NULL THEN a.removed_at IS NULL ELSE EXISTS (
          SELECT 1 FROM proposal_submission_attachments s
          JOIN proposal_events h ON h.id=s.submission_id
          JOIN proposals p ON p.id=h.proposal_id
          WHERE s.submission_id=$6 AND s.attachment_id=a.id AND h.event='submitted'
            AND h.proposal_id=a.proposal_id AND p.author_id=$3
        ) END
    ), logged AS (
      INSERT INTO audit_events(actor_id,action,proposal_id,proposal_attachment_id)
      SELECT $3,'proposal_attachment_download',proposal_id,id FROM allowed WHERE $5 AND NOT inline
    )
    SELECT file_name,media_type,bytes,content,inline FROM allowed`,[proposal,file,user.id,previewTypes,includeContent,submission]);
  if (!item) return missing();
  const filename = encodeURIComponent(item.file_name.toWellFormed()).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
  const pdfHeaders = item.inline && item.media_type === "application/pdf" ? {
    "Content-Security-Policy":"default-src 'none'; frame-ancestors 'self'",
    "X-Frame-Options":"SAMEORIGIN"
  } : {};
  return new Response(item.content,{headers:{...headers,...pdfHeaders,"Content-Type":item.inline ? item.media_type : "application/octet-stream",
    "Content-Disposition":`${item.inline ? "inline" : "attachment"}; filename*=UTF-8''${filename}`,"Content-Length":String(item.bytes)}});
}

export const GET = (request,{params}) => attachmentResponse(request,params,true);
export const HEAD = (request,{params}) => attachmentResponse(request,params,false);

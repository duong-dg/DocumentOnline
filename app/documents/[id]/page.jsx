import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { action, day, FileInput, FileLinks, Shell, size } from "../../ui";
import { canUpload, rows, viewer } from "../../../lib/current";
import { id } from "../../../lib/manage.mjs";

export const dynamic = "force-dynamic";
export default async function DocumentPage({ params }) {
  const user = await viewer();
  if (!user || user.must_change_password) redirect("/");
  const docId = id((await params).id);
  if (!docId) notFound();
  const records = await rows(`SELECT d.id,d.title,d.created_by,v.version,v.file_name,v.media_type,v.uploaded_at,octet_length(v.file_content) AS bytes
    FROM documents d JOIN document_versions v ON v.document_id=d.id
    WHERE d.id=$1 AND can_view_document($2,d.id) ORDER BY v.version DESC`, [docId, user.id]);
  if (!records.length) notFound();
  return <Shell user={user} title={records[0].title}>
    <p className="back-link"><Link href="/">Về thư viện</Link></p>
    <section className="card form-card"><h2>Lịch sử phiên bản</h2><div className="admin-list">
      {records.map(version => <div className="detail-file" key={version.version}><div>
        <strong>Phiên bản {version.version}</strong><small>{size(version.bytes)} · {day(version.uploaded_at)}</small>
      </div><FileLinks document={docId} current={version} /></div>)}
    </div></section>
    {canUpload(user) && (user.role === "admin" || user.id === records[0].created_by) && <details className="card form-card admin-action">
      <summary>Tải phiên bản mới</summary><form action={action("version")} method="post" encType="multipart/form-data" className="stack admin-action-body">
        <input type="hidden" name="document" value={docId} /><FileInput /><button className="primary">Lưu phiên bản mới</button>
      </form></details>}
  </Shell>;
}

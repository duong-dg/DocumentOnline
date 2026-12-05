import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { action, day, fileAddress, FileInput, FileLinks, Shell, size } from "../../ui";
import { canUpload, rows, viewer } from "../../../lib/current";
import { id } from "../../../lib/manage.mjs";
import { documentsPath, canUseModule, moduleEnabled } from "../../../lib/modules.mjs";

export const dynamic = "force-dynamic";
export default async function DocumentPage({ params }) {
  if (!moduleEnabled("documents")) notFound();
  const user = await viewer();
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"documents")) notFound();
  const docId = id((await params).id);
  if (!docId) notFound();
  const admin = user.role === "admin";
  const records = await rows(`SELECT d.id,d.title,d.created_by,v.version,v.file_name,v.media_type,v.uploaded_at,octet_length(v.file_content) AS bytes
    FROM documents d JOIN document_versions v ON v.document_id=d.id
    WHERE d.id=$1 AND can_view_document($2,d.id) ORDER BY v.version DESC LIMIT $3::int`, [docId, user.id, admin ? null : 1]);
  if (!records.length) notFound();
  const current = records[0];
  if (!admin && (!canUpload(user) || user.id !== current.created_by)) redirect(fileAddress(docId));
  return <Shell user={user} title={current.title}>
    <p className="back-link"><Link href={documentsPath()}>Về thư viện</Link></p>
    {admin ? <section className="card form-card"><h2>Lịch sử phiên bản</h2><div className="admin-list">
      {records.map(version => <div className="detail-file" key={version.version}><div>
        <strong>Phiên bản {version.version}</strong><small>{size(version.bytes)} · {day(version.uploaded_at)}</small>
      </div><FileLinks document={docId} file={version} /></div>)}
    </div></section> : <section className="card form-card">
      <a className="button secondary" href={fileAddress(docId)} target="_blank" rel="noopener">Mở tài liệu hiện tại</a>
    </section>}
    <details className="card form-card admin-action">
      <summary>Tải phiên bản mới</summary><form action={action("version")} method="post" encType="multipart/form-data" className="stack admin-action-body">
        <input type="hidden" name="document" value={docId} /><FileInput /><button className="primary">Lưu phiên bản mới</button>
      </form></details>
  </Shell>;
}

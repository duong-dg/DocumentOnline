import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { action, Shell } from "../../ui";
import AdminDialog from "../../admin-dialog";
import { viewer } from "../../../lib/current";
import { moduleEnabled } from "../../../lib/modules.mjs";
import { proposalTemplates } from "../../../lib/proposal-templates.mjs";

export const dynamic = "force-dynamic";

function TemplateForm({template}) {
  return <form method="post" action={action("proposal-template-save")} className="stack">
    {template && <input type="hidden" name="template" value={template.id} />}
    <label>Tên mẫu<input name="name" required maxLength={120} defaultValue={template?.name} /></label>
    <label>Tiêu đề gợi ý<input name="title" maxLength={200} defaultValue={template?.title} /></label>
    <label>Nội dung mẫu<textarea name="body" required rows={8} maxLength={12000} defaultValue={template?.body} /></label>
    <label className="permission"><input name="active" type="checkbox" value="1" defaultChecked={template?.active ?? true} /> Cho phép sử dụng</label>
    <button className="primary">Lưu mẫu</button>
  </form>;
}

export default async function ProposalTemplatesPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (user.role !== "admin") notFound();
  const templates = await proposalTemplates(true);
  return <Shell user={user} title="Mẫu tờ trình" active="proposals">
    <p className="back-link"><Link href="/to-trinh">Về danh sách tờ trình</Link></p>
    {params.saved === "1" && <p className="message success" role="status">Đã lưu mẫu.</p>}
    <section className="card proposal-list">
      <header className="admin-toolbar"><h2>Mẫu theo nghiệp vụ</h2>
        <AdminDialog label="Tạo mẫu" primary><TemplateForm /></AdminDialog>
      </header>
      {templates.length ? <ul>{templates.map(template => <li key={template.id}>
        <div><strong>{template.name}</strong><small>{template.active ? "Đang sử dụng" : "Đã ngưng dùng"}</small></div>
        <AdminDialog label="Sửa" title="Sửa mẫu tờ trình" context={template.name}><TemplateForm template={template} /></AdminDialog>
      </li>)}</ul> : <p className="empty muted">Chưa có mẫu tờ trình.</p>}
    </section>
  </Shell>;
}

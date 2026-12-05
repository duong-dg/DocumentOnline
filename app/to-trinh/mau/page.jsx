import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { action, Shell } from "../../ui";
import AdminDialog from "../../admin-dialog";
import { viewer } from "../../../lib/current";
import { canUseModule, moduleEnabled } from "../../../lib/modules.mjs";
import { proposalTemplates } from "../../../lib/proposal-templates.mjs";
import { proposalReviewers, proposalWatcherOptions } from "../../../lib/proposals.mjs";
import { ProposalRouting } from "../editor";
import { maxProposalFields, proposalFieldTypes } from "../../../lib/proposal-fields.mjs";
import { reviewConditionLabels } from "../../../lib/proposal-conditions.mjs";
import { id } from "../../../lib/manage.mjs";
import FieldBuilder from "./field-builder";

export const dynamic = "force-dynamic";

function TemplateForm({template,reviewers,watchers,copy=false}) {
  return <form method="post" action={action("proposal-template-save")} className="stack">
    {template && <input type="hidden" name={copy ? "copy_source" : "template"} value={template.id} />}
    <label>Tên mẫu<input name="name" required maxLength={120} placeholder="Ví dụ Đề nghị thanh toán"
      defaultValue={copy ? "Bản sao - "+template.name.slice(0,110).toWellFormed() : template?.name} /></label>
    <label>Tiêu đề gợi ý<input name="title" maxLength={200} defaultValue={template?.title} /></label>
    <label>Nội dung mẫu<textarea name="body" required rows={8} maxLength={12000} defaultValue={template?.body} /></label>
    <FieldBuilder initial={template?.form_fields ?? []} types={proposalFieldTypes} limit={maxProposalFields}
      initialRules={template?.review_conditions ?? []} reviewers={reviewers} operators={reviewConditionLabels} />
    <label>Hạn xử lý mỗi cấp (giờ)<input name="review_hours" type="number" min={1} max={720} step={1}
      defaultValue={template?.review_hours ?? ""} placeholder="Không đặt hạn" /></label>
    <label className="permission"><input name="use_department_reviewer" type="checkbox" value="1" defaultChecked={template?.use_department_reviewer} />
      Dùng người duyệt của phòng ban làm cấp đầu tiên</label>
    <label className="permission"><input name="lock_review_route" type="checkbox" value="1" defaultChecked={template?.lock_review_route} />
      Khóa luồng duyệt theo mẫu</label>
    <p className="muted">Người duyệt được thêm bên dưới sẽ tự điền khi lập tờ trình từ mẫu. Bật khóa luồng nếu muốn người lập dùng đúng danh sách này.</p>
    <ProposalRouting reviewers={reviewers} watchers={watchers} steps={template?.reviewer_ids} following={template?.watcher_ids} required={false} />
    <details className="admin-action" open={Boolean(template?.parallel_count) || undefined}>
      <summary>Duyệt song song</summary>
      <div className="admin-action-body stack">
        <p className="muted">Bật khóa luồng để gộp những người cuối trong danh sách duyệt cố định vào cùng một cấp. Cấp theo điều kiện vẫn xử lý sau đó.</p>
        <label>Số người trong cấp song song<select name="parallel_count" defaultValue={template?.parallel_count ?? 0}>
          <option value="0">Duyệt tuần tự</option>
          {[2,3,4,5,6,7,8].map(count=><option key={count} value={count}>{count} người</option>)}
        </select></label>
        <label>Điều kiện qua cấp<select name="parallel_mode" defaultValue={template?.parallel_mode ?? "all"}>
          <option value="all">Tất cả đồng ý</option><option value="any">Một người đồng ý</option>
        </select></label>
      </div>
    </details>
    {!copy && <label className="permission"><input name="active" type="checkbox" value="1" defaultChecked={template?.active ?? true} /> Cho phép sử dụng</label>}
    <button className="primary">{copy ? "Lưu bản sao" : "Lưu mẫu"}</button>
  </form>;
}

export default async function ProposalTemplatesPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"proposals")) notFound();
  if (user.role !== "admin") notFound();
  const [templates,reviewers,watchers] = await Promise.all([proposalTemplates(true),proposalReviewers(),proposalWatcherOptions()]);
  if (params.copy !== undefined) {
    const source = templates.find(template=>template.id === id(params.copy));
    if (!source) notFound();
    return <Shell user={user} title="Sao chép mẫu tờ trình" active="proposal-templates" workspace="proposals">
      <p className="back-link"><Link href="/to-trinh/mau">Về danh sách mẫu</Link></p>
      <section className="card form-card stack">
        <header><h2>{source.name}</h2>
          <p className="muted">Kiểm tra cấu hình trước khi lưu. Mở bản sao trong danh sách để bật sử dụng khi đã sẵn sàng.</p></header>
        <TemplateForm template={source} reviewers={reviewers} watchers={watchers} copy />
      </section>
    </Shell>;
  }
  return <Shell user={user} title="Mẫu tờ trình" active="proposal-templates" workspace="proposals">
    <p className="back-link"><Link href="/to-trinh">Về danh sách tờ trình</Link></p>
    {params.saved === "1" && <p className="message success" role="status">Đã lưu mẫu.</p>}
    <section className="card proposal-list">
      <header className="admin-toolbar"><h2>Mẫu theo nghiệp vụ</h2>
        <AdminDialog label="Tạo mẫu" primary><TemplateForm reviewers={reviewers} watchers={watchers} /></AdminDialog>
      </header>
      {templates.length ? <ul>{templates.map(template => <li key={template.id}>
        <div><strong>{template.name}</strong><small>{template.active ? "Đang sử dụng" : "Đã ngưng dùng"}
          {template.reviewer_ids.length > 0 && " · Có luồng duyệt mặc định"}
          {template.use_department_reviewer && " · Duyệt theo phòng ban"}
          {template.lock_review_route && " · Luồng bắt buộc"}
          {template.review_conditions.length > 0 && ` · ${template.review_conditions.length} cấp theo điều kiện`}
          {template.parallel_count > 0 && ` · Duyệt song song ${template.parallel_count} người`}
          {template.review_hours && ` · ${template.review_hours} giờ mỗi cấp`}</small></div>
        <div className="actions">
          <Link className="button compact" href={`/to-trinh/bao-cao?template=${template.id}`}>Báo cáo theo mẫu</Link>
          <Link className="button compact" href={`/to-trinh/mau?copy=${template.id}`}>Sao chép</Link>
          <AdminDialog label="Sửa" title="Sửa mẫu tờ trình" context={template.name}><TemplateForm template={template} reviewers={reviewers} watchers={watchers} /></AdminDialog>
        </div>
      </li>)}</ul> : <p className="empty muted">Chưa có mẫu tờ trình.</p>}
    </section>
  </Shell>;
}

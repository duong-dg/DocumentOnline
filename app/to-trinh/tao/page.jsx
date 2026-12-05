import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "../../ui";
import { viewer } from "../../../lib/current";
import { canUseModule, moduleEnabled } from "../../../lib/modules.mjs";
import { proposalCode, proposalCopySource, proposalReviewers, proposalWatcherOptions } from "../../../lib/proposals.mjs";
import { proposalTemplates } from "../../../lib/proposal-templates.mjs";
import { reusableProposalValues } from "../../../lib/proposal-fields.mjs";
import { id } from "../../../lib/manage.mjs";
import { ProposalEditor } from "../editor";
import { query } from "../../../lib/db.mjs";
import { departmentProposalReviewer } from "../../../lib/departments.mjs";

export const dynamic = "force-dynamic";

export default async function NewProposalPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"proposals")) notFound();
  const copyId = id(params.copy);
  if (params.copy !== undefined && !copyId) notFound();
  const [reviewers,watchers,templates,copy] = await Promise.all([
    proposalReviewers(user),proposalWatcherOptions(user),proposalTemplates(),copyId ? proposalCopySource(user.id,copyId) : null
  ]);
  if (copyId && !copy) notFound();
  const originalTemplate = templates.find(item=>item.id === copy?.template_id);
  const template = originalTemplate ?? templates.find(item=>item.id === params.template);
  const needsReplacement = Boolean(copy?.template_id && !originalTemplate);
  const copyValues = reusableProposalValues(copy,template);
  const departmentLead = template?.use_department_reviewer ? await departmentProposalReviewer(query,user.id) : null;
  const route = [...(departmentLead ? [departmentLead.id] : []),...(template?.reviewer_ids ?? [])];
  const names = new Map(reviewers.map(person=>[person.id,person.name]));
  const lockedNames = template?.lock_review_route ? route.map(person=>names.get(person)) : undefined;
  let blocked;
  if (needsReplacement && !template) {
    blocked = templates.length ? "Chọn mẫu đang dùng ở trên để tiếp tục." : "Chưa có mẫu thay thế. Liên hệ quản trị viên.";
  } else if (template?.use_department_reviewer && !departmentLead?.available) {
    blocked = "Phòng ban của bạn chưa có người duyệt khả dụng. Liên hệ quản trị viên.";
  } else if (lockedNames && (lockedNames.some(name=>!name) || new Set(route).size !== route.length ||
      template.review_conditions.some(rule=>route.includes(rule.reviewer)))) {
    blocked = "Luồng duyệt bắt buộc hiện có người không khả dụng hoặc bị trùng. Liên hệ quản trị viên.";
  }
  return <Shell user={user} title="Tạo tờ trình" active="proposal-new" workspace="proposals">
    <p className="back-link"><Link href={copy ? "/to-trinh/" + copy.id : "/to-trinh"}>{copy ? "Về tờ trình gốc" : "Về danh sách tờ trình"}</Link></p>
    {copy && <section className="card form-card proposal-template-picker">
      <h2>Tạo từ {proposalCode(copy.id)}</h2>
      <p>Dùng lại tiêu đề và nội dung của hồ sơ gốc. Kiểm tra luồng duyệt và đính kèm các tệp cần gửi.</p>
      {originalTemplate && <p className="result-count">Áp dụng cấu hình hiện tại của mẫu {originalTemplate.name}.</p>}
      {needsReplacement && <p className="result-count">Mẫu {copy.template_name} đã ngưng dùng.</p>}
    </section>}
    {!originalTemplate && (templates.length > 0 || user.role === "admin") && <section className="card form-card proposal-template-picker">
      <header className="admin-toolbar">
        <h2>Mẫu theo nghiệp vụ</h2>
        {user.role === "admin" && <Link className="button secondary" href="/to-trinh/mau">Quản lý mẫu</Link>}
      </header>
      {templates.length > 0 ? <form method="get" action="/to-trinh/tao" className="inline-form">
        {copy && <input type="hidden" name="copy" value={copy.id} />}
        <label>Mẫu tờ trình<select name="template" defaultValue={template?.id || ""} required={needsReplacement}>
          <option value="" disabled={needsReplacement}>{needsReplacement ? "Chọn mẫu thay thế" : "Tờ trình trống"}</option>
          {templates.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <button>Áp dụng mẫu</button>
      </form> : <p className="muted">Tạo mẫu mua sắm, thanh toán hoặc xử lý vi phạm và lưu sẵn người duyệt cho từng nghiệp vụ.</p>}
      {template && <p className="result-count">Đang dùng mẫu {template.name}{template.lock_review_route ? " · Luồng duyệt bắt buộc" :
        template.reviewer_ids.length || template.use_department_reviewer ? " · Đã điền người duyệt theo mẫu" : ""}.</p>}
    </section>}
    {params.template && !template && <p className="message error" role="status">Mẫu này hiện không khả dụng. Hãy chọn một mẫu đang dùng.</p>}
    <section className="card form-card">
      {blocked ? <p className="message error" role="alert">{blocked}</p> : reviewers.length ?
        <ProposalEditor key={template?.id ?? "blank"} reviewers={reviewers} watchers={watchers} template={template} copy={copy} copyValues={copyValues}
          departmentLead={departmentLead ?? undefined} lockedNames={lockedNames} />
        : <p>Chưa có người duyệt khả dụng. Liên hệ quản trị viên để cấp quyền duyệt cho một tài khoản khác.</p>}
    </section>
  </Shell>;
}

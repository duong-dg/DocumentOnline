import { action, FileInput } from "../ui";
import { maxReviewStages } from "../../lib/proposals.mjs";
import { ProposalFieldInputs } from "./custom-fields";
import { ProposalPrioritySelect } from "./priority";
import ReviewerPicker from "./reviewer-picker";
import WatcherPicker from "./watcher-picker";

export function ProposalRouting({reviewers,watchers,steps=[],following=[],required=true,departmentLead,lockedNames,parallelStart,parallelCount,parallelMode}) {
  const available = new Set(reviewers.map(person=>person.id));
  const viewable = new Set(watchers.map(person=>person.id));
  const unavailable = steps.some(person=>person !== departmentLead?.id && !available.has(person)) || following.some(person=>!viewable.has(person));
  return <>
    <input type="hidden" name="watchers_provided" value="1" />
    {unavailable && <p className="message error" role="status">{lockedNames ?
      "Luồng đã khóa có tài khoản không còn khả dụng. Liên hệ quản trị viên." :
      "Một số tài khoản đã lưu không còn khả dụng. Hãy kiểm tra và chọn lại trước khi lưu."}</p>}
    {lockedNames ? <section aria-label="Luồng duyệt bắt buộc"><strong>Luồng duyệt bắt buộc</strong>
      <ol>{lockedNames.map((name,index)=><li key={steps[index]}>{name}
        {parallelStart && index>=parallelStart-1 && index<parallelStart+parallelCount-1 && " · Duyệt song song"}
      </li>)}</ol>
      {parallelCount > 0 && <small>{parallelMode === "any" ? "Một người đồng ý để qua cấp song song." : "Tất cả phải đồng ý để qua cấp song song."}</small>}
    </section> : <ReviewerPicker reviewers={reviewers} initial={steps.filter(person=>person!==departmentLead?.id)}
      required={required} departmentLead={departmentLead} limit={maxReviewStages} />}
    <details open={following.length > 0 || undefined}><summary>Người theo dõi{following.length > 0 ? ` (${following.length})` : ""}</summary>
      <div className="admin-action-body stack">
        <p className="muted">Có quyền xem hồ sơ và tệp sau khi gửi duyệt. Chọn tối đa 30 người không nằm trong luồng duyệt.</p>
        <WatcherPicker people={watchers} initial={following} />
      </div>
    </details>
  </>;
}

export function ProposalEditor({ reviewers, watchers, proposal, template, copy, copyValues, route=[], following=[], departmentLead, lockedNames }) {
  return <form className="stack" method="post" action={action(proposal ? "proposal-edit" : "proposal-create")}
    encType={proposal ? undefined : "multipart/form-data"}>
    {proposal && <input type="hidden" name="proposal" value={proposal.id} />}
    {copy && <input type="hidden" name="copy_source" value={copy.id} />}
    {!proposal && template && <>
      <input type="hidden" name="template" value={template.id} />
      <input type="hidden" name="template_form_version" value={template.form_version} />
      {departmentLead && <input type="hidden" name="department_reviewer_snapshot" value={departmentLead.id} />}
    </>}
    <section className="stack proposal-editor-section">
      <h2>Nội dung hồ sơ</h2>
      <label>Tiêu đề<input name="title" required maxLength={200} defaultValue={proposal?.title ?? copy?.title ?? template?.title} /></label>
      <label>Mức ưu tiên<ProposalPrioritySelect value={proposal?.priority ?? "normal"} /></label>
      <label>Nội dung<textarea name="body" required rows={8} maxLength={12000} defaultValue={proposal?.body ?? copy?.body ?? template?.body} /></label>
      <ProposalFieldInputs fields={proposal?.form_fields ?? template?.form_fields} values={proposal?.form_values ?? copyValues} />
      {!proposal && <FileInput required={false} allowImages />}
    </section>
    <section className="stack proposal-editor-section">
      <h2>Luồng duyệt và theo dõi</h2>
      <ProposalRouting reviewers={reviewers} watchers={watchers} departmentLead={departmentLead} lockedNames={lockedNames}
        parallelStart={proposal?.parallel_start ?? (template?.parallel_count ? (departmentLead ? 1 : 0)+template.reviewer_ids.length-template.parallel_count+1 : null)}
        parallelCount={proposal?.parallel_count ?? template?.parallel_count} parallelMode={proposal?.parallel_mode ?? template?.parallel_mode}
        steps={proposal ? route.map(step=>step.id) : [...(departmentLead ? [departmentLead.id] : []),...(template?.reviewer_ids ?? [])]}
        following={proposal ? following : template?.watcher_ids} />
      {(proposal?.review_conditions ?? template?.review_conditions)?.length > 0 && <p className="muted">
        Mẫu có cấp duyệt theo điều kiện. Lưu bản nháp để xem luồng duyệt ứng với dữ liệu đã nhập.
      </p>}
      {template?.review_hours && <p className="muted">Hạn xử lý theo mẫu · {template.review_hours} giờ cho mỗi cấp.</p>}
    </section>
    <div className="proposal-editor-footer"><button className="primary">{proposal ? "Lưu thay đổi" : "Lưu bản nháp"}</button></div>
  </form>;
}

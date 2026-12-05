import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { action, day, FileInput, Options, Shell, size } from "../../ui";
import { rows, viewer } from "../../../lib/current";
import { id } from "../../../lib/manage.mjs";
import { canAssignTask, canUseModule, moduleEnabled } from "../../../lib/modules.mjs";
import { canCancelProposal, hasProposalApproval, proposalCode, proposalEvents, proposalReviewers, proposalStatuses, proposalWatcherOptions } from "../../../lib/proposals.mjs";
import { previewImageTypes } from "../../../lib/upload-image.mjs";
import { ProposalEditor } from "../editor";
import { ProposalFieldValues } from "../custom-fields";
import { ProposalPriorityBadge } from "../priority";
import { reminderAvailable } from "../../../lib/proposal-reminders.mjs";
import { proposalHistory } from "../../../lib/proposal-history.mjs";
import Discussion from "./discussion";
import PdfPreview from "./pdf-preview";
import AdminDialog from "../../admin-dialog";

export const dynamic = "force-dynamic";

function ReviewProgress({item,route,reviewing}) {
  return <section id="tien-trinh" className="card proposal-progress" aria-labelledby="proposal-route">
    <h2 id="proposal-route">Luồng duyệt</h2>
    {item.review_route_locked && <small>Luồng duyệt bắt buộc theo mẫu</small>}
    {item.parallel_count > 0 && <small>Cấp {item.parallel_start} duyệt song song · {item.parallel_mode === "any" ? "Một người đồng ý" : "Tất cả đồng ý"}</small>}
    <ol>
      {route.map(step=>{
        const passed = item.status === "approved" || (item.status !== "draft" && step.stage < item.review_stage);
        const acted = step.approved_revision === (item.status === "cancelled" ? item.review_revision-1 : item.review_revision) && item.status !== "draft";
        const complete = acted || (passed && step.stage !== item.parallel_start);
        const active = item.status === "submitted" && step.stage === item.review_stage && !acted;
        const stopped = step.stage === item.review_stage && ["returned","rejected","cancelled"].includes(item.status);
        const state = active ? "current" : complete ? "complete" : stopped ? item.status : "waiting";
        const source = item.department_reviewer_id === step.id ? "Theo phòng ban" :
          item.review_conditions.some(rule=>rule.reviewer === step.id) ? "Theo điều kiện" : null;
        return <li key={step.id} className={"review-step step-"+state} aria-current={active ? "step" : undefined}>
          <span className="review-step-number" aria-hidden="true">{step.stage}</span>
          <div className="review-step-main">
            <small>Cấp {step.stage}{source && ` · ${source}`}</small>
            <strong>{step.display_name}</strong>
            {step.job_title && <small className="employee-job-title">{step.job_title}</small>}
            <span className="review-step-status">{active ? reviewing ? "Đến lượt bạn" : "Đang chờ duyệt" :
              complete ? "Đã duyệt" : passed ? "Đã qua cấp" : item.status === "cancelled" ? "Dừng xử lý" : stopped ? item.status === "rejected" ? "Đã từ chối" : "Đã trả lại" :
              item.status === "rejected" ? "Dừng ở cấp trước" : "Chưa đến lượt"}</span>
          </div>
        </li>;
      })}
    </ol>
    {item.review_due_at && <p className={"proposal-deadline"+(item.overdue ? " proposal-overdue" : "")}>
      <strong>{item.overdue ? "Quá hạn từ" : "Hạn xử lý cấp hiện tại"}</strong>
      <time dateTime={new Date(item.review_due_at).toISOString()}>{day(item.review_due_at)}</time>
    </p>}
    {reviewing && <a className="button primary proposal-desktop-review" href="#xu-ly">Xử lý tờ trình</a>}
  </section>;
}

export default async function ProposalPage({params,searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,path,filters] = await Promise.all([viewer(),params,searchParams]);
  const proposalId = id(path.id);
  if (!proposalId) notFound();
  if (!user || user.must_change_password) redirect("/?next="+encodeURIComponent("/to-trinh/"+proposalId));
  if (!canUseModule(user,"proposals")) notFound();
  const [item] = await rows(`SELECT p.*,p.updated_at::text AS version,p.review_due_at<now() AS overdue,
    can_view_proposal($2,p.id) AS participant,
    ${hasProposalApproval("p.id")} AS has_approval,${reminderAvailable} AS can_remind,author.display_name AS author,author.job_title AS author_job_title
    FROM proposals p JOIN employees author ON author.id=p.author_id
    WHERE p.id=$1 AND ($3::boolean OR can_view_proposal($2,p.id))`,[proposalId,user.id,user.role === "admin"]);
  if (!item) notFound();
  const author = item.author_id === user.id;
  const editable = author && ["draft","returned"].includes(item.status);
  const missingFields = item.form_fields.filter((field,index)=>field.required && !item.form_values[index]).map(field=>field.label);
  const [files,events,route,following,reviewers,watchers] = await Promise.all([
    rows(`SELECT id,file_name,media_type,octet_length(file_content) AS bytes FROM proposal_attachments
      WHERE proposal_id=$1 AND removed_at IS NULL AND can_view_proposal($2,proposal_id) ORDER BY id`,[proposalId,user.id]),
    proposalHistory(proposalId,user.id),
    rows(`SELECT e.id,e.display_name,e.job_title,r.stage,r.approved_revision FROM proposal_reviewers r JOIN employees e ON e.id=r.employee_id
      WHERE r.proposal_id=$1 ORDER BY r.stage,e.id`,[proposalId]),
    rows(`SELECT e.id,concat_ws(' · ',e.display_name,e.job_title) AS label FROM proposal_watchers w JOIN employees e ON e.id=w.employee_id
      WHERE w.proposal_id=$1 AND can_view_proposal($2,w.proposal_id) ORDER BY e.display_name,e.id`,[proposalId,user.id]),
    editable ? proposalReviewers(user) : [],
    editable ? proposalWatcherOptions(user) : []
  ]);
  const reviewing = item.participant && item.status === "submitted" && route.some(step=>step.stage === item.review_stage && step.id === user.id && step.approved_revision !== item.review_revision);
  const stageCount = route.at(-1)?.stage ?? 0;
  const closed = ["rejected","cancelled"].includes(item.status) ? events.find(event=>event.event === item.status) : null;
  const assigned = new Set([item.author_id,...route.map(person=>person.id),...following.map(person=>person.id)]);
  const fixedStage = item.review_route_locked || (item.review_stage === 1 && item.department_reviewer_id !== null);
  const delegates = reviewing && !fixedStage ? (await proposalReviewers(user)).filter(person=>!assigned.has(person.id)) : [];
  const reviewerLabel = step => [step?.display_name,step?.job_title].filter(Boolean).join(" · ");
  const departmentLead = item.department_reviewer_id ? {id:item.department_reviewer_id,name:reviewerLabel(route[0])} : undefined;
  const reference = <input type="hidden" name="proposal" value={proposalId} />;
  return <Shell user={user} title="Chi tiết tờ trình" active="proposals" workspace="proposals">
    <div className="admin-toolbar proposal-detail-tools proposal-record-tools">
      <Link className="proposal-back" href="/to-trinh">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
        Danh sách
      </Link>
      <div className="actions">
        {item.status === "approved" && canAssignTask(user) &&
          <Link className="button compact" href={`/giao-viec/tao?proposal=${proposalId}`}>Giao thực hiện</Link>}
        {item.participant && item.status !== "draft" && <a className="button compact proposal-desktop-discussion" href="#trao-doi">Trao đổi</a>}
        {author && <Link className="button compact" href={`/to-trinh/tao?copy=${proposalId}`}>Tạo từ tờ trình này</Link>}
        <Link className="button compact" href={`/to-trinh/${proposalId}/in`} target="_blank" rel="noopener" prefetch={false}>In / PDF</Link>
      </div>
    </div>
    {author && filters.reminded === "1" && <p className="message success" role="status">Đã gửi nhắc duyệt.</p>}
    <div className="proposal-detail">
      <header className="card proposal-record">
        <div>
          <small className="proposal-reference">{proposalCode(proposalId)}</small>
          <h2>{item.title}</h2>
          <div className="proposal-meta"><small>Người lập · {item.author}{item.author_job_title && ` · ${item.author_job_title}`}</small>
            {item.template_name && <small>Mẫu · {item.template_name}</small>}
            {author && item.copied_from_id && <small><Link href={`/to-trinh/${item.copied_from_id}`}>Tờ trình gốc {proposalCode(item.copied_from_id)}</Link></small>}
            <ProposalPriorityBadge priority={item.priority} />
          </div>
        </div>
        <span className={`proposal-status status-${item.status}`}>{
            item.status === "submitted" && stageCount > 1 ? `Chờ duyệt cấp ${item.review_stage}/${stageCount}` : proposalStatuses[item.status]
        }</span>
        {reviewing && <a className="button primary proposal-mobile-review" href="#xu-ly">Xử lý tờ trình</a>}
      </header>
      <nav className="proposal-detail-jumps" aria-label="Mục trong tờ trình">
        <a href="#noi-dung">Nội dung</a>
        <a href="#tien-trinh">Tiến trình</a>
        {item.participant && <>
          {files.length > 0 && <a href="#tep-dinh-kem">Tệp ({files.length})</a>}
          {item.status !== "draft" && <a href="#trao-doi">Trao đổi</a>}
          {events.length > 0 && <a href="#lich-su">Lịch sử</a>}
        </>}
      </nav>
      <div className="proposal-content">
        <section id="noi-dung" className="card admin-tools stack proposal-document">
          {closed && <section className="proposal-rejection">
            <h2>{item.status === "cancelled" ? "Lý do hủy" : "Lý do từ chối"}</h2>
            <small>{closed.display_name} · {day(closed.occurred_at)}</small>
            <p className="proposal-copy">{closed.note}</p>
          </section>}
          <h2>Nội dung tờ trình</h2>
          <p className="proposal-copy">{item.body}</p>
          {item.form_fields.length > 0 && <section><h2>Thông tin theo mẫu</h2>
            <ProposalFieldValues fields={item.form_fields} values={item.form_values} /></section>}
          {following.length > 0 && <small>Người theo dõi · {following.map(person=>person.label).join(", ")}</small>}
          {editable && item.review_hours && <small>Hạn bắt đầu khi đến lượt duyệt · {item.review_hours} giờ mỗi cấp</small>}
          {editable && <details className="admin-action" open={missingFields.length > 0 || undefined}><summary>Chỉnh sửa tờ trình</summary>
            <div className="admin-action-body"><ProposalEditor reviewers={reviewers} watchers={watchers} proposal={item}
              route={route} following={following.map(person=>person.id)} departmentLead={departmentLead}
              lockedNames={item.review_route_locked ? route.map(reviewerLabel) : undefined} /></div>
          </details>}
          {editable && <form method="post" action={action("proposal-submit")} className="stack">
            {reference}
            {missingFields.length > 0 && <p className="muted">Cần bổ sung trước khi gửi · {missingFields.join(", ")}</p>}
            <button className="primary" disabled={missingFields.length > 0}>Gửi duyệt</button>
          </form>}
          {author && item.status === "submitted" && <div className="actions">
            {item.can_remind ? <form method="post" action={action("proposal-remind")}>
              {reference}<input type="hidden" name="revision" value={item.review_revision} />
              <input type="hidden" name="stage" value={item.review_stage} />
              <button>Nhắc duyệt</button>
            </form> : <small>Đã nhắc · {day(item.review_reminded_at)}. Có thể nhắc lại sau 24 giờ.</small>}
            <form method="post" action={action("proposal-withdraw")}>
              {reference}<input type="hidden" name="revision" value={item.review_revision} />
              <input type="hidden" name="stage" value={item.review_stage} />
              <button>Thu hồi về bản nháp</button>
            </form>
          </div>}
          {canCancelProposal(item,user) && (item.has_approval && !user.can_cancel_after_approval ?
            <p className="muted">Hồ sơ đã có cấp duyệt. Cần quyền hủy sau duyệt.</p> : <div className="actions">
            <AdminDialog label="Hủy tờ trình" context={item.title}>
              <form method="post" action={action("proposal-cancel")} className="stack">
                {reference}<input type="hidden" name="version" value={item.version} />
                <p>Hồ sơ sẽ được đóng và lưu trong lịch sử.</p>
                <label>Lý do hủy<textarea name="note" rows={4} required maxLength={2000} /></label>
                <button className="danger">Xác nhận hủy</button>
              </form>
            </AdminDialog>
          </div>)}
          {reviewing && <section id="xu-ly" className="stack proposal-decision" aria-labelledby="decision-title">
            <h2 id="decision-title">Xử lý tờ trình</h2>
            <form id="proposal-decision" method="post">
              {reference}<input type="hidden" name="revision" value={item.review_revision} />
              <label>Ý kiến<textarea name="note" rows={3} maxLength={2000} placeholder="Bắt buộc khi trả lại" /></label>
            </form>
            <div className="actions proposal-decision-actions">
              <button className="primary" form="proposal-decision" formAction={action("proposal-approve")}>Duyệt</button>
              <button form="proposal-decision" formAction={action("proposal-return")}>Trả lại để sửa</button>
              <AdminDialog label="Từ chối" title="Từ chối tờ trình" context={item.title}>
                <form className="stack" method="post" action={action("proposal-reject")}>
                  {reference}<input type="hidden" name="revision" value={item.review_revision} />
                  <p>Từ chối sẽ kết thúc luồng duyệt của hồ sơ này.</p>
                  <label>Lý do từ chối<textarea name="note" rows={4} required maxLength={2000} /></label>
                  <button className="danger">Xác nhận từ chối</button>
                </form>
              </AdminDialog>
            </div>
          </section>}
          {delegates.length > 0 && <details className="admin-action"><summary>Bàn giao lượt duyệt</summary>
            <form className="stack admin-action-body" method="post" action={action("proposal-delegate")}>
              {reference}<input type="hidden" name="revision" value={item.review_revision} />
              <Options name="delegate" label="Người nhận bàn giao" blank="Chọn người có quyền duyệt" data={delegates} required />
              <label>Lý do bàn giao<textarea name="note" rows={3} required maxLength={2000} /></label>
              <p className="muted">Người nhận tiếp tục xử lý ở cấp hiện tại và giữ cùng hạn xử lý.</p>
              <button>Bàn giao lượt duyệt</button>
            </form>
          </details>}
        </section>
        {item.participant && item.status !== "draft" && <Discussion proposal={proposalId} user={user} before={filters.comment_before}
          author={author} readOnly={item.status === "cancelled"} />}
        {item.participant && <section id="tep-dinh-kem" className="card admin-tools stack">
          <h2>Tệp đính kèm</h2>
          {files.length ? <ul className="proposal-files">{files.map(file => {
            const url = `/api/proposals/${proposalId}/attachments/${file.id}`;
            return <li key={file.id}>
            {previewImageTypes.has(file.media_type) && <a href={url+"?preview=1"} target="_blank" rel="noopener" aria-label={"Xem ảnh " + file.file_name}>
              <img className="proposal-thumbnail" src={url+"?preview=1"} alt="" loading="lazy" />
            </a>}
            <a href={url}>{file.file_name}</a><small>{size(file.bytes)}</small>
            {editable && <form method="post" action={action("proposal-remove-file")}>{reference}
              <input type="hidden" name="attachment" value={file.id} /><button className="compact" aria-label={"Gỡ " + file.file_name}>Gỡ</button></form>}
            {file.media_type === "application/pdf" && <PdfPreview url={url} name={file.file_name} />}
          </li>})}</ul> : <p className="muted">Chưa có tệp đính kèm.</p>}
          {editable && files.length < 10 && <details className="admin-action"><summary>Thêm tệp</summary>
            <form method="post" action={action("proposal-attach")} encType="multipart/form-data" className="stack admin-action-body">
              {reference}<FileInput allowImages /><button>Tải lên</button>
            </form>
          </details>}
        </section>}
      </div>
      <ReviewProgress item={item} route={route} reviewing={reviewing} />
      {item.participant && <section id="lich-su" className="card admin-tools proposal-timeline">
        <h2>{author ? "Lịch sử xử lý" : "Lịch sử lượt gửi hiện tại"}</h2>
        <ol className="proposal-history">{events.map(event => <li key={event.id}>
          <strong>{event.review_stage ? `${proposalEvents[event.event]} cấp ${event.review_stage}` : proposalEvents[event.event]}</strong>
          <small>{event.display_name} · {day(event.occurred_at)}</small>
          {event.delegate && <small>Người nhận · {event.delegate}</small>}
          {event.previous_reviewer && <small>Người được thay · {event.previous_reviewer}</small>}
          {event.note && <p className="proposal-copy">{event.note}</p>}
          {event.submission_title && <details><summary>Nội dung lúc gửi</summary>
            <strong>{event.submission_title}</strong><p className="proposal-copy">{event.submission_body}</p>
            {event.submission_priority && <ProposalPriorityBadge priority={event.submission_priority} />}
            {event.submission_values && <ProposalFieldValues fields={item.form_fields} values={event.submission_values} />}
            {event.submission_files?.length > 0 && <section>
              <strong>Tệp đã gửi</strong>
              <ul>{event.submission_files.map(file=><li key={file.id}>
                <a href={`/api/proposals/${proposalId}/attachments/${file.id}?submission=${event.id}`}>{file.name}</a>
              </li>)}</ul>
            </section>}
          </details>}
        </li>)}</ol>
      </section>}
    </div>
  </Shell>;
}

import { action, Checks, FileInput, Options } from "../ui";
import { maxReviewStages } from "../../lib/proposals.mjs";

export function ProposalEditor({ reviewers, watchers, proposal, template, route=[], following=[] }) {
  return <form className="stack" method="post" action={action(proposal ? "proposal-edit" : "proposal-create")}
    encType={proposal ? undefined : "multipart/form-data"}>
    {proposal && <input type="hidden" name="proposal" value={proposal.id} />}
    {!proposal && template && <input type="hidden" name="template" value={template.id} />}
    <label>Tiêu đề<input name="title" required maxLength={200} defaultValue={proposal?.title ?? template?.title} /></label>
    <Options name="reviewer" label="Người duyệt cấp 1" blank="Chọn người duyệt" data={reviewers}
      initial={route[0]?.id} required />
    <details open={route.length > 1 || undefined}><summary>Thêm cấp duyệt</summary>
      <div className="stack admin-action-body">
        <Options name="second_reviewer" label="Người duyệt cấp 2" blank="Chỉ duyệt một cấp" data={reviewers} initial={route[1]?.id} />
        <div className="proposal-review-options">{Array.from({length:maxReviewStages-2},(_,index) =>
          <Options key={index} name="reviewer_next" label={`Người duyệt cấp ${index+3}`} blank="Không sử dụng"
            data={reviewers} initial={route[index+2]?.id} />)}</div>
        <small>Chọn theo thứ tự, mỗi cấp một người khác nhau.</small>
      </div>
    </details>
    <details open={following.length > 0 || undefined}><summary>Người theo dõi{following.length > 0 ? ` (${following.length})` : ""}</summary>
      <div className="admin-action-body stack">
        <p className="muted">Có quyền xem hồ sơ và tệp sau khi gửi duyệt. Chọn tối đa 30 người không nằm trong luồng duyệt.</p>
        <Checks label="Người theo dõi" name="watcher" values={watchers} enabled={following} />
      </div>
    </details>
    <label>Nội dung<textarea name="body" required rows={8} maxLength={12000} defaultValue={proposal?.body ?? template?.body} /></label>
    {!proposal && <FileInput required={false} allowImages />}
    <button className="primary">{proposal ? "Lưu thay đổi" : "Lưu bản nháp"}</button>
  </form>;
}

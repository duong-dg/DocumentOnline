import { action, FileInput, Options } from "../ui";

export function ProposalEditor({ reviewers, proposal, template }) {
  return <form className="stack" method="post" action={action(proposal ? "proposal-edit" : "proposal-create")}
    encType={proposal ? undefined : "multipart/form-data"}>
    {proposal && <input type="hidden" name="proposal" value={proposal.id} />}
    {!proposal && template && <input type="hidden" name="template" value={template.id} />}
    <label>Tiêu đề<input name="title" required maxLength={200} defaultValue={proposal?.title ?? template?.title} /></label>
    <Options name="reviewer" label="Người duyệt cấp 1" blank="Chọn người duyệt" data={reviewers}
      initial={proposal?.reviewer_id} required />
    <Options name="second_reviewer" label="Người duyệt cấp 2" blank="Chỉ duyệt một cấp" data={reviewers} initial={proposal?.second_reviewer_id} />
    <label>Nội dung<textarea name="body" required rows={8} maxLength={12000} defaultValue={proposal?.body ?? template?.body} /></label>
    {!proposal && <FileInput required={false} />}
    <button className="primary">{proposal ? "Lưu thay đổi" : "Lưu bản nháp"}</button>
  </form>;
}

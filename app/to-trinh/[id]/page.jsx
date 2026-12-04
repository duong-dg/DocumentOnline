import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { action, day, FileInput, Shell, size } from "../../ui";
import { rows, viewer } from "../../../lib/current";
import { id } from "../../../lib/manage.mjs";
import { moduleEnabled } from "../../../lib/modules.mjs";
import { currentReviewer, proposalEvents, proposalReviewers, proposalStatuses } from "../../../lib/proposals.mjs";
import { ProposalEditor } from "../editor";

export const dynamic = "force-dynamic";

export default async function ProposalPage({params}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,path] = await Promise.all([viewer(),params]);
  if (!user || user.must_change_password) redirect("/");
  const proposalId = id(path.id);
  if (!proposalId) notFound();
  const [item] = await rows(`SELECT p.*,author.display_name AS author,reviewer.display_name AS reviewer,second.display_name AS second_reviewer
    FROM proposals p JOIN employees author ON author.id=p.author_id JOIN employees reviewer ON reviewer.id=p.reviewer_id
    LEFT JOIN employees second ON second.id=p.second_reviewer_id
    WHERE p.id=$1 AND can_view_proposal($2,p.id)`,[proposalId,user.id]);
  if (!item) notFound();
  const author = item.author_id === user.id;
  const editable = author && ["draft","returned"].includes(item.status);
  const reviewing = item.status === "submitted" && currentReviewer(item) === user.id;
  const [files,events,reviewers] = await Promise.all([
    rows(`SELECT id,file_name,octet_length(file_content) AS bytes FROM proposal_attachments
      WHERE proposal_id=$1 AND can_view_proposal($2,proposal_id) ORDER BY id`,[proposalId,user.id]),
    rows(`SELECT h.*,e.display_name FROM proposal_events h JOIN employees e ON e.id=h.actor_id
      WHERE proposal_id=$1 AND can_view_proposal($2,proposal_id) ORDER BY h.id DESC`,[proposalId,user.id]),
    editable ? proposalReviewers(user) : []
  ]);
  const reference = <input type="hidden" name="proposal" value={proposalId} />;
  return <Shell user={user} title="Chi tiết tờ trình" active="proposals">
    <p className="back-link"><Link href="/to-trinh">Về danh sách tờ trình</Link></p>
    <div className="proposal-detail">
      <div>
        <section className="card admin-tools stack">
          <header className="admin-toolbar"><h2>{item.title}</h2><span className={`proposal-status status-${item.status}`}>{
            item.status === "submitted" && item.second_reviewer_id ? `Chờ duyệt cấp ${item.review_stage}/2` : proposalStatuses[item.status]
          }</span></header>
          <div className="proposal-meta"><small>Người lập · {item.author}</small><small>{item.second_reviewer_id ? "Cấp 1" : "Người duyệt"} · {item.reviewer}</small>
            {item.second_reviewer_id && <small>Cấp 2 · {item.second_reviewer}</small>}
            {item.template_name && <small>Mẫu · {item.template_name}</small>}
          </div>
          <p className="proposal-copy">{item.body}</p>
          {editable && <details className="admin-action"><summary>Chỉnh sửa tờ trình</summary>
            <div className="admin-action-body"><ProposalEditor reviewers={reviewers} proposal={item} /></div>
          </details>}
          {editable && <form method="post" action={action("proposal-submit")}>
            {reference}<button className="primary">Gửi duyệt</button>
          </form>}
          {author && item.status === "submitted" && <form method="post" action={action("proposal-withdraw")}>
            {reference}<button>Thu hồi về bản nháp</button>
          </form>}
          {reviewing && <form className="stack" method="post">
            {reference}<input type="hidden" name="revision" value={item.review_revision} />
            <label>Ý kiến<textarea name="note" rows={3} maxLength={2000} placeholder="Bắt buộc khi trả lại" /></label>
            <div className="actions"><button className="primary" formAction={action("proposal-approve")}>Duyệt</button>
              <button formAction={action("proposal-return")}>Trả lại</button></div>
          </form>}
        </section>
        <section className="card admin-tools stack">
          <h2>Tệp đính kèm</h2>
          {files.length ? <ul className="proposal-files">{files.map(file => <li key={file.id}>
            <a href={`/api/proposals/${proposalId}/attachments/${file.id}`}>{file.file_name}</a><small>{size(file.bytes)}</small>
            {editable && <form method="post" action={action("proposal-remove-file")}>{reference}
              <input type="hidden" name="attachment" value={file.id} /><button className="compact" aria-label={"Gỡ " + file.file_name}>Gỡ</button></form>}
          </li>)}</ul> : <p className="muted">Chưa có tệp đính kèm.</p>}
          {editable && files.length < 10 && <details className="admin-action"><summary>Thêm tệp</summary>
            <form method="post" action={action("proposal-attach")} encType="multipart/form-data" className="stack admin-action-body">
              {reference}<FileInput /><button>Tải lên</button>
            </form>
          </details>}
        </section>
      </div>
      <section className="card admin-tools">
        <h2>Lịch sử xử lý</h2>
        <ol className="proposal-history">{events.map(event => <li key={event.id}>
          <strong>{event.review_stage ? `${proposalEvents[event.event]} cấp ${event.review_stage}` : proposalEvents[event.event]}</strong>
          <small>{event.display_name} · {day(event.occurred_at)}</small>
          {event.note && <p className="proposal-copy">{event.note}</p>}
          {event.submission_title && <details><summary>Nội dung lúc gửi</summary>
            <strong>{event.submission_title}</strong><p className="proposal-copy">{event.submission_body}</p>
          </details>}
        </li>)}</ol>
      </section>
    </div>
  </Shell>;
}

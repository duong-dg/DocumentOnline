import { randomUUID } from "node:crypto";
import Link from "next/link";
import { action, day } from "../../ui";
import { rows } from "../../../lib/current";
import { id } from "../../../lib/manage.mjs";
import { latestSubmission } from "../../../lib/proposal-history.mjs";

const pageSize = 20;

export default async function Discussion({proposal,user,before,author,readOnly}) {
  const cursor = id(before);
  const entries = await rows(`WITH latest AS (${latestSubmission})
    SELECT latest.id AS submission,c.* FROM proposals p LEFT JOIN latest ON true
    LEFT JOIN LATERAL (
      SELECT c.id,c.body,c.occurred_at,c.submission_id,e.display_name
      FROM proposal_comments c JOIN employees e ON e.id=c.author_id
      WHERE c.proposal_id=p.id AND (p.author_id=$2 OR c.submission_id=latest.id)
        AND ($3::bigint IS NULL OR c.id<$3) ORDER BY c.id DESC LIMIT $4
    ) c ON true
    WHERE p.id=$1 AND p.status<>'draft' AND can_view_proposal($2,p.id) ORDER BY c.id DESC`,[proposal,user.id,cursor,pageSize+1]);
  const submission = entries[0]?.submission;
  const comments = entries.filter(comment=>comment.id);
  const visible = comments.slice(0,pageSize);
  const path = "/to-trinh/" + proposal;
  return <section id="trao-doi" className="card admin-tools stack">
    <h2>Trao đổi</h2>
    {readOnly && <p className="muted">Đã đóng trao đổi.</p>}
    {submission && !readOnly && <form className="stack" method="post" action={action("proposal-comment")}>
      <input type="hidden" name="proposal" value={proposal} />
      <input type="hidden" name="submission" value={submission} />
      <input type="hidden" name="request_id" value={randomUUID()} />
      <label>Nội dung trao đổi<textarea name="message" required maxLength={2000} rows={3} /></label>
      <button className="primary">Gửi trao đổi</button>
    </form>}
    {visible.length ? <ol className="proposal-history">{visible.map(comment=><li key={comment.id}>
      <strong>{comment.display_name}</strong><small>{day(comment.occurred_at)}
        {author && comment.submission_id !== submission && " · Lượt gửi trước"}</small>
      <p className="proposal-copy">{comment.body}</p>
    </li>)}</ol> : <p className="muted">Chưa có trao đổi.</p>}
    <div className="actions">
      {cursor && <Link className="button compact" href={path+"#trao-doi"}>Mới nhất</Link>}
      {comments.length > pageSize && <Link className="button compact" href={path+"?comment_before="+visible.at(-1).id+"#trao-doi"}>Xem trao đổi cũ hơn</Link>}
    </div>
  </section>;
}

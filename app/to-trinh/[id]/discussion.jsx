import { randomUUID } from "node:crypto";
import Link from "next/link";
import { action, day } from "../../ui";
import { rows } from "../../../lib/current";
import { id } from "../../../lib/manage.mjs";

const pageSize = 20;

export default async function Discussion({proposal,user,before}) {
  const cursor = id(before);
  const comments = await rows(`SELECT c.id,c.body,c.occurred_at,e.display_name FROM proposal_comments c
    JOIN employees e ON e.id=c.author_id JOIN proposals p ON p.id=c.proposal_id
    WHERE c.proposal_id=$1 AND p.status<>'draft' AND can_view_proposal($2,p.id)
    AND ($3::bigint IS NULL OR c.id<$3) ORDER BY c.id DESC LIMIT $4`,[proposal,user.id,cursor,pageSize+1]);
  const visible = comments.slice(0,pageSize);
  const path = "/to-trinh/" + proposal;
  return <section id="trao-doi" className="card admin-tools stack">
    <h2>Trao đổi</h2>
    <form className="stack" method="post" action={action("proposal-comment")}>
      <input type="hidden" name="proposal" value={proposal} />
      <input type="hidden" name="request_id" value={randomUUID()} />
      <label>Nội dung trao đổi<textarea name="message" required maxLength={2000} rows={3} /></label>
      <button className="primary">Gửi trao đổi</button>
    </form>
    {visible.length ? <ol className="proposal-history">{visible.map(comment=><li key={comment.id}>
      <strong>{comment.display_name}</strong><small>{day(comment.occurred_at)}</small>
      <p className="proposal-copy">{comment.body}</p>
    </li>)}</ol> : <p className="muted">Chưa có trao đổi.</p>}
    <div className="actions">
      {cursor && <Link className="button compact" href={path+"#trao-doi"}>Mới nhất</Link>}
      {comments.length > pageSize && <Link className="button compact" href={path+"?comment_before="+visible.at(-1).id+"#trao-doi"}>Xem trao đổi cũ hơn</Link>}
    </div>
  </section>;
}

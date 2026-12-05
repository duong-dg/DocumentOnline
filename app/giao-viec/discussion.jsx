import { randomUUID } from "node:crypto";
import Link from "next/link";
import { action,day } from "../ui";
import { taskUrl } from "../../lib/work-tasks.mjs";

export default function WorkDiscussion({task,comments,before}) {
  const visible = comments.slice(0,25);
  const url = taskUrl(task);
  return <section id="trao-doi" className="card form-card stack work-form">
    <h2>Trao đổi</h2>
    <form className="stack" method="post" action={action("work-task-comment")}>
      <input type="hidden" name="task" value={task} />
      <input type="hidden" name="request_key" value={randomUUID()} />
      <label>Nội dung trao đổi<textarea name="comment" required maxLength={3000} rows={3} /></label>
      <button className="secondary">Gửi trao đổi</button>
    </form>
    {visible.length ? <ul className="proposal-history">
      {visible.map(comment=><li key={comment.id}>
        <strong>{comment.actor}</strong><small>{day(comment.occurred_at)}</small>
        <p className="proposal-copy">{comment.body}</p>
      </li>)}
    </ul> : <p className="muted">Chưa có trao đổi.</p>}
    {(before || comments.length>25) && <div className="actions">
      {before && <Link className="button compact" href={url+"#trao-doi"}>Mới nhất</Link>}
      {comments.length>25 && <Link className="button compact" href={url+"?before="+visible.at(-1).id+"#trao-doi"}>Xem trao đổi cũ hơn</Link>}
    </div>}
  </section>;
}

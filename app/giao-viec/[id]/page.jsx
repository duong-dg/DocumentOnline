import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { viewer } from "../../../lib/current";
import { canUseModule,moduleEnabled } from "../../../lib/modules.mjs";
import { approvedTaskSource,nextTaskStatus,taskHistory,taskStatuses,workTask } from "../../../lib/work-tasks.mjs";
import { id } from "../../../lib/manage.mjs";
import { action,day,Shell } from "../../ui";
import { TaskStatus,dueDate } from "../task-ui";

export const dynamic = "force-dynamic";

export default async function TaskDetail({params}) {
  if (!moduleEnabled("tasks")) notFound();
  const [user,path] = await Promise.all([viewer(),params]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"tasks")) notFound();
  const selected = id(path.id);
  if (!selected) notFound();
  const task = await workTask(user,selected);
  if (!task) notFound();
  const [history,source] = await Promise.all([taskHistory(user,selected),
    task.proposal_id && canUseModule(user,"proposals") ? approvedTaskSource(user,task.proposal_id) : null]);
  const next = task.assignee_id === user.id ? nextTaskStatus[task.status] : undefined;
  return <Shell user={user} title="Chi tiết công việc" workspace="tasks" active="work-tasks">
    <p className="back-link"><Link href={task.creator_id === user.id ? "/giao-viec?view=sent" : "/giao-viec"}>Về danh sách công việc</Link></p>
    <article className="card form-card stack work-form">
      <header className="work-heading"><h2>{task.title}</h2><TaskStatus task={task} /></header>
      <dl className="work-meta">
        <div><dt>Người giao</dt><dd>{task.creator}</dd></div>
        <div><dt>Người thực hiện</dt><dd>{task.assignee}</dd></div>
        <div className={task.overdue ? "proposal-overdue" : undefined}>
          <dt>{task.overdue ? "Quá hạn từ" : "Hạn hoàn thành"}</dt><dd>{dueDate(task.due_on)}</dd>
        </div>
      </dl>
      {task.description && <p className="proposal-copy">{task.description}</p>}
      {source && <p className="work-source"><strong>Tờ trình liên kết</strong> <Link href={"/to-trinh/"+source.id}>{source.title}</Link></p>}
      {next && <form method="post" action={action("work-task-status")}>
        <input type="hidden" name="task" value={task.id} /><input type="hidden" name="status" value={next} />
        <button className="primary">{next === "in_progress" ? "Bắt đầu làm" : "Đánh dấu hoàn thành"}</button>
      </form>}
    </article>
    <section className="card form-card"><h2>Lịch sử công việc</h2>
      <ol className="proposal-history">{history.map(event=><li key={event.status}>
        <strong>{event.status === "pending" ? "Đã giao việc" : taskStatuses[event.status]}</strong>
        <small>{event.actor} · {day(event.occurred_at)}</small>
      </li>)}</ol>
    </section>
  </Shell>;
}

import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { viewer } from "../../../lib/current";
import { canAssignTask,canUseModule,moduleEnabled } from "../../../lib/modules.mjs";
import { approvedTaskSource,eligibleAssignees,nextTaskStatus,taskComments,taskHistory,taskStatuses,workTask } from "../../../lib/work-tasks.mjs";
import { id } from "../../../lib/manage.mjs";
import { action,day,Shell } from "../../ui";
import { TaskStatus,dueDate } from "../task-ui";
import AssigneePicker from "../assignee-picker";
import WorkDiscussion from "../discussion";
import AdminDialog from "../../admin-dialog";

export const dynamic = "force-dynamic";

const historyLabels = {...taskStatuses,pending:"Đã giao việc",deadline:"Đổi hạn hoàn thành",assignee:"Bàn giao công việc"};

export default async function TaskDetail({params,searchParams}) {
  if (!moduleEnabled("tasks")) notFound();
  const [user,path,filters] = await Promise.all([viewer(),params,searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"tasks")) notFound();
  const selected = id(path.id);
  if (!selected) notFound();
  const task = await workTask(user,selected);
  if (!task) notFound();
  const before = id(filters.before);
  const editable = task.creator_id === user.id && task.status !== "completed" && canAssignTask(user);
  const [history,source,comments,people] = await Promise.all([taskHistory(user,selected),
    task.proposal_id && canUseModule(user,"proposals") ? approvedTaskSource(user,task.proposal_id) : null,
    taskComments(user,selected,before),
    editable ? eligibleAssignees() : []]);
  const recipients = editable && !people.some(person=>person.id === task.assignee_id) ?
    [{id:task.assignee_id,name:task.assignee+" · Không còn khả dụng"},...people] : people;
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
      {task.result && <section className="work-source"><strong>Kết quả công việc</strong><p className="proposal-copy">{task.result}</p></section>}
      {next && <form className="stack" method="post" action={action("work-task-status")}>
        <input type="hidden" name="task" value={task.id} /><input type="hidden" name="status" value={next} />
        {next === "completed" && <label>Kết quả công việc<textarea name="note" rows={3} maxLength={3000} /></label>}
        <button className="primary">{next === "in_progress" ? "Bắt đầu làm" : "Đánh dấu hoàn thành"}</button>
      </form>}
      {editable && <div className="actions"><AdminDialog label="Đổi hạn hoặc người thực hiện" context={task.title}>
        <form className="stack work-form" method="post" action={action("work-task-edit")}>
          <input type="hidden" name="task" value={task.id} /><input type="hidden" name="revision" value={task.revision} />
          <label>Hạn hoàn thành<input name="due_on" type="date" required defaultValue={task.due_on} /></label>
          <AssigneePicker people={recipients} initialAssignee={task.assignee_id} />
          <button className="primary">Lưu thay đổi</button>
        </form>
      </AdminDialog></div>}
    </article>
    <WorkDiscussion task={task.id} comments={comments} before={before} />
    <section className="card form-card"><h2>Lịch sử công việc</h2>
      <ol className="proposal-history">{history.map(event=><li key={event.kind+"-"+event.entry_id}>
        <strong>{historyLabels[event.kind]}</strong>
        <small>{event.actor} · {day(event.occurred_at)}</small>
        {event.body && <p className="proposal-copy">{event.body}</p>}
      </li>)}</ol>
    </section>
  </Shell>;
}

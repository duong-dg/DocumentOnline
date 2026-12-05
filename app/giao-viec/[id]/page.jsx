import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { viewer } from "../../../lib/current";
import { canUseModule,moduleEnabled } from "../../../lib/modules.mjs";
import { approvedTaskSource,canManageWork,canSplitWork,childWorkTasks,eligibleAssignees,nextTaskStatus,taskComments,taskHistory,taskStatuses,
  workCollaborators,workDepartments,workTask } from "../../../lib/work-tasks.mjs";
import { id } from "../../../lib/manage.mjs";
import { action,day,Shell } from "../../ui";
import { TaskStatus,dueDate } from "../task-ui";
import AssigneePicker from "../assignee-picker";
import CollaboratorPicker from "../collaborator-picker";
import WorkDiscussion from "../discussion";
import AdminDialog from "../../admin-dialog";

export const dynamic = "force-dynamic";

const historyLabels = {...taskStatuses,pending:"Đã giao việc",deadline:"Đổi hạn hoàn thành",assignee:"Bàn giao công việc",
  department:"Đổi phòng ban",collaborators:"Cập nhật người phối hợp",delegation:"Đổi quyền bàn giao"};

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
  const owner = task.creator_id === user.id;
  const assigned = task.assignee_id === user.id;
  const editable = task.status !== "completed" && canManageWork(user,task);
  const [history,source,comments,people,departments,collaborators,children,parent] = await Promise.all([taskHistory(user,selected),
    task.proposal_id && canUseModule(user,"proposals") ? approvedTaskSource(user,task.proposal_id) : null,
    taskComments(user,selected,before),
    editable ? eligibleAssignees() : [],
    editable && owner && !task.parent_task_id ? workDepartments() : undefined,
    workCollaborators(user,selected),
    owner || assigned ? childWorkTasks(user,selected) : [],
    task.parent_task_id ? workTask(user,task.parent_task_id) : null]);
  const recipients = editable && !people.some(person=>person.id === task.assignee_id) ?
    [{id:task.assignee_id,name:task.assignee+" · Không còn khả dụng"},...people] : people;
  const additional = people.filter(person=>person.id !== task.creator_id && person.id !== task.assignee_id);
  const available = new Set(additional.map(person=>person.id));
  const team = [...collaborators.filter(person=>!available.has(person.id))
    .map(person=>({...person,name:person.name+" · Không còn khả dụng"})),...additional];
  const next = assigned ? nextTaskStatus[task.status] : undefined;
  const awaitingChildren = next === "completed" && children.some(child=>child.status!=="completed");
  const split = canSplitWork(user,task);
  const listScope = owner ? "?view=sent" : assigned ? "" : "?view=collaboration";
  return <Shell user={user} title="Chi tiết công việc" workspace="tasks" active="work-tasks">
    <p className="back-link"><Link href={"/giao-viec"+listScope}>Về danh sách công việc</Link></p>
    <article className="card form-card stack work-form">
      <header className="work-heading"><h2>{task.title}</h2><TaskStatus task={task} /></header>
      <dl className="work-meta">
        <div><dt>Người giao</dt><dd>{task.creator}</dd></div>
        <div><dt>Người thực hiện chính</dt><dd>{task.assignee}</dd></div>
        {task.department && <div><dt>Phòng ban phụ trách</dt><dd>{task.department}</dd></div>}
        <div className={task.overdue ? "proposal-overdue" : undefined}>
          <dt>{task.overdue ? "Quá hạn từ" : "Hạn hoàn thành"}</dt><dd>{dueDate(task.due_on)}</dd>
        </div>
      </dl>
      {task.description && <p className="proposal-copy">{task.description}</p>}
      {parent && <p className="work-source"><strong>Việc của phòng ban</strong> <Link href={"/giao-viec/"+parent.id}>{parent.title}</Link></p>}
      {source && <p className="work-source"><strong>Tờ trình liên kết</strong> <Link href={"/to-trinh/"+source.id}>{source.title}</Link></p>}
      {task.result && <section className="work-source"><strong>Kết quả công việc</strong><p className="proposal-copy">{task.result}</p></section>}
      {next && <form className="stack" method="post" action={action("work-task-status")}>
        <input type="hidden" name="task" value={task.id} /><input type="hidden" name="status" value={next} />
        {next === "completed" && <label>Kết quả công việc<textarea name="note" rows={3} maxLength={3000} /></label>}
        <button className="primary" disabled={awaitingChildren}>{next === "in_progress" ? "Bắt đầu làm" : "Đánh dấu hoàn thành"}</button>
        {awaitingChildren && <small>Các việc đã chia cần hoàn thành trước khi đóng việc của phòng ban.</small>}
      </form>}
      {editable && <div className="actions"><AdminDialog label={owner ? "Điều chỉnh công việc" : "Bàn giao công việc"} context={task.title}>
        <form className="stack work-form" method="post" action={action("work-task-edit")}>
          <input type="hidden" name="task" value={task.id} /><input type="hidden" name="revision" value={task.revision} />
          {owner && <label>Hạn hoàn thành<input name="due_on" type="date" required defaultValue={task.due_on} /></label>}
          <AssigneePicker people={recipients} initialAssignee={task.assignee_id}
            departments={departments} initialDepartment={task.routing_department_id ?? task.department_id ?? ""} />
          {owner && <>
            <input type="hidden" name="delegation_policy" value="1" />
            <label className="permission"><input type="checkbox" name="allow_delegation" defaultChecked={task.allow_delegation} />
              Cho phép người thực hiện thêm người phối hợp và bàn giao</label>
          </>}
          <button className="primary">{owner ? "Lưu thay đổi" : "Xác nhận bàn giao"}</button>
        </form>
      </AdminDialog></div>}
    </article>
    {(split || children.length > 0) && <section className="card form-card work-form">
      <header className="work-heading"><h2>Việc đã chia</h2>
        {split && <Link className="button secondary" href={`/giao-viec/tao?parent=${task.id}`}>Chia việc cho nhân viên</Link>}
      </header>
      {children.length ? <ul className="item-list">{children.map(child=><li key={child.id}>
        {child.accessible ? <Link href={"/giao-viec/"+child.id}>{child.title}</Link> : <strong>{child.title}</strong>}
        <small>{child.assignee} · {taskStatuses[child.status]}</small>
      </li>)}</ul> : <p className="muted">Chưa chia việc cho nhân viên.</p>}
    </section>}
    {(editable || collaborators.length > 0) && <section className="card form-card work-form">
      <header className="work-heading"><h2>Người phối hợp</h2>
      {editable && <AdminDialog label="Chọn người phối hợp" context={task.title}>
        <form className="stack work-form" method="post" action={action("work-task-team")}>
          <input type="hidden" name="task" value={task.id} /><input type="hidden" name="revision" value={task.revision} />
          <p className="muted">Người phối hợp xem và trao đổi trong việc. {owner ? "Người thực hiện chính cập nhật trạng thái." :
            "Người giao có thể bỏ người phối hợp đã lưu."}</p>
          <CollaboratorPicker people={team} initial={collaborators} canRemove={owner} />
          <button className="primary">Lưu người phối hợp</button>
        </form>
      </AdminDialog>}</header>
      {collaborators.length ? <ul className="item-list">{collaborators.map(person=><li key={person.id}>{person.name}</li>)}</ul> :
        <p className="muted">Chưa có người phối hợp.</p>}
    </section>}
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

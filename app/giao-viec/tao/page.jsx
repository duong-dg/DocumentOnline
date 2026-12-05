import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { viewer } from "../../../lib/current";
import { canAssignTask,canUseModule,moduleEnabled } from "../../../lib/modules.mjs";
import { approvedTaskSource,canSplitWork,eligibleAssignees,workDepartments,workTask } from "../../../lib/work-tasks.mjs";
import { id } from "../../../lib/manage.mjs";
import { action,Shell } from "../../ui";
import AssigneePicker from "../assignee-picker";

export const dynamic = "force-dynamic";

export default async function NewWorkTask({searchParams}) {
  if (!moduleEnabled("tasks")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"tasks")) notFound();
  const proposal = id(params.proposal);
  const parentId = id(params.parent);
  if (params.parent !== undefined && (!parentId || proposal)) notFound();
  const parent = parentId ? await workTask(user,parentId) : null;
  if (parentId ? !parent || !canSplitWork(user,parent) : !canAssignTask(user)) notFound();
  if (params.proposal !== undefined && (!proposal || !canUseModule(user,"proposals"))) notFound();
  const [source,people,departments] = await Promise.all([proposal ? approvedTaskSource(user,proposal) : null,
    eligibleAssignees(),parent ? undefined : workDepartments()]);
  if (proposal && !source) notFound();
  const eligible = parent ? people.filter(person=>person.departments.includes(parent.department_id)) : people;
  return <Shell user={user} title={parent ? "Chia việc cho nhân viên" : "Giao việc mới"} workspace="tasks" active="work-new">
    <p className="back-link"><Link href={parent ? "/giao-viec/"+parent.id : source ? "/to-trinh/"+source.id : "/giao-viec"}>
      {parent ? "Về việc của phòng ban" : source ? "Về tờ trình" : "Về danh sách công việc"}</Link></p>
    <section className="card form-card work-form">
      {source && <p className="work-source"><strong>Tờ trình đã duyệt</strong> <Link href={"/to-trinh/"+source.id}>{source.title}</Link></p>}
      {parent && <p className="work-source"><strong>Việc của {parent.department}</strong>{parent.title}</p>}
      <form className="stack" method="post" action={action("work-task-create")}>
        <input type="hidden" name="request_key" value={randomUUID()} />
        {source && <input type="hidden" name="proposal" value={source.id} />}
        {parent && <input type="hidden" name="parent_task" value={parent.id} />}
        <label>Tên công việc<input name="title" required maxLength={180} /></label>
        <label>Nội dung<textarea name="description" maxLength={6000} rows={5} /></label>
        <AssigneePicker people={eligible} departments={departments} automatic multiple />
        <label>Hạn hoàn thành<input name="due_on" type="date" required defaultValue={parent?.due_on} /></label>
        <label className="permission"><input type="checkbox" name="allow_delegation" />
          Cho phép người thực hiện thêm người phối hợp và bàn giao</label>
        <button className="primary">Giao việc</button>
      </form>
    </section>
  </Shell>;
}

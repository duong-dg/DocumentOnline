import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { viewer } from "../../../lib/current";
import { canAssignTask,canUseModule,moduleEnabled } from "../../../lib/modules.mjs";
import { approvedTaskSource,eligibleAssignees,workDepartments } from "../../../lib/work-tasks.mjs";
import { id } from "../../../lib/manage.mjs";
import { action,Shell } from "../../ui";
import AssigneePicker from "../assignee-picker";

export const dynamic = "force-dynamic";

export default async function NewWorkTask({searchParams}) {
  if (!moduleEnabled("tasks")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canAssignTask(user)) notFound();
  const proposal = id(params.proposal);
  if (params.proposal !== undefined && (!proposal || !canUseModule(user,"proposals"))) notFound();
  const [source,people,departments] = await Promise.all([proposal ? approvedTaskSource(user,proposal) : null,
    eligibleAssignees(),workDepartments()]);
  if (proposal && !source) notFound();
  return <Shell user={user} title="Giao việc mới" workspace="tasks" active="work-new">
    <p className="back-link"><Link href={source ? "/to-trinh/"+source.id : "/giao-viec"}>{source ? "Về tờ trình" : "Về danh sách công việc"}</Link></p>
    <section className="card form-card work-form">
      {source && <p className="work-source"><strong>Tờ trình đã duyệt</strong> <Link href={"/to-trinh/"+source.id}>{source.title}</Link></p>}
      <form className="stack" method="post" action={action("work-task-create")}>
        <input type="hidden" name="request_key" value={randomUUID()} />
        {source && <input type="hidden" name="proposal" value={source.id} />}
        <label>Tên công việc<input name="title" required maxLength={180} /></label>
        <label>Nội dung<textarea name="description" maxLength={6000} rows={5} /></label>
        <AssigneePicker people={people} departments={departments} />
        <label>Hạn hoàn thành<input name="due_on" type="date" required /></label>
        <label className="permission"><input type="checkbox" name="allow_delegation" />
          Cho phép người thực hiện thêm người phối hợp và bàn giao</label>
        <button className="primary">Giao việc</button>
      </form>
    </section>
  </Shell>;
}

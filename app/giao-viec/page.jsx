import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { viewer } from "../../lib/current";
import { canAssignTask,canUseModule,moduleEnabled } from "../../lib/modules.mjs";
import { listedTasks,taskStatuses,taskUrl } from "../../lib/work-tasks.mjs";
import { Shell } from "../ui";
import { TaskStatus,dueDate } from "./task-ui";

export const dynamic = "force-dynamic";

export default async function WorkList({searchParams}) {
  if (!moduleEnabled("tasks")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"tasks")) notFound();
  const view = ["sent","collaboration"].includes(params.view) ? params.view : "";
  const sent = view === "sent";
  const status = typeof params.status === "string" && Object.hasOwn(taskStatuses,params.status) ? params.status : "";
  const page = typeof params.page === "string" && /^[1-9]\d{0,3}$/.test(params.page) ? Number(params.page) : 1;
  const tasks = await listedTasks(user,view,status,(page-1)*30);
  const pageHref = number => "/giao-viec?"+new URLSearchParams({...(view ? {view} : {}),...(status ? {status} : {}),page:number});

  return <Shell user={user} title="Giao việc" workspace="tasks" active={sent ? "work-sent" : "work-tasks"}
    cta={canAssignTask(user) && <Link className="button primary work-cta" href="/giao-viec/tao">Giao việc mới</Link>}>
    <section className="card proposal-list work-list">
      <header><nav className="work-tabs" aria-label="Danh sách công việc">
        <Link href="/giao-viec" aria-current={!view ? "page" : undefined}>Việc của tôi</Link>
        <Link href="/giao-viec?view=sent" aria-current={sent ? "page" : undefined}>Việc đã giao</Link>
        <Link href="/giao-viec?view=collaboration" aria-current={view === "collaboration" ? "page" : undefined}>Phối hợp</Link>
      </nav></header>
      <form className="filters work-filters" method="get" action="/giao-viec">
        {view && <input type="hidden" name="view" value={view} />}
        <select name="status" aria-label="Trạng thái công việc" defaultValue={status}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(taskStatuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
        <button>Lọc</button>
      </form>
      {tasks.length ? <ul>{tasks.slice(0,30).map(task=><li className="work-row" key={task.id}>
        <div className="work-row-body"><Link className="proposal-row-link" href={taskUrl(task.id)}>{task.title}</Link>
          <small>{sent ? "Người thực hiện" : "Người giao"} · {sent ? task.assignee : task.creator}</small>
          {task.department && <small>Phòng ban · {task.department}</small>}
          <small className={task.overdue ? "proposal-overdue" : undefined}>
            {task.overdue ? "Quá hạn từ" : "Hạn hoàn thành"} · {dueDate(task.due_on)}
          </small>
        </div>
        <TaskStatus task={task} />
      </li>)}</ul> : <p className="empty muted">{status ? "Không có công việc ở trạng thái này." :
        sent ? "Bạn chưa giao công việc nào." : view === "collaboration" ? "Bạn chưa có việc cần phối hợp." : "Bạn chưa có công việc được giao."}</p>}
      {(page>1 || tasks.length>30) && <div className="actions proposal-pagination">
        {page>1 && <Link className="button compact" href={pageHref(page-1)}>Trang trước</Link>}
        {tasks.length>30 && <Link className="button compact" href={pageHref(page+1)}>Trang sau</Link>}
      </div>}
    </section>
  </Shell>;
}

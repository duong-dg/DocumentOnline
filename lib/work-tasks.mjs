import { query,transaction } from "./db.mjs";
import { id,invalid,text } from "./manage.mjs";
import { canUseModule } from "./modules.mjs";

export const taskStatuses = {pending:"Chờ làm",in_progress:"Đang làm",completed:"Hoàn thành"};
export const nextTaskStatus = {pending:"in_progress",in_progress:"completed"};
export const taskUrl = task => "/giao-viec/" + task;
const today = "(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";
const requestToken = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function deadline(value) {
  const date = typeof value === "string" && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ? new Date(value+"T00:00:00Z") : null;
  if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==value) invalid("Chọn hạn hoàn thành hợp lệ.");
  return value;
}

async function activeAssignee(client,assignee) {
  const {rows:[person]} = await client.query(`SELECT display_name FROM employees
    WHERE id=$1 AND employee_module_access(id,'tasks') FOR SHARE`,[assignee]);
  if (!person) invalid("Người thực hiện chưa được cấp quyền Giao việc hoặc không còn hoạt động.");
  return person;
}

export const eligibleAssignees = async () => (await query(`SELECT e.id,concat_ws(' · ',e.display_name,e.username,e.job_title) AS name
  FROM employees e WHERE employee_module_access(e.id,'tasks') ORDER BY e.display_name,e.id`)).rows;

export const approvedTaskSource = async (user,proposal,execute=query) => (await execute(`
  SELECT p.id,p.title FROM proposals p WHERE p.id=$1 AND p.status='approved'
    AND ($3::boolean OR can_view_proposal($2,p.id))`,[proposal,user.id,user.role==="admin"])).rows[0];

const taskColumns = `t.id,t.creator_id,t.assignee_id,t.proposal_id,t.title,t.description,t.due_on::text AS due_on,t.status,
  t.due_on<${today} AND t.status<>'completed' AS overdue,creator.display_name AS creator,assignee.display_name AS assignee`;
const taskTables = `FROM work_tasks t JOIN employees creator ON creator.id=t.creator_id JOIN employees assignee ON assignee.id=t.assignee_id`;

export const workTask = async (user,task) => (await query(`SELECT ${taskColumns},t.revision,
  (SELECT h.note FROM work_task_events h WHERE h.task_id=t.id AND h.status='completed') AS result
  ${taskTables}
  WHERE t.id=$1 AND can_view_work_task($2,t.id)`,[task,user.id])).rows[0];

export const listedTasks = async (user,sent,status,offset) => (await query(`SELECT ${taskColumns} ${taskTables}
  WHERE (CASE WHEN $2 THEN t.creator_id ELSE t.assignee_id END)=$1 AND can_view_work_task($1,t.id)
    AND ($3='' OR t.status=$3)
  ORDER BY t.status='completed',t.due_on,t.id DESC LIMIT 31 OFFSET $4`,[user.id,sent,status,offset])).rows;

export const taskHistory = async (user,task) => (await query(`WITH events AS (
    SELECT task_id,actor_id,status AS kind,occurred_at,NULL::text AS body,0::bigint AS entry_id
    FROM work_task_events WHERE task_id=$1
    UNION ALL
    SELECT task_id,actor_id,kind,occurred_at,body,id FROM work_task_updates WHERE task_id=$1 AND kind<>'comment'
  ) SELECT h.kind,h.body,h.entry_id,h.occurred_at,e.display_name AS actor
    FROM events h JOIN employees e ON e.id=h.actor_id WHERE can_view_work_task($2,h.task_id)
    ORDER BY h.occurred_at,h.entry_id,h.kind DESC`,[task,user.id])).rows;

export const taskComments = async (user,task,before) => (await query(`SELECT m.id,m.body,m.occurred_at,e.display_name AS actor
  FROM work_task_updates m JOIN employees e ON e.id=m.actor_id
  WHERE m.task_id=$1 AND m.kind='comment' AND ($3::bigint IS NULL OR m.id<$3)
    AND can_view_work_task($2,m.task_id)
  ORDER BY m.id DESC LIMIT 26`,[task,user.id,before])).rows;

async function notify(client,task,recipient,sender,title) {
  if (recipient === sender) return;
  await client.query(`INSERT INTO notifications(recipient_id,sender_id,title,body,work_task_id)
    VALUES($1,$2,$3,$4,$5)`,[recipient,sender,title,"Mở công việc để xem chi tiết.",task]);
}

export async function createWorkTask(user,form) {
  const assignee = id(form.get("assignee"));
  const proposal = id(form.get("proposal"));
  const key = form.get("request_key");
  const title = text(form,"title",180);
  const due = deadline(form.get("due_on"));
  if (!assignee || typeof key !== "string" || !requestToken.test(key)) invalid("Biểu mẫu giao việc không hợp lệ.");
  const description = form.has("description") ? form.get("description") : "";
  if (typeof description !== "string" || description.length>6000 || description.includes("\0")) invalid("Nội dung việc không hợp lệ.");
  if (form.has("proposal") && (!proposal || !canUseModule(user,"proposals"))) invalid("Tờ trình liên kết không khả dụng.");
  return transaction(async client => {
    if (proposal && !await approvedTaskSource(user,proposal,client.query.bind(client))) invalid("Chỉ liên kết tờ trình đã duyệt mà bạn có quyền xem.");
    await activeAssignee(client,assignee);
    const pk = [user.id,key];
    const {rows:[created]} = await client.query(`INSERT INTO work_tasks(creator_id,request_key,assignee_id,proposal_id,title,description,due_on)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(creator_id,request_key) DO NOTHING RETURNING id`,
      [...pk,assignee,proposal,title,description.trim(),due]);
    if (!created) {
      const {rows:[existing]} = await client.query("SELECT id FROM work_tasks WHERE creator_id=$1 AND request_key=$2",pk);
      return taskUrl(existing.id);
    }
    await client.query("INSERT INTO work_task_events(task_id,actor_id,status) VALUES($1,$2,'pending')",[created.id,user.id]);
    await notify(client,created.id,assignee,user.id,"Bạn được giao việc mới");
    return taskUrl(created.id);
  });
}

export async function updateWorkTask(user,form) {
  const task = id(form.get("task"));
  const target = form.get("status");
  if (!task || !["in_progress","completed"].includes(target)) invalid("Thao tác công việc không hợp lệ.");
  const rawNote = target === "completed" ? form.get("note") : null;
  if (rawNote !== null && (typeof rawNote !== "string" || rawNote.length>3000 || rawNote.includes("\0"))) invalid("Kết quả công việc không hợp lệ.");
  return transaction(async client => {
    const {rows:[item]} = await client.query(`SELECT status,creator_id FROM work_tasks
      WHERE id=$1 AND assignee_id=$2 AND employee_module_access($2,'tasks') FOR UPDATE`,[task,user.id]);
    if (!item) return null;
    if (item.status === target) return taskUrl(task);
    if (nextTaskStatus[item.status] !== target) invalid("Trạng thái đã thay đổi. Hãy tải lại công việc.");
    await client.query("UPDATE work_tasks SET status=$2,updated_at=now(),revision=revision+1 WHERE id=$1",[task,target]);
    await client.query("INSERT INTO work_task_events(task_id,actor_id,status,note) VALUES($1,$2,$3,$4)",
      [task,user.id,target,rawNote?.trim() || null]);
    if (target === "completed") await notify(client,task,item.creator_id,user.id,"Công việc đã hoàn thành");
    return taskUrl(task);
  });
}

export async function editWorkTask(user,form) {
  const task = id(form.get("task"));
  const assignee = id(form.get("assignee"));
  const revision = form.get("revision");
  const due = deadline(form.get("due_on"));
  if (!task || !assignee || typeof revision !== "string" || !/^\d{1,10}$/.test(revision)) invalid("Biểu mẫu công việc không hợp lệ.");
  return transaction(async client => {
    const {rows:[item]} = await client.query(`SELECT t.status,t.assignee_id,t.revision,t.due_on::text AS due_on,
        to_char(t.due_on,'DD/MM/YYYY') AS old_deadline,e.display_name AS old_assignee
      FROM work_tasks t JOIN employees e ON e.id=t.assignee_id
      WHERE t.id=$1 AND t.creator_id=$2 AND employee_module_access($2,'tasks') FOR UPDATE OF t`,[task,user.id]);
    if (!item) return null;
    if (item.status === "completed") invalid("Công việc đã hoàn thành.");
    if (String(item.revision) !== revision) invalid("Công việc đã được cập nhật. Tải lại trước khi lưu.");
    const moved = item.assignee_id !== assignee;
    const extended = item.due_on !== due;
    if (!moved && !extended) return taskUrl(task);
    const nextAssignee = moved ? await activeAssignee(client,assignee) : null;
    await client.query("UPDATE work_tasks SET assignee_id=$2,due_on=$3,updated_at=now(),revision=revision+1 WHERE id=$1",[task,assignee,due]);
    if (moved) {
      await client.query("INSERT INTO work_task_updates(task_id,actor_id,kind,body) VALUES($1,$2,'assignee',$3)",
        [task,user.id,`Từ ${item.old_assignee} sang ${nextAssignee.display_name}.`]);
      if (item.assignee_id !== user.id) await client.query(
        "UPDATE notifications SET read_at=now() WHERE work_task_id=$1 AND recipient_id=$2 AND read_at IS NULL",[task,item.assignee_id]);
    }
    if (extended) await client.query("INSERT INTO work_task_updates(task_id,actor_id,kind,body) VALUES($1,$2,'deadline',$3)",
      [task,user.id,`Từ ${item.old_deadline} sang ${due.split("-").reverse().join("/")}.`]);
    await notify(client,task,assignee,user.id,moved ? "Bạn được bàn giao công việc" : "Hạn công việc đã thay đổi");
    return taskUrl(task);
  });
}

export async function commentWorkTask(user,form) {
  const task = id(form.get("task"));
  const key = form.get("request_key");
  const message = text(form,"comment",3000);
  if (!task || typeof key !== "string" || !requestToken.test(key)) invalid("Biểu mẫu trao đổi không hợp lệ.");
  return transaction(async client => {
    const {rows:[item]} = await client.query(`SELECT creator_id,assignee_id FROM work_tasks
      WHERE id=$1 AND $2::bigint IN (creator_id,assignee_id) AND employee_module_access($2,'tasks') FOR UPDATE`,[task,user.id]);
    if (!item) return null;
    const {rowCount} = await client.query(`INSERT INTO work_task_updates(task_id,actor_id,kind,body,request_key)
      VALUES($1,$2,'comment',$3,$4) ON CONFLICT (task_id,actor_id,request_key) DO NOTHING`,[task,user.id,message,key]);
    if (rowCount) await notify(client,task,item.creator_id === user.id ? item.assignee_id : item.creator_id,user.id,"Có trao đổi mới trong công việc");
    return taskUrl(task)+"#trao-doi";
  });
}

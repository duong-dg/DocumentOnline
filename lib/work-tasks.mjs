import { randomUUID } from "node:crypto";
import { query,transaction } from "./db.mjs";
import { id,invalid,text } from "./manage.mjs";
import { canAssignTask,canUseModule } from "./modules.mjs";
import { departmentPaths } from "./departments.mjs";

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

async function activeAssignee(client,assignee,department) {
  const {rows:[person]} = await client.query(`${departmentPaths}
    SELECT e.display_name FROM employees e LEFT JOIN department_paths d ON d.id=e.department_id
    WHERE e.id=$1 AND employee_module_access(e.id,'tasks')
      AND ($2::bigint IS NULL OR $2=ANY(d.ancestors)) FOR SHARE OF e`,[assignee,department]);
  if (!person && department) invalid("Chọn người thực hiện thuộc phòng ban này hoặc một phòng ban trực thuộc và có quyền Giao việc.");
  if (!person) invalid("Người thực hiện chưa được cấp quyền Giao việc hoặc không còn hoạt động.");
  return person;
}

function selectedDepartment(form) {
  const value = form.get("department");
  if (value === null || value === "") return null;
  return id(value) || invalid("Phòng ban không hợp lệ.");
}

export const eligibleAssignees = async () => (await query(`${departmentPaths}
  SELECT e.id,concat_ws(' · ',e.display_name,e.username,e.job_title) AS name,COALESCE(d.ancestors,'{}') AS departments
  FROM employees e LEFT JOIN department_paths d ON d.id=e.department_id
  WHERE employee_module_access(e.id,'tasks') ORDER BY e.display_name,e.id`)).rows;

export const workDepartments = async () => (await query(`${departmentPaths}
  SELECT p.id,p.path AS name,e.display_name AS lead FROM department_paths p
  JOIN departments d ON d.id=p.id LEFT JOIN employees e ON e.id=d.work_lead_id AND employee_module_access(e.id,'tasks')
  ORDER BY p.path,p.id`)).rows;
export const canManageWork = (user,task) => task.creator_id === user.id ? Boolean(canAssignTask(user) || task.routing_assignee_id===user.id) :
  task.assignee_id === user.id && task.allow_delegation;

export const approvedTaskSource = async (user,proposal,execute=query) => (await execute(`
  SELECT p.id,p.title FROM proposals p WHERE p.id=$1 AND p.status='approved'
    AND ($3::boolean OR can_view_proposal($2,p.id))`,[proposal,user.id,user.role==="admin"])).rows[0];

const taskColumns = `t.id,t.creator_id,t.assignee_id,t.proposal_id,t.title,t.description,t.due_on::text AS due_on,t.status,
  t.department_id,t.allow_delegation,t.parent_task_id,d.name AS department,
  t.due_on<${today} AND t.status<>'completed' AS overdue,creator.display_name AS creator,assignee.display_name AS assignee`;
const taskTables = `FROM work_tasks t JOIN employees creator ON creator.id=t.creator_id
  JOIN employees assignee ON assignee.id=t.assignee_id LEFT JOIN departments d ON d.id=t.department_id`;

export const workTask = async (user,task) => (await query(`SELECT ${taskColumns},t.revision,
  (SELECT h.note FROM work_task_events h WHERE h.task_id=t.id AND h.status='completed') AS result,
  parent.assignee_id AS routing_assignee_id,parent.department_id AS routing_department_id
  ${taskTables} LEFT JOIN work_tasks parent ON parent.id=t.parent_task_id
  WHERE t.id=$1 AND can_view_work_task($2,t.id)`,[task,user.id])).rows[0];

export const listedTasks = async (user,view,status,offset) => (await query(`SELECT ${taskColumns} ${taskTables}
  WHERE (CASE $2 WHEN 'sent' THEN t.creator_id=$1 WHEN 'collaboration' THEN EXISTS (
    SELECT 1 FROM work_task_collaborators c WHERE c.task_id=t.id AND c.employee_id=$1
  ) ELSE t.assignee_id=$1 END) AND can_view_work_task($1,t.id)
    AND ($3='' OR t.status=$3)
  ORDER BY t.status='completed',t.due_on,t.id DESC LIMIT 31 OFFSET $4`,[user.id,view,status,offset])).rows;

export const workCollaborators = async (user,task) => (await query(`SELECT e.id,concat_ws(' · ',e.display_name,e.username,e.job_title) AS name
  FROM work_task_collaborators c JOIN employees e ON e.id=c.employee_id
  WHERE c.task_id=$1 AND can_view_work_task($2,c.task_id) ORDER BY e.display_name,e.id`,[task,user.id])).rows;

export const childWorkTasks = async (user,task) => (await query(`SELECT c.id,c.title,c.status,e.display_name AS assignee,
    can_view_work_task($2,c.id) AS accessible
  FROM work_tasks c JOIN work_tasks p ON p.id=c.parent_task_id JOIN employees e ON e.id=c.assignee_id
  WHERE p.id=$1 AND $2::bigint IN (p.creator_id,p.assignee_id) AND can_view_work_task($2,p.id)
  ORDER BY c.id`,[task,user.id])).rows;

export const canSplitWork = (user,task) => task.assignee_id===user.id && Boolean(task.department_id) && task.status!=="completed";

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

async function notifyParticipants(client,task,sender,title) {
  await client.query(`INSERT INTO notifications(recipient_id,sender_id,title,body,work_task_id)
    SELECT employee_id,$2,$3,'Mở công việc để xem chi tiết.',$1 FROM (
      SELECT creator_id AS employee_id FROM work_tasks WHERE id=$1
      UNION SELECT assignee_id FROM work_tasks WHERE id=$1
      UNION SELECT employee_id FROM work_task_collaborators WHERE task_id=$1
    ) recipients WHERE employee_id<>$2 AND employee_module_access(employee_id,'tasks')`,[task,sender,title]);
}

export async function createWorkTask(user,form) {
  const assignees = [...new Set(form.getAll("assignee").map(id))];
  const proposal = id(form.get("proposal"));
  const parent = id(form.get("parent_task"));
  const department = selectedDepartment(form);
  const key = form.get("request_key");
  const title = text(form,"title",180);
  const due = deadline(form.get("due_on"));
  if (typeof key !== "string" || !requestToken.test(key) || assignees.includes(null) || assignees.length>20 ||
      (!department && !assignees.length)) invalid("Chọn phòng ban hoặc từ 1 đến 20 người thực hiện.");
  if (form.has("parent_task") && (!parent || proposal || department)) invalid("Công việc nguồn không hợp lệ.");
  const description = form.has("description") ? form.get("description") : "";
  if (typeof description !== "string" || description.length>6000 || description.includes("\0")) invalid("Nội dung việc không hợp lệ.");
  if (form.has("proposal") && (!proposal || !canUseModule(user,"proposals"))) invalid("Tờ trình liên kết không khả dụng.");
  return transaction(async client => {
    let parentTask;
    if (parent) {
      const {rows:[source]} = await client.query(`SELECT assignee_id,department_id,status FROM work_tasks WHERE id=$1
        AND assignee_id=$2 AND employee_module_access($2,'tasks') FOR UPDATE`,[parent,user.id]);
      if (!source) return null;
      parentTask = source;
    }
    const pk = [user.id,key];
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["work-task:"+pk.join(":")]);
    const {rows:[existing]} = await client.query("SELECT id,parent_task_id,batch_size FROM work_tasks WHERE creator_id=$1 AND request_key=$2",pk);
    if (existing) return existing.batch_size>1 ? (existing.parent_task_id ? taskUrl(existing.parent_task_id) : "/giao-viec?view=sent") : taskUrl(existing.id);
    if (parentTask && !canSplitWork(user,parentTask)) invalid("Việc nguồn không còn mở để chia cho nhân viên.");
    if (proposal && !await approvedTaskSource(user,proposal,client.query.bind(client))) invalid("Chỉ liên kết tờ trình đã duyệt mà bạn có quyền xem.");
    let recipients = assignees;
    if (department) {
      const {rows:[group]} = await client.query("SELECT work_lead_id FROM departments WHERE id=$1 FOR SHARE",[department]);
      if (!group?.work_lead_id) invalid("Phòng ban chưa có người nhận việc. Hãy liên hệ quản trị viên.");
      if (assignees.length && (assignees.length !== 1 || assignees[0] !== group.work_lead_id)) {
        invalid("Công việc của phòng ban được gửi đến người nhận việc đã cấu hình.");
      }
      recipients = [group.work_lead_id];
    }
    for (const person of [...recipients].sort()) await activeAssignee(client,person,parentTask?.department_id ?? null);
    let first;
    for (const [index,assignee] of recipients.entries()) {
      const {rows:[created]} = await client.query(`INSERT INTO work_tasks(
          creator_id,request_key,assignee_id,proposal_id,title,description,due_on,department_id,allow_delegation,parent_task_id,batch_size
        ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [user.id,index===0 ? key : randomUUID(),assignee,proposal,title,description.trim(),due,department,
          form.has("allow_delegation"),parent,recipients.length]);
      first ??= created.id;
      await client.query("INSERT INTO work_task_events(task_id,actor_id,status) VALUES($1,$2,'pending')",[created.id,user.id]);
      await notify(client,created.id,assignee,user.id,department ? "Có công việc mới cho phòng ban" : "Bạn được giao việc mới");
    }
    return recipients.length>1 ? (parent ? taskUrl(parent) : "/giao-viec?view=sent") : taskUrl(first);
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
    if (target === "completed") {
      const {rows:[children]} = await client.query(`SELECT EXISTS(
        SELECT 1 FROM work_tasks WHERE parent_task_id=$1 AND status<>'completed'
      ) AS pending`,[task]);
      if (children.pending) invalid("Cần hoàn thành các việc đã chia trước khi đóng việc của phòng ban.");
    }
    await client.query("UPDATE work_tasks SET status=$2,updated_at=now(),revision=revision+1 WHERE id=$1",[task,target]);
    await client.query("INSERT INTO work_task_events(task_id,actor_id,status,note) VALUES($1,$2,$3,$4)",
      [task,user.id,target,rawNote?.trim() || null]);
    if (target === "completed") await notifyParticipants(client,task,user.id,"Công việc đã hoàn thành");
    return taskUrl(task);
  });
}

function managementRequest(form) {
  const task = id(form.get("task"));
  const revision = form.get("revision");
  if (!task || typeof revision !== "string" || !/^\d{1,10}$/.test(revision)) invalid("Biểu mẫu công việc không hợp lệ.");
  return {task,revision};
}

async function lockManagedWork(client,user,task,revision) {
  const {rows:[item]} = await client.query(`SELECT t.status,t.creator_id,t.assignee_id,t.revision,t.due_on::text AS due_on,
      t.department_id,t.allow_delegation,t.parent_task_id,d.name AS old_department,
      to_char(t.due_on,'DD/MM/YYYY') AS old_deadline,e.display_name AS old_assignee
    FROM work_tasks t JOIN employees e ON e.id=t.assignee_id LEFT JOIN departments d ON d.id=t.department_id
    LEFT JOIN work_tasks p ON p.id=t.parent_task_id
    WHERE t.id=$1 AND employee_module_access($2,'tasks') AND (
      (t.creator_id=$2 AND ($3::boolean OR p.assignee_id=$2))
      OR (t.creator_id<>$2 AND t.assignee_id=$2 AND t.allow_delegation)
    ) FOR UPDATE OF t`,[task,user.id,Boolean(canAssignTask(user))]);
  if (!item) return null;
  if (item.parent_task_id) {
    const {rows:[parent]} = await client.query("SELECT assignee_id,department_id FROM work_tasks WHERE id=$1 FOR SHARE",[item.parent_task_id]);
    if (item.creator_id===user.id && !canAssignTask(user) && parent.assignee_id!==user.id) return null;
    item.routing_department_id = parent.department_id;
  }
  if (item.status === "completed") invalid("Công việc đã hoàn thành.");
  if (String(item.revision) !== revision) invalid("Công việc đã được cập nhật. Tải lại trước khi lưu.");
  return item;
}

export async function editWorkTask(user,form) {
  const {task,revision} = managementRequest(form);
  const assignee = id(form.get("assignee"));
  if (!assignee) invalid("Chọn người thực hiện.");
  return transaction(async client => {
    const item = await lockManagedWork(client,user,task,revision);
    if (!item) return null;
    const owner = item.creator_id === user.id;
    if (!owner && ["due_on","department","delegation_policy","allow_delegation"].some(field=>form.has(field))) {
      invalid("Chỉ người giao được thay đổi hạn, phòng ban và quyền bàn giao.");
    }
    const due = form.has("due_on") ? deadline(form.get("due_on")) : item.due_on;
    const department = form.has("department") ? selectedDepartment(form) : item.department_id;
    if (item.parent_task_id && department) invalid("Việc đã chia thuộc phòng ban của công việc nguồn.");
    const delegation = form.has("delegation_policy") ? form.has("allow_delegation") : item.allow_delegation;
    const moved = item.assignee_id !== assignee;
    const extended = item.due_on !== due;
    const changedDepartment = item.department_id !== department;
    if (!moved && !extended && !changedDepartment && delegation===item.allow_delegation) return taskUrl(task);
    if (moved && item.parent_task_id && !item.routing_department_id) invalid("Việc nguồn không còn phòng ban phụ trách.");
    const nextAssignee = moved || changedDepartment ?
      await activeAssignee(client,assignee,item.routing_department_id ?? department) : null;
    await client.query(`UPDATE work_tasks SET assignee_id=$2,due_on=$3,department_id=$4,allow_delegation=$5,
      updated_at=now(),revision=revision+1 WHERE id=$1`,[task,assignee,due,department,delegation]);
    if (moved) {
      await client.query("DELETE FROM work_task_collaborators WHERE task_id=$1 AND employee_id=$2",[task,assignee]);
      await client.query("INSERT INTO work_task_updates(task_id,actor_id,kind,body) VALUES($1,$2,'assignee',$3)",
        [task,user.id,`Từ ${item.old_assignee} sang ${nextAssignee.display_name}.`]);
      if (item.assignee_id !== item.creator_id) await client.query(
        "UPDATE notifications SET read_at=now() WHERE work_task_id=$1 AND recipient_id=$2 AND read_at IS NULL",[task,item.assignee_id]);
    }
    if (extended) await client.query("INSERT INTO work_task_updates(task_id,actor_id,kind,body) VALUES($1,$2,'deadline',$3)",
      [task,user.id,`Từ ${item.old_deadline} sang ${due.split("-").reverse().join("/")}.`]);
    if (changedDepartment) {
      const {rows:[group]} = await client.query("SELECT name FROM departments WHERE id=$1",[department]);
      await client.query("INSERT INTO work_task_updates(task_id,actor_id,kind,body) VALUES($1,$2,'department',$3)",
        [task,user.id,`Từ ${item.old_department ?? "Giao cá nhân"} sang ${group?.name ?? "Giao cá nhân"}.`]);
    }
    if (delegation !== item.allow_delegation) await client.query(
      "INSERT INTO work_task_updates(task_id,actor_id,kind,body) VALUES($1,$2,'delegation',$3)",
      [task,user.id,delegation ? "Cho phép người thực hiện thêm người phối hợp và bàn giao." : "Đã tắt quyền bàn giao của người thực hiện."]);
    if (moved) {
      await notify(client,task,assignee,user.id,"Bạn được bàn giao công việc");
      if (!owner && assignee !== item.creator_id) await notify(client,task,item.creator_id,user.id,"Công việc đã được bàn giao");
    } else if (extended) await notifyParticipants(client,task,user.id,"Hạn công việc đã thay đổi");
    return taskUrl(task);
  });
}

export async function manageWorkTeam(user,form) {
  const {task,revision} = managementRequest(form);
  const requested = [...new Set(form.getAll("collaborator").map(id))];
  if (requested.includes(null) || requested.length>20) invalid("Chọn tối đa 20 người phối hợp.");
  return transaction(async client => {
    const item = await lockManagedWork(client,user,task,revision);
    if (!item) return null;
    if (requested.includes(item.creator_id) || requested.includes(item.assignee_id)) {
      invalid("Người giao và người thực hiện đã có quyền vào công việc.");
    }
    const {rows:current} = await client.query(`SELECT c.employee_id AS id,e.display_name FROM work_task_collaborators c
      JOIN employees e ON e.id=c.employee_id WHERE c.task_id=$1`,[task]);
    const known = new Set(current.map(person=>person.id));
    const selected = new Set(requested);
    const additions = requested.filter(person=>!known.has(person));
    const removed = current.filter(person=>!selected.has(person.id));
    if (removed.length && item.creator_id !== user.id) invalid("Chỉ người giao được bỏ người phối hợp.");
    if (!additions.length && !removed.length) return taskUrl(task);
    const {rows:added} = await client.query(`SELECT id,display_name FROM employees
      WHERE id=ANY($1::bigint[]) AND employee_module_access(id,'tasks') ORDER BY id FOR SHARE`,[additions]);
    if (added.length !== additions.length) invalid("Có người chưa được cấp quyền Giao việc hoặc không còn hoạt động.");
    await client.query("DELETE FROM work_task_collaborators WHERE task_id=$1 AND employee_id=ANY($2::bigint[])",
      [task,removed.map(person=>person.id)]);
    await client.query("INSERT INTO work_task_collaborators(task_id,employee_id) SELECT $1,unnest($2::bigint[])",[task,additions]);
    await client.query("UPDATE work_tasks SET updated_at=now(),revision=revision+1 WHERE id=$1",[task]);
    if (removed.length) await client.query(
      "UPDATE notifications SET read_at=now() WHERE work_task_id=$1 AND recipient_id=ANY($2::bigint[]) AND read_at IS NULL",
      [task,removed.map(person=>person.id)]);
    const summary = [added.length && "Thêm: "+added.map(person=>person.display_name).join(", "),
      removed.length && "Bỏ: "+removed.map(person=>person.display_name).join(", ")].filter(Boolean).join("\n");
    await client.query("INSERT INTO work_task_updates(task_id,actor_id,kind,body) VALUES($1,$2,'collaborators',$3)",
      [task,user.id,summary]);
    for (const person of added) await notify(client,task,person.id,user.id,"Bạn được thêm vào công việc để phối hợp");
    if (user.id !== item.creator_id) await notify(client,task,item.creator_id,user.id,"Danh sách phối hợp đã thay đổi");
    return taskUrl(task);
  });
}

export async function commentWorkTask(user,form) {
  const task = id(form.get("task"));
  const key = form.get("request_key");
  const message = text(form,"comment",3000);
  if (!task || typeof key !== "string" || !requestToken.test(key)) invalid("Biểu mẫu trao đổi không hợp lệ.");
  return transaction(async client => {
    const {rowCount:locked} = await client.query(
      "SELECT id FROM work_tasks WHERE id=$1 AND can_view_work_task($2,id) FOR UPDATE",[task,user.id]);
    if (!locked || !(await client.query("SELECT can_view_work_task($1,$2) AS allowed",[user.id,task])).rows[0].allowed) return null;
    const {rowCount} = await client.query(`INSERT INTO work_task_updates(task_id,actor_id,kind,body,request_key)
      VALUES($1,$2,'comment',$3,$4) ON CONFLICT (task_id,actor_id,request_key) DO NOTHING`,[task,user.id,message,key]);
    if (rowCount) await notifyParticipants(client,task,user.id,"Có trao đổi mới trong công việc");
    return taskUrl(task)+"#trao-doi";
  });
}

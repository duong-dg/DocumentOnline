import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { test } from "node:test";

const base = process.env.TEST_APP_URL;
const origin = process.env.PUBLIC_URL || base;
const password = process.env.TEST_ADMIN_PASSWORD;
if (!base || !password) throw Error("Cần TEST_APP_URL và TEST_ADMIN_PASSWORD của môi trường kiểm thử.");

const request = (path,cookie,form) => fetch(base+path,{redirect:"manual",
  ...(form ? {method:"POST",body:new URLSearchParams(form)} : {}),
  headers:{...(cookie ? {cookie} : {}),...(form ? {origin} : {})}});
const post = (action,cookie,form) => request("/api/action/"+action,cookie,form);
const expect = async (response,status) => assert.equal(response.status,status,await response.clone().text());
const html = async (path,cookie) => (await request(path,cookie)).text();
const mobileBar = markup => markup.match(/<nav[^>]*class="mobile-bar"[^>]*>(.*?)<\/nav>/s)?.[1] ?? "";
const location = response => new URL(response.headers.get("location"),base).pathname;

async function login(username) {
  const response = await post("login",null,{username,password});
  await expect(response,303);
  return response.headers.get("set-cookie").split(";")[0];
}

test("Giao việc có phân quyền riêng, thông báo và chuyển tiến độ đúng người",async()=>{
  const admin = await login("admin");
  const suffix = randomBytes(4).toString("hex");
  const names = ["maker","worker","other"].map(prefix=>prefix+"-"+suffix);
  for (const username of names) await expect(await post("employee",admin,{username,display:username,password,role:"employee"}),303);
  // Employee controls provide IDs through the watcher options already restricted to active accounts.
  const choices = await html("/to-trinh/tao",admin);
  const [creator,assignee,outsider] = names.map(username=>
    choices.match(new RegExp(`name="watcher" value="(\\d+)"/><span>${username} · ${username}<`))?.[1]);
  assert.ok(creator && assignee && outsider);
  const [maker,worker,other] = await Promise.all(names.map(login));
  await expect(await request("/giao-viec",worker),404);
  assert.doesNotMatch(mobileBar(await html("/?module=documents",worker)),/href="\/giao-viec"/);
  for (const employee of [creator,assignee,outsider]) {
    await expect(await post("employee-permissions",admin,{
      employee,role:"employee",task_access_policy:"1",allow_tasks:"on",...(employee===creator ? {can_assign_tasks:"on"} : {})
    }),303);
  }
  await expect(await request("/giao-viec",worker),200);
  for (const path of ["/?module=documents","/to-trinh","/?view=modules"]) {
    assert.match(mobileBar(await html(path,worker)),/href="\/giao-viec"/);
  }
  assert.match(mobileBar(await html("/giao-viec",worker)),/<a(?=[^>]*href="\/giao-viec")(?=[^>]*aria-current="page")[^>]*>/);
  await expect(await request("/giao-viec/tao",worker),404);
  const form = {title:"Kiểm tra thiết bị "+suffix,assignee,due_on:"2027-01-05",request_key:randomUUID()};
  await expect(await post("work-task-create",worker,form),403);
  await expect(await post("work-task-create",maker,{...form,due_on:"2027-02-30"}),400);
  await expect(await post("work-task-create",maker,{...form,proposal:"999999"}),400);
  const reviewer = (await html("/to-trinh/tao",maker)).match(/<option value="(\d+)">[^<]* · admin<\/option>/)?.[1];
  assert.ok(reviewer);
  const filing = await post("proposal-create",maker,{title:"Hồ sơ nguồn riêng "+suffix,body:"Nội dung hồ sơ nguồn",reviewer});
  await expect(filing,303);
  const source = location(filing);
  const proposal = source.split("/").at(-1);
  await expect(await post("work-task-create",maker,{...form,proposal}),400);
  await expect(await post("proposal-submit",maker,{proposal}),303);
  await expect(await post("proposal-approve",admin,{proposal,revision:"1"}),303);
  assert.match(await html(source,maker),new RegExp("/giao-viec/tao\\?proposal="+proposal));
  const linked=await post("work-task-create",maker,{...form,title:"Công việc từ tờ trình",proposal,request_key:randomUUID()});
  await expect(linked,303);
  const linkedPath = location(linked);
  const linkedTask = linkedPath.split("/").at(-1);
  assert.match(await html(linkedPath,maker),/Hồ sơ nguồn riêng/);
  assert.doesNotMatch(await html(linkedPath,worker),/Hồ sơ nguồn riêng|Nội dung hồ sơ nguồn/);
  await expect(await request(source,worker),404);
  const message = {task:linkedTask,comment:"Đã kiểm tra lịch bàn giao",request_key:randomUUID()};
  await expect(await post("work-task-comment",other,message),404);
  await expect(await post("work-task-comment",worker,message),303);
  await expect(await post("work-task-comment",worker,message),303);
  const thread = await html(linkedPath,maker);
  assert.equal((thread.match(/<p class="proposal-copy">Đã kiểm tra lịch bàn giao<\/p>/g) ?? []).length,1);
  const notice = await html("/?view=notifications&module=tasks",maker);
  assert.equal((notice.match(/<strong>Có trao đổi mới trong công việc<\/strong>/g) ?? []).length,1);
  const edit = {task:linkedTask,revision:"0",assignee:outsider,due_on:"2027-01-10"};
  await expect(await post("work-task-edit",worker,edit),404);
  await expect(await post("work-task-edit",admin,edit),404);
  await expect(await post("work-task-edit",maker,edit),303);
  await expect(await post("work-task-edit",maker,{...edit,due_on:"2027-01-12"}),400);
  await expect(await request(linkedPath,worker),404);
  await expect(await post("work-task-comment",worker,{...message,request_key:randomUUID()}),404);
  await expect(await post("work-task-status",worker,{task:linkedTask,status:"in_progress"}),404);
  assert.match(await html(linkedPath,other),/Đã kiểm tra lịch bàn giao/);
  assert.match(await html(linkedPath,maker),/Đổi hạn hoàn thành/);
  assert.match(await html(linkedPath,maker),/Bàn giao công việc/);
  assert.match(await html("/?view=notifications&module=tasks",other),/Bạn được bàn giao công việc/);
  const [first,retry] = await Promise.all([post("work-task-create",maker,form),post("work-task-create",maker,form)]);
  await expect(first,303);
  await expect(retry,303);
  const path = location(first);
  assert.equal(location(retry),path);
  const task=path.split("/").at(-1);
  assert.match(await html("/giao-viec",worker),new RegExp(form.title));
  assert.match(await html("/giao-viec?view=sent",maker),new RegExp(form.title));
  assert.match(await html("/?view=notifications&module=tasks",worker),/Bạn được giao việc mới/);
  await expect(await request(path,other),404);
  await expect(await request(path,admin),404);
  await expect(await post("work-task-status",maker,{task,status:"in_progress"}),404);
  await expect(await post("work-task-status",worker,{task,status:"completed"}),400);
  await expect(await post("work-task-status",worker,{task,status:"in_progress"}),303);
  await expect(await post("work-task-status",worker,{task,status:"completed",note:"Đã nghiệm thu thiết bị"}),303);
  await expect(await post("work-task-status",worker,{task,status:"completed"}),303);
  assert.match(await html(path,worker),/Hoàn thành/);
  assert.match(await html(path,maker),/Đã nghiệm thu thiết bị/);
  await expect(await post("work-task-edit",maker,{task,revision:"2",assignee,due_on:"2027-01-10"}),400);
  assert.match(await html("/?view=notifications&module=tasks",maker),/Công việc đã hoàn thành/);
  await expect(await post("employee-permissions",admin,{employee:assignee,role:"employee",task_access_policy:"1"}),303);
  await expect(await request(path,worker),404);
  assert.doesNotMatch(mobileBar(await html("/to-trinh",worker)),/href="\/giao-viec"/);
  assert.doesNotMatch(await html("/?view=notifications",worker),/Bạn được giao việc mới/);
});

test("Giao theo phòng ban, phối hợp và bàn giao giữ đúng phạm vi",async()=>{
  const admin = await login("admin");
  const suffix = randomBytes(4).toString("hex");
  const deptName="Vận hành "+suffix;
  const childName="Tổ trực "+suffix;
  const departmentOption = async name => (await html("/giao-viec/tao",admin))
    .match(new RegExp(`<option value="(\\d+)">${name}</option>`))?.[1];
  await expect(await post("department",admin,{name:deptName}),303);
  const department=await departmentOption(deptName);
  assert.ok(department);
  await expect(await post("department",admin,{name:childName,parent:department}),303);
  const child=await departmentOption(deptName+" / "+childName);
  assert.ok(child);
  const names=["team-maker","team-lead","team-next","team-helper"].map(prefix=>prefix+"-"+suffix);
  for (const username of names) await expect(await post("employee",admin,{username,display:username,password,role:"employee"}),303);
  const choices = await html("/to-trinh/tao",admin);
  const [creator,assignee,replacement,helper]=names.map(username=>
    choices.match(new RegExp(`name="watcher" value="(\\d+)"/><span>${username} · ${username}<`))?.[1]);
  assert.ok(creator && assignee && replacement && helper);
  for (const [employee,group,grant] of [[creator,"",true],[assignee,child,false],[replacement,department,false],[helper,"",false]]) {
    await expect(await post("employee-permissions",admin,{employee,role:"employee",department:group,
      task_access_policy:"1",allow_tasks:"on",...(grant ? {can_assign_tasks:"on"} : {})}),303);
  }
  const [maker,lead,next,partner] = await Promise.all(names.map(login));
  const input = {title:"Kiểm tra giao theo phòng ban "+suffix,department,due_on:"2027-02-10",
    request_key:randomUUID(),allow_delegation:"on"};
  await expect(await post("work-task-create",maker,{...input,assignee:helper}),400);
  const created=await post("work-task-create",maker,{...input,assignee});
  await expect(created,303);
  const path=location(created);
  const task=path.split("/").at(-1);
  assert.match(await html(path,lead),new RegExp(deptName));
  await expect(await request(path,next),404);
  await expect(await request(path,partner),404);
  const invite={task,revision:"0",collaborator:helper};
  await expect(await post("work-task-team",next,invite),404);
  await expect(await post("work-task-team",lead,invite),303);
  await expect(await post("work-task-team",lead,invite),400);
  await expect(await post("work-task-team",lead,{task,revision:"1"}),400);
  assert.match(await html("/giao-viec?view=collaboration",partner),new RegExp(input.title));
  assert.match(await html("/?view=notifications&module=tasks",partner),/Bạn được thêm vào công việc để phối hợp/);
  await expect(await post("work-task-status",partner,{task,status:"in_progress"}),404);
  await expect(await post("work-task-comment",partner,{task,comment:"Đã phối hợp chuẩn bị",request_key:randomUUID()}),303);
  assert.match(await html(path,lead),/Đã phối hợp chuẩn bị/);
  await expect(await post("work-task-edit",lead,{task,revision:"1",assignee:replacement,due_on:"2027-02-11"}),400);
  await expect(await post("work-task-edit",lead,{task,revision:"1",assignee:helper}),400);
  await expect(await post("work-task-edit",lead,{task,revision:"1",assignee:replacement}),303);
  await expect(await request(path,lead),404);
  await expect(await request(path,next),200);
  await expect(await request(path,partner),200);
  assert.match(await html("/?view=notifications&module=tasks",maker),/Công việc đã được bàn giao/);
  await expect(await post("work-task-team",maker,{task,revision:"2"}),303);
  await expect(await request(path,partner),404);
  await expect(await post("work-task-status",next,{task,status:"in_progress"}),303);
  await expect(await post("work-task-status",next,{task,status:"completed"}),303);
});

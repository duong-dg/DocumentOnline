import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

const base = process.env.TEST_APP_URL;
const origin = process.env.PUBLIC_URL || base;
const password = process.env.TEST_ADMIN_PASSWORD;
if (!base || !password) throw Error("Cần TEST_APP_URL và TEST_ADMIN_PASSWORD của môi trường kiểm thử.");

function request(path,{cookie,form}={}) {
  return fetch(base+path,{method:form ? "POST" : "GET",body:form,redirect:"manual",
    headers:{...(cookie ? {cookie} : {}),...(form ? {origin} : {})}});
}
const post = (name,values,cookie) => request("/api/action/"+name,{cookie,
  form:values instanceof FormData ? values : new URLSearchParams(values)});
const html = async (path,cookie) => (await request(path,{cookie})).text();
const expect = async (response, status) => assert.equal(response.status,status,await response.clone().text());
async function login(username) {
  const response = await post("login",{username,password});
  await expect(response,303);
  return {cookie:response.headers.get("set-cookie").split(";")[0],location:new URL(response.headers.get("location")).pathname};
}

test("Tắt Tài liệu: truy cập thẳng, API và điều hướng", {skip:!process.env.TEST_PROPOSALS_ONLY}, async () => {
  const {cookie,location} = await login("admin");
  assert.equal(location,"/to-trinh");
  await expect(await request("/?view=upload",{cookie}),404);
  await expect(await request("/documents/1",{cookie}),404);
  await expect(await request("/api/documents/1/file",{cookie}),404);
  await expect(await post("folder",{name:"Không tạo được"},cookie),404);
  const home = await html("/to-trinh",cookie);
  assert.match(home,/Tạo tờ trình/);
  assert.doesNotMatch(home,/href="\/\?view=upload"/);
});

test("Tờ trình: nháp riêng tư, tệp riêng, trả lại, gửi lại và duyệt", {timeout:45000}, async () => {
  const {cookie:admin} = await login("admin");
  const suffix = randomBytes(5).toString("hex");
  const authorName = "author-"+suffix;
  const outsiderName = "outside-"+suffix;
  for (const username of [authorName,outsiderName]) {
    await expect(await post("employee",{username,display:username,password,role:"employee"},admin),303);
  }
  const {cookie:author} = await login(authorName);
  const {cookie:outsider} = await login(outsiderName);
  const templateValues = {name:"Mẫu mua vật tư "+suffix,title:"Mua vật tư",body:"Lý do mua:\nBáo giá:",active:"1"};
  await expect(await request("/to-trinh/mau",{cookie:author}),404);
  await expect(await post("proposal-template-save",templateValues,author),403);
  await expect(await post("proposal-template-save",templateValues,admin),303);
  const newPage = await html("/to-trinh/tao",author);
  const template = newPage.match(new RegExp(`<option value="(\\d+)">Mẫu mua vật tư ${suffix}</option>`))?.[1];
  assert.ok(template);
  const prefilled = await html("/to-trinh/tao?template="+template,author);
  assert.match(prefilled,/value="Mua vật tư"/);
  assert.match(prefilled,/Lý do mua:/);
  const reviewer = newPage.match(/<option value="(\d+)">[^<]* · admin<\/option>/)?.[1];
  assert.ok(reviewer);
  const draft = new FormData();
  const values = {title:"Đề nghị mua vật tư "+suffix,body:"Nội dung báo giá",reviewer};
  draft.set("template",template);
  for (const [name,value] of Object.entries(values)) draft.set(name,value);
  const bytes = "%PDF-1.4\nExternal fixture";
  draft.set("file",new Blob([bytes]),"bao-gia.pdf");
  const created = await post("proposal-create",draft,author);
  await expect(created,303);
  const path = new URL(created.headers.get("location")).pathname;
  const proposal = path.split("/").at(-1);
  const own = await html(path,author);
  assert.match(own,/Mẫu mua vật tư/);
  await expect(await post("proposal-template-save",{...templateValues,template,name:"Tên mới",body:"Nội dung mẫu mới",active:"0"},admin),303);
  assert.match(await html("/to-trinh/mau",admin),/Đã ngưng dùng/);
  assert.doesNotMatch(await html("/to-trinh/tao",author),/Tên mới/);
  await expect(await post("proposal-create",{...values,template},author),400);
  const original = await html(path,author);
  assert.match(original,/Mẫu mua vật tư/);
  assert.doesNotMatch(original,/Nội dung mẫu mới/);
  const file = own.match(/href="(\/api\/proposals\/\d+\/attachments\/\d+)"/)?.[1];
  assert.ok(file);
  await expect(await request(path,{cookie:admin}),404);
  await expect(await request(file,{cookie:admin}),404);
  await expect(await request(file),401);
  await expect(await post("proposal-submit",{proposal},author),303);
  assert.match(await html("/to-trinh?tab=duyet",admin),new RegExp(suffix));
  assert.match(await html("/?view=notifications",admin),/Có tờ trình chờ duyệt/);
  await expect(await request(path,{cookie:outsider}),404);
  await expect(await request(file,{cookie:outsider}),404);
  assert.equal(await (await request(file,{cookie:admin})).text(),bytes);
  await expect(await post("proposal-approve",{proposal},author),400);
  await expect(await post("proposal-return",{proposal},admin),400);
  await expect(await post("proposal-return",{proposal,note:"Bổ sung báo giá"},admin),303);
  assert.match(await html(path,author),/Bổ sung báo giá/);
  await expect(await post("proposal-edit",{proposal,...values,body:"Đã cập nhật báo giá"},author),303);
  await expect(await request(file,{cookie:admin}),404);
  await expect(await post("proposal-submit",{proposal},author),303);
  const decisions = await Promise.all([post("proposal-approve",{proposal,note:"Đồng ý"},admin),post("proposal-approve",{proposal},admin)]);
  assert.deepEqual(decisions.map(response=>response.status).sort(),[303,400]);
  await expect(await post("proposal-edit",{proposal,...values},author),400);
  const approved = await html(path,author);
  assert.match(approved,/Đã duyệt/);
  assert.match(approved,/Nội dung báo giá/);
  assert.match(approved,/Đã cập nhật báo giá/);
});

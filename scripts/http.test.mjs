import assert from "node:assert/strict";
import { test } from "node:test";

const base = process.env.TEST_APP_URL;
const origin = process.env.PUBLIC_URL || base;
const secret = process.env.TEST_ADMIN_PASSWORD;
if (!base || !secret) throw new Error("Cần TEST_APP_URL và TEST_ADMIN_PASSWORD của môi trường kiểm thử riêng.");

test("Luồng cài mới: đăng nhập, ACL, nhóm, tìm kiếm, lịch sử, thùng rác và nhật ký", { timeout: 45000 }, async () => {
  const request = (path, { body, cookie, source = origin, headers = {} } = {}) => fetch(base + path, {
    method: body ? "POST" : "GET", redirect: "manual", body,
    headers: { ...headers, ...(cookie ? { cookie } : {}), ...(body ? { origin: source } : {}) }
  });
  const form = (action, values, cookie) => request("/api/action/" + action, { body: new URLSearchParams(values), cookie });
  const html = async (path, cookie) => (await (await request(path, { cookie })).text()).replaceAll("<!-- -->", "");
  const signIn = async (name, password = secret) => {
    const result = await form("login", { username: name, password });
    assert.equal(result.status, 303);
    const cookie = result.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/i);
    assert.equal(/; *Secure/i.test(cookie), origin.startsWith("https:"));
    return cookie.split(";")[0];
  };
  const ok = async (action, values, cookie) => {
    const result = await form(action, values, cookie);
    assert.equal(result.status, 303, await result.text());
  };
  const upload = (action, options, bytes, cookie, file = "mau.pdf") => {
    const body = new FormData();
    for (const [key, value] of Object.entries(options)) body.set(key, value);
    body.set("file", new Blob([bytes]), file);
    return request("/api/action/" + action, { body, cookie });
  };

  assert.match(await html("/"), /Đăng nhập/);
  assert.equal((await request("/api/action/login")).status,403);
  assert.match((await request("/")).headers.get("content-security-policy") || "", /frame-ancestors 'none'/);
  assert.equal((await request("/api/documents/1/file")).status, 401);
  assert.equal((await request("/api/action/login", { body: new URLSearchParams(), source:"https://different.test" })).status, 403);
  const admin = await signIn("admin");
  if (process.env.TEST_PROXY_IP_TOKEN) {
    const diagnose = async (headers = {}) => {
      const response = await request("/api/action/login",{cookie:admin,headers});
      assert.equal(response.status,200);
      assert.equal(response.headers.get("cache-control"),"no-store");
      const result = await response.text();
      assert.ok(!result.includes(process.env.TEST_PROXY_IP_TOKEN));
      return result;
    };
    assert.match(await diagnose(),/chưa nhận được header/);
    assert.match(await diagnose({"x-document-proxy-token":"invalid"}),/khác mã/);
    const trusted = {"x-document-proxy-token":process.env.TEST_PROXY_IP_TOKEN};
    assert.match(await diagnose(trusted),/thiếu hoặc chứa địa chỉ không hợp lệ/);
    assert.match(await diagnose({...trusted,"x-real-ip":"2001:db8::119"}),/đã nhận IP hợp lệ/);
    const attempt = headers => request("/api/action/login", {
      body:new URLSearchParams({username:"admin",password:secret}), headers
    });
    assert.equal((await attempt({"x-real-ip":"203.0.113.119"})).status,303);
    assert.equal((await attempt({"x-real-ip":"2001:db8::119","x-document-proxy-token":process.env.TEST_PROXY_IP_TOKEN})).status,303);
    const journal = await html("/?view=audit",admin);
    assert.doesNotMatch(journal,/203\.0\.113\.119/);
    assert.match(journal,/2001:db8::119/);
  }
  await ok("department", { name:"Hành chính" }, admin);
  await ok("employee", { username:"writer", display:"Người tải lên", password:secret, role:"uploader", department:"1" }, admin);
  await ok("employee", { username:"reader", display:"Nhân viên xem", password:secret, role:"employee", department:"1" }, admin);
  const writer = await signIn("writer");
  const reader = await signIn("reader");
  assert.equal((await request("/api/action/login",{cookie:reader})).status,403);
  const mobileTabs = async (path, cookie) => {
    const page = await html(path,cookie);
    const bar = page.match(/<nav aria-label="Điều hướng điện thoại"[^>]*>(.*?)<\/nav>/s)?.[1];
    assert.ok(bar);
    return [...bar.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(match => match[1]);
  };
  const standardTabs = ["/","/?view=notifications","/?view=account"];
  const uploadTabs = ["/","/?view=upload","/?view=notifications","/?view=account"];
  assert.deepEqual(await mobileTabs("/",admin),uploadTabs);
  assert.deepEqual(await mobileTabs("/?view=upload",writer),uploadTabs);
  assert.deepEqual(await mobileTabs("/?view=upload",reader),standardTabs);
  assert.match(await html("/?view=folders",writer), /Thư mục có thể sử dụng/);
  assert.doesNotMatch(await html("/?view=folders",reader), /Thư mục có thể sử dụng/);
  assert.equal((await form("folder", { name:"Bị từ chối" }, reader)).status, 403);
  assert.equal((await request("/api/action/register", { body:new URLSearchParams(), cookie:admin })).status, 404);
  await ok("folder", { name:"Hồ sơ nội bộ" }, admin);
  await ok("group", { name:"Hành chính" }, admin);
  await ok("group", { group:"1", employee:"3" }, admin);

  const first = "%PDF-1.4\nPhiên bản đầu";
  const second = "%PDF-1.4\nPhiên bản sau";
  assert.equal((await upload("upload", {title:"Bị chặn"}, first, reader)).status, 403);
  assert.equal((await upload("upload", {title:"Sai chữ ký"}, "khong-phai-pdf", writer)).status, 400);
  assert.equal((await upload("upload", {title:"Thư mục chưa được cấp",folder:"1"}, first, writer)).status, 400);
  const created = await upload("upload", {title:"Hồ sơ bí mật",folder:"1"}, first, admin);
  assert.equal(created.status, 303, await created.text());
  assert.equal(new URL(created.headers.get("location")).pathname, "/documents/1");
  assert.match(await html("/documents/1", admin), /Phiên bản 1/);
  const restrictedLibrary = await html("/?q=bi+mat", reader);
  assert.doesNotMatch(restrictedLibrary, /Hồ sơ bí mật|Hồ sơ nội bộ|mau\.pdf/);
  assert.equal((await request("/documents/1", {cookie:reader})).status, 404);
  assert.equal((await request("/api/documents/1/file", {cookie:reader})).status, 404);

  await ok("permissions", {folder:"1", group:"1"}, admin);
  const folderLibrary = await html("/?folder=1&q=HO+SO+BI+MAT", reader);
  assert.match(folderLibrary, /aria-label="Thư mục tài liệu"/);
  assert.match(folderLibrary, /class="folder-tabs"/);
  assert.match(folderLibrary, /<select name="folder" aria-label="Lọc theo thư mục"/);
  assert.match(folderLibrary, /href="\/api\/documents\/1\/file"[^>]*>Hồ sơ bí mật<\/a>/);
  const accentedFilename = await html("/?folder=1&q=m%E1%BA%ABu.pdf", reader);
  assert.match(accentedFilename, /href="\/api\/documents\/1\/file"[^>]*>Hồ sơ bí mật<\/a>/);
  assert.doesNotMatch(await html("/?folder=999&q=ho+so", reader), /Hồ sơ bí mật/);
  const people = await html("/?view=people", admin);
  assert.match(people, /<table aria-label="Nhân viên">/);
  assert.match(people, /aria-haspopup="dialog"[^>]*>Tạo tài khoản<\/button>/);
  assert.match(people, /<form[^>]*action="\/api\/action\/employee-permissions"/);
  assert.match(await html("/?folder=1&q=b%C3%AD+m%E1%BA%ADt", reader), /Hồ sơ bí mật/);
  const preview = await request("/api/documents/1/file", {cookie:reader});
  assert.match(preview.headers.get("content-disposition"), /^inline/);
  assert.equal(await preview.text(), first);
  await ok("group", {group:"1"}, admin);
  assert.equal((await request("/api/documents/1/file", {cookie:reader})).status, 404);
  assert.equal((await form("employee-permissions", {employee:"3",role:"uploader",group:"1"}, reader)).status, 403);
  assert.equal((await form("employee-permissions", {employee:"1",role:"employee"}, admin)).status, 400);
  assert.equal((await form("employee-permissions", {employee:"3",role:"admin"}, admin)).status, 400);
  assert.equal((await form("employee-permissions", {employee:"3",role:"uploader",group:"999"}, admin)).status, 400);
  await ok("employee-permissions", {employee:"3",role:"uploader",group:"1",department:"1"}, admin);
  assert.equal((await request("/api/documents/1/file", {cookie:reader})).status, 200);
  assert.equal((await upload("upload", {title:"Sai chữ ký"}, "khong-phai-pdf", reader)).status, 400);
  await ok("employee-permissions", {employee:"3",role:"employee",department:"1"}, admin);
  assert.equal((await request("/api/documents/1/file", {cookie:reader})).status, 404);
  assert.equal((await upload("upload", {title:"Bị chặn"}, first, reader)).status, 403);
  await ok("permissions", [["document","1"],["employee","1"],["employee","3"]], admin);

  const version = await upload("version", {document:"1"}, second, admin, "mau-v2.pdf");
  assert.equal(version.status, 303, await version.text());
  const current = await request("/api/documents/1/file?download=1", {cookie:reader});
  assert.match(current.headers.get("content-disposition"), /^attachment/);
  assert.equal(await current.text(), second);
  const readerLibrary = await html("/", reader);
  assert.match(readerLibrary, /href="\/api\/documents\/1\/file"[^>]*>Hồ sơ bí mật<\/a>/);
  assert.doesNotMatch(readerLibrary, /href="\/documents\/1"/);
  const readerDetail = await request("/documents/1", {cookie:reader});
  assert.equal(readerDetail.status, 307);
  assert.equal(new URL(readerDetail.headers.get("location"),base).pathname, "/api/documents/1/file");
  assert.match(await html("/documents/1", admin), /Lịch sử phiên bản/);
  assert.equal((await request("/api/documents/1/file?v=1", {cookie:reader})).status, 404);
  assert.equal((await request("/api/documents/1/file?v=1&download=1", {cookie:reader})).status, 404);
  assert.equal(await (await request("/api/documents/1/file?v=2", {cookie:reader})).text(), second);
  const historical = await request("/api/documents/1/file?v=1", {cookie:admin});
  assert.equal(await historical.text(), first);
  await ok("trash", {document:"1"}, admin);
  assert.equal((await request("/api/documents/1/file?v=1", {cookie:admin})).status, 404);
  assert.doesNotMatch(await html("/", reader), /Hồ sơ bí mật/);
  await ok("trash", {document:"1",restore:"1"}, admin);
  assert.equal(await (await request("/api/documents/1/file?v=1",{cookie:admin})).text(), first);
  const inbox = await html("/?view=notifications", reader);
  assert.match(inbox, /<header class="inbox-heading"><h2>Hộp thông báo<\/h2><form[^>]*action="\/api\/action\/notification-read-all"/);
  assert.doesNotMatch(inbox, /Chỉ xem chưa đọc/);
  assert.match(await html("/?view=audit",admin), /Khôi phục/);
  await ok("employee-update", {employee:"3",department:"1"}, admin);
  assert.equal((await request("/api/documents/1/file", {cookie:reader})).status, 401);
  await ok("logout", {}, admin);
  assert.equal((await request("/api/documents/1/file", {cookie:admin})).status, 401);
});

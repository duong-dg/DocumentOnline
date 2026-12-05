import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

const base = process.env.TEST_APP_URL;
const origin = process.env.PUBLIC_URL || base;
const password = process.env.TEST_ADMIN_PASSWORD;
if (!base || !password) throw Error("Cần TEST_APP_URL và TEST_ADMIN_PASSWORD của môi trường kiểm thử.");

const post = (action,body,cookie) => fetch(base+"/api/action/"+action,{method:"POST",redirect:"manual",
  headers:{origin,...(cookie ? {cookie} : {})},body:new URLSearchParams(body)});
const expectRedirect = async response => assert.equal(response.status,303,await response.clone().text());
const cookieOf = response => response.headers.get("set-cookie")?.split(";")[0];

async function signedIn(identifier) {
  const response = await post("login",{username:identifier,password});
  await expectRedirect(response);
  const cookie = cookieOf(response);
  assert.ok(cookie);
  return cookie;
}

async function rejected(identifier,attempt=password) {
  const response = await post("login",{username:identifier,password:attempt});
  await expectRedirect(response);
  assert.equal(new URL(response.headers.get("location")).searchParams.get("error"),"login");
  assert.equal(cookieOf(response),undefined);
}

test("Email hoặc tên đăng nhập xác thực cùng một tài khoản",async()=>{
  const admin = await signedIn("admin");
  const suffix = randomBytes(5).toString("hex");
  const username = "email-user-"+suffix;
  const email = "staff."+suffix+"@example.test";
  const label = "Tài khoản dùng email "+suffix;
  await expectRedirect(await post("employee",{username,display:label,email,password,role:"employee"},admin));
  for (const identifier of [username,"  "+email.toUpperCase()+"  "]) {
    const cookie = await signedIn(identifier);
    const response = await fetch(base+"/?view=account",{headers:{cookie}});
    assert.equal(response.status,200);
    assert.match(await response.text(),new RegExp(label));
  }
  const second = "shared-email-"+suffix;
  await expectRedirect(await post("employee",{username:second,display:"Cùng email",email,password,role:"employee"},admin));
  await rejected(email);
  await signedIn(username);
  await signedIn(second);
});

test("Thử mật khẩu sai qua hai định danh dùng chung giới hạn",async()=>{
  const admin = await signedIn("admin");
  const suffix = randomBytes(5).toString("hex");
  const username = "alias-limit-"+suffix;
  const email = username+"@example.test";
  await expectRedirect(await post("employee",{username,display:"Kiểm tra giới hạn",email,password,role:"employee"},admin));
  for (let i=0;i<10;i++) await rejected(i%2 ? username : email,"mật khẩu sai");
  await rejected(username);
  await rejected(email);
});

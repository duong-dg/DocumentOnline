import { NextResponse, after } from "next/server";
import { inspectProxyIp } from "../../../../lib/proxy-ip.mjs";
import { cookieName, login, logout, origin, proposalReturnPath, secure, sessionAge, sessionUser, changeInitialPassword, changePassword } from "../../../../lib/auth.mjs";
import { actions as sharedActions, AppError, limit } from "../../../../lib/manage.mjs";
import { documentActionHandlers } from "../../../../lib/document-actions.mjs";
import { importEmployees, stageEmployees } from "../../../../lib/employees.mjs";
import { saveBranding } from "../../../../lib/save-branding.mjs";
import { inboxAction } from "../../../../lib/inbox.mjs";
import { deleteEmployee, updateAvatar, updateProfile } from "../../../../lib/account.mjs";
import { finishReset, requestReset } from "../../../../lib/recovery.mjs";
import { saveSmtp, verifySmtp } from "../../../../lib/smtp.mjs";
import { canAssignTask, canUseModule, documentActions, homePath, moduleEnabled, moduleView } from "../../../../lib/modules.mjs";
import { changeProposal, saveProposalTemplate } from "../../../../lib/proposal-actions.mjs";
import { workTaskActions } from "../../../../lib/work-task-actions.mjs";

const smallLimit = 256 * 1024;
const actions = Object.freeze({...sharedActions,...documentActionHandlers});
const multipartLimit = limit + 64 * 1024;
let activeUploads = 0;
let activeLogins = 0;
const status = (code, message) => new Response(message, {
  status: code, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
});

function redirect(path) {
  const response = NextResponse.redirect(new URL(path, origin()), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function saveCookie(response, token, age) {
  response.cookies.set(cookieName(), token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: age });
  return response;
}

function adminReturn(request,path) {
  const referer = URL.parse(request.headers.get("referer") || "");
  if (referer?.origin !== origin() || referer.pathname !== "/") return path;
  const workspace = referer.searchParams.get("module");
  if (!["proposals","tasks"].includes(workspace)) return path;
  const target = new URL(path,origin());
  if (target.origin === origin() && target.pathname === "/" &&
      ["people","departments","job-titles","audit","branding","smtp"].includes(target.searchParams.get("view"))) {
    target.searchParams.set("module",workspace);
    return target.pathname + target.search;
  }
  return path;
}

export async function GET(request, { params }) {
  if ((await params).action !== "login") {
    return new Response(null,{status:405,headers:{Allow:"POST","Cache-Control":"no-store"}});
  }
  const user = await sessionUser(request.cookies.get(cookieName())?.value);
  if (user?.role !== "admin" || user.must_change_password) return status(403,"Chỉ quản trị viên được kiểm tra IP.");
  const messages = {
    disabled:"Container app chưa bật TRUST_PROXY_HEADERS=1.",
    "invalid-config":"PROXY_IP_TOKEN trong container app phải gồm 64 ký tự hex viết thường.",
    "missing-token":"App chưa nhận được header X-Document-Proxy-Token. Kiểm tra cấu hình riêng của Custom Location /api/action/login trong NPM.",
    "token-mismatch":"Mã proxy nhận được khác mã trong container app. Kiểm tra lại hai cấu hình rồi tạo lại container nếu đã sửa .env.",
    "invalid-ip":"Mã proxy khớp. Header X-Real-IP đang thiếu hoặc chứa địa chỉ không hợp lệ.",
    ready:"App đã nhận IP hợp lệ từ proxy. Đăng xuất rồi đăng nhập lại để ghi IP ở dòng Đăng nhập mới."
  };
  return status(200,messages[inspectProxyIp(request.headers).state]);
}

async function body(request, max) {
  if (Number(request.headers.get("content-length")) > max) return null;
  const type = request.headers.get("content-type") || "";
  if (!request.body || !/^(multipart\/form-data;|application\/x-www-form-urlencoded(?:;|$))/i.test(type)) {
    throw new AppError("Biểu mẫu không hợp lệ.");
  }
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return await new Response(Buffer.concat(chunks, size), { headers: { "Content-Type": type } }).formData();
  } catch {
    throw new AppError("Biểu mẫu không hợp lệ.");
  }
}

export async function POST(request, { params }) {
  const { action } = await params;
  if (request.headers.get("origin") !== origin()) return status(403, "Nguồn yêu cầu không hợp lệ.");
  const token = request.cookies.get(cookieName())?.value;
  let acceptsFile = false;
  try {
    if (action === "forgot-password" || action === "reset-password") {
      if (!secure()) return status(400,"Dùng địa chỉ HTTPS để đặt lại mật khẩu.");
      const form = await body(request,8192);
      if (!form) return status(413,"Biểu mẫu vượt giới hạn.");
      if (action === "forgot-password") {
        const email = String(form.get("email") || "").trim();
        after(() => requestReset(email));
        return redirect("/?view=forgot&sent=1");
      }
      const password = String(form.get("password") || "");
      const changed = password === form.get("repeat") && await finishReset(String(form.get("token") || ""),password);
      return changed ? saveCookie(redirect("/?reset=1"),"",0) : status(400,"Liên kết không hợp lệ hoặc đã hết hạn, hay mật khẩu chưa đáp ứng yêu cầu. Hãy mở lại liên kết từ email để thử lại.");
    }
    if (action === "login") {
      const form = await body(request, 8192);
      if (!form) return status(413, "Biểu mẫu vượt giới hạn.");
      if (activeLogins >= 4) return status(503, "Đang có nhiều lượt đăng nhập. Hãy thử lại sau.");
      const username = String(form.get("username") || "").trim().toLowerCase();
      const password = String(form.get("password") || "");
      activeLogins++;
      let next;
      try {
        next = await login(username, password, inspectProxyIp(request.headers).address ?? null);
      } finally {
        activeLogins--;
      }
      const returnTo = proposalReturnPath(form.get("next"));
      const destination = returnTo ? "&next=" + encodeURIComponent(returnTo) : "";
      if (!next) return redirect("/?error=login" + destination);
      await logout(token, await sessionUser(token));
      const signedIn = await sessionUser(next);
      const target = signedIn?.must_change_password && returnTo ? "/?next=" + encodeURIComponent(returnTo) :
        returnTo && canUseModule(signedIn,"proposals") ? returnTo : homePath(signedIn);
      return saveCookie(redirect(target), next, sessionAge);
    }
    const user = await sessionUser(token);
    if (!user) return status(401, "Cần đăng nhập.");
    if (action === "logout") {
      await logout(token, user);
      return saveCookie(redirect("/"), "", 0);
    }
    if (action === "password-change" && user.must_change_password) {
      const form = await body(request,8192);
      const password = String(form?.get("password") || "");
      const changed = password === form?.get("repeat") && await changeInitialPassword(user,token,password);
      const returnTo = proposalReturnPath(form?.get("next"));
      return redirect(changed ? (returnTo && canUseModule(user,"proposals") ? returnTo : homePath(user)) :
        "/?error=password" + (returnTo ? "&next=" + encodeURIComponent(returnTo) : ""));
    }
    if (user.must_change_password) return status(403,"Cần đổi mật khẩu tạm.");
    if (Object.hasOwn(workTaskActions,action)) {
      if (!canUseModule(user,"tasks")) return status(404,"Không tìm thấy thao tác.");
      const form = await body(request,smallLimit);
      if (!form) return status(413,"Dữ liệu gửi lên vượt giới hạn.");
      if (action === "work-task-create" && !form.has("parent_task") && !canAssignTask(user)) return status(403,"Bạn chưa có quyền giao việc.");
      const destination = await workTaskActions[action](user,form);
      return destination ? redirect(destination) : status(404,"Không tìm thấy công việc.");
    }
    if (action === "proposal-template-save") {
      if (!canUseModule(user,"proposals")) return status(404,"Không tìm thấy thao tác.");
      if (user.role !== "admin") return status(403,"Chỉ quản trị viên được quản lý mẫu tờ trình.");
      const form = await body(request,smallLimit);
      if (!form) return status(413,"Dữ liệu gửi lên vượt giới hạn.");
      return redirect(await saveProposalTemplate(user,form));
    }
    if (action.startsWith("proposal-")) {
      const operation = action.slice("proposal-".length);
      if (!canUseModule(user,"proposals") ||
          !["create","edit","attach","remove-file","submit","approve","return","reject","withdraw","cancel","delegate","remind","comment","coordinate"].includes(operation)) {
        return status(404,"Không tìm thấy thao tác.");
      }
      if (operation === "coordinate" && user.role !== "admin") return status(403,"Bạn không có quyền điều phối.");
      if (operation === "create" || operation === "attach") {
        if (activeUploads >= 3) return status(503,"Đang xử lý nhiều tệp. Hãy thử lại.");
        activeUploads++;
        acceptsFile = true;
      }
      const form = await body(request,acceptsFile ? multipartLimit : smallLimit);
      if (!form) return status(413,"Dữ liệu gửi lên vượt giới hạn.");
      return redirect(await changeProposal(user,operation,form));
    }
    if (documentActions.has(action) && !canUseModule(user,"documents")) return status(404,"Không tìm thấy thao tác.");
    if (["profile","avatar","account-password","employee-delete","smtp-save","smtp-verify"].includes(action)) {
      const adminOnly = ["employee-delete","smtp-save","smtp-verify"].includes(action);
      if (adminOnly && user.role !== "admin") return status(403,"Bạn không có quyền thực hiện thao tác này.");
      if (action.startsWith("smtp-") && !secure()) return status(400,"Dùng HTTPS để cấu hình SMTP.");
      if (action === "smtp-verify") return redirect(adminReturn(request,"/?view=smtp&status=" + (await verifySmtp() ? "verified" : "verify-error")));
      const form = await body(request,action === "avatar" ? 1100 * 1024 : 8192);
      if (!form) return status(413,"Dữ liệu vượt giới hạn.");
      if (action === "profile" && !user.can_edit_profile) return status(403,"Bạn chưa có quyền tự sửa hồ sơ.");
      if (action === "avatar" && form.has("employee") && user.role !== "admin") {
        return status(403,"Bạn chưa có quyền đổi ảnh đại diện này.");
      }
      if (action === "profile") return redirect(await updateProfile(user,form));
      if (action === "avatar") return redirect(await updateAvatar(user,form));
      if (action === "employee-delete") return redirect(adminReturn(request,await deleteEmployee(user,form)));
      if (action === "smtp-save") return redirect(adminReturn(request,"/?view=smtp&status=" + (await saveSmtp(user,form) ? "saved" : "invalid")));
      const password = String(form.get("password") || "");
      const changed = password === form.get("repeat") && await changePassword(user,token,String(form.get("current") || ""),password);
      return redirect(moduleView("account",form.get("module"),changed ? {saved:"password"} : {error:"password"}));
    }
    if (["notification-send","notification-read","notification-unread","notification-read-all"].includes(action)) {
      if (action === "notification-send" && user.role !== "admin") return status(403,"Bạn không có quyền gửi thông báo.");
      const form = await body(request,smallLimit);
      if (!form) return status(413,"Biểu mẫu vượt giới hạn.");
      return redirect(await inboxAction(user,action,form));
    }
    if (["branding","employee-preview","employee-import"].includes(action)) {
      if (user.role !== "admin") return status(403,"Bạn không có quyền thực hiện thao tác này.");
      const form = await body(request,1100 * 1024);
      if (!form) return status(413,"Tệp vượt giới hạn.");
      if (action === "branding") return redirect(adminReturn(request,await saveBranding(user,form)));
      if (action === "employee-preview") {
        const file = form.get("file");
        if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx") || file.size > 256 * 1024) {
          return status(400,"Chọn tệp Excel .xlsx tối đa 256 KB.");
        }
        try { return redirect(adminReturn(request,await stageEmployees(user,file))); }
        catch { return status(400,"Không thể đọc bảng. Dùng đúng mẫu và tối đa 100 dòng."); }
      }
      const batch = String(form.get("batch") || "");
      const result = await importEmployees(user,batch);
      if (!result) return status(400,"Phiên nhập hết hạn hoặc đã được xử lý.");
      const lines = result.map(([name,password]) => `${name}\t${password}`).join("\n");
      const returnToPeople = adminReturn(request,"/?view=people&batch="+batch).replaceAll("&","&amp;");
      return new Response(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Kết quả nhập nhân viên</title><main><h1>Đã tạo ${result.length} tài khoản</h1><p>Mật khẩu tạm chỉ hiển thị tại đây. Gửi riêng cho từng nhân viên.</p><pre>${lines}</pre><p><a href="/api/employees/result?batch=${batch}">Tải kết quả Excel</a> · <a href="${returnToPeople}">Về Nhân viên</a></p></main></html>`, {
        headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store", "Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'" }
      });
    }
    if (!Object.hasOwn(actions, action)) return status(404, "Không tìm thấy thao tác.");
    const upload = action === "upload" || action === "version";
    if ((upload || action === "folder") ? user.role === "employee" : user.role !== "admin") return status(403, "Bạn không có quyền thực hiện thao tác này.");
    if (upload && activeUploads >= 3) return status(503, "Đang xử lý nhiều tệp. Hãy thử lại.");
    if (upload) {
      activeUploads++;
      acceptsFile = true;
    }
    const form = await body(request, upload ? multipartLimit : smallLimit);
    if (!form) return status(413, "Dữ liệu gửi lên vượt giới hạn.");
    return redirect(adminReturn(request,await actions[action](user, form)));
  } catch (error) {
    if (error instanceof AppError) return status(400, error.message);
    if (error.code === "23505") return status(409, "Tên hoặc dữ liệu đã tồn tại.");
    if (error.code === "23503") return status(400, "Mục được chọn không còn tồn tại.");
    console.error("Action failed", action, error.code || error.name);
    return status(500, "Không thể xử lý yêu cầu.");
  } finally {
    if (acceptsFile) activeUploads--;
  }
}

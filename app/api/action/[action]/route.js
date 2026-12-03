import { NextResponse } from "next/server";
import { cookieName, login, logout, origin, secure, sessionAge, sessionUser } from "../../../../lib/auth.mjs";
import { actions, AppError, limit } from "../../../../lib/manage.mjs";

const smallLimit = 256 * 1024;
const multipartLimit = limit + 64 * 1024;
let activeUploads = 0;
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
    if (action === "login") {
      const form = await body(request, 8192);
      if (!form) return status(413, "Biểu mẫu vượt giới hạn.");
      const next = await login(String(form.get("username") || "").trim().toLowerCase(), String(form.get("password") || ""));
      if (!next) return redirect("/?error=login");
      await logout(token, await sessionUser(token));
      return saveCookie(redirect("/"), next, sessionAge);
    }
    const user = await sessionUser(token);
    if (!user) return status(401, "Cần đăng nhập.");
    if (action === "logout") {
      await logout(token, user);
      return saveCookie(redirect("/"), "", 0);
    }
    if (!Object.hasOwn(actions, action)) return status(404, "Không tìm thấy thao tác.");
    const upload = action === "upload" || action === "version";
    if (upload ? user.role === "employee" : user.role !== "admin") return status(403, "Bạn không có quyền thực hiện thao tác này.");
    if (upload && activeUploads >= 3) return status(503, "Đang xử lý nhiều tệp. Hãy thử lại.");
    if (upload) {
      activeUploads++;
      acceptsFile = true;
    }
    const form = await body(request, upload ? multipartLimit : smallLimit);
    if (!form) return status(413, "Dữ liệu gửi lên vượt giới hạn.");
    return redirect(await actions[action](user, form));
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

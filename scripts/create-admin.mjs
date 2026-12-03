import { query, database } from "../lib/db.mjs";
import { passwordHash, validUsername, validPassword } from "../lib/auth.mjs";

const username = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
let password = process.env.ADMIN_PASSWORD;
if (!password && !process.stdin.isTTY) {
  process.stdin.setEncoding("utf8");
  password = "";
  for await (const chunk of process.stdin) {
    password += chunk;
    if (password.length > 130) break;
  }
  password = password.replace(/\r?\n$/, "");
}
if (!validUsername(username) || !password || !validPassword(password)) {
  throw new Error("Cần tên hợp lệ và mật khẩu 12–128 ký tự qua stdin hoặc ADMIN_PASSWORD.");
}
try {
  const { rowCount } = await query(`INSERT INTO employees(username,display_name,password_hash,role)
    VALUES ($1,'Quản trị viên',$2,'admin') ON CONFLICT (username) DO NOTHING`, [username, await passwordHash(password)]);
  if (!rowCount) throw new Error("Tài khoản đã tồn tại.");
  console.log("Đã tạo quản trị viên: " + username);
} finally {
  await database().end();
}

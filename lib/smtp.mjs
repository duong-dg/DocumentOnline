import nodemailer from "nodemailer";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { audit, query, transaction } from "./db.mjs";
import { validEmail } from "./auth.mjs";

export const smtpEnabled = () => /^[0-9a-f]{64}$/i.test(process.env.SMTP_ENCRYPTION_KEY || "");
const key = () => Buffer.from(process.env.SMTP_ENCRYPTION_KEY, "hex");

function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString("base64url");
}

function decrypt(value) {
  const bytes = Buffer.from(value,"base64url");
  const decipher = createDecipheriv("aes-256-gcm",key(),bytes.subarray(0,12));
  decipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString("utf8");
}

export async function smtpSettings() {
  const { rows:[row] } = await query("SELECT host,port,sender,username FROM smtp_settings WHERE id=true");
  return row || null;
}

export async function saveSmtp(user,form) {
  if (!smtpEnabled()) return false;
  const host = String(form.get("host") || "").trim();
  const port = Number(form.get("port"));
  const sender = String(form.get("sender") || "").trim();
  const username = String(form.get("username") || "").trim();
  const password = String(form.get("password") || "");
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(host) ||
    ![465,587].includes(port) || !validEmail(sender) || !username || username.length>254 || /[\x00-\x1f]/.test(username) ||
    password.length>1024) return false;
  return transaction(async client => {
    await client.query("SELECT pg_advisory_xact_lock(78110428)");
    const { rows:[prior] } = await client.query("SELECT host,port,username,password_cipher FROM smtp_settings WHERE id=true");
    const same = prior && prior.host === host && prior.port === port && prior.username === username;
    if (!password && !same) return false;
    await client.query(`INSERT INTO smtp_settings(id,host,port,sender,username,password_cipher) VALUES(true,$1,$2,$3,$4,$5)
      ON CONFLICT(id) DO UPDATE SET host=excluded.host,port=excluded.port,sender=excluded.sender,
      username=excluded.username,password_cipher=excluded.password_cipher`,
      [host,port,sender,username,password ? encrypt(password) : prior.password_cipher]);
    await audit(client,user.id,"smtp_update");
    return true;
  });
}

async function configuredTransport() {
  if (!smtpEnabled()) return null;
  const { rows:[row] } = await query("SELECT * FROM smtp_settings WHERE id=true");
  if (!row) return null;
  return { sender:row.sender, transporter:nodemailer.createTransport({
    host:row.host,port:row.port,secure:row.port===465,requireTLS:row.port===587,
    auth:{user:row.username,pass:decrypt(row.password_cipher)},
    tls:{minVersion:"TLSv1.2"},connectionTimeout:5000,greetingTimeout:5000,socketTimeout:8000,dnsTimeout:5000,
    disableFileAccess:true,disableUrlAccess:true
  }) };
}

export async function verifySmtp() {
  try {
    const config = await configuredTransport();
    return config ? await config.transporter.verify() : false;
  } catch { return false; }
}

export async function sendRecovery(email,url,makeTransport = configuredTransport) {
  const config = await makeTransport();
  if (!config) return;
  await config.transporter.sendMail({from:{address:config.sender,name:""},to:{address:email,name:""},subject:"Đặt lại mật khẩu Document Online",
    text:`Mở liên kết sau để đặt lại mật khẩu. Liên kết có hiệu lực 20 phút và sử dụng một lần.\n\n${url}\n\nNếu bạn không gửi yêu cầu, hãy bỏ qua email này.`});
}

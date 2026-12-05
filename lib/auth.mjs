import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { query, transaction, audit } from "./db.mjs";
import { notifyDocumentRecipients } from "./document-notices.mjs";

const derive = promisify(scrypt);
const fallback = "00".repeat(16) + ":" + "00".repeat(64);
export const validUsername = value => /^[a-z0-9][a-z0-9_.-]{2,39}$/.test(value);
export const validPassword = value => value.length >= 12 && value.length <= 128;
export const validEmail = value => value.length <= 254 && /^[^\s@\x00-\x1f]+@[^\s@\x00-\x1f]+\.[^\s@\x00-\x1f]+$/.test(value);
export const tokenDigest = token => createHash("sha256").update(token).digest("hex");
export const origin = () => new URL(process.env.PUBLIC_URL || "http://localhost:3100").origin;
export const proposalReturnPath = value => typeof value === "string" &&
  /^\/to-trinh\/[1-9]\d{0,17}(?:\/in)?$/.test(value) ? value : "";
export const secure = () => origin().startsWith("https:");
export const cookieName = () => secure() ? "__Host-doconline" : "doconline";
export const sessionAge = 12 * 3600;

export async function passwordHash(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt, 64)).toString("hex");
}

export async function sessionUser(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await query(`SELECT e.id,e.username,e.display_name,e.email,e.role,e.must_change_password,e.can_edit_profile,
    e.can_cancel_after_approval,e.allow_documents,e.allow_proposals,e.allow_tasks,e.can_assign_tasks,md5(e.avatar) AS avatar_version
    FROM sessions s JOIN employees e ON e.id=s.employee_id
    WHERE s.token_hash=$1 AND s.expires_at>now() AND e.active AND e.deleted_at IS NULL`, [tokenDigest(token)]);
  return rows[0] ?? null;
}

export async function logout(token, user) {
  if (!token || !user) return;
  await transaction(async client => {
    await client.query("DELETE FROM sessions WHERE token_hash=$1", [tokenDigest(token)]);
    await audit(client, user.id, "logout");
  });
}

export async function login(identifier, password, ip = null) {
  if (typeof identifier !== "string" || typeof password !== "string" || password.length > 128) return null;
  const value = identifier.trim().toLowerCase();
  const byEmail = value.includes("@");
  if (!(byEmail ? validEmail(value) : validUsername(value))) return null;
  const {rows:accounts} = byEmail ? await query(`SELECT id,username,password_hash,active FROM employees
    WHERE deleted_at IS NULL AND email IS NOT NULL AND lower(email)=lower($1) LIMIT 2`,[value]) :
    await query("SELECT id,username,password_hash,active FROM employees WHERE username=$1",[value]);
  const account = accounts.length === 1 ? accounts[0] : null;
  // Use a bounded bucket for unknown names so arbitrary usernames do not create rows.
  const bucket = account?.username ?? "_unknown";
  const { rows: [limit] } = await query(`INSERT INTO login_attempts VALUES ($1,1,now()+interval '10 minutes')
    ON CONFLICT (username) DO UPDATE SET
    attempts=CASE WHEN login_attempts.resets_at<=now() THEN 1 ELSE LEAST(login_attempts.attempts+1,11) END,
    resets_at=CASE WHEN login_attempts.resets_at<=now() THEN now()+interval '10 minutes' ELSE login_attempts.resets_at END
    RETURNING attempts`, [bucket]);
  if (limit.attempts > 10) return null;
  const [salt, hash] = (account?.password_hash || fallback).split(":");
  if (!timingSafeEqual(Buffer.from(hash, "hex"), await derive(password, salt, 64)) || !account?.active) return null;
  const token = randomBytes(32).toString("hex");
  return transaction(async client => {
    const confirmed = await client.query(`SELECT e.id FROM employees e
      WHERE e.id=$1 AND e.active AND e.deleted_at IS NULL AND e.password_hash=$2
      AND ($3::text IS NULL OR (lower(e.email)=lower($3) AND NOT EXISTS (
        SELECT 1 FROM employees other WHERE other.id<>e.id AND other.deleted_at IS NULL
          AND other.email IS NOT NULL AND lower(other.email)=lower($3)
      ))) FOR UPDATE OF e`,[account.id,account.password_hash,byEmail ? value : null]);
    if (!confirmed.rowCount) return null;
    await client.query("DELETE FROM login_attempts WHERE username=$1", [bucket]);
    await client.query("DELETE FROM sessions WHERE expires_at<=now()");
    await client.query("INSERT INTO sessions VALUES ($1,$2,now()+$3::integer*interval '1 second')",
      [tokenDigest(token), account.id, sessionAge]);
    await client.query("INSERT INTO audit_events(actor_id,action,client_ip) VALUES($1,'login',$2)", [account.id,ip]);
    return token;
  });
}

export async function changeInitialPassword(user, token, password) {
  if (!validPassword(password)) return false;
  return transaction(async client => {
    const { rows:[account] } = await client.query(`SELECT e.password_hash FROM employees e
      WHERE e.id=$1 AND e.must_change_password AND e.active AND e.deleted_at IS NULL
      AND EXISTS (SELECT 1 FROM sessions s WHERE s.employee_id=e.id AND s.token_hash=$2 AND s.expires_at>now())
      FOR UPDATE OF e`,[user.id,tokenDigest(token)]);
    if (!account) return false;
    const [salt, hash] = account.password_hash.split(":");
    if (timingSafeEqual(Buffer.from(hash,"hex"), await derive(password,salt,64))) return false;
    await client.query("UPDATE employees SET password_hash=$2,must_change_password=false WHERE id=$1", [user.id,await passwordHash(password)]);
    await notifyDocumentRecipients(client,{employee:user.id});
    await client.query("DELETE FROM sessions WHERE employee_id=$1 AND token_hash<>$2", [user.id,tokenDigest(token)]);
    await client.query("DELETE FROM password_resets WHERE employee_id=$1",[user.id]);
    await audit(client,user.id,"password_change");
    return true;
  });
}

export async function changePassword(user, token, current, password) {
  if (!validPassword(password) || current.length > 128 || current === password) return false;
  return transaction(async client => {
    const { rows:[account] } = await client.query("SELECT password_hash FROM employees WHERE id=$1 AND active AND deleted_at IS NULL FOR UPDATE",[user.id]);
    if (!account) return false;
    const [salt,hash] = account.password_hash.split(":");
    if (!timingSafeEqual(Buffer.from(hash,"hex"),await derive(current,salt,64))) return false;
    await client.query("UPDATE employees SET password_hash=$2,must_change_password=false WHERE id=$1",[user.id,await passwordHash(password)]);
    await client.query("DELETE FROM sessions WHERE employee_id=$1 AND token_hash<>$2",[user.id,tokenDigest(token)]);
    await client.query("DELETE FROM password_resets WHERE employee_id=$1",[user.id]);
    await audit(client,user.id,"password_change");
    return true;
  });
}

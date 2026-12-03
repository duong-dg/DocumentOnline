import { randomBytes } from "node:crypto";
import { audit, query, transaction } from "./db.mjs";
import { origin, passwordHash, tokenDigest, validEmail, validPassword } from "./auth.mjs";
import { sendRecovery, smtpEnabled, smtpSettings } from "./smtp.mjs";
import { notifyDocumentRecipients } from "./document-notices.mjs";

let pendingSends = 0;
export async function requestReset(email,send=sendRecovery) {
  if (!validEmail(email) || !smtpEnabled() || !origin().startsWith("https:") || pendingSends >= 3) return;
  pendingSends++;
  try {
    if (!await smtpSettings()) return;
    const { rows:accounts } = await query(`SELECT id,email FROM employees WHERE active AND deleted_at IS NULL
      AND lower(email)=$1 LIMIT 2`,[email.toLowerCase()]);
    if (accounts.length !== 1) return;
    const [account] = accounts;
    const token = randomBytes(32).toString("hex");
    const { rowCount } = await query(`INSERT INTO password_resets(employee_id,token_hash,email) VALUES($1,$2,$3)
      ON CONFLICT(employee_id) DO UPDATE SET token_hash=excluded.token_hash,email=excluded.email,
      created_at=now(),expires_at=now()+interval '20 minutes'
      WHERE password_resets.created_at<now()-interval '2 minutes'`,[account.id,tokenDigest(token),account.email]);
    if (rowCount) await send(account.email,origin()+"/?view=reset#"+token);
  } catch (error) {
    console.error("Password reset delivery failed",error.code || error.name);
  } finally { pendingSends--; }
}

export async function finishReset(token,password) {
  if (!/^[0-9a-f]{64}$/.test(token) || !validPassword(password)) return false;
  const tokenHash = tokenDigest(token);
  return transaction(async client => {
    const { rows:[row] } = await client.query(`SELECT e.id,r.email,e.must_change_password FROM password_resets r JOIN employees e ON e.id=r.employee_id
      WHERE r.token_hash=$1 AND r.expires_at>now() AND e.active AND e.deleted_at IS NULL AND e.email=r.email
      FOR UPDATE OF e`,[tokenHash]);
    if (!row) return false;
    const removed = await client.query("DELETE FROM password_resets WHERE employee_id=$1 AND token_hash=$2 AND expires_at>now() AND email=$3",[row.id,tokenHash,row.email]);
    if (!removed.rowCount) return false;
    await client.query("UPDATE employees SET password_hash=$2,must_change_password=false WHERE id=$1",[row.id,await passwordHash(password)]);
    if (row.must_change_password) await notifyDocumentRecipients(client,{employee:row.id});
    await client.query("DELETE FROM sessions WHERE employee_id=$1",[row.id]);
    await audit(client,row.id,"password_reset");
    return true;
  });
}

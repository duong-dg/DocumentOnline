import { createPublicKey,verify } from "node:crypto";
import { readFileSync,statSync } from "node:fs";
import { releasePolicy } from "./release-policy.mjs";

const tokenPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const installationPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{7,79}$/;
const modules = new Set(["documents","proposals","tasks"]);

export function readReleaseLicense(token,publicKey,installation,now=Date.now()) {
  if (typeof token !== "string" || token.length>8192 || !tokenPattern.test(token) || !installationPattern.test(installation ?? "")) return null;
  const [encoded,signature] = token.split(".");
  try {
    const key = createPublicKey(publicKey);
    if (key.asymmetricKeyType !== "ed25519" || !verify(null,Buffer.from(encoded,"ascii"),key,Buffer.from(signature,"base64url"))) return null;
    const data = JSON.parse(Buffer.from(encoded,"base64url").toString("utf8"));
    if (data.version !== 1 || data.installation !== installation || typeof data.id !== "string" || typeof data.customer !== "string" ||
        !Array.isArray(data.modules) || !data.modules.length || data.modules.some(name=>!modules.has(name)) ||
        !Number.isSafeInteger(data.issuedAt) || data.issuedAt>now ||
        (data.expiresAt !== null && (!Number.isSafeInteger(data.expiresAt) || data.expiresAt<=now || data.expiresAt<=data.issuedAt))) return null;
    return data;
  } catch { return null; }
}

let cached;
export function releaseLicense() {
  if (!releasePolicy) return null;
  if (cached === undefined) {
    try {
      const file = process.env.DOCUMENT_LICENSE_FILE || "/run/document-online/license";
      const info = statSync(/* turbopackIgnore: true */ file);
      if (!info.isFile() || info.size>8193) throw Error("Invalid license file");
      const token = readFileSync(/* turbopackIgnore: true */ file,"utf8").trim();
      cached = readReleaseLicense(token,releasePolicy.publicKey,process.env.DOCUMENT_INSTALLATION_ID);
    } catch { cached = null; }
  }
  return cached && (cached.expiresAt === null || Date.now()<cached.expiresAt) ? cached : null;
}

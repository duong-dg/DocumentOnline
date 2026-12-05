import { createPrivateKey,randomUUID,sign } from "node:crypto";
import { readFile,writeFile } from "node:fs/promises";

const [privateKeyFile,installation,customer,edition,expires,output] = process.argv.slice(2);
const editions = {documents:["documents"],proposals:["proposals"],tasks:["tasks"],suite:["documents","proposals","tasks"]};
if (!output || !/^[A-Za-z0-9][A-Za-z0-9._-]{7,79}$/.test(installation ?? "") || !customer?.trim() ||
    customer.length>150 || !Object.hasOwn(editions,edition ?? "")) {
  throw Error("Usage: issue-license.mjs PRIVATE_KEY INSTALLATION_ID CUSTOMER {documents|proposals|tasks|suite} {YYYY-MM-DD|perpetual} OUTPUT");
}
const issuedAt = Date.now();
const expiresAt = expires === "perpetual" ? null : Date.parse(expires+"T17:00:00.000Z");
if (expiresAt !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(expires) || !Number.isSafeInteger(expiresAt) ||
    new Date(expiresAt).toISOString().slice(0,10)!==expires || expiresAt<=issuedAt)) throw Error("Ngày hết hạn không hợp lệ.");
const privateKey = createPrivateKey(await readFile(privateKeyFile));
if (privateKey.asymmetricKeyType !== "ed25519") throw Error("Cần khóa ký Ed25519.");
const data = {version:1,id:randomUUID(),installation,customer,modules:editions[edition],issuedAt,expiresAt};
const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
const signature = sign(null,Buffer.from(payload,"ascii"),privateKey).toString("base64url");
await writeFile(output,`${payload}.${signature}\n`,{flag:"wx",mode:0o600});

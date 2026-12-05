import { createPrivateKey,createPublicKey,sign,verify } from "node:crypto";
import { readFile,writeFile } from "node:fs/promises";

const [command,keyFile,image,signatureFile] = process.argv.slice(2);
if (!["sign","verify"].includes(command) || !keyFile || !signatureFile ||
    !/^[^\s@]+@sha256:[0-9a-f]{64}$/.test(image ?? "")) {
  throw Error("Usage: release-signature.mjs {sign|verify} KEY IMAGE@sha256:DIGEST SIGNATURE_FILE");
}

const key = (command === "sign" ? createPrivateKey : createPublicKey)(await readFile(keyFile));
if (key.asymmetricKeyType !== "ed25519") throw Error("Cần khóa Ed25519.");
const message = Buffer.from("DocumentOnline OCI release v1\n"+image,"utf8");
if (command === "sign") {
  await writeFile(signatureFile,sign(null,message,key).toString("base64url")+"\n",{flag:"wx"});
} else {
  const signature = (await readFile(signatureFile,"utf8")).trim();
  if (!/^[A-Za-z0-9_-]{86}$/.test(signature) || !verify(null,message,key,Buffer.from(signature,"base64url"))) {
    throw Error("Chữ ký bản phát hành không hợp lệ.");
  }
  console.log("Chữ ký bản phát hành hợp lệ.");
}

import assert from "node:assert/strict";
import { generateKeyPairSync,sign } from "node:crypto";
import { test } from "node:test";
import { readReleaseLicense } from "../lib/release-license.mjs";

test("Giấy phép chỉ chấp nhận đúng chữ ký, bản cài, phân hệ và thời hạn",()=>{
  const {privateKey,publicKey} = generateKeyPairSync("ed25519");
  const key = publicKey.export({type:"spki",format:"pem"});
  const now = Date.UTC(2026,11,5);
  const license = {version:1,id:"test-license",customer:"QA",installation:"test-installation",
    modules:["proposals"],issuedAt:now-1,expiresAt:now+1000};
  const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
  const issue = data => {
    const payload = encode(data);
    return payload+"."+sign(null,Buffer.from(payload),privateKey).toString("base64url");
  };
  const token = issue(license);
  assert.deepEqual(readReleaseLicense(token,key,license.installation,now),license);
  assert.deepEqual(readReleaseLicense(issue({...license,modules:["tasks"]}),key,license.installation,now)?.modules,["tasks"]);
  assert.equal(readReleaseLicense(token,key,"other-installation",now),null);
  assert.equal(readReleaseLicense(token,key,license.installation,now+1000),null);
  assert.equal(readReleaseLicense(issue({...license,modules:["unknown"]}),key,license.installation,now),null);
  const rewritten = encode({...license,modules:["documents","proposals"]})+"."+token.split(".")[1];
  assert.equal(readReleaseLicense(rewritten,key,license.installation,now),null);
  assert.equal(readReleaseLicense("corrupt",key,license.installation,now),null);
});

import { createPublicKey } from "node:crypto";
import { cp,mkdir,readdir,readFile,writeFile } from "node:fs/promises";
import { relative,resolve,sep } from "node:path";
import { fileURLToPath } from "node:url";

const [edition,target,keyFile] = process.argv.slice(2);
const editions = {documents:["documents"],proposals:["proposals"],tasks:["tasks"],suite:["documents","proposals","tasks"]};
if (!Object.hasOwn(editions,edition) || !target || !keyFile) throw Error("Usage: prepare-release.mjs {documents|proposals|tasks|suite} NEW_DIR PUBLIC_KEY");
const modules = editions[edition];
const key = createPublicKey(await readFile(keyFile));
if (key.asymmetricKeyType !== "ed25519") throw Error("Cần khóa công khai Ed25519.");
const publicKey = key.export({type:"spki",format:"pem"}).toString();
if (!(await readFile(keyFile,"utf8")).trimStart().startsWith("-----BEGIN PUBLIC KEY-----")) throw Error("Chỉ truyền khóa công khai.");

const root = fileURLToPath(new URL("../",import.meta.url));
const out = resolve(target);
const replacements = new Map();
const omitted = new Set();
if (!modules.includes("tasks")) {
  for (const path of ["app/giao-viec","lib/work-tasks.mjs"]) omitted.add(path);
  replacements.set("lib/work-task-actions.mjs","export async function createWorkTask() { throw Error('Unavailable'); }\nexport { createWorkTask as updateWorkTask };\n");
}
if (!modules.includes("documents")) {
  for (const path of ["app/documents","app/api/documents","app/folder-strip.jsx","app/member-picker.jsx","lib/folders.mjs"]) omitted.add(path);
  replacements.set("app/document-workspace.jsx",'import { notFound } from "next/navigation";\nexport default function DocumentWorkspace() { notFound(); }\n');
  replacements.set("app/document-admin.jsx","export const documentAdminPages = {};\n");
  replacements.set("lib/document-actions.mjs","export const documentActionHandlers = {};\n");
  replacements.set("lib/notify-document.mjs","export async function notifyDocumentRecipients() {}\n");
}
if (!modules.includes("proposals")) {
  for (const path of ["app/to-trinh","app/api/proposals","lib/proposals.mjs"]) omitted.add(path);
  for (const name of await readdir(resolve(root,"lib"))) if (name.startsWith("proposal-")) omitted.add("lib/"+name);
  replacements.set("lib/proposal-actions.mjs","export async function changeProposal() { throw Error('Unavailable'); }\nexport { changeProposal as saveProposalTemplate };\n");
  replacements.set("lib/proposal-admin.mjs","export const proposalCode = () => '';\nexport const proposalSearchId = () => null;\nexport async function proposalReviewers() { return []; }\n");
}
replacements.set("lib/release-policy.mjs",`export const releasePolicy = ${JSON.stringify({modules,publicKey})};\n`);

await mkdir(out);
for (const name of ["app","lib","next.config.mjs","package.json","package-lock.json"]) {
  await cp(resolve(root,name),resolve(out,name),{recursive:true,filter:path=>{
    const location = relative(root,path).split(sep).join("/");
    return !omitted.has(location) && !replacements.has(location);
  }});
}
for (const [name,content] of replacements) await writeFile(resolve(out,name),content,{flag:"wx"});
const tools = resolve(out,"operations");
await mkdir(resolve(tools,"scripts"),{recursive:true});
await mkdir(resolve(tools,"lib"));
await cp(resolve(root,"db"),resolve(tools,"db"),{recursive:true});
for (const name of ["migrate","provision-runtime","create-admin",...(modules.includes("proposals") ? ["remind-proposal-reviews"] : [])]) {
  await cp(resolve(root,"scripts",name+".mjs"),resolve(tools,"scripts",name+".mjs"));
}
for (const name of ["db","auth","modules","release-license","release-policy","document-notices","notify-document",
  ...(modules.includes("proposals") ? ["proposal-reminders"] : [])]) {
  await cp(resolve(out,"lib",name+".mjs"),resolve(tools,"lib",name+".mjs"));
}

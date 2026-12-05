import { access,readdir,readFile,unlink } from "node:fs/promises";
import { resolve } from "node:path";

const [edition,target="."] = process.argv.slice(2);
if (!["documents","proposals","tasks","suite"].includes(edition)) throw Error("Invalid edition.");
const root = resolve(target);
const standalone = resolve(root,".next/standalone");
await access(resolve(standalone,"server.js"));
const routes = Object.keys(JSON.parse(await readFile(resolve(root,".next/server/app-paths-manifest.json"),"utf8")));
for (const [name,prefixes] of [
  ["documents",["/documents/","/api/documents/"]],["proposals",["/to-trinh/","/api/proposals/"]],["tasks",["/giao-viec/"]]
]) {
  for (const prefix of prefixes) {
    if (routes.some(route=>route.startsWith(prefix)) !== (edition === "suite" || edition === name)) {
      throw Error("Unexpected route inventory for "+edition+": "+prefix);
    }
  }
}
const entries = await readdir(standalone);
if (entries.some(name=>["app","lib","db","scripts",".git"].includes(name) || name.startsWith(".env"))) {
  throw Error("The standalone build includes source or local environment files.");
}

for (const base of [standalone,resolve(root,".next/static")]) {
  for (const entry of await readdir(base,{recursive:true,withFileTypes:true})) {
    if (entry.isFile() && entry.name.endsWith(".map")) await unlink(resolve(entry.parentPath,entry.name));
  }
}
console.log(`Bản ${edition}: danh mục route hợp lệ, đã loại source map.`);

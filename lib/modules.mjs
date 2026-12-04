const supported = ["documents","proposals"];

export function enabledModules() {
  const configured = (process.env.ENABLED_MODULES ?? "documents").split(",").map(value => value.trim()).filter(Boolean);
  if (!configured.length || configured.some(value => !supported.includes(value))) throw new Error("ENABLED_MODULES không hợp lệ.");
  return [...new Set(configured)];
}

export const moduleEnabled = name => enabledModules().includes(name);

export function defaultModule() {
  const enabled = enabledModules();
  const home = process.env.DEFAULT_MODULE || enabled[0];
  if (!enabled.includes(home)) throw new Error("DEFAULT_MODULE phải nằm trong ENABLED_MODULES.");
  return home;
}
export const homePath = () => defaultModule() === "proposals" ? "/to-trinh" : "/";
export const documentsPath = () => homePath() === "/" ? "/" : "/?module=documents";

export const documentViews = new Set(["upload","folders","access","trash","groups"]);
export const documentActions = new Set(["upload","version","folder","document-move","permissions","trash","group"]);

export const workspaceModule = preferred => moduleEnabled(preferred) ? preferred : defaultModule();

export function moduleView(view,workspace,params={}) {
  const query = new URLSearchParams({view,...params});
  const selected = workspaceModule(workspace);
  if (selected !== defaultModule()) query.set("module",selected);
  return "/?" + query;
}

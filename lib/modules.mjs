const supported = ["documents","proposals"];

export function enabledModules() {
  const configured = (process.env.ENABLED_MODULES ?? "documents").split(",").map(value => value.trim()).filter(Boolean);
  if (!configured.length || configured.some(value => !supported.includes(value))) throw new Error("ENABLED_MODULES không hợp lệ.");
  return [...new Set(configured)];
}

export const moduleEnabled = name => enabledModules().includes(name);
export const portalPath = "/?view=modules";
export const hasModulePortal = () => enabledModules().length > 1;

export function defaultModule() {
  const enabled = enabledModules();
  const home = process.env.DEFAULT_MODULE || enabled[0];
  if (home === "portal") return enabled[0];
  if (!enabled.includes(home)) throw new Error("DEFAULT_MODULE phải nằm trong ENABLED_MODULES hoặc có giá trị portal.");
  return home;
}
export function homePath() {
  if (process.env.DEFAULT_MODULE === "portal" && hasModulePortal()) return portalPath;
  return defaultModule() === "proposals" ? "/to-trinh" : "/";
}
export const documentsPath = () => homePath() === "/" ? "/" : "/?module=documents";

export const documentViews = new Set(["upload","folders","access","trash","groups"]);
export const documentActions = new Set(["upload","version","folder","document-move","permissions","trash","group"]);

export function workspaceModule(preferred) {
  if (preferred === "portal" && hasModulePortal()) return preferred;
  return moduleEnabled(preferred) ? preferred : defaultModule();
}

export function moduleView(view,workspace,params={}) {
  const query = new URLSearchParams({view,...params});
  const selected = workspaceModule(workspace);
  if (selected !== defaultModule()) query.set("module",selected);
  return "/?" + query;
}

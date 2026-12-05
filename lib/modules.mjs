import { releasePolicy } from "./release-policy.mjs";
import { releaseLicense } from "./release-license.mjs";

const supported = ["documents","proposals","tasks"];

function configuredModules() {
  const configured = (process.env.ENABLED_MODULES ?? releasePolicy?.modules.join(",") ?? "documents").split(",").map(value => value.trim()).filter(Boolean);
  if (!configured.length || configured.some(value => !supported.includes(value))) throw new Error("ENABLED_MODULES không hợp lệ.");
  return [...new Set(configured)];
}
export function enabledModules() {
  const desired = configuredModules();
  if (!releasePolicy) return desired;
  const license = releaseLicense();
  return desired.filter(module=>releasePolicy.modules.includes(module) && license?.modules.includes(module));
}

export const moduleEnabled = name => enabledModules().includes(name);
export const userModules = user => enabledModules().filter(name=>!user || user.role === "admin" ||
  (name === "tasks" ? user.allow_tasks === true : user["allow_"+name] !== false));
export const canUseModule = (user,name) => userModules(user).includes(name);
export const canAssignTask = user => canUseModule(user,"tasks") && (user.role === "admin" || user.can_assign_tasks);
export const portalPath = "/?view=modules";
export const hasModulePortal = user => userModules(user).length > 1;

export function defaultModule() {
  const enabled = enabledModules();
  if (releasePolicy) {
    const preferred = process.env.DEFAULT_MODULE;
    return enabled.includes(preferred) ? preferred : enabled[0] ?? releasePolicy.modules[0];
  }
  const home = process.env.DEFAULT_MODULE || enabled[0];
  if (home === "portal") return enabled[0];
  if (!enabled.includes(home)) throw new Error("DEFAULT_MODULE phải nằm trong ENABLED_MODULES hoặc có giá trị portal.");
  return home;
}
export function homePath(user) {
  const allowed = userModules(user);
  if (!allowed.length || (process.env.DEFAULT_MODULE === "portal" && allowed.length > 1)) return portalPath;
  return moduleHomePath(workspaceModule(undefined,user));
}
export const documentsPath = () => defaultModule() === "documents" &&
  !(process.env.DEFAULT_MODULE === "portal" && hasModulePortal()) ? "/" : "/?module=documents";
export const moduleHomePath = name => name === "proposals" ? "/to-trinh" :
  name === "tasks" ? "/giao-viec" : name === "portal" ? portalPath : documentsPath();

export const documentViews = new Set(["upload","folders","access","trash","groups"]);
export const documentActions = new Set(["upload","version","folder","document-move","permissions","trash","group"]);

export function workspaceModule(preferred,user) {
  const allowed = userModules(user);
  if (!allowed.length || (preferred === "portal" && allowed.length > 1)) return "portal";
  if (allowed.includes(preferred)) return preferred;
  return allowed.includes(defaultModule()) ? defaultModule() : allowed[0];
}

export function moduleView(view,workspace,params={}) {
  const query = new URLSearchParams({view,...params});
  const selected = workspaceModule(workspace);
  if (selected !== defaultModule()) query.set("module",selected);
  return "/?" + query;
}

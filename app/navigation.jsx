import Link from "next/link";
import { canAssignTask, documentsPath, hasModulePortal, moduleHomePath, moduleView, portalPath, userModules } from "../lib/modules.mjs";
import { releasePolicy } from "../lib/release-policy.mjs";

const paths = {
  library:"M5 4h14v16H5z M9 8h6m-6 4h6m-6 4h4",
  proposals:"M5 3h10l4 4v14H5z M8 13l3 3 5-6",
  notifications:"M18 8a6 6 0 0 0-12 0c0 6-2 7-3 9h18c-1-2-3-3-3-9z M10 21h4",
  upload:"M4 15v5h16v-5 M12 16V4m-4 4 4-4 4 4",
  folders:"M3 6h7l2 2h9v12H3z",
  access:"M12 21s7-3 7-10V5l-7-2-7 2v6c0 7 7 10 7 10z M9 12l2 2 4-4",
  trash:"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7",
  people:"M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-1a8 6 0 0 1 16 0v1",
  departments:"M9 3h6v5H9zM3 16h6v5H3zm12 0h6v5h-6zM12 8v5m-6 3v-3h12v3",
  groups:"M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm6-6a3 3 0 0 1 0 6M3 20v-2a6 5 0 0 1 12 0v2m2-6a5 4 0 0 1 4 4v2",
  audit:"M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h8",
  branding:"M12 3l9 9-9 9-9-9z M12 8l4 4-4 4-4-4z",
  smtp:"M3 5h18v14H3z M3 7l9 6 9-6",
  "proposal-new":"M6 3h8l4 4v14H6z M12 10v7m-3.5-3.5h7",
  "proposal-review":"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2",
  "proposal-report":"M4 4v16h16 M8 15v-3m4 3V8m4 7v-5",
  "proposal-templates":"M4 5h16v14H4z M8 9h8m-8 4h5",
  "proposal-coordination":"M5 4h6v6H5z M13 14h6v6h-6z M8 10v7h5m3-3V7h-5",
  switch:"M4 8h15l-4-4m5 12H5l4 4",
  modules:"M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  license:"M5 4h14v12H5zM8 8h8m-8 4h5m-2 4v4l3-2 3 2v-4",
  tasks:"M5 4h14v16H5z M8 12l3 3 5-6",
  "work-tasks":"M5 4h14v16H5z M8 12l3 3 5-6",
  "work-sent":"M3 10l17-6-5 16-4-6-8-4z M11 14l9-10",
  "work-new":"M5 4h14v16H5z M12 8v8m-4-4h8"
};
const docs = [["access","Phân quyền"],["trash","Thùng rác"]];
const proposalItems = [
  ["proposals","Danh sách tờ trình","/to-trinh"],["proposal-review","Chờ tôi duyệt","/to-trinh?tab=duyet"],
  ["proposal-new","Tạo tờ trình","/to-trinh/tao"],["proposal-report","Báo cáo","/to-trinh/bao-cao"]
];
const admin = [["people","Nhân viên"],["departments","Phòng ban"],["groups","Nhóm quyền"],
  ["audit","Nhật ký"],["branding","Thương hiệu"],["smtp","Email SMTP"]];

export function NavIcon({view}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[view]} /></svg>;
}

export function Navigation({user,role,active,unread,workspace}) {
  const proposals = workspace === "proposals";
  const portal = workspace === "portal";
  const tasks = workspace === "tasks";
  const names = {documents:"Thư viện",proposals:"Tờ trình",tasks:"Giao việc"};
  const heading = portal ? "Trang tổng" : names[workspace];
  const navLink = ([view,label,href]) => <Link href={href ?? "/?view=" + view}
    key={view} className={view === "upload" ? "navigation-link navigation-upload" : "navigation-link"} aria-current={active === view ? "page" : undefined} prefetch={false}>
    <NavIcon view={view} />
    <span>{label}</span>{view === "notifications" && unread > 0 && <small className="nav-unread" aria-label={`${unread} chưa đọc`}>{unread > 99 ? "99+" : unread}</small>}
  </Link>;
  const group = (label,items) => <details className="navigation-group" open={items.some(([view]) => active === view) || undefined}>
    <summary>{label}</summary>{items.map(navLink)}
  </details>;
  return <nav className="site-navigation" aria-label={`Điều hướng ${heading}`}>
    {!portal && <span className="navigation-workspace">{workspace === "documents" ? "Thư viện tài liệu" : heading}</span>}
    {portal ? navLink(["modules","Trang tổng",portalPath]) : proposals ? <>
      {proposalItems.map(navLink)}
      {role === "admin" && navLink(["proposal-templates","Quản lý mẫu","/to-trinh/mau"])}
      {role === "admin" && navLink(["proposal-coordination","Điều phối","/to-trinh/dieu-phoi"])}
    </> : tasks ? <>
      {navLink(["work-tasks","Công việc của tôi","/giao-viec"])}
      {navLink(["work-sent","Việc đã giao","/giao-viec?view=sent"])}
      {canAssignTask(user) && navLink(["work-new","Giao việc mới","/giao-viec/tao"])}
    </> : <>
      {navLink(["library","Thư viện",documentsPath()])}
      {role !== "employee" && navLink(["upload","Tải tài liệu lên"])}
      {role !== "employee" && navLink(["folders","Thư mục"])}
      {role === "admin" && group("Quản lý tài liệu",docs)}
    </>}
    {navLink(["notifications","Thông báo",moduleView("notifications",workspace)])}
    {role === "admin" && group("Quản trị chung",[
      ...(workspace !== "documents" ? admin.filter(([view])=>view!=="groups") : admin)
        .map(([view,label])=>[view,label,moduleView(view,workspace)]),
      ...(releasePolicy ? [["license","Giấy phép",moduleView("license",workspace)]] : [])
    ])}
    {!portal && hasModulePortal(user) && <>
      <Link className="navigation-link navigation-portal" href={portalPath} prefetch={false}>
        <NavIcon view="modules" /><span>Về Trang tổng</span>
      </Link>
      {userModules(user).filter(name=>name!==workspace).map(name=><Link key={name} className="navigation-link navigation-switch"
        href={moduleHomePath(name)} prefetch={false}><NavIcon view="switch" /><span>{"Sang "+names[name]}</span></Link>)}
    </>}
  </nav>;
}

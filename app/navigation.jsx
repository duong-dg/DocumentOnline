import Link from "next/link";
import { documentsPath, moduleEnabled } from "../lib/modules.mjs";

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
  smtp:"M3 5h18v14H3z M3 7l9 6 9-6"
};
const docs = [["access","Phân quyền"],["trash","Thùng rác"]];
const admin = [["people","Nhân viên"],["departments","Phòng ban"],["groups","Nhóm quyền"],
  ["audit","Nhật ký"],["branding","Thương hiệu"],["smtp","Email SMTP"]];

function NavIcon({view}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[view]} /></svg>;
}

export function Navigation({role,active,unread}) {
  const navLink = ([view,label]) => <Link href={view === "library" ? documentsPath() : view === "proposals" ? "/to-trinh" : "/?view=" + view}
    key={view} className={view === "upload" ? "navigation-link navigation-upload" : "navigation-link"} aria-current={active === view ? "page" : undefined} prefetch={false}>
    <NavIcon view={view} />
    <span>{label}</span>{view === "notifications" && unread > 0 && <small className="nav-unread" aria-label={`${unread} chưa đọc`}>{unread > 99 ? "99+" : unread}</small>}
  </Link>;
  const group = (label,items) => <details className="navigation-group" open={items.some(([view]) => active === view) || undefined}>
    <summary>{label}</summary>{items.map(navLink)}
  </details>;
  return <nav className="site-navigation" aria-label="Điều hướng">
    {moduleEnabled("documents") && navLink(["library","Thư viện"])}
    {moduleEnabled("proposals") && navLink(["proposals","Tờ trình"])}
    {navLink(["notifications","Thông báo"])}
    {moduleEnabled("documents") && role !== "employee" && navLink(["upload","Tải tài liệu lên"])}
    {moduleEnabled("documents") && role !== "employee" && navLink(["folders","Thư mục"])}
    {role === "admin" && <>{moduleEnabled("documents") && group("Quản lý tài liệu",docs)}{group("Quản trị",moduleEnabled("documents") ? admin : admin.filter(([view])=>view!=="groups"))}</>}
  </nav>;
}

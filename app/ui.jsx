import Link from "next/link";
import { branding } from "../lib/branding.mjs";
import MobileBar from "./mobile-bar";
import { query } from "../lib/db.mjs";

const roles = { admin:"Quản trị viên", uploader:"Người tải lên", employee:"Nhân viên" };
const documentNav = [["folders","Thư mục","▱"],["access","Phân quyền","⊙"],["trash","Thùng rác","□"]];
const adminNav = [["people","Nhân viên","◎"],["departments","Phòng ban","▦"],["groups","Nhóm quyền","◇"],["audit","Nhật ký","≡"],["branding","Thương hiệu","◈"],["smtp","Email SMTP","✉"]];
export const roleLabel = role => roles[role] || role;
export const action = name => "/api/action/" + name;
export const day = value => new Intl.DateTimeFormat("vi-VN", { dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Ho_Chi_Minh" }).format(new Date(value));
export const size = bytes => bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.ceil(bytes / 1024) + " KB";

async function Brand({iconOnly=false}) {
  const { name, logo } = await branding();
  return <Link className="brand" href="/" aria-label={iconOnly ? name : undefined}>
    {logo ? <img className="brand-image" src={logo} alt="" referrerPolicy="no-referrer" /> :
      <span className="logo" aria-hidden="true"><i /></span>}
    {!iconOnly && <span>{name}</span>}
  </Link>;
}

export function Avatar({user}) {
  return <span className="avatar" aria-hidden="true">{user.avatar_version ?
    <img src={`/api/avatar/${user.id}?v=${user.avatar_version}`} alt="" /> : user.display_name.slice(0,1).toUpperCase()}</span>;
}

export async function Shell({ user, title, active, children, cta, centeredBrand=false }) {
  if (!user) return <div className={centeredBrand ? "guest guest-signin" : "guest"}>
    {!centeredBrand && <header className="guest-head"><Brand /></header>}<main>
    {centeredBrand && <div className="signin-brand"><Brand /></div>}
    <div className={centeredBrand ? "signin-card" : undefined}>
      <header className="page-heading"><h1>{title}</h1></header>{children}
    </div></main></div>;
  const { rows:[unread] } = await query("SELECT count(*)::int AS count FROM notifications WHERE recipient_id=$1 AND read_at IS NULL",[user.id]);
  const link = ([view,label,glyph]) => <Link key={view} href={view === "library" ? "/" : "/?view=" + view}
    aria-current={active === view ? "page" : undefined} prefetch={false}><span aria-hidden="true">{glyph}</span>{label}</Link>;
  const group = (label,items) => <details open={items.some(([view]) => active === view) || undefined}>
    <summary>{label}</summary>{items.map(link)}</details>;
  const account = <Link className="profile-link" href="/?view=account" prefetch={false}>
    <Avatar user={user} /><strong>{user.display_name}</strong></Link>;
  return <div className="app">
    <aside className="sidebar"><Brand />
      <nav aria-label="Điều hướng">
        {link(["library","Thư viện","▤"])}{link(["notifications",unread.count ? `Thông báo (${unread.count})` : "Thông báo","♧"])}
        {user.role !== "employee" && link(["upload","Tải tài liệu lên","+"])}
        {user.role === "admin" && <>{group("Quản lý tài liệu",documentNav)}{group("Quản trị",adminNav)}</>}
      </nav></aside>
    <div className="app-workspace"><header className="topbar">
      <span className="top-logo"><Brand /></span><h1 className="desktop-page-title">{title}</h1><div className="top-account">{account}</div>
      <Link className="top-menu" href="/?view=tasks" prefetch={false} aria-current={active === "tasks" ? "page" : undefined}>
        <span aria-hidden="true">☰</span> Menu
      </Link>
    </header><main><h1 className="mobile-page-title">{title}</h1>{cta && <div className="workspace-actions">{cta}</div>}{children}</main></div>
    <MobileBar active={active || "library"} initialCount={unread.count} />
  </div>;
}

export function Login({ error, reset, canRecover }) {
  return <Shell title="Đăng nhập" centeredBrand>{error && <p role="alert" className="message error">Đăng nhập không thành công. Kiểm tra thông tin hoặc thử lại sau.</p>}
    {reset && <p className="message success">Đã đặt lại mật khẩu. Đăng nhập bằng mật khẩu mới.</p>}
    <form action={action("login")} method="post" className="stack login-form">
      <label>Tên đăng nhập<input name="username" required maxLength={40} autoComplete="username" /></label>
      <label>Mật khẩu<input name="password" type="password" required maxLength={128} autoComplete="current-password" /></label>
      <button className="primary">Đăng nhập</button>
    </form>{canRecover && <p className="return-to-login"><Link href="/?view=forgot">Quên mật khẩu?</Link></p>}</Shell>;
}

export function FileInput() {
  return <div className="file-field"><label>Tệp tài liệu<input type="file" name="file" required aria-describedby="file-help"
    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv" /></label>
    <p id="file-help" className="muted">PDF, Word, Excel, PowerPoint, OpenDocument, TXT hoặc CSV. Tối đa 20 MB.</p></div>;
}

export function Options({ data, blank, initial, name, label }) {
  return <label>{label}<select name={name} defaultValue={initial || ""}>
    <option value="">{blank}</option>{data.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
  </select></label>;
}

export function Checks({ label, name, values, enabled }) {
  return <fieldset className="check-set"><legend>{label}</legend>{values.length ? <div className="permission-list">
    {values.map(row => <label className="permission" key={row.id}><input type="checkbox" name={name} value={row.id}
      defaultChecked={enabled?.includes(row.id)} /><span>{row.name}</span></label>)}
  </div> : <p className="muted">Chưa có mục nào.</p>}</fieldset>;
}

export function Permissions({ kind, target, people, groups, departments }) {
  return <form className="stack" method="post" action={action("permissions")}>
    <input type="hidden" name={kind} value={target.id} />
    <input type="hidden" name="permission_scopes" value="1" />
    <label className="permission"><input type="checkbox" name="all_active" value="1" defaultChecked={target.all_active} /> Tất cả nhân viên đang hoạt động</label>
    <Checks label="Phòng ban và các cấp dưới" name="department" values={departments} enabled={target.departments} />
    <Checks label="Nhóm quyền bổ sung" name="group" values={groups} enabled={target.groups} />
    <details><summary>Cấp riêng từng người</summary><Checks label="Nhân viên" name="employee" values={people} enabled={target.employees} /></details>
    <button className="primary">Lưu quyền xem</button>
  </form>;
}

export function FileLinks({ document, current }) {
  const address = "/api/documents/" + document + "/file?v=" + current.version;
  const pdf = current.media_type === "application/pdf";
  return <div className="actions">{pdf && <a href={address} target="_blank" rel="noopener" className="button secondary compact">Xem PDF</a>}
    <a className="button secondary compact" href={address + "&download=1"}>Tải xuống</a></div>;
}

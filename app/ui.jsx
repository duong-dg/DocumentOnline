import Link from "next/link";
import { branding } from "../lib/branding.mjs";
import MobileBar from "./mobile-bar";
import { query } from "../lib/db.mjs";

const roles = { admin:"Quản trị viên", uploader:"Người tải lên", employee:"Nhân viên" };
const nav = [["library","Thư viện","▤"],["upload","Tải tài liệu lên","+"],["folders","Thư mục","▱"],
  ["people","Nhân viên","◎"],["groups","Nhóm quyền","◇"],["access","Phân quyền","⊙"],["trash","Thùng rác","□"],["audit","Nhật ký","≡"],["branding","Thương hiệu","◈"]];
export const roleLabel = role => roles[role] || role;
export const action = name => "/api/action/" + name;
export const day = value => new Intl.DateTimeFormat("vi-VN", { dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Ho_Chi_Minh" }).format(new Date(value));
export const size = bytes => bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.ceil(bytes / 1024) + " KB";

async function Brand() {
  const { name, logo } = await branding();
  return <Link className="brand" href="/">
    {logo ? <img className="brand-image" src={logo} alt="" referrerPolicy="no-referrer" /> :
      <span className="logo" aria-hidden="true"><i /></span>}
    <span>{name}</span>
  </Link>;
}

export async function Shell({ user, title, active, children, cta }) {
  if (!user) return <div className="guest"><header className="guest-head"><Brand /></header><main>
    <header className="page-heading"><h1>{title}</h1></header>{children}</main></div>;
  const { rows:[unread] } = await query("SELECT count(*)::int AS count FROM notifications WHERE recipient_id=$1 AND read_at IS NULL",[user.id]);
  const navigation = <nav aria-label="Điều hướng"><Link href="/?view=notifications" prefetch={false} aria-current={active === "notifications" ? "page" : undefined}>
    <span aria-hidden="true">♧</span>Thông báo{unread.count ? ` (${unread.count})` : ""}</Link>{nav.map(([view,label,glyph], index) => {
      if ((index === 1 && user.role === "employee") || (index > 1 && user.role !== "admin")) return null;
      return <Link key={view} href={view === "library" ? "/" : "/?view=" + view}
        aria-current={active === view ? "page" : undefined} prefetch={false}><span aria-hidden="true">{glyph}</span>{label}</Link>;
    })}</nav>;
  const account = <div className="account"><div className="avatar" aria-hidden="true">{user.display_name.slice(0,1).toUpperCase()}</div>
      <div className="account-name"><strong>{user.display_name}</strong><small>{roleLabel(user.role)}</small></div>
      <form action={action("logout")} method="post"><button className="signout">Đăng xuất</button></form>
    </div>;
  return <div className="app">
    <aside className="sidebar"><Brand />{navigation}{account}</aside>
    <header className="mobile-header"><Brand /></header>
    <main><header className="page-heading"><h1>{title}</h1>{cta}</header>{children}</main>
    <MobileBar active={active || "library"} initialCount={unread.count} />
  </div>;
}

export function Login({ error }) {
  return <Shell title="Đăng nhập">{error && <p role="alert" className="message error">Đăng nhập không thành công. Kiểm tra thông tin hoặc thử lại sau.</p>}
    <p className="intro">Dùng tài khoản do quản trị viên cấp để vào thư viện nội bộ.</p>
    <form action={action("login")} method="post" className="stack login-form">
      <label>Tên đăng nhập<input name="username" required maxLength={40} autoComplete="username" /></label>
      <label>Mật khẩu<input name="password" type="password" required maxLength={128} autoComplete="current-password" /></label>
      <button className="primary">Đăng nhập</button>
    </form></Shell>;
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

export function Permissions({ kind, target, people, groups }) {
  return <form className="stack" method="post" action={action("permissions")}>
    <input type="hidden" name={kind} value={target.id} />
    <Checks label="Nhân viên" name="employee" values={people} enabled={target.employees} />
    <Checks label="Nhóm" name="group" values={groups} enabled={target.groups} />
    <button className="primary">Lưu quyền xem</button>
  </form>;
}

export function FileLinks({ document, current }) {
  const address = "/api/documents/" + document + "/file?v=" + current.version;
  const pdf = current.media_type === "application/pdf";
  return <div className="actions">{pdf && <a href={address} target="_blank" rel="noopener" className="button secondary compact">Xem PDF</a>}
    <a className="button secondary compact" href={address + "&download=1"}>Tải xuống</a></div>;
}

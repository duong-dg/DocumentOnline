import Link from "next/link";
import { branding } from "../lib/branding.mjs";
import MobileBar from "./mobile-bar";
import MobileNavigation from "./mobile-navigation";
import { Navigation } from "./navigation";
import { unreadNotices } from "../lib/document-notices.mjs";
import { canUpload } from "../lib/current";
import { canUseModule, moduleHomePath, moduleView, portalPath, workspaceModule } from "../lib/modules.mjs";

const roles = { admin:"Quản trị viên", uploader:"Người tải lên", employee:"Nhân viên" };
export const roleLabel = role => roles[role] || role;
export const action = name => "/api/action/" + name;
export const day = value => new Intl.DateTimeFormat("vi-VN", { dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Ho_Chi_Minh" }).format(new Date(value));
export const size = bytes => bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.ceil(bytes / 1024) + " KB";

async function Brand({iconOnly=false,href="/"}) {
  const { name, logo } = await branding();
  return <Link className="brand" href={href} aria-label={iconOnly ? name : undefined}>
    {logo ? <img className="brand-image" src={logo} alt="" referrerPolicy="no-referrer" /> :
      <span className="logo" aria-hidden="true"><i /></span>}
    {!iconOnly && <span>{name}</span>}
  </Link>;
}

export function Avatar({user}) {
  return <span className="avatar" aria-hidden="true">{user.avatar_version ?
    <img src={`/api/avatar/${user.id}?v=${user.avatar_version}`} alt="" /> : user.display_name.slice(0,1).toUpperCase()}</span>;
}

export async function Shell({ user, title, active="library", workspace="documents", children, cta, centeredBrand=false }) {
  if (!user) return <div className={centeredBrand ? "guest guest-signin" : "guest"}>
    {!centeredBrand && <header className="guest-head"><Brand /></header>}<main>
    {centeredBrand && <div className="signin-brand"><Brand /></div>}
    <div className={centeredBrand ? "signin-card" : undefined}>
      <header className="page-heading"><h1>{title}</h1></header>{children}
    </div></main></div>;
  const unread = await unreadNotices(user.id);
  const selected = workspaceModule(workspace,user);
  const proposals = selected === "proposals";
  const portal = selected === "portal";
  const moduleHome = moduleHomePath(selected);
  const notificationsUrl = moduleView("notifications",selected);
  const accountUrl = moduleView("account",selected);
  const navigation = <Navigation user={user} role={user.role} active={active} unread={unread.count} workspace={selected} />;
  const account = <Link className="profile-link" href={accountUrl} prefetch={false}>
    <Avatar user={user} /><strong>{user.display_name}</strong></Link>;
  return <div className="app">
    <aside className="sidebar"><Brand href={moduleHome} />{navigation}</aside>
    <div className="app-workspace"><header className="topbar">
      <span className="top-logo"><Brand href={moduleHome} /></span><h1 className="desktop-page-title">{title}</h1><div className="top-account">{account}</div>
      <MobileNavigation>{navigation}</MobileNavigation>
    </header><main><h1 className="mobile-page-title">{title}</h1>{cta && <div className="workspace-actions">{cta}</div>}{children}</main></div>
    <MobileBar active={proposals && (active === "proposals" || active.startsWith("proposal-")) ? "proposals" :
      selected === "tasks" && active.startsWith("work-") ? "work-tasks" : active}
      initialCount={unread.count} notificationsUrl={notificationsUrl} accountUrl={accountUrl}
      libraryUrl={selected === "documents" ? moduleHome : undefined} showUpload={selected === "documents" && canUpload(user)}
      showProposals={proposals} showWorkTasks={canUseModule(user,"tasks")} portalUrl={portal ? portalPath : undefined} />
  </div>;
}

export function Login({ error, reset, canRecover, returnTo }) {
  return <Shell title="Đăng nhập" centeredBrand>{error && <p role="alert" className="message error">Đăng nhập không thành công. Kiểm tra thông tin hoặc thử lại sau.</p>}
    {reset && <p className="message success">Đã đặt lại mật khẩu. Đăng nhập bằng mật khẩu mới.</p>}
    <form action={action("login")} method="post" className="stack login-form">
      {returnTo && <input type="hidden" name="next" value={returnTo} />}
      <label>Tên đăng nhập hoặc email<input name="username" required maxLength={254} autoComplete="username"
        autoCapitalize="none" spellCheck={false} /></label>
      <label>Mật khẩu<input name="password" type="password" required maxLength={128} autoComplete="current-password" /></label>
      <button className="primary">Đăng nhập</button>
    </form>{canRecover && <p className="return-to-login"><Link href="/?view=forgot">Quên mật khẩu?</Link></p>}</Shell>;
}

export function FileInput({required=true, allowImages=false} = {}) {
  const documents = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv";
  return <div className="file-field"><label>{allowImages ? (required ? "Tệp đính kèm" : "Tệp đính kèm (tùy chọn)") : "Tệp tài liệu"}
    <input type="file" name="file" required={required} aria-describedby="file-help" accept={documents+(allowImages ? ",.png,.jpg,.jpeg,.webp" : "")} /></label>
    <p id="file-help" className="muted">PDF, Word, Excel, PowerPoint, OpenDocument, TXT hoặc CSV. Tối đa 20 MB.
      {allowImages && " Ảnh PNG, JPEG hoặc WebP tối đa 10 MB."}</p></div>;
}

export function Options({ data, blank, initial, name, label, required=false }) {
  return <label>{label}<select name={name} defaultValue={initial || ""} required={required}>
    <option value="" disabled={required}>{blank}</option>{data.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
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
    {kind === "folder" && target.parent_id && <>
      <input type="hidden" name="folder_inheritance" value="1" />
      <label className="permission"><input type="checkbox" name="inherit_parent_permissions" value="1" defaultChecked={target.inherit_parent_permissions} /> Kế thừa quyền xem từ thư mục cha</label>
    </>}
    <label className="permission"><input type="checkbox" name="all_active" value="1" defaultChecked={target.all_active} /> Tất cả nhân viên đang hoạt động</label>
    <Checks label="Phòng ban và các cấp dưới" name="department" values={departments} enabled={target.departments} />
    <Checks label="Nhóm quyền bổ sung" name="group" values={groups} enabled={target.groups} />
    <details><summary>Cấp riêng từng người</summary><Checks label="Nhân viên" name="employee" values={people} enabled={target.employees} /></details>
    <button className="primary">Lưu quyền xem</button>
  </form>;
}

export function fileAddress(document, {version, download} = {}) {
  const params = new URLSearchParams();
  if (version !== undefined) params.set("v",version);
  if (download) params.set("download","1");
  return "/api/documents/" + document + "/file" + (params.size ? "?" + params : "");
}

export function FileLinks({ document, file }) {
  const address = fileAddress(document,{version:file.version});
  const pdf = file.media_type === "application/pdf";
  return <div className="actions">{pdf && <a href={address} target="_blank" rel="noopener" className="button secondary compact">Xem PDF</a>}
    <a className="button secondary compact" href={fileAddress(document,{version:file.version,download:true})}>Tải xuống</a></div>;
}

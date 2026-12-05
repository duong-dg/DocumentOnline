import Link from "next/link";
import { action, Avatar, Checks, day, fileAddress, roleLabel } from "./ui";
import LogoInput from "./logo-input";
import NotificationItem from "./notification-item";
import { visibleNotice } from "../lib/document-notices.mjs";
import { rows, canUpload } from "../lib/current";
import { documentsPath, moduleView } from "../lib/modules.mjs";

export async function Notifications({user,parameters,workspace}) {
  const context = <input type="hidden" name="module" value={workspace} />;
  const page = typeof parameters.page === "string" && /^[1-9][0-9]{0,3}$/.test(parameters.page) ? Number(parameters.page) : 1;
  const [items,recipients] = await Promise.all([
    rows(`SELECT n.id,n.title,n.body,n.created_at,n.document_id,n.proposal_id,n.work_task_id,e.display_name AS sender
      FROM notifications n JOIN employees e ON e.id=n.sender_id
      WHERE n.recipient_id=$1 AND n.read_at IS NULL AND ${visibleNotice()}
      ORDER BY n.id DESC LIMIT 31 OFFSET $2`,[user.id,(page-1)*30]),
    user.role === "admin" ? rows("SELECT id,display_name || ' · ' || username AS name FROM employees WHERE active ORDER BY display_name") : []
  ]);
  const url = n => moduleView("notifications",workspace,{page:n});
  return <>
    {parameters.sent === "1" && <p className="message success" role="status">Đã gửi thông báo.</p>}
    {user.role === "admin" && <section className="card form-card"><details><summary>Gửi thông báo</summary>
      <form className="stack notice-form" method="post" action={action("notification-send")}>
        {context}
        <label>Tiêu đề<input name="title" required maxLength={160} /></label>
        <label>Nội dung<textarea name="message" required maxLength={2000} rows={4} /></label>
        <Checks label="Người nhận" name="recipient" values={recipients} />
        <button className="primary">Gửi thông báo</button>
      </form></details></section>}
    <section className="card form-card"><header className="inbox-heading"><h2>Hộp thông báo</h2>
      <form method="post" action={action("notification-read-all")}>{context}<button className="compact">Đã đọc tất cả</button></form></header>
      {!items.length && <p className="page-info">Không có thông báo chưa đọc.</p>}
      <ul className="notifications-list">{items.slice(0,30).map(item => <NotificationItem key={item.id} id={item.id} workspace={workspace}
        title={item.title} metadata={`${item.sender} · ${day(item.created_at)}`}
        body={item.body} documentUrl={item.document_id ? fileAddress(item.document_id) : undefined}
        proposalUrl={item.proposal_id ? "/to-trinh/" + item.proposal_id : undefined}
        taskUrl={item.work_task_id ? "/giao-viec/" + item.work_task_id : undefined} />)}</ul>
      <div className="actions">{page>1 && <Link className="button secondary" href={url(page-1)}>Trang trước</Link>}
      {items.length>30 && <Link className="button secondary" href={url(page+1)}>Trang sau</Link>}</div>
    </section>
  </>;
}

export function Tasks({user,workspace}) {
  const proposals = workspace === "proposals";
  const tasks = workspace === "tasks";
  return <section className="card form-card"><div className="actions">
    {proposals ? <>
      <Link className="button secondary" href="/to-trinh">Tờ trình</Link>
      <Link className="button secondary" href="/to-trinh/tao">Tạo tờ trình</Link>
      <Link className="button secondary" href="/to-trinh/bao-cao">Báo cáo</Link>
      {user.role === "admin" && <Link className="button secondary" href="/to-trinh/mau">Quản lý mẫu</Link>}
    </> : tasks ? <Link className="button secondary" href="/giao-viec">Công việc của tôi</Link> :
      <Link className="button secondary" href={documentsPath()}>Tìm tài liệu</Link>}
    {workspace === "documents" && canUpload(user) && <>
      <Link className="button secondary" href="/?view=upload">Tải tài liệu lên</Link>
      <Link className="button secondary" href="/?view=folders">Thư mục</Link>
    </>}
    {user.role === "admin" && <>
      <Link className="button secondary" href={moduleView("notifications",workspace)}>Gửi thông báo</Link>
      <Link className="button secondary" href={moduleView("people",workspace)}>Nhân viên</Link>
      <Link className="button secondary" href={moduleView("departments",workspace)}>Phòng ban</Link>
      {workspace === "documents" && <>
      <Link className="button secondary" href="/?view=groups">Nhóm quyền</Link>
      <Link className="button secondary" href="/?view=access">Phân quyền</Link>
      <Link className="button secondary" href="/?view=trash">Thùng rác</Link>
      </>}
      <Link className="button secondary" href={moduleView("audit",workspace)}>Nhật ký</Link>
      <Link className="button secondary" href={moduleView("branding",workspace)}>Thương hiệu</Link>
      <Link className="button secondary" href={moduleView("smtp",workspace)}>Email SMTP</Link>
    </>}
  </div></section>;
}

export function Account({user,parameters,workspace}) {
  const saved = {profile:"Đã lưu thông tin.", avatar:"Đã lưu ảnh đại diện.", password:"Đã đổi mật khẩu."};
  const context = <input type="hidden" name="module" value={workspace} />;
  return <>
    {Object.hasOwn(saved,parameters.saved) && <p className="message success" role="status">{saved[parameters.saved]}</p>}
    {parameters.error === "password" && <p className="message error" role="alert">Kiểm tra mật khẩu hiện tại. Mật khẩu mới phải khác mật khẩu cũ và khớp với ô xác nhận.</p>}
    <section className="card form-card stack"><div className="account-identity"><Avatar user={user} />
      <div><h2>{user.display_name}</h2><p>{user.username} · {roleLabel(user.role)}</p>
      <small>Email công ty: {user.email || "Chưa được cấp"}</small></div></div>
      {user.can_edit_profile && <details className="account-action"><summary>Sửa tên hiển thị</summary><form className="stack" action={action("profile")} method="post">
        {context}
        <label>Họ tên hiển thị<input name="display_name" maxLength={120} defaultValue={user.display_name} required /></label><button>Lưu thông tin</button>
      </form></details>}
      <details className="account-action"><summary>Thay ảnh đại diện</summary>
      <form className="stack" action={action("avatar")} method="post" encType="multipart/form-data">
        {context}
        <LogoInput name="avatar" label="Ảnh đại diện mới" />
        {user.avatar_version && <label className="permission"><input type="checkbox" name="remove" /> Gỡ ảnh đại diện</label>}
        <button>Lưu ảnh đại diện</button>
      </form></details><details className="account-action" open={parameters.error === "password" || undefined}><summary>Đổi mật khẩu</summary>
      <form className="stack" action={action("account-password")} method="post">
        {context}
        <label>Mật khẩu hiện tại<input type="password" name="current" autoComplete="current-password" maxLength={128} required /></label>
        <label>Mật khẩu mới<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label>Nhập lại mật khẩu<input type="password" name="repeat" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <button className="primary">Đổi mật khẩu</button>
      </form></details></section>
    <form method="post" action={action("logout")}><button>Đăng xuất</button></form>
  </>;
}

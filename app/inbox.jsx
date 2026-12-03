import Link from "next/link";
import { action, Avatar, Checks, day, roleLabel } from "./ui";
import LogoInput from "./logo-input";
import { visibleNotice } from "../lib/document-notices.mjs";
import { rows, canUpload } from "../lib/current";

export async function Notifications({user,parameters}) {
  const filter = parameters.unread === "1";
  const page = typeof parameters.page === "string" && /^[1-9][0-9]{0,3}$/.test(parameters.page) ? Number(parameters.page) : 1;
  const [items,recipients] = await Promise.all([
    rows(`SELECT n.id,n.title,n.body,n.created_at,n.read_at,n.document_id,e.display_name AS sender
      FROM notifications n JOIN employees e ON e.id=n.sender_id
      WHERE n.recipient_id=$1 AND (NOT $2 OR n.read_at IS NULL) AND ${visibleNotice}
      ORDER BY n.id DESC LIMIT 31 OFFSET $3`,[user.id,filter,(page-1)*30]),
    user.role === "admin" ? rows("SELECT id,display_name || ' · ' || username AS name FROM employees WHERE active ORDER BY display_name") : []
  ]);
  const url = n => "/?view=notifications" + (filter ? "&unread=1" : "") + "&page=" + n;
  return <>
    {parameters.sent === "1" && <p className="message success" role="status">Đã gửi thông báo.</p>}
    {user.role === "admin" && <section className="card form-card"><details><summary>Gửi thông báo</summary>
      <form className="stack notice-form" method="post" action={action("notification-send")}>
        <label>Tiêu đề<input name="title" required maxLength={160} /></label>
        <label>Nội dung<textarea name="message" required maxLength={2000} rows={4} /></label>
        <Checks label="Người nhận" name="recipient" values={recipients} />
        <button className="primary">Gửi thông báo</button>
      </form></details></section>}
    <section className="card form-card"><h2>Hộp thông báo</h2><div className="actions">
      <Link className="button secondary" href={filter ? "/?view=notifications" : "/?view=notifications&unread=1"}>{filter ? "Xem tất cả" : "Chỉ xem chưa đọc"}</Link>
      <form method="post" action={action("notification-read-all")}><button>Đánh dấu đã đọc tất cả</button></form></div>
      {!items.length && <p className="page-info">Không có thông báo trong danh sách này.</p>}
      <ul className="notifications-list">{items.slice(0,30).map(item => <li key={item.id} className={item.read_at ? "" : "unread"}>
        <strong>{item.title}</strong>{!item.read_at && <span className="unread-label">Chưa đọc</span>}
        <small>{item.sender} · {day(item.created_at)}</small><p>{item.body}</p>
        {item.document_id && <p><Link href={"/documents/" + item.document_id} prefetch={false}>Mở tài liệu</Link></p>}
        <form method="post" action={action(item.read_at ? "notification-unread" : "notification-read")}>
          <input type="hidden" name="notification" value={item.id} /><button className="compact">{item.read_at ? "Đánh dấu chưa đọc" : "Đánh dấu đã đọc"}</button>
        </form></li>)}</ul>
      <div className="actions">{page>1 && <Link className="button secondary" href={url(page-1)}>Trang trước</Link>}
      {items.length>30 && <Link className="button secondary" href={url(page+1)}>Trang sau</Link>}</div>
    </section>
  </>;
}

export function Tasks({user}) {
  return <section className="card form-card"><div className="actions">
    <Link className="button secondary" href="/">Tìm tài liệu</Link>
    {canUpload(user) && <Link className="button secondary" href="/?view=upload">Tải tài liệu lên</Link>}
    {user.role === "admin" && <>
      <Link className="button secondary" href="/?view=notifications">Gửi thông báo</Link>
      <Link className="button secondary" href="/?view=folders">Thư mục</Link>
      <Link className="button secondary" href="/?view=people">Nhân viên</Link>
      <Link className="button secondary" href="/?view=departments">Phòng ban</Link>
      <Link className="button secondary" href="/?view=groups">Nhóm quyền</Link>
      <Link className="button secondary" href="/?view=access">Phân quyền</Link>
      <Link className="button secondary" href="/?view=trash">Thùng rác</Link>
      <Link className="button secondary" href="/?view=audit">Nhật ký</Link>
      <Link className="button secondary" href="/?view=branding">Thương hiệu</Link>
      <Link className="button secondary" href="/?view=smtp">Email SMTP</Link>
    </>}
  </div></section>;
}

export function Account({user,parameters}) {
  const saved = {profile:"Đã lưu thông tin.", avatar:"Đã lưu ảnh đại diện.", password:"Đã đổi mật khẩu."};
  return <>
    {Object.hasOwn(saved,parameters.saved) && <p className="message success" role="status">{saved[parameters.saved]}</p>}
    {parameters.error === "password" && <p className="message error" role="alert">Kiểm tra mật khẩu hiện tại. Mật khẩu mới phải khác mật khẩu cũ và khớp với ô xác nhận.</p>}
    <section className="card form-card stack"><div className="account-identity"><Avatar user={user} />
      <div><h2>{user.display_name}</h2><p>{user.username} · {roleLabel(user.role)}</p>
      <small>Email công ty: {user.email || "Chưa được cấp"}</small></div></div>
      {user.can_edit_profile && <details className="account-action"><summary>Sửa tên hiển thị</summary><form className="stack" action={action("profile")} method="post">
        <label>Họ tên hiển thị<input name="display_name" maxLength={120} defaultValue={user.display_name} required /></label><button>Lưu thông tin</button>
      </form></details>}
      <details className="account-action"><summary>Thay ảnh đại diện</summary>
      <form className="stack" action={action("avatar")} method="post" encType="multipart/form-data">
        <LogoInput name="avatar" label="Ảnh đại diện mới" />
        {user.avatar_version && <label className="permission"><input type="checkbox" name="remove" /> Gỡ ảnh đại diện</label>}
        <button>Lưu ảnh đại diện</button>
      </form></details><details className="account-action" open={parameters.error === "password" || undefined}><summary>Đổi mật khẩu</summary>
      <form className="stack" action={action("account-password")} method="post">
        <label>Mật khẩu hiện tại<input type="password" name="current" autoComplete="current-password" maxLength={128} required /></label>
        <label>Mật khẩu mới<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label>Nhập lại mật khẩu<input type="password" name="repeat" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <button className="primary">Đổi mật khẩu</button>
      </form></details></section>
    <form method="post" action={action("logout")}><button>Đăng xuất</button></form>
  </>;
}

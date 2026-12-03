import Link from "next/link";
import { action, Checks, day, roleLabel } from "./ui";
import { rows, canUpload } from "../lib/current";

export async function Notifications({user,parameters}) {
  const filter = parameters.unread === "1";
  const page = typeof parameters.page === "string" && /^[1-9][0-9]{0,3}$/.test(parameters.page) ? Number(parameters.page) : 1;
  const [items,recipients] = await Promise.all([
    rows(`SELECT n.id,n.title,n.body,n.created_at,n.read_at,e.display_name AS sender
      FROM notifications n JOIN employees e ON e.id=n.sender_id
      WHERE n.recipient_id=$1 AND (NOT $2 OR n.read_at IS NULL)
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
      <Link className="button secondary" href="/?view=people">Nhân viên và phòng ban</Link>
      <Link className="button secondary" href="/?view=groups">Nhóm quyền</Link>
      <Link className="button secondary" href="/?view=access">Phân quyền</Link>
      <Link className="button secondary" href="/?view=trash">Thùng rác</Link>
      <Link className="button secondary" href="/?view=audit">Nhật ký</Link>
      <Link className="button secondary" href="/?view=branding">Thương hiệu</Link>
    </>}
  </div></section>;
}

export function Account({user}) {
  return <section className="card form-card stack"><div><strong>{user.display_name}</strong>
    <p>{user.username} · {roleLabel(user.role)}</p></div>
    <form method="post" action={action("logout")}><button>Đăng xuất</button></form>
  </section>;
}

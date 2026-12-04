import { audit, transaction } from "./db.mjs";
import { id, invalid } from "./manage.mjs";
import { visibleNotice } from "./document-notices.mjs";
import { moduleView } from "./modules.mjs";

export async function inboxAction(user,action,form) {
  if (action === "notification-send") {
    if (user.role !== "admin") invalid("Chỉ quản trị viên được gửi thông báo.");
    const title = String(form.get("title") || "").trim();
    const body = String(form.get("message") || "").trim();
    const recipients = [...new Set(form.getAll("recipient").map(id).filter(Boolean))];
    if (!title || title.length > 160 || !body || body.length > 2000 ||
        title.includes("\0") || body.includes("\0") || !recipients.length || recipients.length > 100) {
      invalid("Nhập tiêu đề, nội dung và chọn từ 1 đến 100 người nhận.");
    }
    await transaction(async client => {
      const { rowCount } = await client.query(`INSERT INTO notifications(recipient_id,sender_id,title,body)
        SELECT id,$1,$2,$3 FROM employees WHERE id=ANY($4::bigint[]) AND active`,
        [user.id,title,body,recipients]);
      if (rowCount !== recipients.length) invalid("Có người nhận không còn hoạt động. Tải lại trang và chọn lại.");
      await audit(client,user.id,"notification_send");
    });
    return moduleView("notifications",form.get("module"),{sent:1});
  }
  await transaction(async client => {
    if (action === "notification-read-all") {
      await client.query(`UPDATE notifications n SET read_at=now() WHERE n.recipient_id=$1 AND n.read_at IS NULL AND ${visibleNotice()}`,[user.id]);
      return;
    }
    const selected = id(form.get("notification"));
    if (!selected) invalid("Không tìm thấy thông báo.");
    const read = action === "notification-read";
    const { rowCount } = await client.query(`UPDATE notifications n SET read_at=CASE WHEN $3 THEN COALESCE(read_at,now()) ELSE NULL END
      WHERE n.id=$1 AND n.recipient_id=$2 AND ${visibleNotice()}`,[selected,user.id,read]);
    if (!rowCount) invalid("Không tìm thấy thông báo.");
  });
  return moduleView("notifications",form.get("module"));
}

"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import AdminDialog from "./admin-dialog";

export default function NotificationItem({id, title, metadata, body, documentUrl, proposalUrl, taskUrl, workspace}) {
  const router = useRouter();
  const updating = useRef(false);

  async function markRead() {
    if (updating.current) return;
    updating.current = true;
    try {
      const response = await fetch("/api/action/notification-read", {
        method: "POST",
        body: new URLSearchParams({notification:id,module:workspace}), keepalive:true,
        redirect: "manual"
      });
      if (response.type === "opaqueredirect") router.refresh();
    } catch {
      // The manual read action is still available if the connection fails.
    } finally {
      updating.current = false;
    }
  }

  return <li className="unread">
    <strong>{title}</strong>
    <small>{metadata}</small>
    <div className="actions notice-item-actions">
      {documentUrl || proposalUrl || taskUrl ? <a className="button secondary compact" href={documentUrl || proposalUrl || taskUrl} target="_blank" rel="noopener"
        onClick={() => void markRead()} onAuxClick={event => { if (event.button === 1) void markRead(); }}>
          {taskUrl ? "Mở công việc" : proposalUrl ? "Mở tờ trình" : "Mở tài liệu"}</a> :
        <AdminDialog label="Xem thông báo" title={title} context={metadata} onClose={markRead}><p>{body}</p></AdminDialog>}
      <form method="post" action="/api/action/notification-read">
        <input type="hidden" name="notification" value={id} />
        <input type="hidden" name="module" value={workspace} />
        <button className="compact">Đánh dấu đã đọc</button>
      </form>
    </div>
  </li>;
}

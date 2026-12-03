"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";

export default function NotificationItem({id, read, title, metadata, body, documentUrl}) {
  const router = useRouter();
  const updating = useRef(false);

  async function markRead() {
    if (read || updating.current) return;
    updating.current = true;
    try {
      const response = await fetch("/api/action/notification-read", {
        method: "POST",
        body: new URLSearchParams({notification:id}),
        redirect: "manual"
      });
      if (response.type === "opaqueredirect") router.refresh();
    } catch {
      // The manual read action is still available if the connection fails.
    } finally {
      updating.current = false;
    }
  }

  return <li className={read ? "" : "unread"}>
    <details onToggle={event => { if (event.currentTarget.open) void markRead(); }}>
      <summary><strong>{title}</strong>{!read && <span className="unread-label">Chưa đọc</span>}</summary>
      <p>{body}</p>
    </details>
    <small>{metadata}</small>
    <div className="actions notice-item-actions">
      {documentUrl && <a className="button secondary compact" href={documentUrl} target="_blank" rel="noopener"
        onClick={() => void markRead()} onAuxClick={event => { if (event.button === 1) void markRead(); }}>Mở tài liệu</a>}
      <form method="post" action={read ? "/api/action/notification-unread" : "/api/action/notification-read"}>
        <input type="hidden" name="notification" value={id} />
        <button className="compact">{read ? "Đánh dấu chưa đọc" : "Đánh dấu đã đọc"}</button>
      </form>
    </div>
  </li>;
}

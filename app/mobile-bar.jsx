"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const items = [
  { key:"notifications", label:"Thông báo", url:"/?view=notifications", path:"M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10z M10 22h4" },
  { key:"account", label:"Tài khoản", url:"/?view=account", path:"M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-1a8 6 0 0 1 16 0v1" }
];
const upload = { key:"upload", label:"Tải lên", url:"/?view=upload", path:"M4 15v5h16v-5 M12 16V4m-4 4 4-4 4 4" };
const proposals = { key:"proposals", label:"Tờ trình", url:"/to-trinh", path:"M5 3h10l4 4v14H5z M8 13l3 3 5-6" };
const work = { key:"work-tasks", label:"Công việc", url:"/giao-viec", path:"M5 4h14v16H5z M8 12l3 3 5-6" };

export default function MobileBar({active,initialCount,showUpload,libraryUrl,showProposals,showWorkTasks,portalUrl,notificationsUrl,accountUrl}) {
  const [count,setCount] = useState(initialCount);
  useEffect(() => setCount(initialCount),[initialCount]);
  useEffect(() => {
    const stop = new AbortController();
    const refresh = async () => {
      if (document.hidden || window.innerWidth > 760) return;
      try {
        const response = await fetch("/api/notifications/unread",{signal:stop.signal,cache:"no-store"});
        if (response.ok && !stop.signal.aborted) setCount((await response.json()).count);
      } catch {}
    };
    const timer = setInterval(refresh,30000);
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("focus",refresh);
    return () => {
      stop.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("focus",refresh);
    };
  },[]);
  return <nav aria-label="Điều hướng điện thoại" className="mobile-bar">
    {[
      ...(portalUrl ? [{key:"modules",label:"Trang tổng",url:portalUrl,path:"M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"}] : []),
      ...(libraryUrl ? [{key:"library",label:"Thư viện",url:libraryUrl,path:"M4 3h16v18H4z M8 7h8m-8 4h8m-8 4h5"}] : []),
      ...(showUpload ? [upload] : []),
      ...(showProposals ? [proposals] : []),
      ...(showWorkTasks ? [work] : []),
      {...items[0],url:notificationsUrl},
      {...items[1],url:accountUrl}
    ].map(item => <Link key={item.key} href={item.url} prefetch={false}
      aria-current={active === item.key ? "page" : undefined}
      aria-label={item.key === "notifications" && count ? `Thông báo, ${count} chưa đọc` : undefined}>
      <span className="mobile-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={item.path} /></svg>
        {item.key === "notifications" && count > 0 && <span className="notification-count" aria-hidden="true">{count > 99 ? "99+" : count}</span>}
      </span>
      <span>{item.label}</span>
    </Link>)}
  </nav>;
}

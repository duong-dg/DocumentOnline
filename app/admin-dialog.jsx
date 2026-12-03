"use client";

import { useId, useRef } from "react";

export default function AdminDialog({ label, title = label, primary = false, context, children, onClose }) {
  const dialog = useRef(null);
  const heading = useId();

  return <>
    <button type="button" className={primary ? "primary" : "compact"} aria-haspopup="dialog"
      aria-label={context ? label + " · " + context : undefined} onClick={() => dialog.current.showModal()}>{label}</button>
    <dialog ref={dialog} aria-labelledby={heading} className="admin-dialog card" onClose={onClose}>
      <header className="admin-dialog-header">
        <div><h2 id={heading}>{title}</h2>{context && <p className="muted">{context}</p>}</div>
        <button className="compact" type="button" onClick={() => dialog.current.close()}>Đóng</button>
      </header>
      <div className="admin-dialog-content">{children}</div>
    </dialog>
  </>;
}

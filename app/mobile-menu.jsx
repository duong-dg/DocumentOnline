"use client";

import { useRef } from "react";

export default function MobileMenu({ children }) {
  const menu = useRef(null);
  const trigger = useRef(null);
  return <details ref={menu} className="mobile-menu" onKeyDown={event => {
    if (event.key === "Escape" && menu.current.open) {
      menu.current.open = false;
      trigger.current.focus();
    }
  }}>
    <summary ref={trigger}><span aria-hidden="true">☰</span> Menu</summary>
    <div className="mobile-panel" onClick={event => {
      if (event.target.closest("a")) menu.current.open = false;
    }}>{children}</div>
  </details>;
}

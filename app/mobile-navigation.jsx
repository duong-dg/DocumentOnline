"use client";

import { useEffect, useRef, useState } from "react";

export default function MobileNavigation({children}) {
  const [open,setOpen] = useState(false);
  const anchor = useRef(null);
  const button = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!anchor.current?.contains(event.target)) setOpen(false); };
    const escape = event => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return () => {
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("keydown",escape);
    };
  },[open]);

  return <div ref={anchor} className="top-menu">
    <button ref={button} type="button" className="menu-trigger" aria-expanded={open} aria-controls="mobile-navigation"
      onClick={() => setOpen(value => !value)}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d={open ? "m6 6 12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"} />
      </svg> Menu
    </button>
    <div id="mobile-navigation" className="mobile-navigation-panel" hidden={!open}
      onClick={event => { if (event.target.closest("a[href]")) setOpen(false); }}>{children}</div>
  </div>;
}

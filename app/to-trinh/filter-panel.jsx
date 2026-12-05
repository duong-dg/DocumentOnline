"use client";

import { useEffect, useRef } from "react";

export default function ProposalFilterPanel({children,activeCount=0,show=false}) {
  const panel = useRef(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 761px)");
    const sync = () => { panel.current.open = desktop.matches || show; };
    sync();
    desktop.addEventListener("change",sync);
    return () => desktop.removeEventListener("change",sync);
  },[show]);

  return <details ref={panel} className="proposal-filter-panel" open={show || undefined}>
    <summary>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7"
        strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 17h16M9 4v6m6 4v6" /></svg>
      Bộ lọc{activeCount > 0 && <span className="proposal-tab-count">{activeCount}</span>}
    </summary>
    {children}
  </details>;
}

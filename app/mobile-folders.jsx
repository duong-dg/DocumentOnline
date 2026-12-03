"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export default function MobileFolders({folders,active,search}) {
  const [cursor,setCursor] = useState(active || null);
  const menu = useRef(null);
  const close = () => { if (menu.current) menu.current.open = false; };
  const locations = new Map(folders.map(folder => [folder.id,folder]));
  const selected = locations.get(active);
  const current = locations.get(cursor);
  const here = current?.id || null;
  const children = folders.filter(folder => folder.parent_id === here);
  const hasChildren = new Set(folders.map(folder => folder.parent_id));
  const href = id => {
    const params = new URLSearchParams();
    if (id) params.set("folder",id);
    if (search) params.set("q",search);
    return params.size ? "/?" + params : "/";
  };

  return <details ref={menu} className="card mobile-folders" onToggle={event => {
    if (!event.currentTarget.open) setCursor(active || null);
  }}>
    <summary><span className="mobile-folder-label"><small>Thư mục</small><strong>{selected?.path || "Tất cả tài liệu"}</strong></span>
      <span className="mobile-folder-chevron" aria-hidden="true" /></summary>
    <div className="mobile-folder-panel">
      {current && <nav className="folder-breadcrumbs" aria-label="Đường dẫn thư mục">
        <button type="button" onClick={() => setCursor(null)}>Tất cả</button>
        {current.ancestors.map(id => locations.get(id)).filter(Boolean).map(folder =>
          <span key={folder.id}><span aria-hidden="true">›</span>{folder.id === current.id ?
            <strong aria-current="location">{folder.name}</strong> :
            <button type="button" onClick={() => setCursor(folder.id)}>{folder.name}</button>}
          </span>)}
      </nav>}
      <ul>
        {children.map(folder => <li key={folder.id}>{hasChildren.has(folder.id) ?
          <button type="button" onClick={() => setCursor(folder.id)}>{folder.name}<span aria-hidden="true">›</span></button> :
          <Link href={href(folder.id)} prefetch={false} onClick={close}>{folder.name}<span aria-hidden="true">›</span></Link>}</li>)}
      </ul>
      <Link className="button mobile-folder-apply" href={href(here)} prefetch={false} onClick={close}>
        {here ? "Xem tài liệu trong thư mục này" : "Xem tất cả tài liệu"}
      </Link>
    </div>
  </details>;
}

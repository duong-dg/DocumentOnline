"use client";

import { useEffect, useRef, useState } from "react";

export default function PdfPreview({url,name}) {
  const [open,setOpen] = useState(false);
  const panel = useRef(null);
  useEffect(()=>setOpen(panel.current.open),[]);
  const preview = url + "?preview=pdf";
  return <details ref={panel} className="proposal-pdf-preview" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Xem PDF</summary>
    <a href={preview} target="_blank" rel="noopener">Mở trong tab mới</a>
    {open && <iframe title={"Xem PDF " + name} src={preview} />}
  </details>;
}

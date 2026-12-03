"use client";

import { useEffect, useState } from "react";

export default function ResetForm() {
  const [token,setToken]=useState(null);
  useEffect(() => {
    const read = () => setToken(/^[0-9a-f]{64}$/.test(window.location.hash.slice(1)) ? window.location.hash.slice(1) : "");
    read();
    window.addEventListener("hashchange",read);
    return () => window.removeEventListener("hashchange",read);
  },[]);
  return <form className="stack login-form" method="post" action="/api/action/reset-password">
    <input type="hidden" name="token" value={token || ""} />
    {token === "" && <p className="message error" role="alert">Mở lại đường dẫn trong email hoặc yêu cầu liên kết mới.</p>}
    <label>Mật khẩu mới<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    <label>Nhập lại mật khẩu<input name="repeat" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    <button className="primary" disabled={!token}>Lưu mật khẩu</button>
  </form>;
}

import Link from "next/link";
import { action, Shell } from "./ui";
import ResetForm from "./reset-form";

export function RecoveryPage({reset,sent}) {
  return <Shell title={reset ? "Đặt lại mật khẩu" : "Quên mật khẩu"}>
    {reset ? <ResetForm /> : <>{sent && <p className="message success" role="status">Nếu email khớp với tài khoản, hệ thống sẽ gửi liên kết đặt lại mật khẩu.</p>}
      <form className="stack login-form" method="post" action={action("forgot-password")}>
        <label>Email công ty<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
        <button className="primary">Gửi liên kết</button>
      </form></>}
    <p className="return-to-login"><Link href="/">Về trang đăng nhập</Link></p>
  </Shell>;
}

import { notFound, redirect } from "next/navigation";
import { action, day, Login, Shell } from "./ui";
import { adminPages } from "./admin";
import { documentAdminPages } from "./document-admin";
import DocumentWorkspace from "./document-workspace";
import { Account, Notifications, Tasks } from "./inbox";
import { RecoveryPage } from "./recovery";
import { smtpEnabled, smtpSettings } from "../lib/smtp.mjs";
import { proposalReturnPath, secure } from "../lib/auth.mjs";
import { canUpload, viewer } from "../lib/current";
import ModulePortal from "./module-portal";
import { canUseModule, documentViews, homePath, portalPath, userModules, workspaceModule } from "../lib/modules.mjs";
import { releasePolicy } from "../lib/release-policy.mjs";
import { releaseLicense } from "../lib/release-license.mjs";

export const dynamic = "force-dynamic";
const titles = { upload:"Tải tài liệu lên", people:"Nhân viên", departments:"Phòng ban", "job-titles":"Chức vụ", groups:"Nhóm quyền", folders:"Thư mục",
  access:"Phân quyền tài liệu", trash:"Thùng rác", audit:"Nhật ký hoạt động", branding:"Cài đặt thương hiệu", smtp:"Email SMTP" };
const scalar = value => typeof value === "string" ? value : "";

export default async function Page({ searchParams }) {
  const [user, parameters] = await Promise.all([viewer(), searchParams]);
  const view = scalar(parameters.view);
  const returnTo = proposalReturnPath(parameters.next);
  if ((view === "forgot" || view === "reset") && secure()) {
    return <RecoveryPage reset={view === "reset"} sent={parameters.sent === "1"} />;
  }
  if (!user) return <Login error={parameters.error === "login"} reset={parameters.reset === "1"} returnTo={returnTo}
    canRecover={secure() && smtpEnabled() && Boolean(await smtpSettings())} />;
  if (user.must_change_password) return <Shell title="Đổi mật khẩu tạm">
    {parameters.error === "password" && <p className="message error">Hai mật khẩu phải khớp và khác mật khẩu tạm.</p>}
    <form className="stack login-form" method="post" action={action("password-change")}>
      {returnTo && <input type="hidden" name="next" value={returnTo} />}
      <label>Mật khẩu mới<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <label>Nhập lại mật khẩu<input name="repeat" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <button className="primary">Lưu mật khẩu</button>
    </form></Shell>;
  const landing = homePath(user);
  if (returnTo && canUseModule(user,"proposals")) redirect(returnTo);
  const moduleEntry = !view && !parameters.folder && !parameters.q && parameters.module !== "documents";
  if (view === "modules" || (moduleEntry && landing === portalPath)) {
    if (userModules(user).length === 1) redirect(landing);
    return <Shell user={user} title="Trang chủ" active="modules" workspace="portal"><ModulePortal user={user} /></Shell>;
  }
  const workspace = workspaceModule(parameters.module,user);
  if (view === "license") {
    if (!releasePolicy || user.role !== "admin") notFound();
    const license = releaseLicense();
    const moduleNames = {documents:"Thư viện tài liệu",proposals:"Tờ trình",tasks:"Giao việc"};
    return <Shell user={user} title="Giấy phép" active="license" workspace={workspace}>
      <section className="card form-card stack">
        <h2>{license ? "Giấy phép hợp lệ" : "Chưa có giấy phép hợp lệ"}</h2>
        <p>Mã bản cài · {process.env.DOCUMENT_INSTALLATION_ID || "Chưa cấu hình"}</p>
        <p>Gói đã cài · {releasePolicy.modules.map(name=>moduleNames[name]).join(", ")}</p>
        {license ? <>
          <p>Khách hàng · {license.customer}</p>
          <p>Phân hệ được cấp · {license.modules.map(name=>moduleNames[name]).join(", ")}</p>
          <p>Hết hạn · {license.expiresAt ? day(license.expiresAt) : "Không giới hạn thời hạn"}</p>
        </> : <p>Đặt file giấy phép do đơn vị cung cấp vào cấu hình triển khai, rồi tạo lại container app.</p>}
      </section>
    </Shell>;
  }
  if (view === "notifications") return <Shell user={user} title="Thông báo" active={view} workspace={workspace}><Notifications user={user} parameters={parameters} workspace={workspace} /></Shell>;
  if (view === "tasks") {
    if (workspace === "portal") redirect(portalPath);
    return <Shell user={user} title="Menu" active={view} workspace={workspace}><Tasks user={user} workspace={workspace} /></Shell>;
  }
  if (view === "account") return <Shell user={user} title="Tài khoản" active={view} workspace={workspace}><Account user={user} parameters={parameters} workspace={workspace} /></Shell>;
  if (documentViews.has(view) && !canUseModule(user,"documents")) notFound();
  const pages = {...adminPages,...documentAdminPages};
  if ((user.role === "admin" && Object.hasOwn(pages, view)) || (view === "folders" && canUpload(user))) {
    return <Shell user={user} title={titles[view]} active={view} workspace={documentViews.has(view) ? "documents" : workspace}>{await pages[view](user,parameters,workspace)}</Shell>;
  }
  if (!canUseModule(user,"documents") || (moduleEntry && (landing === "/to-trinh" || landing === "/giao-viec"))) {
    redirect(landing);
  }
  return <DocumentWorkspace user={user} parameters={parameters} view={view} />;
}

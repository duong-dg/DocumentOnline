import { action, Avatar, Checks, day, Options, roleLabel } from "./ui";
import { rows } from "../lib/current";
import { branding } from "../lib/branding.mjs";
import { readBatch } from "../lib/employees.mjs";
import LogoInput from "./logo-input";
import { smtpEnabled, smtpSettings } from "../lib/smtp.mjs";
import { secure } from "../lib/auth.mjs";
import { departmentPaths } from "../lib/departments.mjs";
import AdminDialog from "./admin-dialog";
import { AdminAction,AdminTable,DeleteCatalog,departmentOptions,field,groupsOptions,RoleSelect } from "./admin-components";
import { moduleEnabled, moduleView } from "../lib/modules.mjs";
import { proposalCode, proposalReviewers, proposalSearchId } from "../lib/proposal-admin.mjs";

async function people(user, params, workspace) {
  const [employees, departments, groups, titles] = await Promise.all([
    rows(`${departmentPaths} SELECT e.id, e.username, e.display_name, e.job_title, e.role, e.active, e.department_id, e.email, e.can_edit_profile,e.can_review_proposals,
      e.can_cancel_after_approval,e.allow_documents,e.allow_proposals,e.allow_tasks,e.can_assign_tasks,md5(e.avatar) AS avatar_version,d.path AS department,
      ARRAY(SELECT group_id FROM group_members WHERE employee_id=e.id) AS groups
      FROM employees e LEFT JOIN department_paths d ON d.id=e.department_id WHERE e.deleted_at IS NULL ORDER BY e.username`),
    departmentOptions(), groupsOptions(), rows("SELECT name AS id,name FROM job_titles ORDER BY name")
  ]);
  const token = typeof params.batch === "string" ? params.batch : "";
  const batch = await readBatch(user,token);
  const notice = params.removed === "1" ? "Đã xóa tài khoản." : params.avatar === "saved" ? "Đã lưu ảnh đại diện." :
    params.saved === "permissions" ? "Đã lưu phân quyền." : null;
  return <>{notice && <p className="message success" role="status">{notice}</p>}
    <section className="card admin-tools">
      <div className="admin-toolbar">
        <h2>Nhập và xuất Excel</h2>
        <div className="actions">
          <a className="button secondary" href={moduleView("job-titles",workspace)}>Danh mục chức vụ</a>
          <AdminDialog label="Tạo tài khoản" primary>
            <form action={action("employee")} method="post" className="stack">
              <label>Tên đăng nhập<input name="username" required maxLength={40} autoComplete="off" /></label>{field("display", "Họ tên")}
              <Options name="job_title" label="Chức vụ" blank="Chưa gán" data={titles} />
              <label>Email<input name="email" type="email" maxLength={254} /></label>
              <label>Mật khẩu ban đầu<input type="password" name="password" minLength={12} maxLength={128} required autoComplete="new-password" /></label>
              <Options name="department" label="Phòng ban" blank="Chưa gán" data={departments} />
              <RoleSelect allowAdmin />
              <button className="primary">Tạo tài khoản</button>
            </form>
          </AdminDialog>
        </div>
      </div>
      <form className="admin-excel" action={action("employee-preview")} method="post" encType="multipart/form-data">
        <label>Tệp Excel<input name="file" type="file" accept=".xlsx" required aria-describedby="excel-help" /></label>
        <button>Xem trước</button>
        <a className="button secondary" href="/api/employees/template">Tải mẫu Excel</a>
        <a className="button secondary" href="/api/employees/list">Xuất danh sách</a>
      </form>
      <p id="excel-help" className="muted admin-excel-help">Tối đa 100 nhân viên mỗi tệp. Email và chức vụ có thể để trống.</p>
      {batch && <><ul>{batch.rows.map(row => <li key={row.index}>Dòng {row.index} · {row.username || "—"}{row.jobTitle && ` · ${row.jobTitle}`}
        {" · "}{row.error || (batch.completed ? "Đã tạo" : "Hợp lệ")}</li>)}</ul>
        {batch.completed ? <a className="button secondary" href={"/api/employees/result?batch=" + token}>Xuất kết quả</a> :
          batch.rows.some(row => !row.error) && <form method="post" action={action("employee-import")} className="stack">
            <input type="hidden" name="batch" value={token} /><p className="muted">Mật khẩu tạm hiển thị một lần sau khi tạo.</p><button className="primary">Tạo các tài khoản hợp lệ</button>
          </form>}</>}
    </section>
    <AdminTable title="Nhân viên" columns={["Họ tên","Tên đăng nhập","Email","Phòng ban","Vai trò","Trạng thái","Thao tác"]}
      empty={employees.length ? null : "Chưa có nhân viên."}>
      {employees.map(employee => <tr key={employee.id}>
        <td><div className="admin-person"><Avatar user={employee} /><div><strong>{employee.display_name}</strong>
          {employee.job_title && <small className="employee-job-title">{employee.job_title}</small>}</div></div></td>
        <td>{employee.username}</td><td>{employee.email || "—"}</td><td>{employee.department || "—"}</td>
        <td>{roleLabel(employee.role)}</td><td>{employee.active ? "Hoạt động" : "Đã khóa"}</td>
        <td><div className="admin-row-actions">
          <AdminDialog label="Phân quyền" context={employee.display_name}>
            <form action={action("employee-permissions")} method="post" className="stack">
              <input type="hidden" name="employee" value={employee.id} />
              {employee.role === "admin" || !moduleEnabled("documents") ? <p>Vai trò · {roleLabel(employee.role)}</p> : <RoleSelect initial={employee.role} />}
              <Options name="department" label="Phòng ban" blank="Chưa gán" data={departments} initial={employee.department_id} />
              {moduleEnabled("documents") && <Checks label="Nhóm quyền" name="group" values={groups} enabled={employee.groups} />}
              <label className="permission"><input type="checkbox" name="can_edit_profile" defaultChecked={employee.can_edit_profile} /> Cho phép tự đổi tên hiển thị</label>
              {employee.role !== "admin" && <fieldset className="check-set">
                <legend>Quyền vào phân hệ</legend><input type="hidden" name="module_access_policy" value="1" />
                {moduleEnabled("documents") && <label className="permission"><input type="checkbox" name="allow_documents" defaultChecked={employee.allow_documents} /> Thư viện tài liệu</label>}
                {moduleEnabled("proposals") && <label className="permission"><input type="checkbox" name="allow_proposals" defaultChecked={employee.allow_proposals} /> Tờ trình</label>}
                {moduleEnabled("tasks") && <>
                  <input type="hidden" name="task_access_policy" value="1" />
                  <label className="permission"><input type="checkbox" name="allow_tasks" defaultChecked={employee.allow_tasks} /> Giao việc</label>
                  <label className="permission"><input type="checkbox" name="can_assign_tasks" defaultChecked={employee.can_assign_tasks} /> Cho phép giao việc cho người khác</label>
                </>}
              </fieldset>}
              {moduleEnabled("proposals") && employee.role !== "admin" && <>
                <input type="hidden" name="proposal_review_policy" value="1" />
                <label className="permission"><input type="checkbox" name="can_review_proposals" defaultChecked={employee.can_review_proposals} /> Cho phép duyệt tờ trình</label>
              </>}
              {moduleEnabled("proposals") && <>
                <input type="hidden" name="proposal_cancel_policy" value="1" />
                <label className="permission"><input type="checkbox" name="can_cancel_after_approval" defaultChecked={employee.can_cancel_after_approval} />
                  Cho phép hủy tờ trình của mình sau khi đã có cấp duyệt</label>
              </>}
              <button className="primary">Lưu phân quyền</button>
            </form>
          </AdminDialog>
          <AdminDialog label="Sửa" title="Sửa tài khoản" context={employee.display_name}>
            <form action={action("employee-update")} method="post" className="stack">
              <input type="hidden" name="employee" value={employee.id} />
              <label>Họ tên hiển thị<input name="display_name" defaultValue={employee.display_name} required maxLength={120} /></label>
              <Options name="job_title" label="Chức vụ" blank="Chưa gán" data={titles} initial={employee.job_title} />
              <label>Email<input name="email" type="email" defaultValue={employee.email || ""} maxLength={254} /></label>
              {employee.role !== "admin" && <><label>Mật khẩu mới<input name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" /></label>
                <label className="permission"><input type="checkbox" name="active" defaultChecked={employee.active} />Cho phép đăng nhập</label></>}
              <button>Lưu tài khoản</button>
            </form>
            <AdminAction title="Thay ảnh đại diện"><form className="stack" method="post" action={action("avatar")} encType="multipart/form-data">
              <input type="hidden" name="employee" value={employee.id} /><Avatar user={employee} />
              <LogoInput name="avatar" label="Ảnh đại diện" />
              {employee.avatar_version && <label className="permission"><input type="checkbox" name="remove" /> Gỡ ảnh</label>}
              <button>Lưu ảnh</button>
            </form></AdminAction>
            {employee.role !== "admin" && <details className="danger-box"><summary>Xóa tài khoản</summary>
              <form className="stack notice-form" method="post" action={action("employee-delete")}>
                <input type="hidden" name="employee" value={employee.id} />
                <label><input type="checkbox" name="confirmed" required /> Xác nhận xóa tài khoản này</label>
                <button className="danger">Xóa tài khoản</button>
              </form></details>}
          </AdminDialog>
        </div></td>
      </tr>)}
    </AdminTable>
  </>;
}

async function jobTitles() {
  const titles = await rows(`SELECT t.id,t.name,(SELECT count(*)::int FROM employees e WHERE e.job_title=t.name) AS used
    FROM job_titles t ORDER BY t.name`);
  const create = <AdminDialog label="Tạo chức vụ" primary>
    <form className="stack" action={action("job-title")} method="post">
      {field("name","Tên chức vụ")}<button className="primary">Tạo chức vụ</button>
    </form>
  </AdminDialog>;
  return <AdminTable title="Danh mục chức vụ" columns={["Chức vụ","Số tài khoản","Thao tác"]}
    toolbar={create} empty={!titles.length ? "Chưa có chức vụ." : null}>
    {titles.map(title=><tr key={title.id}><td><strong>{title.name}</strong></td><td>{title.used}</td><td>
      <AdminDialog label="Sửa" title="Sửa chức vụ" context={title.name}>
        <form className="stack" action={action("job-title")} method="post">
          <input type="hidden" name="job_title_id" value={title.id} />
          <label>Tên chức vụ<input name="name" maxLength={120} defaultValue={title.name} required /></label>
          <button className="primary">Lưu chức vụ</button>
        </form>
        <DeleteCatalog kind="job_titles" record={title.id} label="chức vụ"
          blocked={title.used > 0 ? "Chức vụ đang được gán cho tài khoản." : undefined} />
      </AdminDialog>
    </td></tr>)}
  </AdminTable>;
}

async function departments() {
  const proposals = moduleEnabled("proposals");
  const tasks = moduleEnabled("tasks");
  const [entries,reviewers,workLeads] = await Promise.all([rows(`${departmentPaths} SELECT d.*,base.proposal_reviewer_id,base.work_lead_id,
    EXISTS(SELECT 1 FROM employees e WHERE e.department_id=d.id) AS used,
    EXISTS(SELECT 1 FROM folder_department_access a WHERE a.department_id=d.id
      UNION ALL SELECT 1 FROM document_department_access a WHERE a.department_id=d.id) AS granted
    FROM department_paths d JOIN departments base ON base.id=d.id ORDER BY d.path`), proposals ? proposalReviewers() : [],
    tasks ? rows(`SELECT e.id,concat_ws(' · ',e.display_name,e.username,e.job_title) AS name
      FROM employees e WHERE employee_module_access(e.id,'tasks') ORDER BY e.display_name,e.id`) : []]);
  const reviewLead = department => proposals && <Options name="proposal_reviewer_id" label="Người duyệt tờ trình của phòng ban"
    blank="Theo phòng ban cấp trên" initial={department?.proposal_reviewer_id} data={reviewers} />;
  const workLead = department => tasks && <Options name="work_lead_id" label="Người nhận việc của phòng ban"
    blank="Chưa cấu hình" initial={department?.work_lead_id} data={workLeads} />;
  const children = new Map();
  for (const department of entries) {
    const peers = children.get(department.parent_id) || [];
    peers.push(department);
    children.set(department.parent_id,peers);
  }
  const options = entries.map(department => ({id:department.id,name:department.path}));
  function branch(parent) {
    const nodes = children.get(parent);
    if (!nodes) return null;
    return <ul className="department-tree">{nodes.map(department => <li key={department.id}><details className="department-edit">
      <summary>{department.name}</summary>
      <AdminDialog label="Sửa" title="Sửa phòng ban" context={department.name}>
        <form className="stack" action={action("department")} method="post">
          <input type="hidden" name="department" value={department.id} />
          <label>Tên phòng ban<input name="name" required maxLength={120} defaultValue={department.name} /></label>
          <Options name="parent" label="Cấp trên" blank="Cấp ngoài cùng" initial={department.parent_id}
            data={entries.filter(item => !item.ancestors.includes(department.id)).map(item => ({id:item.id,name:item.path}))} />
          {reviewLead(department)}
          {workLead(department)}
          <button>Lưu phòng ban</button>
        </form>
        <DeleteCatalog kind="departments" record={department.id} label="phòng ban" visible blocked={children.has(department.id) ? "Chuyển hoặc xóa các cấp dưới trước." :
          department.used ? "Gỡ hoặc chuyển nhân viên trước khi xóa." : department.granted && "Gỡ quyền đã cấp cho phòng ban trước khi xóa."} />
      </AdminDialog>
    </details>{branch(department.id)}</li>)}</ul>;
  }
  return <section className="card admin-tools">
    <header className="admin-toolbar"><h2>Cơ cấu tổ chức</h2>
      <AdminDialog label="Tạo phòng ban" primary>
        <form className="stack" action={action("department")} method="post">{field("name","Tên phòng ban")}
          <Options name="parent" label="Cấp trên" blank="Cấp ngoài cùng" data={options} />
          {reviewLead(null)}
          {workLead(null)}
          <button className="primary">Tạo phòng ban</button>
        </form>
      </AdminDialog>
    </header>
    {entries.length ? branch(null) : <p className="muted">Chưa có phòng ban.</p>}
  </section>;
}

const events = {
  login:"Đăng nhập", logout:"Đăng xuất", upload:"Tải lên", version:"Thêm phiên bản", preview:"Xem PDF", download:"Tải xuống",
  folder_rename:"Đổi tên thư mục", folder_create:"Tạo thư mục", department_create:"Tạo phòng ban", department_update:"Cập nhật phòng ban", employee_create:"Tạo tài khoản",
  job_title_create:"Tạo chức vụ", job_title_update:"Sửa chức vụ", job_title_delete:"Xóa chức vụ",
  employee_update:"Cập nhật tài khoản", employee_permissions:"Cập nhật quyền tài khoản", group_members:"Đổi thành viên nhóm", group_create:"Tạo nhóm", folder_permissions:"Cấp quyền thư mục",
  document_permissions:"Cấp quyền tài liệu", trash:"Đưa vào thùng rác", restore:"Khôi phục",
  employee_import:"Nhập nhân viên", branding_update:"Đổi thương hiệu", password_change:"Đổi mật khẩu tạm",
  notification_send:"Gửi thông báo", folder_delete:"Xóa thư mục", group_delete:"Xóa nhóm quyền", department_delete:"Xóa phòng ban", document_move:"Chuyển thư mục",
  profile_update:"Cập nhật hồ sơ", avatar_update:"Đổi ảnh đại diện", employee_delete:"Xóa tài khoản", smtp_update:"Cập nhật SMTP", password_reset:"Đặt lại mật khẩu",
  proposal_template_create:"Tạo mẫu tờ trình", proposal_template_update:"Cập nhật mẫu tờ trình", proposal_template_copy:"Sao chép mẫu tờ trình",
  proposal_report_export:"Xuất báo cáo tờ trình",
  proposal_attachment_download:"Tải tệp tờ trình"
};
async function audit(user,params,workspace) {
  const search = typeof params.proposal === "string" ? params.proposal.trim().slice(0,30) : "";
  const proposal = proposalSearchId(search);
  const onlyDownloads = params.scope === "proposal-download";
  const invalidCode = Boolean(search && !proposal);
  const recent = invalidCode ? [] : await rows(`SELECT a.id,a.action,a.document_id,a.proposal_id,a.proposal_attachment_id,
    a.occurred_at,host(a.client_ip) AS ip,e.username FROM audit_events a LEFT JOIN employees e ON e.id=a.actor_id
    WHERE (NOT $1::boolean OR a.action='proposal_attachment_download')
      AND ($2::bigint IS NULL OR a.proposal_id=$2)
    ORDER BY a.occurred_at DESC,a.id DESC LIMIT 100`,[onlyDownloads || Boolean(proposal),proposal]);
  return <>
    {moduleEnabled("proposals") && <section className="card admin-tools">
      <form className="filters" method="get" action="/">
        <input type="hidden" name="view" value="audit" />
        <input type="hidden" name="module" value={workspace} />
        <select name="scope" aria-label="Loại hoạt động" defaultValue={onlyDownloads ? "proposal-download" : ""}>
          <option value="">Tất cả hoạt động</option><option value="proposal-download">Tải tệp tờ trình</option>
        </select>
        <label className="search-input"><span className="sr-only">Mã tờ trình</span>
          <input name="proposal" type="search" placeholder="Mã tờ trình, ví dụ TT-000123" maxLength={30} defaultValue={search} />
        </label>
        <button>Lọc</button>
        {(search || onlyDownloads) && <a className="reset" href={moduleView("audit",workspace)}>Xóa bộ lọc</a>}
      </form>
      {invalidCode && <p className="message error" role="alert">Mã tờ trình chưa đúng định dạng.</p>}
    </section>}
    <AdminTable title={onlyDownloads || proposal ? "Lượt tải tệp tờ trình gần đây" : "Hoạt động gần đây"}
    columns={["Thời gian","Người dùng","Thao tác","IP đăng nhập","Hồ sơ"]}
    toolbar={<a className="button secondary compact" href={action("login")} target="_blank" rel="noopener">Kiểm tra IP</a>}
    empty={recent.length ? null : "Chưa có hoạt động phù hợp."}>{recent.map(event => <tr key={event.id}>
      <td>{day(event.occurred_at)}</td><td>{event.username || "—"}</td><td>{events[event.action] || event.action}</td><td>{event.ip || "—"}</td>
      <td>{event.proposal_id ? <>{proposalCode(event.proposal_id)} · Tệp #{event.proposal_attachment_id}</> : event.document_id || "—"}</td>
    </tr>)}</AdminTable>
  </>;
}
async function brandSettings(user,params) {
  const brand = await branding();
  return <section className="card admin-tools">{params.saved === "1" && <p className="message success">Đã lưu thương hiệu.</p>}
    <div className="admin-toolbar"><div className="admin-person">
        {brand.logo && <img src={brand.logo} className="brand-image" alt="Logo hiện tại" referrerPolicy="no-referrer" />}
        <h2>{brand.name}</h2>
      </div>
    <AdminDialog label="Chỉnh thương hiệu" primary>
    <form className="stack" action={action("branding")} method="post" encType="multipart/form-data">
      <label>Tên hiển thị<input name="name" required maxLength={100} defaultValue={brand.name} /></label>
      <LogoInput />
      <label className="permission"><input type="checkbox" name="remove" /> Dùng lại logo cấu hình hoặc biểu tượng mặc định</label>
      <button className="primary">Lưu thương hiệu</button>
    </form></AdminDialog></div></section>;
}
async function smtpPage(user,params) {
  if (!smtpEnabled() || !secure()) return <section className="card form-card">
    <p>Cần cấu hình khóa SMTP_ENCRYPTION_KEY trên máy chủ và truy cập qua HTTPS để bật email đặt lại mật khẩu.</p></section>;
  const settings = await smtpSettings();
  const messages = { saved:"Đã lưu cấu hình SMTP.", verified:"Kết nối và xác thực SMTP thành công.",
    invalid:"Kiểm tra cấu hình. Cần mật khẩu khi thiết lập lần đầu hoặc đổi máy chủ, cổng, tài khoản.",
    "verify-error":"Không kết nối hoặc xác thực được. Kiểm tra máy chủ, TLS và mật khẩu SMTP." };
  return <section className="card admin-tools">
    {Object.hasOwn(messages,params.status) && <p className={`message ${["saved","verified"].includes(params.status) ? "success" : "error"}`} role="status">{messages[params.status]}</p>}
    <div className="admin-toolbar"><div><h2>Máy chủ gửi email</h2>
      <p className="muted">{settings ? `${settings.host} · ${settings.sender}` : "Chưa cấu hình SMTP."}</p></div>
    <AdminDialog label="Cấu hình SMTP" primary>
    <form className="stack" action={action("smtp-save")} method="post">
      <label>Máy chủ SMTP<input name="host" placeholder="smtp.example.com" defaultValue={settings?.host} maxLength={253} required /></label>
      <label>Cổng bảo mật<select name="port" defaultValue={settings?.port || 587}><option value="587">587 · STARTTLS</option><option value="465">465 · TLS</option></select></label>
      <label>Email gửi<input name="sender" type="email" defaultValue={settings?.sender} required maxLength={254} /></label>
      <label>Tài khoản SMTP<input name="username" defaultValue={settings?.username} required maxLength={254} /></label>
      <label>Mật khẩu hoặc app password<input name="password" type="password" autoComplete="new-password" required={!settings} maxLength={1024} /></label>
      <button className="primary">Lưu SMTP</button>
    </form>
    {settings && <form method="post" action={action("smtp-verify")} className="notice-form"><button>Kiểm tra kết nối</button></form>}
    </AdminDialog></div>
  </section>;
}
export const adminPages = { people, departments, "job-titles":jobTitles, audit, branding:brandSettings, smtp:smtpPage };

import { action, Avatar, Checks, day, Options, Permissions, roleLabel } from "./ui";
import { rows } from "../lib/current";
import { branding } from "../lib/branding.mjs";
import { readBatch } from "../lib/employees.mjs";
import { folderOptions, folderPaths } from "../lib/folders.mjs";
import LogoInput from "./logo-input";
import { smtpEnabled, smtpSettings } from "../lib/smtp.mjs";
import { secure } from "../lib/auth.mjs";
import { departmentPaths } from "../lib/departments.mjs";
import MemberPicker from "./member-picker";

const employeeOptions = () => rows("SELECT id, display_name || ' · ' || username AS name FROM employees WHERE active ORDER BY display_name");
const groupsOptions = () => rows("SELECT id,name FROM access_groups ORDER BY name");
const departmentOptions = () => rows(`${departmentPaths} SELECT id,path AS name FROM department_paths ORDER BY path`);
const field = (name, label) => <label>{label}<input name={name} required maxLength={120} /></label>;
const smallForm = (route, name, label, button) => <form method="post" action={action(route)} className="stack">
  {field(name, label)}<button className="primary">{button}</button></form>;

function AdminAction({title, children, open, card=false}) {
  return <details className={card ? "card form-card admin-action" : "admin-action"} open={open || undefined}>
    <summary>{title}</summary><div className="admin-action-body">{children}</div>
  </details>;
}

function DeleteCatalog({kind,record,label,blocked,visible=false}) {
  if (blocked) return <div>{visible && <button className="danger compact" type="button" disabled>Xóa {label}</button>}
    <p className="muted">{blocked}</p></div>;
  return <details className={visible ? "catalog-delete" : "danger-box"}><summary className={visible ? "button danger compact" : undefined}>Xóa {label}</summary>
    <form action={action("catalog-delete")} method="post" className="stack notice-form">
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="record" value={record} />
      <label><input type="checkbox" name="confirmed" required /> Xác nhận xóa {label} này</label><button className="danger">Xóa</button>
    </form></details>;
}

async function people(user, params) {
  const [employees, departments] = await Promise.all([
    rows(`${departmentPaths} SELECT e.id, e.username, e.display_name, e.role, e.active, e.department_id, e.email, e.can_edit_profile, md5(e.avatar) AS avatar_version, d.path AS department
      FROM employees e LEFT JOIN department_paths d ON d.id=e.department_id WHERE e.deleted_at IS NULL ORDER BY e.username`),
    rows(`${departmentPaths} SELECT id,path AS name FROM department_paths ORDER BY path`)
  ]);
  const token = typeof params.batch === "string" ? params.batch : "";
  const batch = await readBatch(user,token);
  return <>{(params.removed === "1" || params.avatar === "saved") && <p className="message success" role="status">{params.removed === "1" ? "Đã xóa tài khoản." : "Đã lưu ảnh đại diện."}</p>}
    <div className="settings"><AdminAction card title="Nhập và xuất Excel" open={Boolean(batch)}>
    <div className="actions"><a className="button secondary" href="/api/employees/template">Tải mẫu Excel</a>
    <a className="button secondary" href="/api/employees/list">Xuất danh sách</a></div>
    <form className="stack inline-form" action={action("employee-preview")} method="post" encType="multipart/form-data">
      <label>Tệp Excel<input name="file" type="file" accept=".xlsx" required /></label><button>Xem trước</button>
    </form><p className="muted">Tối đa 100 nhân viên mỗi tệp. Email có thể để trống.</p>
    {batch && <><ul>{batch.rows.map(row => <li key={row.index}>Dòng {row.index} · {row.username || "—"} · {row.error || (batch.completed ? "Đã tạo" : "Hợp lệ")}</li>)}</ul>
      {batch.completed ? <a className="button secondary" href={"/api/employees/result?batch=" + token}>Xuất kết quả</a> :
        batch.rows.some(row => !row.error) && <form method="post" action={action("employee-import")} className="stack">
          <input type="hidden" name="batch" value={token} /><p className="muted">Mật khẩu tạm hiển thị một lần sau khi tạo.</p><button className="primary">Tạo các tài khoản hợp lệ</button>
        </form>}</>}
    </AdminAction><AdminAction card title="Tạo tài khoản">
    <form action={action("employee")} method="post" className="stack">
      <label>Tên đăng nhập<input name="username" required maxLength={40} autoComplete="off" /></label>{field("display", "Họ tên")}
      <label>Email<input name="email" type="email" maxLength={254} /></label>
      <label>Mật khẩu ban đầu<input type="password" name="password" minLength={12} maxLength={128} required autoComplete="new-password" /></label>
      <Options name="department" label="Phòng ban" blank="Chưa gán" data={departments} />
      <label>Vai trò<select name="role"><option value="employee">Nhân viên</option><option value="uploader">Người tải lên</option><option value="admin">Quản trị viên</option></select></label>
      <button className="primary">Tạo tài khoản</button>
    </form></AdminAction></div>
    <section className="card form-card"><h2>Nhân viên</h2><div className="admin-list">{employees.map(employee => <details key={employee.id}>
      <summary>{employee.display_name} · {employee.username}</summary><div><p>{roleLabel(employee.role)} · {employee.department || "Chưa gán phòng ban"} · {employee.active ? "Hoạt động" : "Đã khóa"}</p>{employee.email && <p>{employee.email}</p>}</div>
      <AdminAction title="Sửa thông tin và quyền"><form action={action("employee-update")} method="post" className="stack">
        <input type="hidden" name="employee" value={employee.id} />
        <input type="hidden" name="profile_policy" value="1" />
        <label>Họ tên hiển thị<input name="display_name" defaultValue={employee.display_name} required maxLength={120} /></label>
        <label className="permission"><input type="checkbox" name="can_edit_profile" defaultChecked={employee.can_edit_profile} /> Cho phép tự đổi tên hiển thị</label>
        <Options name="department" label="Phòng ban" blank="Chưa gán" data={departments} initial={employee.department_id} />
        <label>Email<input name="email" type="email" defaultValue={employee.email || ""} maxLength={254} /></label>
        {employee.role !== "admin" && <><label>Mật khẩu mới<input name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" /></label>
        <label className="permission"><input type="checkbox" name="active" defaultChecked={employee.active} />Cho phép đăng nhập</label></>}
        <button>Lưu tài khoản</button>
      </form></AdminAction>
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
    </details>)}</div></section></>;
}

async function departments() {
  const entries = await rows(`${departmentPaths} SELECT d.*,EXISTS(SELECT 1 FROM employees e WHERE e.department_id=d.id) AS used,
    EXISTS(SELECT 1 FROM folder_department_access a WHERE a.department_id=d.id
      UNION ALL SELECT 1 FROM document_department_access a WHERE a.department_id=d.id) AS granted
    FROM department_paths d ORDER BY d.path`);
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
      <AdminAction title="Sửa">
        <form className="stack inline-form" action={action("department")} method="post">
          <input type="hidden" name="department" value={department.id} />
          <label>Tên phòng ban<input name="name" required maxLength={120} defaultValue={department.name} /></label>
          <Options name="parent" label="Cấp trên" blank="Cấp ngoài cùng" initial={department.parent_id}
            data={entries.filter(item => !item.ancestors.includes(department.id)).map(item => ({id:item.id,name:item.path}))} />
          <button>Lưu phòng ban</button>
        </form>
        <DeleteCatalog kind="departments" record={department.id} label="phòng ban" visible blocked={children.has(department.id) ? "Chuyển hoặc xóa các cấp dưới trước." :
          department.used ? "Gỡ hoặc chuyển nhân viên trước khi xóa." : department.granted && "Gỡ quyền đã cấp cho phòng ban trước khi xóa."} />
      </AdminAction>
    </details>{branch(department.id)}</li>)}</ul>;
  }
  return <><AdminAction card title="Tạo phòng ban">
    <form className="stack" action={action("department")} method="post">{field("name","Tên phòng ban")}
      <Options name="parent" label="Cấp trên" blank="Cấp ngoài cùng" data={options} />
      <button className="primary">Tạo phòng ban</button>
    </form></AdminAction><section className="card form-card"><h2>Cơ cấu tổ chức</h2>
      {entries.length ? branch(null) : <p className="muted">Chưa có phòng ban.</p>}
    </section></>;
}

async function groups() {
  const [available, employees, departments] = await Promise.all([
    rows(`SELECT g.id,g.name,ARRAY(SELECT employee_id FROM group_members m WHERE m.group_id=g.id) AS employees,
      EXISTS(SELECT 1 FROM document_group_access a WHERE a.group_id=g.id UNION ALL SELECT 1 FROM folder_group_access a WHERE a.group_id=g.id) AS granted
      FROM access_groups g ORDER BY g.name`), rows(`${departmentPaths} SELECT e.id,e.display_name || ' · ' || e.username AS name,e.role,
        e.active,p.ancestors,p.path FROM employees e LEFT JOIN department_paths p ON p.id=e.department_id
        WHERE e.deleted_at IS NULL ORDER BY e.display_name,e.id`),
    rows(`${departmentPaths} SELECT id,path AS name FROM department_paths ORDER BY path`)]);
  return <><AdminAction card title="Tạo nhóm quyền">{smallForm("group","name","Tên nhóm","Tạo nhóm")}</AdminAction>
    <section className="card form-card"><h2>Thành viên nhóm</h2><div className="admin-list">{available.map(group => <details key={group.id}>
      <summary>{group.name}</summary><AdminAction title="Chỉnh thành viên"><form action={action("group")} method="post" className="stack">
        <input type="hidden" name="group" value={group.id} /><MemberPicker employees={employees} departments={departments} enabled={group.employees} />
        <button>Lưu thành viên</button>
      </form></AdminAction><DeleteCatalog kind="groups" record={group.id} label="nhóm quyền" blocked={(group.employees.length > 0 || group.granted) && "Gỡ thành viên và quyền được cấp trước khi xóa."} />
      </details>)}</div>{!available.length && <p className="muted">Chưa có nhóm quyền.</p>}</section></>;
}

async function folders() {
  const [available, people, groups, departments] = await Promise.all([
    rows(`${folderPaths} SELECT f.id,f.name,f.path,base.all_active, ARRAY(SELECT employee_id FROM folder_access a WHERE a.folder_id=f.id) AS employees,
      ARRAY(SELECT group_id FROM folder_group_access a WHERE a.folder_id=f.id) AS groups,
      ARRAY(SELECT department_id FROM folder_department_access a WHERE a.folder_id=f.id) AS departments,
      EXISTS(SELECT 1 FROM documents d WHERE d.folder_id=f.id) AS has_documents,
      EXISTS(SELECT 1 FROM folders child WHERE child.parent_id=f.id) AS has_children
      FROM folder_paths f JOIN folders base ON base.id=f.id ORDER BY f.path`),
    employeeOptions(), groupsOptions(), departmentOptions()]);
  return <><AdminAction card title="Tạo thư mục">
    <form action={action("folder")} method="post" className="stack">{field("name","Tên thư mục")}
      <Options name="parent" label="Thư mục cha" blank="Cấp ngoài cùng" data={available.map(folder => ({id:folder.id,name:folder.path}))} />
      <button className="primary">Tạo thư mục</button>
    </form></AdminAction>
    <section className="card form-card"><h2>Quyền và tên thư mục</h2><div className="admin-list">{available.map(folder => <details key={folder.id}>
      <summary>{folder.path}</summary><AdminAction title="Đổi tên thư mục"><form className="inline-form" action={action("folder")} method="post">
        <input type="hidden" name="folder" value={folder.id} /><label>Tên thư mục<input name="name" defaultValue={folder.name} required maxLength={120} /></label><button>Đổi tên</button>
      </form></AdminAction><AdminAction title="Cấp quyền xem"><Permissions kind="folder" target={folder} people={people} groups={groups} departments={departments} /></AdminAction>
      <DeleteCatalog kind="folders" record={folder.id} label="thư mục" blocked={folder.has_children ? "Xóa các thư mục con trước." :
        (folder.has_documents || folder.employees.length > 0 || folder.groups.length > 0 || folder.departments.length > 0) && "Dời tài liệu ra khỏi thư mục và gỡ quyền trước khi xóa."} />
      </details>)}</div>
      {!available.length && <p className="muted">Chưa có thư mục.</p>}</section></>;
}

function MoveDocument({document,folders,trash}) {
  return <form action={action("document-move")} method="post" className="inline-form">
    <input type="hidden" name="document" value={document.id} />{trash && <input type="hidden" name="from" value="trash" />}
    <Options label="Thư mục" name="folder" blank="Không phân thư mục" data={folders} initial={document.folder_id} />
    <button>Lưu vị trí</button>
  </form>;
}

async function access(user) {
  const [documents, people, groups, folders, departments] = await Promise.all([
    rows(`SELECT d.id,d.folder_id,d.all_active, CASE WHEN can_view_document($1,d.id) THEN title END AS title,
      ARRAY(SELECT employee_id FROM document_access a WHERE a.document_id=d.id) AS employees,
      ARRAY(SELECT group_id FROM document_group_access a WHERE a.document_id=d.id) AS groups,
      ARRAY(SELECT department_id FROM document_department_access a WHERE a.document_id=d.id) AS departments
      FROM documents d WHERE trashed_at IS NULL ORDER BY id DESC`, [user.id]), employeeOptions(), groupsOptions(), folderOptions(), departmentOptions()]);
  return <section className="card form-card"><p className="muted">Quyền cấp cho tài liệu và quyền từ thư mục cùng có hiệu lực.</p>
    {!documents.length && <p className="muted">Chưa có tài liệu.</p>}
    <div className="admin-list">{documents.map(doc => <details key={doc.id}><summary>{doc.title || "Hồ sơ #" + doc.id}</summary>
      <AdminAction title="Chuyển thư mục"><MoveDocument document={doc} folders={folders} /></AdminAction>
      <AdminAction title="Cấp quyền xem"><Permissions kind="document" target={doc} people={people} groups={groups} departments={departments} /></AdminAction>
      <form action={action("trash")} method="post"><input type="hidden" name="document" value={doc.id} /><button className="danger">Đưa vào thùng rác</button></form>
    </details>)}</div></section>;
}

async function trash() {
  const [documents,folders] = await Promise.all([rows("SELECT id,folder_id,trashed_at FROM documents WHERE trashed_at IS NOT NULL ORDER BY trashed_at DESC"),folderOptions()]);
  return <section className="card form-card">{documents.length ? <div className="admin-list">{documents.map(doc => <details key={doc.id}><summary>Hồ sơ #{doc.id} · {day(doc.trashed_at)}</summary>
    <form className="inline-form" action={action("trash")} method="post">
    <input type="hidden" name="document" value={doc.id} /><input type="hidden" name="restore" value="1" />
    <button>Khôi phục</button></form><AdminAction title="Chuyển thư mục"><MoveDocument document={doc} folders={folders} trash /></AdminAction></details>)}</div> : <p>Thùng rác trống.</p>}</section>;
}

const events = {
  login:"Đăng nhập", logout:"Đăng xuất", upload:"Tải lên", version:"Thêm phiên bản", preview:"Xem PDF", download:"Tải xuống",
  folder_rename:"Đổi tên thư mục", folder_create:"Tạo thư mục", department_create:"Tạo phòng ban", department_update:"Cập nhật phòng ban", employee_create:"Tạo tài khoản",
  employee_update:"Cập nhật tài khoản", group_members:"Đổi thành viên nhóm", group_create:"Tạo nhóm", folder_permissions:"Cấp quyền thư mục",
  document_permissions:"Cấp quyền tài liệu", trash:"Đưa vào thùng rác", restore:"Khôi phục",
  employee_import:"Nhập nhân viên", branding_update:"Đổi thương hiệu", password_change:"Đổi mật khẩu tạm",
  notification_send:"Gửi thông báo", folder_delete:"Xóa thư mục", group_delete:"Xóa nhóm quyền", department_delete:"Xóa phòng ban", document_move:"Chuyển thư mục",
  profile_update:"Cập nhật hồ sơ", avatar_update:"Đổi ảnh đại diện", employee_delete:"Xóa tài khoản", smtp_update:"Cập nhật SMTP", password_reset:"Đặt lại mật khẩu"
};
async function audit() {
  const recent = await rows(`SELECT a.id, a.action, a.document_id, a.occurred_at, host(a.client_ip) AS ip, e.username FROM audit_events a
    LEFT JOIN employees e ON e.id=a.actor_id ORDER BY a.occurred_at DESC, a.id DESC LIMIT 100`);
  return <section className="card table-scroll"><table><thead><tr><th scope="col">Thời gian</th><th scope="col">Người dùng</th>
    <th scope="col">Thao tác</th><th scope="col">IP đăng nhập</th><th scope="col">Hồ sơ</th></tr></thead><tbody>{recent.map(event => <tr key={event.id}>
      <td>{day(event.occurred_at)}</td><td>{event.username || "—"}</td><td>{events[event.action] || event.action}</td><td>{event.ip || "—"}</td><td>{event.document_id || "—"}</td>
    </tr>)}</tbody></table></section>;
}
async function brandSettings(user,params) {
  const brand = await branding();
  return <section className="card form-card">{params.saved === "1" && <p className="message success">Đã lưu thương hiệu.</p>}
    <div className="actions">
      {brand.logo && <img src={brand.logo} className="brand-image" alt="Logo hiện tại" referrerPolicy="no-referrer" />}
      <h2>{brand.name}</h2>
    </div>
    <AdminAction title="Chỉnh thương hiệu">
    <form className="stack" action={action("branding")} method="post" encType="multipart/form-data">
      <label>Tên hiển thị<input name="name" required maxLength={100} defaultValue={brand.name} /></label>
      <LogoInput />
      <label className="permission"><input type="checkbox" name="remove" /> Dùng lại logo cấu hình hoặc biểu tượng mặc định</label>
      <button className="primary">Lưu thương hiệu</button>
    </form></AdminAction></section>;
}
async function smtpPage(user,params) {
  if (!smtpEnabled() || !secure()) return <section className="card form-card">
    <p>Cần cấu hình khóa SMTP_ENCRYPTION_KEY trên máy chủ và truy cập qua HTTPS để bật email đặt lại mật khẩu.</p></section>;
  const settings = await smtpSettings();
  const messages = { saved:"Đã lưu cấu hình SMTP.", verified:"Kết nối và xác thực SMTP thành công.",
    invalid:"Kiểm tra cấu hình. Cần mật khẩu khi thiết lập lần đầu hoặc đổi máy chủ, cổng, tài khoản.",
    "verify-error":"Không kết nối hoặc xác thực được. Kiểm tra máy chủ, TLS và mật khẩu SMTP." };
  return <section className="card form-card"><h2>Máy chủ gửi email</h2>
    {Object.hasOwn(messages,params.status) && <p className={`message ${["saved","verified"].includes(params.status) ? "success" : "error"}`} role="status">{messages[params.status]}</p>}
    <p className="muted">{settings ? `${settings.host} · ${settings.sender}` : "Chưa cấu hình SMTP."}</p>
    <AdminAction title="Cấu hình SMTP" open={params.status === "invalid"}>
    <form className="stack" action={action("smtp-save")} method="post">
      <label>Máy chủ SMTP<input name="host" placeholder="smtp.example.com" defaultValue={settings?.host} maxLength={253} required /></label>
      <label>Cổng bảo mật<select name="port" defaultValue={settings?.port || 587}><option value="587">587 · STARTTLS</option><option value="465">465 · TLS</option></select></label>
      <label>Email gửi<input name="sender" type="email" defaultValue={settings?.sender} required maxLength={254} /></label>
      <label>Tài khoản SMTP<input name="username" defaultValue={settings?.username} required maxLength={254} /></label>
      <label>Mật khẩu hoặc app password<input name="password" type="password" autoComplete="new-password" required={!settings} maxLength={1024} /></label>
      <button className="primary">Lưu SMTP</button>
    </form>
    {settings && <form method="post" action={action("smtp-verify")} className="notice-form"><button>Kiểm tra kết nối</button></form>}
    </AdminAction>
  </section>;
}
export const adminPages = { people, departments, groups, folders, access, trash, audit, branding:brandSettings, smtp:smtpPage };

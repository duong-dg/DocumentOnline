import { action, Avatar, Checks, day, Options, Permissions, roleLabel } from "./ui";
import { rows } from "../lib/current";
import { branding } from "../lib/branding.mjs";
import { readBatch } from "../lib/employees.mjs";
import { folderOptions, folderPaths, uploadFolders } from "../lib/folders.mjs";
import LogoInput from "./logo-input";
import { smtpEnabled, smtpSettings } from "../lib/smtp.mjs";
import { secure } from "../lib/auth.mjs";
import { departmentPaths } from "../lib/departments.mjs";
import MemberPicker from "./member-picker";
import AdminDialog from "./admin-dialog";
import { moduleEnabled } from "../lib/modules.mjs";
import { proposalCode, proposalReviewers, proposalSearchId } from "../lib/proposals.mjs";

const employeeOptions = () => rows("SELECT id, display_name || ' · ' || username AS name FROM employees WHERE active ORDER BY display_name");
const groupsOptions = () => rows("SELECT id,name FROM access_groups ORDER BY name");
const departmentOptions = () => rows(`${departmentPaths} SELECT id,path AS name FROM department_paths ORDER BY path`);
const field = (name, label) => <label>{label}<input name={name} required maxLength={120} /></label>;
const smallForm = (route, name, label, button) => <form method="post" action={action(route)} className="stack">
  {field(name, label)}<button className="primary">{button}</button></form>;

function AdminAction({title, children}) {
  return <details className="admin-action">
    <summary>{title}</summary><div className="admin-action-body">{children}</div>
  </details>;
}

function AdminTable({title, columns, children, empty, toolbar, className=""}) {
  return <section className={`card admin-table ${className}`}>
    <header className="admin-toolbar"><h2>{title}</h2>{toolbar}</header>
    {empty ? <p className="empty muted">{empty}</p> : <div className="table-scroll"><table aria-label={title}>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table></div>}
  </section>;
}

function RoleSelect({initial="employee", allowAdmin=false}) {
  return <label>Vai trò<select name="role" defaultValue={initial}>
    {["employee","uploader",...(allowAdmin ? ["admin"] : [])].map(role => <option key={role} value={role}>{roleLabel(role)}</option>)}
  </select></label>;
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
  const [employees, departments, groups] = await Promise.all([
    rows(`${departmentPaths} SELECT e.id, e.username, e.display_name, e.role, e.active, e.department_id, e.email, e.can_edit_profile,e.can_review_proposals,
      e.can_cancel_after_approval,e.allow_documents,e.allow_proposals,md5(e.avatar) AS avatar_version,d.path AS department,
      ARRAY(SELECT group_id FROM group_members WHERE employee_id=e.id) AS groups
      FROM employees e LEFT JOIN department_paths d ON d.id=e.department_id WHERE e.deleted_at IS NULL ORDER BY e.username`),
    departmentOptions(), groupsOptions()
  ]);
  const token = typeof params.batch === "string" ? params.batch : "";
  const batch = await readBatch(user,token);
  const notice = params.removed === "1" ? "Đã xóa tài khoản." : params.avatar === "saved" ? "Đã lưu ảnh đại diện." :
    params.saved === "permissions" ? "Đã lưu phân quyền." : null;
  return <>{notice && <p className="message success" role="status">{notice}</p>}
    <section className="card admin-tools">
      <div className="admin-toolbar">
        <h2>Nhập và xuất Excel</h2>
        <AdminDialog label="Tạo tài khoản" primary>
          <form action={action("employee")} method="post" className="stack">
            <label>Tên đăng nhập<input name="username" required maxLength={40} autoComplete="off" /></label>{field("display", "Họ tên")}
            <label>Email<input name="email" type="email" maxLength={254} /></label>
            <label>Mật khẩu ban đầu<input type="password" name="password" minLength={12} maxLength={128} required autoComplete="new-password" /></label>
            <Options name="department" label="Phòng ban" blank="Chưa gán" data={departments} />
            <RoleSelect allowAdmin />
            <button className="primary">Tạo tài khoản</button>
          </form>
        </AdminDialog>
      </div>
      <form className="admin-excel" action={action("employee-preview")} method="post" encType="multipart/form-data">
        <label>Tệp Excel<input name="file" type="file" accept=".xlsx" required aria-describedby="excel-help" /></label>
        <button>Xem trước</button>
        <a className="button secondary" href="/api/employees/template">Tải mẫu Excel</a>
        <a className="button secondary" href="/api/employees/list">Xuất danh sách</a>
      </form>
      <p id="excel-help" className="muted admin-excel-help">Tối đa 100 nhân viên mỗi tệp. Email có thể để trống.</p>
      {batch && <><ul>{batch.rows.map(row => <li key={row.index}>Dòng {row.index} · {row.username || "—"} · {row.error || (batch.completed ? "Đã tạo" : "Hợp lệ")}</li>)}</ul>
        {batch.completed ? <a className="button secondary" href={"/api/employees/result?batch=" + token}>Xuất kết quả</a> :
          batch.rows.some(row => !row.error) && <form method="post" action={action("employee-import")} className="stack">
            <input type="hidden" name="batch" value={token} /><p className="muted">Mật khẩu tạm hiển thị một lần sau khi tạo.</p><button className="primary">Tạo các tài khoản hợp lệ</button>
          </form>}</>}
    </section>
    <AdminTable title="Nhân viên" columns={["Họ tên","Tên đăng nhập","Email","Phòng ban","Vai trò","Trạng thái","Thao tác"]}
      empty={employees.length ? null : "Chưa có nhân viên."}>
      {employees.map(employee => <tr key={employee.id}>
        <td><div className="admin-person"><Avatar user={employee} /><strong>{employee.display_name}</strong></div></td>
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

async function departments() {
  const proposals = moduleEnabled("proposals");
  const [entries,reviewers] = await Promise.all([rows(`${departmentPaths} SELECT d.*,base.proposal_reviewer_id,EXISTS(SELECT 1 FROM employees e WHERE e.department_id=d.id) AS used,
    EXISTS(SELECT 1 FROM folder_department_access a WHERE a.department_id=d.id
      UNION ALL SELECT 1 FROM document_department_access a WHERE a.department_id=d.id) AS granted
    FROM department_paths d JOIN departments base ON base.id=d.id ORDER BY d.path`), proposals ? proposalReviewers() : []]);
  const reviewLead = department => proposals && <Options name="proposal_reviewer_id" label="Người duyệt tờ trình của phòng ban"
    blank="Theo phòng ban cấp trên" initial={department?.proposal_reviewer_id} data={reviewers} />;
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
          <button className="primary">Tạo phòng ban</button>
        </form>
      </AdminDialog>
    </header>
    {entries.length ? branch(null) : <p className="muted">Chưa có phòng ban.</p>}
  </section>;
}

async function groups() {
  const [available, employees, departments] = await Promise.all([
    rows(`SELECT g.id,g.name,ARRAY(SELECT employee_id FROM group_members m WHERE m.group_id=g.id) AS employees,
      EXISTS(SELECT 1 FROM document_group_access a WHERE a.group_id=g.id UNION ALL SELECT 1 FROM folder_group_access a WHERE a.group_id=g.id) AS granted
      FROM access_groups g ORDER BY g.name`), rows(`${departmentPaths} SELECT e.id,e.display_name || ' · ' || e.username AS name,e.role,
        e.active,p.ancestors,p.path FROM employees e LEFT JOIN department_paths p ON p.id=e.department_id
        WHERE e.deleted_at IS NULL ORDER BY e.display_name,e.id`),
    rows(`${departmentPaths} SELECT id,path AS name FROM department_paths ORDER BY path`)]);
  return <AdminTable title="Thành viên nhóm" columns={["Nhóm quyền","Số thành viên","Thao tác"]} empty={available.length ? null : "Chưa có nhóm quyền."}
    toolbar={<AdminDialog label="Tạo nhóm quyền" primary>{smallForm("group","name","Tên nhóm","Tạo nhóm")}</AdminDialog>}>
    {available.map(group => <tr key={group.id}><td>{group.name}</td><td>{group.employees.length}</td>
      <td><AdminDialog label="Chỉnh thành viên" context={group.name}>
        <form action={action("group")} method="post" className="stack">
          <input type="hidden" name="group" value={group.id} /><MemberPicker employees={employees} departments={departments} enabled={group.employees} />
          <button>Lưu thành viên</button>
        </form>
        <DeleteCatalog kind="groups" record={group.id} label="nhóm quyền" blocked={(group.employees.length > 0 || group.granted) && "Gỡ thành viên và quyền được cấp trước khi xóa."} />
      </AdminDialog></td>
    </tr>)}
  </AdminTable>;
}

function CreateFolder({parents, admin}) {
  return <AdminDialog label="Tạo thư mục" primary>
    <form action={action("folder")} method="post" className="stack">{field("name","Tên thư mục")}
      <Options name="parent" label="Thư mục cha" blank={admin ? "Cấp ngoài cùng" : "Chọn thư mục cha"}
        data={parents.filter(folder => folder.depth < 8)} required={!admin} />
      <button className="primary">Tạo thư mục</button>
    </form>
  </AdminDialog>;
}

async function folders(user) {
  if (user.role !== "admin") {
    const available = await uploadFolders(user);
    return <AdminTable title="Thư mục có thể sử dụng" columns={["Đường dẫn thư mục","Quyền từ thư mục cha"]}
      empty={available.length ? null : "Chưa có thư mục được cấp quyền sử dụng."}
      toolbar={available.some(folder => folder.depth < 8) && <CreateFolder parents={available} />}>
      {available.map(folder => <tr key={folder.id}><td>{folder.name}</td><td>{folder.inherit_parent_permissions ? "Có" : "—"}</td></tr>)}
    </AdminTable>;
  }
  const [available, people, groups, departments] = await Promise.all([
    rows(`${folderPaths} SELECT f.id,f.name,f.path,f.parent_id,cardinality(f.ancestors) AS depth,base.all_active,base.inherit_parent_permissions,
      ARRAY(SELECT employee_id FROM folder_access a WHERE a.folder_id=f.id) AS employees,
      ARRAY(SELECT group_id FROM folder_group_access a WHERE a.folder_id=f.id) AS groups,
      ARRAY(SELECT department_id FROM folder_department_access a WHERE a.folder_id=f.id) AS departments,
      EXISTS(SELECT 1 FROM documents d WHERE d.folder_id=f.id) AS has_documents,
      EXISTS(SELECT 1 FROM folders child WHERE child.parent_id=f.id) AS has_children
      FROM folder_paths f JOIN folders base ON base.id=f.id ORDER BY f.path`),
    employeeOptions(), groupsOptions(), departmentOptions()]);
  return <AdminTable title="Quyền và tên thư mục" columns={["Đường dẫn thư mục","Thao tác"]} empty={available.length ? null : "Chưa có thư mục."}
    toolbar={<CreateFolder parents={available.map(folder => ({...folder,name:folder.path}))} admin />}>
    {available.map(folder => <tr key={folder.id}><td>{folder.path}</td><td>
      <AdminDialog label="Quản lý" title="Quản lý thư mục" context={folder.path}>
        <AdminAction title="Cấp quyền xem">
          <Permissions kind="folder" target={folder} people={people} groups={groups} departments={departments} />
        </AdminAction>
        <AdminAction title="Đổi tên thư mục">
          <form className="stack" action={action("folder")} method="post">
            <input type="hidden" name="folder" value={folder.id} /><label>Tên thư mục<input name="name" defaultValue={folder.name} required maxLength={120} /></label><button>Đổi tên</button>
          </form>
        </AdminAction>
        <DeleteCatalog kind="folders" record={folder.id} label="thư mục" blocked={folder.has_children ? "Xóa các thư mục con trước." :
          (folder.has_documents || folder.employees.length > 0 || folder.groups.length > 0 || folder.departments.length > 0) && "Dời tài liệu ra khỏi thư mục và gỡ quyền trước khi xóa."} />
      </AdminDialog>
    </td></tr>)}
  </AdminTable>;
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
  const folderNames = new Map(folders.map(folder => [folder.id,folder.name]));
  return <AdminTable className="access-table" title="Quyền xem tài liệu" columns={["Tài liệu","Thư mục","Thao tác"]} empty={documents.length ? null : "Chưa có tài liệu."}
    toolbar={<p className="muted">Quyền cấp cho tài liệu và quyền từ thư mục cùng có hiệu lực.</p>}>
    {documents.map(doc => {
      const label = doc.title || "Hồ sơ #" + doc.id;
      return <tr key={doc.id}><td>{label}</td><td>{folderNames.get(doc.folder_id) || "—"}</td><td>
        <AdminDialog label="Quản lý" title="Quản lý tài liệu" context={label}>
          <AdminAction title="Cấp quyền xem">
            <Permissions kind="document" target={doc} people={people} groups={groups} departments={departments} />
          </AdminAction>
          <AdminAction title="Chuyển thư mục">
            <MoveDocument document={doc} folders={folders} />
          </AdminAction>
          <form className="notice-form" action={action("trash")} method="post">
            <input type="hidden" name="document" value={doc.id} /><button className="danger">Đưa vào thùng rác</button>
          </form>
        </AdminDialog>
      </td></tr>;
    })}
  </AdminTable>;
}

async function trash() {
  const [documents,folders] = await Promise.all([rows("SELECT id,folder_id,trashed_at FROM documents WHERE trashed_at IS NOT NULL ORDER BY trashed_at DESC"),folderOptions()]);
  return <AdminTable title="Tài liệu đã xóa" columns={["Hồ sơ","Ngày đưa vào thùng rác","Thao tác"]} empty={documents.length ? null : "Thùng rác trống."}>
    {documents.map(doc => <tr key={doc.id}><td>Hồ sơ #{doc.id}</td><td>{day(doc.trashed_at)}</td>
      <td><AdminDialog label="Quản lý" title="Khôi phục tài liệu" context={"Hồ sơ #" + doc.id}>
        <AdminAction title="Chuyển thư mục"><MoveDocument document={doc} folders={folders} trash /></AdminAction>
        <form className="notice-form" action={action("trash")} method="post">
          <input type="hidden" name="document" value={doc.id} /><input type="hidden" name="restore" value="1" />
          <button className="primary">Khôi phục</button>
        </form>
      </AdminDialog></td></tr>)}
  </AdminTable>;
}

const events = {
  login:"Đăng nhập", logout:"Đăng xuất", upload:"Tải lên", version:"Thêm phiên bản", preview:"Xem PDF", download:"Tải xuống",
  folder_rename:"Đổi tên thư mục", folder_create:"Tạo thư mục", department_create:"Tạo phòng ban", department_update:"Cập nhật phòng ban", employee_create:"Tạo tài khoản",
  employee_update:"Cập nhật tài khoản", employee_permissions:"Cập nhật quyền tài khoản", group_members:"Đổi thành viên nhóm", group_create:"Tạo nhóm", folder_permissions:"Cấp quyền thư mục",
  document_permissions:"Cấp quyền tài liệu", trash:"Đưa vào thùng rác", restore:"Khôi phục",
  employee_import:"Nhập nhân viên", branding_update:"Đổi thương hiệu", password_change:"Đổi mật khẩu tạm",
  notification_send:"Gửi thông báo", folder_delete:"Xóa thư mục", group_delete:"Xóa nhóm quyền", department_delete:"Xóa phòng ban", document_move:"Chuyển thư mục",
  profile_update:"Cập nhật hồ sơ", avatar_update:"Đổi ảnh đại diện", employee_delete:"Xóa tài khoản", smtp_update:"Cập nhật SMTP", password_reset:"Đặt lại mật khẩu",
  proposal_template_create:"Tạo mẫu tờ trình", proposal_template_update:"Cập nhật mẫu tờ trình", proposal_template_copy:"Sao chép mẫu tờ trình",
  proposal_report_export:"Xuất báo cáo tờ trình",
  proposal_attachment_download:"Tải tệp tờ trình"
};
async function audit(user,params) {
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
        <select name="scope" aria-label="Loại hoạt động" defaultValue={onlyDownloads ? "proposal-download" : ""}>
          <option value="">Tất cả hoạt động</option><option value="proposal-download">Tải tệp tờ trình</option>
        </select>
        <label className="search-input"><span className="sr-only">Mã tờ trình</span>
          <input name="proposal" type="search" placeholder="Mã tờ trình, ví dụ TT-000123" maxLength={30} defaultValue={search} />
        </label>
        <button>Lọc</button>
        {(search || onlyDownloads) && <a className="reset" href="/?view=audit">Xóa bộ lọc</a>}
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
export const adminPages = { people, departments, groups, folders, access, trash, audit, branding:brandSettings, smtp:smtpPage };

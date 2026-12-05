import { action,day,Options,Permissions } from "./ui";
import { rows } from "../lib/current";
import { folderOptions,folderPaths,uploadFolders } from "../lib/folders.mjs";
import { departmentPaths } from "../lib/departments.mjs";
import AdminDialog from "./admin-dialog";
import MemberPicker from "./member-picker";
import { AdminAction,AdminTable,DeleteCatalog,departmentOptions,field,groupsOptions } from "./admin-components";

const employeeOptions = () => rows("SELECT id, display_name || ' · ' || username AS name FROM employees WHERE active ORDER BY display_name");
const smallForm = (route, name, label, button) => <form method="post" action={action(route)} className="stack">
  {field(name, label)}<button className="primary">{button}</button></form>;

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


export const documentAdminPages = {groups,folders,access,trash};

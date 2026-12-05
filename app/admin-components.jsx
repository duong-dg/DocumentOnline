import { action, roleLabel } from "./ui";
import { rows } from "../lib/current";
import { departmentPaths } from "../lib/departments.mjs";

export const groupsOptions = () => rows("SELECT id,name FROM access_groups ORDER BY name");
export const departmentOptions = () => rows(`${departmentPaths} SELECT id,path AS name FROM department_paths ORDER BY path`);
export const field = (name, label) => <label>{label}<input name={name} required maxLength={120} /></label>;

export function AdminAction({title, children}) {
  return <details className="admin-action">
    <summary>{title}</summary><div className="admin-action-body">{children}</div>
  </details>;
}

export function AdminTable({title, columns, children, empty, toolbar, className=""}) {
  return <section className={`card admin-table ${className}`}>
    <header className="admin-toolbar"><h2>{title}</h2>{toolbar}</header>
    {empty ? <p className="empty muted">{empty}</p> : <div className="table-scroll"><table aria-label={title}>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table></div>}
  </section>;
}

export function RoleSelect({initial="employee", allowAdmin=false}) {
  return <label>Vai trò<select name="role" defaultValue={initial}>
    {["employee","uploader",...(allowAdmin ? ["admin"] : [])].map(role => <option key={role} value={role}>{roleLabel(role)}</option>)}
  </select></label>;
}

export function DeleteCatalog({kind,record,label,blocked,visible=false}) {
  if (blocked) return <div>{visible && <button className="danger compact" type="button" disabled>Xóa {label}</button>}
    <p className="muted">{blocked}</p></div>;
  return <details className={visible ? "catalog-delete" : "danger-box"}><summary className={visible ? "button danger compact" : undefined}>Xóa {label}</summary>
    <form action={action("catalog-delete")} method="post" className="stack notice-form">
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="record" value={record} />
      <label><input type="checkbox" name="confirmed" required /> Xác nhận xóa {label} này</label><button className="danger">Xóa</button>
    </form></details>;
}

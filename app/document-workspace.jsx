import Link from "next/link";
import { action,day,fileAddress,FileInput,Options,Shell,size } from "./ui";
import { canUpload,rows } from "../lib/current";
import { id } from "../lib/manage.mjs";
import { documentsPath } from "../lib/modules.mjs";
import { folderPaths,libraryFolders,uploadFolders } from "../lib/folders.mjs";
import { searchQuery,searchText } from "../lib/search.mjs";
import FolderStrip from "./folder-strip";

export default async function DocumentWorkspace({user,parameters,view}) {
  if (view === "upload" && canUpload(user)) {
    const folders = await uploadFolders(user);
    return <Shell user={user} title={"Tải tài liệu lên"} active="upload"><section className="card upload-card">
      <form method="post" action={action("upload")} encType="multipart/form-data" className="stack upload-form">
        <div className="upload-fields">
          <label>Tiêu đề<input name="title" maxLength={200} required /></label>
          <Options name="folder" label="Thư mục" blank="Không phân thư mục" data={folders} />
        </div>
        <FileInput />
        <div className="upload-footer">
          <label className="permission"><input type="checkbox" name="notify" value="1" defaultChecked /> Thông báo cho người có quyền xem</label>
          <div className="actions"><Link className="button secondary" href={documentsPath()}>Hủy</Link><button className="primary">Tải lên</button></div>
        </div>
      </form></section></Shell>;
  }
  const search = searchQuery(parameters.q);
  const folder = id(parameters.folder);
  const [documents, folders] = await Promise.all([
    rows(`${folderPaths}, term AS (SELECT ${searchText("$3::text")} AS needle)
      SELECT d.id,d.title,d.created_by,v.file_name,v.media_type,v.uploaded_at,v.bytes
      FROM documents d LEFT JOIN folder_paths f ON d.folder_id=f.id JOIN LATERAL (
        SELECT version,file_name,media_type,uploaded_at,octet_length(file_content) AS bytes
        FROM document_versions WHERE document_id=d.id ORDER BY version DESC LIMIT 1
      ) v ON true CROSS JOIN term WHERE can_view_document($1,d.id) AND ($2::bigint IS NULL OR $2=ANY(f.ancestors))
      AND (needle='' OR strpos(${searchText("d.title")},needle)>0 OR strpos(${searchText("v.file_name")},needle)>0)
      ORDER BY v.uploaded_at DESC, d.id DESC LIMIT 200`, [user.id, folder, search]),
    libraryFolders(user)
  ]);
  return <Shell user={user} title="Thư viện tài liệu" active="library"
    cta={canUpload(user) ? <Link className="primary button" href="/?view=upload">Tải tài liệu lên</Link> : null}>
    {folders.length > 0 && <FolderStrip folders={folders} active={folder} search={search} />}
    <section className="card library" aria-label="Danh sách tài liệu"><div className="library-tools">
      <form method="get" action="/" className="filters">
        {documentsPath() !== "/" && <input type="hidden" name="module" value="documents" />}
        <select name="folder" aria-label="Lọc theo thư mục" defaultValue={folder || ""}>
          <option value="">Tất cả thư mục</option>
          {folders.map(entry => <option key={entry.id} value={entry.id}>{entry.path}</option>)}
        </select>
        <label className="search-input"><span className="sr-only">Tìm tài liệu</span>
          <input type="search" name="q" maxLength={200} placeholder="Tìm theo tiêu đề hoặc tên tệp" defaultValue={search} /></label>
        <button>Tìm kiếm</button>{(search || folder) && <Link className="reset" href={documentsPath()}>Xóa bộ lọc</Link>}
      </form><p className="result-count">{documents.length}{documents.length === 200 ? " tài liệu đang hiển thị" : " tài liệu"}</p>
    </div>{documents.length ? <div className="table-scroll"><table><thead><tr><th scope="col">Tài liệu</th>
      <th scope="col" className="metadata">Cập nhật</th><th scope="col"><span className="sr-only">Thao tác</span></th>
    </tr></thead><tbody>{documents.map(doc => {
      const pdf = doc.media_type === "application/pdf";
      const admin = user.role === "admin";
      const canReplace = canUpload(user) && user.id === doc.created_by;
      return <tr key={doc.id} className="library-row">
        <td><div className="file-entry"><span className={pdf ? "file-badge pdf" : "file-badge"} aria-hidden="true">
          {doc.file_name.split(".").at(-1).toUpperCase()}</span><div className="file-title">
          <a className="library-open" href={fileAddress(doc.id)} target={pdf ? "_blank" : undefined} rel={pdf ? "noopener" : undefined}>{doc.title}</a>
          <small>{size(doc.bytes)}</small>
        </div></div></td><td className="metadata">{day(doc.uploaded_at)}</td>
        <td><div className="actions library-row-actions">
          <a className="button secondary compact" href={fileAddress(doc.id,{download:true})}>Tải xuống</a>
          {(admin || canReplace) && <Link className="button secondary compact" href={"/documents/" + doc.id} prefetch={false}>{admin ? "Lịch sử" : "Cập nhật tệp"}</Link>}
        </div></td>
      </tr>;
    })}</tbody></table></div> :
      <div className="empty"><h2>{search || folder ? "Không tìm thấy tài liệu" : "Chưa có tài liệu"}</h2>
      <p>{search || folder ? "Thử đổi từ khóa hoặc thư mục." : "Tài liệu được cấp quyền sẽ xuất hiện tại đây."}</p></div>}</section>
  </Shell>;
}

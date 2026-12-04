import Link from "next/link";
import { documentsPath } from "../lib/modules.mjs";

export default function FolderStrip({folders,active,search}) {
  const locations = new Map(folders.map(folder => [folder.id,folder]));
  const current = locations.get(active);
  const children = current ? folders.filter(folder => folder.parent_id === current.id) : [];
  const choices = children.length ? children : folders.filter(folder => folder.parent_id === (current?.parent_id ?? null));
  const href = folder => {
    const params = new URLSearchParams();
    if (folder) params.set("folder",folder);
    if (search) params.set("q",search);
    return params.size ? "/?" + params : documentsPath();
  };

  return <nav className="card folder-strip" aria-label="Thư mục tài liệu">
    {current && <ol className="folder-trail" aria-label="Đường dẫn thư mục">
      <li><Link href={href()} prefetch={false}>Thư viện</Link></li>
      {current.ancestors.map(key => locations.get(key)).filter(Boolean).map(folder =>
        <li key={folder.id}>{folder.id === current.id ? <strong aria-current="location">{folder.name}</strong> :
          <Link href={href(folder.id)} prefetch={false}>{folder.name}</Link>}</li>)}
    </ol>}
    <ul className="folder-tabs">
      <li><Link href={href()} prefetch={false} aria-current={!active ? "page" : undefined}>Tất cả tài liệu</Link></li>
      {children.length > 0 && <li><Link href={href(current.id)} prefetch={false} aria-current="page">{current.name}</Link></li>}
      {choices.map(folder => <li key={folder.id}><Link href={href(folder.id)} prefetch={false}
        aria-current={folder.id === active ? "page" : undefined}>{folder.name}</Link></li>)}
    </ul>
  </nav>;
}

import Link from "next/link";

export default function FolderTree({folders,active,search}) {
  const descendants = new Map();
  for (const folder of folders) {
    const siblings = descendants.get(folder.parent_id) || [];
    siblings.push(folder);
    descendants.set(folder.parent_id,siblings);
  }
  const searchQuery = search ? "&q=" + encodeURIComponent(search) : "";
  const selection = folders.find(folder => folder.id === active);
  function branch(parent) {
    const nodes = descendants.get(parent);
    if (!nodes) return null;
    return <ul>{nodes.map(folder => {
      const current = folder.id === active;
      const link = <Link href={"/?folder=" + folder.id + searchQuery} prefetch={false} aria-current={current ? "page" : undefined}>{folder.name}</Link>;
      return <li key={folder.id}>{descendants.has(folder.id) ?
        <details open={selection?.ancestors.includes(folder.id) || undefined}>
          <summary>{link}</summary>{branch(folder.id)}
        </details> : link}</li>;
    })}</ul>;
  }
  return <nav className="card folder-tree" aria-label="Cây thư mục">
    <h2>Thư mục</h2>
    <Link href={search ? "/?q=" + encodeURIComponent(search) : "/"} prefetch={false} aria-current={active === null ? "page" : undefined}>Tất cả tài liệu</Link>
    {branch(null)}
  </nav>;
}

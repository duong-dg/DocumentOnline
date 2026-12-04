import { query } from "./db.mjs";

export const folderPaths = `WITH RECURSIVE folder_paths AS (
  SELECT id,name,parent_id,ARRAY[id] AS ancestors,name AS path FROM folders WHERE parent_id IS NULL
  UNION ALL
  SELECT f.id,f.name,f.parent_id,p.ancestors || f.id,p.path || ' / ' || f.name
  FROM folders f JOIN folder_paths p ON p.id=f.parent_id
)`;

export async function folderOptions() {
  const { rows } = await query(`${folderPaths} SELECT id,path AS name FROM folder_paths ORDER BY path`);
  return rows;
}

export async function uploadFolders(user) {
  const { rows } = await query(`${folderPaths}
    SELECT p.id,p.path AS name,cardinality(p.ancestors) AS depth,f.inherit_parent_permissions
    FROM folder_paths p JOIN folders f ON f.id=p.id
    WHERE $2='admin' OR can_use_folder($1,p.id) ORDER BY p.path`,[user.id,user.role]);
  return rows;
}

export async function libraryFolders(user) {
  const { rows } = await query(`${folderPaths}, visible AS (
    SELECT DISTINCT unnest(p.ancestors) AS id FROM documents d JOIN folder_paths p ON p.id=d.folder_id
    WHERE can_view_document($1,d.id)
    UNION
    SELECT unnest(p.ancestors) FROM folder_paths p WHERE can_use_folder($1,p.id)
  ) SELECT p.id,p.name,p.path,p.parent_id,p.ancestors FROM folder_paths p
    WHERE $2='admin' OR EXISTS(SELECT 1 FROM visible WHERE id=p.id)
    ORDER BY p.path`, [user.id,user.role]);
  return rows;
}

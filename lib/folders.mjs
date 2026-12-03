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

export const departmentPaths = `WITH RECURSIVE department_paths AS (
  SELECT id,name,parent_id,ARRAY[id] AS ancestors,name AS path FROM departments WHERE parent_id IS NULL
  UNION ALL
  SELECT d.id,d.name,d.parent_id,p.ancestors || d.id,p.path || ' / ' || d.name
  FROM departments d JOIN department_paths p ON p.id=d.parent_id
)`;

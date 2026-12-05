export const departmentPaths = `WITH RECURSIVE department_paths AS (
  SELECT id,name,parent_id,ARRAY[id] AS ancestors,name AS path FROM departments WHERE parent_id IS NULL
  UNION ALL
  SELECT d.id,d.name,d.parent_id,p.ancestors || d.id,p.path || ' / ' || d.name
  FROM departments d JOIN department_paths p ON p.id=d.parent_id
)`;

export async function departmentProposalReviewer(runQuery,employee) {
  const {rows:[reviewer]} = await runQuery(`WITH RECURSIVE chain AS (
    SELECT d.id,d.parent_id,d.proposal_reviewer_id,0 AS depth
    FROM employees e JOIN departments d ON d.id=e.department_id WHERE e.id=$1
    UNION ALL SELECT d.id,d.parent_id,d.proposal_reviewer_id,c.depth+1
    FROM departments d JOIN chain c ON d.id=c.parent_id WHERE c.depth<7
  )
  SELECT e.id,concat_ws(' · ',e.display_name,e.job_title) AS name,can_review_proposal(e.id) AND e.id<>$1 AS available
  FROM chain c JOIN employees e ON e.id=c.proposal_reviewer_id ORDER BY c.depth LIMIT 1`,[employee]);
  return reviewer ?? null;
}

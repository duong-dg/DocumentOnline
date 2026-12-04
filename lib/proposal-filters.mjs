import { query } from "./db.mjs";
import { id } from "./manage.mjs";

export const standaloneProposalLabel = "Tờ trình tự soạn";
export const proposalTemplateFilter = value => value === "blank" ? value : id(value) ?? "";

export const matchesProposalTemplate = parameter => `CASE ${parameter}::text
  WHEN '' THEN true WHEN 'blank' THEN p.template_id IS NULL ELSE p.template_id=${parameter}::bigint END`;

export const proposalCandidates = `SELECT id FROM proposals WHERE author_id=$1
  UNION SELECT proposal_id FROM proposal_reviewers WHERE employee_id=$1
  UNION SELECT proposal_id FROM proposal_watchers WHERE employee_id=$1`;

export async function visibleProposalTemplateOptions(user) {
  const {rows} = await query(`WITH candidates AS (${proposalCandidates}), visible_templates AS (
    SELECT DISTINCT ON (p.template_id) p.template_id AS id,p.template_name AS name
    FROM candidates c JOIN proposals p ON p.id=c.id
    WHERE p.template_id IS NOT NULL AND can_view_proposal($1,p.id)
    ORDER BY p.template_id,p.id DESC
  )
  SELECT id,name FROM visible_templates ORDER BY name,id`,[user.id]);
  return rows;
}

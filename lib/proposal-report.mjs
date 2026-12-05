import { query } from "./db.mjs";
import { proposalStatuses } from "./proposals.mjs";
import { validProposalPriority } from "./proposal-priority.mjs";
import { matchesProposalTemplate, proposalCandidates, proposalTemplateFilter } from "./proposal-filters.mjs";

export const reportPageSize = 25;
export const reportExportLimit = 2000;

const scalar = value => typeof value === "string" ? value : "";
function validDate(input) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(input)) return false;
  const date = new Date(input+"T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === input;
}

export function proposalReportFilters(params) {
  const start = scalar(params.start), end = scalar(params.end), status = scalar(params.status), priority = scalar(params.priority);
  const template = proposalTemplateFilter(params.template);
  const overdue = params.overdue === "1";
  const invalidDate = (start && !validDate(start)) || (end && !validDate(end));
  const error = invalidDate ? "Chọn ngày cập nhật hợp lệ." :
    start && end && start > end ? "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." :
    status && !Object.hasOwn(proposalStatuses,status) ? "Trạng thái tờ trình không hợp lệ." :
    priority && !validProposalPriority(priority) ? "Mức ưu tiên không hợp lệ." :
    params.template !== undefined && params.template !== "" && !template ? "Mẫu tờ trình không hợp lệ." : null;
  const page = typeof params.page === "string" && /^[1-9]\d{0,3}$/.test(params.page) ? Number(params.page) : 1;
  return {start,end,status,priority,template,overdue,page,error};
}

export function proposalReportParams(filters,page=1) {
  const params = new URLSearchParams();
  if (filters.start) params.set("start",filters.start);
  if (filters.end) params.set("end",filters.end);
  if (filters.status) params.set("status",filters.status);
  if (filters.priority) params.set("priority",filters.priority);
  if (filters.template) params.set("template",filters.template);
  if (filters.overdue) params.set("overdue","1");
  if (page > 1) params.set("page",String(page));
  return params;
}

const filteredReport = `WITH candidates AS (${proposalCandidates}), filtered AS (
  SELECT p.id,p.title,p.status,p.priority,p.template_name,p.updated_at,p.review_due_at,p.review_stage,p.author_id,
    p.status='submitted' AND p.review_due_at<now() AS overdue
  FROM candidates c JOIN proposals p ON p.id=c.id
  WHERE can_view_proposal($1,p.id)
    AND ($2::date IS NULL OR p.updated_at>=($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
    AND ($3::date IS NULL OR p.updated_at<(($3::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
    AND ($4='' OR p.status=$4)
    AND (NOT $5::boolean OR (p.status='submitted' AND p.review_due_at<now()))
    AND ($6='' OR p.priority=$6)
    AND (${matchesProposalTemplate("$7")})
)`;
const parameters = (user,filters) => [user.id,filters.start || null,filters.end || null,filters.status,filters.overdue,filters.priority,filters.template];

export async function reportSummary(user,filters) {
  const { rows:[result] } = await query(`${filteredReport}
    SELECT count(*)::int AS total,
      count(*) FILTER (WHERE status='draft')::int AS draft,
      count(*) FILTER (WHERE status='submitted')::int AS submitted,
      count(*) FILTER (WHERE status='approved')::int AS approved,
      count(*) FILTER (WHERE status='returned')::int AS returned,
      count(*) FILTER (WHERE status='rejected')::int AS rejected,
      count(*) FILTER (WHERE status='cancelled')::int AS cancelled,
      count(*) FILTER (WHERE overdue)::int AS overdue
    FROM filtered`,parameters(user,filters));
  return result;
}

export async function reportRows(user,filters,limit,offset=0) {
  return (await query(`${filteredReport}, page AS (
    SELECT * FROM filtered ORDER BY updated_at DESC,id DESC LIMIT $8 OFFSET $9
  )
  SELECT p.*,a.display_name AS author,r.names AS reviewer
  FROM page p JOIN employees a ON a.id=p.author_id
  CROSS JOIN LATERAL (SELECT string_agg(e.display_name,', ' ORDER BY e.display_name,e.id) AS names
    FROM proposal_reviewers r JOIN employees e ON e.id=r.employee_id
    WHERE r.proposal_id=p.id AND r.stage=p.review_stage) r ORDER BY p.updated_at DESC,p.id DESC`,
  [...parameters(user,filters),limit,offset])).rows;
}

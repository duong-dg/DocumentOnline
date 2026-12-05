import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { day, Shell } from "../ui";
import { rows, viewer } from "../../lib/current";
import { canUseModule, moduleEnabled } from "../../lib/modules.mjs";
import { proposalCode, proposalSearchId, proposalStatuses } from "../../lib/proposals.mjs";
import { searchQuery, searchText } from "../../lib/search.mjs";
import { validProposalPriority } from "../../lib/proposal-priority.mjs";
import { ProposalPriorityBadge, ProposalPrioritySelect } from "./priority";
import { matchesProposalTemplate, proposalTemplateFilter, visibleProposalTemplateOptions } from "../../lib/proposal-filters.mjs";
import { ProposalTemplateSelect } from "./template-filter";
import ProposalFilterPanel from "./filter-panel";

export const dynamic = "force-dynamic";

const tabs = {"cua-toi":"Của tôi",duyet:"Chờ tôi duyệt","da-xu-ly":"Đã xử lý","theo-doi":"Theo dõi"};

export default async function ProposalsPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"proposals")) notFound();
  const tab = ["duyet","da-xu-ly","theo-doi"].includes(params.tab) ? params.tab : "cua-toi";
  const reviewing = tab === "duyet";
  const watching = tab === "theo-doi";
  const processed = tab === "da-xu-ly";
  const keyword = searchQuery(params.q);
  const status = !reviewing && typeof params.status === "string" && Object.hasOwn(proposalStatuses,params.status) ? params.status : "";
  const priority = validProposalPriority(params.priority) ? params.priority : "";
  const template = proposalTemplateFilter(params.template);
  const overdue = params.overdue === "1";
  const filterCount = [status,priority,template,overdue].filter(Boolean).length;
  const page = typeof params.page === "string" && /^[1-9]\d{0,3}$/.test(params.page) ? Number(params.page) : 1;
  const [records,[queue],templates] = await Promise.all([rows(`WITH term AS (SELECT ${searchText("$4::text")} AS needle)
    SELECT p.id,p.title,p.status,p.priority,p.template_name,p.updated_at,p.review_stage,p.review_due_at,
    p.status='submitted' AND p.review_due_at<now() AS overdue,
    CASE WHEN $2='cua-toi' THEN stage_people.names ELSE author.display_name END AS person,
    (SELECT max(r.stage)::int FROM proposal_reviewers r WHERE r.proposal_id=p.id) AS stage_count
    FROM proposals p JOIN employees author ON author.id=p.author_id
    CROSS JOIN LATERAL (SELECT string_agg(e.display_name,', ' ORDER BY e.display_name,e.id) AS names,
      bool_or(r.employee_id=$1 AND r.approved_revision IS DISTINCT FROM p.review_revision) AS awaiting
      FROM proposal_reviewers r JOIN employees e ON e.id=r.employee_id
      WHERE r.proposal_id=p.id AND r.stage=p.review_stage) stage_people
    CROSS JOIN term
    WHERE (CASE $2 WHEN 'duyet' THEN stage_people.awaiting AND p.status='submitted'
      WHEN 'da-xu-ly' THEN EXISTS(SELECT 1 FROM proposal_events h
        WHERE h.proposal_id=p.id AND h.actor_id=$1 AND h.event IN ('approved','returned','rejected'))
      WHEN 'theo-doi' THEN EXISTS(SELECT 1 FROM proposal_watchers w WHERE w.proposal_id=p.id AND w.employee_id=$1)
      ELSE p.author_id=$1 END)
      AND can_view_proposal($1,p.id)
      AND ($5='' OR p.status=$5)
      AND (NOT $7::boolean OR (p.status='submitted' AND p.review_due_at<now()))
      AND ($8='' OR p.priority=$8)
      AND (${matchesProposalTemplate("$9")})
      AND (needle='' OR p.id=$6::bigint OR strpos(${searchText("p.title")},needle)>0)
    ORDER BY CASE WHEN $2='duyet' THEN COALESCE(p.review_due_at<now(),false) END DESC NULLS LAST,
      CASE WHEN $2='duyet' THEN CASE p.priority WHEN 'urgent' THEN 2 WHEN 'high' THEN 1 ELSE 0 END END DESC NULLS LAST,
      CASE WHEN $2='duyet' THEN p.review_due_at END ASC NULLS LAST,p.updated_at DESC,p.id DESC
    LIMIT 31 OFFSET $3`,[user.id,tab,(page-1)*30,keyword,status,proposalSearchId(keyword),overdue,priority,template]),
  rows(`SELECT count(*)::int AS pending, count(*) FILTER (WHERE p.review_due_at<now())::int AS overdue
    FROM proposal_reviewers r JOIN proposals p ON p.id=r.proposal_id AND p.review_stage=r.stage
    WHERE r.employee_id=$1 AND p.status='submitted' AND r.approved_revision IS DISTINCT FROM p.review_revision
      AND can_view_proposal($1,p.id)`,[user.id]),visibleProposalTemplateOptions(user)]);
  const href = (view,number,filter=true) => {
    const query = new URLSearchParams();
    if (view !== "cua-toi") query.set("tab",view);
    if (number > 1) query.set("page",number);
    if (filter && keyword) query.set("q",keyword);
    if (filter && view === tab && status) query.set("status",status);
    if (filter && priority) query.set("priority",priority);
    if (filter && template) query.set("template",template);
    if (filter && overdue) query.set("overdue","1");
    return query.size ? "/to-trinh?" + query : "/to-trinh";
  };
  return <Shell user={user} title="Tờ trình" active={reviewing ? "proposal-review" : "proposals"} workspace="proposals">
    {params.delegated === "1" && <p className="message success" role="status">Đã bàn giao lượt duyệt.</p>}
    <section className="proposal-overview" aria-labelledby="proposal-workspace">
      <div>
        <h2 id="proposal-workspace" className="proposal-overview-heading">Hồ sơ và phê duyệt</h2>
        <Link href={href("duyet",1,false)} className="proposal-queue-link">
          <strong>{queue.pending} chờ bạn duyệt</strong>
          {queue.overdue > 0 && <span>{queue.overdue} quá hạn</span>}
        </Link>
      </div>
      <div className="actions">
        <Link className="button proposal-overview-secondary" href={template ? `/to-trinh/bao-cao?template=${template}` : "/to-trinh/bao-cao"}>Báo cáo</Link>
        {user.role === "admin" && <Link className="button proposal-overview-secondary" href="/to-trinh/mau">Quản lý mẫu</Link>}
        <Link className="button proposal-new" href="/to-trinh/tao">Tạo tờ trình</Link>
      </div>
    </section>
    <section className="card proposal-list proposal-inbox">
      <header>
        <nav className="proposal-tabs" aria-label="Danh sách tờ trình">
          {Object.entries(tabs).map(([view,label]) =>
            <Link key={view} href={href(view,1)} aria-current={tab === view ? "page" : undefined}>
              {label}{view === "duyet" && queue.pending > 0 && <span className="proposal-tab-count" aria-label={`${queue.pending} tờ trình`}>{queue.pending}</span>}
            </Link>)}
        </nav>
      </header>
      <form className="proposal-filters" action="/to-trinh" method="get">
        <input type="hidden" name="tab" value={tab} />
        <div className="proposal-search-row">
          <label className="search-input"><span className="sr-only">Tìm tờ trình</span>
            <input type="search" name="q" maxLength={200} placeholder="Tìm mã hoặc tiêu đề" defaultValue={keyword} /></label>
          <button className="secondary">Tìm</button>
        </div>
        <ProposalFilterPanel activeCount={filterCount}>
          <div className="filters proposal-filter-fields">
            {!reviewing && <select name="status" aria-label="Trạng thái" defaultValue={status}>
              <option value="">Tất cả trạng thái</option>
              {Object.entries(proposalStatuses).map(([value,label])=><option value={value} key={value}>{label}</option>)}
            </select>}
            <ProposalPrioritySelect value={priority} filter />
            <ProposalTemplateSelect value={template} options={templates} />
            <label className="proposal-overdue-filter"><input type="checkbox" name="overdue" value="1" defaultChecked={overdue} /> Quá hạn</label>
            <button className="secondary">Áp dụng</button>
          </div>
        </ProposalFilterPanel>
        {(keyword || filterCount > 0) && <Link className="reset proposal-filter-reset" href={href(tab,1,false)}>Xóa bộ lọc</Link>}
      </form>
      {records.length ? <ul>{records.slice(0,30).map(item => <li key={item.id} className="proposal-inbox-row">
        <div className="proposal-row-reference"><small className="proposal-reference">{proposalCode(item.id)}</small>
          {item.priority !== "normal" && <ProposalPriorityBadge priority={item.priority} />}</div>
        <div className="proposal-row-main">
          <Link className="proposal-row-link" href={"/to-trinh/" + item.id}>{item.title}</Link>
          {item.person && <small>{tab === "cua-toi" ? "Người duyệt" : "Người lập"} · {item.person}</small>}
          {item.template_name && <small>Mẫu · {item.template_name}</small>}
        </div>
        <small className={item.overdue ? "proposal-row-date proposal-overdue" : "proposal-row-date"}>
          <span>{item.review_due_at ? item.overdue ? "Quá hạn từ" : "Hạn xử lý" : "Cập nhật"}</span> {day(item.review_due_at ?? item.updated_at)}
        </small>
        <span className={`proposal-status status-${item.status}`}>{proposalStatuses[item.status]}
          {item.status === "submitted" && item.stage_count > 1 && ` · Cấp ${item.review_stage}/${item.stage_count}`}</span>
      </li>)}</ul> : <p className="empty muted">{keyword || status || overdue || priority || template ? "Không tìm thấy tờ trình phù hợp." :
        reviewing ? "Không có tờ trình chờ bạn duyệt." : watching ? "Bạn chưa theo dõi tờ trình nào." :
        processed ? "Bạn chưa xử lý tờ trình nào." : "Bạn chưa có tờ trình."}</p>}
      {(page > 1 || records.length > 30) && <div className="actions proposal-pagination">
        {page > 1 && <Link className="button compact" href={href(tab,page-1)}>Trang trước</Link>}
        {records.length > 30 && <Link className="button compact" href={href(tab,page+1)}>Trang sau</Link>}
      </div>}
    </section>
  </Shell>;
}

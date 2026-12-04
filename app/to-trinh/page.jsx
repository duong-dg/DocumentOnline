import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { day, Shell } from "../ui";
import { rows, viewer } from "../../lib/current";
import { moduleEnabled } from "../../lib/modules.mjs";
import { proposalCode, proposalSearchId, proposalStatuses } from "../../lib/proposals.mjs";
import { searchQuery, searchText } from "../../lib/search.mjs";

export const dynamic = "force-dynamic";

export default async function ProposalsPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  const tab = ["duyet","da-xu-ly","theo-doi"].includes(params.tab) ? params.tab : "cua-toi";
  const reviewing = tab === "duyet";
  const watching = tab === "theo-doi";
  const processed = tab === "da-xu-ly";
  const keyword = searchQuery(params.q);
  const status = !reviewing && typeof params.status === "string" && Object.hasOwn(proposalStatuses,params.status) ? params.status : "";
  const overdue = params.overdue === "1";
  const page = typeof params.page === "string" && /^[1-9]\d{0,3}$/.test(params.page) ? Number(params.page) : 1;
  const records = await rows(`WITH term AS (SELECT ${searchText("$4::text")} AS needle)
    SELECT p.id,p.title,p.status,p.updated_at,p.review_stage,p.review_due_at,
    p.status='submitted' AND p.review_due_at<now() AS overdue,e.display_name AS person,
    (SELECT count(*)::int FROM proposal_reviewers r WHERE r.proposal_id=p.id) AS stage_count
    FROM proposals p JOIN proposal_reviewers active_reviewer ON active_reviewer.proposal_id=p.id AND active_reviewer.stage=p.review_stage
    JOIN employees e ON e.id=CASE WHEN $2='cua-toi' THEN active_reviewer.employee_id ELSE p.author_id END
    CROSS JOIN term
    WHERE (CASE $2 WHEN 'duyet' THEN active_reviewer.employee_id=$1 AND p.status='submitted'
      WHEN 'da-xu-ly' THEN EXISTS(SELECT 1 FROM proposal_events h
        WHERE h.proposal_id=p.id AND h.actor_id=$1 AND h.event IN ('approved','returned'))
      WHEN 'theo-doi' THEN EXISTS(SELECT 1 FROM proposal_watchers w WHERE w.proposal_id=p.id AND w.employee_id=$1)
      ELSE p.author_id=$1 END)
      AND can_view_proposal($1,p.id)
      AND ($5='' OR p.status=$5)
      AND (NOT $7::boolean OR (p.status='submitted' AND p.review_due_at<now()))
      AND (needle='' OR p.id=$6::bigint OR strpos(${searchText("p.title")},needle)>0)
    ORDER BY CASE WHEN $2='duyet' THEN p.review_due_at END ASC NULLS LAST,p.updated_at DESC,p.id DESC
    LIMIT 31 OFFSET $3`,[user.id,tab,(page-1)*30,keyword,status,proposalSearchId(keyword),overdue]);
  const href = (view,number,filter=true) => {
    const query = new URLSearchParams();
    if (view !== "cua-toi") query.set("tab",view);
    if (number > 1) query.set("page",number);
    if (filter && keyword) query.set("q",keyword);
    if (filter && view === tab && status) query.set("status",status);
    if (filter && overdue) query.set("overdue","1");
    return query.size ? "/to-trinh?" + query : "/to-trinh";
  };
  return <Shell user={user} title="Tờ trình" active="proposals">
    {params.delegated === "1" && <p className="message success" role="status">Đã bàn giao lượt duyệt.</p>}
    <section className="card proposal-list">
      <header className="admin-toolbar">
        <nav className="actions" aria-label="Danh sách tờ trình">
          {Object.entries({"cua-toi":"Của tôi",duyet:"Chờ tôi duyệt","da-xu-ly":"Đã xử lý","theo-doi":"Theo dõi"}).map(([view,label]) =>
            <Link key={view} className={tab === view ? "button primary" : "button secondary"} href={href(view,1)} aria-current={tab === view ? "page" : undefined}>{label}</Link>)}
        </nav>
        <div className="actions">
          <Link className="button secondary" href="/to-trinh/bao-cao">Báo cáo</Link>
          {user.role === "admin" && <Link className="button secondary" href="/to-trinh/mau">Quản lý mẫu</Link>}
          <Link className="button primary" href="/to-trinh/tao">Tạo tờ trình</Link>
        </div>
      </header>
      <form className="filters proposal-filters" action="/to-trinh" method="get">
        <input type="hidden" name="tab" value={tab} />
        <label className="search-input"><span className="sr-only">Tìm tờ trình</span>
          <input type="search" name="q" maxLength={200} placeholder="Tìm theo mã hoặc tiêu đề" defaultValue={keyword} /></label>
        {!reviewing && <select name="status" aria-label="Trạng thái" defaultValue={status}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(proposalStatuses).map(([value,label])=><option value={value} key={value}>{label}</option>)}
        </select>}
        <label className="proposal-overdue-filter"><input type="checkbox" name="overdue" value="1" defaultChecked={overdue} /> Quá hạn</label>
        <button>Tìm kiếm</button>
        {(keyword || status || overdue) && <Link className="reset" href={href(tab,1,false)}>Xóa bộ lọc</Link>}
      </form>
      {records.length ? <ul>{records.slice(0,30).map(item => <li key={item.id}>
        <div>
          <Link href={"/to-trinh/" + item.id}>{item.title}</Link>
          <small>{proposalCode(item.id)} · {tab === "cua-toi" ? "Người duyệt" : "Người lập"} · {item.person} · {day(item.updated_at)}</small>
          {item.review_due_at && <small className={item.overdue ? "proposal-overdue" : undefined}>
            {item.overdue ? "Quá hạn từ" : "Hạn xử lý"} · {day(item.review_due_at)}
          </small>}
        </div>
        <span className={`proposal-status status-${item.status}`}>{proposalStatuses[item.status]}
          {item.status === "submitted" && item.stage_count > 1 && ` · ${item.review_stage}/${item.stage_count}`}</span>
      </li>)}</ul> : <p className="empty muted">{keyword || status || overdue ? "Không tìm thấy tờ trình phù hợp." :
        reviewing ? "Không có tờ trình chờ bạn duyệt." : watching ? "Bạn chưa theo dõi tờ trình nào." :
        processed ? "Bạn chưa xử lý tờ trình nào." : "Bạn chưa có tờ trình."}</p>}
      {(page > 1 || records.length > 30) && <div className="actions proposal-pagination">
        {page > 1 && <Link className="button compact" href={href(tab,page-1)}>Trang trước</Link>}
        {records.length > 30 && <Link className="button compact" href={href(tab,page+1)}>Trang sau</Link>}
      </div>}
    </section>
  </Shell>;
}

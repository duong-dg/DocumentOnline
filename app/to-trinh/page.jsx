import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { day, Shell } from "../ui";
import { rows, viewer } from "../../lib/current";
import { moduleEnabled } from "../../lib/modules.mjs";
import { proposalStatuses } from "../../lib/proposals.mjs";

export const dynamic = "force-dynamic";

export default async function ProposalsPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  const tab = ["duyet","theo-doi"].includes(params.tab) ? params.tab : "cua-toi";
  const reviewing = tab === "duyet";
  const watching = tab === "theo-doi";
  const page = typeof params.page === "string" && /^[1-9]\d{0,3}$/.test(params.page) ? Number(params.page) : 1;
  const records = await rows(`SELECT p.id,p.title,p.status,p.updated_at,p.review_stage,e.display_name AS person,
    (SELECT count(*)::int FROM proposal_reviewers r WHERE r.proposal_id=p.id) AS stage_count
    FROM proposals p JOIN proposal_reviewers active_reviewer ON active_reviewer.proposal_id=p.id AND active_reviewer.stage=p.review_stage
    JOIN employees e ON e.id=CASE WHEN $2='cua-toi' THEN active_reviewer.employee_id ELSE p.author_id END
    WHERE (CASE $2 WHEN 'duyet' THEN active_reviewer.employee_id=$1 AND p.status='submitted'
      WHEN 'theo-doi' THEN EXISTS(SELECT 1 FROM proposal_watchers w WHERE w.proposal_id=p.id AND w.employee_id=$1)
      ELSE p.author_id=$1 END)
      AND can_view_proposal($1,p.id)
    ORDER BY p.updated_at DESC,p.id DESC LIMIT 31 OFFSET $3`,[user.id,tab,(page-1)*30]);
  const pageHref = number => "/to-trinh?" + new URLSearchParams({tab,page:number});
  return <Shell user={user} title="Tờ trình" active="proposals">
    <section className="card proposal-list">
      <header className="admin-toolbar">
        <nav className="actions" aria-label="Danh sách tờ trình">
          <Link className={tab === "cua-toi" ? "button primary" : "button secondary"} href="/to-trinh" aria-current={tab === "cua-toi" ? "page" : undefined}>Của tôi</Link>
          <Link className={reviewing ? "button primary" : "button secondary"} href="/to-trinh?tab=duyet" aria-current={reviewing ? "page" : undefined}>Chờ tôi duyệt</Link>
          <Link className={watching ? "button primary" : "button secondary"} href="/to-trinh?tab=theo-doi" aria-current={watching ? "page" : undefined}>Theo dõi</Link>
        </nav>
        <div className="actions">
          {user.role === "admin" && <Link className="button secondary" href="/to-trinh/mau">Quản lý mẫu</Link>}
          <Link className="button primary" href="/to-trinh/tao">Tạo tờ trình</Link>
        </div>
      </header>
      {records.length ? <ul>{records.slice(0,30).map(item => <li key={item.id}>
        <div>
          <Link href={"/to-trinh/" + item.id}>{item.title}</Link>
          <small>{reviewing || watching ? "Người lập" : "Người duyệt"} · {item.person} · {day(item.updated_at)}</small>
        </div>
        <span className={`proposal-status status-${item.status}`}>{proposalStatuses[item.status]}
          {item.status === "submitted" && item.stage_count > 1 && ` · ${item.review_stage}/${item.stage_count}`}</span>
      </li>)}</ul> : <p className="empty muted">{reviewing ? "Không có tờ trình chờ bạn duyệt." : watching ? "Bạn chưa theo dõi tờ trình nào." : "Bạn chưa có tờ trình."}</p>}
      {(page > 1 || records.length > 30) && <div className="actions proposal-pagination">
        {page > 1 && <Link className="button compact" href={pageHref(page-1)}>Trang trước</Link>}
        {records.length > 30 && <Link className="button compact" href={pageHref(page+1)}>Trang sau</Link>}
      </div>}
    </section>
  </Shell>;
}

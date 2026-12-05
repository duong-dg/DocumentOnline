import { notFound, redirect } from "next/navigation";
import { action, day, Options, Shell } from "../../ui";
import { viewer, rows } from "../../../lib/current";
import { canUseModule, moduleEnabled } from "../../../lib/modules.mjs";
import { proposalCode, proposalReviewers } from "../../../lib/proposals.mjs";
import AdminDialog from "../../admin-dialog";

export const dynamic = "force-dynamic";

export default async function ProposalCoordination({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (user.role !== "admin" || !canUseModule(user,"proposals")) notFound();
  const [pending,reviewers] = await Promise.all([rows(`SELECT p.id,p.author_id,p.review_revision,p.review_due_at,
    r.stage,p.review_stage,e.id AS previous,e.display_name
    FROM proposals p JOIN proposal_reviewers r ON r.proposal_id=p.id JOIN employees e ON e.id=r.employee_id
    WHERE p.status='submitted' AND r.stage>=p.review_stage AND r.approved_revision IS DISTINCT FROM p.review_revision
      AND NOT can_review_proposal(r.employee_id)
    ORDER BY (r.stage=p.review_stage) DESC,p.review_due_at NULLS LAST,p.id,r.stage,e.id LIMIT 100`),proposalReviewers()]);
  return <Shell user={user} title="Điều phối tờ trình" workspace="proposals" active="proposal-coordination">
    {params.saved === "1" && <p className="message success" role="status">Đã thay người duyệt.</p>}
    <section className="card proposal-list">
      <header className="admin-toolbar"><h2>Người duyệt không khả dụng</h2></header>
      {pending.length ? <ul>{pending.map(item=><li key={item.id+"-"+item.previous}>
        <div><strong>{proposalCode(item.id)} · Cấp {item.stage}</strong>
          <small>{item.display_name} · {item.stage === item.review_stage ? "Cấp hiện tại" : "Cấp sắp tới"}</small>
          {item.review_due_at && <small>Hạn cấp hiện tại · {day(item.review_due_at)}</small>}
        </div>
        <AdminDialog label="Chọn người thay" context={proposalCode(item.id)}>
          <form className="stack" method="post" action={action("proposal-coordinate")}>
            <input type="hidden" name="proposal" value={item.id} /><input type="hidden" name="previous" value={item.previous} />
            <input type="hidden" name="revision" value={item.review_revision} />
            <Options name="delegate" label="Người thay thế" blank="Chọn người có quyền duyệt" required
              data={reviewers.filter(person=>person.id!==item.author_id)} />
            <label>Lý do thay người duyệt<textarea name="note" required maxLength={2000} rows={4} /></label>
            <button className="primary">Xác nhận điều phối</button>
          </form>
        </AdminDialog>
      </li>)}</ul> : <p className="empty muted">Không có tờ trình chờ người duyệt không khả dụng.</p>}
    </section>
  </Shell>;
}

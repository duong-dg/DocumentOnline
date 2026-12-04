import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "../../ui";
import { viewer } from "../../../lib/current";
import { moduleEnabled } from "../../../lib/modules.mjs";
import { proposalReviewers } from "../../../lib/proposals.mjs";
import { ProposalEditor } from "../editor";

export const dynamic = "force-dynamic";

export default async function NewProposalPage() {
  if (!moduleEnabled("proposals")) notFound();
  const user = await viewer();
  if (!user || user.must_change_password) redirect("/");
  const reviewers = await proposalReviewers(user);
  return <Shell user={user} title="Tạo tờ trình" active="proposals">
    <p className="back-link"><Link href="/to-trinh">Về danh sách tờ trình</Link></p>
    <section className="card form-card">
      {reviewers.length ? <ProposalEditor reviewers={reviewers} /> : <p>Chưa có người duyệt khả dụng. Liên hệ quản trị viên để cấp quyền duyệt cho một tài khoản khác.</p>}
    </section>
  </Shell>;
}

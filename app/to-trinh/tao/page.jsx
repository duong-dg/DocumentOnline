import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "../../ui";
import { viewer } from "../../../lib/current";
import { moduleEnabled } from "../../../lib/modules.mjs";
import { proposalReviewers, proposalWatcherOptions } from "../../../lib/proposals.mjs";
import { proposalTemplates } from "../../../lib/proposal-templates.mjs";
import { ProposalEditor } from "../editor";

export const dynamic = "force-dynamic";

export default async function NewProposalPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  const [reviewers,watchers,templates] = await Promise.all([proposalReviewers(user),proposalWatcherOptions(user),proposalTemplates()]);
  const template = templates.find(item => item.id === params.template);
  return <Shell user={user} title="Tạo tờ trình" active="proposals">
    <p className="back-link"><Link href="/to-trinh">Về danh sách tờ trình</Link></p>
    {reviewers.length > 0 && templates.length > 0 && <section className="card form-card">
      <form method="get" action="/to-trinh/tao" className="inline-form">
        <label>Mẫu tờ trình<select name="template" defaultValue={template?.id || ""}>
          <option value="">Tờ trình trống</option>
          {templates.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <button>Điền mẫu</button>
      </form>
      {template && <p className="result-count">Đang dùng mẫu {template.name}. Bạn có thể sửa tiêu đề và nội dung trước khi lưu.</p>}
    </section>}
    {params.template && !template && <p className="message error" role="status">Mẫu này hiện không khả dụng. Bạn có thể chọn mẫu khác hoặc tạo tờ trình trống.</p>}
    <section className="card form-card">
      {reviewers.length ? <ProposalEditor reviewers={reviewers} watchers={watchers} template={template} /> : <p>Chưa có người duyệt khả dụng. Liên hệ quản trị viên để cấp quyền duyệt cho một tài khoản khác.</p>}
    </section>
  </Shell>;
}

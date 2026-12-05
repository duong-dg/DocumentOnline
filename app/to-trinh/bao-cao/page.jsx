import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { day, Shell } from "../../ui";
import { viewer } from "../../../lib/current";
import { canUseModule, moduleEnabled } from "../../../lib/modules.mjs";
import { proposalCode, proposalStatuses } from "../../../lib/proposals.mjs";
import { proposalReportFilters, proposalReportParams, reportExportLimit, reportPageSize, reportRows, reportSummary } from "../../../lib/proposal-report.mjs";
import { ProposalPriorityBadge, ProposalPrioritySelect } from "../priority";
import { ProposalTemplateSelect } from "../template-filter";
import { visibleProposalTemplateOptions } from "../../../lib/proposal-filters.mjs";
import ProposalFilterPanel from "../filter-panel";

export const dynamic = "force-dynamic";

const captions = {total:"Tổng hồ sơ",...proposalStatuses,overdue:"Quá hạn"};
const metrics = ["total","submitted","approved","overdue"];
const otherMetrics = Object.keys(proposalStatuses).filter(status=>!metrics.includes(status));
const reportPath = "/to-trinh/bao-cao";
const withQuery = (path,params) => params.size ? path + "?" + params : path;

function ReportMetrics({summary,keys,label}) {
  return <dl className="report-metrics" aria-label={label}>
    {keys.map(key=><div key={key} className={`card report-metric${key==="overdue" && summary.overdue ? " proposal-overdue" : ""}`}>
      <dt>{captions[key]}</dt><dd>{summary[key].toLocaleString("vi-VN")}</dd>
    </div>)}
  </dl>;
}

export default async function ProposalReportPage({searchParams}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,params] = await Promise.all([viewer(),searchParams]);
  if (!user || user.must_change_password) redirect("/");
  if (!canUseModule(user,"proposals")) notFound();
  const filters = proposalReportFilters(params);
  const [templates,summary,records] = await Promise.all([
    visibleProposalTemplateOptions(user),
    filters.error ? null : reportSummary(user,filters),
    filters.error ? [] : reportRows(user,filters,reportPageSize+1,(filters.page-1)*reportPageSize)
  ]);
  const pageHref = page => withQuery(reportPath,proposalReportParams(filters,page));
  const filterCount = [filters.start,filters.end,filters.status,filters.priority,filters.template,filters.overdue].filter(Boolean).length;
  return <Shell user={user} title="Báo cáo tờ trình" active="proposal-report" workspace="proposals">
    <div className="admin-toolbar proposal-detail-tools">
      <Link href="/to-trinh">Về danh sách tờ trình</Link>
      {summary?.total > 0 && summary.total <= reportExportLimit &&
        <a className="button primary" href={withQuery("/api/proposals/report",proposalReportParams(filters))}>Xuất Excel</a>}
    </div>
    {summary && <ReportMetrics summary={summary} keys={metrics} label="Tổng hợp theo trạng thái" />}
    <section className="card admin-tools proposal-report-controls">
      <ProposalFilterPanel activeCount={filterCount} show={Boolean(filters.error)}>
      <form className="report-filters" method="get" action={reportPath}>
        <label>Cập nhật từ ngày<input name="start" type="date" defaultValue={filters.start} /></label>
        <label>Cập nhật đến ngày<input name="end" type="date" defaultValue={filters.end} /></label>
        <label>Trạng thái<select name="status" defaultValue={filters.status}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(proposalStatuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Mức ưu tiên<ProposalPrioritySelect value={filters.priority} filter /></label>
        <label>Mẫu tờ trình<ProposalTemplateSelect value={filters.template} options={templates} /></label>
        <label className="proposal-overdue-filter"><input type="checkbox" name="overdue" value="1" defaultChecked={filters.overdue} /> Quá hạn</label>
        <div className="actions"><button>Lọc</button>{filterCount > 0 && <Link className="button secondary" href={reportPath}>Xóa bộ lọc</Link>}</div>
      </form>
      </ProposalFilterPanel>
      {filters.error && <p className="message error report-message" role="alert">{filters.error}</p>}
      {summary?.total > reportExportLimit && <p className="muted report-message">Thu hẹp bộ lọc để xuất tối đa {reportExportLimit} hồ sơ mỗi tệp.</p>}
    </section>
    {summary && <>
      <details className="proposal-report-other">
        <summary>Thống kê trạng thái khác</summary>
        <ReportMetrics summary={summary} keys={otherMetrics} label="Các trạng thái còn lại" />
      </details>
      <section className="card proposal-list">
        <header className="admin-toolbar"><h2>Hồ sơ</h2></header>
        {records.length ? <ul>{records.slice(0,reportPageSize).map(item=><li key={item.id}>
          <div><Link href={"/to-trinh/"+item.id}>{item.title}</Link>
            <small>{proposalCode(item.id)} · Người lập {item.author} · {day(item.updated_at)}</small>
            {item.template_name && <small>Mẫu · {item.template_name}</small>}
            {item.priority !== "normal" && <ProposalPriorityBadge priority={item.priority} />}
            {item.review_due_at && <small className={item.overdue ? "proposal-overdue" : undefined}>
              {item.overdue ? "Quá hạn từ" : "Hạn cấp hiện tại"} · {day(item.review_due_at)}
            </small>}
          </div>
          <span className={`proposal-status status-${item.status}`}>{proposalStatuses[item.status]}</span>
        </li>)}</ul> : <p className="empty muted">Không có hồ sơ phù hợp.</p>}
        {(filters.page > 1 || records.length > reportPageSize) && <div className="actions proposal-pagination">
          {filters.page > 1 && <Link className="button compact" href={pageHref(filters.page-1)}>Trang trước</Link>}
          {records.length > reportPageSize && <Link className="button compact" href={pageHref(filters.page+1)}>Trang sau</Link>}
        </div>}
      </section>
    </>}
  </Shell>;
}

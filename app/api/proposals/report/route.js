import { viewer } from "../../../../lib/current";
import { query } from "../../../../lib/db.mjs";
import { workbook } from "../../../../lib/employees.mjs";
import { canUseModule, moduleEnabled } from "../../../../lib/modules.mjs";
import { proposalCode, proposalStatuses } from "../../../../lib/proposals.mjs";
import { proposalPriorities } from "../../../../lib/proposal-priority.mjs";
import { standaloneProposalLabel } from "../../../../lib/proposal-filters.mjs";
import { proposalReportFilters, reportExportLimit, reportRows } from "../../../../lib/proposal-report.mjs";

const noStore = { "Cache-Control":"private, no-store", "Cross-Origin-Resource-Policy":"same-origin" };
const date = new Intl.DateTimeFormat("vi-VN",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Ho_Chi_Minh"});
const fail = (code,message) => new Response(message,{status:code,headers:{...noStore,"Content-Type":"text/plain; charset=utf-8"}});
let exportsInProgress = 0;

export async function GET(request) {
  if (!moduleEnabled("proposals")) return fail(404,"Không tìm thấy báo cáo.");
  const user = await viewer();
  if (!user) return fail(401,"Cần đăng nhập.");
  if (user.must_change_password) return fail(403,"Cần đổi mật khẩu tạm.");
  if (!canUseModule(user,"proposals")) return fail(404,"Không tìm thấy báo cáo.");
  const filters = proposalReportFilters(Object.fromEntries(request.nextUrl.searchParams));
  if (filters.error) return fail(400,filters.error);
  if (exportsInProgress >= 2) return fail(503,"Đang xuất một số báo cáo. Hãy thử lại sau.");
  exportsInProgress++;
  try {
    const rows = await reportRows(user,filters,reportExportLimit+1);
    if (rows.length > reportExportLimit) return fail(400,`Tối đa ${reportExportLimit} hồ sơ mỗi tệp. Hãy thu hẹp bộ lọc.`);
    const columns = ["Mã tờ trình","Tiêu đề","Người lập","Người duyệt ở cấp hiện tại","Cấp","Trạng thái","Cập nhật","Hạn xử lý","Quá hạn","Mức ưu tiên","Mẫu tờ trình"];
    const data = rows.map(row=>[proposalCode(row.id),row.title,row.author,row.reviewer,row.review_stage,proposalStatuses[row.status],
      date.format(row.updated_at),row.review_due_at ? date.format(row.review_due_at) : "",row.overdue ? "Có" : "",proposalPriorities[row.priority],
      row.template_name ?? standaloneProposalLabel]);
    const file = await workbook(columns,data,"Tờ trình");
    await query("INSERT INTO audit_events(actor_id,action) VALUES ($1,'proposal_report_export')",[user.id]);
    return new Response(file,{headers:{...noStore,"X-Content-Type-Options":"nosniff",
      "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":'attachment; filename="bao-cao-to-trinh.xlsx"'}});
  } finally {
    exportsInProgress--;
  }
}

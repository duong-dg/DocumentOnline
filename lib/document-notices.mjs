import { query } from "./db.mjs";
import { moduleEnabled } from "./modules.mjs";

export const visibleNotice = () => `(n.document_id IS NULL OR ${moduleEnabled("documents")} AND can_view_document(n.recipient_id,n.document_id))
  AND (n.proposal_id IS NULL OR ${moduleEnabled("proposals")} AND can_view_proposal(n.recipient_id,n.proposal_id))
  AND (n.work_task_id IS NULL OR ${moduleEnabled("tasks")} AND can_view_work_task(n.recipient_id,n.work_task_id))`;

export async function unreadNotices(employee) {
  const { rows:[result] } = await query(`SELECT count(*)::int AS count FROM notifications n
    WHERE n.recipient_id=$1 AND n.read_at IS NULL AND ${visibleNotice()}`,[employee]);
  return result;
}

export { notifyDocumentRecipients } from "./notify-document.mjs";

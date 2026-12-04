import { query } from "./db.mjs";
import { moduleEnabled } from "./modules.mjs";

export const visibleNotice = () => `(n.document_id IS NULL OR ${moduleEnabled("documents")} AND can_view_document(n.recipient_id,n.document_id))
  AND (n.proposal_id IS NULL OR ${moduleEnabled("proposals")} AND can_view_proposal(n.recipient_id,n.proposal_id))`;

export async function unreadNotices(employee) {
  const { rows:[result] } = await query(`SELECT count(*)::int AS count FROM notifications n
    WHERE n.recipient_id=$1 AND n.read_at IS NULL AND ${visibleNotice()}`,[employee]);
  return result;
}

export async function notifyDocumentRecipients(client,{document=null,folder=null,group=null,employee=null}) {
  if (!moduleEnabled("documents")) return;
  await client.query(`INSERT INTO notifications(recipient_id,sender_id,title,body,document_id)
    SELECT e.id,d.created_by,left('Tài liệu mới: ' || d.title,160),
      'Có tài liệu mới được chia sẻ với bạn.',d.id
    FROM documents d CROSS JOIN employees e
    WHERE d.notify_on_access AND d.trashed_at IS NULL AND
      (d.id=$1 OR $2 IN (SELECT folder_permission_sources(d.folder_id)) OR e.id=$4 OR (
        EXISTS(SELECT 1 FROM group_members m WHERE m.group_id=$3 AND m.employee_id=e.id)
        AND (EXISTS(SELECT 1 FROM document_group_access a WHERE a.group_id=$3 AND a.document_id=d.id)
          OR EXISTS(SELECT 1 FROM folder_group_access a WHERE a.group_id=$3 AND a.folder_id IN (SELECT folder_permission_sources(d.folder_id))))
      ))
      AND e.id<>d.created_by AND e.active AND e.deleted_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.document_id=d.id AND n.recipient_id=e.id)
      AND can_view_document(e.id,d.id)
    ON CONFLICT DO NOTHING`,[document,folder,group,employee]);
}

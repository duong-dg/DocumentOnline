import { transaction } from "./db.mjs";
import { moduleEnabled } from "./modules.mjs";

export const manualReminderTitle = "Nhắc duyệt tờ trình";
export const overdueReminderTitle = "Tờ trình quá hạn xử lý";
export const reminderTitles = [manualReminderTitle,overdueReminderTitle];
export const reminderAvailable = "(p.review_reminded_at IS NULL OR p.review_reminded_at<=now()-interval '24 hours')";

export async function remindOverdueProposals() {
  if (!moduleEnabled("proposals")) return 0;
  return transaction(async client => {
    const { rows: locked } = await client.query(`SELECT p.id FROM proposals p
      WHERE p.status='submitted' AND p.review_due_at<=now() AND NOT p.overdue_reminded AND ${reminderAvailable}
        AND EXISTS (SELECT 1 FROM proposal_reviewers r WHERE r.proposal_id=p.id AND r.stage=p.review_stage
          AND r.approved_revision IS DISTINCT FROM p.review_revision AND can_review_proposal(r.employee_id))
      ORDER BY p.review_due_at,p.id LIMIT 100 FOR UPDATE OF p SKIP LOCKED`);
    if (!locked.length) return 0;
    const { rowCount } = await client.query(`WITH eligible AS MATERIALIZED (
        SELECT p.id,p.review_stage,p.author_id,r.employee_id FROM proposals p
        JOIN proposal_reviewers r ON r.proposal_id=p.id AND r.stage=p.review_stage
        WHERE p.id=ANY($1::bigint[]) AND p.status='submitted' AND p.review_due_at<=now() AND NOT p.overdue_reminded
          AND ${reminderAvailable} AND r.approved_revision IS DISTINCT FROM p.review_revision AND can_review_proposal(r.employee_id)
      ), marked AS (
        UPDATE proposals p SET overdue_reminded=true,review_reminded_at=now() WHERE p.id IN (SELECT id FROM eligible)
        RETURNING p.id,p.review_stage
      ), events AS (
        INSERT INTO proposal_events(proposal_id,event,review_stage)
        SELECT id,'overdue_reminded',review_stage FROM marked
      ), cleared AS (
        UPDATE notifications n SET read_at=now() FROM eligible m
        WHERE n.proposal_id=m.id AND n.recipient_id=m.employee_id AND n.title=ANY($3::text[]) AND n.read_at IS NULL
      )
      INSERT INTO notifications(proposal_id,recipient_id,sender_id,title,body)
      SELECT id,employee_id,author_id,$2,'Hệ thống nhắc hồ sơ đã quá hạn ở cấp bạn đang xử lý.' FROM eligible`,
    [locked.map(item=>item.id),overdueReminderTitle,reminderTitles]);
    return rowCount;
  });
}

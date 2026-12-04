import { query } from "./db.mjs";

export const latestSubmission = `SELECT id FROM proposal_events WHERE proposal_id=$1 AND event='submitted' ORDER BY id DESC LIMIT 1`;

export async function proposalHistory(proposal,viewer) {
  const {rows} = await query(`WITH latest AS (${latestSubmission})
    SELECT h.*,COALESCE(e.display_name,'Hệ thống') AS display_name,recipient.display_name AS delegate
    FROM proposal_events h JOIN proposals p ON p.id=h.proposal_id
    LEFT JOIN employees e ON e.id=h.actor_id
    LEFT JOIN employees recipient ON recipient.id=h.delegate_id
    WHERE h.proposal_id=$1 AND can_view_proposal($2,h.proposal_id)
      AND (p.author_id=$2 OR h.id>=(SELECT id FROM latest))
    ORDER BY h.id DESC`,[proposal,viewer]);
  return rows;
}

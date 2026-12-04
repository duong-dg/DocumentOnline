CREATE INDEX proposal_events_submissions_idx ON proposal_events(proposal_id,id DESC) WHERE event='submitted';

ALTER TABLE proposal_comments ADD COLUMN submission_id bigint REFERENCES proposal_events(id);

-- Older comments did not identify their round. Keep ambiguous records private to the author.
WITH single_submission AS (
  SELECT proposal_id,min(id) AS id,min(occurred_at) AS occurred_at
  FROM proposal_events WHERE event='submitted' GROUP BY proposal_id HAVING count(*)=1
)
UPDATE proposal_comments c SET submission_id=h.id
FROM single_submission h WHERE h.proposal_id=c.proposal_id AND h.occurred_at<=c.occurred_at;

CREATE INDEX proposal_comments_submission_idx ON proposal_comments(proposal_id,submission_id,id DESC);

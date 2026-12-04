ALTER TABLE proposals DROP CONSTRAINT proposals_status_check,
  ADD COLUMN cancelled_from text CHECK (cancelled_from IN ('draft','submitted','returned')),
  ADD CONSTRAINT proposals_status_check CHECK (status IN ('draft','submitted','approved','returned','rejected','cancelled')),
  ADD CHECK ((status='cancelled')=(cancelled_from IS NOT NULL));

ALTER TABLE proposal_events DROP CONSTRAINT proposal_events_event_check,
  ADD CONSTRAINT proposal_events_event_check
    CHECK (event IN ('created','submitted','approved','returned','rejected','cancelled','withdrawn','delegated','reminded','overdue_reminded')),
  ADD CHECK (event<>'cancelled' OR (note IS NOT NULL AND btrim(note)<>''));

CREATE OR REPLACE FUNCTION can_view_proposal(viewer_id bigint, target_id bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM proposals p WHERE p.id=target_id AND
    (p.author_id=viewer_id OR (p.status<>'draft' AND p.cancelled_from IS DISTINCT FROM 'draft' AND (
      EXISTS (SELECT 1 FROM proposal_watchers w WHERE w.proposal_id=p.id AND w.employee_id=viewer_id)
      OR (can_review_proposal(viewer_id) AND EXISTS (SELECT 1 FROM proposal_reviewers r
        WHERE r.proposal_id=p.id AND r.employee_id=viewer_id AND r.stage<=p.review_stage))
    ))));
$$;

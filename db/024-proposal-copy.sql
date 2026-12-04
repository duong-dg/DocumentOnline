ALTER TABLE proposals ADD COLUMN copied_from_id bigint REFERENCES proposals(id),
  ADD CHECK (copied_from_id IS NULL OR copied_from_id<>id);

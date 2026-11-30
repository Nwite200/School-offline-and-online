-- Migration 0002: track when admission cycles were created
-- SQLite does not allow a non-constant default when adding a column, so the
-- column starts nullable and existing rows are backfilled immediately.
ALTER TABLE admission_cycles ADD COLUMN created_at TEXT;
UPDATE admission_cycles SET created_at = datetime('now') WHERE created_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_admission_cycles_inst ON admission_cycles(institution_id, created_at);

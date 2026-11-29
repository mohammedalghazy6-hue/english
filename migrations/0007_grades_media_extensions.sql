ALTER TABLE media
  ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'
  CHECK (visibility IN ('private', 'public'));

ALTER TABLE media
  ADD COLUMN replaced_at TEXT;

CREATE INDEX IF NOT EXISTS idx_media_visibility
  ON media(visibility, teacher_id);

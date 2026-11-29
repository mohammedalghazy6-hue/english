ALTER TABLE activities
  ADD COLUMN show_grades INTEGER NOT NULL DEFAULT 0
  CHECK (show_grades IN (0, 1));

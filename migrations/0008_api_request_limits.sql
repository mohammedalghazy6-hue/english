CREATE TABLE IF NOT EXISTS api_request_limits (
  key_hash TEXT NOT NULL,
  scope TEXT NOT NULL,
  window_start TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count >= 1),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (key_hash, scope, window_start)
);

CREATE INDEX IF NOT EXISTS idx_api_request_limits_cleanup
  ON api_request_limits(updated_at);

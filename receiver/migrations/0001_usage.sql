CREATE TABLE usage (
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ms INTEGER NOT NULL CHECK (ms >= 0),
  errors INTEGER NOT NULL CHECK (errors IN (0, 1)),
  input_tokens INTEGER NOT NULL CHECK (input_tokens >= 0),
  cache_write_tokens INTEGER NOT NULL CHECK (cache_write_tokens >= 0),
  cache_read_tokens INTEGER NOT NULL CHECK (cache_read_tokens >= 0),
  output_tokens INTEGER NOT NULL CHECK (output_tokens >= 0)
) STRICT;

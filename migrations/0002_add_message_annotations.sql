ALTER TABLE messages ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE messages ADD COLUMN note TEXT;
ALTER TABLE messages ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN updated_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_messages_pinned
	ON messages (is_pinned DESC, sent_at DESC, id DESC);

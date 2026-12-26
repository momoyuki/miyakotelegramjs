CREATE TABLE IF NOT EXISTS messages (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	update_id INTEGER,
	message_id INTEGER,
	chat_id TEXT NOT NULL,
	chat_title TEXT,
	sender_id TEXT,
	sender_username TEXT,
	sender_name TEXT,
	raw_text TEXT NOT NULL,
	links_json TEXT NOT NULL DEFAULT '[]',
	fixup_links_json TEXT NOT NULL DEFAULT '[]',
	has_links INTEGER NOT NULL DEFAULT 0,
	sent_at INTEGER NOT NULL,
	received_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_update_id
	ON messages (update_id)
	WHERE update_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_messages_sent_at
	ON messages (sent_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_sender_id
	ON messages (sender_id, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_has_links
	ON messages (has_links, sent_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_chat_id
	ON messages (chat_id, sent_at DESC);

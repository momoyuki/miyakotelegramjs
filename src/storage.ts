import type { ExtractedLinks } from './repair';

export interface TelegramUser {
	id: number;
	first_name?: string;
	last_name?: string;
	username?: string;
}

export interface TelegramChat {
	id: number | string;
	title?: string;
	username?: string;
	type?: string;
}

export interface TelegramMessage {
	message_id?: number;
	date?: number;
	text?: string;
	from?: TelegramUser;
	sender_chat?: TelegramChat;
	chat: TelegramChat;
}

export interface TelegramUpdate {
	update_id?: number;
	message?: TelegramMessage;
}

export interface MessageRecordInput {
	update_id: number | null;
	message_id: number | null;
	chat_id: string;
	chat_title: string | null;
	sender_id: string | null;
	sender_username: string | null;
	sender_name: string | null;
	raw_text: string;
	links_json: string;
	fixup_links_json: string;
	has_links: 0 | 1;
	sent_at: number;
	received_at: number;
}

export interface StoredMessage {
	id: number;
	update_id: number | null;
	message_id: number | null;
	chat_id: string;
	chat_title: string | null;
	sender_id: string | null;
	sender_username: string | null;
	sender_name: string | null;
	raw_text: string;
	links: string[];
	fixup_links: string[];
	has_links: boolean;
	sent_at: number;
	received_at: number;
}

export interface MessageQueryParams {
	q?: string;
	sender?: string;
	chatId?: string;
	onlyLinks?: boolean;
	fromMs?: number;
	toMs?: number;
	page: number;
	limit: number;
}

export interface MessageSummary {
	total_messages: number;
	messages_with_links: number;
	unique_senders: number;
}

export interface MessageQueryResult {
	summary: MessageSummary;
	pagination: {
		page: number;
		limit: number;
		total: number;
		total_pages: number;
	};
	items: StoredMessage[];
}

interface MessageRow {
	id: number;
	update_id: number | null;
	message_id: number | null;
	chat_id: string;
	chat_title: string | null;
	sender_id: string | null;
	sender_username: string | null;
	sender_name: string | null;
	raw_text: string;
	links_json: string;
	fixup_links_json: string;
	has_links: number;
	sent_at: number;
	received_at: number;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const RE_INTEGER_STR = /^-?\d+$/;
const RE_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const RE_LIKE_SPECIAL = /[\\%_]/g;

function escapeLike(value: string): string {
	return value.replace(RE_LIKE_SPECIAL, '\\$&');
}

function parseTimestamp(raw: string | null, isEndOfDay: boolean): number | undefined {
	if (raw === null) return undefined;
	const trimmed = raw.trim();
	if (trimmed.length === 0) return undefined;

	if (RE_INTEGER_STR.test(trimmed)) {
		const num = Number(trimmed);
		return Number.isFinite(num) ? num : undefined;
	}

	const normalized = RE_DATE_ONLY.test(trimmed) ? trimmed + (isEndOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z') : trimmed;
	const parsed = Date.parse(normalized);
	return Number.isFinite(parsed) ? parsed : undefined;
}

function parsePositiveInt(raw: string | null, fallback: number): number {
	if (raw === null) return fallback;
	const trimmed = raw.trim();
	if (!/^\d+$/.test(trimmed)) return fallback;
	const parsed = Number.parseInt(trimmed, 10);
	return parsed >= 1 ? parsed : fallback;
}

function safeParseStringArray(raw: string): string[] {
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((item): item is string => typeof item === 'string');
	} catch {
		return [];
	}
}

export function buildMessageRecord(update: TelegramUpdate, extracted: ExtractedLinks | null, nowMs = Date.now()): MessageRecordInput {
	const message = update.message!;
	const from = message.from;
	const senderChat = message.sender_chat;
	const chat = message.chat;

	let senderId: string | null = null;
	if (from?.id !== undefined && from?.id !== null) {
		senderId = String(from.id);
	} else if (senderChat?.id !== undefined && senderChat?.id !== null) {
		senderId = String(senderChat.id);
	}

	const senderUsername = from?.username ?? senderChat?.username ?? null;

	let senderName: string | null = null;
	if (from) {
		const parts: string[] = [];
		if (from.first_name) parts.push(from.first_name);
		if (from.last_name) parts.push(from.last_name);
		senderName = parts.length > 0 ? parts.join(' ') : null;
	} else if (senderChat?.title) {
		senderName = senderChat.title;
	}

	const links = extracted?.links ?? [];
	const fixupLinks = extracted?.linkx ?? [];
	const hasLinks: 0 | 1 = links.length > 0 || fixupLinks.length > 0 ? 1 : 0;

	const sentAt = typeof message.date === 'number' && Number.isFinite(message.date) ? Math.trunc(message.date * 1000) : nowMs;

	return {
		update_id: typeof update.update_id === 'number' && Number.isFinite(update.update_id) ? Math.trunc(update.update_id) : null,
		message_id: typeof message.message_id === 'number' && Number.isFinite(message.message_id) ? Math.trunc(message.message_id) : null,
		chat_id: String(chat.id),
		chat_title: chat.title ?? chat.username ?? null,
		sender_id: senderId,
		sender_username: senderUsername,
		sender_name: senderName,
		raw_text: message.text!,
		links_json: JSON.stringify(links),
		fixup_links_json: JSON.stringify(fixupLinks),
		has_links: hasLinks,
		sent_at: sentAt,
		received_at: nowMs,
	};
}

export async function saveMessage(db: D1Database, record: MessageRecordInput): Promise<void> {
	await db
		.prepare(
			`INSERT OR IGNORE INTO messages (
				update_id, message_id, chat_id, chat_title,
				sender_id, sender_username, sender_name,
				raw_text, links_json, fixup_links_json, has_links,
				sent_at, received_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			record.update_id,
			record.message_id,
			record.chat_id,
			record.chat_title,
			record.sender_id,
			record.sender_username,
			record.sender_name,
			record.raw_text,
			record.links_json,
			record.fixup_links_json,
			record.has_links,
			record.sent_at,
			record.received_at
		)
		.run();
}

export function parseMessageQueryParams(searchParams: URLSearchParams): MessageQueryParams {
	const qRaw = searchParams.get('q')?.trim();
	const senderRaw = searchParams.get('sender')?.trim();
	const chatIdRaw = searchParams.get('chat_id')?.trim();
	const onlyLinksRaw = searchParams.get('only_links')?.trim().toLowerCase();
	const limit = Math.min(parsePositiveInt(searchParams.get('limit'), DEFAULT_LIMIT), MAX_LIMIT);
	const page = parsePositiveInt(searchParams.get('page'), 1);

	return {
		q: qRaw && qRaw.length > 0 ? qRaw : undefined,
		sender: senderRaw && senderRaw.length > 0 ? senderRaw : undefined,
		chatId: chatIdRaw && chatIdRaw.length > 0 ? chatIdRaw : undefined,
		onlyLinks: onlyLinksRaw === '1' || onlyLinksRaw === 'true',
		fromMs: parseTimestamp(searchParams.get('from'), false),
		toMs: parseTimestamp(searchParams.get('to'), true),
		page,
		limit,
	};
}

export async function queryMessages(db: D1Database, params: MessageQueryParams): Promise<MessageQueryResult> {
	const whereClauses: string[] = [];
	const bindings: unknown[] = [];

	if (params.q !== undefined) {
		const likePattern = `%${escapeLike(params.q)}%`;
		whereClauses.push(
			`(raw_text LIKE ? ESCAPE '\\' OR links_json LIKE ? ESCAPE '\\' OR fixup_links_json LIKE ? ESCAPE '\\' OR sender_name LIKE ? ESCAPE '\\' OR sender_username LIKE ? ESCAPE '\\' OR sender_id LIKE ? ESCAPE '\\')`
		);
		bindings.push(likePattern, likePattern, likePattern, likePattern, likePattern, likePattern);
	}

	if (params.sender !== undefined) {
		const likePattern = `%${escapeLike(params.sender)}%`;
		whereClauses.push(`(sender_id = ? OR sender_username LIKE ? ESCAPE '\\' OR sender_name LIKE ? ESCAPE '\\')`);
		bindings.push(params.sender, likePattern, likePattern);
	}

	if (params.chatId !== undefined) {
		whereClauses.push('chat_id = ?');
		bindings.push(params.chatId);
	}

	if (params.onlyLinks) {
		whereClauses.push('has_links = 1');
	}

	if (params.fromMs !== undefined) {
		whereClauses.push('sent_at >= ?');
		bindings.push(params.fromMs);
	}

	if (params.toMs !== undefined) {
		whereClauses.push('sent_at <= ?');
		bindings.push(params.toMs);
	}

	const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
	const offset = (params.page - 1) * params.limit;

	const countStmt = db.prepare(`SELECT COUNT(*) AS total FROM messages ${whereSql}`).bind(...bindings);
	const rowsStmt = db
		.prepare(
			`SELECT
				id, update_id, message_id, chat_id, chat_title,
				sender_id, sender_username, sender_name,
				raw_text, links_json, fixup_links_json, has_links,
				sent_at, received_at
			FROM messages
			${whereSql}
			ORDER BY sent_at DESC, id DESC
			LIMIT ? OFFSET ?`
		)
		.bind(...bindings, params.limit, offset);
	const summaryStmt = db.prepare(
		`SELECT
			COUNT(*) AS total_messages,
			COALESCE(SUM(has_links), 0) AS messages_with_links,
			COUNT(DISTINCT COALESCE(sender_id, sender_name, chat_id)) AS unique_senders
		FROM messages`
	);

	const [countRes, rowsRes, summaryRes] = await db.batch([countStmt, rowsStmt, summaryStmt]);
	const totalRow = (countRes.results[0] as { total?: number } | undefined) ?? { total: 0 };
	const total = Number(totalRow.total ?? 0);
	const totalPages = total > 0 ? Math.ceil(total / params.limit) : 1;

	const summaryRow = (summaryRes.results[0] as Partial<MessageSummary> | undefined) ?? {};
	const summary: MessageSummary = {
		total_messages: Number(summaryRow.total_messages ?? 0),
		messages_with_links: Number(summaryRow.messages_with_links ?? 0),
		unique_senders: Number(summaryRow.unique_senders ?? 0),
	};

	const items: StoredMessage[] = (rowsRes.results as MessageRow[]).map((row) => ({
		id: row.id,
		update_id: row.update_id,
		message_id: row.message_id,
		chat_id: row.chat_id,
		chat_title: row.chat_title,
		sender_id: row.sender_id,
		sender_username: row.sender_username,
		sender_name: row.sender_name,
		raw_text: row.raw_text,
		links: safeParseStringArray(row.links_json),
		fixup_links: safeParseStringArray(row.fixup_links_json),
		has_links: row.has_links === 1,
		sent_at: row.sent_at,
		received_at: row.received_at,
	}));

	return {
		summary,
		pagination: {
			page: params.page,
			limit: params.limit,
			total,
			total_pages: totalPages,
		},
		items,
	};
}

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
	tags: string[];
	note: string | null;
	is_pinned: boolean;
	updated_at: number | null;
}

export interface MessageQueryParams {
	q?: string;
	sender?: string;
	chatId?: string;
	onlyLinks?: boolean;
	tag?: string;
	pinnedOnly?: boolean;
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
	pinned_total: number;
	pagination: {
		page: number;
		limit: number;
		total: number;
		total_pages: number;
	};
	items: StoredMessage[];
}

export interface ChatFilterOption {
	chat_id: string;
	chat_title: string | null;
	message_count: number;
	last_sent_at: number;
}

export interface TagFilterOption {
	tag: string;
	count: number;
}

export interface FilterOptionsResult {
	chats: ChatFilterOption[];
	tags: TagFilterOption[];
}

export interface DailyStat {
	date: string;
	total: number;
	with_links: number;
}

export interface DomainStat {
	domain: string;
	label: string;
	count: number;
}

export interface TopSenderStat {
	sender_id: string | null;
	sender_name: string | null;
	sender_username: string | null;
	message_count: number;
	link_count: number;
}

export interface TopChatStat {
	chat_id: string;
	chat_title: string | null;
	message_count: number;
	link_count: number;
}

export interface AnalyticsResult {
	overview: {
		total_messages: number;
		messages_with_links: number;
		unique_senders: number;
		pinned_messages: number;
		total_links: number;
	};
	daily: DailyStat[];
	domains: DomainStat[];
	domains_sampled: boolean;
	top_senders: TopSenderStat[];
	top_chats: TopChatStat[];
}

export interface MessageAnnotationPatch {
	tags?: string[];
	note?: string | null;
	is_pinned?: boolean;
}

export interface ExportResult {
	items: StoredMessage[];
	total: number;
	truncated: boolean;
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
	tags_json?: string | null;
	note?: string | null;
	is_pinned?: number | null;
	updated_at?: number | null;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const DEFAULT_EXPORT_LIMIT = 5000;
const MAX_EXPORT_LIMIT = 10000;
const ANALYTICS_DOMAIN_SAMPLE_LIMIT = 5000;
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 32;
const MAX_NOTE_LENGTH = 1000;
const RE_INTEGER_STR = /^-?\d+$/;
const RE_PURE_SIGNED_NUMBER = /^-?\d+(?:\.\d+)?$/;
const RE_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const RE_LIKE_SPECIAL = /[\\%_]/g;
const RE_CTRL_CHARS = /[\x00-\x1f\x7f]/g;
const RE_CSV_FORMULA_START = /^[\t\r=+\-@]/;
const RE_CSV_CTRL_START = /^[\t\r]/;
const RE_CSV_NEEDS_QUOTE = /[,"\r\n]/;

const ANNOTATION_COLUMNS: ReadonlyArray<{ name: string; ddl: string }> = [
	{ name: 'tags_json', ddl: "ALTER TABLE messages ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'" },
	{ name: 'note', ddl: 'ALTER TABLE messages ADD COLUMN note TEXT' },
	{ name: 'is_pinned', ddl: 'ALTER TABLE messages ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0' },
	{ name: 'updated_at', ddl: 'ALTER TABLE messages ADD COLUMN updated_at INTEGER' },
];

const SELECT_MESSAGE_COLUMNS = `id, update_id, message_id, chat_id, chat_title,
	sender_id, sender_username, sender_name,
	raw_text, links_json, fixup_links_json, has_links,
	sent_at, received_at,
	tags_json, note, is_pinned, updated_at`;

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

function isMissingAnnotationColumnError(err: unknown): boolean {
	const msg = String(err).toLowerCase();
	if (!msg.includes('no such column')) return false;
	return ANNOTATION_COLUMNS.some((col) => msg.includes(col.name));
}

async function ensureAnnotationColumns(db: D1Database): Promise<boolean> {
	const info = await db.prepare('PRAGMA table_info(messages)').all<{ name?: string }>();
	if (!info.results || info.results.length === 0) {
		return false;
	}

	const existing = new Set<string>();
	for (const row of info.results) {
		if (typeof row.name === 'string') existing.add(row.name);
	}

	for (const col of ANNOTATION_COLUMNS) {
		if (existing.has(col.name)) continue;
		try {
			await db.prepare(col.ddl).run();
		} catch (err) {
			if (!/duplicate column name/i.test(String(err))) {
				throw err;
			}
		}
	}

	await db.prepare('CREATE INDEX IF NOT EXISTS idx_messages_pinned ON messages (is_pinned DESC, sent_at DESC, id DESC)').run();
	return true;
}

async function withAnnotationSchemaFallback<T>(db: D1Database, fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		if (!isMissingAnnotationColumnError(err)) throw err;
		const ensured = await ensureAnnotationColumns(db);
		if (!ensured) throw err;
		return await fn();
	}
}

function rowToStoredMessage(row: MessageRow): StoredMessage {
	return {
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
		tags: safeParseStringArray(row.tags_json ?? '[]'),
		note: row.note ?? null,
		is_pinned: row.is_pinned === 1,
		updated_at: row.updated_at ?? null,
	};
}

function buildFilterWhere(params: Omit<MessageQueryParams, 'page' | 'limit'>): {
	whereClauses: string[];
	whereSql: string;
	bindings: unknown[];
} {
	const whereClauses: string[] = [];
	const bindings: unknown[] = [];

	if (params.q !== undefined) {
		const likePattern = `%${escapeLike(params.q)}%`;
		whereClauses.push(
			`(raw_text LIKE ? ESCAPE '\\' OR links_json LIKE ? ESCAPE '\\' OR fixup_links_json LIKE ? ESCAPE '\\' OR sender_name LIKE ? ESCAPE '\\' OR sender_username LIKE ? ESCAPE '\\' OR sender_id LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' OR tags_json LIKE ? ESCAPE '\\')`
		);
		bindings.push(likePattern, likePattern, likePattern, likePattern, likePattern, likePattern, likePattern, likePattern);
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

	if (params.pinnedOnly) {
		whereClauses.push('is_pinned = 1');
	}

	if (params.tag !== undefined) {
		whereClauses.push('EXISTS (SELECT 1 FROM json_each(messages.tags_json) WHERE lower(json_each.value) = lower(?))');
		bindings.push(params.tag);
	}

	if (params.fromMs !== undefined) {
		whereClauses.push('sent_at >= ?');
		bindings.push(params.fromMs);
	}

	if (params.toMs !== undefined) {
		whereClauses.push('sent_at <= ?');
		bindings.push(params.toMs);
	}

	return {
		whereClauses,
		whereSql: whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '',
		bindings,
	};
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
	const tagRaw = searchParams.get('tag')?.trim().replace(/^#+/, '').trim();
	const onlyLinksRaw = searchParams.get('only_links')?.trim().toLowerCase();
	const pinnedRaw = searchParams.get('pinned')?.trim().toLowerCase();
	const limit = Math.min(parsePositiveInt(searchParams.get('limit'), DEFAULT_LIMIT), MAX_LIMIT);
	const page = parsePositiveInt(searchParams.get('page'), 1);

	return {
		q: qRaw && qRaw.length > 0 ? qRaw : undefined,
		sender: senderRaw && senderRaw.length > 0 ? senderRaw : undefined,
		chatId: chatIdRaw && chatIdRaw.length > 0 ? chatIdRaw : undefined,
		tag: tagRaw && tagRaw.length > 0 ? tagRaw : undefined,
		onlyLinks: onlyLinksRaw === '1' || onlyLinksRaw === 'true',
		pinnedOnly: pinnedRaw === '1' || pinnedRaw === 'true',
		fromMs: parseTimestamp(searchParams.get('from'), false),
		toMs: parseTimestamp(searchParams.get('to'), true),
		page,
		limit,
	};
}

export async function queryMessages(db: D1Database, params: MessageQueryParams): Promise<MessageQueryResult> {
	return withAnnotationSchemaFallback(db, async () => {
		const { whereSql, bindings } = buildFilterWhere(params);
		const offset = (params.page - 1) * params.limit;

		const countStmt = db.prepare(`SELECT COUNT(*) AS total FROM messages ${whereSql}`).bind(...bindings);
		const rowsStmt = db
			.prepare(
				`SELECT ${SELECT_MESSAGE_COLUMNS}
				FROM messages
				${whereSql}
				ORDER BY is_pinned DESC, sent_at DESC, id DESC
				LIMIT ? OFFSET ?`
			)
			.bind(...bindings, params.limit, offset);
		const summaryStmt = db.prepare(
			`SELECT
				COUNT(*) AS total_messages,
				COALESCE(SUM(has_links), 0) AS messages_with_links,
				COUNT(DISTINCT COALESCE(sender_id, sender_name, chat_id)) AS unique_senders,
				COALESCE(SUM(is_pinned), 0) AS pinned_messages
			FROM messages`
		);

		const [countRes, rowsRes, summaryRes] = await db.batch([countStmt, rowsStmt, summaryStmt]);
		const totalRow = (countRes.results[0] as { total?: number } | undefined) ?? { total: 0 };
		const total = Number(totalRow.total ?? 0);
		const totalPages = total > 0 ? Math.ceil(total / params.limit) : 1;

		const summaryRow = (summaryRes.results[0] as (Partial<MessageSummary> & { pinned_messages?: number }) | undefined) ?? {};
		const summary: MessageSummary = {
			total_messages: Number(summaryRow.total_messages ?? 0),
			messages_with_links: Number(summaryRow.messages_with_links ?? 0),
			unique_senders: Number(summaryRow.unique_senders ?? 0),
		};
		const pinnedTotal = Number(summaryRow.pinned_messages ?? 0);

		const items: StoredMessage[] = (rowsRes.results as MessageRow[]).map(rowToStoredMessage);

		return {
			summary,
			pinned_total: pinnedTotal,
			pagination: {
				page: params.page,
				limit: params.limit,
				total,
				total_pages: totalPages,
			},
			items,
		};
	});
}

export async function queryFilterOptions(db: D1Database): Promise<FilterOptionsResult> {
	return withAnnotationSchemaFallback(db, async () => {
		const chatsStmt = db.prepare(
			`SELECT chat_id, MAX(chat_title) AS chat_title, COUNT(*) AS message_count, MAX(sent_at) AS last_sent_at
			FROM messages
			GROUP BY chat_id
			ORDER BY last_sent_at DESC
			LIMIT 200`
		);
		const tagsStmt = db.prepare(
			`SELECT json_each.value AS tag, COUNT(*) AS count
			FROM messages, json_each(messages.tags_json)
			WHERE messages.tags_json != '[]'
			GROUP BY json_each.value
			ORDER BY count DESC, tag ASC
			LIMIT 100`
		);

		const [chatsRes, tagsRes] = await db.batch([chatsStmt, tagsStmt]);
		const chats: ChatFilterOption[] = (
			chatsRes.results as Array<{
				chat_id: string;
				chat_title: string | null;
				message_count: number;
				last_sent_at: number;
			}>
		).map((row) => ({
			chat_id: String(row.chat_id),
			chat_title: row.chat_title ?? null,
			message_count: Number(row.message_count ?? 0),
			last_sent_at: Number(row.last_sent_at ?? 0),
		}));

		const tags: TagFilterOption[] = (tagsRes.results as Array<{ tag: string; count: number }>).map((row) => ({
			tag: String(row.tag),
			count: Number(row.count ?? 0),
		}));

		return { chats, tags };
	});
}

function matchesDomain(host: string, base: string): boolean {
	return host === base || host.endsWith('.' + base);
}

function classifyLinkDomain(rawUrl: string): { domain: string; label: string } {
	let host = '';
	try {
		host = new URL(rawUrl).hostname.toLowerCase();
	} catch {
		return { domain: 'other', label: 'อื่นๆ' };
	}
	if (!host) return { domain: 'other', label: 'อื่นๆ' };
	if (host.startsWith('www.')) host = host.slice(4);

	if (
		matchesDomain(host, 'x.com') ||
		matchesDomain(host, 'twitter.com') ||
		matchesDomain(host, 'vxtwitter.com') ||
		matchesDomain(host, 'fixupx.com') ||
		matchesDomain(host, 'cunnyx.com') ||
		matchesDomain(host, 'fxtwitter.com') ||
		matchesDomain(host, 'fixvx.com') ||
		matchesDomain(host, 'twittpr.com')
	) {
		return { domain: 'x.com', label: 'X / Twitter' };
	}
	if (matchesDomain(host, 'pixiv.net') || matchesDomain(host, 'phixiv.net')) {
		return { domain: 'pixiv.net', label: 'Pixiv' };
	}
	if (matchesDomain(host, 'discord.gg') || matchesDomain(host, 'discord.com')) {
		return { domain: 'discord.gg', label: 'Discord' };
	}
	if (
		matchesDomain(host, 'youtube.com') ||
		matchesDomain(host, 'youtu.be') ||
		matchesDomain(host, 'youtube-nocookie.com')
	) {
		return { domain: 'youtube.com', label: 'YouTube' };
	}
	if (
		matchesDomain(host, 'instagram.com') ||
		matchesDomain(host, 'ddinstagram.com') ||
		matchesDomain(host, 'kkinstagram.com')
	) {
		return { domain: 'instagram.com', label: 'Instagram' };
	}
	if (matchesDomain(host, 'tiktok.com') || matchesDomain(host, 'vxtiktok.com') || matchesDomain(host, 'tnktok.com')) {
		return { domain: 'tiktok.com', label: 'TikTok' };
	}
	if (matchesDomain(host, 'facebook.com') || matchesDomain(host, 'fb.com') || matchesDomain(host, 'fb.watch')) {
		return { domain: 'facebook.com', label: 'Facebook' };
	}
	if (matchesDomain(host, 'reddit.com') || matchesDomain(host, 'redd.it') || matchesDomain(host, 'rxddit.com')) {
		return { domain: 'reddit.com', label: 'Reddit' };
	}
	if (matchesDomain(host, 'threads.net') || matchesDomain(host, 'threads.com')) {
		return { domain: 'threads.net', label: 'Threads' };
	}
	if (host === 'shp.ee' || /(?:^|\.)shopee\./.test(host)) {
		return { domain: 'shopee', label: 'Shopee' };
	}
	if (/(?:^|\.)lazada\./.test(host)) {
		return { domain: 'lazada', label: 'Lazada' };
	}
	if (matchesDomain(host, 'bilibili.com') || matchesDomain(host, 'b23.tv')) {
		return { domain: 'bilibili.com', label: 'Bilibili' };
	}
	if (matchesDomain(host, 'spotify.com')) {
		return { domain: 'spotify.com', label: 'Spotify' };
	}

	return { domain: host, label: host };
}

export async function queryAnalytics(
	db: D1Database,
	params: Omit<MessageQueryParams, 'page' | 'limit'>,
	tzOffsetMinutes = 0
): Promise<AnalyticsResult> {
	return withAnnotationSchemaFallback(db, async () => {
		const clampedTz = Number.isFinite(tzOffsetMinutes) ? Math.max(-720, Math.min(840, Math.trunc(tzOffsetMinutes))) : 0;
		const tzOffsetMs = clampedTz * 60_000;
		const { whereClauses, whereSql, bindings } = buildFilterWhere(params);

		const overviewStmt = db
			.prepare(
				`SELECT
					COUNT(*) AS total_messages,
					COALESCE(SUM(has_links), 0) AS messages_with_links,
					COUNT(DISTINCT COALESCE(sender_id, sender_name, chat_id)) AS unique_senders,
					COALESCE(SUM(is_pinned), 0) AS pinned_messages
				FROM messages
				${whereSql}`
			)
			.bind(...bindings);

		const dailyStmt = db
			.prepare(
				`SELECT
					strftime('%Y-%m-%d', (sent_at + ?) / 1000, 'unixepoch') AS date,
					COUNT(*) AS total,
					COALESCE(SUM(has_links), 0) AS with_links
				FROM messages
				${whereSql}
				GROUP BY date
				ORDER BY date DESC
				LIMIT 366`
			)
			.bind(tzOffsetMs, ...bindings);

		const topSendersStmt = db
			.prepare(
				`SELECT
					MAX(sender_id) AS sender_id,
					MAX(sender_name) AS sender_name,
					MAX(sender_username) AS sender_username,
					COUNT(*) AS message_count,
					COALESCE(SUM(has_links), 0) AS link_count
				FROM messages
				${whereSql}
				GROUP BY COALESCE(sender_id, sender_name, chat_id)
				ORDER BY message_count DESC, link_count DESC
				LIMIT 10`
			)
			.bind(...bindings);

		const topChatsStmt = db
			.prepare(
				`SELECT
					chat_id,
					MAX(chat_title) AS chat_title,
					COUNT(*) AS message_count,
					COALESCE(SUM(has_links), 0) AS link_count
				FROM messages
				${whereSql}
				GROUP BY chat_id
				ORDER BY message_count DESC, link_count DESC
				LIMIT 10`
			)
			.bind(...bindings);

		const linksWhereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')} AND has_links = 1` : 'WHERE has_links = 1';
		const linksStmt = db
			.prepare(
				`SELECT links_json
				FROM messages
				${linksWhereSql}
				ORDER BY sent_at DESC, id DESC
				LIMIT ?`
			)
			.bind(...bindings, ANALYTICS_DOMAIN_SAMPLE_LIMIT + 1);

		const [overviewRes, dailyRes, topSendersRes, topChatsRes, linksRes] = await db.batch([
			overviewStmt,
			dailyStmt,
			topSendersStmt,
			topChatsStmt,
			linksStmt,
		]);

		const ovRow =
			(overviewRes.results[0] as
				| {
						total_messages?: number;
						messages_with_links?: number;
						unique_senders?: number;
						pinned_messages?: number;
				  }
				| undefined) ?? {};

		const daily: DailyStat[] = (dailyRes.results as Array<{ date: string; total: number; with_links: number }>)
			.map((row) => ({
				date: String(row.date),
				total: Number(row.total ?? 0),
				with_links: Number(row.with_links ?? 0),
			}))
			.reverse();

		const topSenders: TopSenderStat[] = (
			topSendersRes.results as Array<{
				sender_id: string | null;
				sender_name: string | null;
				sender_username: string | null;
				message_count: number;
				link_count: number;
			}>
		).map((row) => ({
			sender_id: row.sender_id ?? null,
			sender_name: row.sender_name ?? null,
			sender_username: row.sender_username ?? null,
			message_count: Number(row.message_count ?? 0),
			link_count: Number(row.link_count ?? 0),
		}));

		const topChats: TopChatStat[] = (
			topChatsRes.results as Array<{
				chat_id: string;
				chat_title: string | null;
				message_count: number;
				link_count: number;
			}>
		).map((row) => ({
			chat_id: String(row.chat_id),
			chat_title: row.chat_title ?? null,
			message_count: Number(row.message_count ?? 0),
			link_count: Number(row.link_count ?? 0),
		}));

		const rawLinkRows = linksRes.results as Array<{ links_json: string }>;
		const domainsSampled = rawLinkRows.length > ANALYTICS_DOMAIN_SAMPLE_LIMIT;
		const sampleRows = domainsSampled ? rawLinkRows.slice(0, ANALYTICS_DOMAIN_SAMPLE_LIMIT) : rawLinkRows;

		const domainCounts = new Map<string, DomainStat>();
		let totalLinks = 0;

		for (const row of sampleRows) {
			const urls = safeParseStringArray(row.links_json);
			for (const url of urls) {
				totalLinks++;
				const info = classifyLinkDomain(url);
				const prev = domainCounts.get(info.domain);
				if (prev) {
					prev.count++;
				} else {
					domainCounts.set(info.domain, { domain: info.domain, label: info.label, count: 1 });
				}
			}
		}

		const sortedDomains = Array.from(domainCounts.values()).sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
		let domains: DomainStat[];
		if (sortedDomains.length > 10) {
			const top10 = sortedDomains.slice(0, 10);
			let otherCount = 0;
			for (let i = 10; i < sortedDomains.length; i++) {
				otherCount += sortedDomains[i].count;
			}
			const existingOther = top10.find((d) => d.domain === 'other');
			if (existingOther) {
				existingOther.count += otherCount;
				top10.sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
			} else if (otherCount > 0) {
				top10.push({ domain: 'other', label: 'อื่นๆ', count: otherCount });
			}
			domains = top10;
		} else {
			domains = sortedDomains;
		}

		return {
			overview: {
				total_messages: Number(ovRow.total_messages ?? 0),
				messages_with_links: Number(ovRow.messages_with_links ?? 0),
				unique_senders: Number(ovRow.unique_senders ?? 0),
				pinned_messages: Number(ovRow.pinned_messages ?? 0),
				total_links: totalLinks,
			},
			daily,
			domains,
			domains_sampled: domainsSampled,
			top_senders: topSenders,
			top_chats: topChats,
		};
	});
}

export async function exportMessages(
	db: D1Database,
	params: Omit<MessageQueryParams, 'page' | 'limit'>,
	maxRows = DEFAULT_EXPORT_LIMIT
): Promise<ExportResult> {
	return withAnnotationSchemaFallback(db, async () => {
		const safeLimit = Number.isFinite(maxRows) ? Math.max(1, Math.min(MAX_EXPORT_LIMIT, Math.trunc(maxRows))) : DEFAULT_EXPORT_LIMIT;
		const { whereSql, bindings } = buildFilterWhere(params);

		const countStmt = db.prepare(`SELECT COUNT(*) AS total FROM messages ${whereSql}`).bind(...bindings);
		const rowsStmt = db
			.prepare(
				`SELECT ${SELECT_MESSAGE_COLUMNS}
				FROM messages
				${whereSql}
				ORDER BY is_pinned DESC, sent_at DESC, id DESC
				LIMIT ?`
			)
			.bind(...bindings, safeLimit);

		const [countRes, rowsRes] = await db.batch([countStmt, rowsStmt]);
		const totalRow = (countRes.results[0] as { total?: number } | undefined) ?? { total: 0 };
		const total = Number(totalRow.total ?? 0);
		const items = (rowsRes.results as MessageRow[]).map(rowToStoredMessage);

		return {
			items,
			total,
			truncated: total > items.length,
		};
	});
}

function escapeCsvCell(value: unknown): string {
	if (value === null || value === undefined) return '';
	const str = String(value);
	if (str.length === 0) return '';

	const isPureSignedNumber = RE_PURE_SIGNED_NUMBER.test(str);
	const safe =
		!isPureSignedNumber && (RE_CSV_FORMULA_START.test(str.trimStart()) || RE_CSV_CTRL_START.test(str)) ? "'" + str : str;

	if (RE_CSV_NEEDS_QUOTE.test(safe)) {
		return '"' + safe.replace(/"/g, '""') + '"';
	}
	return safe;
}

function toIsoSafe(ms: number): string {
	const dt = new Date(ms);
	return Number.isFinite(dt.getTime()) ? dt.toISOString() : '';
}

export function formatMessagesCsv(items: StoredMessage[]): string {
	const header = [
		'id',
		'sent_at_iso',
		'received_at_iso',
		'chat_id',
		'chat_title',
		'sender_id',
		'sender_username',
		'sender_name',
		'raw_text',
		'links',
		'fixup_links',
		'has_links',
		'is_pinned',
		'tags',
		'note',
	].join(',');

	const lines: string[] = [header];
	for (const item of items) {
		lines.push(
			[
				item.id,
				toIsoSafe(item.sent_at),
				toIsoSafe(item.received_at),
				item.chat_id,
				item.chat_title,
				item.sender_id,
				item.sender_username,
				item.sender_name,
				item.raw_text,
				item.links.join(' | '),
				item.fixup_links.join(' | '),
				item.has_links ? 1 : 0,
				item.is_pinned ? 1 : 0,
				item.tags.join(', '),
				item.note,
			]
				.map(escapeCsvCell)
				.join(',')
		);
	}

	return '\uFEFF' + lines.join('\r\n');
}

export function validateAnnotationPatch(
	body: unknown
): { ok: true; patch: MessageAnnotationPatch } | { ok: false; error: string } {
	if (typeof body !== 'object' || body === null || Array.isArray(body)) {
		return { ok: false, error: 'Request body must be a JSON object.' };
	}

	const obj = body as Record<string, unknown>;
	const hasTags = Object.prototype.hasOwnProperty.call(obj, 'tags') && obj.tags !== undefined;
	const hasNote = Object.prototype.hasOwnProperty.call(obj, 'note') && obj.note !== undefined;
	const hasPinned = Object.prototype.hasOwnProperty.call(obj, 'is_pinned') && obj.is_pinned !== undefined;

	if (!hasTags && !hasNote && !hasPinned) {
		return { ok: false, error: 'Provide at least one of tags, note, or is_pinned.' };
	}

	const patch: MessageAnnotationPatch = {};

	if (hasTags) {
		if (!Array.isArray(obj.tags)) {
			return { ok: false, error: 'tags must be an array of strings.' };
		}
		const seenLower = new Set<string>();
		const cleanedTags: string[] = [];
		for (const raw of obj.tags) {
			if (typeof raw !== 'string') {
				return { ok: false, error: 'Each tag must be a string.' };
			}
			const cleaned = raw.replace(RE_CTRL_CHARS, '').trim().replace(/^#+/, '').trim();
			if (cleaned.length === 0) continue;
			if (cleaned.length > MAX_TAG_LENGTH) {
				return { ok: false, error: `Each tag must be at most ${MAX_TAG_LENGTH} characters.` };
			}
			const lower = cleaned.toLowerCase();
			if (seenLower.has(lower)) continue;
			seenLower.add(lower);
			cleanedTags.push(cleaned);
			if (cleanedTags.length > MAX_TAGS) {
				return { ok: false, error: `At most ${MAX_TAGS} tags are allowed per message.` };
			}
		}
		patch.tags = cleanedTags;
	}

	if (hasNote) {
		if (obj.note === null) {
			patch.note = null;
		} else if (typeof obj.note === 'string') {
			const trimmed = obj.note.trim();
			if (trimmed.length > MAX_NOTE_LENGTH) {
				return { ok: false, error: `note must be at most ${MAX_NOTE_LENGTH} characters.` };
			}
			patch.note = trimmed.length > 0 ? trimmed : null;
		} else {
			return { ok: false, error: 'note must be a string or null.' };
		}
	}

	if (hasPinned) {
		if (typeof obj.is_pinned !== 'boolean') {
			return { ok: false, error: 'is_pinned must be a boolean.' };
		}
		patch.is_pinned = obj.is_pinned;
	}

	return { ok: true, patch };
}

export async function updateMessageAnnotation(
	db: D1Database,
	id: number,
	patch: MessageAnnotationPatch,
	nowMs = Date.now()
): Promise<StoredMessage | null> {
	return withAnnotationSchemaFallback(db, async () => {
		const sets: string[] = [];
		const bindings: unknown[] = [];

		if (patch.tags !== undefined) {
			sets.push('tags_json = ?');
			bindings.push(JSON.stringify(patch.tags));
		}
		if (patch.note !== undefined) {
			sets.push('note = ?');
			bindings.push(patch.note);
		}
		if (patch.is_pinned !== undefined) {
			sets.push('is_pinned = ?');
			bindings.push(patch.is_pinned ? 1 : 0);
		}
		sets.push('updated_at = ?');
		bindings.push(nowMs);
		bindings.push(id);

		const row = await db
			.prepare(
				`UPDATE messages
				SET ${sets.join(', ')}
				WHERE id = ?
				RETURNING ${SELECT_MESSAGE_COLUMNS}`
			)
			.bind(...bindings)
			.first<MessageRow>();

		return row ? rowToStoredMessage(row) : null;
	});
}

export async function deleteMessage(db: D1Database, id: number): Promise<boolean> {
	const res = await db.prepare('DELETE FROM messages WHERE id = ?').bind(id).run();
	return (res.meta?.changes ?? 0) > 0;
}

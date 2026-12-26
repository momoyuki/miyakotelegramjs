import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearJwksCacheForTests } from '../src/access';
import worker from '../src/index';

const TEAM_DOMAIN = 'test-team.cloudflareaccess.com';
const TEAM_ORIGIN = `https://${TEAM_DOMAIN}`;
const CERTS_URL = `${TEAM_ORIGIN}/cdn-cgi/access/certs`;
const TEST_AUD = 'test-aud-admin-features';
const TEST_SECRET = 'webhook-secret';
const TEST_TOKEN = '123456:TEST_TOKEN';
const ORIGIN = 'https://bot.example.com';

type TestEnvWithMigrations = Env & {
	TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};

function makeEnv(overrides: Partial<Env> = {}): Env {
	return {
		SECRETBOT: TEST_SECRET,
		TELEGRAM_BOT_TOKEN: TEST_TOKEN,
		MESSAGES_DB: env.MESSAGES_DB,
		CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
		CF_ACCESS_AUD: TEST_AUD,
		...overrides,
	};
}

function bytesToBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (let i = 0; i < bytes.length; i++) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jsonToBase64Url(obj: unknown): string {
	return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
}

async function generateRsaKeyPair(kid: string): Promise<{ privateKey: CryptoKey; publicJwk: JsonWebKey & { kid: string } }> {
	const pair = (await crypto.subtle.generateKey(
		{
			name: 'RSASSA-PKCS1-v1_5',
			modulusLength: 2048,
			publicExponent: new Uint8Array([1, 0, 1]),
			hash: 'SHA-256',
		},
		true,
		['sign', 'verify']
	)) as CryptoKeyPair;

	const exported = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey;
	return {
		privateKey: pair.privateKey,
		publicJwk: { ...exported, kid, use: 'sig', alg: 'RS256' },
	};
}

async function makeValidJwt(signingKey: { privateKey: CryptoKey; publicJwk: JsonWebKey & { kid: string } }): Promise<string> {
	const nowSec = Math.floor(Date.now() / 1000);
	const headerB64 = jsonToBase64Url({ alg: 'RS256', typ: 'JWT', kid: signingKey.publicJwk.kid });
	const payloadB64 = jsonToBase64Url({
		iss: TEAM_ORIGIN,
		aud: [TEST_AUD],
		exp: nowSec + 3600,
		nbf: nowSec - 10,
		email: 'admin@example.com',
		sub: 'admin-sub-1',
	});
	const sigBuffer = await crypto.subtle.sign(
		'RSASSA-PKCS1-v1_5',
		signingKey.privateKey,
		new TextEncoder().encode(`${headerB64}.${payloadB64}`)
	);
	return `${headerB64}.${payloadB64}.${bytesToBase64Url(new Uint8Array(sigBuffer))}`;
}

function mockFetch(jwksProvider: () => Array<JsonWebKey & { kid: string }>) {
	return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
		if (url === CERTS_URL) {
			return new Response(JSON.stringify({ keys: jwksProvider() }), {
				status: 200,
				headers: { 'content-type': 'application/json' },
			});
		}
		if (url.startsWith('https://api.telegram.org/')) {
			return new Response('{"ok":true}', { status: 200 });
		}
		throw new Error(`Unexpected fetch URL in test: ${url}`);
	});
}

async function insertRow(overrides: {
	update_id: number;
	chat_id: string;
	chat_title?: string | null;
	sender_id?: string | null;
	sender_username?: string | null;
	sender_name?: string | null;
	raw_text: string;
	links?: string[];
	fixup_links?: string[];
	sent_at: number;
	tags?: string[];
	note?: string | null;
	is_pinned?: 0 | 1;
}): Promise<number> {
	const links = overrides.links ?? [];
	const fixup = overrides.fixup_links ?? [];
	const hasLinks = links.length > 0 || fixup.length > 0 ? 1 : 0;
	const row = await env.MESSAGES_DB!.prepare(
		`INSERT INTO messages (
			update_id, message_id, chat_id, chat_title,
			sender_id, sender_username, sender_name,
			raw_text, links_json, fixup_links_json, has_links,
			sent_at, received_at, tags_json, note, is_pinned
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		RETURNING id`
	)
		.bind(
			overrides.update_id,
			overrides.update_id,
			overrides.chat_id,
			overrides.chat_title ?? null,
			overrides.sender_id ?? null,
			overrides.sender_username ?? null,
			overrides.sender_name ?? null,
			overrides.raw_text,
			JSON.stringify(links),
			JSON.stringify(fixup),
			hasLinks,
			overrides.sent_at,
			overrides.sent_at + 1000,
			JSON.stringify(overrides.tags ?? []),
			overrides.note ?? null,
			overrides.is_pinned ?? 0
		)
		.first<{ id: number }>();
	return row!.id;
}

let key1: { privateKey: CryptoKey; publicJwk: JsonWebKey & { kid: string } };
let jwt: string;

beforeAll(async () => {
	const testEnv = env as TestEnvWithMigrations;
	await applyD1Migrations(testEnv.MESSAGES_DB!, testEnv.TEST_MIGRATIONS);
	key1 = await generateRsaKeyPair('kid-admin-1');
	jwt = await makeValidJwt(key1);
});

beforeEach(async () => {
	clearJwksCacheForTests();
	await env.MESSAGES_DB!.prepare('DELETE FROM messages').run();
});

afterEach(() => {
	vi.restoreAllMocks();
	clearJwksCacheForTests();
});

describe('Admin Dashboard Upgraded Features', () => {
	it('enforces Zero Trust auth (503/401), methods (405), and CSRF checks (403) on new endpoints', async () => {
		mockFetch(() => [key1.publicJwk]);

		// 503 when Access env vars are missing
		const unconfiguredEnv = makeEnv({ CF_ACCESS_TEAM_DOMAIN: '', CF_ACCESS_AUD: '' });
		for (const req of [
			new Request(`${ORIGIN}/admin/api/filters`),
			new Request(`${ORIGIN}/admin/api/analytics`),
			new Request(`${ORIGIN}/admin/api/export?format=csv`),
			new Request(`${ORIGIN}/admin/api/messages/1`, { method: 'PATCH' }),
			new Request(`${ORIGIN}/admin/api/messages/1`, { method: 'DELETE' }),
		]) {
			const res = await worker.fetch(req, unconfiguredEnv, createExecutionContext());
			expect(res.status).toBe(503);
		}

		// 401 when JWT is absent
		const testEnv = makeEnv();
		for (const req of [
			new Request(`${ORIGIN}/admin/api/filters`),
			new Request(`${ORIGIN}/admin/api/analytics`),
			new Request(`${ORIGIN}/admin/api/export?format=json`),
			new Request(`${ORIGIN}/admin/api/messages/1`, { method: 'PATCH' }),
			new Request(`${ORIGIN}/admin/api/messages/1`, { method: 'DELETE' }),
		]) {
			const res = await worker.fetch(req, testEnv, createExecutionContext());
			expect(res.status).toBe(401);
		}

		// 405 Method Not Allowed with Allow header
		const badGetRoutes = [
			{ url: `${ORIGIN}/admin/api/filters`, method: 'POST', allow: 'GET' },
			{ url: `${ORIGIN}/admin/api/analytics`, method: 'DELETE', allow: 'GET' },
			{ url: `${ORIGIN}/admin/api/export`, method: 'POST', allow: 'GET' },
			{ url: `${ORIGIN}/admin/api/messages/1`, method: 'GET', allow: 'PATCH, DELETE' },
		];
		for (const r of badGetRoutes) {
			const res = await worker.fetch(
				new Request(r.url, { method: r.method, headers: { 'Cf-Access-Jwt-Assertion': jwt } }),
				testEnv,
				createExecutionContext()
			);
			expect(res.status).toBe(405);
			expect(res.headers.get('Allow')).toBe(r.allow);
		}

		// 403 CSRF checks on cross-origin Origin or Sec-Fetch-Site: cross-site
		const id = await insertRow({ update_id: 1, chat_id: '-1001', raw_text: 'hi', sent_at: 1766700000000 });
		const crossOriginPatch = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages/${id}`, {
				method: 'PATCH',
				headers: {
					'Cf-Access-Jwt-Assertion': jwt,
					'content-type': 'application/json',
					Origin: 'https://evil.example.com',
				},
				body: JSON.stringify({ is_pinned: true }),
			}),
			testEnv,
			createExecutionContext()
		);
		expect(crossOriginPatch.status).toBe(403);

		const crossSiteDelete = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages/${id}`, {
				method: 'DELETE',
				headers: {
					'Cf-Access-Jwt-Assertion': jwt,
					'Sec-Fetch-Site': 'cross-site',
				},
			}),
			testEnv,
			createExecutionContext()
		);
		expect(crossSiteDelete.status).toBe(403);

		// Same-origin PATCH succeeds
		const sameOriginPatch = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages/${id}`, {
				method: 'PATCH',
				headers: {
					'Cf-Access-Jwt-Assertion': jwt,
					'content-type': 'application/json',
					Origin: ORIGIN,
					'Sec-Fetch-Site': 'same-origin',
				},
				body: JSON.stringify({ is_pinned: true }),
			}),
			testEnv,
			createExecutionContext()
		);
		expect(sameOriginPatch.status).toBe(200);
	});

	it('supports PATCH annotations (tags, note, pin) with strict validation and DELETE', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();
		const id = await insertRow({ update_id: 10, chat_id: '-1001', raw_text: 'artwork', sent_at: 1766700000000 });

		const patch = async (targetId: string | number, body: unknown) =>
			worker.fetch(
				new Request(`${ORIGIN}/admin/api/messages/${targetId}`, {
					method: 'PATCH',
					headers: { 'Cf-Access-Jwt-Assertion': jwt, 'content-type': 'application/json', Origin: ORIGIN },
					body: JSON.stringify(body),
				}),
				testEnv,
				createExecutionContext()
			);

		// Valid full update (strips #, trims, deduplicates case-insensitively)
		const okRes = await patch(id, {
			tags: ['#Art', 'art', '  Ref  ', '', 'pixiv'],
			note: '  บันทึกสำคัญ  ',
			is_pinned: true,
		});
		expect(okRes.status).toBe(200);
		const okBody = await okRes.json<{ item: { tags: string[]; note: string | null; is_pinned: boolean; updated_at: number } }>();
		expect(okBody.item.tags).toEqual(['Art', 'Ref', 'pixiv']);
		expect(okBody.item.note).toBe('บันทึกสำคัญ');
		expect(okBody.item.is_pinned).toBe(true);
		expect(typeof okBody.item.updated_at).toBe('number');

		// Partial update clears note without touching tags/pin
		const clearNote = await patch(id, { note: '   ' });
		expect(clearNote.status).toBe(200);
		const cleared = await clearNote.json<{ item: { tags: string[]; note: string | null; is_pinned: boolean } }>();
		expect(cleared.item.note).toBeNull();
		expect(cleared.item.tags).toEqual(['Art', 'Ref', 'pixiv']);
		expect(cleared.item.is_pinned).toBe(true);

		// Validation errors (400)
		expect((await patch('abc', { is_pinned: false })).status).toBe(400);
		expect((await patch('0', { is_pinned: false })).status).toBe(400);
		expect((await patch(id, {})).status).toBe(400);
		expect((await patch(id, { is_pinned: 'yes' })).status).toBe(400);
		expect((await patch(id, { tags: Array.from({ length: 21 }, (_, i) => `t${i}`) })).status).toBe(400);
		expect((await patch(id, { tags: ['a'.repeat(33)] })).status).toBe(400);
		expect((await patch(id, { note: 'x'.repeat(1001) })).status).toBe(400);
		expect((await patch(999999, { is_pinned: true })).status).toBe(404);

		// DELETE invalid, success, then 404
		const badDel = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages/0`, {
				method: 'DELETE',
				headers: { 'Cf-Access-Jwt-Assertion': jwt, Origin: ORIGIN },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(badDel.status).toBe(400);

		const delOk = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages/${id}`, {
				method: 'DELETE',
				headers: { 'Cf-Access-Jwt-Assertion': jwt, Origin: ORIGIN },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(delOk.status).toBe(200);
		expect(await delOk.json()).toEqual({ deleted: true, id });

		const delAgain = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages/${id}`, {
				method: 'DELETE',
				headers: { 'Cf-Access-Jwt-Assertion': jwt, Origin: ORIGIN },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(delAgain.status).toBe(404);
	});

	it('orders pinned messages first, matches exact tags, searches notes/tags, and returns filter options', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();

		await insertRow({
			update_id: 21,
			chat_id: '-1001',
			chat_title: 'Alpha Group',
			raw_text: 'older pinned art',
			sent_at: 1766700000000,
			tags: ['art', 'keep'],
			note: 'keyword-note-123',
			is_pinned: 1,
		});
		await insertRow({
			update_id: 22,
			chat_id: '-1001',
			chat_title: 'Alpha Group',
			raw_text: 'newer fanart post',
			sent_at: 1766700200000,
			tags: ['fanart'],
		});
		await insertRow({
			update_id: 23,
			chat_id: '-1002',
			chat_title: 'Beta Channel',
			raw_text: 'newest plain',
			sent_at: 1766700300000,
			tags: ['art'],
		});

		const query = async (qs: string) => {
			const res = await worker.fetch(
				new Request(`${ORIGIN}/admin/api/messages${qs}`, { headers: { 'Cf-Access-Jwt-Assertion': jwt } }),
				testEnv,
				createExecutionContext()
			);
			expect(res.status).toBe(200);
			return res.json<{ pinned_total: number; items: Array<{ update_id: number }> }>();
		};

		// Pinned-first ordering + pinned_total
		const all = await query('');
		expect(all.pinned_total).toBe(1);
		expect(all.items.map((i) => i.update_id)).toEqual([21, 23, 22]);

		// pinned=1
		const pinned = await query('?pinned=1');
		expect(pinned.items.map((i) => i.update_id)).toEqual([21]);

		// Exact tag match: tag=art MUST NOT match 'fanart'
		const tagArt = await query('?tag=%23art');
		expect(tagArt.items.map((i) => i.update_id)).toEqual([21, 23]);

		// q matches note and tags_json
		const qNote = await query('?q=keyword-note-123');
		expect(qNote.items.map((i) => i.update_id)).toEqual([21]);

		const qTag = await query('?q=fanart');
		expect(qTag.items.map((i) => i.update_id)).toEqual([22]);

		// Filter options endpoint
		const filtersRes = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/filters`, { headers: { 'Cf-Access-Jwt-Assertion': jwt } }),
			testEnv,
			createExecutionContext()
		);
		expect(filtersRes.status).toBe(200);
		const filters = await filtersRes.json<{
			chats: Array<{ chat_id: string; chat_title: string | null; message_count: number }>;
			tags: Array<{ tag: string; count: number }>;
		}>();
		expect(filters.chats.map((c) => ({ id: c.chat_id, count: c.message_count }))).toEqual([
			{ id: '-1002', count: 1 },
			{ id: '-1001', count: 2 },
		]);
		expect(filters.tags).toEqual([
			{ tag: 'art', count: 2 },
			{ tag: 'fanart', count: 1 },
			{ tag: 'keep', count: 1 },
		]);
	});

	it('computes analytics with UTC+7 timezone bucketing, domain grouping, top senders/chats, and filters', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();

		// 2026-12-25T18:00:00Z -> UTC date 2026-12-25, UTC+7 (+420) date 2026-12-26
		const boundaryMs = Date.parse('2026-12-25T18:00:00.000Z');
		await insertRow({
			update_id: 31,
			chat_id: '-1001',
			chat_title: 'Art Club',
			sender_id: '101',
			sender_name: 'Alice',
			sender_username: 'alice',
			raw_text: 'x and pixiv',
			links: ['https://vxtwitter.com/a/status/1', 'https://www.pixiv.net/artworks/123'],
			sent_at: boundaryMs,
			tags: ['art'],
			is_pinned: 1,
		});
		await insertRow({
			update_id: 32,
			chat_id: '-1001',
			chat_title: 'Art Club',
			sender_id: '101',
			sender_name: 'Alice',
			sender_username: 'alice',
			raw_text: 'discord and example',
			links: ['https://discord.gg/abc', 'https://example.org/post'],
			sent_at: Date.parse('2026-12-25T05:00:00.000Z'),
		});
		await insertRow({
			update_id: 33,
			chat_id: '-1002',
			chat_title: 'General',
			sender_id: '202',
			sender_name: 'Bob',
			raw_text: 'plain chat',
			sent_at: Date.parse('2026-12-25T06:00:00.000Z'),
		});

		const getAnalytics = async (qs: string) => {
			const res = await worker.fetch(
				new Request(`${ORIGIN}/admin/api/analytics${qs}`, { headers: { 'Cf-Access-Jwt-Assertion': jwt } }),
				testEnv,
				createExecutionContext()
			);
			expect(res.status).toBe(200);
			return res.json<{
				overview: {
					total_messages: number;
					messages_with_links: number;
					unique_senders: number;
					pinned_messages: number;
					total_links: number;
				};
				daily: Array<{ date: string; total: number; with_links: number }>;
				domains: Array<{ domain: string; label: string; count: number }>;
				domains_sampled: boolean;
				top_senders: Array<{ sender_id: string | null; message_count: number; link_count: number }>;
				top_chats: Array<{ chat_id: string; message_count: number; link_count: number }>;
			}>();
		};

		const utc = await getAnalytics('?tz_offset=0');
		expect(utc.overview).toEqual({
			total_messages: 3,
			messages_with_links: 2,
			unique_senders: 2,
			pinned_messages: 1,
			total_links: 4,
		});
		expect(utc.daily).toEqual([{ date: '2026-12-25', total: 3, with_links: 2 }]);
		expect(utc.domains_sampled).toBe(false);
		expect(utc.domains).toEqual([
			{ domain: 'discord.gg', label: 'Discord', count: 1 },
			{ domain: 'example.org', label: 'example.org', count: 1 },
			{ domain: 'pixiv.net', label: 'Pixiv', count: 1 },
			{ domain: 'x.com', label: 'X / Twitter', count: 1 },
		]);
		expect(utc.top_senders[0]).toMatchObject({ sender_id: '101', message_count: 2, link_count: 2 });
		expect(utc.top_chats[0]).toMatchObject({ chat_id: '-1001', message_count: 2, link_count: 2 });

		// UTC+7 shifts 18:00Z to 2026-12-26
		const bkk = await getAnalytics('?tz_offset=420');
		expect(bkk.daily).toEqual([
			{ date: '2026-12-25', total: 2, with_links: 1 },
			{ date: '2026-12-26', total: 1, with_links: 1 },
		]);

		// Filtered by tag & chat_id & only_links
		const filtered = await getAnalytics('?chat_id=-1001&tag=art&only_links=1');
		expect(filtered.overview.total_messages).toBe(1);
		expect(filtered.overview.total_links).toBe(2);
	});

	it('exports CSV (with BOM, quoting, and formula neutralization) and JSON respecting filters', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();

		await insertRow({
			update_id: 41,
			chat_id: '-100123',
			chat_title: 'Export, "Room"',
			sender_id: '777',
			sender_name: '@SUM(1+1)',
			raw_text: '=CMD|" /C calc"!A0\nline2',
			links: ['https://vxtwitter.com/u/status/1'],
			fixup_links: ['https://fixupx.com/u/status/1'],
			sent_at: 1766700000000,
			tags: ['-1+1'],
			note: '+1+1',
			is_pinned: 1,
		});
		await insertRow({
			update_id: 42,
			chat_id: '-100999',
			chat_title: 'Other Room',
			raw_text: 'filtered out',
			sent_at: 1766700100000,
		});

		// CSV export filtered to chat -100123
		const csvRes = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/export?format=csv&chat_id=-100123`, {
				headers: { 'Cf-Access-Jwt-Assertion': jwt },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(csvRes.status).toBe(200);
		expect(csvRes.headers.get('content-type')).toContain('text/csv');
		expect(csvRes.headers.get('Content-Disposition')).toMatch(/^attachment; filename="miyako-messages-\d{4}-\d{2}-\d{2}\.csv"$/);
		expect(csvRes.headers.get('X-Export-Count')).toBe('1');
		expect(csvRes.headers.get('X-Export-Truncated')).toBe('0');

		const csv = await csvRes.text();
		expect(csv.startsWith('\uFEFFid,sent_at_iso,')).toBe(true);
		expect(csv).toContain(',-100123,'); // Negative integer chat_id stays unprefixed
		expect(csv).toContain('"Export, ""Room"""'); // Proper RFC 4180 quoting
		expect(csv).toContain("'@SUM(1+1)");
		expect(csv).toContain('"\'=CMD|"" /C calc""!A0\nline2"');
		expect(csv).toContain("'-1+1");
		expect(csv).toContain("'+1+1");
		expect(csv).not.toContain('filtered out');

		// JSON export
		const jsonRes = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/export?format=json&chat_id=-100123`, {
				headers: { 'Cf-Access-Jwt-Assertion': jwt },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(jsonRes.status).toBe(200);
		expect(jsonRes.headers.get('content-type')).toContain('application/json');
		expect(jsonRes.headers.get('Content-Disposition')).toMatch(/\.json"$/);
		const jsonBody = await jsonRes.json<{ exported_at: string; total: number; truncated: boolean; items: Array<{ update_id: number }> }>();
		expect(typeof jsonBody.exported_at).toBe('string');
		expect(jsonBody.total).toBe(1);
		expect(jsonBody.truncated).toBe(false);
		expect(jsonBody.items.map((i) => i.update_id)).toEqual([41]);

		// Invalid format -> 400
		const badFmt = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/export?format=xml`, { headers: { 'Cf-Access-Jwt-Assertion': jwt } }),
			testEnv,
			createExecutionContext()
		);
		expect(badFmt.status).toBe(400);
	});

	it('auto-adds annotation columns lazily on a legacy 0001 messages table', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();

		const recreateLegacyTable = async () => {
			await env.MESSAGES_DB!.prepare('DROP TABLE IF EXISTS messages').run();
			await env.MESSAGES_DB!.prepare(
				`CREATE TABLE messages (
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
				)`
			).run();
			const inserted = await env.MESSAGES_DB!.prepare(
				`INSERT INTO messages (update_id, chat_id, raw_text, links_json, fixup_links_json, has_links, sent_at, received_at)
				VALUES (501, '-1005', 'legacy message', '[]', '[]', 0, 1766700000000, 1766700001000)
				RETURNING id`
			).first<{ id: number }>();
			return inserted!.id;
		};

		// Case 1: GET /admin/api/messages triggers lazy migration
		await recreateLegacyTable();
		const listRes = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages`, { headers: { 'Cf-Access-Jwt-Assertion': jwt } }),
			testEnv,
			createExecutionContext()
		);
		expect(listRes.status).toBe(200);
		const listBody = await listRes.json<{
			items: Array<{ raw_text: string; tags: string[]; note: string | null; is_pinned: boolean }>;
		}>();
		expect(listBody.items[0]).toMatchObject({
			raw_text: 'legacy message',
			tags: [],
			note: null,
			is_pinned: false,
		});

		// Case 2: PATCH /admin/api/messages/:id triggers lazy migration
		const legacyId = await recreateLegacyTable();
		const patchRes = await worker.fetch(
			new Request(`${ORIGIN}/admin/api/messages/${legacyId}`, {
				method: 'PATCH',
				headers: { 'Cf-Access-Jwt-Assertion': jwt, 'content-type': 'application/json', Origin: ORIGIN },
				body: JSON.stringify({ tags: ['migrated'], note: 'ok', is_pinned: true }),
			}),
			testEnv,
			createExecutionContext()
		);
		expect(patchRes.status).toBe(200);
		const patchBody = await patchRes.json<{ item: { tags: string[]; note: string; is_pinned: boolean } }>();
		expect(patchBody.item).toMatchObject({
			tags: ['migrated'],
			note: 'ok',
			is_pinned: true,
		});

		// Restore full unique/secondary indexes from 0001 so subsequent tests see a normal schema
		await env.MESSAGES_DB!.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_update_id ON messages (update_id) WHERE update_id IS NOT NULL').run();
		await env.MESSAGES_DB!.prepare('CREATE INDEX IF NOT EXISTS idx_messages_sent_at ON messages (sent_at DESC, id DESC)').run();
		await env.MESSAGES_DB!.prepare('CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON messages (sender_id, sent_at DESC)').run();
		await env.MESSAGES_DB!.prepare('CREATE INDEX IF NOT EXISTS idx_messages_has_links ON messages (has_links, sent_at DESC, id DESC)').run();
		await env.MESSAGES_DB!.prepare('CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages (chat_id, sent_at DESC)').run();
		const ctx = createExecutionContext();
		await waitOnExecutionContext(ctx);
	});

	it('serves upgraded dashboard HTML with new controls and strict CSP', async () => {
		mockFetch(() => [key1.publicJwk]);
		const res = await worker.fetch(
			new Request(`${ORIGIN}/admin`, { headers: { 'Cf-Access-Jwt-Assertion': jwt } }),
			makeEnv(),
			createExecutionContext()
		);
		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
		const html = await res.text();
		for (const id of ['chatSelect', 'tagSelect', 'exportCsvBtn', 'exportJsonBtn', 'tabAnalytics', 'analyticsView', 'editModal']) {
			expect(html).toContain(`id="${id}"`);
		}
	});
});

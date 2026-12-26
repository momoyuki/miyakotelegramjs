import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearJwksCacheForTests } from '../src/access';
import worker from '../src/index';

const TEAM_DOMAIN = 'test-team.cloudflareaccess.com';
const TEAM_ORIGIN = `https://${TEAM_DOMAIN}`;
const CERTS_URL = `${TEAM_ORIGIN}/cdn-cgi/access/certs`;
const TEST_AUD = 'test-aud-1234567890';
const TEST_SECRET = 'webhook-secret';
const TEST_TOKEN = '123456:TEST_TOKEN';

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
		publicJwk: {
			...exported,
			kid,
			use: 'sig',
			alg: 'RS256',
		},
	};
}

async function signJwt(
	header: Record<string, unknown>,
	payload: Record<string, unknown>,
	privateKey: CryptoKey
): Promise<string> {
	const headerB64 = jsonToBase64Url(header);
	const payloadB64 = jsonToBase64Url(payload);
	const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
	const sigBuffer = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, signingInput);
	return `${headerB64}.${payloadB64}.${bytesToBase64Url(new Uint8Array(sigBuffer))}`;
}

function makeWebhookRequest(body: unknown): Request {
	return new Request('https://bot.example.com/telegram', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'X-Telegram-Bot-Api-Secret-Token': TEST_SECRET,
		},
		body: JSON.stringify(body),
	});
}

function mockFetch(jwksProvider: () => Array<JsonWebKey & { kid: string }>) {
	const telegramCalls: Array<{ url: string; body: unknown }> = [];
	let certsFetchCount = 0;

	const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
		const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
		if (url === CERTS_URL) {
			certsFetchCount++;
			return new Response(JSON.stringify({ keys: jwksProvider() }), {
				status: 200,
				headers: { 'content-type': 'application/json' },
			});
		}
		if (url.startsWith('https://api.telegram.org/')) {
			telegramCalls.push({
				url,
				body: init?.body ? JSON.parse(String(init.body)) : null,
			});
			return new Response('{"ok":true}', { status: 200 });
		}
		throw new Error(`Unexpected fetch URL in test: ${url}`);
	});

	return {
		spy,
		telegramCalls,
		getCertsFetchCount: () => certsFetchCount,
	};
}

let key1: { privateKey: CryptoKey; publicJwk: JsonWebKey & { kid: string } };
let key2: { privateKey: CryptoKey; publicJwk: JsonWebKey & { kid: string } };

beforeAll(async () => {
	const testEnv = env as TestEnvWithMigrations;
	await applyD1Migrations(testEnv.MESSAGES_DB!, testEnv.TEST_MIGRATIONS);
	key1 = await generateRsaKeyPair('kid-1');
	key2 = await generateRsaKeyPair('kid-2');
});

beforeEach(async () => {
	clearJwksCacheForTests();
	await env.MESSAGES_DB!.prepare('DELETE FROM messages').run();
});

afterEach(() => {
	vi.restoreAllMocks();
	clearJwksCacheForTests();
});

async function makeValidJwt(
	overrides: Record<string, unknown> = {},
	signingKey = key1,
	headerOverrides: Record<string, unknown> = {}
): Promise<string> {
	const nowSec = Math.floor(Date.now() / 1000);
	return signJwt(
		{ alg: 'RS256', typ: 'JWT', kid: signingKey.publicJwk.kid, ...headerOverrides },
		{
			iss: TEAM_ORIGIN,
			aud: [TEST_AUD],
			exp: nowSec + 3600,
			nbf: nowSec - 10,
			email: 'owner@example.com',
			sub: 'user-sub-1',
			...overrides,
		},
		signingKey.privateKey
	);
}

describe('D1 Message Archiving', () => {
	it('archives messages with links and still sends vxtwitter, fixupx, and cunnyx replies', async () => {
		const { telegramCalls } = mockFetch(() => [key1.publicJwk]);
		vi.spyOn(console, 'log').mockImplementation(() => {});

		const testEnv = makeEnv();
		const ctx = createExecutionContext();
		const sentEpochSec = 1766700000;
		const res = await worker.fetch(
			makeWebhookRequest({
				update_id: 1001,
				message: {
					message_id: 501,
					date: sentEpochSec,
					text: 'ดูภาพนี้ https://x.com/artist/status/123456',
					from: { id: 42001, first_name: 'Miyako', last_name: 'Sora', username: 'miyako_dev' },
					chat: { id: -100777, title: 'Art Group', type: 'supergroup' },
				},
			}),
			testEnv,
			ctx
		);
		await waitOnExecutionContext(ctx);

		expect(res.status).toBe(200);
		expect(await res.text()).toBe('Ok');
		expect(telegramCalls).toHaveLength(3);

		const row = await env.MESSAGES_DB!.prepare('SELECT * FROM messages WHERE update_id = 1001').first<Record<string, unknown>>();
		expect(row).not.toBeNull();
		expect(row!.message_id).toBe(501);
		expect(row!.chat_id).toBe('-100777');
		expect(row!.chat_title).toBe('Art Group');
		expect(row!.sender_id).toBe('42001');
		expect(row!.sender_username).toBe('miyako_dev');
		expect(row!.sender_name).toBe('Miyako Sora');
		expect(row!.raw_text).toBe('ดูภาพนี้ https://x.com/artist/status/123456');
		expect(JSON.parse(String(row!.links_json))).toEqual(['https://vxtwitter.com/artist/status/123456']);
		expect(JSON.parse(String(row!.fixup_links_json))).toEqual([
			'https://fixupx.com/artist/status/123456',
			'https://cunnyx.com/artist/status/123456',
		]);
		expect(row!.has_links).toBe(1);
		expect(row!.sent_at).toBe(sentEpochSec * 1000);
	});

	it('archives plain text messages without links and sends no Telegram replies', async () => {
		const { telegramCalls } = mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();
		const ctx = createExecutionContext();

		const res = await worker.fetch(
			makeWebhookRequest({
				update_id: 1002,
				message: {
					message_id: 502,
					date: 1766700100,
					text: 'สวัสดีครับ ข้อความทั่วไปไม่มีลิงก์',
					from: { id: 42002, first_name: 'Alice' },
					chat: { id: 42002, type: 'private' },
				},
			}),
			testEnv,
			ctx
		);
		await waitOnExecutionContext(ctx);

		expect(res.status).toBe(200);
		expect(telegramCalls).toHaveLength(0);

		const row = await env.MESSAGES_DB!.prepare('SELECT * FROM messages WHERE update_id = 1002').first<Record<string, unknown>>();
		expect(row).not.toBeNull();
		expect(row!.raw_text).toBe('สวัสดีครับ ข้อความทั่วไปไม่มีลิงก์');
		expect(row!.has_links).toBe(0);
		expect(JSON.parse(String(row!.links_json))).toEqual([]);
		expect(JSON.parse(String(row!.fixup_links_json))).toEqual([]);
		expect(row!.sender_name).toBe('Alice');
		expect(row!.sender_username).toBeNull();
	});

	it('uses sender_chat when message.from is absent (channel/anonymous admin)', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();
		const ctx = createExecutionContext();

		const res = await worker.fetch(
			makeWebhookRequest({
				update_id: 1003,
				message: {
					date: 1766700200,
					text: 'ประกาศจากแชนแนล',
					sender_chat: { id: -100999, title: 'News Channel', username: 'news_ch' },
					chat: { id: -100999, title: 'News Channel', type: 'channel' },
				},
			}),
			testEnv,
			ctx
		);
		await waitOnExecutionContext(ctx);
		expect(res.status).toBe(200);

		const row = await env.MESSAGES_DB!.prepare('SELECT * FROM messages WHERE update_id = 1003').first<Record<string, unknown>>();
		expect(row!.sender_id).toBe('-100999');
		expect(row!.sender_username).toBe('news_ch');
		expect(row!.sender_name).toBe('News Channel');
	});

	it('deduplicates repeated webhook deliveries with the same update_id', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();
		const payload = {
			update_id: 1004,
			message: {
				date: 1766700300,
				text: 'ข้อความซ้ำ',
				from: { id: 1, first_name: 'Bob' },
				chat: { id: 1 },
			},
		};

		const ctx1 = createExecutionContext();
		await worker.fetch(makeWebhookRequest(payload), testEnv, ctx1);
		await waitOnExecutionContext(ctx1);

		const ctx2 = createExecutionContext();
		await worker.fetch(makeWebhookRequest(payload), testEnv, ctx2);
		await waitOnExecutionContext(ctx2);

		const count = await env.MESSAGES_DB!.prepare('SELECT COUNT(*) AS cnt FROM messages WHERE update_id = 1004').first<{ cnt: number }>();
		expect(count!.cnt).toBe(1);
	});

	it('still returns 200 Ok and logs an error if D1 write fails', async () => {
		mockFetch(() => [key1.publicJwk]);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const brokenDb = {
			prepare() {
				return {
					bind() {
						return {
							run: async () => {
								throw new Error('D1 unavailable');
							},
						};
					},
				};
			},
		} as unknown as D1Database;

		const testEnv = makeEnv({ MESSAGES_DB: brokenDb });
		const ctx = createExecutionContext();
		const res = await worker.fetch(
			makeWebhookRequest({
				update_id: 1005,
				message: {
					date: 1766700400,
					text: 'ข้อความทดสอบ error',
					from: { id: 5, first_name: 'Eve' },
					chat: { id: 5 },
				},
			}),
			testEnv,
			ctx
		);
		await waitOnExecutionContext(ctx);

		expect(res.status).toBe(200);
		expect(await res.text()).toBe('Ok');
		expect(errorSpy).toHaveBeenCalledWith('Failed to save message to D1:', expect.any(Error));
	});

	it('preserves verbatim raw_text while storing cleaned links without tracking parameters', async () => {
		const { telegramCalls } = mockFetch(() => [key1.publicJwk]);
		vi.spyOn(console, 'log').mockImplementation(() => {});
		const testEnv = makeEnv();
		const originalText = 'ดูอันนี้ https://x.com/artist/status/999?s=20&t=track';

		const ctx = createExecutionContext();
		const res = await worker.fetch(
			makeWebhookRequest({
				update_id: 1006,
				message: {
					message_id: 506,
					date: 1766700500,
					text: originalText,
					from: { id: 42006, first_name: 'Sora' },
					chat: { id: -100888, title: 'Links Room', type: 'supergroup' },
				},
			}),
			testEnv,
			ctx
		);
		await waitOnExecutionContext(ctx);

		expect(res.status).toBe(200);
		expect(telegramCalls.map((c) => (c.body as { text: string }).text)).toEqual([
			'https://vxtwitter.com/artist/status/999',
			'https://fixupx.com/artist/status/999',
			'https://cunnyx.com/artist/status/999',
		]);

		const row = await env.MESSAGES_DB!.prepare('SELECT * FROM messages WHERE update_id = 1006').first<Record<string, unknown>>();
		expect(row).not.toBeNull();
		expect(row!.raw_text).toBe(originalText);
		expect(JSON.parse(String(row!.links_json))).toEqual(['https://vxtwitter.com/artist/status/999']);
		expect(JSON.parse(String(row!.fixup_links_json))).toEqual([
			'https://fixupx.com/artist/status/999',
			'https://cunnyx.com/artist/status/999',
		]);
	});
});

describe('Cloudflare Zero Trust Access Verification', () => {
	it('fails closed with 503 when Zero Trust env vars are missing', async () => {
		const testEnv = makeEnv({ CF_ACCESS_TEAM_DOMAIN: '', CF_ACCESS_AUD: '' });
		for (const url of ['https://bot.example.com/admin', 'https://bot.example.com/admin/api/messages']) {
			const res = await worker.fetch(new Request(url), testEnv, createExecutionContext());
			expect(res.status).toBe(503);
			expect(res.headers.get('Cache-Control')).toBe('no-store, private');
		}
	});

	it('returns 401 when JWT is absent, including normalized path traversal /foo/../admin', async () => {
		const testEnv = makeEnv();
		for (const url of [
			'https://bot.example.com/admin',
			'https://bot.example.com/admin/api/messages',
			'https://bot.example.com/foo/../admin',
		]) {
			const res = await worker.fetch(new Request(url), testEnv, createExecutionContext());
			expect(res.status).toBe(401);
		}
	});

	it('rejects tampered, wrong-aud, wrong-iss, expired, future-nbf, and alg=none JWTs with 403', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();
		const nowSec = Math.floor(Date.now() / 1000);

		const valid = await makeValidJwt();
		const [h, p, s] = valid.split('.');
		const tamperedPayload = jsonToBase64Url({
			iss: TEAM_ORIGIN,
			aud: [TEST_AUD],
			exp: nowSec + 3600,
			email: 'evil@example.com',
		});

		const invalidTokens = [
			`${h}.${tamperedPayload}.${s}`,
			await makeValidJwt({ aud: ['wrong-aud'] }),
			await makeValidJwt({ iss: 'https://other-team.cloudflareaccess.com' }),
			await makeValidJwt({ exp: nowSec - 10 }),
			await makeValidJwt({ nbf: nowSec + 300 }),
			`${jsonToBase64Url({ alg: 'none', kid: 'kid-1' })}.${p}.${s}`,
		];

		for (const token of invalidTokens) {
			const res = await worker.fetch(
				new Request('https://bot.example.com/admin/api/messages', {
					headers: { 'Cf-Access-Jwt-Assertion': token },
				}),
				testEnv,
				createExecutionContext()
			);
			expect(res.status).toBe(403);
		}
	});

	it('accepts valid JWT via header and CF_Authorization cookie and sets strict security headers', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();
		const jwt = await makeValidJwt();

		const htmlRes = await worker.fetch(
			new Request('https://bot.example.com/admin', {
				headers: { 'Cf-Access-Jwt-Assertion': jwt },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(htmlRes.status).toBe(200);
		expect(htmlRes.headers.get('content-type')).toContain('text/html');
		expect(htmlRes.headers.get('Cache-Control')).toBe('no-store, private');
		expect(htmlRes.headers.get('X-Frame-Options')).toBe('DENY');
		expect(htmlRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
		expect(htmlRes.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
		const html = await htmlRes.text();
		expect(html).toContain('Miyako Telegram Bot — Message Archive');

		const apiRes = await worker.fetch(
			new Request('https://bot.example.com/admin/api/messages', {
				headers: { Cookie: `other=1; CF_Authorization=${jwt}; theme=dark` },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(apiRes.status).toBe(200);
		const body = await apiRes.json<{ viewer: { email: string } }>();
		expect(body.viewer.email).toBe('owner@example.com');
	});

	it('refreshes JWKS when encountering an unknown kid after key rotation', async () => {
		let activeKeys = [key1.publicJwk];
		const { getCertsFetchCount } = mockFetch(() => activeKeys);
		const testEnv = makeEnv();

		const baseNow = Date.now();
		const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseNow);

		// First request caches key1
		const jwt1 = await makeValidJwt({}, key1);
		const res1 = await worker.fetch(
			new Request('https://bot.example.com/admin/api/messages', {
				headers: { 'Cf-Access-Jwt-Assertion': jwt1 },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(res1.status).toBe(200);
		expect(getCertsFetchCount()).toBe(1);

		// Rotate to key2 and advance clock past JWKS_MIN_REFRESH_INTERVAL_MS (10s)
		activeKeys = [key2.publicJwk];
		nowSpy.mockReturnValue(baseNow + 15_000);
		const jwt2 = await makeValidJwt({}, key2);

		const res2 = await worker.fetch(
			new Request('https://bot.example.com/admin/api/messages', {
				headers: { 'Cf-Access-Jwt-Assertion': jwt2 },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(res2.status).toBe(200);
		expect(getCertsFetchCount()).toBe(2);
	});

	it('returns 405 on POST /admin and POST /admin/api/messages when authenticated', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv();
		const jwt = await makeValidJwt();

		for (const url of ['https://bot.example.com/admin', 'https://bot.example.com/admin/api/messages']) {
			const res = await worker.fetch(
				new Request(url, {
					method: 'POST',
					headers: { 'Cf-Access-Jwt-Assertion': jwt },
				}),
				testEnv,
				createExecutionContext()
			);
			expect(res.status).toBe(405);
			expect(res.headers.get('Allow')).toBe('GET');
		}
	});
});

describe('Dashboard API Queries', () => {
	async function seedMessages() {
		const testEnv = makeEnv();
		vi.spyOn(console, 'log').mockImplementation(() => {});
		const messages = [
			{
				update_id: 2001,
				message: {
					date: 1766700000,
					text: 'First plain 100% literal_text',
					from: { id: 101, first_name: 'Alice', username: 'alice_a' },
					chat: { id: -1001, title: 'Chat One' },
				},
			},
			{
				update_id: 2002,
				message: {
					date: 1766700100,
					text: 'Second with link https://x.com/u/status/1',
					from: { id: 102, first_name: 'Bob', username: 'bob_b' },
					chat: { id: -1001, title: 'Chat One' },
				},
			},
			{
				update_id: 2003,
				message: {
					date: 1766700200,
					text: 'Third plain from Alice',
					from: { id: 101, first_name: 'Alice', username: 'alice_a' },
					chat: { id: -1002, title: 'Chat Two' },
				},
			},
		];

		for (const msg of messages) {
			const ctx = createExecutionContext();
			await worker.fetch(makeWebhookRequest(msg), testEnv, ctx);
			await waitOnExecutionContext(ctx);
		}
	}

	it('returns summary, newest-first order, filters, wildcard escaping, and pagination', async () => {
		mockFetch(() => [key1.publicJwk]);
		await seedMessages();
		const testEnv = makeEnv();
		const jwt = await makeValidJwt();

		const query = async (qs: string) => {
			const res = await worker.fetch(
				new Request(`https://bot.example.com/admin/api/messages${qs}`, {
					headers: { 'Cf-Access-Jwt-Assertion': jwt },
				}),
				testEnv,
				createExecutionContext()
			);
			expect(res.status).toBe(200);
			return res.json<{
				summary: { total_messages: number; messages_with_links: number; unique_senders: number };
				pagination: { page: number; limit: number; total: number; total_pages: number };
				items: Array<{ update_id: number; raw_text: string; sender_id: string }>;
			}>();
		};

		// All messages newest-first + summary
		const all = await query('');
		expect(all.summary).toEqual({ total_messages: 3, messages_with_links: 1, unique_senders: 2 });
		expect(all.items.map((i) => i.update_id)).toEqual([2003, 2002, 2001]);

		// Literal LIKE wildcard escaping ('%' and '_')
		const escaped = await query('?q=' + encodeURIComponent('100% literal_text'));
		expect(escaped.items.map((i) => i.update_id)).toEqual([2001]);

		const nonMatchingWildcard = await query('?q=' + encodeURIComponent('100X literalXtext'));
		expect(nonMatchingWildcard.items).toHaveLength(0);

		// Filter by sender ID and username
		const bySenderId = await query('?sender=101');
		expect(bySenderId.items.map((i) => i.update_id)).toEqual([2003, 2001]);

		const byUsername = await query('?sender=bob_b');
		expect(byUsername.items.map((i) => i.update_id)).toEqual([2002]);

		// Filter only_links
		const onlyLinks = await query('?only_links=1');
		expect(onlyLinks.items.map((i) => i.update_id)).toEqual([2002]);

		// Filter by chat_id
		const byChat = await query('?chat_id=-1002');
		expect(byChat.items.map((i) => i.update_id)).toEqual([2003]);

		// Filter by time range
		const byRange = await query(`?from=${1766700050 * 1000}&to=${1766700150 * 1000}`);
		expect(byRange.items.map((i) => i.update_id)).toEqual([2002]);

		// Pagination
		const page1 = await query('?page=1&limit=2');
		expect(page1.pagination).toEqual({ page: 1, limit: 2, total: 3, total_pages: 2 });
		expect(page1.items.map((i) => i.update_id)).toEqual([2003, 2002]);

		const page2 = await query('?page=2&limit=2');
		expect(page2.items.map((i) => i.update_id)).toEqual([2001]);
	});

	it('returns 503 JSON when MESSAGES_DB is not bound', async () => {
		mockFetch(() => [key1.publicJwk]);
		const testEnv = makeEnv({ MESSAGES_DB: undefined });
		const jwt = await makeValidJwt();

		const res = await worker.fetch(
			new Request('https://bot.example.com/admin/api/messages', {
				headers: { 'Cf-Access-Jwt-Assertion': jwt },
			}),
			testEnv,
			createExecutionContext()
		);
		expect(res.status).toBe(503);
		const body = await res.json<{ error: string }>();
		expect(body.error).toContain('MESSAGES_DB');
	});
});

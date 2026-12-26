import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';

const TEST_ENV: Env = {
	SECRETBOT: 'test-secret',
	TELEGRAM_BOT_TOKEN: '123456:TEST_TOKEN',
};

function createWebhookRequest(
	body: unknown,
	options: { url?: string; secret?: string | null; rawBody?: string } = {}
): Request {
	const headers = new Headers({ 'content-type': 'application/json' });
	if (options.secret !== null) {
		headers.set('X-Telegram-Bot-Api-Secret-Token', options.secret ?? TEST_ENV.SECRETBOT);
	}
	return new Request(options.url ?? 'https://example.com/telegram', {
		method: 'POST',
		headers,
		body: options.rawBody ?? JSON.stringify(body),
	});
}

describe('Telegram Webhook Worker', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('routes non-/telegram paths to Hello World!', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		for (const url of ['https://example.com/', 'https://example.com/telegram/', 'https://example.com/other']) {
			const ctx = createExecutionContext();
			const res = await worker.fetch(new Request(url), TEST_ENV, ctx);
			await waitOnExecutionContext(ctx);
			expect(res.status).toBe(200);
			expect(await res.text()).toBe('Hello World!');
		}
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('accepts /telegram with query strings and normalized dot-segments', async () => {
		const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
		for (const url of ['https://example.com/telegram?a=1', 'https://example.com/foo/../telegram']) {
			const ctx = createExecutionContext();
			const res = await worker.fetch(createWebhookRequest({}, { url }), TEST_ENV, ctx);
			await waitOnExecutionContext(ctx);
			expect(res.status).toBe(200);
			expect(await res.text()).toBe('Ok');
		}
		expect(logSpy).toHaveBeenCalledTimes(2);
	});

	it('rejects requests with an invalid or missing secret token', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		for (const secret of ['wrong-secret', null]) {
			const ctx = createExecutionContext();
			const res = await worker.fetch(createWebhookRequest({}, { secret }), TEST_ENV, ctx);
			await waitOnExecutionContext(ctx);
			expect(res.status).toBe(403);
			expect(await res.text()).toBe('403 Forbidden Error');
		}
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('returns 400 Bad Request for malformed JSON', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		const ctx = createExecutionContext();
		const res = await worker.fetch(createWebhookRequest(null, { rawBody: '{invalid json' }), TEST_ENV, ctx);
		await waitOnExecutionContext(ctx);
		expect(res.status).toBe(400);
		expect(await res.text()).toBe('Bad Request');
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('returns Ok without outbound fetch for non-text updates', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
		const ctx = createExecutionContext();
		const res = await worker.fetch(createWebhookRequest({ update_id: 1, message: { chat: { id: 42 } } }), TEST_ENV, ctx);
		await waitOnExecutionContext(ctx);
		expect(res.status).toBe(200);
		expect(await res.text()).toBe('Ok');
		expect(fetchSpy).not.toHaveBeenCalled();
		expect(logSpy).toHaveBeenCalledWith('No text message found in update.');
	});

	it('returns Ok without outbound fetch for plain text without links', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		const ctx = createExecutionContext();
		const res = await worker.fetch(
			createWebhookRequest({ message: { chat: { id: 99 }, text: 'สวัสดีครับ ไม่มีลิงก์ในข้อความนี้' } }),
			TEST_ENV,
			ctx
		);
		await waitOnExecutionContext(ctx);
		expect(res.status).toBe(200);
		expect(await res.text()).toBe('Ok');
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('sends vxtwitter, fixupx, and cunnyx links for X/Twitter URLs', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
		vi.spyOn(console, 'log').mockImplementation(() => {});
		const ctx = createExecutionContext();
		const res = await worker.fetch(
			createWebhookRequest({
				message: {
					chat: { id: -1001234567890 },
					text: 'https://x.com/user/status/123456789?s=20&t=abc',
				},
			}),
			TEST_ENV,
			ctx
		);
		await waitOnExecutionContext(ctx);
		expect(res.status).toBe(200);
		expect(await res.text()).toBe('Ok');

		expect(fetchSpy).toHaveBeenCalledTimes(3);
		const expectedEndpoint = `https://api.telegram.org/bot${TEST_ENV.TELEGRAM_BOT_TOKEN}/sendMessage`;

		const calls = fetchSpy.mock.calls.map(([url, init]) => ({
			url,
			method: init?.method,
			contentType: new Headers(init?.headers).get('content-type'),
			body: JSON.parse(String(init?.body)),
		}));

		expect(calls).toEqual([
			{
				url: expectedEndpoint,
				method: 'POST',
				contentType: 'application/json;charset=UTF-8',
				body: {
					chat_id: -1001234567890,
					text: 'https://vxtwitter.com/user/status/123456789',
				},
			},
			{
				url: expectedEndpoint,
				method: 'POST',
				contentType: 'application/json;charset=UTF-8',
				body: {
					chat_id: -1001234567890,
					text: 'https://fixupx.com/user/status/123456789',
				},
			},
			{
				url: expectedEndpoint,
				method: 'POST',
				contentType: 'application/json;charset=UTF-8',
				body: {
					chat_id: -1001234567890,
					text: 'https://cunnyx.com/user/status/123456789',
				},
			},
		]);
	});

	it('deduplicates X/Twitter links that differ only in tracking parameters', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
		vi.spyOn(console, 'log').mockImplementation(() => {});
		const ctx = createExecutionContext();
		const res = await worker.fetch(
			createWebhookRequest({
				message: {
					chat: { id: -1001234567890 },
					text: 'https://x.com/user/status/123?s=20&t=AAA https://x.com/user/status/123?s=46&t=BBB',
				},
			}),
			TEST_ENV,
			ctx
		);
		await waitOnExecutionContext(ctx);
		expect(res.status).toBe(200);
		expect(fetchSpy).toHaveBeenCalledTimes(3);
		expect(fetchSpy.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).text)).toEqual([
			'https://vxtwitter.com/user/status/123',
			'https://fixupx.com/user/status/123',
			'https://cunnyx.com/user/status/123',
		]);
	});

	it('deduplicates repeated links and handles single-link fast path', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
		vi.spyOn(console, 'log').mockImplementation(() => {});

		// Single @handle link hits the single-link fast path
		const ctx1 = createExecutionContext();
		const res1 = await worker.fetch(
			createWebhookRequest({
				message: {
					chat: { id: 77 },
					text: 'Check @artist_name and @artist_name again',
				},
			}),
			TEST_ENV,
			ctx1
		);
		await waitOnExecutionContext(ctx1);
		expect(res1.status).toBe(200);
		expect(fetchSpy).toHaveBeenCalledTimes(1);
		expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body))).toEqual({
			chat_id: 77,
			text: 'https://twitter.com/artist_name',
		});

		fetchSpy.mockClear();

		// Duplicate X links send vxtwitter + fixupx + cunnyx once each
		const ctx2 = createExecutionContext();
		const res2 = await worker.fetch(
			createWebhookRequest({
				message: {
					chat: { id: 77 },
					text: 'https://x.com/a/status/1 https://x.com/a/status/1',
				},
			}),
			TEST_ENV,
			ctx2
		);
		await waitOnExecutionContext(ctx2);
		expect(res2.status).toBe(200);
		expect(fetchSpy).toHaveBeenCalledTimes(3);
	});

	it('handles rejected Telegram API fetch calls without throwing', async () => {
		const error = new Error('network failure');
		vi.spyOn(globalThis, 'fetch').mockRejectedValue(error);
		vi.spyOn(console, 'log').mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		// Single-link rejection
		const ctx1 = createExecutionContext();
		const res1 = await worker.fetch(
			createWebhookRequest({ message: { chat: { id: 5 }, text: '@someone' } }),
			TEST_ENV,
			ctx1
		);
		await waitOnExecutionContext(ctx1);
		expect(res1.status).toBe(200);
		expect(await res1.text()).toBe('Ok');
		expect(errorSpy).toHaveBeenCalledWith('Message send failed for link: https://twitter.com/someone in chat: 5', error);

		errorSpy.mockClear();

		// Multi-link rejection
		const ctx2 = createExecutionContext();
		const res2 = await worker.fetch(
			createWebhookRequest({ message: { chat: { id: 'chat-str' }, text: 'https://x.com/u/status/123' } }),
			TEST_ENV,
			ctx2
		);
		await waitOnExecutionContext(ctx2);
		expect(res2.status).toBe(200);
		expect(await res2.text()).toBe('Ok');
		expect(errorSpy).toHaveBeenCalledTimes(3);
		expect(errorSpy).toHaveBeenCalledWith(
			'Message send failed for link: https://vxtwitter.com/u/status/123 in chat: chat-str',
			error
		);
		expect(errorSpy).toHaveBeenCalledWith(
			'Message send failed for link: https://fixupx.com/u/status/123 in chat: chat-str',
			error
		);
		expect(errorSpy).toHaveBeenCalledWith(
			'Message send failed for link: https://cunnyx.com/u/status/123 in chat: chat-str',
			error
		);
	});
});

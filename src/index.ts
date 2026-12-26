import { ADMIN_SECURITY_HEADERS, requireAccessAuth } from './access';
import { renderDashboardHtml } from './dashboard';
import { extractLinks } from './repair';
import {
	buildMessageRecord,
	parseMessageQueryParams,
	queryMessages,
	saveMessage,
	type TelegramUpdate,
} from './storage';

export { normalizeText, repairLinks, convertToFixupX, stripTrackingParams } from './repair';

const TELEGRAM_PATH = '/telegram';
const ADMIN_PATH = '/admin';
const ADMIN_MESSAGES_API_PATH = '/admin/api/messages';
const SECRET_HEADER = 'X-Telegram-Bot-Api-Secret-Token';
const JSON_HEADERS = { 'content-type': 'application/json;charset=UTF-8' } as const;
const FORBIDDEN_INIT = { status: 403 } as const;
const BAD_REQUEST_INIT = { status: 400 } as const;
const ADMIN_CSP =
	"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'none'; frame-ancestors 'none'; base-uri 'none';";

const ADMIN_HTML_HEADERS: Record<string, string> = {
	...ADMIN_SECURITY_HEADERS,
	'content-type': 'text/html;charset=UTF-8',
	'Content-Security-Policy': ADMIN_CSP,
};

const ADMIN_JSON_HEADERS: Record<string, string> = {
	...ADMIN_SECURITY_HEADERS,
	'content-type': 'application/json;charset=UTF-8',
};

/**
 * Zero-allocation fast classifier for '/' and '/telegram', falling back to WHATWG URL
 * parsing for '/admin*' routes, dot-segments, percent-encoding, or backslashes.
 */
function classifyFastPath(rawUrl: string): 'telegram' | 'root' | 'other' {
	const schemeEnd = rawUrl.indexOf('://');
	if (schemeEnd === -1) return 'other';

	const authorityStart = schemeEnd + 3;
	const qIdx = rawUrl.indexOf('?', authorityStart);
	const hIdx = rawUrl.indexOf('#', authorityStart);
	const endIdx = qIdx === -1 ? (hIdx === -1 ? rawUrl.length : hIdx) : hIdx === -1 ? qIdx : qIdx < hIdx ? qIdx : hIdx;

	const bsIdx = rawUrl.indexOf('\\', authorityStart);
	if (bsIdx !== -1 && bsIdx < endIdx) return 'other';

	const pathStart = rawUrl.indexOf('/', authorityStart);
	if (pathStart === -1 || pathStart >= endIdx) return 'root';

	const pathLen = endIdx - pathStart;
	if (pathLen === 1) return 'root';
	if (pathLen === 9 && rawUrl.startsWith(TELEGRAM_PATH, pathStart)) return 'telegram';

	return 'other';
}

function buildPayload(chatId: number | string, link: string): string {
	if (typeof chatId === 'number' && Number.isFinite(chatId)) {
		return '{"chat_id":' + chatId + ',"text":' + JSON.stringify(link) + '}';
	}
	return JSON.stringify({ chat_id: chatId, text: link });
}

function methodNotAllowed(): Response {
	return new Response('Method Not Allowed', {
		status: 405,
		headers: {
			...ADMIN_SECURITY_HEADERS,
			Allow: 'GET',
		},
	});
}

async function handleTelegramWebhook(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
	if (request.headers.get(SECRET_HEADER) !== env.SECRETBOT) {
		return new Response('403 Forbidden Error', FORBIDDEN_INIT);
	}

	let update: TelegramUpdate | null;
	try {
		update = await request.json<TelegramUpdate>();
	} catch {
		return new Response('Bad Request', BAD_REQUEST_INIT);
	}

	const text = update?.message?.text;
	if (!text) {
		console.log('No text message found in update.');
		return new Response('Ok');
	}

	const extracted = extractLinks(text);

	// Persist all incoming text messages (with or without links) when D1 is bound.
	if (env.MESSAGES_DB) {
		const record = buildMessageRecord(update!, extracted);
		const savePromise = saveMessage(env.MESSAGES_DB, record).catch((err) => {
			console.error('Failed to save message to D1:', err);
		});
		if (ctx) {
			ctx.waitUntil(savePromise);
		} else {
			await savePromise;
		}
	}

	if (extracted === null) {
		return new Response('Ok');
	}

	const { links, linkx } = extracted;
	const linksLen = links !== null ? links.length : 0;
	const linkxLen = linkx !== null ? linkx.length : 0;
	const total = linksLen + linkxLen;
	const endpoint = 'https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage';
	const chatId = update!.message!.chat.id;

	// Single-link fast path: avoid allocating promise/context arrays and Promise.allSettled.
	if (total === 1) {
		const link = linksLen === 1 ? links![0] : linkx![0];
		console.log('Found link:', link);
		try {
			await fetch(endpoint, {
				method: 'POST',
				headers: JSON_HEADERS,
				body: buildPayload(chatId, link),
			});
		} catch (reason) {
			console.error(`Message send failed for link: ${link} in chat: ${chatId}`, reason);
		}
		return new Response('Ok');
	}

	const fetchPromises: Promise<Response>[] = new Array(total);
	const fetchContexts: string[] = new Array(total);
	let idx = 0;

	if (links !== null) {
		for (let i = 0; i < linksLen; i++) {
			const link = links[i];
			console.log('Found link:', link);
			fetchContexts[idx] = link;
			fetchPromises[idx] = fetch(endpoint, {
				method: 'POST',
				headers: JSON_HEADERS,
				body: buildPayload(chatId, link),
			});
			idx++;
		}
	}

	if (linkx !== null) {
		for (let i = 0; i < linkxLen; i++) {
			const link = linkx[i];
			console.log('Found link:', link);
			fetchContexts[idx] = link;
			fetchPromises[idx] = fetch(endpoint, {
				method: 'POST',
				headers: JSON_HEADERS,
				body: buildPayload(chatId, link),
			});
			idx++;
		}
	}

	const results = await Promise.allSettled(fetchPromises);
	for (let i = 0; i < total; i++) {
		const result = results[i];
		if (result.status === 'rejected') {
			console.error(`Message send failed for link: ${fetchContexts[i]} in chat: ${chatId}`, result.reason);
		}
	}

	return new Response('Ok');
}

async function handleAdminRoute(request: Request, env: Env, url: URL): Promise<Response> {
	const auth = await requireAccessAuth(request, env);
	if (!auth.ok) return auth.response;

	if (url.pathname === ADMIN_PATH || url.pathname === `${ADMIN_PATH}/`) {
		if (request.method !== 'GET') return methodNotAllowed();
		return new Response(renderDashboardHtml(), {
			status: 200,
			headers: ADMIN_HTML_HEADERS,
		});
	}

	if (url.pathname === ADMIN_MESSAGES_API_PATH) {
		if (request.method !== 'GET') return methodNotAllowed();
		if (!env.MESSAGES_DB) {
			return new Response(JSON.stringify({ error: 'D1 database binding MESSAGES_DB is not configured.' }), {
				status: 503,
				headers: ADMIN_JSON_HEADERS,
			});
		}
		try {
			const params = parseMessageQueryParams(url.searchParams);
			const result = await queryMessages(env.MESSAGES_DB, params);
			return new Response(JSON.stringify({ viewer: auth.identity, ...result }), {
				status: 200,
				headers: ADMIN_JSON_HEADERS,
			});
		} catch (err) {
			console.error('Failed to query messages from D1:', err);
			return new Response(JSON.stringify({ error: 'Failed to query archived messages.' }), {
				status: 500,
				headers: ADMIN_JSON_HEADERS,
			});
		}
	}

	return new Response('Not Found', {
		status: 404,
		headers: ADMIN_SECURITY_HEADERS,
	});
}

export default {
	async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
		const fast = classifyFastPath(request.url);
		if (fast === 'telegram') {
			return handleTelegramWebhook(request, env, ctx);
		}
		if (fast === 'root') {
			return new Response('Hello World!');
		}

		const url = new URL(request.url);
		if (url.pathname === TELEGRAM_PATH) {
			return handleTelegramWebhook(request, env, ctx);
		}
		if (url.pathname === ADMIN_PATH || url.pathname.startsWith(`${ADMIN_PATH}/`)) {
			return handleAdminRoute(request, env, url);
		}

		return new Response('Hello World!');
	},
};
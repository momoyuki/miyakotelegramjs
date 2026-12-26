import { ADMIN_SECURITY_HEADERS, requireAccessAuth } from './access';
import { renderDashboardHtml } from './dashboard';
import { extractLinks } from './repair';
import {
	buildMessageRecord,
	deleteMessage,
	exportMessages,
	formatMessagesCsv,
	parseMessageQueryParams,
	queryAnalytics,
	queryFilterOptions,
	queryMessages,
	saveMessage,
	updateMessageAnnotation,
	validateAnnotationPatch,
	type TelegramUpdate,
} from './storage';

export { normalizeText, repairLinks, convertToFixupX, convertToCunnyX, stripTrackingParams } from './repair';

const TELEGRAM_PATH = '/telegram';
const ADMIN_PATH = '/admin';
const ADMIN_MESSAGES_API_PATH = '/admin/api/messages';
const ADMIN_MESSAGE_ITEM_PREFIX = '/admin/api/messages/';
const ADMIN_FILTERS_API_PATH = '/admin/api/filters';
const ADMIN_ANALYTICS_API_PATH = '/admin/api/analytics';
const ADMIN_EXPORT_API_PATH = '/admin/api/export';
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

function methodNotAllowed(allow = 'GET'): Response {
	return new Response('Method Not Allowed', {
		status: 405,
		headers: {
			...ADMIN_SECURITY_HEADERS,
			Allow: allow,
		},
	});
}

function missingDbResponse(): Response {
	return new Response(JSON.stringify({ error: 'D1 database binding MESSAGES_DB is not configured.' }), {
		status: 503,
		headers: ADMIN_JSON_HEADERS,
	});
}

function checkSameOriginMutation(request: Request, url: URL): Response | null {
	const fetchSite = request.headers.get('Sec-Fetch-Site')?.trim().toLowerCase();
	if (fetchSite === 'cross-site') {
		return new Response(JSON.stringify({ error: 'Cross-site mutation rejected.' }), {
			status: 403,
			headers: ADMIN_JSON_HEADERS,
		});
	}

	const originHeader = request.headers.get('Origin');
	if (originHeader !== null) {
		try {
			const parsedOrigin = new URL(originHeader).origin;
			if (parsedOrigin !== url.origin) {
				return new Response(JSON.stringify({ error: 'Cross-origin mutation rejected.' }), {
					status: 403,
					headers: ADMIN_JSON_HEADERS,
				});
			}
		} catch {
			return new Response(JSON.stringify({ error: 'Invalid Origin header.' }), {
				status: 403,
				headers: ADMIN_JSON_HEADERS,
			});
		}
	}

	return null;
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
		if (request.method !== 'GET') return methodNotAllowed('GET');
		return new Response(renderDashboardHtml(), {
			status: 200,
			headers: ADMIN_HTML_HEADERS,
		});
	}

	if (url.pathname === ADMIN_MESSAGES_API_PATH) {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (!env.MESSAGES_DB) return missingDbResponse();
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

	if (url.pathname === ADMIN_FILTERS_API_PATH) {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (!env.MESSAGES_DB) return missingDbResponse();
		try {
			const result = await queryFilterOptions(env.MESSAGES_DB);
			return new Response(JSON.stringify(result), {
				status: 200,
				headers: ADMIN_JSON_HEADERS,
			});
		} catch (err) {
			console.error('Failed to query filter options from D1:', err);
			return new Response(JSON.stringify({ error: 'Failed to query filter options.' }), {
				status: 500,
				headers: ADMIN_JSON_HEADERS,
			});
		}
	}

	if (url.pathname === ADMIN_ANALYTICS_API_PATH) {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (!env.MESSAGES_DB) return missingDbResponse();
		try {
			const params = parseMessageQueryParams(url.searchParams);
			const tzRaw = url.searchParams.get('tz_offset')?.trim() ?? '';
			const tzOffset = /^-?\d+$/.test(tzRaw) ? Number.parseInt(tzRaw, 10) : 0;
			const result = await queryAnalytics(env.MESSAGES_DB, params, tzOffset);
			return new Response(JSON.stringify(result), {
				status: 200,
				headers: ADMIN_JSON_HEADERS,
			});
		} catch (err) {
			console.error('Failed to query analytics from D1:', err);
			return new Response(JSON.stringify({ error: 'Failed to query analytics.' }), {
				status: 500,
				headers: ADMIN_JSON_HEADERS,
			});
		}
	}

	if (url.pathname === ADMIN_EXPORT_API_PATH) {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (!env.MESSAGES_DB) return missingDbResponse();
		const format = (url.searchParams.get('format') ?? 'csv').trim().toLowerCase();
		if (format !== 'csv' && format !== 'json') {
			return new Response(JSON.stringify({ error: 'format must be csv or json.' }), {
				status: 400,
				headers: ADMIN_JSON_HEADERS,
			});
		}
		try {
			const params = parseMessageQueryParams(url.searchParams);
			const limitRaw = url.searchParams.get('limit')?.trim() ?? '';
			const maxRows = /^\d+$/.test(limitRaw) ? Number.parseInt(limitRaw, 10) : 5000;
			const result = await exportMessages(env.MESSAGES_DB, params, maxRows);
			const exportedAt = new Date().toISOString();
			const dayStamp = exportedAt.slice(0, 10);

			if (format === 'csv') {
				return new Response(formatMessagesCsv(result.items), {
					status: 200,
					headers: {
						...ADMIN_SECURITY_HEADERS,
						'content-type': 'text/csv; charset=UTF-8',
						'Content-Disposition': `attachment; filename="miyako-messages-${dayStamp}.csv"`,
						'X-Export-Count': String(result.items.length),
						'X-Export-Truncated': result.truncated ? '1' : '0',
					},
				});
			}

			return new Response(
				JSON.stringify(
					{
						exported_at: exportedAt,
						total: result.total,
						truncated: result.truncated,
						items: result.items,
					},
					null,
					2
				),
				{
					status: 200,
					headers: {
						...ADMIN_SECURITY_HEADERS,
						'content-type': 'application/json; charset=UTF-8',
						'Content-Disposition': `attachment; filename="miyako-messages-${dayStamp}.json"`,
						'X-Export-Count': String(result.items.length),
						'X-Export-Truncated': result.truncated ? '1' : '0',
					},
				}
			);
		} catch (err) {
			console.error('Failed to export messages from D1:', err);
			return new Response(JSON.stringify({ error: 'Failed to export archived messages.' }), {
				status: 500,
				headers: ADMIN_JSON_HEADERS,
			});
		}
	}

	if (url.pathname.startsWith(ADMIN_MESSAGE_ITEM_PREFIX)) {
		if (request.method !== 'PATCH' && request.method !== 'DELETE') {
			return methodNotAllowed('PATCH, DELETE');
		}
		const csrfError = checkSameOriginMutation(request, url);
		if (csrfError) return csrfError;
		if (!env.MESSAGES_DB) return missingDbResponse();

		const rawId = url.pathname.slice(ADMIN_MESSAGE_ITEM_PREFIX.length);
		const id = Number(rawId);
		if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(id)) {
			return new Response(JSON.stringify({ error: 'Invalid message ID.' }), {
				status: 400,
				headers: ADMIN_JSON_HEADERS,
			});
		}

		if (request.method === 'PATCH') {
			let body: unknown;
			try {
				body = await request.json<unknown>();
			} catch {
				return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), {
					status: 400,
					headers: ADMIN_JSON_HEADERS,
				});
			}

			const validation = validateAnnotationPatch(body);
			if (!validation.ok) {
				return new Response(JSON.stringify({ error: validation.error }), {
					status: 400,
					headers: ADMIN_JSON_HEADERS,
				});
			}

			try {
				const item = await updateMessageAnnotation(env.MESSAGES_DB, id, validation.patch);
				if (!item) {
					return new Response(JSON.stringify({ error: 'Message not found.' }), {
						status: 404,
						headers: ADMIN_JSON_HEADERS,
					});
				}
				return new Response(JSON.stringify({ item }), {
					status: 200,
					headers: ADMIN_JSON_HEADERS,
				});
			} catch (err) {
				console.error('Failed to update message annotation in D1:', err);
				return new Response(JSON.stringify({ error: 'Failed to update message.' }), {
					status: 500,
					headers: ADMIN_JSON_HEADERS,
				});
			}
		}

		try {
			const deleted = await deleteMessage(env.MESSAGES_DB, id);
			if (!deleted) {
				return new Response(JSON.stringify({ error: 'Message not found.' }), {
					status: 404,
					headers: ADMIN_JSON_HEADERS,
				});
			}
			return new Response(JSON.stringify({ deleted: true, id }), {
				status: 200,
				headers: ADMIN_JSON_HEADERS,
			});
		} catch (err) {
			console.error('Failed to delete message from D1:', err);
			return new Response(JSON.stringify({ error: 'Failed to delete message.' }), {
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
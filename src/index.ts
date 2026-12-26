import { extractLinks } from './repair';

export { normalizeText, repairLinks, convertToFixupX } from './repair';

const TELEGRAM_PATH = '/telegram';
const SECRET_HEADER = 'X-Telegram-Bot-Api-Secret-Token';
const JSON_HEADERS = { 'content-type': 'application/json;charset=UTF-8' } as const;
const FORBIDDEN_INIT = { status: 403 } as const;
const BAD_REQUEST_INIT = { status: 400 } as const;

interface TelegramUpdate {
	message?: {
		text?: string;
		chat: {
			id: number | string;
		};
	};
}

/**
 * Zero-allocation check for pathname === '/telegram', falling back to URL parsing
 * only when dot-segments, percent-encoding, or backslashes appear in the path.
 */
function isTelegramPath(rawUrl: string): boolean {
	const schemeEnd = rawUrl.indexOf('://');
	if (schemeEnd === -1) return new URL(rawUrl).pathname === TELEGRAM_PATH;

	const authorityStart = schemeEnd + 3;
	const qIdx = rawUrl.indexOf('?', authorityStart);
	const hIdx = rawUrl.indexOf('#', authorityStart);
	const endIdx = qIdx === -1 ? (hIdx === -1 ? rawUrl.length : hIdx) : hIdx === -1 ? qIdx : qIdx < hIdx ? qIdx : hIdx;

	// If backslash appears anywhere before query/hash, defer to WHATWG URL parser.
	if (rawUrl.indexOf('\\', authorityStart) !== -1 && rawUrl.indexOf('\\', authorityStart) < endIdx) {
		return new URL(rawUrl).pathname === TELEGRAM_PATH;
	}

	const pathStart = rawUrl.indexOf('/', authorityStart);
	if (pathStart === -1 || pathStart >= endIdx) return false;

	const pathLen = endIdx - pathStart;
	if (pathLen === 9 && rawUrl.startsWith(TELEGRAM_PATH, pathStart)) return true;

	// Fall back only if the path might normalize via dot-segments or percent-encoding.
	const dotIdx = rawUrl.indexOf('/.', pathStart);
	if (dotIdx !== -1 && dotIdx < endIdx) return new URL(rawUrl).pathname === TELEGRAM_PATH;

	const pctIdx = rawUrl.indexOf('%', pathStart);
	if (pctIdx !== -1 && pctIdx < endIdx) return new URL(rawUrl).pathname === TELEGRAM_PATH;

	return false;
}

function buildPayload(chatId: number | string, link: string): string {
	if (typeof chatId === 'number' && Number.isFinite(chatId)) {
		return '{"chat_id":' + chatId + ',"text":' + JSON.stringify(link) + '}';
	}
	return JSON.stringify({ chat_id: chatId, text: link });
}

export default {
	async fetch(request: Request, env: Env, _ctx?: ExecutionContext): Promise<Response> {
		if (!isTelegramPath(request.url)) {
			return new Response('Hello World!');
		}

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
	},
};
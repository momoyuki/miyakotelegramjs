import { stripTrackingParams, stripTrackingParamsInText } from './tracking';

export { stripTrackingParams };

// Bitflags for ASCII character classification (codes 0..127).
const BIT_WS = 1;
const BIT_DIGIT = 2;
const BIT_ALPHA = 4;
const BIT_ALNUM = BIT_DIGIT | BIT_ALPHA;
const BIT_WORD = 8;
const BIT_DOMAIN_EXTRA = 16;
const BIT_DOMAIN = BIT_ALNUM | BIT_DOMAIN_EXTRA;
const BIT_STATUS_BLOCK = 32;
const BIT_STATUS_STOP = 64;
const BIT_QUERY_SAFE = 128;

const CHAR_CLASS = new Uint8Array(128);
for (let c = 9; c <= 13; c++) CHAR_CLASS[c] |= BIT_WS | BIT_STATUS_STOP;
CHAR_CLASS[32] |= BIT_WS | BIT_STATUS_STOP; // ' '
for (let c = 48; c <= 57; c++) CHAR_CLASS[c] |= BIT_DIGIT | BIT_WORD | BIT_STATUS_BLOCK | BIT_QUERY_SAFE; // '0'..'9'
for (let c = 65; c <= 90; c++) CHAR_CLASS[c] |= BIT_ALPHA | BIT_WORD | BIT_STATUS_BLOCK | BIT_QUERY_SAFE; // 'A'..'Z'
for (let c = 97; c <= 122; c++) CHAR_CLASS[c] |= BIT_ALPHA | BIT_WORD | BIT_STATUS_BLOCK | BIT_QUERY_SAFE; // 'a'..'z'
CHAR_CLASS[95] |= BIT_WORD | BIT_STATUS_BLOCK | BIT_QUERY_SAFE; // '_'
CHAR_CLASS[45] |= BIT_DOMAIN_EXTRA | BIT_STATUS_BLOCK | BIT_QUERY_SAFE; // '-'
CHAR_CLASS[46] |= BIT_DOMAIN_EXTRA | BIT_STATUS_BLOCK | BIT_STATUS_STOP; // '.'
CHAR_CLASS[40] |= BIT_DOMAIN_EXTRA; // '('
CHAR_CLASS[41] |= BIT_DOMAIN_EXTRA | BIT_STATUS_STOP; // ')'
CHAR_CLASS[47] |= BIT_STATUS_BLOCK; // '/'
CHAR_CLASS[58] |= BIT_STATUS_BLOCK | BIT_STATUS_STOP; // ':'
CHAR_CLASS[64] |= BIT_STATUS_BLOCK; // '@'
for (const ch of "]},!?;:'\"") CHAR_CLASS[ch.charCodeAt(0)] |= BIT_STATUS_STOP;
for (const ch of '=&%+') CHAR_CLASS[ch.charCodeAt(0)] |= BIT_QUERY_SAFE;

// Hoisted RegExps (compiled once per isolate, zero per-call allocation).
const RE_NON_ASCII = /[\x80-\uFFFF]/;
// Minimum non-ASCII code point that can decompose to '.', '(', ':', '/', or '@' under NFKC is U+2024.
// Returns false in O(1) for all V8 one-byte strings.
const RE_HIGH_TRIGGER = /[\u2024-\uFFFF]/;
const RE_PROTO_HEAD = /h\s*t\s*t\s*p(?:\s*s)?|:\s*\/\s*\/+|\/\s*\/+/gi;
const RE_DIRTY_PROTO =
	/(?:h\s+t|ht\s+t|htt\s+p|[Hh]\s*[Tt]\s*[Tt]\s*[Pp](?!s?:\/\/[a-zA-Z0-9])|H\s*[Tt]\s*[Tt]\s*[Pp]|hT|htT|httP|httpS|(?<!https?):\s*\/\s*\/|:\s+\/|(?<!:)\/\s*\/)/;
const RE_PAD_URLS = /(https?:\/\/[^\s]+)/g;
const RE_X_DOMAINS = /(?:https?:\/\/)?(?:x\.com|twitter\.com)/g;
const RE_PIXIV = /(?:https?:\/\/)?(?:www\.)?pixiv\.net\/?\s*\n\s*artworks/gi;
const RE_HANDLES = /@(\w+)/g;
const RE_DISCORD = /(?:https?:\/\/)?discord\s*\.gg/gi;
const RE_DISCORD_SPACED = /discord\s+\.gg/i;
const RE_LABELS = /Artist:|Cr\.|linkdiscord:/gi;
const RE_HAS_X_CI = /x\.com|twitter\.com/i;
const RE_URL_EXTRACT = /https?:\/\/\S+/g;
// Anchored zero-backtracking trigger scan (no leading [^\s]*).
const RE_TRIGGER_CORE = /http|:\/\/|x\.com|twitter\.com|@\w|\.[gG][gG]|(?:[Aa][Rr][Tt][Ii][Ss][Tt]:|[Cc][Rr]\.|[Ll][Ii][Nn][Kk][Dd][Ii][Ss][Cc][Oo][Rr][Dd]:)[^\s]/g;

export interface ExtractedLinks {
	links: string[] | null;
	linkx: string[] | null;
}

// Reusable out-parameters for matchDomainAfter to avoid tuple allocations.
let gDStart = 0;
let gDEnd = 0;
let gEndNonAlnum = 0;

function isSpace(c: number): boolean {
	if (c < 128) return (CHAR_CLASS[c] & BIT_WS) !== 0;
	return (
		c === 0x00a0 ||
		c === 0x1680 ||
		(c >= 0x2000 && c <= 0x200a) ||
		c === 0x2028 ||
		c === 0x2029 ||
		c === 0x202f ||
		c === 0x205f ||
		c === 0x3000 ||
		c === 0xfeff
	);
}

function isWord(c: number): boolean {
	return c < 128 && (CHAR_CLASS[c] & BIT_WORD) !== 0;
}

function isAlnum(c: number): boolean {
	return c < 128 && (CHAR_CLASS[c] & BIT_ALNUM) !== 0;
}

function isAlpha(c: number): boolean {
	return c < 128 && (CHAR_CLASS[c] & BIT_ALPHA) !== 0;
}

function isDomainChar(c: number): boolean {
	return c < 128 && (CHAR_CLASS[c] & BIT_DOMAIN) !== 0;
}

function isDomainExtra(c: number): boolean {
	return c < 128 && (CHAR_CLASS[c] & BIT_DOMAIN_EXTRA) !== 0;
}

function isStatusBlock(c: number): boolean {
	return c < 128 && (CHAR_CLASS[c] & BIT_STATUS_BLOCK) !== 0;
}

function isStatusStop(c: number): boolean {
	return c < 128 ? (CHAR_CLASS[c] & BIT_STATUS_STOP) !== 0 : isSpace(c);
}

function fastTrimAscii(s: string): string {
	const len = s.length;
	if (len === 0) return s;
	return s.charCodeAt(0) > 32 && s.charCodeAt(len - 1) > 32 ? s : s.trim();
}

export function normalizeText(text: string): string {
	if (text.length === 0 || !RE_NON_ASCII.test(text)) return text;
	return text.normalize('NFKC');
}

/**
 * Returns the index of the '/' immediately following 'x.com' or 'twitter.com'
 * if text is a clean single X/Twitter URL (optionally with a safe query string),
 * or -1 otherwise.
 */
function tryCleanXUrl(text: string): number {
	const len = text.length;
	if (len < 14 || text.charCodeAt(0) !== 104) return -1; // 'h'

	let restStart = -1;
	const c4 = text.charCodeAt(4);
	if (c4 === 115) {
		// 's'
		if (text.startsWith('https://x.com/')) restStart = 13;
		else if (text.startsWith('https://twitter.com/')) restStart = 19;
		else return -1;
	} else if (c4 === 58) {
		// ':'
		if (text.startsWith('http://x.com/')) restStart = 12;
		else if (text.startsWith('http://twitter.com/')) restStart = 18;
		else return -1;
	} else {
		return -1;
	}

	let prevSlash = false;
	let inQuery = false;
	for (let i = restStart; i < len; i++) {
		const c = text.charCodeAt(i);
		if (inQuery) {
			if (c >= 128 || (CHAR_CLASS[c] & BIT_QUERY_SAFE) === 0) return -1;
			continue;
		}
		if (c === 47) {
			// '/'
			if (prevSlash) return -1;
			prevSlash = true;
		} else if (c < 128 && ((CHAR_CLASS[c] & BIT_WORD) !== 0 || c === 45)) {
			prevSlash = false;
		} else if (c === 63) {
			// '?'
			inQuery = true;
		} else {
			return -1;
		}
	}
	return restStart;
}

function replaceParens(s: string): string {
	let idx = s.indexOf('(');
	if (idx === -1) return s;

	const len = s.length;
	let out = '';
	let copied = 0;

	while (idx !== -1) {
		let j = idx + 1;
		while (j < len && isSpace(s.charCodeAt(j))) j++;
		if (j < len) {
			const c = s.charCodeAt(j);
			if (c === 46) {
				// '.'
				let k = j + 1;
				while (k < len && isSpace(s.charCodeAt(k))) k++;
				if (k < len && s.charCodeAt(k) === 41) {
					// ')'
					out += s.slice(copied, idx) + '.';
					copied = k + 1;
					idx = s.indexOf('(', copied);
					continue;
				}
			} else if ((c | 32) === 99 && j + 2 < len && (s.charCodeAt(j + 1) | 32) === 111 && (s.charCodeAt(j + 2) | 32) === 109) {
				// 'com' case-insensitive
				let k = j + 3;
				while (k < len && isSpace(s.charCodeAt(k))) k++;
				if (k < len && s.charCodeAt(k) === 41) {
					out += s.slice(copied, idx) + 'com';
					copied = k + 1;
					idx = s.indexOf('(', copied);
					continue;
				}
			}
		}
		idx = s.indexOf('(', idx + 1);
	}

	return copied === 0 ? s : out + s.slice(copied);
}

function collapseWordDots(s: string): string {
	let dot = s.indexOf('.');
	if (dot === -1) return s;

	const len = s.length;
	let lastConsumed = 0;
	let out = '';
	let copied = 0;

	while (dot !== -1) {
		// Skip consecutive dot runs (e.g., '....') in linear time without repeated indexOf calls.
		if (dot + 1 < len && s.charCodeAt(dot + 1) === 46) {
			let endDots = dot + 2;
			while (endDots < len && s.charCodeAt(endDots) === 46) endDots++;
			dot = s.indexOf('.', endDots);
			continue;
		}
		let l = dot - 1;
		while (l >= lastConsumed && isSpace(s.charCodeAt(l))) l--;
		if (l >= lastConsumed && isWord(s.charCodeAt(l))) {
			let r = dot + 1;
			while (r < len && isSpace(s.charCodeAt(r))) r++;
			if (r < len && isWord(s.charCodeAt(r))) {
				let wordEnd = r + 1;
				while (wordEnd < len && isWord(s.charCodeAt(wordEnd))) wordEnd++;
				// Always advance lastConsumed to preserve JS regex semantics on 'a.b . c' vs 'a . b . c'.
				lastConsumed = wordEnd;
				if (l + 1 < dot || dot + 1 < r) {
					out += s.slice(copied, l + 1) + '.';
					copied = r;
				}
				dot = s.indexOf('.', wordEnd);
				continue;
			}
		}
		dot = s.indexOf('.', dot + 1);
	}

	return copied === 0 ? s : out + s.slice(copied);
}

function matchDomainAfter(s: string, start: number, len: number): boolean {
	let p = start;
	while (p < len && !isAlnum(s.charCodeAt(p))) p++;
	gEndNonAlnum = p;
	if (p >= len) return false;

	let domEnd = p;
	let foundDotAfterP = false;
	while (domEnd < len && isDomainChar(s.charCodeAt(domEnd))) {
		if (
			s.charCodeAt(domEnd) === 46 &&
			domEnd > p &&
			domEnd + 2 < len &&
			isAlpha(s.charCodeAt(domEnd + 1)) &&
			isAlpha(s.charCodeAt(domEnd + 2))
		) {
			foundDotAfterP = true;
		}
		domEnd++;
	}

	let dStart = -1;
	if (foundDotAfterP) {
		dStart = p;
	} else if (
		p >= start + 2 &&
		s.charCodeAt(p - 1) === 46 &&
		isDomainExtra(s.charCodeAt(p - 2)) &&
		p + 1 < domEnd &&
		isAlpha(s.charCodeAt(p)) &&
		isAlpha(s.charCodeAt(p + 1))
	) {
		// Mirrors [^a-z0-9]* backtracking into trailing [-.()] followed by '.tld'.
		dStart = p - 2;
	} else {
		return false;
	}

	let dEnd = domEnd;
	while (dEnd < len && !isSpace(s.charCodeAt(dEnd))) dEnd++;
	gDStart = dStart;
	gDEnd = dEnd;
	return true;
}

function repairObfuscatedProtocols(s: string): string {
	if (s.indexOf('.') === -1) return s;

	const len = s.length;
	RE_PROTO_HEAD.lastIndex = 0;
	let m: RegExpExecArray | null;
	let out = '';
	let copied = 0;

	while ((m = RE_PROTO_HEAD.exec(s)) !== null) {
		const mStart = m.index;
		const mEnd = RE_PROTO_HEAD.lastIndex;
		const isHttp = (s.charCodeAt(mStart) | 32) === 104; // 'h'
		let isHttps = true;
		let ok = false;

		if (isHttp && (s.charCodeAt(mEnd - 1) | 32) === 115) {
			// 's'
			ok = matchDomainAfter(s, mEnd, len);
			if (!ok) {
				// Backtrack optional (?:\s*s)? (e.g., 'http s.com' -> 'http://s.com').
				let pPos = mEnd - 2;
				while (pPos > mStart && isSpace(s.charCodeAt(pPos))) pPos--;
				isHttps = false;
				ok = matchDomainAfter(s, pPos + 1, len);
			}
		} else if (isHttp) {
			isHttps = false;
			ok = matchDomainAfter(s, mEnd, len);
		} else {
			ok = matchDomainAfter(s, mEnd, len);
		}

		if (!ok) {
			RE_PROTO_HEAD.lastIndex = gEndNonAlnum > mStart ? gEndNonAlnum : mStart + 1;
			continue;
		}

		const proto = isHttps ? 'https://' : 'http://';
		const pLen = proto.length;
		let same = gDStart - mStart === pLen;
		if (same) {
			for (let i = 0; i < pLen; i++) {
				if (s.charCodeAt(mStart + i) !== proto.charCodeAt(i)) {
					same = false;
					break;
				}
			}
		}
		if (!same) {
			out += s.slice(copied, mStart) + proto;
			copied = gDStart;
		}
		RE_PROTO_HEAD.lastIndex = gDEnd;
	}

	return copied === 0 ? s : out + s.slice(copied);
}

function normalizeProtocolSlashes(s: string): string {
	let colon = s.indexOf(':');
	if (colon === -1) return s;

	const len = s.length;
	let lastConsumed = 0;
	let out = '';
	let copied = 0;

	while (colon !== -1) {
		let r = colon + 1;
		while (r < len && isSpace(s.charCodeAt(r))) r++;
		if (r < len && s.charCodeAt(r) === 47) {
			// '/'
			let r2 = r + 1;
			while (r2 < len && isSpace(s.charCodeAt(r2))) r2++;
			if (r2 < len && s.charCodeAt(r2) === 47) {
				let end = r2 + 1;
				while (end < len && s.charCodeAt(end) === 47) end++;
				let pEnd = colon;
				while (pEnd > lastConsumed && isSpace(s.charCodeAt(pEnd - 1))) pEnd--;

				let pStart = -1;
				if (
					pEnd >= lastConsumed + 5 &&
					(s.charCodeAt(pEnd - 1) | 32) === 115 &&
					(s.charCodeAt(pEnd - 2) | 32) === 112 &&
					(s.charCodeAt(pEnd - 3) | 32) === 116 &&
					(s.charCodeAt(pEnd - 4) | 32) === 116 &&
					(s.charCodeAt(pEnd - 5) | 32) === 104
				) {
					pStart = pEnd - 5;
				} else if (
					pEnd >= lastConsumed + 4 &&
					(s.charCodeAt(pEnd - 1) | 32) === 112 &&
					(s.charCodeAt(pEnd - 2) | 32) === 116 &&
					(s.charCodeAt(pEnd - 3) | 32) === 116 &&
					(s.charCodeAt(pEnd - 4) | 32) === 104
				) {
					pStart = pEnd - 4;
				}

				if (pStart !== -1) {
					lastConsumed = end;
					if (!(pEnd === colon && r === colon + 1 && r2 === colon + 2 && end === colon + 3)) {
						out += s.slice(copied, pEnd) + '://';
						copied = end;
					}
					colon = s.indexOf(':', end);
					continue;
				}
			}
		}
		colon = s.indexOf(':', colon + 1);
	}

	return copied === 0 ? s : out + s.slice(copied);
}

function expandDomainlessXStatus(s: string): string {
	let pos = s.indexOf('/status/');
	if (pos === -1) return s;

	const len = s.length;
	let lastConsumed = 0;
	let out = '';
	let copied = 0;

	while (pos !== -1) {
		if (pos + 8 < len) {
			const d0 = s.charCodeAt(pos + 8);
			if (d0 >= 48 && d0 <= 57) {
				let userStart = pos;
				while (userStart > 0 && isWord(s.charCodeAt(userStart - 1))) userStart--;
				if (userStart < pos && userStart >= lastConsumed) {
					let matchStart = -1;
					const hasSlash = userStart > lastConsumed && s.charCodeAt(userStart - 1) === 47;
					const beforeSlash = hasSlash ? userStart - 1 : userStart;

					// Priority 1: (?:\(\s*[xX]\s*\)\s*)
					let k = beforeSlash - 1;
					while (k >= lastConsumed && isSpace(s.charCodeAt(k))) k--;
					if (k >= lastConsumed && s.charCodeAt(k) === 41) {
						k--;
						while (k >= lastConsumed && isSpace(s.charCodeAt(k))) k--;
						if (k >= lastConsumed && (s.charCodeAt(k) | 32) === 120) {
							// 'x' / 'X'
							k--;
							while (k >= lastConsumed && isSpace(s.charCodeAt(k))) k--;
							if (k >= lastConsumed && s.charCodeAt(k) === 40) {
								if (k === 0 || !isStatusBlock(s.charCodeAt(k - 1))) matchStart = k;
							}
						}
					}

					// Priority 2: leading '/'
					if (matchStart === -1 && hasSlash) {
						if (userStart - 1 === 0 || !isStatusBlock(s.charCodeAt(userStart - 2))) matchStart = userStart - 1;
					}

					// Priority 3: bare username/status/digits
					if (matchStart === -1) {
						if (userStart === 0 || !isStatusBlock(s.charCodeAt(userStart - 1))) matchStart = userStart;
					}

					if (matchStart !== -1) {
						let matchEnd = pos + 9;
						while (matchEnd < len && !isStatusStop(s.charCodeAt(matchEnd))) matchEnd++;
						out += s.slice(copied, matchStart) + 'https://x.com/' + s.slice(userStart, matchEnd);
						copied = matchEnd;
						lastConsumed = matchEnd;
						pos = s.indexOf('/status/', matchEnd);
						continue;
					}
				}
			}
		}
		pos = s.indexOf('/status/', pos + 8);
	}

	return copied === 0 ? s : out + s.slice(copied);
}

function performCommonRepairsNormalized(s: string): string {
	const hasDot = s.indexOf('.') !== -1;
	const hasParen = s.indexOf('(') !== -1;
	const hasSlash = s.indexOf('/') !== -1;
	if (!hasDot && !hasParen && !hasSlash) return s;

	if (hasParen) s = replaceParens(s);
	if (hasDot || hasParen) s = collapseWordDots(s);
	if ((s.indexOf('.') !== -1 || s.indexOf(':') !== -1) && RE_DIRTY_PROTO.test(s)) {
		s = repairObfuscatedProtocols(s);
		s = normalizeProtocolSlashes(s);
	}
	if (hasSlash) s = expandDomainlessXStatus(s);
	return s;
}

function cleanXRest(rest: string): string {
	if (rest.indexOf('?') === -1) return rest;
	return stripTrackingParams('https://x.com' + rest).slice(13);
}

function repairLinksFromCommon(s: string, isSingleToken = false): string {
	const cleanIdx = tryCleanXUrl(s);
	if (cleanIdx !== -1) return 'https://vxtwitter.com' + cleanXRest(s.slice(cleanIdx));

	if (s.indexOf('://') !== -1) {
		if (!(isSingleToken && (s.startsWith('http://') || s.startsWith('https://')))) {
			s = s.replace(RE_PAD_URLS, ' $1 ').trim();
		}
	} else if (!isSingleToken) {
		s = s.trim();
	}

	if (s.indexOf('.com') !== -1) s = s.replace(RE_X_DOMAINS, 'https://vxtwitter.com');
	if (!isSingleToken && s.indexOf('\n') !== -1 && s.indexOf('.') !== -1) s = s.replace(RE_PIXIV, 'https://pixiv.net/artworks');
	if (s.indexOf('@') !== -1) s = s.replace(RE_HANDLES, 'https://twitter.com/$1');
	if (s.indexOf('.') !== -1 && (s.indexOf('d') !== -1 || s.indexOf('D') !== -1)) s = s.replace(RE_DISCORD, 'https://discord.gg');
	if (s.indexOf(':') !== -1 || s.indexOf('.') !== -1) s = s.replace(RE_LABELS, '');
	if (s.indexOf('?') !== -1 && s.indexOf('://') !== -1) s = stripTrackingParamsInText(s);
	return s.trim();
}

function convertXDomainFromCommon(s: string, targetOrigin: string): string {
	const cleanIdx = tryCleanXUrl(s);
	if (cleanIdx !== -1) return targetOrigin + cleanXRest(s.slice(cleanIdx));

	if (s.indexOf('.') === -1 || !RE_HAS_X_CI.test(s)) return '';
	if (s.indexOf('.com') !== -1) s = s.replace(RE_X_DOMAINS, targetOrigin);
	if (s.indexOf('?') !== -1 && s.indexOf('://') !== -1) s = stripTrackingParamsInText(s);
	return s.trim();
}

export function repairLinks(text: string): string {
	const cleanIdx = tryCleanXUrl(text);
	if (cleanIdx !== -1) return 'https://vxtwitter.com' + cleanXRest(text.slice(cleanIdx));

	if (
		text.indexOf('.') === -1 &&
		text.indexOf('/') === -1 &&
		text.indexOf('@') === -1 &&
		text.indexOf(':') === -1 &&
		text.indexOf('(') === -1
	) {
		if (!RE_NON_ASCII.test(text)) return fastTrimAscii(text);
		if (!RE_HIGH_TRIGGER.test(text)) return text.normalize('NFKC').trim();
	}

	const norm = normalizeText(text);
	const cleanNorm = tryCleanXUrl(norm);
	if (cleanNorm !== -1) return 'https://vxtwitter.com' + cleanXRest(norm.slice(cleanNorm));

	return repairLinksFromCommon(performCommonRepairsNormalized(norm));
}

function convertXDomain(text: string, targetOrigin: string): string {
	const cleanIdx = tryCleanXUrl(text);
	if (cleanIdx !== -1) return targetOrigin + cleanXRest(text.slice(cleanIdx));

	if (text.indexOf('.') === -1 && text.indexOf('/') === -1 && !RE_HIGH_TRIGGER.test(text)) return '';

	const norm = normalizeText(text);
	const cleanNorm = tryCleanXUrl(norm);
	if (cleanNorm !== -1) return targetOrigin + cleanXRest(norm.slice(cleanNorm));

	return convertXDomainFromCommon(performCommonRepairsNormalized(norm), targetOrigin);
}

export function convertToFixupX(text: string): string {
	return convertXDomain(text, 'https://fixupx.com');
}

export function convertToCunnyX(text: string): string {
	return convertXDomain(text, 'https://cunnyx.com');
}

function addUnique(arr: string[], seen: Set<string> | null, val: string): Set<string> | null {
	if (arr.length === 0) {
		arr.push(val);
		return seen;
	}
	if (seen === null) {
		if (arr[0] === val) return null;
		seen = new Set<string>();
		seen.add(arr[0]);
		seen.add(val);
		arr.push(val);
		return seen;
	}
	if (!seen.has(val)) {
		seen.add(val);
		arr.push(val);
	}
	return seen;
}

function extractUrlsInto(str: string, requiredHost: string | null, out: string[], seen: Set<string> | null): Set<string> | null {
	if (str.indexOf('://') === -1) return seen;
	RE_URL_EXTRACT.lastIndex = 0;
	let m: RegExpExecArray | null;
	while ((m = RE_URL_EXTRACT.exec(str)) !== null) {
		const u = m[0];
		if (!requiredHost || u.includes(requiredHost)) {
			seen = addUnique(out, seen, u);
		}
	}
	return seen;
}

function isPureHandle(tok: string): boolean {
	const len = tok.length;
	if (len < 2 || tok.charCodeAt(0) !== 64) return false; // '@'
	for (let i = 1; i < len; i++) {
		if (!isWord(tok.charCodeAt(i))) return false;
	}
	return true;
}

/**
 * Single-pass link extractor for the Worker fetch handler.
 * Runs normalization and common repairs at most once and avoids copying surrounding prose.
 */
export function extractLinks(text: string): ExtractedLinks | null {
	const cleanIdx = tryCleanXUrl(text);
	if (cleanIdx !== -1) {
		const rest = cleanXRest(text.slice(cleanIdx));
		return {
			links: ['https://vxtwitter.com' + rest],
			linkx: ['https://fixupx.com' + rest, 'https://cunnyx.com' + rest],
		};
	}

	// Zero-link mathematical guard: without '.', '/', '@', or >= U+2024, no URL can be produced.
	if (text.indexOf('.') === -1 && text.indexOf('/') === -1 && text.indexOf('@') === -1 && !RE_HIGH_TRIGGER.test(text)) {
		return null;
	}

	const norm = normalizeText(text);
	const cleanNorm = tryCleanXUrl(norm);
	if (cleanNorm !== -1) {
		const rest = cleanXRest(norm.slice(cleanNorm));
		return {
			links: ['https://vxtwitter.com' + rest],
			linkx: ['https://fixupx.com' + rest, 'https://cunnyx.com' + rest],
		};
	}

	const common = performCommonRepairsNormalized(norm);
	const cleanCommon = tryCleanXUrl(common);
	if (cleanCommon !== -1) {
		const rest = cleanXRest(common.slice(cleanCommon));
		return {
			links: ['https://vxtwitter.com' + rest],
			linkx: ['https://fixupx.com' + rest, 'https://cunnyx.com' + rest],
		};
	}

	// Full-string fallback only for cross-whitespace constructs (multi-line Pixiv or uncollapsed 'discord .gg').
	if ((common.indexOf('\n') !== -1 && common.indexOf('.') !== -1) || (common.indexOf('.') !== -1 && RE_DISCORD_SPACED.test(common))) {
		const links: string[] = [];
		const linkx: string[] = [];
		let seenLinkx: Set<string> | null = null;
		extractUrlsInto(repairLinksFromCommon(common), null, links, null);
		const fixup = convertXDomainFromCommon(common, 'https://fixupx.com');
		if (fixup.length > 0) seenLinkx = extractUrlsInto(fixup, 'fixupx.com', linkx, seenLinkx);
		const cunny = convertXDomainFromCommon(common, 'https://cunnyx.com');
		if (cunny.length > 0) seenLinkx = extractUrlsInto(cunny, 'cunnyx.com', linkx, seenLinkx);
		if (links.length === 0 && linkx.length === 0) return null;
		return {
			links: links.length > 0 ? links : null,
			linkx: linkx.length > 0 ? linkx : null,
		};
	}

	const len = common.length;
	const links: string[] = [];
	const linkx: string[] = [];
	let seenLinks: Set<string> | null = null;
	let seenLinkx: Set<string> | null = null;
	let seenTokens: Set<string> | null = null;
	let firstToken: string | null = null;

	RE_TRIGGER_CORE.lastIndex = 0;
	let m: RegExpExecArray | null;
	while ((m = RE_TRIGGER_CORE.exec(common)) !== null) {
		let tokStart = m.index;
		while (tokStart > 0 && !isSpace(common.charCodeAt(tokStart - 1))) tokStart--;
		let tokEnd = RE_TRIGGER_CORE.lastIndex;
		while (tokEnd < len && !isSpace(common.charCodeAt(tokEnd))) tokEnd++;
		RE_TRIGGER_CORE.lastIndex = tokEnd;

		const tok = common.slice(tokStart, tokEnd);
		if (firstToken === null) {
			firstToken = tok;
		} else if (seenTokens === null) {
			if (tok === firstToken) continue;
			seenTokens = new Set<string>();
			seenTokens.add(firstToken);
			seenTokens.add(tok);
		} else {
			if (seenTokens.has(tok)) continue;
			seenTokens.add(tok);
		}

		const tClean = tryCleanXUrl(tok);
		if (tClean !== -1) {
			const rest = cleanXRest(tok.slice(tClean));
			seenLinks = addUnique(links, seenLinks, 'https://vxtwitter.com' + rest);
			seenLinkx = addUnique(linkx, seenLinkx, 'https://fixupx.com' + rest);
			seenLinkx = addUnique(linkx, seenLinkx, 'https://cunnyx.com' + rest);
			continue;
		}

		if (isPureHandle(tok)) {
			seenLinks = addUnique(links, seenLinks, 'https://twitter.com/' + tok.slice(1));
			continue;
		}

		const repTok = repairLinksFromCommon(tok, true);
		seenLinks = extractUrlsInto(repTok, null, links, seenLinks);

		if (tok.indexOf('.com') !== -1) {
			const fixTok = convertXDomainFromCommon(tok, 'https://fixupx.com');
			if (fixTok.length > 0) {
				seenLinkx = extractUrlsInto(fixTok, 'fixupx.com', linkx, seenLinkx);
			}
			const cunnyTok = convertXDomainFromCommon(tok, 'https://cunnyx.com');
			if (cunnyTok.length > 0) {
				seenLinkx = extractUrlsInto(cunnyTok, 'cunnyx.com', linkx, seenLinkx);
			}
		}
	}

	if (links.length === 0 && linkx.length === 0) return null;
	return {
		links: links.length > 0 ? links : null,
		linkx: linkx.length > 0 ? linkx : null,
	};
}

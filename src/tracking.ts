interface DomainRule {
	readonly exact: ReadonlySet<string>;
	readonly prefixes?: readonly string[];
}

const GLOBAL_TRACKING_PREFIXES: readonly string[] = ['utm_', 'mtm_', 'pk_', 'hsa_'];

const GLOBAL_TRACKING_PARAMS: ReadonlySet<string> = new Set([
	// Meta / Facebook / Instagram
	'fbclid',
	'fb_action_ids',
	'fb_action_types',
	'fb_source',
	'fb_ref',
	'mibextid',
	'igsh',
	'igshid',
	// Google / Ads / Analytics
	'gclid',
	'gclsrc',
	'dclid',
	'gbraid',
	'wbraid',
	'gad_source',
	'gad_campaignid',
	'gad_campaign',
	'srsltid',
	'_ga',
	'_gl',
	'_gac',
	// Other ad / email / click trackers
	'msclkid',
	'yclid',
	'ymclid',
	'_openstat',
	'twclid',
	'ttclid',
	'li_fat_id',
	'epik',
	'sccid',
	'irclickid',
	'rb_clickid',
	'mc_cid',
	'mc_eid',
	'_hsenc',
	'_hsmi',
	'hsctatracking',
	'hss_channel',
	'mkt_tok',
	'vero_id',
	'vero_conv',
	'oly_anon_id',
	'oly_enc_id',
	'_ke',
	'_kx',
	's_cid',
	'wickedid',
	'ref_src',
	'ref_url',
]);

const X_RULE: DomainRule = {
	exact: new Set(['s', 't', 'cxt', 'cn']),
};

const YOUTUBE_RULE: DomainRule = {
	exact: new Set(['si', 'feature', 'pp']),
};

const THREADS_RULE: DomainRule = {
	exact: new Set(['xmt', 'slof']),
};

const TIKTOK_RULE: DomainRule = {
	exact: new Set([
		'_t',
		'_r',
		'is_from_webapp',
		'sender_device',
		'sender_web_id',
		'web_id',
		'is_copy_url',
		'u_code',
		'preview_pb',
		'sharer_id',
		'share_app_id',
		'share_item_id',
		'share_link_id',
		'social_sharing',
		'checksum',
		'sec_uid',
		'sec_user_id',
		'tt_from',
		'enter_from',
		'enter_method',
	]),
};

const FACEBOOK_RULE: DomainRule = {
	exact: new Set([
		'rdid',
		'__tn__',
		'ref',
		'refid',
		'fref',
		'hc_ref',
		'hc_location',
		'notif_id',
		'notif_t',
		'ref_notif_type',
	]),
	prefixes: ['__cft__'],
};

const REDDIT_RULE: DomainRule = {
	exact: new Set(['rdt', 'share_id', 'ref', 'ref_source', 'ref_campaign', 'correlation_id']),
};

const SPOTIFY_RULE: DomainRule = {
	exact: new Set(['si', 'context', 'nd', 'pt', 'pi']),
};

const SOUNDCLOUD_RULE: DomainRule = {
	exact: new Set(['si', 'ref']),
};

const PIXIV_RULE: DomainRule = {
	exact: new Set(['ref']),
};

const BILIBILI_RULE: DomainRule = {
	exact: new Set([
		'spm_id_from',
		'from_spmid',
		'vd_source',
		'share_source',
		'share_medium',
		'share_plat',
		'share_session_id',
		'share_tag',
		'share_times',
		'bbid',
		'ts',
		'buvid',
		'is_story_h5',
		'plat_id',
		'up_id',
		'unique_k',
		'seid',
	]),
};

const SHOPEE_RULE: DomainRule = {
	exact: new Set([
		'sp_atk',
		'xptdk',
		'uls_trackid',
		'smtt',
		'gads_t_sig',
		'mmp_pid',
		'af_siteid',
		'af_click_lookback',
		'af_viewthrough_lookback',
		'is_from_login',
		'deep_and_deferred',
	]),
};

const LAZADA_RULE: DomainRule = {
	exact: new Set([
		'spm',
		'clicktrackinfo',
		'pvid',
		'scm',
		'exlaz',
		'laz_trackid',
		'mkttid',
		'dsource',
		'laz_share_info',
		'sub_aff_id',
		'sub_id1',
		'sub_id2',
		'sub_id3',
		'sub_id4',
		'sub_id5',
		'sub_id6',
	]),
};

const AMAZON_RULE: DomainRule = {
	exact: new Set([
		'qid',
		'sr',
		'sprefix',
		'crid',
		'dib',
		'dib_tag',
		'ref_',
		'ref',
		'content-id',
		'hvadid',
		'hvpos',
		'hvnetw',
		'hvrand',
		'hvpone',
		'hvptwo',
		'hvqmt',
		'hvdev',
		'hvdvcmdl',
		'hvlocint',
		'hvlocphy',
		'hvtargid',
		'hydadcr',
	]),
	prefixes: ['pd_rd_', 'pf_rd_'],
};

const LINKEDIN_RULE: DomainRule = {
	exact: new Set([
		'trackingid',
		'trk',
		'trkinfo',
		'originalsubdomain',
		'lipi',
		'licu',
		'lici',
		'rcm',
		'midtoken',
		'midsig',
		'trkemail',
		'eid',
		'otptoken',
	]),
};

const SUBSTACK_RULE: DomainRule = {
	exact: new Set(['r', 'triedredirect']),
};

const DOMAIN_RULES: ReadonlyMap<string, DomainRule> = new Map<string, DomainRule>([
	// X / Twitter & Fixup mirrors
	['x.com', X_RULE],
	['twitter.com', X_RULE],
	['vxtwitter.com', X_RULE],
	['fixupx.com', X_RULE],
	['cunnyx.com', X_RULE],
	['fxtwitter.com', X_RULE],
	['fixvx.com', X_RULE],
	['twittpr.com', X_RULE],
	// YouTube
	['youtube.com', YOUTUBE_RULE],
	['youtu.be', YOUTUBE_RULE],
	['youtube-nocookie.com', YOUTUBE_RULE],
	// Threads
	['threads.net', THREADS_RULE],
	['threads.com', THREADS_RULE],
	// TikTok
	['tiktok.com', TIKTOK_RULE],
	['vxtiktok.com', TIKTOK_RULE],
	['tnktok.com', TIKTOK_RULE],
	['tfxktok.com', TIKTOK_RULE],
	// Facebook
	['facebook.com', FACEBOOK_RULE],
	['fb.com', FACEBOOK_RULE],
	['fb.watch', FACEBOOK_RULE],
	// Reddit
	['reddit.com', REDDIT_RULE],
	['redd.it', REDDIT_RULE],
	['rxddit.com', REDDIT_RULE],
	['vxreddit.com', REDDIT_RULE],
	// Spotify
	['spotify.com', SPOTIFY_RULE],
	// SoundCloud
	['soundcloud.com', SOUNDCLOUD_RULE],
	// Pixiv
	['pixiv.net', PIXIV_RULE],
	['phixiv.net', PIXIV_RULE],
	// Bilibili
	['bilibili.com', BILIBILI_RULE],
	['b23.tv', BILIBILI_RULE],
	// Shopee
	['shopee.co.th', SHOPEE_RULE],
	['shopee.com', SHOPEE_RULE],
	['shopee.sg', SHOPEE_RULE],
	['shopee.com.my', SHOPEE_RULE],
	['shopee.co.id', SHOPEE_RULE],
	['shopee.vn', SHOPEE_RULE],
	['shopee.ph', SHOPEE_RULE],
	['shopee.tw', SHOPEE_RULE],
	['shopee.com.br', SHOPEE_RULE],
	['shp.ee', SHOPEE_RULE],
	// Lazada
	['lazada.co.th', LAZADA_RULE],
	['lazada.com', LAZADA_RULE],
	['lazada.sg', LAZADA_RULE],
	['lazada.com.my', LAZADA_RULE],
	['lazada.co.id', LAZADA_RULE],
	['lazada.vn', LAZADA_RULE],
	['lazada.com.ph', LAZADA_RULE],
	// Amazon
	['amazon.com', AMAZON_RULE],
	['amazon.co.jp', AMAZON_RULE],
	['amazon.co.uk', AMAZON_RULE],
	['amazon.de', AMAZON_RULE],
	['amazon.fr', AMAZON_RULE],
	['amazon.it', AMAZON_RULE],
	['amazon.es', AMAZON_RULE],
	['amazon.ca', AMAZON_RULE],
	['amazon.com.au', AMAZON_RULE],
	['amazon.sg', AMAZON_RULE],
	['amazon.in', AMAZON_RULE],
	['amazon.com.br', AMAZON_RULE],
	['amazon.com.mx', AMAZON_RULE],
	['amazon.nl', AMAZON_RULE],
	['amazon.se', AMAZON_RULE],
	['amazon.pl', AMAZON_RULE],
	// LinkedIn
	['linkedin.com', LINKEDIN_RULE],
	// Substack
	['substack.com', SUBSTACK_RULE],
]);

const RE_HTTP_URL = /https?:\/\/[^\s]+/gi;

function extractHostname(url: string, qIdx: number): string | null {
	const schemeEnd = url.indexOf('://');
	if (schemeEnd === -1 || schemeEnd >= qIdx) return null;

	const authorityStart = schemeEnd + 3;
	let authorityEnd = authorityStart;
	while (authorityEnd < qIdx) {
		const c = url.charCodeAt(authorityEnd);
		if (c === 47 || c === 63 || c === 35) break; // '/', '?', '#'
		authorityEnd++;
	}

	let authority = url.slice(authorityStart, authorityEnd);
	const atIdx = authority.lastIndexOf('@');
	if (atIdx !== -1) {
		authority = authority.slice(atIdx + 1);
	}
	if (authority.length === 0) return null;
	if (authority.charCodeAt(0) === 91) return ''; // '[' IPv6 literal

	const colonIdx = authority.indexOf(':');
	if (colonIdx !== -1) {
		authority = authority.slice(0, colonIdx);
	}

	let host = authority.toLowerCase();
	if (host.endsWith('.')) {
		host = host.slice(0, -1);
	}
	return host.length > 0 ? host : null;
}

function findDomainRule(host: string): DomainRule | undefined {
	if (host.length === 0) return undefined;

	const direct = DOMAIN_RULES.get(host);
	if (direct !== undefined) return direct;

	const lastDot = host.lastIndexOf('.');
	if (lastDot === -1) return undefined;

	const secondLastDot = host.lastIndexOf('.', lastDot - 1);
	if (secondLastDot === -1) return undefined;

	const twoLabel = DOMAIN_RULES.get(host.slice(secondLastDot + 1));
	if (twoLabel !== undefined) return twoLabel;

	const thirdLastDot = host.lastIndexOf('.', secondLastDot - 1);
	if (thirdLastDot === -1) return undefined;

	return DOMAIN_RULES.get(host.slice(thirdLastDot + 1));
}

function isTrackingParam(lowerKey: string, domainRule: DomainRule | undefined): boolean {
	if (GLOBAL_TRACKING_PARAMS.has(lowerKey)) return true;

	for (let i = 0; i < GLOBAL_TRACKING_PREFIXES.length; i++) {
		if (lowerKey.startsWith(GLOBAL_TRACKING_PREFIXES[i])) return true;
	}

	if (domainRule !== undefined) {
		if (domainRule.exact.has(lowerKey)) return true;
		const prefixes = domainRule.prefixes;
		if (prefixes !== undefined) {
			for (let i = 0; i < prefixes.length; i++) {
				if (lowerKey.startsWith(prefixes[i])) return true;
			}
		}
	}

	return false;
}

/**
 * Strips known global and domain-scoped tracking query parameters from an HTTP(S) URL
 * without re-encoding untouched query values or fragments.
 */
export function stripTrackingParams(rawUrl: string): string {
	const qIdx = rawUrl.indexOf('?');
	if (qIdx === -1) return rawUrl;

	const hashIdx = rawUrl.indexOf('#');
	if (hashIdx !== -1 && hashIdx < qIdx) return rawUrl;

	const host = extractHostname(rawUrl, qIdx);
	if (host === null) return rawUrl;

	const queryEnd = hashIdx === -1 ? rawUrl.length : hashIdx;
	if (queryEnd === qIdx + 1) return rawUrl;

	const domainRule = findDomainRule(host);
	const rawQuery = rawUrl.slice(qIdx + 1, queryEnd);
	const segments = rawQuery.split('&');
	const kept: string[] = [];
	let changed = false;

	for (let i = 0; i < segments.length; i++) {
		const seg = segments[i];
		if (seg.length === 0) continue;

		const eqIdx = seg.indexOf('=');
		const key = eqIdx === -1 ? seg : seg.slice(0, eqIdx);
		if (key.length > 0 && isTrackingParam(key.toLowerCase(), domainRule)) {
			changed = true;
			continue;
		}
		kept.push(seg);
	}

	if (!changed) return rawUrl;

	const fragment = hashIdx === -1 ? '' : rawUrl.slice(hashIdx);
	if (kept.length === 0) {
		return rawUrl.slice(0, qIdx) + fragment;
	}
	return rawUrl.slice(0, qIdx + 1) + kept.join('&') + fragment;
}

function hasMoreClosingBrackets(str: string, end: number, openCode: number, closeCode: number): boolean {
	let open = 0;
	let close = 0;
	for (let i = 0; i < end; i++) {
		const c = str.charCodeAt(i);
		if (c === openCode) open++;
		else if (c === closeCode) close++;
	}
	return close > open;
}

function peelTrailingPunctuation(raw: string, qIdx: number): number {
	let trimEnd = raw.length;
	while (trimEnd > qIdx + 1) {
		const c = raw.charCodeAt(trimEnd - 1);
		if (c === 46 || c === 44 || c === 59 || c === 33 || c === 39 || c === 34) {
			// '.', ',', ';', '!', "'", '"'
			trimEnd--;
			continue;
		}
		if (c === 41 && hasMoreClosingBrackets(raw, trimEnd, 40, 41)) {
			// ')'
			trimEnd--;
			continue;
		}
		if (c === 93 && hasMoreClosingBrackets(raw, trimEnd, 91, 93)) {
			// ']'
			trimEnd--;
			continue;
		}
		if (c === 125 && hasMoreClosingBrackets(raw, trimEnd, 123, 125)) {
			// '}'
			trimEnd--;
			continue;
		}
		break;
	}
	return trimEnd;
}

/**
 * Removes tracking query parameters from every HTTP(S) URL found inside arbitrary text
 * while preserving surrounding punctuation, balanced brackets, and untouched text.
 */
export function stripTrackingParamsInText(text: string): string {
	if (text.indexOf('?') === -1 || text.indexOf('://') === -1) return text;

	RE_HTTP_URL.lastIndex = 0;
	let m: RegExpExecArray | null;
	let out = '';
	let copied = 0;

	while ((m = RE_HTTP_URL.exec(text)) !== null) {
		const raw = m[0];
		const qIdx = raw.indexOf('?');
		if (qIdx === -1) continue;

		const hashIdx = raw.indexOf('#');
		if (hashIdx !== -1 && hashIdx < qIdx) continue;

		const trimEnd = hashIdx === -1 ? peelTrailingPunctuation(raw, qIdx) : raw.length;
		const candidate = trimEnd === raw.length ? raw : raw.slice(0, trimEnd);
		const cleaned = stripTrackingParams(candidate);
		if (cleaned === candidate) continue;

		const suffix = trimEnd === raw.length ? '' : raw.slice(trimEnd);
		out += text.slice(copied, m.index) + cleaned + suffix;
		copied = RE_HTTP_URL.lastIndex;
	}

	return copied === 0 ? text : out + text.slice(copied);
}

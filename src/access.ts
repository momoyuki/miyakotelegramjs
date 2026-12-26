export interface AccessIdentity {
	email?: string;
	sub?: string;
	commonName?: string;
}

export type AccessAuthResult = { ok: true; identity: AccessIdentity } | { ok: false; response: Response };

export const ADMIN_SECURITY_HEADERS: Record<string, string> = {
	'Cache-Control': 'no-store, private',
	'X-Content-Type-Options': 'nosniff',
	'X-Frame-Options': 'DENY',
	'Referrer-Policy': 'no-referrer',
};

interface JwtHeader {
	alg?: unknown;
	kid?: unknown;
}

interface JwtPayload {
	iss?: unknown;
	aud?: unknown;
	exp?: unknown;
	nbf?: unknown;
	email?: unknown;
	sub?: unknown;
	common_name?: unknown;
}

interface JwksResponse {
	keys?: Array<JsonWebKey & { kid?: string; use?: string }>;
}

const JWKS_TTL_MS = 600_000; // 10 minutes
const JWKS_MIN_REFRESH_INTERVAL_MS = 10_000; // 10 seconds
const CLOCK_SKEW_SECONDS = 60;
const TEXT_DECODER = new TextDecoder();
const TEXT_ENCODER = new TextEncoder();

let cachedTeamOrigin = '';
let cachedKeys = new Map<string, CryptoKey>();
let cachedAtMs = 0;

export function clearJwksCacheForTests(): void {
	cachedTeamOrigin = '';
	cachedKeys = new Map<string, CryptoKey>();
	cachedAtMs = 0;
}

function authErrorResponse(status: number, message: string): Response {
	return new Response(JSON.stringify({ error: message }), {
		status,
		headers: {
			...ADMIN_SECURITY_HEADERS,
			'content-type': 'application/json;charset=UTF-8',
		},
	});
}

function normalizeTeamOrigin(rawDomain: string | undefined): string | null {
	if (!rawDomain) return null;
	const trimmed = rawDomain.trim();
	if (trimmed.length === 0) return null;

	let candidate: string;
	if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
		candidate = trimmed;
	} else if (trimmed.includes('.')) {
		candidate = 'https://' + trimmed;
	} else {
		candidate = `https://${trimmed}.cloudflareaccess.com`;
	}

	try {
		const parsed = new URL(candidate);
		if (parsed.protocol !== 'https:' || parsed.hostname.length === 0) return null;
		return parsed.origin;
	} catch {
		return null;
	}
}

function extractJwtFromRequest(request: Request): string | null {
	const headerJwt = request.headers.get('Cf-Access-Jwt-Assertion')?.trim();
	if (headerJwt) return headerJwt;

	const cookieHeader = request.headers.get('Cookie');
	if (!cookieHeader) return null;

	const parts = cookieHeader.split(';');
	for (let i = 0; i < parts.length; i++) {
		const part = parts[i].trim();
		if (part.startsWith('CF_Authorization=')) {
			const val = part.slice('CF_Authorization='.length).trim();
			if (val.length > 0) return val;
		}
	}
	return null;
}

function decodeBase64Url(input: string): Uint8Array | null {
	if (input.length === 0 || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
	const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
	const padLen = (4 - (base64.length % 4)) % 4;
	const padded = padLen === 0 ? base64 : base64 + '='.repeat(padLen);

	try {
		const binary = atob(padded);
		const bytes = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) {
			bytes[i] = binary.charCodeAt(i);
		}
		return bytes;
	} catch {
		return null;
	}
}

function decodeJsonPart<T>(segment: string): T | null {
	const bytes = decodeBase64Url(segment);
	if (bytes === null) return null;
	try {
		const text = TEXT_DECODER.decode(bytes);
		const parsed: unknown = JSON.parse(text);
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
		return parsed as T;
	} catch {
		return null;
	}
}

async function fetchJwksKeys(teamOrigin: string): Promise<Map<string, CryptoKey> | null> {
	let response: Response;
	try {
		response = await fetch(`${teamOrigin}/cdn-cgi/access/certs`, {
			method: 'GET',
			headers: { Accept: 'application/json' },
		});
	} catch {
		return null;
	}

	if (!response.ok) return null;

	let body: JwksResponse;
	try {
		body = (await response.json()) as JwksResponse;
	} catch {
		return null;
	}

	if (!Array.isArray(body.keys)) return null;

	const keys = new Map<string, CryptoKey>();
	for (const jwk of body.keys) {
		if (!jwk || typeof jwk.kid !== 'string' || jwk.kid.length === 0) continue;
		if (jwk.kty !== 'RSA') continue;
		try {
			const cryptoKey = await crypto.subtle.importKey(
				'jwk',
				jwk,
				{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
				false,
				['verify']
			);
			keys.set(jwk.kid, cryptoKey);
		} catch {
			// Skip malformed or unsupported key entries.
		}
	}
	return keys;
}

async function getVerificationKey(teamOrigin: string, kid: string): Promise<{ key: CryptoKey | null; fetchFailed: boolean }> {
	const now = Date.now();
	const cacheValid = cachedTeamOrigin === teamOrigin && now - cachedAtMs < JWKS_TTL_MS && cachedKeys.size > 0;

	if (cacheValid) {
		const hit = cachedKeys.get(kid);
		if (hit) return { key: hit, fetchFailed: false };

		// Key not found: allow forced refresh only if enough time passed since last fetch (key rotation).
		if (now - cachedAtMs < JWKS_MIN_REFRESH_INTERVAL_MS) {
			return { key: null, fetchFailed: false };
		}
	}

	const freshKeys = await fetchJwksKeys(teamOrigin);
	if (freshKeys === null) {
		return { key: null, fetchFailed: true };
	}

	cachedTeamOrigin = teamOrigin;
	cachedKeys = freshKeys;
	cachedAtMs = now;

	return { key: freshKeys.get(kid) ?? null, fetchFailed: false };
}

export async function requireAccessAuth(request: Request, env: Env): Promise<AccessAuthResult> {
	const teamOrigin = normalizeTeamOrigin(env.CF_ACCESS_TEAM_DOMAIN);
	const expectedAud = env.CF_ACCESS_AUD?.trim() ?? '';

	if (teamOrigin === null || expectedAud.length === 0) {
		return {
			ok: false,
			response: authErrorResponse(
				503,
				'Cloudflare Zero Trust Access is not configured (set CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD).'
			),
		};
	}

	const token = extractJwtFromRequest(request);
	if (token === null) {
		return {
			ok: false,
			response: authErrorResponse(401, 'Missing Cloudflare Access JWT.'),
		};
	}

	const segments = token.split('.');
	if (segments.length !== 3 || !segments[0] || !segments[1] || !segments[2]) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Invalid JWT format.'),
		};
	}

	const [headerB64, payloadB64, signatureB64] = segments;
	const header = decodeJsonPart<JwtHeader>(headerB64);
	if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length === 0) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Unsupported JWT algorithm or missing key ID.'),
		};
	}

	const payload = decodeJsonPart<JwtPayload>(payloadB64);
	if (!payload) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Invalid JWT payload.'),
		};
	}

	const iss = typeof payload.iss === 'string' ? payload.iss.replace(/\/+$/, '') : '';
	if (iss !== teamOrigin) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Invalid JWT issuer.'),
		};
	}

	const audMatches = Array.isArray(payload.aud) ? payload.aud.includes(expectedAud) : payload.aud === expectedAud;
	if (!audMatches) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Invalid JWT audience.'),
		};
	}

	const nowSec = Math.floor(Date.now() / 1000);
	if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
		return {
			ok: false,
			response: authErrorResponse(403, 'JWT has expired.'),
		};
	}

	if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf) || payload.nbf > nowSec + CLOCK_SKEW_SECONDS)) {
		return {
			ok: false,
			response: authErrorResponse(403, 'JWT is not yet valid.'),
		};
	}

	const signatureBytes = decodeBase64Url(signatureB64);
	if (signatureBytes === null) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Invalid JWT signature encoding.'),
		};
	}

	const { key, fetchFailed } = await getVerificationKey(teamOrigin, header.kid);
	if (fetchFailed) {
		return {
			ok: false,
			response: authErrorResponse(503, 'Unable to fetch Cloudflare Access public keys.'),
		};
	}
	if (key === null) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Unknown JWT signing key.'),
		};
	}

	let valid = false;
	try {
		valid = await crypto.subtle.verify(
			'RSASSA-PKCS1-v1_5',
			key,
			signatureBytes,
			TEXT_ENCODER.encode(`${headerB64}.${payloadB64}`)
		);
	} catch {
		valid = false;
	}

	if (!valid) {
		return {
			ok: false,
			response: authErrorResponse(403, 'Invalid JWT signature.'),
		};
	}

	return {
		ok: true,
		identity: {
			email: typeof payload.email === 'string' ? payload.email : undefined,
			sub: typeof payload.sub === 'string' ? payload.sub : undefined,
			commonName: typeof payload.common_name === 'string' ? payload.common_name : undefined,
		},
	};
}

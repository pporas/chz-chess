// JWT(HS256)와 치지직 토큰 암호화(AES-GCM). 모두 JWT_SECRET 하나에서 키를 만든다.
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const ACCESS_TTL_SEC = 60 * 60; // 1시간
export const REFRESH_TTL_SEC = 7 * 24 * 60 * 60; // 7일

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

const hmacKeys = new Map<string, Promise<CryptoKey>>();
const aesKeys = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  let key = hmacKeys.get(secret);
  if (!key) {
    key = (async () => {
      // 짧은 비밀값은 해시해서 256비트 키로 늘린다
      const raw = encoder.encode(secret);
      const bytes = raw.length >= 32 ? raw : await sha256(secret);
      return crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    })();
    hmacKeys.set(secret, key);
  }
  return key;
}

function aesKey(secret: string): Promise<CryptoKey> {
  let key = aesKeys.get(secret);
  if (!key) {
    key = sha256(`chzzk-token:${secret}`).then((bytes) =>
      crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
    );
    aesKeys.set(secret, key);
  }
  return key;
}

export type TokenType = 'access' | 'refresh';

export async function signToken(secret: string, subject: string, type: TokenType): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = type === 'access' ? ACCESS_TTL_SEC : REFRESH_TTL_SEC;
  const header = base64url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  // jti: 같은 초에 다시 발급해도 리프레시 토큰이 달라지게 한다
  const claims = { sub: subject, type, iat: now, exp: now + ttl, jti: crypto.randomUUID() };
  const payload = base64url(encoder.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(`${header}.${payload}`));
  return `${header}.${payload}.${base64url(new Uint8Array(signature))}`;
}

/** 서명과 만료를 확인하고 subject를 돌려준다. 잘못된 토큰이면 null. */
export async function verifyToken(secret: string, token: string, type: TokenType): Promise<string | null> {
  const [header, payload, signature] = token.split('.');
  if (!header || !payload || !signature) return null;
  try {
    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      fromBase64url(signature),
      encoder.encode(`${header}.${payload}`)
    );
    if (!valid) return null;
    const claims = JSON.parse(decoder.decode(fromBase64url(payload)));
    if (claims.type !== type || typeof claims.sub !== 'string') return null;
    if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) return null;
    return claims.sub;
  } catch {
    return null;
  }
}

export const accessTtlSeconds = ACCESS_TTL_SEC;

/** 치지직 토큰을 DB에 평문으로 두지 않는다. 형식: base64(iv 12바이트 + 암호문) */
export async function encrypt(secret: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), encoder.encode(plain)));
  const all = new Uint8Array(iv.length + data.length);
  all.set(iv);
  all.set(data, iv.length);
  return btoa(String.fromCharCode(...all));
}

/** 복호화에 실패하면(키 변경 등) null */
export async function decrypt(secret: string, stored: string | null): Promise<string | null> {
  if (!stored) return null;
  try {
    const all = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await aesKey(secret), all.slice(12));
    return decoder.decode(plain);
  } catch {
    return null;
  }
}

/** 길이와 상관없이 끝까지 비교해 비교 시간으로 값을 추측하지 못하게 한다 */
export function safeEqual(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export const randomState = () => base64url(crypto.getRandomValues(new Uint8Array(16)));

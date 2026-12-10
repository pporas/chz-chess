// 치지직 API: Open API(로그인, 채널 정보, 채팅 보내기)와 채팅 읽기용 비공식 웹 API
import { HttpError, conflict } from './http';

const OPEN_API = 'https://openapi.chzzk.naver.com';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const TIMEOUT_MS = 10_000;

export interface ChzzkKeys {
  clientId: string;
  clientSecret: string;
}

export interface ChzzkToken {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
}

export interface ChzzkChannel {
  channelId: string;
  channelName: string;
  channelImageUrl: string;
}

/** 응답 상태를 그대로 담아, 호출한 쪽이 401/403을 구분할 수 있게 한다 */
export class ChzzkApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function openApi(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${OPEN_API}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body: any = await res.json().catch(() => null);
  if (!res.ok) throw new ChzzkApiError(res.status, `${path} HTTP ${res.status} ${body?.message ?? ''}`.trim());
  return body?.content ?? body;
}

function toToken(content: any): ChzzkToken {
  if (!content?.accessToken) throw new ChzzkApiError(502, '응답에 액세스 토큰이 없음');
  return {
    accessToken: content.accessToken,
    refreshToken: content.refreshToken ?? null,
    expiresIn: Number(content.expiresIn) || 3600,
  };
}

export function authorizationUrl(keys: ChzzkKeys, redirectUri: string, state: string): string {
  const params = new URLSearchParams({ clientId: keys.clientId, redirectUri, state });
  return `https://chzzk.naver.com/account-interlock?${params}`;
}

export async function exchangeCode(keys: ChzzkKeys, code: string, state: string): Promise<ChzzkToken> {
  return toToken(
    await openApi('/auth/v1/token', {
      method: 'POST',
      body: JSON.stringify({ grantType: 'authorization_code', ...keys, code, state }),
    })
  );
}

export async function refreshToken(keys: ChzzkKeys, refreshToken: string): Promise<ChzzkToken> {
  return toToken(
    await openApi('/auth/v1/token', {
      method: 'POST',
      body: JSON.stringify({ grantType: 'refresh_token', ...keys, refreshToken }),
    })
  );
}

export async function fetchMe(accessToken: string): Promise<{ channelId: string; channelName: string }> {
  const me = await openApi('/open/v1/users/me', { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!me?.channelId) throw new ChzzkApiError(502, '응답에 채널 ID가 없음');
  return { channelId: me.channelId, channelName: me.channelName || '치지직 유저' };
}

/** 공개 채널 정보(이름, 프로필 사진). 실패하면 null */
export async function fetchChannel(keys: ChzzkKeys, channelId: string): Promise<ChzzkChannel | null> {
  try {
    const content = await openApi(`/open/v1/channels?${new URLSearchParams({ channelIds: channelId })}`, {
      headers: { 'Client-Id': keys.clientId, 'Client-Secret': keys.clientSecret },
    });
    const channel = content?.data?.[0];
    if (!channel) return null;
    return { channelId, channelName: channel.channelName ?? '', channelImageUrl: channel.channelImageUrl ?? '' };
  } catch (e) {
    console.warn('치지직 채널 조회 실패:', channelId, (e as Error).message);
    return null;
  }
}

/** 로그인한 스트리머 계정으로 자기 채널 채팅에 메시지를 보낸다 ("채팅 메시지 쓰기" 권한 필요) */
export async function sendChat(accessToken: string, message: string): Promise<void> {
  await openApi('/open/v1/chats/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ message }),
  });
}

async function fetchContent(url: string, failMessage: string): Promise<any> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return ((await res.json()) as any)?.content;
  } catch (e) {
    console.warn('치지직 요청 실패:', new URL(url).pathname, (e as Error).message);
    throw new HttpError(502, failMessage);
  }
}

/** 채팅 서버에 읽기 전용으로 접속할 정보. 실제 채팅 웹소켓은 스트리머의 브라우저가 직접 연결한다. */
export async function chatConnection(channelId: string): Promise<{ chatChannelId: string; accessToken: string }> {
  const live = await fetchContent(
    `https://api.chzzk.naver.com/polling/v2/channels/${channelId}/live-status`,
    '치지직 채널 정보를 불러오지 못했어요.'
  );
  const chatChannelId = live?.chatChannelId;
  if (!chatChannelId) throw conflict('방송 채팅방을 찾지 못했어요. 방송을 켠 뒤 다시 시도해 주세요.');
  const token = await fetchContent(
    `https://comm-api.game.naver.com/nng_main/v1/chats/access-token?${new URLSearchParams({ channelId: chatChannelId, chatType: 'STREAMING' })}`,
    '채팅 접속 토큰을 받지 못했어요. 잠시 후 다시 시도해 주세요.'
  );
  if (!token?.accessToken) throw conflict('채팅 접속 토큰을 받지 못했어요. (연령 제한 방송은 연결할 수 없어요)');
  return { chatChannelId, accessToken: token.accessToken };
}

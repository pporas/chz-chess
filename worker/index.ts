// chz-chess API (Cloudflare Worker). 화면(frontend/dist)은 정적 파일로 나가고 /api/* 만 여기로 온다.
import * as chzzk from './chzzk';
import {
  REFRESH_TTL_SEC,
  accessTtlSeconds,
  decrypt,
  encrypt,
  randomState,
  safeEqual,
  signToken,
  verifyToken,
} from './crypto';
import {
  ADMIN_USER_ID,
  DEV_USER_PREFIX,
  type RecordRow,
  type UserRow,
  canSendChat,
  cleanupTestAccounts,
  ensureSchema,
  isMissingTable,
  findUser,
  findUserById,
  hasChzzkChannel,
  isChannelId,
  now,
  toAdminUser,
  toRecordItem,
  toUserInfo,
} from './db';
import { HttpError, badRequest, conflict, json, noContent, notFound, readCookie, readJson, unauthorized } from './http';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** 치지직 개발자 센터 키 (Secret) */
  CHZZK_CLIENT_ID?: string;
  CHZZK_CLIENT_SECRET?: string;
  /** JWT 서명과 치지직 토큰 암호화 키 (Secret, 32자 이상 권장) */
  JWT_SECRET?: string;
  /** 관리자 진입 코드 (Secret, 8자 이상일 때만 켜짐) */
  ADMIN_CODE?: string;
  /** "true"면 테스트 로그인 허용 */
  DEV_LOGIN_ENABLED?: string;
  /** 비우면 접속한 주소의 /callback을 쓴다 */
  CHZZK_REDIRECT_URI?: string;
}

interface Context {
  env: Env;
  request: Request;
  url: URL;
  params: string[];
}

const RELOGIN = '치지직으로 다시 로그인하면 채팅을 보낼 수 있어요.';
const STATE_COOKIE = 'chzzk_state';
const MAX_LOGIN_ATTEMPTS = 10;

function jwtSecret(env: Env): string {
  if (!env.JWT_SECRET) throw new HttpError(500, '서버 설정(JWT_SECRET)이 비어 있어요.');
  return env.JWT_SECRET;
}

function chzzkKeys(env: Env): chzzk.ChzzkKeys {
  if (!env.CHZZK_CLIENT_ID || !env.CHZZK_CLIENT_SECRET) {
    throw new HttpError(500, '서버 설정(CHZZK_CLIENT_ID, CHZZK_CLIENT_SECRET)이 비어 있어요.');
  }
  return { clientId: env.CHZZK_CLIENT_ID, clientSecret: env.CHZZK_CLIENT_SECRET };
}

const adminCode = (env: Env) => (env.ADMIN_CODE?.trim().length ?? 0) >= 8 ? env.ADMIN_CODE!.trim() : null;
const devLoginEnabled = (env: Env) => env.DEV_LOGIN_ENABLED === 'true';
const redirectUri = (ctx: Context) => ctx.env.CHZZK_REDIRECT_URI || `${ctx.url.origin}/callback`;

const authResponse = (user: UserRow, accessToken: string, refreshToken: string) => ({
  accessToken,
  refreshToken,
  expiresIn: accessTtlSeconds,
  user: toUserInfo(user),
});

/** 리프레시: 토큰을 새로 발급하고 저장한다 (예전 리프레시 토큰은 무효) */
async function issueTokens(env: Env, user: UserRow) {
  if (user.is_active !== 1) throw conflict('이용이 제한된 계정이에요. 관리자에게 문의해 주세요.');
  const secret = jwtSecret(env);
  const [accessToken, refreshToken] = await Promise.all([
    signToken(secret, user.chzzk_user_id, 'access'),
    signToken(secret, user.chzzk_user_id, 'refresh'),
  ]);
  const saved = await env.DB.prepare('UPDATE users SET refresh_token = ?, updated_at = ? WHERE id = ? RETURNING *')
    .bind(refreshToken, now(), user.id)
    .first<UserRow>();
  return authResponse(saved!, accessToken, refreshToken);
}

interface LoginInput {
  chzzkUserId: string;
  nickname: string;
  profileImageUrl: string;
  admin?: boolean;
  /** 치지직 로그인으로 받은 토큰. 없으면 저장된 토큰을 그대로 둔다. */
  chzzkToken?: chzzk.ChzzkToken;
}

/**
 * 로그인: 사용자를 만들거나 이름·사진을 갱신하고, 새 리프레시 토큰과 치지직 토큰을 저장하는 일을
 * 쿼리 한 번에 끝낸다 (D1 왕복이 로그인 지연의 대부분이라 한 번으로 줄인다).
 */
async function login(env: Env, input: LoginInput) {
  const secret = jwtSecret(env);
  const token = input.chzzkToken;
  const [accessToken, refreshToken, chzzkAccess, chzzkRefresh] = await Promise.all([
    signToken(secret, input.chzzkUserId, 'access'),
    signToken(secret, input.chzzkUserId, 'refresh'),
    token ? encrypt(secret, token.accessToken) : null,
    token?.refreshToken ? encrypt(secret, token.refreshToken) : null,
  ]);
  // 만료 1분 전부터는 만료로 본다
  const chzzkExpiry = token ? new Date(Date.now() + Math.max(0, token.expiresIn - 60) * 1000).toISOString() : null;

  // DO UPDATE 안의 열 이름은 갱신 전 값이다. 정지된 계정에는 리프레시 토큰을 저장하지 않는다.
  const user = await env.DB.prepare(
    `INSERT INTO users (chzzk_user_id, nickname, profile_image_url, role, refresh_token,
       chzzk_access_token, chzzk_refresh_token, chzzk_token_expiry, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)
     ON CONFLICT (chzzk_user_id) DO UPDATE SET
       nickname = ?2,
       profile_image_url = ?3,
       role = CASE WHEN ?4 = 'ADMIN' THEN 'ADMIN' ELSE role END,
       is_active = CASE WHEN ?4 = 'ADMIN' THEN 1 ELSE is_active END,
       refresh_token = CASE WHEN ?4 = 'ADMIN' OR is_active = 1 THEN ?5 END,
       chzzk_access_token = COALESCE(?6, chzzk_access_token),
       chzzk_refresh_token = COALESCE(?7, chzzk_refresh_token),
       chzzk_token_expiry = COALESCE(?8, chzzk_token_expiry),
       updated_at = ?9
     RETURNING *`
  )
    .bind(
      input.chzzkUserId,
      input.nickname,
      input.profileImageUrl,
      input.admin ? 'ADMIN' : 'USER',
      refreshToken,
      chzzkAccess,
      chzzkRefresh,
      chzzkExpiry,
      now()
    )
    .first<UserRow>();
  if (user!.is_active !== 1) throw conflict('이용이 제한된 계정이에요. 관리자에게 문의해 주세요.');
  return authResponse(user!, accessToken, refreshToken);
}

/** 치지직 토큰을 암호화해 저장한다. 만료 1분 전부터는 만료로 본다. */
async function storeChzzkTokens(env: Env, userId: number, token: chzzk.ChzzkToken) {
  const secret = jwtSecret(env);
  const expiry = new Date(Date.now() + Math.max(0, token.expiresIn - 60) * 1000).toISOString();
  await env.DB.prepare(
    `UPDATE users SET chzzk_access_token = ?, chzzk_refresh_token = COALESCE(?, chzzk_refresh_token),
     chzzk_token_expiry = ? WHERE id = ?`
  )
    .bind(
      await encrypt(secret, token.accessToken),
      token.refreshToken ? await encrypt(secret, token.refreshToken) : null,
      expiry,
      userId
    )
    .run();
}

const clearChzzkTokens = (env: Env, userId: number) =>
  env.DB.prepare(
    'UPDATE users SET chzzk_access_token = NULL, chzzk_refresh_token = NULL, chzzk_token_expiry = NULL WHERE id = ?'
  )
    .bind(userId)
    .run();

/** Authorization 헤더의 액세스 토큰으로 사용자를 찾는다. 정지된 계정은 이미 발급된 토큰으로도 막는다. */
async function tokenSubject(ctx: Context): Promise<string | null> {
  const header = ctx.request.headers.get('Authorization') ?? '';
  if (!header.startsWith('Bearer ') || !ctx.env.JWT_SECRET) return null;
  return verifyToken(ctx.env.JWT_SECRET, header.slice(7), 'access');
}

async function currentUser(ctx: Context): Promise<UserRow | null> {
  const subject = await tokenSubject(ctx);
  if (!subject) return null;
  const user = await findUser(ctx.env.DB, subject);
  return user && user.is_active === 1 ? user : null;
}

async function requireUser(ctx: Context): Promise<UserRow> {
  const user = await currentUser(ctx);
  if (!user) throw unauthorized();
  return user;
}

async function requireAdmin(ctx: Context): Promise<UserRow> {
  const user = await requireUser(ctx);
  if (user.role !== 'ADMIN') throw new HttpError(403, '관리자만 쓸 수 있어요.');
  return user;
}

/** 1분에 10번까지. 넘으면 false */
async function tryLoginAttempt(ctx: Context): Promise<boolean> {
  const ip = ctx.request.headers.get('CF-Connecting-IP') ?? 'local';
  const at = Date.now();
  // 이번 시도까지 기록하고 센다 (왕복 한 번)
  const [, recent] = await ctx.env.DB.batch<{ n: number }>([
    ctx.env.DB.prepare('INSERT INTO login_attempts (ip, at) VALUES (?, ?)').bind(ip, at),
    ctx.env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND at > ?').bind(ip, at - 60_000),
  ]);
  return recent.results[0].n <= MAX_LOGIN_ATTEMPTS;
}

// ---------- 로그인 ----------

function authConfig(ctx: Context) {
  // 관리자 코드만 설정된 경우에도 입력칸은 보여 준다
  return json({ devLoginEnabled: devLoginEnabled(ctx.env) || adminCode(ctx.env) !== null });
}

/** 로그인 시작: state를 쿠키에 저장해 두고 콜백에서 같은 값인지 확인한다 (남이 만든 로그인 주소로 로그인되는 것을 막음) */
function chzzkLoginUrl(ctx: Context) {
  const state = randomState();
  const url = chzzk.authorizationUrl(chzzkKeys(ctx.env), redirectUri(ctx), state);
  return json(
    { url, authUrl: url },
    200,
    { 'Set-Cookie': `${STATE_COOKIE}=${state}; Path=/api/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax` }
  );
}

async function chzzkCallback(ctx: Context) {
  const { code, state } = await readJson<{ code: string; state: string }>(ctx.request);
  const clearState = { 'Set-Cookie': `${STATE_COOKIE}=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=Lax` };
  const expected = readCookie(ctx.request, STATE_COOKIE);
  if (!code || !state || !expected || !safeEqual(state, expected)) {
    return json({ message: '로그인 요청이 만료됐거나 올바르지 않아요. 다시 로그인해 주세요.' }, 400, clearState);
  }

  const keys = chzzkKeys(ctx.env);
  let token: chzzk.ChzzkToken;
  let me: { channelId: string; channelName: string };
  try {
    token = await chzzk.exchangeCode(keys, code, state);
    me = await chzzk.fetchMe(token.accessToken);
  } catch (e) {
    console.error('치지직 로그인 실패:', (e as Error).message);
    throw badRequest('치지직 로그인에 실패했어요. 다시 시도해 주세요.');
  }
  const channel = await chzzk.fetchChannel(keys, me.channelId);
  const auth = await login(ctx.env, {
    chzzkUserId: me.channelId,
    nickname: me.channelName,
    profileImageUrl: channel?.channelImageUrl ?? '',
    chzzkToken: token,
  });
  return json(auth, 200, clearState);
}

/**
 * 테스트 로그인 입력칸. 관리자 코드면 관리자 계정으로, 아니면(테스트 로그인이 켜져 있을 때)
 * 채널 ID 또는 닉네임 계정으로 로그인한다.
 */
async function devLogin(ctx: Context) {
  const body = await readJson<{ nickname: string; channelId: string }>(ctx.request);
  const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
  const rawChannelId = typeof body.channelId === 'string' ? body.channelId.trim() : '';
  const channelId = rawChannelId.toLowerCase();
  if (!nickname && !channelId) throw badRequest('다시 입력해 주세요.');
  if (!(await tryLoginAttempt(ctx))) {
    return json({ message: '시도가 너무 많아요. 1분 뒤에 다시 시도해 주세요.' }, 429);
  }

  const code = adminCode(ctx.env);
  if (code && (safeEqual(nickname, code) || safeEqual(rawChannelId, code))) {
    console.log('관리자 로그인:', ctx.request.headers.get('CF-Connecting-IP'));
    return json(await login(ctx.env, { chzzkUserId: ADMIN_USER_ID, nickname: '관리자', profileImageUrl: '', admin: true }));
  }
  if (!devLoginEnabled(ctx.env)) return json({ message: '테스트 로그인이 꺼져 있어요.' }, 403);

  if (channelId) {
    if (!isChannelId(channelId)) throw badRequest('치지직 채널 ID 형식이 아니에요. (32자리 영문/숫자)');
    const channel = ctx.env.CHZZK_CLIENT_ID ? await chzzk.fetchChannel(chzzkKeys(ctx.env), channelId) : null;
    const name = channel?.channelName || nickname || '스트리머';
    return json(await login(ctx.env, { chzzkUserId: channelId, nickname: name, profileImageUrl: channel?.channelImageUrl ?? '' }));
  }

  const name = nickname.slice(0, 50);
  return json(await login(ctx.env, { chzzkUserId: DEV_USER_PREFIX + name.toLowerCase(), nickname: name, profileImageUrl: '' }));
}

async function refresh(ctx: Context) {
  const body = await readJson<{ refreshToken: string }>(ctx.request);
  const header = ctx.request.headers.get('Authorization') ?? '';
  const token = body.refreshToken || (header.startsWith('Bearer ') ? header.slice(7) : '');
  if (!token) throw unauthorized();
  const subject = await verifyToken(jwtSecret(ctx.env), token, 'refresh');
  const user = subject ? await findUser(ctx.env.DB, subject) : null;
  // 로그아웃했거나 다른 곳에서 다시 발급받아 바뀐 토큰은 쓸 수 없다
  if (!user || !user.refresh_token || !safeEqual(user.refresh_token, token)) throw unauthorized();
  if (user.is_active !== 1) throw unauthorized();
  return json(await issueTokens(ctx.env, user));
}

async function logout(ctx: Context) {
  const user = await currentUser(ctx);
  if (user) {
    await ctx.env.DB.prepare(
      `UPDATE users SET refresh_token = NULL, chzzk_access_token = NULL, chzzk_refresh_token = NULL,
       chzzk_token_expiry = NULL WHERE id = ?`
    )
      .bind(user.id)
      .run();
  }
  return new Response(null, { status: 200 });
}

async function me(ctx: Context) {
  return json(toUserInfo(await requireUser(ctx)));
}

// ---------- 채팅 ----------

async function chatConnection(ctx: Context) {
  const user = await requireUser(ctx);
  if (!hasChzzkChannel(user)) {
    throw conflict('치지직 채널이 연결되지 않은 계정이에요. 테스트 채팅으로만 플레이할 수 있어요.');
  }
  return json(await chzzk.chatConnection(user.chzzk_user_id));
}

/** 저장해 둔 치지직 액세스 토큰. 만료됐거나 forceRefresh면 리프레시 토큰으로 갱신한다. */
async function validChzzkToken(env: Env, user: UserRow, forceRefresh: boolean): Promise<string> {
  const secret = jwtSecret(env);
  const access = await decrypt(secret, user.chzzk_access_token);
  const expired = !user.chzzk_token_expiry || user.chzzk_token_expiry < now();
  if (access && !expired && !forceRefresh) return access;

  const refreshToken = await decrypt(secret, user.chzzk_refresh_token);
  if (!refreshToken) {
    await clearChzzkTokens(env, user.id);
    throw conflict(RELOGIN);
  }
  let renewed: chzzk.ChzzkToken;
  try {
    renewed = await chzzk.refreshToken(chzzkKeys(env), refreshToken);
  } catch (e) {
    if (e instanceof chzzk.ChzzkApiError && e.status >= 400 && e.status < 500) {
      // 리프레시 토큰도 만료/폐기됨 → 다시 로그인해야 한다
      await clearChzzkTokens(env, user.id);
      throw conflict(RELOGIN);
    }
    throw conflict('치지직 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  // 리프레시 토큰은 한 번 쓰면 바뀌므로 전송 결과와 상관없이 바로 저장한다
  await storeChzzkTokens(env, user.id, renewed);
  return renewed.accessToken;
}

async function sendChat(ctx: Context) {
  const user = await requireUser(ctx);
  const { message } = await readJson<{ message: string }>(ctx.request);
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text) throw badRequest('보낼 내용을 입력해 주세요.');
  if (text.length > 100) throw badRequest('채팅은 100자까지 보낼 수 있어요.');
  if (!canSendChat(user)) throw conflict(RELOGIN);

  try {
    try {
      await chzzk.sendChat(await validChzzkToken(ctx.env, user, false), text);
    } catch (e) {
      // 시계 차이 등으로 먼저 만료된 경우 한 번만 갱신 후 다시 보낸다
      if (!(e instanceof chzzk.ChzzkApiError) || e.status !== 401) throw e;
      const fresh = (await findUserById(ctx.env.DB, user.id))!;
      await chzzk.sendChat(await validChzzkToken(ctx.env, fresh, true), text);
    }
  } catch (e) {
    if (!(e instanceof chzzk.ChzzkApiError)) {
      if (e instanceof HttpError) throw e;
      console.warn('치지직 채팅 전송 실패:', (e as Error).message);
      throw conflict('치지직 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    console.warn('치지직 채팅 전송 실패:', e.message);
    if (e.status === 401 || e.status === 403) {
      throw conflict(
        '채팅 쓰기 권한이 없어요. 치지직 개발자 센터에서 "채팅 메시지 쓰기" 권한을 켜고 다시 로그인해 주세요.'
      );
    }
    throw conflict(`치지직 채팅 전송에 실패했어요. (${e.status})`);
  }
  return noContent();
}

// ---------- 전적 ----------

const SIDES = ['WHITE', 'BLACK'];
const WINNERS = ['STREAMER', 'VIEWERS', 'DRAW'];
const WINNER_COLUMN: Record<string, string> = { STREAMER: 'wins', VIEWERS: 'losses', DRAW: 'draws' };
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

async function saveRecord(ctx: Context) {
  const user = await requireUser(ctx);
  const body = await readJson<{
    streamerColor: string;
    winner: string;
    reason: string;
    pgn: string | null;
    moveCount: number;
    totalVotes: number;
    timeControl: string | null;
  }>(ctx.request);
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const pgn = typeof body.pgn === 'string' ? body.pgn : null;
  const timeControl = typeof body.timeControl === 'string' ? body.timeControl : null;
  if (
    !SIDES.includes(body.streamerColor as string) ||
    !WINNERS.includes(body.winner as string) ||
    !reason ||
    reason.length > 30 ||
    (pgn !== null && pgn.length > 20000) ||
    !isCount(body.moveCount) ||
    !isCount(body.totalVotes) ||
    (timeControl !== null && !/^\d{1,3}(\+\d{1,3})?$/.test(timeControl))
  ) {
    throw badRequest('기록 형식이 올바르지 않아요.');
  }

  const [inserted] = await ctx.env.DB.batch<RecordRow>([
    ctx.env.DB.prepare(
      `INSERT INTO game_records (user_id, streamer_color, winner, reason, pgn, move_count, total_votes, time_control, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    ).bind(user.id, body.streamerColor, body.winner, reason, pgn, body.moveCount, body.totalVotes, timeControl, now()),
    ctx.env.DB.prepare(
      `UPDATE users SET total_games = total_games + 1, ${WINNER_COLUMN[body.winner as string]} = ${WINNER_COLUMN[body.winner as string]} + 1 WHERE id = ?`
    ).bind(user.id),
  ]);
  return json(toRecordItem(inserted.results[0]));
}

async function getRecord(ctx: Context) {
  const user = await requireUser(ctx);
  // 본인 대국만 볼 수 있다
  const record = await ctx.env.DB.prepare('SELECT * FROM game_records WHERE id = ? AND user_id = ?')
    .bind(Number(ctx.params[0]), user.id)
    .first<RecordRow>();
  if (!record) throw notFound('기보를 찾을 수 없어요.');
  return json({ ...toRecordItem(record), pgn: record.pgn });
}

async function stats(ctx: Context) {
  // 사용자 확인과 최근 기록 조회를 왕복 한 번에 한다
  const subject = await tokenSubject(ctx);
  if (!subject) throw unauthorized();
  const [users, records] = await ctx.env.DB.batch([
    ctx.env.DB.prepare('SELECT * FROM users WHERE chzzk_user_id = ?').bind(subject),
    ctx.env.DB.prepare(
      `SELECT r.* FROM game_records r JOIN users u ON u.id = r.user_id
       WHERE u.chzzk_user_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT 30`
    ).bind(subject),
  ]);
  const user = users.results[0] as UserRow | undefined;
  if (!user || user.is_active !== 1) throw unauthorized();
  return json({
    wins: user.wins,
    losses: user.losses,
    draws: user.draws,
    recent: (records.results as unknown as RecordRow[]).map(toRecordItem),
  });
}

// ---------- 관리자 ----------

const PAGE_SIZE = 20;

async function adminOverview(ctx: Context) {
  await requireAdmin(ctx);
  // 오늘 = 한국 시간 0시부터
  const kst = 9 * 60 * 60 * 1000;
  const todayStart = new Date(Math.floor((Date.now() + kst) / 86_400_000) * 86_400_000 - kst).toISOString();
  const row = await ctx.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE chzzk_user_id != ?1) AS users,
       (SELECT COUNT(*) FROM users WHERE chzzk_user_id != ?1 AND is_active = 1) AS activeUsers,
       (SELECT COUNT(*) FROM game_records) AS games,
       (SELECT COUNT(*) FROM game_records WHERE created_at >= ?2) AS gamesToday`
  )
    .bind(ADMIN_USER_ID, todayStart)
    .first();
  return json(row);
}

async function adminUsers(ctx: Context) {
  await requireAdmin(ctx);
  const query = ctx.url.searchParams.get('query')?.trim() ?? '';
  const page = Math.max(0, Number.parseInt(ctx.url.searchParams.get('page') ?? '0', 10) || 0);
  const where = 'chzzk_user_id != ?1 AND (?2 = \'\' OR instr(lower(nickname), lower(?2)) > 0)';
  const [count, list] = await ctx.env.DB.batch([
    ctx.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE ${where}`).bind(ADMIN_USER_ID, query),
    ctx.env.DB.prepare(`SELECT * FROM users WHERE ${where} ORDER BY id DESC LIMIT ?3 OFFSET ?4`).bind(
      ADMIN_USER_ID,
      query,
      PAGE_SIZE,
      page * PAGE_SIZE
    ),
  ]);
  const total = (count.results[0] as { n: number }).n;
  return json({
    items: (list.results as unknown as UserRow[]).map(toAdminUser),
    page,
    totalPages: Math.ceil(total / PAGE_SIZE),
    totalElements: total,
  });
}

async function managedUser(ctx: Context): Promise<UserRow> {
  await requireAdmin(ctx);
  const user = await findUserById(ctx.env.DB, Number(ctx.params[0]));
  if (!user) throw notFound('사용자를 찾을 수 없어요.');
  if (user.role === 'ADMIN') throw badRequest('관리자 계정은 변경할 수 없어요.');
  return user;
}

/** 정지하면 로그인과 기존 토큰 사용이 모두 막힌다 */
async function adminSetActive(ctx: Context) {
  const user = await managedUser(ctx);
  const { active } = await readJson<{ active: boolean }>(ctx.request);
  const updated = await ctx.env.DB.prepare(
    'UPDATE users SET is_active = ?1, refresh_token = CASE WHEN ?1 = 1 THEN refresh_token END WHERE id = ?2 RETURNING *'
  )
    .bind(active === true ? 1 : 0, user.id)
    .first<UserRow>();
  return json(toAdminUser(updated!));
}

async function adminResetRecords(ctx: Context) {
  const user = await managedUser(ctx);
  const [, updated] = await ctx.env.DB.batch<UserRow>([
    ctx.env.DB.prepare('DELETE FROM game_records WHERE user_id = ?').bind(user.id),
    ctx.env.DB.prepare('UPDATE users SET wins = 0, losses = 0, draws = 0, total_games = 0 WHERE id = ? RETURNING *').bind(
      user.id
    ),
  ]);
  return json(toAdminUser(updated.results[0]));
}

async function adminDelete(ctx: Context) {
  const user = await managedUser(ctx);
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('DELETE FROM game_records WHERE user_id = ?').bind(user.id),
    ctx.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
  return noContent();
}

// ---------- 라우팅 ----------

type Handler = (ctx: Context) => Response | Promise<Response>;

const ROUTES: [method: string, pattern: RegExp, handler: Handler][] = [
  ['GET', /^\/api\/auth\/config$/, authConfig],
  ['GET', /^\/api\/auth\/chzzk(?:\/url)?$/, chzzkLoginUrl],
  ['POST', /^\/api\/auth\/chzzk\/callback$/, chzzkCallback],
  ['POST', /^\/api\/auth\/dev-login$/, devLogin],
  ['POST', /^\/api\/auth\/refresh$/, refresh],
  ['POST', /^\/api\/auth\/logout$/, logout],
  ['GET', /^\/api\/auth\/me$/, me],
  ['GET', /^\/api\/chat\/connection$/, chatConnection],
  ['POST', /^\/api\/chat\/send$/, sendChat],
  ['POST', /^\/api\/games$/, saveRecord],
  ['GET', /^\/api\/games\/stats$/, stats],
  ['GET', /^\/api\/games\/(\d+)$/, getRecord],
  ['GET', /^\/api\/admin\/overview$/, adminOverview],
  ['GET', /^\/api\/admin\/users$/, adminUsers],
  ['PATCH', /^\/api\/admin\/users\/(\d+)\/active$/, adminSetActive],
  ['DELETE', /^\/api\/admin\/users\/(\d+)\/records$/, adminResetRecords],
  ['DELETE', /^\/api\/admin\/users\/(\d+)$/, adminDelete],
];

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  for (const [method, pattern, handler] of ROUTES) {
    const match = pattern.exec(url.pathname);
    if (!match || method !== request.method) continue;
    const params = match.slice(1);
    try {
      return await handler({ env, request: request.clone(), url, params });
    } catch (e) {
      // 새 데이터베이스라 테이블이 없으면 만들고 한 번 더 한다 (평소에는 왕복을 더하지 않는다)
      if (!isMissingTable(e)) throw e;
      await ensureSchema(env.DB);
      return handler({ env, request, url, params });
    }
  }
  return json({ message: '없는 주소예요.' }, 404);
}

export default {
  async fetch(request, env, _ctx): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await handleApi(request, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ message: e.message }, e.status);
      console.error('처리하지 못한 오류:', e);
      return json({ message: '서버 오류가 났어요. 잠시 후 다시 시도해 주세요.' }, 500);
    }
  },

  // 매시간: 하루 지난 테스트 로그인 데이터 정리
  async scheduled(_event, env, _ctx): Promise<void> {
    await ensureSchema(env.DB);
    await cleanupTestAccounts(env.DB);
  },
} satisfies ExportedHandler<Env>;

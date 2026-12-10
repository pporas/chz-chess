// D1(SQLite) 테이블과 사용자 조회. 테이블은 처음 요청 때 없으면 만든다(따로 마이그레이션할 필요 없음).

export const DEV_USER_PREFIX = 'dev-';
export const ADMIN_USER_ID = 'admin';
const CHANNEL_ID = /^[0-9a-f]{32}$/;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chzzk_user_id TEXT NOT NULL UNIQUE,
    nickname TEXT NOT NULL,
    profile_image_url TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'USER',
    is_active INTEGER NOT NULL DEFAULT 1,
    refresh_token TEXT,
    chzzk_access_token TEXT,
    chzzk_refresh_token TEXT,
    chzzk_token_expiry TEXT,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    total_games INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS game_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    streamer_color TEXT NOT NULL,
    winner TEXT NOT NULL,
    reason TEXT NOT NULL,
    pgn TEXT,
    move_count INTEGER NOT NULL,
    total_votes INTEGER NOT NULL,
    time_control TEXT,
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_game_records_user_created ON game_records (user_id, created_at)',
  // 관리자 코드 무작위 대입을 막는 IP별 시도 기록 (1분만 보관)
  'CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_at ON login_attempts (ip, at)',
];

let ready: Promise<unknown> | null = null;

export function ensureSchema(db: D1Database): Promise<unknown> {
  ready ??= db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((e) => {
    ready = null; // 다음 요청에서 다시 시도
    throw e;
  });
  return ready;
}

export interface UserRow {
  id: number;
  chzzk_user_id: string;
  nickname: string;
  profile_image_url: string;
  role: string;
  is_active: number;
  refresh_token: string | null;
  chzzk_access_token: string | null;
  chzzk_refresh_token: string | null;
  chzzk_token_expiry: string | null;
  wins: number;
  losses: number;
  draws: number;
  total_games: number;
  created_at: string;
  updated_at: string;
}

export interface RecordRow {
  id: number;
  user_id: number;
  streamer_color: string;
  winner: string;
  reason: string;
  pgn: string | null;
  move_count: number;
  total_votes: number;
  time_control: string | null;
  created_at: string;
}

export const now = () => new Date().toISOString();

/** 치지직 로그인/채널 ID 계정은 chzzk_user_id가 곧 치지직 채널 ID(32자리 hex)다 */
export const hasChzzkChannel = (user: UserRow) => CHANNEL_ID.test(user.chzzk_user_id);
export const canSendChat = (user: UserRow) => hasChzzkChannel(user) && !!user.chzzk_refresh_token;
export const isChannelId = (id: string) => CHANNEL_ID.test(id);

export function findUser(db: D1Database, chzzkUserId: string): Promise<UserRow | null> {
  return db.prepare('SELECT * FROM users WHERE chzzk_user_id = ?').bind(chzzkUserId).first<UserRow>();
}

export function findUserById(db: D1Database, id: number): Promise<UserRow | null> {
  return db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
}

/** 없으면 만들고, 있으면 이름과 사진만 바꾼다 */
export async function upsertUser(
  db: D1Database,
  chzzkUserId: string,
  nickname: string,
  profileImageUrl: string,
  role = 'USER'
): Promise<UserRow> {
  const at = now();
  const user = await db
    .prepare(
      `INSERT INTO users (chzzk_user_id, nickname, profile_image_url, role, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)
       ON CONFLICT (chzzk_user_id) DO UPDATE SET nickname = ?2, profile_image_url = ?3, updated_at = ?5
       RETURNING *`
    )
    .bind(chzzkUserId, nickname, profileImageUrl, role, at)
    .first<UserRow>();
  return user!;
}

export function toUserInfo(user: UserRow) {
  return {
    id: user.id,
    chzzkUserId: user.chzzk_user_id,
    nickname: user.nickname,
    profileImageUrl: user.profile_image_url,
    hasChzzkChannel: hasChzzkChannel(user),
    canSendChat: canSendChat(user),
    role: user.role,
  };
}

export function toRecordItem(record: RecordRow) {
  return {
    id: record.id,
    streamerColor: record.streamer_color,
    winner: record.winner,
    reason: record.reason,
    moveCount: record.move_count,
    totalVotes: record.total_votes,
    timeControl: record.time_control,
    createdAt: record.created_at,
  };
}

export function toAdminUser(user: UserRow) {
  return {
    id: user.id,
    nickname: user.nickname,
    chzzkUserId: user.chzzk_user_id,
    profileImageUrl: user.profile_image_url,
    type: hasChzzkChannel(user) ? 'CHZZK' : 'TEST',
    active: user.is_active === 1,
    wins: user.wins,
    losses: user.losses,
    draws: user.draws,
    createdAt: user.created_at,
    lastLoginAt: user.updated_at,
  };
}

/** 테스트 로그인 데이터는 하루만 보관한다: 하루 지난 기록, 하루 동안 안 쓰고 기록도 없는 계정 */
export async function cleanupTestAccounts(db: D1Database): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const prefix = `${DEV_USER_PREFIX}%`;
  const [records, users] = await db.batch([
    db
      .prepare(
        `DELETE FROM game_records WHERE created_at < ?1
         AND user_id IN (SELECT id FROM users WHERE chzzk_user_id LIKE ?2)`
      )
      .bind(cutoff, prefix),
    db
      .prepare(
        `DELETE FROM users WHERE chzzk_user_id LIKE ?2 AND updated_at < ?1
         AND NOT EXISTS (SELECT 1 FROM game_records r WHERE r.user_id = users.id)`
      )
      .bind(cutoff, prefix),
    db.prepare('DELETE FROM login_attempts WHERE at < ?').bind(Date.now() - 60_000),
  ]);
  if (records.meta.changes || users.meta.changes) {
    console.log(`테스트 계정 정리: 기록 ${records.meta.changes}건, 계정 ${users.meta.changes}개 삭제`);
  }
}

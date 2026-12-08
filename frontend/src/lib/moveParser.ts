import type { Move } from 'chess.js';

/** 현재 국면의 합법 수를 채팅 입력 형태별로 찾아볼 수 있게 만든 색인 (값은 UCI 문자열). */
export interface MoveIndex {
  san: Map<string, string>;
  lowerSan: Map<string, string | null>; // null = 대소문자 무시 시 모호함
  uci: Map<string, string>;
  sanOf: Map<string, string>;
}

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const MOVE_LIKE_RE =
  /^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=?[QRBN])?|[a-h][1-8][\s-]?[a-h][1-8][qrbn]?|[0O]-?[0O](-?[0O])?)[+#!?]*$/i;

export const toUci = (m: Pick<Move, 'from' | 'to' | 'promotion'>) =>
  `${m.from}${m.to}${m.promotion ?? ''}`;

export function buildMoveIndex(moves: Move[]): MoveIndex {
  const index: MoveIndex = { san: new Map(), lowerSan: new Map(), uci: new Map(), sanOf: new Map() };

  for (const m of moves) {
    const uci = toUci(m);
    const san = m.san.replace(/[+#]/g, '');
    index.sanOf.set(uci, m.san);
    index.uci.set(uci, uci);
    // 승진 기물을 생략하면 퀸으로 본다
    if (m.promotion === 'q') index.uci.set(`${m.from}${m.to}`, uci);

    const aliases = [san, san.replace('=', '')];
    for (const alias of aliases) {
      index.san.set(alias, uci);
      const lower = alias.toLowerCase();
      const prev = index.lowerSan.get(lower);
      index.lowerSan.set(lower, prev === undefined || prev === uci ? uci : null);
    }
  }
  return index;
}

function normalizeCastling(text: string) {
  if (/^[0oO]-?[0oO]-?[0oO]$/.test(text)) return 'O-O-O';
  if (/^[0oO]-?[0oO]$/.test(text)) return 'O-O';
  return text;
}

function parseToken(raw: string, index: MoveIndex): string | null {
  const text = normalizeCastling(raw.replace(/[+#!?]+$/, ''));
  if (!text) return null;

  const exact = index.san.get(text);
  if (exact) return exact;

  const compact = text.toLowerCase().replace(/[\s-]/g, '');
  if (UCI_RE.test(compact)) {
    const uci = index.uci.get(compact);
    if (uci) return uci;
  }

  return index.lowerSan.get(text.toLowerCase()) ?? null;
}

/** 채팅 한 줄을 합법 수(UCI)로 해석한다. 메시지 전체 또는 첫 단어가 수여야 한다. */
export function parseVote(message: string, index: MoveIndex): string | null {
  const text = message.trim();
  if (!text || text.length > 24) return null;

  const whole = parseToken(text, index);
  if (whole) return whole;

  const first = text.split(/\s+/)[0];
  return first !== text ? parseToken(first, index) : null;
}

/** 합법 수는 아니지만 수를 두려고 한 것처럼 보이는 메시지인지 (잘못된 투표 표시용). */
export function looksLikeMove(message: string) {
  const text = message.trim();
  return MOVE_LIKE_RE.test(text) || MOVE_LIKE_RE.test(text.split(/\s+/)[0]);
}

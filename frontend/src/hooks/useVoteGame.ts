import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess, type Color, type Square } from 'chess.js';
import { buildMoveIndex, looksLikeMove, parseVote, toUci, type MoveIndex } from '../lib/moveParser';
import type { ChatStatus } from '../store/chatFeedStore';
import type { NoVoteAction } from '../store/settingsStore';
import type { Side, Winner } from '../types';

export type Phase = 'streamer' | 'voting' | 'over';

export interface TallyEntry {
  uci: string;
  san: string;
  count: number;
}

export interface VoteSummary {
  san: string;
  count: number;
  total: number;
  random: boolean;
}

export interface LastMove {
  from: Square;
  to: Square;
  san: string;
  flags: string;
}

export interface GameResult {
  winner: Winner;
  reason: string;
}

interface Options {
  streamerColor: Side;
  voteSeconds: number;
  noVoteAction: NoVoteAction;
  /** 스트리머에게 주어지는 대국 시간. 시청자는 수마다 투표 시간만 쓴다. */
  streamerTimeMs: number;
}

const TICK_MS = 100;

function sideToColor(side: Side): Color {
  return side === 'WHITE' ? 'w' : 'b';
}

function findCheckedKing(chess: Chess): Square | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  for (const row of chess.board()) {
    for (const piece of row) {
      if (piece?.type === 'k' && piece.color === turn) return piece.square;
    }
  }
  return null;
}

/**
 * 스트리머 vs 시청자 투표 대국 상태.
 * 투표와 시계는 ref에 두고 틱마다 필요한 값만 화면 상태로 옮겨, 채팅 폭주에도 렌더 횟수를 일정하게 유지한다.
 */
export function useVoteGame(options: Options) {
  const optsRef = useRef(options);
  optsRef.current = options;
  const myColor = sideToColor(options.streamerColor);

  const chessRef = useRef(new Chess());
  const [fen, setFen] = useState(chessRef.current.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [checkSquare, setCheckSquare] = useState<Square | null>(null);
  const [phase, setPhase] = useState<Phase>('streamer');
  const [deadline, setDeadline] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tally, setTally] = useState<TallyEntry[]>([]);
  const [voterCount, setVoterCount] = useState(0);
  const [lastVote, setLastVote] = useState<VoteSummary | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [extendedCount, setExtendedCount] = useState(0);

  const phaseRef = useRef(phase);
  const deadlineRef = useRef(0);
  const indexRef = useRef<MoveIndex>(buildMoveIndex([]));
  const votesRef = useRef(new Map<string, string>()); // uid -> uci (차례마다 첫 표만)
  const firstVoteAtRef = useRef(new Map<string, number>()); // uci -> 최초 득표 시각 (동률 판정)
  const votesDirtyRef = useRef(false);
  const totalVotesRef = useRef(0);

  // 스트리머 시계: 남은 시간(ms)과, 스트리머 차례가 시작된 시각(멈춰 있으면 null)
  const streamerMsRef = useRef(0);
  const turnStartRef = useRef<number | null>(null);

  const setPhaseBoth = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  /** 스트리머의 지금 남은 시간. 스트리머 차례에만 줄어든다. */
  const getClockMs = useCallback(() => {
    const start = turnStartRef.current;
    return streamerMsRef.current - (start === null ? 0 : Date.now() - start);
  }, []);

  const startStreamerClock = () => {
    turnStartRef.current = Date.now();
  };

  /** 스트리머가 수를 두거나 대국이 끝나면 시계를 멈추고 쓴 시간을 확정한다. */
  const stopStreamerClock = () => {
    if (turnStartRef.current === null) return;
    streamerMsRef.current = Math.max(0, getClockMs());
    turnStartRef.current = null;
  };

  const finish = (finished: GameResult) => {
    stopStreamerClock();
    setResult(finished);
    setPhaseBoth('over');
  };

  const enterStreamerTurn = () => {
    setPhaseBoth('streamer');
    startStreamerClock();
  };

  const syncBoard = () => {
    const chess = chessRef.current;
    setFen(chess.fen());
    setHistory(chess.history());
    setCheckSquare(findCheckedKing(chess));
    indexRef.current = buildMoveIndex(chess.moves({ verbose: true }));
  };

  const computeTally = (): TallyEntry[] => {
    const counts = new Map<string, number>();
    votesRef.current.forEach((uci) => counts.set(uci, (counts.get(uci) ?? 0) + 1));
    const firstAt = firstVoteAtRef.current;
    return [...counts.entries()]
      .map(([uci, count]) => ({ uci, count, san: indexRef.current.sanOf.get(uci) ?? uci }))
      .sort((a, b) => b.count - a.count || (firstAt.get(a.uci) ?? 0) - (firstAt.get(b.uci) ?? 0));
  };

  const openVoteWindow = () => {
    const end = Date.now() + optsRef.current.voteSeconds * 1000;
    deadlineRef.current = end;
    setDeadline(end);
    setSecondsLeft(optsRef.current.voteSeconds);
  };

  const startVoting = () => {
    votesRef.current.clear();
    firstVoteAtRef.current.clear();
    votesDirtyRef.current = false;
    setTally([]);
    setVoterCount(0);
    setExtendedCount(0);
    setPhaseBoth('voting');
    openVoteWindow();
  };

  /** 수를 둔 뒤 종국 여부를 확인하고 다음 차례로 넘긴다. */
  const afterMove = (movedBy: 'streamer' | 'viewers') => {
    const chess = chessRef.current;
    syncBoard();

    if (chess.isCheckmate()) {
      finish({ winner: movedBy === 'streamer' ? 'STREAMER' : 'VIEWERS', reason: 'CHECKMATE' });
    } else if (chess.isStalemate()) {
      finish({ winner: 'DRAW', reason: 'STALEMATE' });
    } else if (chess.isInsufficientMaterial()) {
      finish({ winner: 'DRAW', reason: 'INSUFFICIENT_MATERIAL' });
    } else if (chess.isThreefoldRepetition()) {
      finish({ winner: 'DRAW', reason: 'THREEFOLD_REPETITION' });
    } else if (chess.isDraw()) {
      finish({ winner: 'DRAW', reason: 'FIFTY_MOVES' });
    } else if (movedBy === 'streamer') {
      startVoting();
    } else {
      enterStreamerTurn();
    }
  };

  const resolveVote = () => {
    if (phaseRef.current !== 'voting') return;
    const chess = chessRef.current;
    const ranked = computeTally();
    let chosen = ranked[0]?.uci;
    let random = false;

    if (!chosen) {
      const action = optsRef.current.noVoteAction;
      if (action === 'forfeit') {
        finish({ winner: 'STREAMER', reason: 'NO_VOTE' });
        return;
      }
      if (action === 'extend') {
        openVoteWindow();
        setExtendedCount((n) => n + 1);
        return;
      }
      const moves = chess.moves({ verbose: true });
      chosen = toUci(moves[Math.floor(Math.random() * moves.length)]);
      random = true;
    }

    const move = chess.move({ from: chosen.slice(0, 2), to: chosen.slice(2, 4), promotion: chosen[4] });
    const total = votesRef.current.size;
    totalVotesRef.current += total;
    setLastVote({ san: move.san, count: ranked[0]?.count ?? 0, total, random });
    setLastMove({ from: move.from, to: move.to, san: move.san, flags: move.flags });
    setTally(ranked);
    afterMove('viewers');
  };

  // 틱: 스트리머 시간 초과를 확인하고, 투표 중이면 남은 초와 집계를 갱신하고 마감되면 결과를 반영한다.
  // 핸들러는 매 렌더 최신 함수를 ref로 참조해 interval을 다시 만들지 않는다.
  const tickRef = useRef<() => void>(() => undefined);
  tickRef.current = () => {
    if (phaseRef.current === 'streamer') {
      // 시간을 다 쓰면 스트리머 기권패
      if (getClockMs() <= 0) finish({ winner: 'VIEWERS', reason: 'TIMEOUT' });
      return;
    }
    if (phaseRef.current !== 'voting') return;
    const left = deadlineRef.current - Date.now();
    if (left <= 0) {
      resolveVote();
      return;
    }
    setSecondsLeft(Math.ceil(left / 1000));
    if (votesDirtyRef.current) {
      votesDirtyRef.current = false;
      setTally(computeTally());
      setVoterCount(votesRef.current.size);
    }
  };

  useEffect(() => {
    if (phase === 'over') return;
    const timer = window.setInterval(() => tickRef.current(), TICK_MS);
    return () => window.clearInterval(timer);
  }, [phase]);

  const reset = useCallback(() => {
    const chess = chessRef.current;
    chess.reset();
    totalVotesRef.current = 0;
    votesRef.current.clear();
    streamerMsRef.current = optsRef.current.streamerTimeMs;
    turnStartRef.current = null;
    syncBoard();
    setLastMove(null);
    setLastVote(null);
    setResult(null);
    setTally([]);
    setVoterCount(0);
    if (myColor === 'w') enterStreamerTurn();
    else startVoting();
    // 옵션은 optsRef로 읽으므로 색이 바뀔 때만 새로 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myColor]);

  useEffect(() => {
    reset();
  }, [reset]);

  const streamerMoveRef = useRef<(from: Square, to: Square, promotion?: string) => boolean>(() => false);
  streamerMoveRef.current = (from, to, promotion) => {
    if (phaseRef.current !== 'streamer') return false;
    if (getClockMs() <= 0) {
      finish({ winner: 'VIEWERS', reason: 'TIMEOUT' });
      return false;
    }
    try {
      const move = chessRef.current.move({ from, to, promotion: promotion ?? 'q' });
      stopStreamerClock(); // 수를 둔 순간 시계를 멈춘다
      setLastMove({ from: move.from, to: move.to, san: move.san, flags: move.flags });
      afterMove('streamer');
      return true;
    } catch {
      return false;
    }
  };
  const streamerMove = useCallback(
    (from: Square, to: Square, promotion?: string) => streamerMoveRef.current(from, to, promotion),
    []
  );

  /** 채팅 한 줄을 투표로 처리하고, 채팅창에 표시할 상태를 돌려준다. */
  const handleChat = useCallback((uid: string, text: string): { status: ChatStatus; san?: string } => {
    if (phaseRef.current !== 'voting') return { status: 'chat' };
    const uci = parseVote(text, indexRef.current);
    if (!uci) return { status: looksLikeMove(text) ? 'invalid' : 'chat' };

    // 한 차례에 시청자 한 명당 한 표: 이미 투표했으면 이후 수는 무시한다
    const voted = votesRef.current.get(uid);
    if (voted) return { status: 'duplicate', san: indexRef.current.sanOf.get(voted) };

    if (!firstVoteAtRef.current.has(uci)) firstVoteAtRef.current.set(uci, Date.now());
    votesRef.current.set(uid, uci);
    votesDirtyRef.current = true;
    return { status: 'vote', san: indexRef.current.sanOf.get(uci) };
  }, []);

  const closeVoteNow = useCallback(() => {
    if (phaseRef.current === 'voting') deadlineRef.current = Date.now();
  }, []);

  const resignRef = useRef(() => undefined as void);
  resignRef.current = () => {
    if (phaseRef.current !== 'over') finish({ winner: 'VIEWERS', reason: 'RESIGN' });
  };
  const resign = useCallback(() => resignRef.current(), []);

  /** 스트리머 차례에 from 칸 기물이 갈 수 있는 칸들 (클릭 조작 때 표시용) */
  const legalTargets = useCallback((from: Square): Square[] => {
    if (phaseRef.current !== 'streamer') return [];
    return chessRef.current.moves({ square: from, verbose: true }).map((m) => m.to);
  }, []);

  const getPgn = useCallback(() => chessRef.current.pgn(), []);
  const getTotalVotes = useCallback(() => totalVotesRef.current, []);

  return {
    fen,
    history,
    lastMove,
    checkSquare,
    phase,
    deadline,
    secondsLeft,
    tally,
    voterCount,
    lastVote,
    extendedCount,
    result,
    getClockMs,
    legalTargets,
    getPgn,
    getTotalVotes,
    streamerMove,
    handleChat,
    closeVoteNow,
    resign,
    reset,
  };
}

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import type { Square } from 'chess.js';
import type { Arrow, Piece } from 'react-chessboard/dist/chessboard/types';
import type { TallyEntry } from '../../hooks/useVoteGame';
import type { MoveInput } from '../../store/settingsStore';
import { BOARD_THEME, LAST_MOVE_FROM, LAST_MOVE_TO } from '../../lib/boardTheme';

export interface Premove {
  from: Square;
  to: Square;
  promotion?: string;
}

interface Props {
  fen: string;
  orientation: 'white' | 'black';
  /** 스트리머가 조작하는 색 */
  myColor: 'w' | 'b';
  moveInput: MoveInput;
  /** 지금 내 차례라 바로 둘 수 있음 */
  canMove: boolean;
  /** 시청자 차례에 다음 수를 예약할 수 있음 */
  canPremove: boolean;
  premove: Premove | null;
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  candidates: TallyEntry[];
  legalTargets: (from: Square) => Square[];
  onMove: (from: Square, to: Square, promotion?: string) => boolean;
  onPremove: (premove: Premove | null) => void;
}

const ARROW_COLORS = ['rgba(46, 125, 50, 0.85)', 'rgba(46, 125, 50, 0.55)', 'rgba(46, 125, 50, 0.35)'];
const USER_ARROW_COLOR = 'rgba(255, 152, 0, 0.85)';
const CHECK_STYLE = {
  background: 'radial-gradient(circle, rgba(229, 57, 53, 0.85) 0%, rgba(229, 57, 53, 0.35) 55%, transparent 75%)',
};
const PREMOVE_STYLE = { background: 'rgba(229, 57, 53, 0.38)' };
const SELECTED_STYLE = { background: 'rgba(255, 213, 79, 0.65)' };
const TARGET_DOT = { background: 'radial-gradient(circle, rgba(30, 40, 20, 0.22) 24%, transparent 26%)' };
const TARGET_RING = { background: 'radial-gradient(circle, transparent 62%, rgba(30, 40, 20, 0.22) 64%)' };

// 시점 전환: 회전 대신 짧은 페이드로 바꿔 화면이 도는 느낌(어지러움)을 없앤다.
// opacity/transform만 애니메이션해 레이아웃 재계산 없이 GPU 합성으로 처리된다.
const SWITCH_KEYFRAMES: Keyframe[] = [
  { opacity: 0, transform: 'scale(0.98)' },
  { opacity: 1, transform: 'scale(1)' },
];
const SWITCH_TIMING: KeyframeAnimationOptions = { duration: 200, easing: 'ease-out' };

interface BoardPiece {
  color: 'w' | 'b';
  type: string; // p n b r q k
}

/** FEN에서 칸별 기물을 읽는다 (잡기 표시·기물 선택·프리무브 칸 계산용) */
function readPieces(fen: string): Map<string, BoardPiece> {
  const map = new Map<string, BoardPiece>();
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, r) => {
      let file = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) file += Number(ch);
        else {
          map.set(`${'abcdefgh'[file]}${8 - r}`, {
            color: ch === ch.toUpperCase() ? 'w' : 'b',
            type: ch.toLowerCase(),
          });
          file += 1;
        }
      }
    });
  return map;
}

const KNIGHT_JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING_STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * 프리무브로 예약할 수 있는 칸: 상대 수에 따라 판이 바뀌므로 다른 기물에 막히는지는 보지 않고,
 * 그 기물이 움직이는 모양으로 갈 수 있는 칸만 허용한다 (폰은 앞으로 1~2칸과 대각선, 킹은 캐슬링 칸 포함).
 */
function premoveTargets(pieces: Map<string, BoardPiece>, from: Square): Set<string> {
  const piece = pieces.get(from);
  const out = new Set<string>();
  if (!piece) return out;
  const f = from.charCodeAt(0) - 97;
  const r = Number(from[1]) - 1;
  const add = (df: number, dr: number) => {
    const nf = f + df;
    const nr = r + dr;
    if (nf < 0 || nf > 7 || nr < 0 || nr > 7) return false;
    out.add(`${'abcdefgh'[nf]}${nr + 1}`);
    return true;
  };
  const slide = (dirs: number[][]) => dirs.forEach(([df, dr]) => {
    for (let i = 1; add(df * i, dr * i); i++);
  });

  switch (piece.type) {
    case 'p': {
      const dir = piece.color === 'w' ? 1 : -1;
      add(0, dir);
      if (r === (piece.color === 'w' ? 1 : 6)) add(0, 2 * dir);
      add(-1, dir);
      add(1, dir);
      break;
    }
    case 'n':
      KNIGHT_JUMPS.forEach(([df, dr]) => add(df, dr));
      break;
    case 'b':
      slide(BISHOP_DIRS);
      break;
    case 'r':
      slide(ROOK_DIRS);
      break;
    case 'q':
      slide(ROOK_DIRS);
      slide(BISHOP_DIRS);
      break;
    case 'k':
      KING_STEPS.forEach(([df, dr]) => add(df, dr));
      if (f === 4 && r === (piece.color === 'w' ? 0 : 7)) {
        add(2, 0);
        add(-2, 0);
      }
      break;
  }
  return out;
}

function squareAt(target: EventTarget | null): Square | null {
  const el = target instanceof Element ? target.closest('[data-square]') : null;
  return (el?.getAttribute('data-square') as Square | null) ?? null;
}

function BoardView({
  fen,
  orientation,
  myColor,
  moveInput,
  canMove,
  canPremove,
  premove,
  lastMove,
  checkSquare,
  candidates,
  legalTargets,
  onMove,
  onPremove,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const prevOrientation = useRef(orientation);
  const rightDownRef = useRef<Square | null>(null);
  const [userArrows, setUserArrows] = useState<Arrow[]>([]);
  const [selected, setSelected] = useState<Square | null>(null);

  // 그리기 직전에 시작해야 새 시점이 한 프레임 번쩍 보이지 않는다
  useLayoutEffect(() => {
    if (prevOrientation.current === orientation) return;
    prevOrientation.current = orientation;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    frameRef.current?.animate(SWITCH_KEYFRAMES, SWITCH_TIMING);
  }, [orientation]);

  // 수가 두어지면 직접 그린 화살표와 클릭 선택을 지운다
  useEffect(() => {
    setUserArrows([]);
    setSelected(null);
  }, [fen]);

  const pieces = useMemo(() => readPieces(fen), [fen]);
  const interactive = canMove || canPremove;
  const canDrag = moveInput !== 'click' && interactive;
  const canClick = moveInput !== 'drag' && interactive;

  const arrows = useMemo<Arrow[]>(
    () => [
      ...candidates
        .slice(0, 3)
        .map((c, i): Arrow => [c.uci.slice(0, 2) as Square, c.uci.slice(2, 4) as Square, ARROW_COLORS[i]]),
      ...userArrows,
    ],
    [candidates, userArrows]
  );

  // 클릭으로 고른 기물이 갈 수 있는 칸: 내 차례면 실제로 둘 수 있는 칸, 투표 중이면 예약 가능한 칸
  const targets = useMemo<string[]>(() => {
    if (!selected) return [];
    if (canMove) return legalTargets(selected);
    if (canPremove) return [...premoveTargets(pieces, selected)];
    return [];
  }, [selected, canMove, canPremove, legalTargets, pieces]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (lastMove) {
      styles[lastMove.from] = LAST_MOVE_FROM;
      styles[lastMove.to] = LAST_MOVE_TO;
    }
    if (checkSquare) styles[checkSquare] = CHECK_STYLE;
    if (premove) {
      styles[premove.from] = PREMOVE_STYLE;
      styles[premove.to] = PREMOVE_STYLE;
    }
    if (selected) styles[selected] = SELECTED_STYLE;
    for (const t of targets) styles[t] = pieces.has(t) ? TARGET_RING : TARGET_DOT;
    return styles;
  }, [lastMove, checkSquare, premove, selected, targets, pieces]);

  /** 내 차례면 바로 두고, 시청자 차례면 갈 수 있는 모양의 칸일 때만 예약한다 */
  const play = useCallback(
    (from: Square, to: Square, promotion?: string) => {
      if (canMove) return onMove(from, to, promotion);
      if (canPremove && premoveTargets(pieces, from).has(to)) onPremove({ from, to, promotion });
      return false; // 예약은 기물을 제자리로 돌려 두고 칸 색으로만 표시
    },
    [canMove, canPremove, pieces, onMove, onPremove]
  );

  const isDraggablePiece = useCallback(({ piece }: { piece: Piece }) => piece[0] === myColor, [myColor]);

  const onPieceDrop = useCallback(
    (from: Square, to: Square, piece: Piece) => {
      // 승진 시 piece는 선택한 기물(wQ 등)이 된다
      const promotion = piece[1].toLowerCase();
      return play(from, to, promotion === 'p' ? undefined : promotion);
    },
    [play]
  );

  // 클릭 조작: 내 기물을 눌러 고르고, 갈 칸을 눌러 둔다 (승진은 퀸)
  const onSquareClick = useCallback(
    (square: Square) => {
      if (!canClick) return;
      if (pieces.get(square)?.color === myColor) {
        setSelected((cur) => (cur === square ? null : square));
        return;
      }
      if (selected) {
        play(selected, square);
        setSelected(null);
      }
    },
    [canClick, pieces, myColor, selected, play]
  );

  // 우클릭 드래그로 화살표 그리기, 같은 화살표를 다시 그리면 지움. 우클릭만 하면 예약 수 취소.
  // 아무 칸이나 왼쪽 클릭하면 그려 둔 화살표를 모두 지운다.
  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button === 2) rightDownRef.current = squareAt(e.target);
    else if (e.button === 0 && userArrows.length > 0 && squareAt(e.target)) setUserArrows([]);
  };
  const onMouseUp = (e: React.MouseEvent) => {
    if (e.button !== 2) return;
    const from = rightDownRef.current;
    const to = squareAt(e.target);
    rightDownRef.current = null;
    if (!from || !to) return;
    if (from === to) {
      if (premove) onPremove(null);
      return;
    }
    setUserArrows((cur) =>
      cur.some(([f, t]) => f === from && t === to)
        ? cur.filter(([f, t]) => !(f === from && t === to))
        : [...cur, [from, to, USER_ARROW_COLOR]]
    );
  };

  return (
    <div
      ref={frameRef}
      className="board-switch"
      onMouseDown={onMouseDown}
      onMouseUp={onMouseUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Chessboard
        id="main-board"
        position={fen}
        boardOrientation={orientation}
        arePiecesDraggable={canDrag}
        isDraggablePiece={isDraggablePiece}
        onPieceDrop={onPieceDrop}
        onSquareClick={onSquareClick}
        autoPromoteToQueen={!canMove}
        customArrows={arrows}
        areArrowsAllowed={false}
        customSquareStyles={squareStyles}
        {...BOARD_THEME}
        animationDuration={180}
      />
    </div>
  );
}

export default memo(BoardView);

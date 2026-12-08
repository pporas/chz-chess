import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import { Chess, type Move } from 'chess.js';
import toast from 'react-hot-toast';
import { api } from '../utils/api';
import { BOARD_THEME, LAST_MOVE_FROM, LAST_MOVE_TO } from '../lib/boardTheme';
import { reasonLabel, WINNER_TITLE } from '../lib/labels';
import { timeControlLabel } from '../lib/timeControl';
import { playSound, soundForMove } from '../lib/sound';
import type { GameRecordDetail } from '../types';
import './RecordPage.css';

const START_FEN = new Chess().fen();

function parseMoves(pgn: string | null): Move[] | null {
  if (!pgn?.trim()) return [];
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    return chess.history({ verbose: true });
  } catch {
    return null;
  }
}

export default function RecordPage() {
  const { id } = useParams();
  const [record, setRecord] = useState<GameRecordDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    api.games
      .get(Number(id))
      .then((r) => {
        setRecord(r);
        setPly(parseMoves(r.pgn)?.length ?? 0); // 마지막 국면부터 보여준다
      })
      .catch((e) => setError(e instanceof Error ? e.message : '기보를 불러오지 못했어요.'));
  }, [id]);

  const moves = useMemo(() => (record ? parseMoves(record.pgn) : []), [record]);
  const total = moves?.length ?? 0;
  // 한 수 앞으로 갈 때는 그 수의 효과음을 낸다
  const go = (next: number) => {
    const target = Math.max(0, Math.min(total, next));
    if (moves && target === ply + 1) playSound(soundForMove(moves[target - 1]));
    setPly(target);
  };

  // ← → Home End 로 이동, F 로 보드 뒤집기
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'f' || e.key === 'F') {
        setFlipped((f) => !f);
        return;
      }
      const next = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: total }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      goRef.current(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ply, total]);

  const current = moves && ply > 0 ? moves[ply - 1] : null;
  const squareStyles = useMemo(
    () =>
      current
        ? {
            [current.from]: LAST_MOVE_FROM,
            [current.to]: LAST_MOVE_TO,
          }
        : {},
    [current]
  );

  if (error) {
    return (
      <div className="record-page-message card">
        <p>{error}</p>
        <Link to="/" className="btn btn-ghost">
          홈으로
        </Link>
      </div>
    );
  }
  if (!record || !moves) {
    return <div className="page-loading">{record ? '기보 형식을 읽을 수 없어요.' : '불러오는 중…'}</div>;
  }

  const copyPgn = async () => {
    try {
      await navigator.clipboard.writeText(record.pgn ?? '');
      toast.success('PGN을 복사했어요.');
    } catch {
      toast.error('복사하지 못했어요.');
    }
  };

  const rows: [number, Move, Move | undefined][] = [];
  for (let i = 0; i < moves.length; i += 2) rows.push([i, moves[i], moves[i + 1]]);

  return (
    <div className="record-page">
      <div className="record-board">
        <Chessboard
          id="record-board"
          position={current?.after ?? START_FEN}
          boardOrientation={(record.streamerColor === 'WHITE') !== flipped ? 'white' : 'black'}
          arePiecesDraggable={false}
          customSquareStyles={squareStyles}
          {...BOARD_THEME}
          animationDuration={150}
        />
        <div className="replay-controls" role="group" aria-label="수 이동">
          <button className="btn btn-ghost" onClick={() => go(0)} disabled={ply === 0} aria-label="처음으로">
            ⏮
          </button>
          <button className="btn btn-ghost" onClick={() => go(ply - 1)} disabled={ply === 0} aria-label="이전 수">
            ◀
          </button>
          <span className="replay-pos">
            {ply} / {total}
          </span>
          <button className="btn btn-ghost" onClick={() => go(ply + 1)} disabled={ply === total} aria-label="다음 수">
            ▶
          </button>
          <button className="btn btn-ghost" onClick={() => go(total)} disabled={ply === total} aria-label="마지막으로">
            ⏭
          </button>
          <button
            className={`btn ${flipped ? 'btn-toggle-on' : 'btn-ghost'} flip-btn`}
            onClick={() => setFlipped((f) => !f)}
            aria-pressed={flipped}
            title="보드 뒤집기 (F)"
          >
            ⇅ 뒤집기
          </button>
        </div>
      </div>

      <aside className="record-side card">
        <header className="record-head">
          <span className={`result-pill is-${record.winner.toLowerCase()}`}>{WINNER_TITLE[record.winner]}</span>
          <h1>{reasonLabel(record.reason)}</h1>
          <p className="muted">
            {new Date(record.createdAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })} · 스트리머{' '}
            {record.streamerColor === 'WHITE' ? '백' : '흑'} · {timeControlLabel(record.timeControl)} · 누적 투표{' '}
            {record.totalVotes}
          </p>
        </header>

        {rows.length === 0 ? (
          <p className="muted">둔 수가 없는 대국이에요.</p>
        ) : (
          <ol className="record-moves">
            {rows.map(([i, w, b]) => (
              <li key={i}>
                <span className="move-no">{i / 2 + 1}.</span>
                <button className={ply === i + 1 ? 'is-current' : ''} onClick={() => go(i + 1)}>
                  {w.san}
                </button>
                {b ? (
                  <button className={ply === i + 2 ? 'is-current' : ''} onClick={() => go(i + 2)}>
                    {b.san}
                  </button>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ol>
        )}

        <p className="muted record-tip">키보드 ← → 로 한 수씩 이동, F 로 뒤집기</p>
        <div className="record-actions">
          <button className="btn btn-ghost" onClick={copyPgn} disabled={!record.pgn}>
            PGN 복사
          </button>
          <Link to="/" className="btn btn-primary">
            홈으로
          </Link>
        </div>
      </aside>
    </div>
  );
}

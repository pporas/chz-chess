import type { GameResult } from '../../hooks/useVoteGame';
import { reasonLabel, WINNER_TITLE } from '../../lib/labels';

interface Props {
  result: GameResult;
  moveCount: number;
  totalVotes: number;
  recordId: number | null;
  onViewRecord: (id: number) => void;
  onRestart: () => void;
  onHome: () => void;
}

export default function ResultModal({ result, moveCount, totalVotes, recordId, onViewRecord, onRestart, onHome }: Props) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div className={`modal result-modal is-${result.winner.toLowerCase()}`}>
        <span className="result-icon" aria-hidden="true">
          {result.winner === 'STREAMER' ? '♔' : result.winner === 'VIEWERS' ? '♟' : '½'}
        </span>
        <h2 id="result-title">{result.winner === 'DRAW' ? WINNER_TITLE.DRAW : `${WINNER_TITLE[result.winner]}!`}</h2>
        <p className="muted">{reasonLabel(result.reason)}</p>
        <dl className="result-stats">
          <div>
            <dt>총 수</dt>
            <dd>{Math.ceil(moveCount / 2)}</dd>
          </div>
          <div>
            <dt>누적 투표</dt>
            <dd>{totalVotes}</dd>
          </div>
        </dl>
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={onRestart} autoFocus>
            한 판 더
          </button>
          <button
            className="btn btn-ghost"
            disabled={recordId === null}
            onClick={() => recordId !== null && onViewRecord(recordId)}
          >
            {recordId === null ? '기보 저장 중…' : '기보 보기'}
          </button>
          <button className="btn btn-ghost" onClick={onHome}>
            홈으로
          </button>
        </div>
      </div>
    </div>
  );
}

import { memo, useState } from 'react';
import type { Phase, TallyEntry, VoteSummary } from '../../hooks/useVoteGame';

interface Props {
  phase: Phase;
  deadline: number;
  voteSeconds: number;
  secondsLeft: number;
  tally: TallyEntry[];
  voterCount: number;
  lastVote: VoteSummary | null;
  extendedCount: number;
  forfeitOnNoVote: boolean;
  onCloseNow: () => void;
}

function TimerFill({ deadline, voteSeconds }: { deadline: number; voteSeconds: number }) {
  const [style] = useState(() => {
    const left = Math.max(deadline - Date.now(), 0);
    return { width: `${Math.min(left / (voteSeconds * 10), 100)}%`, animationDuration: `${left}ms` };
  });
  return <div className="timer-fill" style={style} />;
}

function VotePanel({
  phase,
  deadline,
  voteSeconds,
  secondsLeft,
  tally,
  voterCount,
  lastVote,
  extendedCount,
  forfeitOnNoVote,
  onCloseNow,
}: Props) {
  if (phase !== 'voting') {
    return (
      <section className="panel vote-panel">
        <header className="panel-head">
          <h2>시청자 투표</h2>
          <span className="badge">대기</span>
        </header>
        {lastVote ? (
          <div className="last-vote">
            <span className="last-vote-label">{lastVote.random ? '투표가 없어 무작위로 둔 수' : '시청자가 고른 수'}</span>
            <strong className="last-vote-move">{lastVote.san}</strong>
            {!lastVote.random && (
              <span className="last-vote-meta">
                {lastVote.count}표 / {lastVote.total}명 ({Math.round((lastVote.count / Math.max(lastVote.total, 1)) * 100)}%)
              </span>
            )}
          </div>
        ) : (
          <p className="muted">스트리머가 수를 두면 투표가 시작돼요.</p>
        )}
      </section>
    );
  }

  const top = tally.slice(0, 5);
  const urgent = secondsLeft <= 5;

  return (
    <section className="panel vote-panel is-live">
      <header className="panel-head">
        <h2>시청자 투표</h2>
        <span className={`countdown ${urgent ? 'is-urgent' : ''}`}>{secondsLeft}초</span>
      </header>

      <div className="timer-track">
        {/* 마감 시각이 바뀔 때만 애니메이션을 새로 시작 */}
        <TimerFill key={deadline} deadline={deadline} voteSeconds={voteSeconds} />
      </div>

      {top.length === 0 ? (
        <p className="muted vote-empty">
          아직 투표가 없어요. 채팅에 <b>e4</b>, <b>Nf3</b>처럼 수를 입력해 주세요. 한 사람당 한 번만 투표할 수 있어요.
          {extendedCount > 0 && <span className="extended"> (투표가 없어 {extendedCount}번 연장됨)</span>}
          {forfeitOnNoVote && <span className="extended"> 마감까지 투표가 없으면 시청자 기권패예요.</span>}
        </p>
      ) : (
        <ol className="tally">
          {top.map((entry, i) => {
            const pct = Math.round((entry.count / Math.max(voterCount, 1)) * 100);
            return (
              <li key={entry.uci} className={i === 0 ? 'is-leading' : ''}>
                <span className="tally-move">{entry.san}</span>
                <span className="tally-bar">
                  <span style={{ width: `${pct}%` }} />
                </span>
                <span className="tally-pct">{pct}%</span>
                <span className="tally-count">{entry.count}표</span>
              </li>
            );
          })}
        </ol>
      )}

      <footer className="vote-foot">
        <span className="muted">{voterCount}명 참여</span>
        <button className="btn btn-ghost btn-sm" onClick={onCloseNow} disabled={voterCount === 0}>
          지금 마감
        </button>
      </footer>
    </section>
  );
}

export default memo(VotePanel);

import { memo, useEffect, useRef } from 'react';

function MoveList({ history }: { history: string[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const atBottomRef = useRef(true);

  // 새 수가 오면 맨 아래(최근 수)를 보여 준다. 위로 스크롤해 지난 수를 보는 중이면 그대로 둔다.
  useEffect(() => {
    const el = ref.current;
    if (el && atBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [history]);

  const rows: [string, string | undefined][] = [];
  for (let i = 0; i < history.length; i += 2) rows.push([history[i], history[i + 1]]);

  return (
    <section className="panel moves-panel">
      <header className="panel-head">
        <h2>기보</h2>
        {/* 백과 흑이 한 번씩 두어야 1수 */}
        <span className="muted">{Math.floor(history.length / 2)}수</span>
      </header>
      {rows.length === 0 ? (
        <p className="muted move-empty">아직 둔 수가 없어요.</p>
      ) : (
        <ol
          className="move-list"
          ref={ref}
          onScroll={(e) => {
            const el = e.currentTarget;
            atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
          }}
        >
          {rows.map(([w, b], i) => (
            <li key={i}>
              <span className="move-no">{i + 1}.</span>
              <span>{w}</span>
              <span>{b ?? ''}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default memo(MoveList);

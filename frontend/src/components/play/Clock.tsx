import { memo, useEffect, useRef, useState } from 'react';
import { formatClock } from '../../lib/timeControl';
import { playSound } from '../../lib/sound';

interface Props {
  running: boolean;
  getMs: () => number;
}

const LOW_TIME_MS = 10_000;

/** 진행 중일 때만 스스로 갱신해, 시계 때문에 게임 화면 전체가 다시 그려지지 않게 한다. */
function Clock({ running, getMs }: Props) {
  const [ms, setMs] = useState(getMs);

  useEffect(() => {
    setMs(getMs());
    if (!running) return;
    const timer = window.setInterval(() => setMs(getMs()), 100);
    return () => window.clearInterval(timer);
  }, [running, getMs]);

  const low = ms < LOW_TIME_MS;

  // 10초 아래로 처음 내려갈 때 한 번 경고음
  const warnedRef = useRef(false);
  useEffect(() => {
    if (!low) warnedRef.current = false;
    else if (running && ms > 0 && !warnedRef.current) {
      warnedRef.current = true;
      playSound('lowTime');
    }
  }, [low, running, ms]);
  return (
    <span className={`clock ${running ? 'is-running' : ''} ${low ? 'is-low' : ''}`} aria-label="스트리머 남은 시간">
      {formatClock(ms)}
    </span>
  );
}

export default memo(Clock);

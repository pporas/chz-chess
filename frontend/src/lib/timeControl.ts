export type TimePreset = 'bullet' | 'blitz' | 'rapid';

export const TIME_PRESETS: Record<TimePreset, { label: string; minutes: number }> = {
  bullet: { label: '불렛', minutes: 1 },
  blitz: { label: '블리츠', minutes: 3 },
  rapid: { label: '래피드', minutes: 10 },
};

/** 스트리머에게만 주어지는 대국 시간(ms) */
export const presetMs = (preset: TimePreset) => TIME_PRESETS[preset].minutes * 60_000;

/** 기록용 표기: 분 단위 숫자 문자열 ("3") */
export const toTimeControlCode = (preset: TimePreset) => String(TIME_PRESETS[preset].minutes);

/** "3" → "블리츠 3분". 예전 기록("3+2")도 분만 읽는다. 없으면 "제한 없음" */
export function timeControlLabel(code: string | null | undefined): string {
  if (!code) return '제한 없음';
  const minutes = Number(code.split('+')[0]);
  const preset = Object.values(TIME_PRESETS).find((p) => p.minutes === minutes);
  return preset ? `${preset.label} ${minutes}분` : `${minutes}분`;
}

/** 남은 시간 표시: 10초 미만은 0.1초 단위 */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) return (Math.floor(clamped / 100) / 10).toFixed(1);
  const total = Math.ceil(clamped / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

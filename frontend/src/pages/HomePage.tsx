import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore, type ColorChoice, type MoveInput, type NoVoteAction } from '../store/settingsStore';
import { reasonLabel, WINNER_SHORT } from '../lib/labels';
import { TIME_PRESETS, timeControlLabel, type TimePreset } from '../lib/timeControl';
import { api } from '../utils/api';
import type { GameStats } from '../types';
import heroImage from '../assets/home-hero.svg';
import './HomePage.css';

type ChatCheck = { state: 'checking' } | { state: 'ok' } | { state: 'fail'; message: string } | { state: 'none' };

const COLOR_OPTIONS: { value: ColorChoice; label: string }[] = [
  { value: 'WHITE', label: '♔ 백' },
  { value: 'BLACK', label: '♚ 흑' },
  { value: 'RANDOM', label: '랜덤' },
];
const MOVE_INPUT_OPTIONS: { value: MoveInput; label: string }[] = [
  { value: 'drag', label: '드래그 드롭' },
  { value: 'click', label: '클릭 드롭' },
  { value: 'both', label: '둘 다' },
];
const MOVE_INPUT_HINT: Record<MoveInput, string> = {
  drag: '기물을 끌어서 원하는 칸에 놓아요.',
  click: '기물을 눌러 고른 뒤 옮길 칸을 눌러요.',
  both: '끌어서 놓기와 눌러서 옮기기를 모두 쓸 수 있어요.',
};
const ON_OFF_OPTIONS: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: '켜기' },
  { value: 'off', label: '끄기' },
];
/** 최근 기록이 이보다 많으면 목록을 스크롤한다 */
const RECENT_VISIBLE = 9;
const SECOND_OPTIONS = [10, 15, 30, 45, 60];
const TIME_OPTIONS = (Object.entries(TIME_PRESETS) as [TimePreset, { label: string }][]).map(([value, p]) => ({
  value,
  label: p.label,
}));
const NO_VOTE_OPTIONS: { value: NoVoteAction; label: string }[] = [
  { value: 'extend', label: '투표 연장' },
  { value: 'random', label: '무작위 수' },
  { value: 'forfeit', label: '자동 기권' },
];

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'is-active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const settings = useSettingsStore();
  const [stats, setStats] = useState<GameStats | null>(null);
  const [chatCheck, setChatCheck] = useState<ChatCheck>({ state: 'checking' });
  const settingsRef = useRef<HTMLDialogElement>(null);

  const checkChat = () => {
    if (!user?.hasChzzkChannel) {
      setChatCheck({ state: 'none' });
      return;
    }
    setChatCheck({ state: 'checking' });
    api.chat
      .getConnection()
      .then(() => setChatCheck({ state: 'ok' }))
      .catch((e) =>
        setChatCheck({
          state: 'fail',
          message: e instanceof Error ? e.message : '확인 실패',
        }),
      );
  };

  useEffect(() => {
    checkChat();
    api.games
      .getStats()
      .then(setStats)
      .catch(() => setStats(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.hasChzzkChannel]);

  const total = stats ? stats.wins + stats.losses + stats.draws : 0;
  const chatProblem = chatCheck.state === 'fail';

  return (
    <div className="home">
      <section className="home-intro">
        <div className="home-head">
          <h1>
            스트리머 <span className="vs">vs</span> 시청자
          </h1>
          <div className="home-actions">
            <button
              type="button"
              className="settings-btn"
              aria-label="게임 설정"
              title="게임 설정"
              onClick={() => settingsRef.current?.showModal()}
            >
              <span aria-hidden="true">⚙️</span>
              {chatProblem && <i className="settings-dot" aria-hidden="true" />}
            </button>
            <button className="btn btn-primary btn-lg start-btn" onClick={() => navigate('/play')}>
              게임 시작
            </button>
          </div>
        </div>
        <div className="home-showcase">
          <img className="home-hero" src={heroImage} alt="기물이 처음 자리에 놓인 체스판" width={640} height={640} />
          <div className="home-side">
            <ol className="steps" aria-label="플레이 방법">
              <li>
                <b>1</b>
                <div>
                  <strong>설정하고 시작</strong>
                  <span>기본 세팅을 고르고 게임을 시작하세요.</span>
                </div>
              </li>
              <li>
                <b>2</b>
                <div>
                  <strong>채팅으로 투표</strong>
                  <span>시청자는 차례마다 채팅에 수를 입력해요.</span>
                  </div>
              </li>
              <li>
                <b>3</b>
                <div>
                  <strong>최다 득표 수로 대결</strong>
                  <span>가장 많은 표를 받은 수가 시청자의 수가 돼요.</span>
                </div>
              </li>
            </ol>

            <div className="record card">
              <header>
                <h2>시청자 상대 전적</h2>
                {total > 0 && <span className="muted">{total}판</span>}
              </header>
              {user && !user.hasChzzkChannel && (
                <p className="record-note">테스트 로그인 기록은 하루가 지나면 자동으로 지워져요.</p>
              )}
              <div className="record-score">
                <div className="is-win">
                  <strong>{stats?.wins ?? 0}</strong>
                  <span>승</span>
                </div>
                <div className="is-draw">
                  <strong>{stats?.draws ?? 0}</strong>
                  <span>무</span>
                </div>
                <div className="is-loss">
                  <strong>{stats?.losses ?? 0}</strong>
                  <span>패</span>
                </div>
              </div>
              {stats && stats.recent.length > 0 && (
                <ul className={`recent${stats.recent.length > RECENT_VISIBLE ? ' is-scroll' : ''}`}>
                  {stats.recent.map((r) => (
                    <li key={r.id}>
                      <Link to={`/records/${r.id}`} className="recent-link" aria-label={`${r.id}번 대국 기보 보기`}>
                        <span className={`result-pill is-${r.winner.toLowerCase()}`}>{WINNER_SHORT[r.winner]}</span>
                        <span>{r.streamerColor === 'WHITE' ? '백' : '흑'}</span>
                        <span className="muted">
                          {reasonLabel(r.reason)} · {timeControlLabel(r.timeControl)}
                        </span>
                        <span className="muted">{Math.ceil(r.moveCount / 2)}수</span>
                        <span className="muted recent-date">{new Date(r.createdAt).toLocaleDateString('ko-KR')}</span>
                        <span className="recent-go" aria-hidden="true">
                          기보 ›
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {stats && stats.recent.length === 0 && (
                <p className="recent-empty">아직 대국 기록이 없어요. 첫 게임을 시작해 보세요.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      <dialog
        ref={settingsRef}
        className="settings-dialog"
        aria-labelledby="settings-title"
        onClick={(e) => {
          // 창 바깥(어두운 배경, 두 창 사이 빈 곳)을 누르면 닫는다
          const t = e.target as HTMLElement;
          if (t === e.currentTarget || t.classList.contains('settings-windows')) e.currentTarget.close();
        }}
      >
        <div className="settings-windows">
          {/* 창 1: 기존 게임 설정 */}
          <form method="dialog" className="setup-window">
            <div className="setup">
              <header className="setup-head">
                <h2 id="settings-title">게임 설정</h2>
                <button className="dialog-close" aria-label="닫기">
                  ✕
                </button>
              </header>

          <div className="field">
            <span className="field-label">내 색</span>
            <Segmented
              label="내 색"
              options={COLOR_OPTIONS}
              value={settings.streamerColor}
              onChange={(v) => settings.update({ streamerColor: v })}
            />
          </div>

          <div className="field">
            <span className="field-label">
              시간 제한
              <b className="field-value">{TIME_PRESETS[settings.timePreset].minutes}분</b>
            </span>
            <Segmented
              label="시간 제한"
              options={TIME_OPTIONS}
              value={settings.timePreset}
              onChange={(v) => settings.update({ timePreset: v })}
            />
          </div>

          <div className="field">
            <span className="field-label">투표 시간</span>
            <Segmented
              label="투표 시간"
              options={SECOND_OPTIONS.map((s) => ({
                value: s,
                label: `${s}초`,
              }))}
              value={settings.voteSeconds}
              onChange={(v) => settings.update({ voteSeconds: v })}
            />
            <small className="field-hint">시청자는 수마다 투표 시간만 써요. 내 시간을 다 쓰면 기권패예요.</small>
          </div>

          <div className="field">
            <span className="field-label">투표가 없으면</span>
            <Segmented
              label="투표가 없으면"
              options={NO_VOTE_OPTIONS}
              value={settings.noVoteAction}
              onChange={(v) => settings.update({ noVoteAction: v })}
            />
            {settings.noVoteAction === 'forfeit' && (
              <small className="field-hint">투표 마감까지 한 표도 없으면 시청자가 기권해 내가 이겨요.</small>
            )}
          </div>

          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.showArrows}
              onChange={(e) => settings.update({ showArrows: e.target.checked })}
            />
            <span>투표 상위 수를 보드에 화살표로 표시</span>
          </label>

          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.autoSwitchView}
              onChange={(e) => settings.update({ autoSwitchView: e.target.checked })}
            />
            <span>
              화면 전환: 시청자 차례에 보드 180° 회전
              <small className="toggle-hint">시청자가 둘 차례엔 시청자 시점으로, 내 차례엔 다시 내 시점으로</small>
            </span>
          </label>

          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) => settings.update({ sound: e.target.checked })}
            />
            <span>효과음 (수 두기, 체크, 시간 경고, 대국 종료)</span>
          </label>

          <div className={`chat-check is-${chatCheck.state}`}>
            {chatCheck.state === 'checking' && <span>치지직 채팅 확인 중…</span>}
            {chatCheck.state === 'ok' && <span>치지직 채팅을 읽을 수 있어요.</span>}
            {chatCheck.state === 'none' && (
              <span>채널이 연결되지 않은 계정이에요. 테스트 채팅으로만 플레이할 수 있어요.</span>
            )}
            {chatCheck.state === 'fail' && (
              <>
                <span>{chatCheck.message}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={checkChat}>
                  다시 확인
                </button>
              </>
            )}
          </div>

              <div className="setup-actions">
                <button className="btn btn-ghost">닫기</button>
                <button type="button" className="btn btn-primary" onClick={() => navigate('/play')}>
                  이 설정으로 시작
                </button>
              </div>
            </div>
          </form>

          {/* 창 2: 조작 */}
          <form method="dialog" className="setup-window setup-window-side" aria-labelledby="control-title">
            <div className="setup">
              <header className="setup-head">
                <h2 id="control-title">조작</h2>
              </header>

              <div className="field">
                <span className="field-label">기물 옮기기</span>
                <Segmented
                  label="기물 옮기기"
                  options={MOVE_INPUT_OPTIONS}
                  value={settings.moveInput}
                  onChange={(v) => settings.update({ moveInput: v })}
                />
                <small className="field-hint">{MOVE_INPUT_HINT[settings.moveInput]}</small>
              </div>

              <div className="field">
                <span className="field-label">프리무브</span>
                <Segmented
                  label="프리무브"
                  options={ON_OFF_OPTIONS}
                  value={settings.premove ? 'on' : 'off'}
                  onChange={(v) => settings.update({ premove: v === 'on' })}
                />
                <small className="field-hint">
                  시청자가 투표하는 동안 다음 수를 미리 예약해요. 드래그와 클릭 모두 되고, 그 기물이 갈 수 있는 칸에만
                  예약돼요. 내 차례가 되면 바로 두고, 둘 수 없는 수면 취소돼요. 보드를 우클릭하면 예약을 지워요.
                </small>
              </div>

              <p className="setup-tip">보드에서 우클릭한 채 끌면 화살표를 그리고, 같은 화살표를 다시 그리면 지워져요.</p>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
}

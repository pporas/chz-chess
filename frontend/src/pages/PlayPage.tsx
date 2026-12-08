import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore, type ColorChoice } from '../store/settingsStore';
import { useChatFeedStore } from '../store/chatFeedStore';
import { useVoteGame } from '../hooks/useVoteGame';
import { useChzzkChat, type IncomingChat } from '../hooks/useChzzkChat';
import { api } from '../utils/api';
import type { Side } from '../types';
import BoardView, { type Premove } from '../components/play/BoardView';
import VotePanel from '../components/play/VotePanel';
import ChatFeed from '../components/play/ChatFeed';
import MoveList from '../components/play/MoveList';
import ResultModal from '../components/play/ResultModal';
import Avatar from '../components/Avatar';
import Clock from '../components/play/Clock';
import { presetMs, toTimeControlCode } from '../lib/timeControl';
import { playSound, setSoundEnabled, soundForMove } from '../lib/sound';
import './PlayPage.css';

function resolveColor(choice: ColorChoice): Side {
  if (choice !== 'RANDOM') return choice;
  return Math.random() < 0.5 ? 'WHITE' : 'BLACK';
}

const COLOR_LABEL: Record<Side, string> = { WHITE: '백', BLACK: '흑' };

export default function PlayPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const settings = useSettingsStore();
  const pushChat = useChatFeedStore((s) => s.push);
  const clearChat = useChatFeedStore((s) => s.clear);

  const [streamerColor, setStreamerColor] = useState<Side>(() => resolveColor(settings.streamerColor));
  const [confirmResign, setConfirmResign] = useState(false);
  const [recordId, setRecordId] = useState<number | null>(null);
  const savedRef = useRef(false);
  const [premove, setPremove] = useState<Premove | null>(null);
  /** 치지직으로 보낸 뒤 채팅창에 먼저 띄운 메시지. 치지직에서 같은 메시지가 돌아오면 한 번만 보이게 걸러 낸다. */
  const sentEchoRef = useRef<{ text: string; at: number }[]>([]);

  const game = useVoteGame({
    streamerColor,
    voteSeconds: settings.voteSeconds,
    noVoteAction: settings.noVoteAction,
    streamerTimeMs: presetMs(settings.timePreset),
  });
  const { handleChat, result, phase, history, lastMove } = game;

  // 효과음: 대국 시작, 수(이동/잡기/체크/캐슬링/승진), 대국 종료
  useEffect(() => setSoundEnabled(settings.sound), [settings.sound]);
  useEffect(() => playSound('start'), []);
  useEffect(() => {
    // 종국 수는 아래 결과 효과음만 낸다
    if (lastMove && !result) playSound(soundForMove(lastMove));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMove]);
  useEffect(() => {
    if (result) playSound(result.winner === 'STREAMER' ? 'win' : result.winner === 'VIEWERS' ? 'lose' : 'draw');
  }, [result]);

  const myChatUid = user?.chzzkUserId;
  const onChat = useCallback(
    ({ uid, nickname, text }: IncomingChat) => {
      const mine = uid === myChatUid;
      if (mine) {
        // 이 화면에서 보내 이미 표시·집계한 메시지가 치지직에서 돌아오면 한 번만 보이게 건너뛴다
        const now = Date.now();
        const pending = sentEchoRef.current.filter((p) => now - p.at < 15_000);
        const echo = pending.findIndex((p) => p.text === text.trim());
        if (echo >= 0) pending.splice(echo, 1);
        sentEchoRef.current = pending;
        if (echo >= 0) return;
      }
      // 스트리머 본인 채팅도 다른 시청자처럼 한 차례에 한 표로 센다
      const { status, san } = handleChat(uid, text);
      pushChat({ nickname, text, status, san, streamer: mine });
    },
    [handleChat, pushChat, myChatUid]
  );

  const chat = useChzzkChat(!!user?.hasChzzkChannel, onChat);

  useEffect(() => clearChat, [clearChat]);

  // 대국이 끝나면 전적 저장 (한 번만)
  useEffect(() => {
    if (!result || savedRef.current) return;
    savedRef.current = true;
    api.games
      .save({
        streamerColor,
        winner: result.winner,
        reason: result.reason,
        pgn: game.getPgn(),
        moveCount: history.length,
        totalVotes: game.getTotalVotes(),
        timeControl: toTimeControlCode(settings.timePreset),
      })
      .then((saved) => setRecordId(saved.id))
      .catch(() => toast.error('전적을 저장하지 못했어요.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  // 대국 중 새로고침/창 닫기 경고
  useEffect(() => {
    if (phase === 'over' || history.length === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [phase, history.length]);

  useEffect(() => {
    if (phase === 'over') setConfirmResign(false);
  }, [phase]);

  useEffect(() => {
    if (!confirmResign) return;
    const t = window.setTimeout(() => setConfirmResign(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmResign]);

  // 예약해 둔 수: 내 차례가 오면 바로 두고(안 되는 수면 취소), 대국이 끝나면 지운다
  useEffect(() => {
    if (phase === 'over') setPremove(null);
    if (phase !== 'streamer' || !premove) return;
    setPremove(null);
    if (!game.streamerMove(premove.from, premove.to, premove.promotion)) toast('예약한 수를 둘 수 없어 취소했어요.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const restart = () => {
    savedRef.current = false;
    setPremove(null);
    setRecordId(null);
    setConfirmResign(false);
    clearChat();
    const next = resolveColor(settings.streamerColor);
    if (next === streamerColor) game.reset();
    else setStreamerColor(next);
    playSound('start');
  };

  const sendsToChzzk = !!user?.canSendChat;

  /**
   * 채팅 입력: 치지직 로그인 계정이면 스트리머 계정으로 치지직 채팅에도 보내고,
   * 어느 경우든 채팅창에 바로 띄우고 투표로 센다 (한 차례에 한 표).
   */
  const sendChat = async (text: string): Promise<boolean> => {
    if (sendsToChzzk) {
      try {
        await api.chat.send(text);
        sentEchoRef.current.push({ text, at: Date.now() });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : '채팅을 보내지 못했어요.');
        return false;
      }
    }
    // 채팅창에 바로 띄우고 투표로도 센다 (치지직 계정이면 치지직 채팅과 같은 사람으로 본다)
    const { status, san } = handleChat(myChatUid ?? 'local', text);
    pushChat({ nickname: user?.nickname ?? '스트리머', text, status, san, streamer: true });
    return true;
  };

  const viewerColor: Side = streamerColor === 'WHITE' ? 'BLACK' : 'WHITE';
  const showArrows = settings.showArrows && phase === 'voting';
  // 화면 전환이 켜져 있으면 시청자 차례에 보드를 시청자 시점으로 돌린다
  const viewersView = settings.autoSwitchView && phase === 'voting';
  const bottomColor = viewersView ? viewerColor : streamerColor;
  const orientation = bottomColor === 'WHITE' ? 'white' : 'black';

  const viewersBar = (
    <div className={`player-bar ${phase === 'voting' ? 'is-turn' : ''}`}>
      <span className="player-avatar viewers" aria-hidden="true">
        ♟
      </span>
      <div className="player-info">
        <strong>시청자</strong>
        <span className="muted">{COLOR_LABEL[viewerColor]} · 채팅 투표</span>
      </div>
      {phase === 'voting' && <span className="turn-chip">투표 중 {game.secondsLeft}초</span>}
    </div>
  );

  const streamerBar = (
    <div className={`player-bar ${phase === 'streamer' ? 'is-turn' : ''}`}>
      <Avatar src={user?.profileImageUrl} name={user?.nickname} className="player-avatar" />
      <div className="player-info">
        <strong>{user?.nickname ?? '스트리머'}</strong>
        <span className="muted">{COLOR_LABEL[streamerColor]} · 스트리머</span>
      </div>
      {phase === 'streamer' && <span className="turn-chip">내 차례</span>}
      <Clock running={phase === 'streamer'} getMs={game.getClockMs} />
    </div>
  );

  return (
    <div className="play">
      <div className="play-board">
        {viewersView ? streamerBar : viewersBar}

        <div className="board-frame">
          <BoardView
            fen={game.fen}
            orientation={orientation}
            myColor={streamerColor === 'WHITE' ? 'w' : 'b'}
            moveInput={settings.moveInput}
            canMove={phase === 'streamer'}
            canPremove={settings.premove && phase === 'voting'}
            premove={premove}
            onPremove={setPremove}
            legalTargets={game.legalTargets}
            lastMove={game.lastMove}
            checkSquare={game.checkSquare}
            candidates={showArrows ? game.tally : EMPTY}
            onMove={game.streamerMove}
          />
        </div>

        {viewersView ? viewersBar : streamerBar}
      </div>

      <aside className="play-side">
        <VotePanel
          phase={phase}
          deadline={game.deadline}
          voteSeconds={settings.voteSeconds}
          secondsLeft={game.secondsLeft}
          tally={game.tally}
          voterCount={game.voterCount}
          lastVote={game.lastVote}
          extendedCount={game.extendedCount}
          forfeitOnNoVote={settings.noVoteAction === 'forfeit'}
          onCloseNow={game.closeVoteNow}
        />
        <ChatFeed status={chat.status} error={chat.error} onRetry={chat.retry} sendsToChzzk={sendsToChzzk} onSend={sendChat} />
        <MoveList history={history} />
        <div className="play-actions">
          <button
            className={`btn ${confirmResign ? 'btn-danger' : 'btn-ghost'}`}
            disabled={phase === 'over'}
            onClick={() => (confirmResign ? game.resign() : setConfirmResign(true))}
          >
            {confirmResign ? '정말 기권할까요?' : '기권'}
          </button>
          <button className="btn btn-ghost" onClick={() => navigate('/')}>
            나가기
          </button>
        </div>
      </aside>

      {result && (
        <ResultModal
          result={result}
          moveCount={history.length}
          totalVotes={game.getTotalVotes()}
          recordId={recordId}
          onViewRecord={(id) => navigate(`/records/${id}`)}
          onRestart={restart}
          onHome={() => navigate('/')}
        />
      )}
    </div>
  );
}

const EMPTY: never[] = [];

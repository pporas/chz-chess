import { useEffect, useRef, useState } from 'react';
import { useChatFeedStore } from '../../store/chatFeedStore';
import type { ChatConnectionStatus } from '../../hooks/useChzzkChat';

interface Props {
  status: ChatConnectionStatus;
  error: string | null;
  onRetry: () => void;
  /** 입력한 채팅이 치지직에 스트리머 계정으로 올라가는지 */
  sendsToChzzk: boolean;
  /** 보내기에 성공하면 true (실패하면 입력 내용을 남겨 둔다) */
  onSend: (text: string) => Promise<boolean>;
}

const STATUS_LABEL: Record<ChatConnectionStatus, string> = {
  off: '테스트 모드',
  connecting: '연결 중',
  connected: '연결됨',
  reconnecting: '재연결 중',
  error: '연결 실패',
};

export default function ChatFeed({ status, error, onRetry, sendsToChzzk, onSend }: Props) {
  const items = useChatFeedStore((s) => s.items);
  const listRef = useRef<HTMLUListElement>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items]);

  return (
    <section className="panel chat-panel">
      <header className="panel-head">
        <h2>채팅</h2>
        <span className={`status-dot is-${status}`}>{STATUS_LABEL[status]}</span>
      </header>

      {status === 'error' && (
        <div className="chat-error">
          <span>{error}</span>
          <button className="btn btn-ghost btn-sm" onClick={onRetry}>
            다시 연결
          </button>
        </div>
      )}

      <ul className="chat-list" ref={listRef}>
        {items.length === 0 && <li className="muted chat-empty">채팅이 여기에 표시돼요.</li>}
        {items.map((item) => (
          <li key={item.id} className={`chat-item is-${item.status}${item.streamer ? ' is-streamer' : ''}`}>
            <span className="chat-name">{item.nickname}</span>
            <span className="chat-text">{item.text}</span>
            {item.status === 'vote' && <span className="chat-tag">{item.san}</span>}
            {item.status === 'invalid' && <span className="chat-tag">불가</span>}
            {item.status === 'duplicate' && (
              <span className="chat-tag" title={`이미 ${item.san}에 투표했어요`}>
                중복
              </span>
            )}
          </li>
        ))}
      </ul>

      <form
        className="test-chat"
        onSubmit={async (e) => {
          e.preventDefault();
          const message = text.trim();
          if (!message || sending) return;
          setSending(true);
          if (await onSend(message)) setText('');
          setSending(false);
        }}
      >
        <input
          type="text"
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          placeholder={sendsToChzzk ? '채팅 보내기' : '테스트 채팅 (예: e5)'}
          aria-label={sendsToChzzk ? '채팅 입력' : '테스트 채팅 입력'}
        />
        <button type="submit" className="btn btn-ghost btn-sm" disabled={sending}>
          보내기
        </button>
      </form>
    </section>
  );
}

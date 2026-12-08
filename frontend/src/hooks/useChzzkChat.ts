import { useEffect, useRef, useState } from 'react';
import { api } from '../utils/api';

export type ChatConnectionStatus = 'off' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface IncomingChat {
  uid: string;
  nickname: string;
  text: string;
}

interface ChzzkChatBody {
  uid: string;
  profile: string | null;
  msg: string;
}

const CHAT_WS_URL = 'wss://kr-ss1.chat.naver.com/chat';
const PING_INTERVAL_MS = 20_000;
const MAX_RETRY_DELAY_MS = 30_000;

const CMD = {
  PING: 0,
  PONG: 10000,
  CONNECT: 100,
  CONNECTED: 10100,
  CHAT: 93101,
} as const;

function readNickname(profile: string | null) {
  if (!profile) return '익명';
  try {
    return JSON.parse(profile)?.nickname || '익명';
  } catch {
    return '익명';
  }
}

/**
 * 스트리머 브라우저에서 치지직 채팅 서버에 읽기 전용으로 접속한다.
 * 연결이 끊기면 토큰을 새로 받아 점점 긴 간격으로 다시 접속한다.
 */
export function useChzzkChat(enabled: boolean, onChat: (chat: IncomingChat) => void) {
  const [status, setStatus] = useState<ChatConnectionStatus>(enabled ? 'connecting' : 'off');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onChatRef = useRef(onChat);
  onChatRef.current = onChat;

  useEffect(() => {
    if (!enabled) {
      setStatus('off');
      return;
    }

    let disposed = false;
    let socket: WebSocket | null = null;
    let pingTimer: number | undefined;
    let retryTimer: number | undefined;
    let retryDelay = 2000;

    const scheduleRetry = () => {
      if (disposed) return;
      setStatus('reconnecting');
      retryTimer = window.setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY_MS);
    };

    async function connect() {
      setStatus((prev) => (prev === 'reconnecting' ? prev : 'connecting'));
      let info;
      try {
        info = await api.chat.getConnection();
      } catch (e) {
        if (disposed) return;
        setError(e instanceof Error ? e.message : '채팅 정보를 불러오지 못했어요.');
        setStatus('error');
        return;
      }
      if (disposed) return;

      const ws = new WebSocket(CHAT_WS_URL);
      socket = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            ver: '2',
            cmd: CMD.CONNECT,
            svcid: 'game',
            cid: info.chatChannelId,
            bdy: { uid: null, devType: 2001, accTkn: info.accessToken, auth: 'READ' },
            tid: 1,
          })
        );
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ ver: '2', cmd: CMD.PING }));
        }, PING_INTERVAL_MS);
      };

      ws.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        switch (data.cmd) {
          case CMD.PING:
            ws.send(JSON.stringify({ ver: '2', cmd: CMD.PONG }));
            break;
          case CMD.CONNECTED:
            retryDelay = 2000;
            setError(null);
            setStatus('connected');
            break;
          case CMD.CHAT:
            (data.bdy as ChzzkChatBody[] | undefined)?.forEach((msg) => {
              if (!msg.msg) return;
              onChatRef.current({ uid: msg.uid, nickname: readNickname(msg.profile), text: msg.msg });
            });
            break;
        }
      };

      ws.onclose = () => {
        window.clearInterval(pingTimer);
        if (socket === ws) socket = null;
        scheduleRetry();
      };
    }

    connect();

    return () => {
      disposed = true;
      window.clearInterval(pingTimer);
      window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [enabled, attempt]);

  const retry = () => setAttempt((n) => n + 1);
  return { status, error, retry };
}

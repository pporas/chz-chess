import { useEffect, useRef, useCallback } from 'react';
import { Client, Message, StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { Game, Move, ChatMessage } from '../types';

export function useGameWebSocket(gameId: string | null) {
  const clientRef = useRef<Client | null>(null);
  const { accessToken } = useAuthStore();
  const {
    setCurrentGame,
    updateGame,
    addMove,
    addChatMessage,
    setConnected,
    setMyColor,
    setOpponent,
    currentGame,
  } = useGameStore();

  const connect = useCallback(() => {
    if (!gameId || !accessToken) return;

    const client = new Client({
      webSocketFactory: () => new SockJS('/ws'),
      connectHeaders: {
        Authorization: `Bearer ${accessToken}`,
      },
      debug: (str) => console.log('[STOMP]', str),
      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
    });

    client.onConnect = () => {
      console.log('WebSocket connected');
      setConnected(true);

      // Subscribe to game topic
      client.subscribe(`/topic/game/${gameId}`, (message: Message) => {
        try {
          const game: Game = JSON.parse(message.body);
          if (!currentGame) {
            setCurrentGame(game);
            // Determine my color
            const { user } = useAuthStore.getState();
            if (user) {
              if (game.whitePlayer?.id === user.id) setMyColor('WHITE');
              else if (game.blackPlayer?.id === user.id) setMyColor('BLACK');
              if (game.whitePlayer?.id === user.id) setOpponent(game.blackPlayer);
              else if (game.blackPlayer?.id === user.id) setOpponent(game.whitePlayer);
            }
          } else {
            updateGame(game);
          }
        } catch (e) {
          console.error('Failed to parse game update:', e);
        }
      });

      // Subscribe to user-specific queue for notifications
      client.subscribe('/user/queue/game', (message: Message) => {
        try {
          const notification = JSON.parse(message.body);
          console.log('Game notification:', notification);
        } catch (e) {
          console.error('Failed to parse notification:', e);
        }
      });

      // Subscribe to chat
      client.subscribe(`/topic/game/${gameId}/chat`, (message: Message) => {
        try {
          const chatMessage: ChatMessage = JSON.parse(message.body);
          addChatMessage(chatMessage);
        } catch (e) {
          console.error('Failed to parse chat message:', e);
        }
      });
    };

    client.onDisconnect = () => {
      console.log('WebSocket disconnected');
      setConnected(false);
    };

    client.onStompError = (frame) => {
      console.error('STOMP error:', frame.headers['message'], frame.body);
    };

    client.activate();
    clientRef.current = client;
  }, [gameId, accessToken, currentGame, setCurrentGame, updateGame, addMove, addChatMessage, setConnected, setMyColor, setOpponent]);

  const disconnect = useCallback(() => {
    if (clientRef.current?.active) {
      clientRef.current.deactivate();
    }
    clientRef.current = null;
    setConnected(false);
  }, [setConnected]);

  const sendMove = useCallback((move: MoveRequest) => {
    if (clientRef.current?.connected) {
      clientRef.current.publish({
        destination: `/app/game/${gameId}/move`,
        body: JSON.stringify(move),
      });
    }
  }, [gameId]);

  const sendChatMessage = useCallback((content: string) => {
    if (clientRef.current?.connected) {
      clientRef.current.publish({
        destination: `/app/game/${gameId}/chat`,
        body: JSON.stringify({ content, messageType: 'CHAT' }),
      });
    }
  }, [gameId]);

  const offerDraw = useCallback(() => {
    if (clientRef.current?.connected) {
      clientRef.current.publish({
        destination: `/app/game/${gameId}/chat`,
        body: JSON.stringify({ content: '', messageType: 'DRAW_OFFER' }),
      });
    }
  }, [gameId]);

  const resign = useCallback(() => {
    if (clientRef.current?.connected) {
      clientRef.current.publish({
        destination: `/app/game/${gameId}/chat`,
        body: JSON.stringify({ content: '', messageType: 'RESIGN' }),
      });
    }
  }, [gameId]);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  return {
    sendMove,
    sendChatMessage,
    offerDraw,
    resign,
    isConnected: useGameStore((s) => s.isConnected),
  };
}

interface MoveRequest {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}
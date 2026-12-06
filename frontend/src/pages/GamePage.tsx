import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Chess } from 'chess.js';
import { Chessboard, ChessboardProps } from 'react-chessboard';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { useGameWebSocket } from '../hooks/useWebSocket';
import { api } from '../utils/api';
import { Game, Move, ChatMessage, User } from '../types';
import ChatPanel from '../components/chat/ChatPanel';
import GameHeader from '../components/game/GameHeader';
import './GamePage.css';

export default function GamePage() {
  const { t } = useTranslation();
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const {
    currentGame,
    moves,
    chatMessages,
    isConnected,
    myColor,
    opponent,
    setCurrentGame,
    setMoves,
    addChatMessage,
    setMyColor,
    setOpponent,
    reset,
  } = useGameStore();

  const [chess, setChess] = useState<Chess>(new Chess());
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [isMyTurn, setIsMyTurn] = useState(false);
  const [gameStatus, setGameStatus] = useState<string>('');
  const [showDrawOffer, setShowDrawOffer] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);

  const { sendMove, sendChatMessage, offerDraw, resign } = useGameWebSocket(gameId || null);

  useEffect(() => {
    if (gameId) {
      loadGame();
    }
    return () => reset();
  }, [gameId]);

  const loadGame = async () => {
    try {
      const game = await api.games.get(gameId!);
      setCurrentGame(game);
      setMoves(game.pgn ? [] : []);

      if (game.fen) {
        const newChess = new Chess(game.fen);
        setChess(newChess);
        updateGameState(newChess, game);
      }

      if (user) {
        if (game.whitePlayer?.id === user.id) {
          setMyColor('WHITE');
          setOrientation('white');
          setOpponent(game.blackPlayer || null);
        } else if (game.blackPlayer?.id === user.id) {
          setMyColor('BLACK');
          setOrientation('black');
          setOpponent(game.whitePlayer || null);
        }
      }
    } catch (error) {
      console.error('Failed to load game:', error);
      navigate('/');
    }
  };

  const updateGameState = (chessInstance: Chess, game: Game) => {
    const turn = chessInstance.turn();
    const isCurrentPlayerTurn = (turn === 'w' && myColor === 'WHITE') || (turn === 'b' && myColor === 'BLACK');
    setIsMyTurn(isCurrentPlayerTurn && game.status === 'IN_PROGRESS');

    if (chessInstance.isCheckmate()) {
      setGameStatus(t('game.checkmate'));
    } else if (chessInstance.isDraw()) {
      if (chessInstance.isStalemate()) setGameStatus(t('game.stalemate'));
      else if (chessInstance.isThreefoldRepetition()) setGameStatus('세 번 반복 무승부');
      else if (chessInstance.isInsufficientMaterial()) setGameStatus('자료 부족 무승부');
      else if (chessInstance.isFiftyMoveRule()) setGameStatus('50수 규칙 무승부');
      else setGameStatus(t('game.draw'));
    } else if (chessInstance.isCheck()) {
      setGameStatus(t('game.check'));
    }
  };

  const onDrop = (sourceSquare: string, targetSquare: string) => {
    if (!isMyTurn) return false;

    const move = chess.move({
      from: sourceSquare,
      to: targetSquare,
      promotion: 'q',
    });

    if (!move) return false;

    setLastMove({ from: sourceSquare, to: targetSquare });
    setChess(new Chess(chess.fen()));
    updateGameState(chess, currentGame!);

    sendMove({ from: sourceSquare, to: targetSquare, promotion: 'q' });
    return true;
  };

  const handleDrawOffer = () => {
    offerDraw();
    addChatMessage({
      id: Date.now().toString(),
      gameId: gameId!,
      senderId: user!.id,
      senderNickname: user!.nickname,
      senderProfileImageUrl: user!.profileImageUrl,
      content: '',
      messageType: 'DRAW_OFFER',
      createdAt: new Date().toISOString(),
    });
  };

  const handleResign = () => {
    if (window.confirm('정말로 기권하시겠습니까?')) {
      resign();
    }
  };

  const handleChatSend = (content: string) => {
    sendChatMessage(content);
  };

  if (!currentGame) {
    return <div className="game-loading">게임 로딩 중...</div>;
  }

  return (
    <div className="game-page">
      <GameHeader
        game={currentGame}
        myColor={myColor}
        opponent={opponent}
        status={gameStatus}
        isMyTurn={isMyTurn}
        isConnected={isConnected}
        onDrawOffer={handleDrawOffer}
        onResign={handleResign}
      />

      <div className="game-main">
        <div className="board-container">
          <Chessboard
            position={chess.fen()}
            orientation={orientation}
            onPieceDrop={onDrop}
            lastMove={lastMove}
            customSquareStyles={{
              ...(lastMove && {
                [lastMove.from]: { backgroundColor: '#fef08a' },
                [lastMove.to]: { backgroundColor: '#fef08a' },
              }),
            }}
            boardWidth={560}
            pieceSet="merida"
            style={{ borderRadius: '8px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
          />
          <div className="move-history">
            <h3>수 순</h3>
            <div className="moves-list">
              {moves.map((move, index) => (
                <div key={move.id} className="move-entry">
                  <span className="move-number">{Math.floor(index / 2) + 1}.</span>
                  <span className="move-white">{move.san}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <ChatPanel
          messages={chatMessages}
          onSendMessage={handleChatSend}
          currentUser={user!}
          showDrawOffer={showDrawOffer}
          onAcceptDraw={() => {}}
          onDeclineDraw={() => setShowDrawOffer(false)}
        />
      </div>
    </div>
  );
}
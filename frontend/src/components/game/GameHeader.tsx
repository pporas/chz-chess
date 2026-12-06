import { useTranslation } from 'react-i18next';
import { User } from '../../types';
import './GameHeader.css';

interface GameHeaderProps {
  game: {
    whitePlayer: User | null;
    blackPlayer: User | null;
    whiteRating: number;
    blackRating: number;
    status: string;
  };
  myColor: 'WHITE' | 'BLACK' | null;
  opponent: User | null;
  status: string;
  isMyTurn: boolean;
  isConnected: boolean;
  onDrawOffer: () => void;
  onResign: () => void;
}

export default function GameHeader({
  game,
  myColor,
  opponent,
  status,
  isMyTurn,
  isConnected,
  onDrawOffer,
  onResign,
}: GameHeaderProps) {
  const { t } = useTranslation();

  return (
    <div className="game-header">
      <div className="player-info opponent">
        <img src={game.blackPlayer?.profileImageUrl || '/default-avatar.png'} alt={game.blackPlayer?.nickname || 'Unknown'} />
        <div className="player-details">
          <div className="player-name-row">
            <span className="player-name">{game.blackPlayer?.nickname || '대기 중...'}</span>
            <span className="player-rating">{t('game.rating')}: {game.blackRating}</span>
          </div>
          {myColor === 'BLACK' && <span className="turn-indicator your-turn">{isMyTurn ? t('game.yourTurn') : t('game.opponentTurn')}</span>}
        </div>
        <div className="connection-status" data-connected={isConnected}>
          <span className="status-dot"></span>
        </div>
      </div>

      <div className="game-status-center">
        <div className="status-text">{status}</div>
        {game.status === 'IN_PROGRESS' && (
          <div className="game-actions">
            <button className="btn btn-secondary btn-sm" onClick={onDrawOffer}>
              {t('game.drawOffer')}
            </button>
            <button className="btn btn-danger btn-sm" onClick={onResign}>
              {t('game.resign')}
            </button>
          </div>
        )}
      </div>

      <div className="player-info me">
        <div className="connection-status" data-connected={isConnected}>
          <span className="status-dot"></span>
        </div>
        <div className="player-details">
          <div className="player-name-row">
            <span className="player-name">{game.whitePlayer?.nickname || '대기 중...'}</span>
            <span className="player-rating">{t('game.rating')}: {game.whiteRating}</span>
          </div>
          {myColor === 'WHITE' && <span className="turn-indicator your-turn">{isMyTurn ? t('game.yourTurn') : t('game.opponentTurn')}</span>}
        </div>
        <img src={game.whitePlayer?.profileImageUrl || '/default-avatar.png'} alt={game.whitePlayer?.nickname || 'Unknown'} />
      </div>
    </div>
  );
}
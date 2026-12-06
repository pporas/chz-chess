import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { api } from '../utils/api';
import { Game, GameCreateRequest } from '../types';
import './LobbyPage.css';

export default function LobbyPage() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [games, setGames] = useState<Game[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState<GameCreateRequest>({
    timeControl: 600,
    increment: 0,
    isRated: true,
    playAsWhite: true,
  });

  useEffect(() => {
    loadGames();
  }, []);

  const loadGames = async () => {
    try {
      const data = await api.games.getMyGames();
      setGames(data);
    } catch (error) {
      console.error('Failed to load games:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const game = await api.games.create(createForm);
      navigate(`/game/${game.id}`);
    } catch (error) {
      console.error('Failed to create game:', error);
      alert('게임 생성에 실패했습니다.');
    } finally {
      setIsCreating(false);
      setShowCreateModal(false);
    }
  };

  const handleJoinGame = async (gameId: string) => {
    try {
      const game = await api.games.join(gameId);
      navigate(`/game/${game.id}`);
    } catch (error) {
      console.error('Failed to join game:', error);
      alert('게임 참가에 실패했습니다.');
    }
  };

  const formatTimeControl = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    if (mins < 60) return `${mins}분`;
    const hours = Math.floor(mins / 60);
    return `${hours}시간 ${mins % 60}분`;
  };

  const getStatusText = (game: Game) => {
    switch (game.status) {
      case 'WAITING':
        return t('game.waiting');
      case 'IN_PROGRESS':
        return game.currentTurn === (game.whitePlayer?.id === user?.id ? 'WHITE' : 'BLACK')
          ? t('game.yourTurn')
          : t('game.opponentTurn');
      case 'FINISHED':
        if (game.result === 'DRAW') return t('game.draw');
        const isWhite = game.whitePlayer?.id === user?.id;
        const isWinner = (game.result === 'WHITE_WIN' && isWhite) || (game.result === 'BLACK_WIN' && !isWhite);
        return isWinner ? '승리' : '패배';
      default:
        return '';
    }
  };

  return (
    <div className="lobby-page">
      <div className="lobby-header">
        <h1>{t('lobby.title')}</h1>
        <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
          {t('lobby.createGame')}
        </button>
      </div>

      {isLoading ? (
        <div className="loading">로딩 중...</div>
      ) : games.length === 0 ? (
        <div className="empty-state">
          <p>{t('lobby.noGames')}</p>
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            {t('lobby.createGame')}
          </button>
        </div>
      ) : (
        <div className="games-list">
          {games.map((game) => (
            <div key={game.id} className="game-card" onClick={() => navigate(`/game/${game.id}`)}>
              <div className="game-players">
                <div className={`player ${game.whitePlayer?.id === user?.id ? 'me' : ''}`}>
                  <img src={game.whitePlayer?.profileImageUrl || '/default-avatar.png'} alt={game.whitePlayer?.nickname || 'Unknown'} />
                  <div className="player-info">
                    <span className="player-name">{game.whitePlayer?.nickname || '대기 중...'}</span>
                    <span className="player-rating">{t('game.rating')}: {game.whiteRating}</span>
                  </div>
                  {game.whitePlayer?.id === user?.id && <span className="you-badge">{t('game.white')}</span>}
                </div>
                <div className="vs">VS</div>
                <div className={`player ${game.blackPlayer?.id === user?.id ? 'me' : ''}`}>
                  <img src={game.blackPlayer?.profileImageUrl || '/default-avatar.png'} alt={game.blackPlayer?.nickname || 'Unknown'} />
                  <div className="player-info">
                    <span className="player-name">{game.blackPlayer?.nickname || '대기 중...'}</span>
                    <span className="player-rating">{t('game.rating')}: {game.blackRating}</span>
                  </div>
                  {game.blackPlayer?.id === user?.id && <span className="you-badge">{t('game.black')}</span>}
                </div>
              </div>
              <div className="game-meta">
                <span className="game-status">{getStatusText(game)}</span>
                <span className="game-time">{formatTimeControl(createForm.timeControl)}</span>
                {game.status === 'WAITING' && game.blackPlayer === null && (
                  <button className="btn btn-sm btn-primary join-btn" onClick={(e) => { e.stopPropagation(); handleJoinGame(game.id); }}>
                    {t('game.join')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{t('game.create')}</h2>
            <form onSubmit={handleCreateGame}>
              <div className="form-group">
                <label>{t('game.rating')} 게임</label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={createForm.isRated}
                    onChange={(e) => setCreateForm({ ...createForm, isRated: e.target.checked })}
                  />
                  <span>레이팅 게임으로 진행</span>
                </label>
              </div>
              <div className="form-group">
                <label>제한 시간</label>
                <select
                  value={createForm.timeControl}
                  onChange={(e) => setCreateForm({ ...createForm, timeControl: parseInt(e.target.value) })}
                >
                  <option value={180}>3분</option>
                  <option value={300}>5분</option>
                  <option value={600} selected>10분</option>
                  <option value={1800}>30분</option>
                </select>
              </div>
              <div className="form-group">
                <label>증가 시간</label>
                <select
                  value={createForm.increment}
                  onChange={(e) => setCreateForm({ ...createForm, increment: parseInt(e.target.value) })}
                >
                  <option value={0}>없음</option>
                  <option value={1}>1초</option>
                  <option value={3}>3초</option>
                  <option value={5}>5초</option>
                  <option value={10}>10초</option>
                </select>
              </div>
              <div className="form-group">
                <label>색상 선택</label>
                <div className="radio-group">
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="color"
                      value={true}
                      checked={createForm.playAsWhite}
                      onChange={(e) => setCreateForm({ ...createForm, playAsWhite: e.target.value === 'true' })}
                    />
                    <span>{t('game.white')}</span>
                  </label>
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="color"
                      value={false}
                      checked={!createForm.playAsWhite}
                      onChange={(e) => setCreateForm({ ...createForm, playAsWhite: e.target.value === 'true' })}
                    />
                    <span>{t('game.black')}</span>
                  </label>
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                  취소
                </button>
                <button type="submit" className="btn btn-primary" disabled={isCreating}>
                  {isCreating ? '생성 중...' : t('game.create')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
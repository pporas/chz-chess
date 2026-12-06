import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/authStore';
import { api } from '../../utils/api';
import { Toaster } from 'react-hot-toast';
import './Layout.css';

export default function Layout() {
  const { t } = useTranslation();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await api.auth.logout();
    } catch (e) {
      console.error('Logout error:', e);
    }
    logout();
    navigate('/login');
  };

  return (
    <div className="layout">
      <header className="header">
        <div className="header-left">
          <NavLink to="/" className="logo">
            <span className="logo-icon">♟</span>
            <span className="logo-text">{t('app.title')}</span>
          </NavLink>
        </div>
        <div className="header-right">
          {user && (
            <div className="user-menu">
              <img
                src={user.profileImageUrl}
                alt={user.nickname}
                className="user-avatar"
              />
              <span className="user-nickname">{user.nickname}</span>
              <span className="user-rating">{t('game.rating')}: {user.rating}</span>
              <button className="btn btn-secondary" onClick={handleLogout}>
                {t('auth.logout')}
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="main-content">
        <Outlet />
      </main>
      <Toaster position="top-right" />
    </div>
  );
}
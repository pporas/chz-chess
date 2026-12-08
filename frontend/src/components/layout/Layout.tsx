import { Outlet, Link, useNavigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import { api } from '../../utils/api';
import Avatar from '../Avatar';
import { homePathFor, isAdmin } from '../../utils/routes';
import './Layout.css';

export default function Layout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await api.auth.logout();
    } catch {
      // 서버 로그아웃 실패와 무관하게 로컬 세션은 정리한다
    }
    logout();
    navigate('/login');
  };

  return (
    <div className="layout">
      <header className="header">
        <Link to={homePathFor(user)} className="logo">
          <span className="logo-mark" aria-hidden="true">
            ♞
          </span>
          chz-chess
          {isAdmin(user) && <span className="admin-badge">관리자</span>}
        </Link>
        {user && (
          <div className="user-menu">
            <Avatar src={user.profileImageUrl} name={user.nickname} />
            <span className="user-nickname">{user.nickname}</span>
            <button className="btn btn-ghost btn-sm" onClick={handleLogout}>
              로그아웃
            </button>
          </div>
        )}
      </header>
      <main className="main">
        <Outlet />
      </main>
      <Toaster position="top-center" />
    </div>
  );
}

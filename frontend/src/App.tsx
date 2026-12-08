import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { api } from './utils/api';
import { isAdmin } from './utils/routes';
import Layout from './components/layout/Layout';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';

// 체스 보드 라이브러리는 게임 화면에서만 불러온다
const PlayPage = lazy(() => import('./pages/PlayPage'));
const RecordPage = lazy(() => import('./pages/RecordPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // 저장된 사용자 정보를 서버 기준으로 한 번 갱신한다
  useEffect(() => {
    if (!isAuthenticated) return;
    api.auth
      .getCurrentUser()
      .then((user) => useAuthStore.getState().setUser(user))
      .catch(() => undefined);
  }, [isAuthenticated]);

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** 관리자는 관리자 페이지로, 일반 사용자는 관리자 페이지에 들어갈 수 없게 */
function RoleRoute({ admin, children }: { admin: boolean; children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (isAdmin(user) !== admin) return <Navigate to={admin ? '/' : '/admin'} replace />;
  return <>{children}</>;
}

const lazyPage = (page: React.ReactNode) => (
  <Suspense fallback={<div className="page-loading">불러오는 중…</div>}>{page}</Suspense>
);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/callback" element={<LoginPage />} />
      <Route
        element={
          <PrivateRoute>
            <Layout />
          </PrivateRoute>
        }
      >
        <Route
          index
          element={
            <RoleRoute admin={false}>
              <HomePage />
            </RoleRoute>
          }
        />
        <Route path="play" element={<RoleRoute admin={false}>{lazyPage(<PlayPage />)}</RoleRoute>} />
        <Route path="records/:id" element={<RoleRoute admin={false}>{lazyPage(<RecordPage />)}</RoleRoute>} />
        <Route path="admin" element={<RoleRoute admin>{lazyPage(<AdminPage />)}</RoleRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

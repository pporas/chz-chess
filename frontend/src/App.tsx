import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuthStore } from './store/authStore';
import { api } from './utils/api';
import Layout from './components/layout/Layout';
import LoginPage from './pages/LoginPage';
import LobbyPage from './pages/LobbyPage';
import GamePage from './pages/GamePage';
import { Toaster } from 'react-hot-toast';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, accessToken } = useAuthStore();

  useEffect(() => {
    if (accessToken && !isAuthenticated) {
      api.auth.getCurrentUser()
        .then((user) => useAuthStore.getState().setUser(user))
        .catch(() => useAuthStore.getState().logout());
    }
  }, [accessToken, isAuthenticated]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <PrivateRoute>
            <Layout />
          </PrivateRoute>
        }
      >
        <Route index element={<LobbyPage />} />
        <Route path="game/:gameId" element={<GamePage />} />
      </Route>
    </Routes>
  );
}

export default App;
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { api } from '../utils/api';
import './LoginPage.css';

export default function LoginPage() {
  const { t } = useTranslation();
  const { setAuth } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');

    if (code && state) {
      handleCallback(code, state);
    }
  }, []);

  const handleLogin = () => {
    setIsLoading(true);
    api.auth.getChzzkAuthUrl()
      .then(({ authUrl }) => {
        window.location.href = authUrl;
      })
      .catch((error) => {
        console.error('Login error:', error);
        setIsLoading(false);
        alert(t('auth.login') + ' failed');
      });
  };

  const handleCallback = async (code: string, state: string) => {
    setIsLoading(true);
    try {
      const auth = await api.auth.callback(code, state);
      setAuth(auth);
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (error) {
      console.error('Callback error:', error);
      alert('로그인에 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <div className="login-logo">♟</div>
            <h1>{t('app.title')}</h1>
            <p>{t('app.subtitle')}</p>
          </div>
          <button
            className="btn btn-primary btn-login"
            onClick={handleLogin}
            disabled={isLoading}
          >
            {isLoading ? t('auth.loggingIn') : t('auth.login')}
          </button>
          <div className="login-features">
            <div className="feature">
              <span className="feature-icon">♟</span>
              <span>실시간 체스 대전</span>
            </div>
            <div className="feature">
              <span className="feature-icon">💬</span>
              <span>CHZZK 채팅 연동</span>
            </div>
            <div className="feature">
              <span className="feature-icon">🏆</span>
              <span>ELO 레이팅 시스템</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
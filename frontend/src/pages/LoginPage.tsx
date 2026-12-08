import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { api } from '../utils/api';
import { homePathFor } from '../utils/routes';
import './LoginPage.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const { setAuth, isAuthenticated } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);
  const [devInput, setDevInput] = useState('');
  const [devLoginEnabled, setDevLoginEnabled] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const callbackStartedRef = useRef(false);

  const handleCallback = useCallback(
    async (code: string, state: string) => {
      setIsLoading(true);
      setErrorMsg(null);
      window.history.replaceState({}, document.title, window.location.pathname);
      try {
        const auth = await api.auth.callback(code, state);
        setAuth(auth);
        navigate(homePathFor(auth.user), { replace: true });
      } catch (error) {
        console.error('Callback error:', error);
        setErrorMsg(error instanceof Error ? error.message : '로그인에 실패했습니다.');
      } finally {
        setIsLoading(false);
      }
    },
    [setAuth, navigate]
  );

  useEffect(() => {
    api.auth
      .getConfig()
      .then((config) => setDevLoginEnabled(config.devLoginEnabled))
      .catch(() => setDevLoginEnabled(false));
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(homePathFor(useAuthStore.getState().user), { replace: true });
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    if (error) {
      window.history.replaceState({}, document.title, window.location.pathname);
      setErrorMsg(`치지직 로그인 취소 또는 오류: ${error}`);
      return;
    }

    const code = params.get('code');
    const state = params.get('state') || '';

    if (code && !callbackStartedRef.current) {
      callbackStartedRef.current = true;
      handleCallback(code, state);
    }
  }, [isAuthenticated, navigate, handleCallback]);

  const handleLogin = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { url, authUrl } = await api.auth.getChzzkAuthUrl();
      window.location.href = url || authUrl;
    } catch (error) {
      console.error('Login error:', error);
      setIsLoading(false);
      setErrorMsg(error instanceof Error ? error.message : '로그인을 시작하지 못했어요.');
    }
  };

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = devInput.trim();
    if (!value) {
      setErrorMsg('다시 입력해 주세요.');
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      // 32자리 영문/숫자면 치지직 채널 ID, 아니면 채팅 없는 테스트 닉네임
      const isChannelId = /^[0-9a-f]{32}$/i.test(value);
      const auth = await api.auth.devLogin(isChannelId ? { channelId: value } : { nickname: value });
      setAuth(auth);
      navigate(homePathFor(auth.user), { replace: true });
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : '개발자 로그인이 비활성화되어 있습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <span className="login-logo" aria-hidden="true">♞</span>
          <h1>chz-chess</h1>
          <p>치지직 시청자와 채팅 투표로 두는 체스</p>
        </div>

        {errorMsg && <div className="error-message">{errorMsg}</div>}

        <button className="btn-login" onClick={handleLogin} disabled={isLoading}>
          {isLoading ? '로그인 중…' : '치지직으로 로그인'}
        </button>

        {devLoginEnabled && (
          <>
            <div className="divider">
              <span>또는</span>
            </div>

            <form onSubmit={handleDevLogin} className="dev-login-form">
              <input
                type="text"
                value={devInput}
                onChange={(e) => {
                  setDevInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                aria-invalid={errorMsg === '다시 입력해 주세요.'}
                placeholder="채널 ID 또는 테스트 닉네임"
                aria-label="채널 ID 또는 테스트 닉네임"
              />
              <button type="submit" className="btn-local" disabled={isLoading}>
                입장
              </button>
            </form>
            <p className="dev-hint">채널 ID로 입장하면 해당 방송 채팅을 읽어요.</p>
          </>
        )}
      </div>
    </div>
  );
}

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles/global.css';

// 예전 버전이 브라우저에 저장해 둔 게임 설정 정리
try {
  localStorage.removeItem('chz-chess-settings');
} catch {
  // 저장소 접근이 막힌 환경은 무시
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

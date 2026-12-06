import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  ko: {
    translation: {
      app: {
        title: 'chz-chess',
        subtitle: 'CHZZK 체스',
      },
      auth: {
        login: 'CHZZK 로그인',
        logout: '로그아웃',
        loggingIn: '로그인 중...',
      },
      game: {
        create: '게임 만들기',
        join: '게임 참가',
        waiting: '상대방 대기 중...',
        yourTurn: '당신의 차례',
        opponentTurn: '상대방 차례',
        check: '체크!',
        checkmate: '체크메이트!',
        stalemate: '스테일메이트',
        draw: '무승부',
        white: '백',
        black: '흑',
        rating: '레이팅',
        resign: '기권',
        drawOffer: '무승부 제안',
      },
      chat: {
        placeholder: '메시지를 입력하세요...',
        send: '전송',
        system: '시스템',
      },
      lobby: {
        title: '게임 로비',
        noGames: '진행 중인 게임이 없습니다',
        createGame: '새 게임 만들기',
      },
    },
  },
  en: {
    translation: {
      app: {
        title: 'chz-chess',
        subtitle: 'CHZZK Chess',
      },
      auth: {
        login: 'Login with CHZZK',
        logout: 'Logout',
        loggingIn: 'Logging in...',
      },
      game: {
        create: 'Create Game',
        join: 'Join Game',
        waiting: 'Waiting for opponent...',
        yourTurn: 'Your Turn',
        opponentTurn: "Opponent's Turn",
        check: 'Check!',
        checkmate: 'Checkmate!',
        stalemate: 'Stalemate',
        draw: 'Draw',
        white: 'White',
        black: 'Black',
        rating: 'Rating',
        resign: 'Resign',
        drawOffer: 'Offer Draw',
      },
      chat: {
        placeholder: 'Type a message...',
        send: 'Send',
        system: 'System',
      },
      lobby: {
        title: 'Game Lobby',
        noGames: 'No active games',
        createGame: 'Create New Game',
      },
    },
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: 'ko',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
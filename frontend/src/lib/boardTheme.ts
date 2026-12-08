import type { CSSProperties } from 'react';

// 매 렌더마다 새 객체를 만들지 않도록 보드 스타일을 모듈 상수로 둔다
export const BOARD_THEME = {
  customLightSquareStyle: { backgroundColor: '#eef0d8' },
  customDarkSquareStyle: { backgroundColor: '#7fb069' },
  customBoardStyle: { borderRadius: '6px', boxShadow: '0 6px 24px rgba(60, 70, 50, 0.16)' },
  // 기물을 끌 때 마우스 아래 칸에 생기는 흰 테두리 상자를 없앤다
  customDropSquareStyle: {},
};

export const LAST_MOVE_FROM: CSSProperties = { background: 'rgba(255, 213, 79, 0.45)' };
export const LAST_MOVE_TO: CSSProperties = { background: 'rgba(255, 213, 79, 0.6)' };

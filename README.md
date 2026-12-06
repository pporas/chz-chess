# chz-chess

CHZZK 채팅 연동으로 즐기는 실시간 체스 게임

## 🎯 프로젝트 개요

**chz-chess**는 네이버 CHZZK 플랫폼의 채팅 기능을 연동하여 실시간으로 체스를 즐길 수 있는 웹 애플리케이션입니다.

- **백엔드**: Spring Boot 3.2 + Java 17 + MariaDB
- **프론트엔드**: React 18 + TypeScript + Vite
- **실시간 통신**: WebSocket (STOMP over SockJS)
- **인증**: CHZZK OAuth 2.0 + JWT 토큰
- **배포**: Docker Compose

## ✨ 주요 기능

### 🔐 인증 시스템
- CHZZK OAuth 2.0 소셜 로그인
- JWT Access/Refresh 토큰 발급 및 갱신
- 토큰 자동 만료 및 재발급 처리

### ♟️ 체스 게임 엔진
- 완전한 체스 규칙 구현 (캐슬링, 앙파상, 프로모션)
- FEN 표기법 파싱/직렬화
- SAN (Standard Algebraic Notation) 지원
- 체크/체크메이트/스테일메이트 판정
- 50수 규칙, 3회 반복 무승부 감지
- ELO 레이팅 시스템

### 🎮 실시간 멀티플레이
- WebSocket 기반 실시간 수 전송
- 게임 생성/참여/관전
- 수 히스토리 및 복기 기능
- 게임 상태 실시간 동기화

### 💬 CHZZK 채팅 연동
- CHZZK 채팅방 연동으로 게임 알림 전송
- 게임 시작/종료/수 알림 자동 발송
- 채팅 명령어를 통한 게임 제어

## 🚀 빠른 시작

### 사전 요구사항
- Docker & Docker Compose
- CHZZK Developer Console에서 OAuth 앱 등록

### 환경 변수 설정

`.env` 파일 생성:
```bash
JWT_SECRET=your-super-secret-key-change-in-production-min-256-bits
CHZZK_CLIENT_ID=your-chzzk-client-id
CHZZK_CLIENT_SECRET=your-chzzk-client-secret
CHZZK_REDIRECT_URI=http://localhost:3000/callback
WS_ALLOWED_ORIGINS=http://localhost:3000
```

### 실행

```bash
# 전체 스택 실행
docker compose up -d

# 로그 확인
docker compose logs -f

# 종료
docker compose down -v
```

### 접속
- **프론트엔드**: http://localhost:3000
- **백엔드 API**: http://localhost:8080
- **헬스 체크**: http://localhost:8080/actuator/health

## 🏗️ 프로젝트 구조

```
chz-chess/
├── backend/                    # Spring Boot 백엔드
│   ├── src/main/java/com/chzchess/
│   │   ├── auth/              # 인증 관련 (JWT, CHZZK OAuth)
│   │   ├── chat/              # CHZZK 채팅 서비스
│   │   ├── config/            # 설정 (Security, WebSocket)
│   │   ├── controller/        # REST 컨트롤러
│   │   ├── dto/               # 데이터 전송 객체
│   │   ├── entity/            # JPA 엔티티
│   │   ├── filter/            # JWT 필터
│   │   ├── repository/        # Spring Data JPA 리포지토리
│   │   └── service/           # 비즈니스 로직 (체스 엔진, 게임 서비스)
│   └── src/main/resources/
│       └── application.yml    # 설정 파일
├── frontend/                   # React 프론트엔드
│   ├── src/
│   │   ├── components/        # 재사용 컴포넌트
│   │   ├── hooks/             # 커스텀 훅
│   │   ├── pages/             # 페이지 컴포넌트
│   │   ├── store/             # Zustand 상태 관리
│   │   ├── types/             # TypeScript 타입 정의
│   │   ├── utils/             # 유틸리티
│   │   ├── App.tsx            # 라우팅
│   │   ├── main.tsx           # 엔트리 포인트
│   │   └── i18n.ts            # 다국어 설정 (한/영)
│   ├── nginx.conf             # Nginx 설정 (리버스 프록시)
│   └── package.json
├── docker-compose.yml         # 전체 스택 오케스트레이션
├── Dockerfile.backend         # 백엔드 Docker 이미지
├── Dockerfile.frontend        # 프론트엔드 Docker 이미지
└── .github/workflows/         # CI/CD 파이프라인
```

## 🔧 개발 환경 설정

### 백엔드 단독 실행
```bash
cd backend
./gradlew bootRun
```

### 프론트엔드 단독 실행
```bash
cd frontend
npm install
npm run dev
```

### 데이터베이스 초기화
애플리케이션 시작 시 Flyway 마이그레이션으로 자동 생성됩니다.

## 📡 API 엔드포인트

### 인증
| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/api/auth/chzzk/url` | CHZZK 로그인 URL 조회 |
| POST | `/api/auth/chzzk/callback` | CHZZK 콜백 처리 |
| POST | `/api/auth/refresh` | 토큰 갱신 |
| GET | `/api/auth/me` | 현재 사용자 정보 |

### 게임
| 메서드 | 경로 | 설명 |
|--------|------|------|
| POST | `/api/games` | 게임 생성 |
| GET | `/api/games` | 게임 목록 조회 |
| GET | `/api/games/{id}` | 게임 상세 조회 |
| POST | `/api/games/{id}/join` | 게임 참여 |
| POST | `/api/games/{id}/move` | 수 두기 |
| GET | `/api/games/{id}/moves` | 수 히스토리 |

### WebSocket
| 엔드포인트 | 설명 |
|------------|------|
| `/ws` | STOMP WebSocket 엔드포인트 |
| `/topic/game/{gameId}` | 게임 실시간 업데이트 구독 |
| `/app/game/{gameId}/move` | 수 전송 |

## 🧪 테스트

```bash
# 백엔드 테스트
cd backend && ./gradlew test

# 프론트엔드 린트/빌드
cd frontend && npm run lint && npm run build
```

## 📦 배포

### Docker 이미지 빌드
```bash
docker compose build
```

### 프로덕션 배포 시 주의사항
1. `JWT_SECRET`을 충분히 긴 랜덤 문자열로 설정 (최소 256비트)
2. `CHZZK_REDIRECT_URI`를 실제 도메인으로 변경
3. `WS_ALLOWED_ORIGINS`에 실제 프론트엔드 도메인 추가
4. 데이터베이스 비밀번호 변경
5. HTTPS 적용 (Nginx SSL 설정 필요)

## 🤝 기여하기

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 라이선스

이 프로젝트는 MIT 라이선스 하에 배포됩니다.

## 🙏 감사의 말

- [kibitz](https://github.com/minu-j/kibitz) - 프로젝트 구조 및 모티브 참고
- [chess.js](https://github.com/jhlywa/chess.js) - 체스 로직 참고
- [react-chessboard](https://github.com/Clariety/react-chessboard) - 체스보드 UI
- CHZZK Developer Platform - OAuth API 제공
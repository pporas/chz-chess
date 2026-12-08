# chz-chess

치지직(CHZZK) 시청자 채팅 투표로 스트리머와 체스를 두는 웹 게임입니다.
시청자는 차례마다 채팅에 수(`e4`, `Nf3`, `e2e4` 등)를 입력하고, 가장 많은 표를 받은 수가 시청자의 수가 됩니다.

- **프론트엔드**: React 18 · TypeScript · Vite · zustand · chess.js · react-chessboard
- **백엔드**: Spring Boot 3.2 · Java 17 · Spring Security(JWT) · JPA
- **DB**: MariaDB 11
- **배포**: Docker Compose (nginx가 정적 파일 제공 + `/api` 프록시, HTTPS)

## 주요 기능

### 게임
- **스트리머 vs 시청자**: 체스 규칙은 브라우저에서 chess.js로 처리합니다.
- **채팅 투표**: 치지직 채팅을 브라우저가 직접 받아 집계합니다. 시청자 한 명당 한 차례에 한 표이고, 스트리머 본인 채팅도 한 표로 셉니다.
- **투표 화살표**: 상위 3개 후보 수를 보드에 화살표로 보여 줍니다.
- **게임 설정**(⚙️)
  - 스트리머 색(백/흑/랜덤)
  - 투표 시간
  - 표가 없을 때 처리(연장/랜덤/기권)
  - 시간 제한
  - 화면 자동 전환, 효과음
- **조작 설정**
  - 기물 조작: 드래그 / 클릭 / 둘 다
  - 프리무브: 시청자가 투표하는 동안 다음 수를 예약합니다. 기물 모양상 갈 수 있는 칸만 고를 수 있습니다.
- **보드 조작**
  - 우클릭 드래그로 화살표를 그립니다. 같은 화살표를 다시 그리면 지워지고, 왼쪽 클릭하면 전부 지워집니다.
  - 우클릭하면 예약한 수가 취소됩니다.
- **실시간 기보**: 5줄까지만 보이고 이전 수는 스크롤해서 봅니다.
- **효과음**: 음원 파일 없이 Web Audio로 합성합니다.

### 채팅 보내기
- 경기 채팅창에 입력하면 스트리머 계정으로 치지직 채팅에도 올라갑니다.
- 치지직 토큰은 AES-GCM으로 암호화해 DB에 저장합니다.

### 계정과 기록
- **로그인**
  - 치지직 OAuth 2.0 로그인 후 JWT(access/refresh)를 발급합니다.
  - 테스트 로그인(`DEV_LOGIN_ENABLED=true`): 테스트 계정 기록은 하루가 지나면 자동으로 삭제됩니다.
- **전적**: 승/무/패와 최근 30판을 보여 줍니다. 판마다 기보를 다시 볼 수 있습니다.
- **관리자 페이지**: 테스트 로그인 칸에 `ADMIN_CODE`를 입력해 들어갑니다. 사용자 목록, 비활성화, 기록 삭제를 할 수 있습니다.

## 빠른 시작

### 1. 치지직 앱 등록
[CHZZK Developer Center](https://developers.chzzk.naver.com)에서 애플리케이션을 등록합니다.

- **권한**
  - 유저 정보 조회
  - 채팅 메시지 조회
  - 채팅 메시지 쓰기
- **로그인 리디렉션 URL**: `https://<도메인>/callback`

> 채팅 쓰기 권한을 나중에 켰다면 치지직으로 **다시 로그인**해야 채팅 보내기가 됩니다.

### 2. 환경 변수
```bash
cp .env.example .env   # 값 채우기
```

| 변수 | 설명 |
|------|------|
| `DB_ROOT_PASSWORD` | MariaDB root 비밀번호 |
| `DB_NAME` | DB 이름 |
| `DB_USER` | DB 사용자 |
| `DB_PASSWORD` | DB 사용자 비밀번호 |
| `JWT_SECRET` | JWT 서명 키(32자 이상). 치지직 토큰 암호화 키도 여기서 만듭니다 |
| `CHZZK_CLIENT_ID` / `CHZZK_CLIENT_SECRET` | 치지직 앱 키 |
| `CHZZK_REDIRECT_URI` | 로그인 콜백 주소 (`https://<도메인>/callback`) |
| `WS_ALLOWED_ORIGINS` | CORS 허용 출처, 쉼표로 구분 |
| `DEV_LOGIN_ENABLED` | 테스트 로그인 허용 여부 |
| `ADMIN_CODE` | 관리자 진입 코드 (8자 이상일 때만 활성화) |

### 3. HTTPS 인증서
nginx가 443 포트로 HTTPS를 제공합니다. 인증서를 `ssl/` 폴더에 둡니다. 이 폴더는 깃에 올리지 않습니다.

```
ssl/fullchain.pem
ssl/privkey.pem
```

도메인은 `frontend/nginx.conf`의 `server_name`에서 바꿉니다.

### 4. 실행
```bash
docker compose up -d --build            # 전체
docker compose up -d --build frontend   # 프론트만 다시 배포
docker compose up -d --build backend frontend
docker compose logs -f backend
```

| 서비스 | 포트 (localhost에만 바인딩) |
|--------|---------------------------|
| frontend (nginx) | `127.0.0.1:8081` → 80, `127.0.0.1:8443` → 443 |
| backend | `127.0.0.1:8080` (`/actuator/health`) |
| db | `127.0.0.1:3306` |

외부 공개는 앞단 리버스 프록시나 포트 포워딩으로 8081/8443에 연결합니다.
부팅 시 자동 실행이 필요하면 `chz-chess.service`(systemd)를 사용합니다. `WorkingDirectory`는 실제 경로로 바꿔 주세요.

```bash
sudo cp chz-chess.service /etc/systemd/system/
sudo systemctl enable --now chz-chess
```

## 개발

```bash
# 백엔드 (Gradle 8.5 필요, DB는 docker compose up -d db 로 띄우기)
cd backend
DEV_LOGIN_ENABLED=true WS_ALLOWED_ORIGINS=http://localhost:3000 gradle bootRun

# 프론트엔드 (http://localhost:3000, /api는 API_TARGET으로 프록시)
cd frontend
npm install
API_TARGET=http://localhost:8080 npm run dev

npm run lint && npm run build
```

## 프로젝트 구조

```
chz-chess/
├── backend/src/main/java/com/chzchess/
│   ├── admin/        # 관리자 API, 진입 코드 검증, 로그인 시도 제한
│   ├── auth/         # JWT, 치지직 OAuth, 토큰 암호화(TokenCipher)
│   ├── chat/         # 치지직 채팅 세션 정보 / 채팅 보내기
│   ├── config/       # Security, CORS
│   ├── controller/   # auth, games(전적), chat
│   ├── dto/  entity/  repository/  exception/  filter/
│   └── service/      # 사용자, 전적, 테스트 계정 정리 스케줄러
├── frontend/src/
│   ├── pages/        # Home, Play, Record, Login, Admin
│   ├── components/   # play/(보드, 투표, 채팅, 기보, 시계, 결과), layout
│   ├── hooks/        # useVoteGame(게임·투표 로직), useChzzkChat(채팅 소켓)
│   ├── lib/          # 수 파싱, 효과음, 시간 제한, 보드 테마
│   ├── store/        # auth, 게임 설정, 채팅 피드 (zustand)
│   └── utils/        # API 클라이언트
├── docker-compose.yml
├── Dockerfile.backend / Dockerfile.frontend
├── chz-chess.service # systemd 유닛
└── .env.example
```

## API

| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/api/auth/config` | 로그인 방식(테스트 로그인 허용 여부) |
| GET | `/api/auth/chzzk/url` | 치지직 로그인 URL |
| POST | `/api/auth/chzzk/callback` | 치지직 콜백 처리 |
| POST | `/api/auth/dev-login` | 테스트 로그인 / 관리자 코드 |
| POST | `/api/auth/refresh` | 토큰 갱신 |
| POST | `/api/auth/logout` | 로그아웃 |
| GET | `/api/auth/me` | 내 정보 |
| POST | `/api/games` | 대국 결과 저장 |
| GET | `/api/games/stats` | 전적 요약과 최근 30판 |
| GET | `/api/games/{id}` | 기록 상세(기보) |
| GET | `/api/chat/connection` | 치지직 채팅 접속 정보 |
| POST | `/api/chat/send` | 스트리머 계정으로 치지직 채팅 보내기 |
| GET | `/api/admin/overview` | 관리자: 요약 |
| GET | `/api/admin/users` | 관리자: 사용자 목록 |
| PATCH | `/api/admin/users/{id}/active` | 관리자: 활성/비활성 |
| DELETE | `/api/admin/users/{id}/records` | 관리자: 기록 삭제 |
| DELETE | `/api/admin/users/{id}` | 관리자: 사용자 삭제 |

## 감사의 말
- Kibitz Bugs: 채팅 투표 체스 아이디어
- [chess.js](https://github.com/jhlywa/chess.js)
- [react-chessboard](https://github.com/Clariety/react-chessboard)
- CHZZK Developer Platform

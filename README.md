# chz-chess

치지직(CHZZK) 시청자 채팅 투표로 스트리머와 체스를 두는 웹 게임입니다.
시청자는 차례마다 채팅에 수(`e4`, `Nf3`, `e2e4` 등)를 입력하고, 가장 많은 표를 받은 수가 시청자의 수가 됩니다.

- **화면**: React 18 · TypeScript · Vite · zustand · chess.js · react-chessboard (`frontend/`)
- **API**: Cloudflare Worker (`worker/`)
- **DB**: Cloudflare D1
- **배포**: GitHub에 푸시하면 Cloudflare Workers Builds가 빌드하고 배포합니다.

## 주요 기능

### 게임
- **스트리머 vs 시청자**: 체스 규칙은 브라우저에서 chess.js로 처리합니다.
- **채팅 투표**
  - 치지직 채팅을 브라우저가 직접 받아 집계합니다.
  - 시청자 한 명당 한 차례에 한 표이고, 스트리머 본인 채팅도 한 표로 셉니다.
- **투표 화살표**: 상위 3개 후보 수를 보드에 화살표로 보여 줍니다.
- **게임 설정**(⚙️): 스트리머 색, 투표 시간, 표가 없을 때 처리(연장/랜덤/기권), 시간 제한, 화면 자동 전환, 효과음
- **조작 설정**
  - 기물 조작: 드래그 / 클릭 / 둘 다
  - 프리무브: 시청자 투표 중에 다음 수를 예약합니다. 기물 모양상 갈 수 있는 칸만 고를 수 있습니다.
- **보드 위 표시**
  - 우클릭 드래그로 화살표를 그립니다. 같은 화살표를 다시 그리면 지워지고, 왼쪽 클릭하면 전부 지워집니다.
  - 우클릭하면 예약한 수가 취소됩니다.
- **실시간 기보**: 5줄까지만 보이고, 이전 수는 스크롤해서 봅니다.
- **효과음**: 음원 파일 없이 Web Audio로 합성합니다.

### 채팅 보내기
- 경기 채팅창에 입력하면 스트리머 계정으로 치지직 채팅에도 올라갑니다.
- 치지직 토큰은 AES-GCM으로 암호화해 저장합니다.

### 계정과 기록
- **로그인**: 치지직 OAuth 2.0
  - 로그인을 시작한 브라우저인지 `state` 쿠키로 확인합니다.
  - 확인 후 JWT(access 1시간 / refresh 7일)를 발급합니다.
- **테스트 로그인**: `DEV_LOGIN_ENABLED=true`일 때만 열립니다. 테스트 계정 기록은 하루가 지나면 매시간 도는 정리 작업이 지웁니다.
- **전적**: 승/무/패와 최근 30판을 보여 주고, 판마다 기보를 다시 볼 수 있습니다.
- **관리자 페이지**
  - 테스트 로그인 칸에 `ADMIN_CODE`를 입력해 들어갑니다.
  - 사용자 목록, 정지, 기록 초기화, 삭제를 할 수 있습니다.

## Cloudflare에 배포

### 1. 치지직 앱 등록
[CHZZK Developer Center](https://developers.chzzk.naver.com)에서 애플리케이션을 등록합니다.

- **권한**: 유저 정보 조회, 채팅 메시지 조회, 채팅 메시지 쓰기
- **로그인 리디렉션 URL**: `https://<도메인>/callback`
  - 먼저 테스트하려면 `https://chz-chess.<계정>.workers.dev/callback`도 추가합니다.

> 채팅 쓰기 권한을 나중에 켰다면 치지직으로 **다시 로그인**해야 채팅 보내기가 됩니다.

### 2. GitHub 저장소 연결
Cloudflare 대시보드 **Workers & Pages > Create > Import a repository**에서 이 저장소를 고릅니다.

- 빌드 명령은 비워 둡니다. `wrangler.jsonc`의 `build.command`가 화면을 빌드합니다.
- 배포 명령은 기본값 `npx wrangler deploy`를 그대로 둡니다.
- 처음 배포할 때 D1 데이터베이스 `chz-chess`가 자동으로 만들어집니다. 테이블은 첫 요청 때 만들어집니다.

### 3. 비밀 값 넣기
워커의 **Settings > Variables and Secrets**에 넣습니다. Build 쪽 변수가 아닙니다.

| 이름 | 종류 | 설명 |
|------|------|------|
| `CHZZK_CLIENT_ID` | Secret | 치지직 앱 Client ID |
| `CHZZK_CLIENT_SECRET` | Secret | 치지직 앱 Client Secret |
| `JWT_SECRET` | Secret | JWT 서명과 치지직 토큰 암호화 키 (32자 이상 랜덤 문자열) |
| `ADMIN_CODE` | Secret | 관리자 진입 코드 (8자 이상일 때만 켜짐) |
| `DEV_LOGIN_ENABLED` | Text | `true`면 테스트 로그인 허용 |
| `CHZZK_REDIRECT_URI` | Text (선택) | 비우면 접속한 주소의 `/callback`을 씁니다 |

`JWT_SECRET`을 바꾸면 모두 다시 로그인해야 합니다.

### 4. 도메인 연결
워커의 **Settings > Domains & Routes > Add > Custom Domain**에 `allchz.com`을 넣습니다.

> 같은 이름의 DNS 레코드(예: 예전 Cloudflare Tunnel의 CNAME)가 있으면 `already has externally managed DNS records` 오류가 납니다.
> **DNS > Records**에서 `allchz.com`, `www` 레코드를 지운 뒤 다시 추가합니다.
> `www.allchz.com`도 쓰려면 같은 방법으로 하나 더 추가합니다.

## 개발

```bash
npm install                    # wrangler (루트)
cp .dev.vars.example .dev.vars # 로컬 비밀 값 채우기
npm run dev                    # 화면 빌드 후 http://localhost:8787 (API + 로컬 D1)

# 화면만 고칠 때: Vite 개발 서버(http://localhost:3000)가 /api를 8787로 넘긴다
cd frontend && npm run dev

npm run typecheck              # Worker 타입 검사
cd frontend && npm run lint && npm run build
```

로컬 D1 데이터는 `.wrangler/`에 저장됩니다.

## 프로젝트 구조

```
chz-chess/
├── worker/            # Cloudflare Worker (API)
│   ├── index.ts       # 라우팅, 로그인, 채팅, 전적, 관리자, 정리 작업(cron)
│   ├── db.ts          # D1 테이블, 사용자 조회
│   ├── chzzk.ts       # 치지직 Open API / 채팅 접속 정보
│   ├── crypto.ts      # JWT(HS256), 토큰 암호화(AES-GCM)
│   └── http.ts        # 응답·오류 도우미
├── frontend/src/
│   ├── pages/         # Home, Play, Record, Login, Admin
│   ├── components/    # play/(보드, 투표, 채팅, 기보, 시계, 결과), layout
│   ├── hooks/         # useVoteGame(게임·투표 로직), useChzzkChat(채팅 소켓)
│   ├── lib/           # 수 파싱, 효과음, 시간 제한, 보드 테마
│   ├── store/         # auth, 게임 설정, 채팅 피드 (zustand)
│   └── utils/         # API 클라이언트
├── wrangler.jsonc     # Worker 설정 (정적 파일, D1, cron)
└── .dev.vars.example
```

## API

| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/api/auth/config` | 테스트 로그인 칸 표시 여부 |
| GET | `/api/auth/chzzk/url` | 치지직 로그인 URL (+ state 쿠키) |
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
| PATCH | `/api/admin/users/{id}/active` | 관리자: 활성/정지 |
| DELETE | `/api/admin/users/{id}/records` | 관리자: 기록 초기화 |
| DELETE | `/api/admin/users/{id}` | 관리자: 사용자 삭제 |

치지직 채팅은 비공식 웹 API로 읽으므로, 치지직 쪽이 바뀌면 수정이 필요할 수 있습니다.

## 감사의 말
- Kibitz Bugs: 채팅 투표 체스 아이디어
- [chess.js](https://github.com/jhlywa/chess.js)
- [react-chessboard](https://github.com/Clariety/react-chessboard)
- CHZZK Developer Platform

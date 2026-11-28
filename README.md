# 포인트 적립 앱

그룹이 함께 점수를 모으는 웹 앱입니다. 회차마다 **목표 점수**(기본 100점)를 향해 점수를 모으며, 비밀번호만으로 로그인합니다.

| 역할 | 기본 비밀번호 | 할 수 있는 일 |
| --- | --- | --- |
| 멤버 | `1234` | 현재 점수, 진행률, 회차, 규칙, 전체 기록 보기 (읽기 전용) |
| 관리자 | `admin1234` | 위의 모든 것 + 점수 적용, 규칙 관리, 마지막 기록 되돌리기, 되돌린 기록 보기, 다음 회차 시작, 현재 회차 초기화, 목표 점수 설정, 제목 변경, 비밀번호 변경 |

> ⚠️ 설치 후 **바로 두 비밀번호를 모두 변경**하세요. (관리자 로그인 → 관리 탭)

## 동작 규칙

- 점수 규칙 버튼을 누르면 즉시 반영되고 시각·규칙명·증감·결과 점수가 기록됩니다.
- 점수는 감점으로 0 미만이 될 수 있습니다. 진행률 막대는 0~100% 범위로 표시합니다.
- 목표 점수(기본 100점, 1~100000)는 관리 탭의 **목표 점수 설정**에서 바꿉니다. 진행 중인 회차와 이후 회차에 적용되며,
  마감한 회차의 목표는 그대로입니다.
- 목표 점수 이상이면 목표 달성 화면이 표시되고, 관리자가 **다음 회차 시작**을 눌러야 회차가 넘어갑니다.
  초과 점수(`현재 점수 - 목표 점수`, 최소 0)는 새 회차의 시작 점수가 되며 이월 기록이 남습니다.
- 이월 점수가 목표 점수 이상이면 새 회차도 바로 목표 달성 상태가 됩니다.
- 되돌리기는 **진행 중인 회차**의 마지막 규칙 적용 기록부터 하나씩 가능합니다. 이월 기록과 마감한 회차는 되돌릴 수 없습니다.
- 되돌린 기록은 삭제하지 않고 보관하며, 관리자는 기록 탭의 **되돌린 기록 포함**을 눌러 볼 수 있습니다.
  이 기능이 추가되기 전에 되돌린 기록은 이미 삭제되어 볼 수 없습니다.
- 규칙을 수정·삭제해도 기존 기록은 바뀌지 않습니다.
- **현재 회차 초기화**(관리 탭)는 진행 중인 회차의 기록을 되돌린 기록까지 모두 삭제하고 시작(이월) 점수와 현재 점수를 0으로 만듭니다.
  회차 번호와 마감한 회차는 그대로이며, 초기화는 되돌릴 수 없습니다.
- 앱 제목(기본 `포인트 적립`, 1~30자)은 관리 탭의 **제목 설정**에서 바꿀 수 있고, 로그인 화면에도 표시됩니다.
- 다른 기기의 변경 사항은 약 15초 간격으로 반영됩니다.
- 로그인은 120일간 유지되며, 비밀번호를 바꾸면 해당 역할의 기존 로그인은 해제됩니다.

## 로컬 테스트 (Windows, PHP 불필요)

필요 환경: Node.js 22.13 이상 (26 권장)

```powershell
npm install
npm run dev        # API 개발 서버(3001) + Vite 동시 실행
```

브라우저에서 <http://localhost:5173> 에 접속합니다. 종료는 `Ctrl+C`.

| 명령 | 설명 |
| --- | --- |
| `npm run dev` / `npm run dev:all` | `dev-server.mjs` 와 Vite 를 함께 실행 |
| `npm run dev:api` | API 개발 서버만 실행 |
| `npm run dev:web` | Vite 만 실행 |
| `npm run dev -- --host` | 같은 네트워크의 휴대폰에서도 접속 |
| `npm run build` | 타입 검사 후 `dist/` 생성 |
| `npm run preview` | 빌드 결과 미리보기 (`npm run dev:api` 를 따로 실행해야 함) |

- 개발용 데이터는 `.dev-data/points.db` 에 저장됩니다. 초기화하려면 서버를 끄고 `.dev-data` 폴더를 삭제하세요.
- 개발 DB 와 NAS(PHP) DB 는 비밀번호 해시 방식이 달라 **서로 옮겨 쓸 수 없습니다.**
- `dev-server.mjs` 는 `public/api/index.php` 와 같은 API 를 구현합니다. 한쪽을 수정하면 다른 쪽도 함께 수정하세요.

## Synology 배포 (DS214play, DSM 7.1.1, Web Station)

### 1. 패키지 설치

패키지 센터에서 다음을 설치합니다.

- **Web Station**
- **PHP 7.4** 또는 **PHP 8.0**
- **Apache HTTP Server 2.4** (권장, 아래 ‘DB 파일 보호’ 참고)

### 2. PHP 프로필 설정

Web Station → 스크립트 언어 설정(PHP) → 프로필 생성/편집

- 확장에서 **`pdo_sqlite`** 를 체크합니다. (`sqlite3` 도 함께 체크해도 됩니다.)
- 웹 서비스(포털)의 백엔드 서버를 **Apache HTTP Server 2.4**, PHP 프로필을 위 프로필로 지정합니다.

> 메뉴 이름은 Web Station 버전에 따라 조금 다를 수 있습니다.

### 3. 빌드 및 업로드

PC에서 빌드합니다.

```powershell
npm install
npm run build
```

`dist` 폴더 **안의 내용물 전체**를 File Station 에서 `web/points/` 로 업로드합니다.

```
web/points/
├─ index.html
├─ favicon.svg
├─ assets/
└─ api/
   ├─ .htaccess
   ├─ index.php
   └─ data/
      ├─ .htaccess
      └─ index.php
```

`.htaccess` 처럼 점(.)으로 시작하는 파일도 업로드되었는지 확인하세요.

### 4. 쓰기 권한

PHP 는 `http` 그룹으로 실행되며 `api/data/` 에 DB 를 만듭니다.

File Station → `web/points/api/data` 우클릭 → 속성 → 권한 → 생성 → 사용자/그룹 `http` → **읽기 + 쓰기** 허용
(“이 폴더, 하위 폴더 및 파일에 적용” 선택)

### 5. 접속 확인

1. `http://NAS주소/points/` 에 접속합니다. 첫 요청에서 DB, 테이블, 서명 키, 샘플 규칙이 자동 생성됩니다.
2. `http://NAS주소/points/api/index.php?action=status` → `{"error":"로그인이 필요합니다."}` 가 보이면 PHP 가 정상입니다.
3. **`http://NAS주소/points/api/data/points.db` → 반드시 403(접근 거부) 이어야 합니다.** 파일이 다운로드되면 아래를 따르세요.
4. 관리자로 로그인해 비밀번호를 변경합니다.

### `git pull` 로 업데이트 (선택)

`main` 에 push 하면 GitHub Actions(`.github/workflows/deploy.yml`)가 빌드해 `dist` 내용물을 `deploy` 브랜치에 올립니다.
NAS 에는 git(패키지 센터의 **Git Server**)과 SSH 접속이 필요합니다.

최초 1회, Actions 실행이 성공한 뒤 NAS 에서 설정합니다. 이미 파일을 업로드한 폴더라면 **먼저 백업하세요.**
같은 이름의 파일은 덮어쓰며, DB 와 `secret.php` 는 유지됩니다.

```bash
mkdir -p /volume1/web/points
cd /volume1/web/points
git init --separate-git-dir=/volume1/homes/계정이름/points.git   # 저장소는 웹 폴더 밖에 둡니다
git remote add origin https://github.com/exile8084/Points.git
git fetch origin deploy
git checkout -f -t origin/deploy
```

이후에는 Actions 완료를 확인하고 갱신합니다.

```bash
cd /volume1/web/points
git pull
```

- 비공개 저장소라면 NAS 에 읽기 전용 토큰 또는 배포 키(SSH) 설정이 필요합니다.
- `git clean -x` 는 DB 까지 삭제하므로 실행하지 마세요.
- 쓰기 권한(4단계)과 접속 확인(5단계)은 그대로 적용됩니다.

## DB 파일 보호 (중요)

`.htaccess` 는 **Apache 에서만** 동작합니다. Synology Web Station 의 **Nginx 는 `.htaccess` 를 무시**하므로,
`data/index.php`(폴더 접속 시 403)만으로는 `points.db` 파일 주소를 직접 입력하는 다운로드를 막지 못합니다.

- **권장:** 해당 웹 서비스의 백엔드를 **Apache HTTP Server 2.4** 로 설정합니다.
- Nginx 를 써야 한다면 `/points/api/data/` 경로를 거부하는 설정(`location ^~ /points/api/data/ { deny all; }`)을
  직접 추가해야 합니다. DSM 의 Nginx 설정 파일 수정은 SSH 가 필요하고 DSM 업데이트 때 초기화될 수 있습니다.
- 어떤 방식이든 위 5-3 단계로 확인하세요. 노출이 감지되면 관리자 화면에도 빨간 경고가 표시됩니다.

토큰 서명 키는 DB 가 아닌 `data/secret.php` 에 저장되어, DB 가 노출되어도 로그인 토큰을 위조할 수는 없습니다.
하지만 비밀번호 해시와 모든 기록이 노출되며, 짧은 비밀번호는 해시로부터 쉽게 알아낼 수 있습니다.

**외부 인터넷에 공개한다면** HTTPS 를 사용하고, 길고 추측하기 어려운 비밀번호를 설정하세요.
(로그인 실패 시 응답을 지연시키지만, 시도 횟수 제한은 없습니다.)

## 업데이트와 백업

- **업데이트 (git 사용):** 아래 `git pull` 방식을 설정했다면 NAS 에서 `git pull` 만 하면 됩니다.
- **업데이트 (수동):** 다시 빌드해 `dist` 내용물을 덮어씁니다. **NAS 의 `api/data` 폴더는 삭제하지 마세요.**
  빌드 결과에는 DB 가 없으므로 덮어쓰기만 하면 데이터가 유지됩니다. `assets/` 의 이전 파일은 지워도 됩니다.
- **백업:** `api/data/points.db` 파일을 복사합니다. (점수를 적용하지 않는 시간에 권장)
- 새 버전에 필요한 DB 컬럼은 첫 요청 때 자동으로 추가되며 기존 데이터는 유지됩니다. 업데이트 전에 백업하세요.
- **관리자 비밀번호를 잊은 경우:** `points.db` 와 `secret.php` 를 삭제하면 처음 상태로 초기화됩니다.
  **모든 점수와 기록이 사라지므로** 먼저 백업하세요.

## 문제 해결

| 증상 | 확인할 것 |
| --- | --- |
| “pdo_sqlite 확장이 꺼져 있습니다” | PHP 프로필의 확장 설정 |
| “data 폴더에 쓸 수 없습니다” | 4단계 `http` 권한 |
| “서버 응답을 읽을 수 없습니다” | 포털에 PHP 프로필이 지정되었는지, `api/index.php` 가 업로드되었는지 |
| 로그인해도 다시 로그인 화면 | 브라우저의 쿠키 차단 여부, 같은 주소(도메인)로 접속하는지 |

## API 명세

모든 요청은 `api/index.php?action=...` 형식입니다. POST 는 `Content-Type: application/json` 이 필요합니다.
인증은 HMAC-SHA256 으로 서명한 HttpOnly 쿠키(`SameSite=Strict`)를 사용합니다.

| action | 방식 | 권한 | 본문 / 쿼리 |
| --- | --- | --- | --- |
| `meta` | GET | 누구나 | `{appTitle}` 을 응답 |
| `login` | POST | 누구나 | `{password}` |
| `logout` | POST | 누구나 | `{}` |
| `status` | GET | 로그인 | |
| `logs` | GET | 로그인 | `season`, `before`, `limit`(1~200, 기본 50), `includeUndone=1`(관리자만) — 모두 선택 |
| `apply` | POST | 관리자 | `{ruleId}` |
| `undo` | POST | 관리자 | `{logId}` — 되돌리지 않은 마지막 기록 ID 와 일치해야 함 |
| `next_season` | POST | 관리자 | `{seasonId}` — 진행 중인 회차 ID, 목표 점수 이상 |
| `reset_season` | POST | 관리자 | `{seasonId}` — 진행 중인 회차 ID |
| `update_title` | POST | 관리자 | `{title}` — 1~30자 |
| `update_goal` | POST | 관리자 | `{goal}` — 1~100000 정수 |
| `rule_create` | POST | 관리자 | `{title, delta}` |
| `rule_update` | POST | 관리자 | `{id, title, delta}` |
| `rule_delete` | POST | 관리자 | `{id}` |
| `change_password` | POST | 관리자 | `{target: "member"\|"admin", currentPassword, newPassword}` |

관리자 변경 작업은 최신 `status` 를 응답합니다. 오류는 `{"error": "..."}` 와 HTTP 상태 코드로 돌려줍니다.

## 폴더 구조

```
├─ src/                  React + TypeScript 화면
├─ public/api/           PHP 백엔드 (빌드 시 dist/api 로 복사)
├─ dev-server.mjs        로컬용 API 서버 (node:sqlite)
├─ scripts/dev.mjs       개발 서버 동시 실행
└─ vite.config.ts        /api → 127.0.0.1:3001 프록시
```

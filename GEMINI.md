# Points 포인트 적립 앱 프로젝트 규칙

## 1. 프로젝트 개요 및 환경
- **개요**: 그룹이 회차별 목표 점수를 향해 점수를 모으는 웹 앱 (멤버는 읽기 전용, 관리자는 점수 적용·설정 관리)
- **실행 환경**: Synology DS214play NAS (DSM 7.1.1, Web Station + Apache HTTP Server 2.4 + PHP + PDO_SQLite, 32비트 `i686` 호환성 고려)
- **배포 경로**: `/volume1/web/points`
  - `main` push 시 GitHub Actions가 빌드한 `dist/` 내용물을 `deploy` 브랜치에 반영
  - NAS는 `--separate-git-dir`로 저장소를 웹 폴더 밖에 두고 `deploy` 브랜치를 추적하며, `git pull`로 갱신
  - DB와 `secret.php`가 삭제되므로 NAS에서 `git clean -x` 실행 금지

## 2. 핵심 파일 구성
- `src/`: 화면 (React + TypeScript + Vite + Tailwind CSS)
- `public/api/index.php`: 운영용 API (PHP + SQLite)
- `dev-server.mjs`: 로컬 개발용 API 서버 (Node.js, `node:sqlite`)
- `.github/workflows/deploy.yml`: `main` push 시 자동 빌드 및 `deploy` 브랜치 배포

## 3. 작업 및 위임 규칙
- 한국어로 간결하게 응답한다.
- 명확한 수정 지시가 있기 전에는 코드를 수정하지 않는다.
- **역할 분담**: Gemini는 질문 응답·분석·계획 수립을 담당하고, 코드 수정은 `claude -p` CLI에 위임한다.
  - `--model sonnet` (기본): 단순한 작업 및 판단이 애매한 작업
  - `--model opus`: 구조·로직 변경이 명백히 복잡한 작업에만 사용
- 위임 작업이 끝나면 Gemini가 변경 내용을 검토한 뒤 커밋하고 GitHub에 `push`한다.
- `public/api/index.php`와 `dev-server.mjs`의 API 명세는 항상 동기화한다 (한쪽을 수정하면 다른 쪽도 함께 수정).
- 변경 후에는 `npm run build` 통과를 확인한다.

---

# Git 커밋 메시지 규칙

Git 커밋을 생성할 때는 아래 제목과 설명 형식을 따른다. 성격이 다른 파일·작업(`GEMINI.md`, `CLAUDE.md`, `README.md`, 백엔드, 프론트엔드 등)은 각각 별도 커밋으로 분리한다.

## 커밋 제목
- 형식: `Update <파일명>: <핵심 변경 요약>` (신규 파일 추가 시 `Add <파일명>: ...` 등 작업 성격에 맞게 표기)
- 같은 작업으로 여러 파일을 함께 바꾸면 `<파일명>` 자리에 묶음 이름을 쓴다: 백엔드(`public/api/index.php` + `dev-server.mjs`)는 `api`, 프론트엔드는 `src/`
- 한국어로 핵심 변경 사항을 간결하게 요약한다.
- 예시:
  - `Update api: 되돌린 기록 보존·조회 및 관리자 목표 점수 설정 API 추가`
  - `Update src/: 되돌린 기록 보기 토글 및 목표 점수 설정 UI 추가`
  - `Add .github/workflows/deploy.yml: main 푸시 시 dist/ 자동 빌드 및 deploy 브랜치 배포 워크플로우 추가`

## 커밋 설명
- `- `로 시작하는 항목별 한국어 불릿 리스트로 작성한다.
- 각 항목에는 구체적인 변경 내용(함수명, 옵션, 동작 방식 등)을 포함하고, 명사형 어미(`~ 추가`, `~ 개선`, `~ 변경`, `~ 수정`, `~ 유지`)로 끝낸다.
- 예시:
  - `migrate_database()`와 `migrateDatabase()`에 `logs.undone_at`, `seasons.goal` 컬럼 자동 마이그레이션 추가
  - `undo` 동작을 기록 삭제에서 `undone_at` 마킹 방식으로 변경
  - 관리자 전용 `update_goal` 액션의 목표 점수 범위(1~100000) 검증 추가
  - 360px·375px 모바일 화면에서 가로 넘침이 없는 레이아웃 유지

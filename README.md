# Telegram Bot with User Activity Tracking

사용자 활동을 추적하는 텔레그램 봇입니다. SQLite 또는 Supabase를 데이터베이스로 선택할 수 있으며, 모든 메시지와 상호작용을 기록하고 통계를 제공합니다.

## 기능

- 📊 **사용자 활동 추적**: 모든 메시지와 미디어를 자동으로 기록
- 👤 **사용자 관리**: 사용자 정보 및 활동 이력 저장
- 📈 **통계 제공**: 개인 활동 통계 및 상세 내역 조회
- 💾 **유연한 데이터베이스**: SQLite(로컬) 또는 Supabase(클라우드) 선택 가능
- 🔒 **개인정보 보호**: 필요한 정보만 수집 및 저장
- 🤖 **MCP 지원**: Model Context Protocol을 통한 AI 도구 연동
  - **Supabase MCP Server**: 데이터베이스 작업 및 스키마 관리
  - **Sequential Thinking**: 구조화된 단계별 문제 해결

## 설치 및 설정

### 1. 의존성 설치

```bash
pnpm install
```

### 2. 환경 변수 설정

`.env` 파일을 생성하고 다음 내용을 입력하세요:

#### SQLite 사용 (기본값)

```env
BOT_TOKEN=your_telegram_bot_token_here
DATABASE_PATH=./data/bot.db
NODE_ENV=development
USE_SUPABASE=false
```

#### Supabase 사용

```env
BOT_TOKEN=your_telegram_bot_token_here
NODE_ENV=development
USE_SUPABASE=true

# Supabase Configuration
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# MCP Configuration (선택사항)
SUPABASE_PROJECT_REF=your_supabase_project_ref_here
SUPABASE_ACCESS_TOKEN=your_supabase_personal_access_token_here
DISABLE_THOUGHT_LOGGING=false
```

### 3. Supabase 설정 (Supabase 사용시)

#### 3.1 Supabase 프로젝트 생성

1. [Supabase](https://supabase.com)에서 새 프로젝트 생성
2. Project Settings → API에서 URL과 API 키들 확인
3. SQL Editor에서 `mcp/create-tables.sql` 파일의 내용 실행

#### 3.2 데이터베이스 스키마 생성

```sql
-- mcp/create-tables.sql 파일의 내용을 Supabase SQL Editor에서 실행
-- 또는 MCP 도구를 사용하여 자동 생성
```

### 4. 텔레그램 봇 토큰 생성

1. 텔레그램에서 [@BotFather](https://t.me/botfather)에게 메시지 보내기
2. `/newbot` 명령어로 새 봇 생성
3. 봇 이름과 사용자명 설정
4. 받은 토큰을 `.env` 파일의 `BOT_TOKEN`에 입력

## 사용법

### 개발 모드 실행

```bash
pnpm dev
```

### 파일 변경 감지 모드

```bash
pnpm dev:watch
```

### 프로덕션 빌드 및 실행

```bash
pnpm build
pnpm start
```

## 봇 명령어

| 명령어         | 설명                               |
| -------------- | ---------------------------------- |
| `/start`       | 봇 시작 및 환영 메시지             |
| `/help`        | 도움말 표시                        |
| `/stats`       | 기본 활동 통계 보기                |
| `/mystats`     | 상세한 활동 내역 조회              |
| `/globalstats` | 전체 사용자 통계 (Supabase 사용시) |
| `/ping`        | 봇 응답 상태 확인                  |

## 추적되는 활동

- 텍스트 메시지
- 사진, 비디오, 오디오 등 미디어
- 문서 및 스티커
- 위치, 연락처, 투표
- 명령어 사용 이력

## 프로젝트 구조

```
src/
├── database/                    # 데이터베이스 관련
│   ├── connection.ts           # SQLite 연결 관리
│   ├── supabaseConnection.ts   # Supabase 연결 관리
│   ├── userRepository.ts       # SQLite 사용자 데이터 관리
│   └── supabaseUserRepository.ts # Supabase 사용자 데이터 관리
├── handlers/                   # 봇 핸들러
│   ├── activityTracker.ts      # 활동 추적
│   └── commands.ts             # 명령어 처리
├── types/                      # TypeScript 타입 정의
│   └── index.ts
├── utils/                      # 유틸리티
│   └── config.ts               # 설정 관리
└── index.ts                   # 메인 애플리케이션

mcp/                           # MCP 설정 파일들
├── README.md                  # MCP 상세 설정 가이드
├── setup.sh                   # MCP 설정 스크립트
├── create-tables.sql          # Supabase 테이블 생성 SQL
└── claude-desktop-config.json # Claude Desktop 설정 예시
```

## 데이터베이스 스키마

### SQLite (기본)

- `users` 테이블: 사용자 기본 정보, 첫 방문 및 마지막 활동 시간, 총 메시지 수
- `user_activities` 테이블: 상세 활동 로그, 메시지 유형 및 내용, 타임스탬프, 사용된 명령어

### Supabase (클라우드)

- 동일한 스키마에 추가 기능:
  - 자동 타임스탬프 관리
  - 인덱스 최적화
  - 분석용 뷰 테이블
  - 고급 통계 쿼리

## MCP (Model Context Protocol) 지원

이 프로젝트는 MCP를 통해 AI 클라이언트(Claude Desktop, Cursor, Windsurf)와 연동할 수 있습니다.

### 🚀 빠른 설정

```bash
# MCP 설정 도구 실행
./mcp/setup.sh

# 또는 수동으로 MCP 서버 테스트
pnpm run mcp:supabase
pnpm run mcp:sequential
```

### 📚 지원하는 MCP 서버

1. **Supabase MCP Server**

   - 데이터베이스 작업 및 스키마 관리
   - 안전한 읽기 전용 모드
   - 사용자 관리 및 프로젝트 관리

2. **Sequential Thinking MCP**
   - 복잡한 문제를 단계별로 분해
   - 구조화된 사고 과정 지원
   - AI가 체계적으로 문제 해결

### 🔧 설정 방법

자세한 MCP 설정 방법은 [`mcp/README.md`](./mcp/README.md)를 참조하세요.

## 보안 및 개인정보

- 모든 데이터는 안전하게 저장됩니다 (로컬 SQLite 또는 Supabase)
- 메시지 텍스트만 저장 (미디어 파일은 저장하지 않음)
- 사용자 ID, 이름, 메시지 유형 등 필수 정보만 수집
- Supabase 사용시 추가 보안 기능 (RLS, 암호화 등)
- 데이터는 통계 목적으로만 사용

## 기술 스택

- **TypeScript**: 타입 안전성
- **Telegraf**: 텔레그램 봇 프레임워크
- **MCP**: Model Context Protocol 지원
- **SQLite3**: 경량 로컬 데이터베이스
- **Supabase**: 클라우드 PostgreSQL 데이터베이스
- **Node.js**: 런타임 환경
- **pnpm**: 패키지 매니저

## 라이센스

MIT License

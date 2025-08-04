# MCP (Model Context Protocol) 설정

이 디렉토리는 Telegram Bot 프로젝트에서 MCP를 사용하기 위한 설정 파일들을 포함합니다.

## 🔧 지원하는 MCP 서버

### 1. Supabase MCP Server

Supabase 데이터베이스와 상호작용할 수 있는 MCP 서버입니다.

**기능:**

- 테이블 조회 및 관리
- SQL 쿼리 실행
- 데이터베이스 스키마 확인
- 사용자 및 프로젝트 관리

**필요한 환경 변수:**

```bash
SUPABASE_PROJECT_REF=your_project_ref_here
SUPABASE_ACCESS_TOKEN=your_personal_access_token_here
```

### 2. Sequential Thinking MCP

복잡한 문제를 단계별로 분해하여 해결하는 MCP 서버입니다.

**기능:**

- 구조화된 사고 과정
- 단계별 문제 해결
- 체계적인 분석

**선택적 환경 변수:**

```bash
DISABLE_THOUGHT_LOGGING=false
```

## 🚀 빠른 시작

### 1. 환경 변수 설정

`.env` 파일에 MCP 관련 설정을 추가하세요:

```bash
# MCP Configuration
SUPABASE_PROJECT_REF=your_supabase_project_ref_here
SUPABASE_ACCESS_TOKEN=your_supabase_personal_access_token_here
DISABLE_THOUGHT_LOGGING=false
```

### 2. 설정 스크립트 실행

```bash
# 실행 권한 부여
chmod +x mcp/setup.sh

# 설정 스크립트 실행
./mcp/setup.sh
```

### 3. 수동 테스트

```bash
# Supabase MCP Server 테스트
pnpm run mcp:supabase

# Sequential Thinking MCP 테스트
pnpm run mcp:sequential
```

## 📱 Claude Desktop 설정

Claude Desktop에서 이 MCP 서버들을 사용하려면 설정 파일을 업데이트해야 합니다.

### macOS 설정 위치

```
~/Library/Application Support/Claude/claude_desktop_config.json
```

### Windows 설정 위치

```
%APPDATA%\Claude\claude_desktop_config.json
```

### 설정 예시

```json
{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": ["-y", "@supabase/mcp-server-supabase"],
      "env": {
        "SUPABASE_PROJECT_REF": "your_project_ref_here",
        "SUPABASE_ACCESS_TOKEN": "your_access_token_here"
      }
    },
    "sequential-thinking": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-sequential-thinking"],
      "env": {
        "DISABLE_THOUGHT_LOGGING": "false"
      }
    }
  }
}
```

## 🔐 보안 고려사항

### Supabase 액세스 토큰

- Personal Access Token은 매우 민감한 정보입니다
- `.env` 파일을 절대 git에 커밋하지 마세요
- 필요한 권한만 부여된 토큰을 사용하세요

### 프로젝트 참조

- Supabase 프로젝트 설정 페이지에서 찾을 수 있습니다
- URL 형식: `https://supabase.com/dashboard/project/YOUR_PROJECT_REF`

## 📚 사용 예시

### Supabase MCP로 데이터 조회

Claude Desktop에서:

```
텔레그램 봇의 사용자 테이블에서 최근 10명의 사용자를 조회해줘
```

### Sequential Thinking으로 문제 해결

```
복잡한 데이터베이스 쿼리 최적화 방법을 단계별로 분석해줘
```

## 🛠 문제 해결

### MCP 서버가 시작되지 않는 경우

1. **환경 변수 확인**

   ```bash
   echo $SUPABASE_PROJECT_REF
   echo $SUPABASE_ACCESS_TOKEN
   ```

2. **의존성 확인**

   ```bash
   pnpm install
   ```

3. **수동 테스트**
   ```bash
   npx -y @supabase/mcp-server-supabase --version
   npx -y @modelcontextprotocol/server-sequential-thinking --version
   ```

### Claude Desktop 연결 문제

1. **설정 파일 위치 확인**
2. **JSON 형식 검증**
3. **Claude Desktop 재시작**

## 📖 추가 자료

- [MCP 공식 문서](https://modelcontextprotocol.io/)
- [Supabase MCP Server](https://github.com/supabase/mcp-server-supabase)
- [Sequential Thinking MCP](https://github.com/modelcontextprotocol/servers/tree/main/src/sequential-thinking)
- [Claude Desktop MCP 설정](https://claude.ai/docs/mcp)

## 🤝 기여

MCP 관련 개선사항이나 새로운 서버 추가에 대한 제안은 언제든 환영합니다!

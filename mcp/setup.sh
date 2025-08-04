#!/bin/bash

# MCP Setup Script for Telegram Bot
# This script helps set up MCP (Model Context Protocol) servers

echo "🚀 MCP (Model Context Protocol) Setup"
echo "======================================"

# Check if pnpm is installed
if ! command -v pnpm &> /dev/null; then
    echo "❌ pnpm이 설치되지 않았습니다. pnpm을 먼저 설치해주세요."
    exit 1
fi

echo "✅ pnpm이 설치되어 있습니다."

# Test Supabase MCP Server
echo ""
echo "📊 Supabase MCP Server 테스트..."
if [ -z "$SUPABASE_PROJECT_REF" ] || [ -z "$SUPABASE_ACCESS_TOKEN" ]; then
    echo "⚠️  SUPABASE_PROJECT_REF 또는 SUPABASE_ACCESS_TOKEN 환경 변수가 설정되지 않았습니다."
    echo "   .env 파일에 다음 값들을 설정하세요:"
    echo "   SUPABASE_PROJECT_REF=your_project_ref_here"
    echo "   SUPABASE_ACCESS_TOKEN=your_access_token_here"
else
    echo "✅ Supabase MCP 환경 변수가 설정되어 있습니다."
    echo "🔄 Supabase MCP Server 테스트 실행..."
    pnpm run mcp:supabase --version || echo "⚠️  Supabase MCP Server 실행에 문제가 있을 수 있습니다."
fi

# Test Sequential Thinking MCP
echo ""
echo "🧠 Sequential Thinking MCP Server 테스트..."
echo "🔄 Sequential Thinking MCP Server 테스트 실행..."
pnpm run mcp:sequential --version || echo "⚠️  Sequential Thinking MCP Server 실행에 문제가 있을 수 있습니다."

echo ""
echo "📋 MCP 서버 설정 완료!"
echo ""
echo "다음 단계:"
echo "1. Claude Desktop 또는 Cursor에서 MCP 설정 파일을 업데이트하세요"
echo "2. mcp/claude-desktop-config.json 파일을 참조하세요"
echo "3. 봇을 시작하려면: pnpm dev"
echo ""
echo "🔗 유용한 링크:"
echo "• MCP 문서: https://modelcontextprotocol.io/"
echo "• Supabase MCP: https://github.com/supabase/mcp-server-supabase"
echo "• Sequential Thinking: https://github.com/modelcontextprotocol/servers/tree/main/src/sequential-thinking" 
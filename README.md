# My MCP Server

Next.js + [mcp-handler](https://github.com/vercel-labs/mcp-handler) 기반의 HTTP(Streamable HTTP) MCP 서버입니다. Vercel에 그대로 배포할 수 있습니다.

## 📁 프로젝트 구조

```
app/
  mcp/route.ts      # MCP 엔드포인트 (/mcp) — 요청 헤더에서 Cloudflare 자격증명 읽기
  layout.tsx        # 안내 페이지 레이아웃
  page.tsx          # 안내 페이지 (/)
lib/
  mcp-server.ts     # 도구·프롬프트 등록 (registerAll)
.env.example        # 서버 환경변수 예시
mcp.json.example    # MCP 클라이언트 설정 예시
```

## 🛠️ 제공 기능

| 종류 | 이름 | 설명 |
|---|---|---|
| 도구 | `greet` | 이름·언어로 인사말 반환 |
| 도구 | `calc` | 사칙연산 |
| 도구 | `geo_code` | 도시 이름 → 위도·경도 (Open-Meteo / Nominatim) |
| 도구 | `get_weather` | 좌표 → 현재 날씨 (Open-Meteo) |
| 도구 | `generate_image` | 텍스트 → 이미지 (Cloudflare Workers AI · FLUX.1 schnell) |
| 프롬프트 | `code_review` | 정형화된 코드 리뷰 요청 |

## 🚀 로컬 실행

```bash
npm install
cp .env.example .env   # generate_image를 쓰려면 Cloudflare 값 입력
npm run dev            # http://localhost:3000/mcp
```

MCP Inspector로 테스트:

```bash
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP, URL: http://localhost:3000/mcp
```

## 🔑 이미지 생성 자격증명 (Cloudflare)

`generate_image`는 다음 순서로 자격증명을 찾습니다.

1. **요청 헤더** — `x-cf-account-id`, `x-cf-api-token` (클라이언트가 자기 키를 직접 전달)
2. **서버 환경변수** — `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`

> Vercel 파일시스템은 읽기 전용이므로 이미지는 파일로 저장하지 않고 응답에 base64로 바로 담아 반환합니다.

## 🔧 MCP 클라이언트 연결

`mcp.json.example`을 참고해 `.mcp.json`(Claude Code) 또는 `.cursor/mcp.json`(Cursor)을 만드세요.
이 파일들은 자격증명이 들어갈 수 있으므로 `.gitignore`로 git에서 제외되어 있습니다.

```json
{
    "mcpServers": {
        "my-mcp-server": {
            "type": "http",
            "url": "https://<your-app>.vercel.app/mcp",
            "headers": {
                "x-cf-account-id": "YOUR_CLOUDFLARE_ACCOUNT_ID",
                "x-cf-api-token": "YOUR_CLOUDFLARE_API_TOKEN"
            }
        }
    }
}
```

## ☁️ Vercel 배포

1. 이 레포를 Vercel에서 Import (프레임워크: Next.js 자동 인식)
2. (선택) Project Settings → Environment Variables에 `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` 등록 — 헤더를 보내지 않는 클라이언트용
3. 배포 후 엔드포인트: `https://<your-app>.vercel.app/mcp`

## 🔗 참고 자료

- [Deploy MCP servers to Vercel](https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel)
- [vercel-labs/mcp-handler](https://github.com/vercel-labs/mcp-handler)
- [Model Context Protocol](https://modelcontextprotocol.io)

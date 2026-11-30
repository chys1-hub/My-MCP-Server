import { createMcpHandler } from 'mcp-handler'
import { registerAll } from '@/lib/mcp-server'

// 요청마다 헤더에서 Cloudflare 자격증명을 읽어 MCP 핸들러를 생성
const handler = (req: Request) => {
    const creds = {
        accountId: req.headers.get('x-cf-account-id') ?? undefined,
        apiToken: req.headers.get('x-cf-api-token') ?? undefined
    }
    return createMcpHandler(server => registerAll(server, creds), {
        serverInfo: { name: 'my-mcp-server', version: '1.0.0' }
    })(req)
}

export { handler as GET, handler as POST, handler as DELETE }

// 이미지 생성 등 오래 걸리는 요청을 위해 Vercel 함수 최대 실행 시간 확장
export const maxDuration = 60

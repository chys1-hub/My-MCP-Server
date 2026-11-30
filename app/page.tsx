export default function Home() {
    return (
        <main>
            <h1>My MCP Server</h1>
            <p>
                MCP 엔드포인트: <code>/mcp</code> (Streamable HTTP)
            </p>
            <h2>도구</h2>
            <ul>
                <li>greet, calc, geo_code, get_weather, generate_image</li>
                <li>프롬프트: code_review</li>
            </ul>
            <h2>이미지 생성용 Cloudflare 자격증명</h2>
            <p>
                요청 헤더 <code>x-cf-account-id</code>, <code>x-cf-api-token</code> 으로 전달합니다.
                헤더가 없으면 서버 환경변수 <code>CLOUDFLARE_ACCOUNT_ID</code>, <code>CLOUDFLARE_API_TOKEN</code> 을 사용합니다.
            </p>
        </main>
    )
}

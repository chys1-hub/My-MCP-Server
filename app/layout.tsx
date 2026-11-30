export const metadata = {
    title: 'My MCP Server',
    description: 'Vercel에 배포되는 HTTP MCP 서버'
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="ko">
            <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 720, margin: '40px auto', padding: '0 16px' }}>
                {children}
            </body>
        </html>
    )
}

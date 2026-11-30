import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

/** 요청 헤더로 전달된 Cloudflare 자격증명 (없으면 서버 환경변수 사용) */
export type CloudflareCredentials = {
    accountId?: string
    apiToken?: string
}

const FLUX_MODEL = '@cf/black-forest-labs/flux-1-schnell'

/** MCP 서버에 모든 도구·프롬프트를 등록합니다. (요청마다 호출됨) */
export function registerAll(server: McpServer, creds: CloudflareCredentials = {}) {
    server.registerTool(
        'greet',
        {
            description: '이름과 언어를 입력하면 인사말을 반환합니다.',
            inputSchema: z.object({
                name: z.string().describe('인사할 사람의 이름'),
                language: z
                    .enum(['ko', 'en'])
                    .optional()
                    .default('en')
                    .describe('인사 언어 (기본값: en)')
            }),
            outputSchema: z.object({
                content: z
                    .array(
                        z.object({
                            type: z.literal('text'),
                            text: z.string().describe('인사말')
                        })
                    )
                    .describe('인사말')
            })
        },
        async ({ name, language }) => {
            const greeting =
                language === 'ko'
                    ? `안녕하세요, ${name}님!`
                    : `Hey there, ${name}! 👋 Nice to meet you!`

            return {
                content: [
                    {
                        type: 'text' as const,
                        text: greeting
                    }
                ],
                structuredContent: {
                    content: [
                        {
                            type: 'text' as const,
                            text: greeting
                        }
                    ]
                }
            }
        }
    )

    server.registerTool(
        'calc',
        {
            description:
                '두 개의 숫자와 연산자(+, -, *, /)를 입력하면 사칙연산 결과를 반환합니다.',
            inputSchema: z.object({
                a: z.number().describe('첫 번째 숫자'),
                b: z.number().describe('두 번째 숫자'),
                operator: z
                    .enum(['+', '-', '*', '/'])
                    .describe('연산자 (+, -, *, /)')
            }),
            outputSchema: z.object({
                a: z.number().describe('첫 번째 숫자'),
                b: z.number().describe('두 번째 숫자'),
                operator: z.enum(['+', '-', '*', '/']).describe('연산자'),
                result: z.number().describe('계산 결과')
            })
        },
        async ({ a, b, operator }) => {
            if (operator === '/' && b === 0) {
                return {
                    content: [
                        {
                            type: 'text' as const,
                            text: '오류: 0으로 나눌 수 없습니다.'
                        }
                    ],
                    isError: true
                }
            }

            let result: number
            switch (operator) {
                case '+':
                    result = a + b
                    break
                case '-':
                    result = a - b
                    break
                case '*':
                    result = a * b
                    break
                case '/':
                    result = a / b
                    break
            }

            return {
                content: [
                    {
                        type: 'text' as const,
                        text: `${a} ${operator} ${b} = ${result}`
                    }
                ],
                structuredContent: { a, b, operator, result }
            }
        }
    )

    // ───────────── 날씨 도구 (Open-Meteo, API 키 불필요) ─────────────

    const errorResult = (message: string) => ({
        content: [{ type: 'text' as const, text: `오류: ${message}` }],
        isError: true
    })

    server.registerTool(
        'geo_code',
        {
            description:
                '도시 이름을 입력하면 해당 도시의 위도와 경도 좌표를 반환합니다. (한글·영문 모두 가능)',
            inputSchema: z.object({
                city: z.string().min(1).describe('도시 이름 (예: 서울, Seoul, Tokyo)')
            }),
            outputSchema: z.object({
                name: z.string().describe('검색된 도시 이름'),
                country: z.string().describe('국가'),
                latitude: z.number().describe('위도'),
                longitude: z.number().describe('경도')
            })
        },
        async ({ city }) => {
            try {
                // 1차: Open-Meteo (영문 도시명 검색에 강함)
                const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
                url.searchParams.set('name', city)
                url.searchParams.set('count', '1')
                url.searchParams.set('language', 'ko')
                url.searchParams.set('format', 'json')

                const res = await fetch(url)
                if (!res.ok) return errorResult(`지오코딩 API 응답 오류 (HTTP ${res.status})`)

                const data = (await res.json()) as {
                    results?: {
                        name: string
                        country?: string
                        latitude: number
                        longitude: number
                    }[]
                }
                let result: { name: string; country: string; latitude: number; longitude: number } | undefined
                const place = data.results?.[0]
                if (place) {
                    result = {
                        name: place.name,
                        country: place.country ?? '',
                        latitude: place.latitude,
                        longitude: place.longitude
                    }
                } else {
                    // 2차: OpenStreetMap Nominatim (한글 도시명 검색 지원)
                    const osmUrl = new URL('https://nominatim.openstreetmap.org/search')
                    osmUrl.searchParams.set('q', city)
                    osmUrl.searchParams.set('format', 'jsonv2')
                    osmUrl.searchParams.set('limit', '1')
                    osmUrl.searchParams.set('addressdetails', '1')
                    osmUrl.searchParams.set('accept-language', 'ko')

                    const osmRes = await fetch(osmUrl, {
                        headers: { 'User-Agent': 'mcp-weather-tool/1.0' }
                    })
                    if (!osmRes.ok) return errorResult(`지오코딩 API 응답 오류 (HTTP ${osmRes.status})`)

                    const osm = (await osmRes.json()) as {
                        name: string
                        lat: string
                        lon: string
                        address?: { country?: string }
                    }[]
                    const p = osm[0]
                    if (p) {
                        result = {
                            name: p.name,
                            country: p.address?.country ?? '',
                            latitude: Number(p.lat),
                            longitude: Number(p.lon)
                        }
                    }
                }
                if (!result) return errorResult(`'${city}' 도시를 찾을 수 없습니다.`)

                return {
                    content: [
                        {
                            type: 'text' as const,
                            text: `${result.name} (${result.country}): 위도 ${result.latitude}, 경도 ${result.longitude}`
                        }
                    ],
                    structuredContent: result
                }
            } catch (e) {
                return errorResult(`지오코딩 요청 실패 - ${(e as Error).message}`)
            }
        }
    )

    // WMO 날씨 코드 → 한글 설명
    const WEATHER_CODES: Record<number, string> = {
        0: '맑음',
        1: '대체로 맑음',
        2: '부분적으로 흐림',
        3: '흐림',
        45: '안개',
        48: '서리 안개',
        51: '약한 이슬비',
        53: '이슬비',
        55: '강한 이슬비',
        56: '약한 어는 이슬비',
        57: '강한 어는 이슬비',
        61: '약한 비',
        63: '비',
        65: '강한 비',
        66: '약한 어는 비',
        67: '강한 어는 비',
        71: '약한 눈',
        73: '눈',
        75: '강한 눈',
        77: '싸락눈',
        80: '약한 소나기',
        81: '소나기',
        82: '강한 소나기',
        85: '약한 눈 소나기',
        86: '강한 눈 소나기',
        95: '뇌우',
        96: '우박을 동반한 뇌우',
        99: '강한 우박을 동반한 뇌우'
    }

    server.registerTool(
        'get_weather',
        {
            description:
                '위도와 경도 좌표를 입력하면 해당 위치의 현재 날씨(기온, 체감온도, 습도, 강수량, 풍속, 날씨 상태)를 반환합니다.',
            inputSchema: z.object({
                latitude: z.number().min(-90).max(90).describe('위도 (-90 ~ 90)'),
                longitude: z.number().min(-180).max(180).describe('경도 (-180 ~ 180)')
            }),
            outputSchema: z.object({
                latitude: z.number().describe('위도'),
                longitude: z.number().describe('경도'),
                time: z.string().describe('관측 시각 (현지 시간)'),
                temperature: z.number().describe('기온 (°C)'),
                apparentTemperature: z.number().describe('체감 온도 (°C)'),
                humidity: z.number().describe('상대 습도 (%)'),
                precipitation: z.number().describe('강수량 (mm)'),
                windSpeed: z.number().describe('풍속 (km/h)'),
                weatherCode: z.number().describe('WMO 날씨 코드'),
                weather: z.string().describe('날씨 상태')
            })
        },
        async ({ latitude, longitude }) => {
            try {
                const url = new URL('https://api.open-meteo.com/v1/forecast')
                url.searchParams.set('latitude', String(latitude))
                url.searchParams.set('longitude', String(longitude))
                url.searchParams.set(
                    'current',
                    'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,weather_code'
                )
                url.searchParams.set('timezone', 'auto')

                const res = await fetch(url)
                if (!res.ok) return errorResult(`날씨 API 응답 오류 (HTTP ${res.status})`)

                const data = (await res.json()) as {
                    current?: {
                        time: string
                        temperature_2m: number
                        apparent_temperature: number
                        relative_humidity_2m: number
                        precipitation: number
                        wind_speed_10m: number
                        weather_code: number
                    }
                }
                const c = data.current
                if (!c) return errorResult('날씨 데이터를 받지 못했습니다.')

                const result = {
                    latitude,
                    longitude,
                    time: c.time,
                    temperature: c.temperature_2m,
                    apparentTemperature: c.apparent_temperature,
                    humidity: c.relative_humidity_2m,
                    precipitation: c.precipitation,
                    windSpeed: c.wind_speed_10m,
                    weatherCode: c.weather_code,
                    weather: WEATHER_CODES[c.weather_code] ?? `알 수 없음(코드 ${c.weather_code})`
                }
                return {
                    content: [
                        {
                            type: 'text' as const,
                            text:
                                `[${result.time}] ${result.weather}, 기온 ${result.temperature}°C ` +
                                `(체감 ${result.apparentTemperature}°C), 습도 ${result.humidity}%, ` +
                                `강수량 ${result.precipitation}mm, 풍속 ${result.windSpeed}km/h`
                        }
                    ],
                    structuredContent: result
                }
            } catch (e) {
                return errorResult(`날씨 요청 실패 - ${(e as Error).message}`)
            }
        }
    )

    // ───────────── 프롬프트: 코드 리뷰 ─────────────

    server.registerPrompt(
        'code_review',
        {
            title: '코드 리뷰',
            description: '코드를 입력하면 정형화된 형식으로 코드 리뷰를 요청하는 프롬프트를 생성합니다.',
            argsSchema: z.object({
                code: z.string().describe('리뷰할 코드'),
                language: z
                    .string()
                    .optional()
                    .describe('프로그래밍 언어 (예: TypeScript, Python). 생략 시 자동 판단')
            })
        },
        ({ code, language }) => {
            const lang = language?.trim() || '자동 판단'
            const fence = language?.trim().toLowerCase() ?? ''

            return {
                description: '정형화된 코드 리뷰 요청',
                messages: [
                    {
                        role: 'user' as const,
                        content: {
                            type: 'text' as const,
                            text: `당신은 경험 많은 시니어 소프트웨어 엔지니어입니다.
    아래 코드를 리뷰하고, 반드시 다음 형식에 맞춰 한국어로 답변해 주세요.

    - 언어: ${lang}

    \`\`\`${fence}
    ${code}
    \`\`\`

    ## 1. 요약
    - 코드가 하는 일을 2~3문장으로 설명
    - 전체 품질 점수: X / 10

    ## 2. 버그 및 오류
    | 심각도(높음/중간/낮음) | 위치(줄/함수) | 문제 | 수정 방법 |
    |---|---|---|---|

    ## 3. 보안
    - 입력 검증, 인젝션, 민감정보 노출 등 보안 문제 (없으면 "없음")

    ## 4. 성능
    - 불필요한 연산, 비효율적인 자료구조·반복 등 (없으면 "없음")

    ## 5. 가독성 및 유지보수성
    - 이름 짓기, 함수 길이, 중복 코드, 주석 등

    ## 6. 개선된 코드
    - 위 지적 사항을 반영한 수정 코드

    ## 7. 잘한 점
    - 유지해야 할 좋은 부분`
                        }
                    }
                ]
            }
        }
    )

    // ───────────── 이미지 생성 도구 (Cloudflare Workers AI · FLUX.1 schnell) ─────────────

    server.registerTool(
        'generate_image',
        {
            description:
                '텍스트 프롬프트로 이미지를 생성합니다. (Cloudflare Workers AI의 FLUX.1 schnell 모델 사용) 영문 프롬프트가 가장 잘 동작합니다.',
            inputSchema: z.object({
                prompt: z
                    .string()
                    .min(1)
                    .max(2048)
                    .describe('생성할 이미지에 대한 설명 (1~2048자, 영문 권장)'),
                steps: z
                    .number()
                    .int()
                    .min(1)
                    .max(8)
                    .optional()
                    .describe('생성 단계 수 (1~8, 기본값 4). 높을수록 품질↑ 속도↓')
            })
        },
        async ({ prompt, steps }) => {
            // 우선순위: 요청 헤더(x-cf-account-id / x-cf-api-token) → 서버 환경변수
            const accountId = (creds.accountId || process.env.CLOUDFLARE_ACCOUNT_ID)?.trim()
            const apiToken = (creds.apiToken || process.env.CLOUDFLARE_API_TOKEN)?.trim()
            if (!accountId || !apiToken) {
                return errorResult(
                    'Cloudflare 자격증명이 없습니다. 요청 헤더 x-cf-account-id / x-cf-api-token 을 보내거나, 서버 환경변수 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN 을 설정해 주세요.'
                )
            }
            if (!/^[0-9a-fA-F]{32}$/.test(accountId)) {
                return errorResult(
                    'Cloudflare Account ID 형식이 올바르지 않습니다. (32자리 영문·숫자여야 함)'
                )
            }
            if (!/^[\x21-\x7E]+$/.test(apiToken)) {
                return errorResult(
                    'Cloudflare API 토큰 형식이 올바르지 않습니다. (영문·숫자·기호만 가능)'
                )
            }

            try {
                const res = await fetch(
                    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${FLUX_MODEL}`,
                    {
                        method: 'POST',
                        headers: {
                            Authorization: `Bearer ${apiToken}`,
                            'Content-Type': 'application/json'
                        },
                        // 참고: 이 API는 seed 파라미터를 허용하지 않음 (보내면 5006 Bad input 오류)
                        body: JSON.stringify({
                            prompt,
                            ...(steps !== undefined && { steps })
                        })
                    }
                )

                const data = (await res.json().catch(() => null)) as {
                    success?: boolean
                    result?: { image?: string }
                    errors?: { code?: number; message?: string }[]
                } | null

                if (!res.ok || !data?.success || !data.result?.image) {
                    const detail =
                        data?.errors?.map(e => `${e.code ?? ''} ${e.message ?? ''}`.trim()).join('; ') ||
                        `HTTP ${res.status}`
                    const hint =
                        res.status === 401 || res.status === 403
                            ? ' → API 토큰 또는 Account ID를 확인하세요. (Workers AI 권한 필요)'
                            : res.status === 429
                              ? ' → 사용 한도를 초과했습니다. 잠시 후 다시 시도하세요.'
                              : ''
                    return errorResult(`이미지 생성 실패 - ${detail}${hint}`)
                }

                // Vercel 파일시스템은 읽기 전용이므로 파일로 저장하지 않고 이미지를 바로 반환
                return {
                    content: [
                        { type: 'image' as const, data: data.result.image, mimeType: 'image/jpeg' },
                        { type: 'text' as const, text: `이미지를 생성했습니다.\n- 프롬프트: ${prompt}` }
                    ]
                }
            } catch (e) {
                return errorResult(`이미지 생성 요청 실패 - ${(e as Error).message}`)
            }
        }
    )
}

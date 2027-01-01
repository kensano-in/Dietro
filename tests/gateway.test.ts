import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { parseModelReply } from '../api/ai-parse.ts'

const item = { name: 'Roti', quantity: 2, unit: 'roti', gramsEstimate: 80, calories: 220, proteinG: 6, carbsG: 40, fatG: 3, fiberG: 4, confidence: 'high' }
const ok = () => new Response(JSON.stringify({ choices: [{ message: { content: '```json\n' + JSON.stringify({ items: [item] }) + '\n```' } }] }))
let ip = 0
const post = (body: object, headers: Record<string, string> = {}) =>
  handler(new Request('https://app.test/api/ai-parse', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://app.test', 'x-real-ip': `10.0.0.${ip++}`, ...headers },
    body: JSON.stringify(body),
  }))
const text = { mode: 'text', input: '2 roti', mealType: 'lunch' }
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  for (const k of ['GEMINI_API_KEY', 'NVIDIA_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY', 'APP_ACCESS_CODE', 'ALLOWED_ORIGINS']) vi.stubEnv(k, '')
})
afterEach(() => { fetchMock.mockReset(); vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('gateway', () => {
  it('rejects foreign origins', async () => {
    expect((await post(text, { origin: 'https://evil.test' })).status).toBe(403)
  })
  it('allows reverse-proxied same-origin requests via x-forwarded-host', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'k')
    fetchMock.mockResolvedValueOnce(ok())
    const res = await post(text, {
      origin: 'https://preview.run.app',
      'x-forwarded-host': 'preview.run.app, proxy.internal',
    })
    expect(res.status).toBe(200)
  })
  it('rejects unknown providers, extra fields and remote image URLs', async () => {
    expect((await post({ ...text, provider: 'http://169.254.169.254' })).status).toBe(400)
    expect((await post({ ...text, url: 'https://evil.test' })).status).toBe(400)
    expect((await post({ ...text, mode: 'image', input: 'https://evil.test/x.jpg' })).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('fails over to the next configured provider', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret'); vi.stubEnv('GROQ_API_KEY', 'groq-secret')
    fetchMock.mockResolvedValueOnce(new Response('quota', { status: 429 })).mockResolvedValueOnce(ok())
    const res = await post(text)
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.provider).toBe('groq')
    expect(JSON.stringify(body)).not.toContain('secret')
  })
  it('ignores models outside the allowlist', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'k')
    fetchMock.mockResolvedValueOnce(ok())
    await post({ ...text, model: 'expensive-model' })
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string).model).toBe('gemini-3.5-flash-lite')
  })
  it('sends a user key only to the chosen provider, without failover', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'server-key')
    fetchMock.mockResolvedValue(new Response('no', { status: 401 }))
    const res = await post({ ...text, provider: 'groq' }, { 'x-user-ai-key': 'user-key-123456' })
    expect(res.status).toBe(502)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(await res.text()).not.toContain('user-key')
  })
  it('requires the access code for server keys only', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'k'); vi.stubEnv('APP_ACCESS_CODE', 'open-sesame')
    fetchMock.mockImplementation(async () => ok())
    expect((await post(text)).status).toBe(401)
    expect((await post(text, { 'x-app-code': 'open-sesame' })).status).toBe(200)
    expect((await post(text, { 'x-user-ai-key': 'user-key-123456' })).status).toBe(200)
  })
  it('rate limits a single address', async () => {
    let last = 0
    for (let i = 0; i < 31; i++) last = (await post(text, { 'x-real-ip': '9.9.9.9' })).status
    expect(last).toBe(429)
  })
  it('transcribes audio through Groq', async () => {
    vi.stubEnv('GROQ_API_KEY', 'k')
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ text: ' two eggs ' })))
    const res = await post({ mode: 'audio', input: 'data:audio/webm;base64,AAAA', mealType: 'lunch' })
    expect(await res.json()).toEqual({ transcript: 'two eggs' })
    expect((fetchMock.mock.calls[0]![1]!.body as FormData).get('model')).toBe('whisper-large-v3')
  })
  it('strictly validates model output', () => {
    expect(parseModelReply('<think>{}</think>{"items":[],"notes":null}')).toEqual({ items: [] })
    expect(() => parseModelReply(JSON.stringify({ items: [{ ...item, calories: null }] }))).toThrow()
    expect(() => parseModelReply(JSON.stringify({ items: [{ ...item, extra: 1 }] }))).toThrow()
  })
})

describe('fallback', () => {
  it('tries the other model when the first one times out, even with a user key', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('t'), { name: 'TimeoutError' })).mockResolvedValueOnce(ok())
    const res = await post(text, { 'x-user-ai-key': 'user-key-123456' })
    expect((await res.json()).model).toBe('gemini-3.5-flash')
  })
  it('explains a network failure in plain words', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'k')
    fetchMock.mockRejectedValue(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }))
    const res = await post(text)
    expect((await res.json()).error).toContain('couldn’t reach Google Gemini (ENOTFOUND)')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

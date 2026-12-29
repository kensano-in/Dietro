import { z } from 'zod'
import { AiResultSchema, ItemSchema, type Meal } from '../../shared/schema.ts'
import { PROVIDERS, type ProviderId } from '../../shared/providers.ts'
import type { AiSettings } from './db.ts'

export interface AiCall {
  mode: 'text' | 'image' | 'label_ocr' | 'audio' | 'coach'
  input: string
  mealType: Meal
  ai: AiSettings
  /** Held in React memory only. Never persisted. */
  userKey?: string
  signal?: AbortSignal
}

async function post({ mode, input, mealType, ai, userKey, signal }: AiCall): Promise<unknown> {
  if (!navigator.onLine) throw new Error('You’re offline. Use the Manual tab; AI needs a connection.')
  const spec = PROVIDERS[ai.provider]
  const textLike = mode === 'text' || mode === 'coach'
  const chosen = textLike ? ai.textModel : ai.visionModel
  const allowed = textLike ? spec.textModels : spec.visionModels
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (userKey) headers['x-user-ai-key'] = userKey
  if (ai.accessCode) headers['x-app-code'] = ai.accessCode
  const res = await fetch('/api/ai-parse', {
    method: 'POST', headers, signal,
    body: JSON.stringify({
      mode, input, mealType, provider: ai.provider,
      model: mode !== 'audio' && allowed.includes(chosen) ? chosen : undefined,
    }),
  })
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const message = z.object({ error: z.string() }).safeParse(body)
    throw new Error(message.success ? message.data.error : `Request failed (${res.status}).`)
  }
  return body
}

const Reply = z.object({
  items: z.array(ItemSchema),
  notes: AiResultSchema.shape.notes,
  provider: z.string(),
  model: z.string(),
})

export async function parseFood(call: AiCall) {
  const reply = Reply.parse(await post(call))
  return { ...reply, providerLabel: PROVIDERS[reply.provider as ProviderId]?.label ?? reply.provider }
}

export async function transcribe(call: Omit<AiCall, 'mode'>) {
  return z.object({ transcript: z.string() }).parse(await post({ ...call, mode: 'audio' })).transcript
}

export async function askCoach(call: Omit<AiCall, 'mode'>) {
  return z.object({ answer: z.string(), meal: z.string().optional() }).parse(await post({ ...call, mode: 'coach' }))
}

import { z } from 'zod'
import { PROVIDER_IDS } from './providers.ts'

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks', 'late_night'] as const
export type Meal = (typeof MEALS)[number]

/** Models sometimes send "12" for 12. Accept numeric strings, but never turn null/"" into 0. */
const num = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v),
    z.number().finite().min(0).max(max),
  )

export const ItemSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  quantity: num(10_000).refine((n) => n > 0, 'quantity must be positive'),
  unit: z.string().trim().min(1).max(24),
  gramsEstimate: num(10_000),
  calories: num(10_000),
  proteinG: num(1_000),
  carbsG: num(2_000),
  fatG: num(1_000),
  fiberG: num(500),
  confidence: z.enum(['high', 'medium', 'estimated']),
})
export type AiItem = z.infer<typeof ItemSchema>

export const AiResultSchema = z.strictObject({
  items: z.array(ItemSchema).max(30),
  notes: z.string().max(600).optional(),
})
export type AiResult = z.infer<typeof AiResultSchema>

export const MAX_IMAGE_CHARS = 2_500_000
export const MAX_AUDIO_CHARS = 3_500_000
const IMAGE_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/
const AUDIO_RE = /^data:audio\/(webm|mp4|ogg|mpeg|wav|x-m4a)(;codecs=[\w.,-]+)?;base64,[A-Za-z0-9+/]+=*$/

const common = {
  mealType: z.enum(MEALS),
  provider: z.enum(PROVIDER_IDS).default('gemini'),
  model: z.string().max(100).optional(),
}
export const RequestSchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('text'), input: z.string().trim().min(1).max(2000), ...common }),
  z.strictObject({ mode: z.literal('image'), input: z.string().max(MAX_IMAGE_CHARS).regex(IMAGE_RE), ...common }),
  z.strictObject({ mode: z.literal('label_ocr'), input: z.string().max(MAX_IMAGE_CHARS).regex(IMAGE_RE), ...common }),
  z.strictObject({ mode: z.literal('coach'), input: z.string().trim().min(1).max(2000), ...common }),
  z.strictObject({ mode: z.literal('audio'), input: z.string().max(MAX_AUDIO_CHARS).regex(AUDIO_RE), ...common }),
])
export type ParseRequest = z.input<typeof RequestSchema>

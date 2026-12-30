import { z } from 'zod'
import { dateKey } from './date.ts'
import { SOURCE_META, STEP_SOURCES, type ConnectedAppId, type StepSource } from './activity.ts'

export interface ImportedStepDay {
  date: string
  steps: number
  distanceKm?: number
  calories?: number
  activeMin?: number
}

export interface ActivityImportResult {
  source: StepSource
  sourceLabel: string
  days: ImportedStepDay[]
  totalSteps: number
  warnings: string[]
}

const MAX_STEPS_DAY = 200_000
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

function toValidDate(raw: string): string | null {
  const s = raw.trim().replace(/^"|"$/g, '')
  if (!s) return null
  if (DAY_RE.test(s)) return s
  // ISO timestamp or space-separated date/time: 2026-12-28T10:15:00Z or 2026-12-28 10:15:00.000
  const isoMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (isoMatch) {
    const [, y, m, d] = isoMatch
    return `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)
  if (dmy) {
    const [, d, m, y] = dmy
    return `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`
  }
  // Unix epoch ms or s
  if (/^\d{10,16}$/.test(s)) {
    const num = Number(s)
    const ms = s.length >= 16 ? num / 1_000 : s.length >= 13 ? num : num * 1000
    const dt = new Date(ms)
    if (!Number.isNaN(dt.getTime())) return dateKey(dt)
  }
  const parsed = new Date(s)
  if (!Number.isNaN(parsed.getTime())) return dateKey(parsed)
  return null
}

function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuote = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') { cur += '"'; i += 1 }
      else inQuote = !inQuote
    } else if (ch === ',' && !inQuote) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

function finalizeDays(
  source: StepSource,
  map: Map<string, ImportedStepDay>,
  warnings: string[] = [],
): ActivityImportResult {
  const days = [...map.values()]
    .filter((d) => DAY_RE.test(d.date) && d.steps > 0)
    .map((d) => ({
      ...d,
      steps: Math.min(MAX_STEPS_DAY, Math.round(d.steps)),
      ...(d.distanceKm !== undefined ? { distanceKm: Math.round(d.distanceKm * 100) / 100 } : {}),
      ...(d.calories !== undefined ? { calories: Math.round(d.calories) } : {}),
      ...(d.activeMin !== undefined ? { activeMin: Math.round(d.activeMin) } : {}),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const totalSteps = days.reduce((s, d) => s + d.steps, 0)
  return {
    source,
    sourceLabel: SOURCE_META[source].label,
    days,
    totalSteps,
    warnings,
  }
}

function addDay(
  map: Map<string, ImportedStepDay>,
  date: string,
  steps: number,
  extra: { distanceKm?: number; calories?: number; activeMin?: number } = {},
) {
  if (!Number.isFinite(steps) || steps <= 0) return
  const prev = map.get(date) ?? { date, steps: 0 }
  prev.steps += steps
  if (extra.distanceKm !== undefined && Number.isFinite(extra.distanceKm) && extra.distanceKm > 0) {
    prev.distanceKm = (prev.distanceKm ?? 0) + extra.distanceKm
  }
  if (extra.calories !== undefined && Number.isFinite(extra.calories) && extra.calories > 0) {
    prev.calories = (prev.calories ?? 0) + extra.calories
  }
  if (extra.activeMin !== undefined && Number.isFinite(extra.activeMin) && extra.activeMin > 0) {
    prev.activeMin = (prev.activeMin ?? 0) + extra.activeMin
  }
  map.set(date, prev)
}

function parseJsonImport(text: string, hint?: ConnectedAppId): ActivityImportResult {
  const data = JSON.parse(text) as unknown
  const map = new Map<string, ImportedStepDay>()
  const warnings: string[] = []
  let source: StepSource = hint ?? 'google_fit'

  const asObj = data as {
    point?: Array<{ startTimeNanos?: string | number; endTimeNanos?: string | number; value?: Array<{ intVal?: number; fpVal?: number }> }>
    bucket?: Array<{ startTimeMillis?: string | number; dataset?: Array<{ point?: Array<{ value?: Array<{ intVal?: number; fpVal?: number }>; startTimeNanos?: string | number }> }> }>
    'Data Points'?: Array<{ startTimeNanos?: string | number; fitValue?: Array<{ value?: { intVal?: number; fpVal?: number } }> }>
  }

  // Google Takeout Fit derived data ("Data Points")
  if (Array.isArray(asObj?.['Data Points'])) {
    source = 'google_fit'
    for (const pt of asObj['Data Points']) {
      const nanos = pt.startTimeNanos
      const val = pt.fitValue?.[0]?.value?.intVal ?? pt.fitValue?.[0]?.value?.fpVal
      if (nanos === undefined || typeof val !== 'number') continue
      const ms = Number(nanos) / 1_000_000
      const dt = new Date(ms)
      if (!Number.isNaN(dt.getTime())) addDay(map, dateKey(dt), val)
    }
    return finalizeDays(source, map, warnings)
  }

  // Google Fit REST API dataset JSON ({ point: [...] })
  if (Array.isArray(asObj?.point)) {
    source = 'google_fit'
    for (const pt of asObj.point) {
      const nanos = pt.startTimeNanos ?? pt.endTimeNanos
      const val = pt.value?.[0]?.intVal ?? pt.value?.[0]?.fpVal
      if (nanos === undefined || typeof val !== 'number') continue
      const dt = new Date(Number(nanos) / 1_000_000)
      if (!Number.isNaN(dt.getTime())) addDay(map, dateKey(dt), val)
    }
    return finalizeDays(source, map, warnings)
  }

  // Google Fit REST API aggregate JSON ({ bucket: [...] })
  if (Array.isArray(asObj?.bucket)) {
    source = 'google_fit'
    for (const b of asObj.bucket) {
      const ms = Number(b.startTimeMillis)
      if (!Number.isFinite(ms)) continue
      const day = dateKey(new Date(ms))
      for (const ds of b.dataset ?? []) {
        for (const pt of ds.point ?? []) {
          const val = pt.value?.[0]?.intVal ?? pt.value?.[0]?.fpVal
          if (typeof val === 'number') addDay(map, day, val)
        }
      }
    }
    return finalizeDays(source, map, warnings)
  }

  // Generic JSON array: [{ date: "2026-12-28", steps: 8500, distanceKm?, calories?, activeMin? }]
  if (Array.isArray(data)) {
    if (!hint) source = 'csv'
    for (const row of data) {
      if (!row || typeof row !== 'object') continue
      const r = row as Record<string, unknown>
      const rawDate = String(r.date ?? r.day ?? r.startDate ?? r.timestamp ?? '')
      const day = toValidDate(rawDate)
      const stepsVal = Number(r.steps ?? r.stepCount ?? r.step_count ?? r.count ?? r.value)
      if (!day || !Number.isFinite(stepsVal)) continue
      const dist = r.distanceKm !== undefined ? Number(r.distanceKm) : r.distance !== undefined ? Number(r.distance) : undefined
      const cal = r.calories !== undefined ? Number(r.calories) : r.kcal !== undefined ? Number(r.kcal) : undefined
      const min = r.activeMin !== undefined ? Number(r.activeMin) : r.minutes !== undefined ? Number(r.minutes) : undefined
      addDay(map, day, stepsVal, {
        distanceKm: dist !== undefined && Number.isFinite(dist) ? dist : undefined,
        calories: cal !== undefined && Number.isFinite(cal) ? cal : undefined,
        activeMin: min !== undefined && Number.isFinite(min) ? min : undefined,
      })
    }
    return finalizeDays(source, map, warnings)
  }

  throw new Error('Unrecognized JSON format. Expected Google Fit export or an array of { date, steps }.')
}

function parseAppleHealthXml(text: string, hint?: ConnectedAppId): ActivityImportResult {
  const map = new Map<string, ImportedStepDay>()
  // Stream via regex to avoid building a huge DOM tree for Apple Health exports.
  const recordRe = /<Record\b[^>]*type="HKQuantityTypeIdentifierStepCount"[^>]*>/g
  let match: RegExpExecArray | null
  let skipped = 0
  while ((match = recordRe.exec(text)) !== null) {
    const tag = match[0]
    const valMatch = tag.match(/\bvalue="([^"]+)"/)
    const dateMatch = tag.match(/\bstartDate="([^"]+)"/)
    if (!valMatch || !dateMatch) { skipped += 1; continue }
    const steps = Number(valMatch[1])
    const day = toValidDate(dateMatch[1]!)
    if (!day || !Number.isFinite(steps) || steps <= 0) { skipped += 1; continue }
    addDay(map, day, steps)
  }
  const warnings = skipped > 0 ? [`Skipped ${skipped} unreadable step record(s).`] : []
  return finalizeDays(hint ?? 'apple_health', map, warnings)
}

function parseCsvImport(text: string, hint?: ConnectedAppId): ActivityImportResult {
  const cleaned = text.replace(/^\uFEFF/, '')
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lines.length < 2) throw new Error('CSV file needs a header row and at least one data row.')

  let headerIdx = 0
  let source: StepSource = hint ?? 'csv'

  // Samsung Health prepends a metadata line before the real CSV header.
  if (lines[0]!.includes('com.samsung.shealth')) {
    source = 'samsung_health'
    headerIdx = 1
  }

  const headers = parseCsvLine(lines[headerIdx]!).map((h) => h.toLowerCase().trim())
  const findCol = (patterns: RegExp[]) => headers.findIndex((h) => patterns.some((p) => p.test(h)))

  const dateCol = findCol([/^date$/, /^day$/, /day_time/, /start\s*time/, /create_time/, /timestamp/, /time/])
  const stepsCol = findCol([/^step\s*count$/, /^step_count$/, /^steps$/, /step\s*count/, /^count$/, /total\s*steps/])
  const distCol = findCol([/distance\s*\(m\)/, /distance\s*\(km\)/, /^distance/, /distance_km/])
  const calCol = findCol([/calories\s*\(kcal\)/, /^calorie/, /^kcal/, /energy/])
  const minCol = findCol([/move\s*minutes/, /active\s*minutes/, /duration\s*\(min\)/, /walking\s*duration/])

  if (dateCol < 0 || stepsCol < 0) {
    throw new Error('Could not find Date and Steps columns. Expected headers like "Date,Steps".')
  }

  if (!hint) {
    if (headers.some((h) => h.includes('move minutes') || h.includes('heart points') || h.includes('step count'))) {
      source = 'google_fit'
    }
  }

  const distHeader = distCol >= 0 ? headers[distCol]! : ''
  const distIsMeters = distHeader.includes('(m)') || distHeader.includes('meter') || source === 'samsung_health'

  const map = new Map<string, ImportedStepDay>()
  let skipped = 0
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]!)
    const day = toValidDate(cols[dateCol] ?? '')
    const rawSteps = (cols[stepsCol] ?? '').replace(/,/g, '')
    const steps = Number(rawSteps)
    if (!day || !rawSteps || !Number.isFinite(steps) || steps <= 0) { skipped += 1; continue }

    let distanceKm: number | undefined
    if (distCol >= 0 && cols[distCol]) {
      const d = Number(cols[distCol]!.replace(/,/g, ''))
      if (Number.isFinite(d) && d > 0) {
        distanceKm = distIsMeters || d > 100 ? d / 1000 : d
      }
    }
    let calories: number | undefined
    if (calCol >= 0 && cols[calCol]) {
      const c = Number(cols[calCol]!.replace(/,/g, ''))
      if (Number.isFinite(c) && c > 0) calories = c
    }
    let activeMin: number | undefined
    if (minCol >= 0 && cols[minCol]) {
      const m = Number(cols[minCol]!.replace(/,/g, ''))
      if (Number.isFinite(m) && m > 0) activeMin = m
    }
    addDay(map, day, steps, { distanceKm, calories, activeMin })
  }

  const warnings = skipped > 0 ? [`Ignored ${skipped} empty or zero-step row(s).`] : []
  return finalizeDays(source, map, warnings)
}

/** Parses exported step files from Google Fit, Health Connect, Samsung Health, Apple Health, or CSV/JSON. */
export function parseActivityExport(
  content: string,
  filename = '',
  hint?: ConnectedAppId,
): ActivityImportResult {
  const lower = filename.toLowerCase()
  const trimmed = content.trim()
  if (!trimmed) throw new Error('That file is empty.')

  if (lower.endsWith('.xml') || trimmed.startsWith('<?xml') || trimmed.includes('<HealthData')) {
    return parseAppleHealthXml(trimmed, hint)
  }
  if (lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseJsonImport(trimmed, hint)
  }
  return parseCsvImport(trimmed, hint)
}

const SyncUrlSchema = z.object({
  steps: z.coerce.number().int().min(1).max(MAX_STEPS_DAY),
  date: z.string().regex(DAY_RE).optional(),
  source: z.enum(STEP_SOURCES).optional(),
  distanceKm: z.coerce.number().min(0).max(200).optional(),
  calories: z.coerce.number().min(0).max(15_000).optional(),
})

export interface SyncUrlPayload {
  steps: number
  date: string
  source: StepSource
  distanceKm?: number
  calories?: number
}

/** Detects temporary preview or localhost origins so users know to deploy before saving automation URLs. */
export function isPreviewOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase()
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.local') ||
      host.endsWith('.usercontent.goog') ||
      host.endsWith('.run.app') ||
      host === 'aistudio.google.com' ||
      host.endsWith('.aistudio.google.com')
    )
  } catch {
    return false
  }
}

/** Reads optional ?sync_source=...&steps=... or legacy ?syncSteps=... params for 1-tap sync. */
export function parseSyncUrl(search: string): SyncUrlPayload | null {
  const params = new URLSearchParams(search)
  const rawSteps = params.get('steps') ?? params.get('syncSteps')
  if (!rawSteps) return null
  const rawSource = params.get('sync_source') ?? params.get('source') ?? undefined
  const parsed = SyncUrlSchema.safeParse({
    steps: rawSteps,
    date: params.get('date') ?? undefined,
    source: rawSource,
    distanceKm: params.get('distanceKm') ?? undefined,
    calories: params.get('calories') ?? undefined,
  })
  if (!parsed.success) return null
  return {
    steps: parsed.data.steps,
    date: parsed.data.date ?? dateKey(),
    source: parsed.data.source ?? 'shortcut',
    distanceKm: parsed.data.distanceKm,
    calories: parsed.data.calories,
  }
}

export function buildSyncUrlTemplate(origin: string, source: StepSource): string {
  const base = origin.trim().replace(/\/+$/, '') || 'https://your-dietro-app.vercel.app'
  return `${base}/?sync_source=${source}&steps={{steps}}&date=YYYY-MM-DD`
}

export function exportStepsToCsv(
  logs: { date: string; steps: number; distanceKm?: number; activeMin?: number; calories?: number; source: string; note?: string }[],
): string {
  const escape = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`
  const rows = [...logs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => [
      l.date,
      l.steps,
      l.distanceKm ?? '',
      l.activeMin ?? '',
      l.calories ?? '',
      escape(l.source),
      escape(l.note ?? ''),
    ].join(','))
  return ['date,steps,distance_km,active_min,calories,source,note', ...rows].join('\n')
}

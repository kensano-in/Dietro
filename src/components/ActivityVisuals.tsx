import type { ReactNode } from 'react'
import {
  Activity,
  Bike,
  Check,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Mountain,
  Snowflake,
  Sparkles,
  Trophy,
  Waves,
} from 'lucide-react'
import { getActivityDef } from '../lib/activityCatalog.ts'
import type { ActivitySplit, GpsTrackPoint, SeriesSample } from '../lib/motionGps.ts'

export function ActivityIcon({
  activityId,
  size = 18,
  className = '',
}: {
  activityId: string
  size?: number
  className?: string
}) {
  const def = getActivityDef(activityId)
  if (def.category === 'cycling') return <Bike size={size} className={className} />
  if (def.category === 'water') return <Waves size={size} className={className} />
  if (def.category === 'strength') return <Dumbbell size={size} className={className} />
  if (def.category === 'mind_body') return <Sparkles size={size} className={className} />
  if (def.category === 'outdoor') return <Mountain size={size} className={className} />
  if (def.category === 'winter') return <Snowflake size={size} className={className} />
  if (def.category === 'sports') return <Trophy size={size} className={className} />
  if (activityId.includes('run') || activityId.includes('jog') || activityId.includes('rope') || activityId.includes('interval')) {
    return <Flame size={size} className={className} />
  }
  if (def.countsSteps) return <Footprints size={size} className={className} />
  return <Activity size={size} className={className} />
}

/**
 * Dietro concentric dual ring (matches Today's hero ring tokens & stroke weights):
 * - Outer ring: Heart Points (primary CTA monochrome `var(--color-cta-bg)`, 8px)
 * - Inner ring: Steps (subtle steel blue `#6e9ed4`, 4.5px)
 */
export function DualFitRing({
  heartPoints,
  heartGoal,
  steps,
  stepGoal,
  size = '14rem',
  children,
}: {
  heartPoints: number
  heartGoal: number
  steps: number
  stepGoal: number
  size?: string
  children: ReactNode
}) {
  const outerR = 84
  const innerR = 72
  const outerC = 2 * Math.PI * outerR
  const innerC = 2 * Math.PI * innerR
  const hpPct = Math.min(1, Math.max(0, heartPoints / Math.max(1, heartGoal)))
  const stPct = Math.min(1, Math.max(0, steps / Math.max(1, stepGoal)))

  return (
    <div
      className="relative mx-auto grid place-items-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label="Daily Heart Points and Steps"
      aria-valuenow={Math.round(heartPoints)}
      aria-valuemin={0}
      aria-valuemax={Math.max(1, heartGoal)}
      aria-valuetext={`${Math.round(heartPoints)} of ${heartGoal} Heart Points, ${Math.round(steps)} of ${stepGoal} steps`}
    >
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" fill="none" aria-hidden="true">
        <circle cx="100" cy="100" r={outerR} strokeWidth="8" className="stroke-white/10" />
        {hpPct > 0 && (
          <circle
            cx="100"
            cy="100"
            r={outerR}
            stroke="var(--color-cta-bg)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={outerC}
            strokeDashoffset={outerC * (1 - hpPct)}
            className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
          />
        )}

        <circle cx="100" cy="100" r={innerR} stroke="#6e9ed4" strokeWidth="4.5" opacity="0.16" />
        {stPct > 0 && (
          <circle
            cx="100"
            cy="100"
            r={innerR}
            stroke="#6e9ed4"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={innerC}
            strokeDashoffset={innerC * (1 - stPct)}
            className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
          />
        )}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center px-6 text-center" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

/** Compact 7-day mini dual ring aligned with Dietro monochrome + steel palette. */
export function MiniDualRing({
  heartPct,
  stepPct,
  label,
  active = false,
  complete = false,
}: {
  heartPct: number
  stepPct: number
  label: string
  active?: boolean
  complete?: boolean
}) {
  const oR = 14
  const iR = 9.5
  const oC = 2 * Math.PI * oR
  const iC = 2 * Math.PI * iR
  const hp = Math.min(1, Math.max(0, heartPct))
  const st = Math.min(1, Math.max(0, stepPct))

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative size-8">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r={oR} strokeWidth="2.6" className="stroke-white/10" />
          {hp > 0 && (
            <circle
              cx="18"
              cy="18"
              r={oR}
              stroke="var(--color-cta-bg)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray={oC}
              strokeDashoffset={oC * (1 - hp)}
            />
          )}
          <circle cx="18" cy="18" r={iR} stroke="#6e9ed4" strokeWidth="2.2" opacity="0.2" />
          {st > 0 && (
            <circle
              cx="18"
              cy="18"
              r={iR}
              stroke="#6e9ed4"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={iC}
              strokeDashoffset={iC * (1 - st)}
            />
          )}
        </svg>
        {complete && (
          <span className="absolute inset-0 grid place-items-center text-zinc-100">
            <Check size={9} strokeWidth={3.5} />
          </span>
        )}
      </div>
      <span className={`text-[11px] ${active ? 'font-bold text-white' : 'font-medium text-zinc-500'}`}>{label}</span>
    </div>
  )
}

/** Offline matte vector route map from real GPS coordinates matching Dietro's dark palette. */
export function RouteMapSvg({
  route,
  splits = [],
  height = 160,
  compact = false,
}: {
  route: GpsTrackPoint[]
  splits?: ActivitySplit[]
  height?: number
  compact?: boolean
}) {
  if (route.length < 2) {
    return (
      <div
        style={{ height }}
        className="grid place-items-center rounded-2xl border border-line bg-raised/40 text-xs text-zinc-500"
      >
        No GPS route recorded
      </div>
    )
  }

  const w = 360
  const h = height
  const pad = compact ? 16 : 26

  let minLat = Infinity
  let maxLat = -Infinity
  let minLng = Infinity
  let maxLng = -Infinity
  for (const p of route) {
    if (p.lat < minLat) minLat = p.lat
    if (p.lat > maxLat) maxLat = p.lat
    if (p.lng < minLng) minLng = p.lng
    if (p.lng > maxLng) maxLng = p.lng
  }

  const midLatRad = ((minLat + maxLat) / 2) * (Math.PI / 180)
  const cosLat = Math.max(0.25, Math.cos(midLatRad))
  const spanLng = Math.max(0.0004, (maxLng - minLng) * cosLat)
  const spanLat = Math.max(0.0004, maxLat - minLat)

  const innerW = w - pad * 2
  const innerH = h - pad * 2
  const scale = Math.min(innerW / spanLng, innerH / spanLat)
  const offsetX = (w - spanLng * scale) / 2
  const offsetY = (h - spanLat * scale) / 2

  const proj = (p: GpsTrackPoint) => ({
    x: offsetX + (p.lng - minLng) * cosLat * scale,
    y: h - (offsetY + (p.lat - minLat) * scale),
  })

  const projected = route.map(proj)
  const pathD = projected
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ')

  const start = projected[0]!
  const end = projected.at(-1)!

  const startTs = route[0]!.ts
  const kmMarkers = !compact
    ? splits
        .filter((s) => Number.isInteger(s.distanceKm))
        .slice(0, 6)
        .map((s) => {
          const targetTs = startTs + s.totalSec * 1000
          let closestIdx = 0
          let bestDiff = Infinity
          for (let i = 0; i < route.length; i++) {
            const diff = Math.abs(route[i]!.ts - targetTs)
            if (diff < bestDiff) {
              bestDiff = diff
              closestIdx = i
            }
          }
          return { label: `${s.distanceKm} km`, pt: projected[closestIdx]! }
        })
    : []

  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-[#0b0b0e]">
      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full" style={{ height }} role="img" aria-label="Recorded GPS route map">
        <defs>
          <pattern id="dietro-map-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(244,244,245,0.05)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={w} height={h} fill="url(#dietro-map-grid)" />
        <path d={pathD} fill="none" stroke="rgba(110,158,212,0.22)" strokeWidth={compact ? 5.5 : 7} strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathD} fill="none" stroke="#6e9ed4" strokeWidth={compact ? 2.4 : 2.8} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={start.x} cy={start.y} r={compact ? 3 : 4} fill="#f4f4f5" stroke="#0b0b0e" strokeWidth="1.5" />
        <circle cx={end.x} cy={end.y} r={compact ? 3.5 : 4.5} fill="#6e9ed4" stroke="#f4f4f5" strokeWidth="1.8" />
        {kmMarkers.map((m) => (
          <g key={m.label} transform={`translate(${m.pt.x}, ${m.pt.y})`}>
            <rect x="-18" y="-20" width="36" height="14" rx="4" fill="#19191d" stroke="rgba(244,244,245,0.22)" strokeWidth="0.8" />
            <text x="0" y="-10" textAnchor="middle" fill="#f4f4f5" fontSize="8.5" fontWeight="600">
              {m.label}
            </text>
            <circle cx="0" cy="0" r="2.5" fill="#f4f4f5" />
          </g>
        ))}
      </svg>
    </div>
  )
}

/** Smooth SVG line + gradient area chart (used for Speed km/h and Elevation m). */
export function SmoothAreaChart({
  samples,
  color = '#6e9ed4',
  unit,
  height = 120,
}: {
  samples: SeriesSample[]
  color?: string
  unit: string
  height?: number
}) {
  if (samples.length < 2) {
    return (
      <div
        style={{ height }}
        className="grid place-items-center rounded-xl border border-line bg-raised/40 text-xs text-zinc-500"
      >
        Not enough samples recorded
      </div>
    )
  }

  const w = 320
  const h = height
  const padL = 8
  const padR = 38
  const padT = 12
  const padB = 22
  const maxSec = Math.max(1, samples.at(-1)!.sec)
  const vals = samples.map((s) => s.value)
  const rawMin = Math.min(...vals)
  const rawMax = Math.max(...vals)
  const minVal = unit === 'km/h' ? 0 : Math.floor(rawMin - Math.max(2, (rawMax - rawMin) * 0.2))
  const maxVal = Math.max(minVal + 1, Math.ceil(rawMax + Math.max(1, (rawMax - rawMin) * 0.15)))
  const midVal = Math.round(((minVal + maxVal) / 2) * 10) / 10

  const xOf = (sec: number) => padL + (sec / maxSec) * (w - padL - padR)
  const yOf = (val: number) => padT + (1 - (val - minVal) / (maxVal - minVal)) * (h - padT - padB)

  const line = samples.map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.sec).toFixed(1)} ${yOf(s.value).toFixed(1)}`).join(' ')
  const area = `${line} L ${xOf(samples.at(-1)!.sec).toFixed(1)} ${(h - padB).toFixed(1)} L ${xOf(samples[0]!.sec).toFixed(1)} ${(h - padB).toFixed(1)} Z`

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60)
    return m > 0 ? `${m}m` : `${sec}s`
  }

  const gradId = `area-${unit.replace(/\W/g, '')}-${color.replace('#', '')}`

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block w-full" style={{ height }} role="img" aria-label={`${unit} chart over time`}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      {[maxVal, midVal, minVal].map((v) => {
        const y = yOf(v)
        return (
          <g key={v}>
            <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <text x={w - padR + 6} y={y + 3} fill="#71717a" fontSize="9.5" className="tabular-nums">
              {Math.round(v)}
            </text>
          </g>
        )
      })}
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {[0, Math.round(maxSec / 2), maxSec].map((t, i) => (
        <text
          key={t}
          x={xOf(t)}
          y={h - 6}
          textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
          fill="#71717a"
          fontSize="9.5"
        >
          {fmtTime(t)}
        </text>
      ))}
    </svg>
  )
}

/** Minimal 7-day trend bar spark styled like Dietro Insights. */
export function MiniBarSpark({
  values,
  color = 'var(--color-cta-bg)',
  height = 34,
}: {
  values: number[]
  color?: string
  height?: number
}) {
  const max = Math.max(1, ...values)
  return (
    <div className="flex items-end gap-1" style={{ height }} aria-hidden="true">
      {values.map((v, i) => {
        const hPct = v > 0 ? Math.max(14, Math.round((v / max) * 100)) : 8
        const isLast = i === values.length - 1
        return (
          <span
            key={i}
            className="w-2 rounded-t-[3px] transition-all duration-300"
            style={{
              height: `${hPct}%`,
              background: v > 0 ? color : 'rgba(255,255,255,0.1)',
              opacity: isLast ? 1 : v > 0 ? 0.55 : 1,
            }}
          />
        )
      })}
    </div>
  )
}

/** Full month calendar grid for Activity Drill-down. */
export function MonthCalendarGrid({
  year,
  monthIndex,
  valuesByDate,
  goal,
  color,
  today,
  onSelectDate,
}: {
  year: number
  monthIndex: number
  valuesByDate: Map<string, number>
  goal: number
  color: string
  today: string
  onSelectDate?: (date: string) => void
}) {
  const firstDay = new Date(year, monthIndex, 1)
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const leadBlanks = firstDay.getDay()
  const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

  const cells: (number | null)[] = []
  for (let i = 0; i < leadBlanks; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-7 gap-1 text-center">
        {dayNames.map((n, i) => (
          <span key={i} className="text-[11px] font-medium text-zinc-500">{n}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((dayNum, idx) => {
          if (dayNum === null) return <div key={`b-${idx}`} />
          const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`
          const val = valuesByDate.get(key) ?? 0
          const pct = Math.min(1, val / Math.max(1, goal))
          const isToday = key === today
          const r = 13
          const c = 2 * Math.PI * r
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDate?.(key)}
              className="relative mx-auto grid size-9 place-items-center rounded-full"
              aria-label={`${key}: ${val}`}
            >
              <svg viewBox="0 0 32 32" className="absolute inset-0 size-full -rotate-90" fill="none" aria-hidden="true">
                <circle cx="16" cy="16" r={r} className="stroke-white/10" strokeWidth="2.4" />
                {pct > 0 && (
                  <circle
                    cx="16"
                    cy="16"
                    r={r}
                    stroke={color}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeDasharray={c}
                    strokeDashoffset={c * (1 - pct)}
                  />
                )}
              </svg>
              <span className={`text-[11px] tabular-nums ${isToday ? 'font-bold text-white' : val > 0 ? 'font-semibold text-zinc-200' : 'text-zinc-500'}`}>
                {dayNum}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Quiet monochrome Heart Points icon aligned with Dietro styling. */
export function HeartPtsIcon({ size = 13, className = 'text-zinc-200' }: { size?: number; className?: string }) {
  return <HeartPulse size={size} className={className} aria-hidden="true" />
}

import { useState } from 'react'
import { formatCount } from '../lib/app.ts'
import { fmtDay, parseKey } from '../lib/date.ts'
import { round } from '../lib/nutrition.ts'

export interface Point { date: string; value: number; target: number }

/** Single-series bars with dashed goal line, mid-gridline, baseline, locale formatting, and tap tooltips. */
export function WeekBars({
  title,
  unit,
  data,
  color,
  emptyHint,
}: {
  title: string
  unit: string
  data: Point[]
  color: string
  emptyHint?: string
}) {
  const [picked, setPicked] = useState<number | null>(null)
  const target = data.at(-1)?.target ?? 0
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.value, d.target]))
  const chartMax = target > 0 ? Math.max(target * 1.15, maxVal * 1.08) : maxVal * 1.15
  const midValue = target > 0 ? Math.round(target / 2) : Math.round(chartMax / 2)
  const logged = data.filter((d) => d.value > 0)
  const hasAnyData = logged.length > 0
  const avg = hasAnyData ? logged.reduce((s, d) => s + d.value, 0) / logged.length : 0
  const todayIdx = data.length - 1
  const selectedIdx = picked ?? todayIdx
  const sel = data[selectedIdx]
  const goalPct = target > 0 ? Math.min(98, (target / chartMax) * 100) : 0
  const midPct = midValue > 0 ? Math.min(95, (midValue / chartMax) * 100) : 0

  return (
    <section className="card space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold text-white">{title}</h2>
        <p className="text-xs text-zinc-400 tabular-nums">
          avg {formatCount(avg)} · goal {formatCount(target)} {unit}
        </p>
      </div>

      <p className="text-sm tabular-nums" aria-live="polite">
        {sel && (
          <>
            <strong className="text-white">
              {formatCount(sel.value)} {unit}
            </strong>{' '}
            <span className="text-zinc-400">
              {selectedIdx === todayIdx ? 'today' : `on ${fmtDay(sel.date)}`}
            </span>
          </>
        )}
      </p>

      <div className="relative pt-2">
        <div className="grid grid-cols-[auto_1fr] gap-2">
          {/* Y-axis ticks */}
          <div className="relative h-32 w-11 text-right text-[11px] text-zinc-500 tabular-nums" aria-hidden="true">
            {target > 0 && (
              <span
                className="absolute right-0 -translate-y-1/2 leading-none text-zinc-400"
                style={{ bottom: `${goalPct}%` }}
              >
                {formatCount(target)}
              </span>
            )}
            {midValue > 0 && (
              <span
                className="absolute right-0 -translate-y-1/2 leading-none"
                style={{ bottom: `${midPct}%` }}
              >
                {formatCount(midValue)}
              </span>
            )}
            <span className="absolute right-0 bottom-0 translate-y-1/2 leading-none">0</span>
          </div>

          {/* Plot area */}
          <div className="relative h-32 border-b border-line">
            {target > 0 && (
              <div
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-zinc-400/60"
                style={{ bottom: `${goalPct}%` }}
              />
            )}
            {midValue > 0 && (
              <div
                className="pointer-events-none absolute inset-x-0 border-t border-line/70"
                style={{ bottom: `${midPct}%` }}
              />
            )}

            <div className="relative flex h-full items-end gap-1">
              {data.map((d, n) => {
                const isSelected = n === selectedIdx
                const heightPct = d.value > 0 ? Math.max(4, (d.value / chartMax) * 100) : 0
                return (
                  <button
                    key={d.date}
                    type="button"
                    className="group relative flex h-full min-w-0 flex-1 items-end justify-center focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
                    aria-label={`${fmtDay(d.date)}: ${formatCount(d.value)} ${unit}`}
                    aria-pressed={isSelected}
                    onClick={() => setPicked(n)}
                    onPointerEnter={() => setPicked(n)}
                  >
                    {picked === n && (
                      <span className="toast-in pointer-events-none absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-card px-2 py-0.5 text-[11px] font-semibold text-white shadow-xl tabular-nums">
                        {formatCount(d.value)}
                      </span>
                    )}
                    <span
                      className={`bar-grow w-full max-w-6 rounded-t-md transition-opacity duration-150 ${color} ${
                        d.value > 0
                          ? isSelected
                            ? 'opacity-100'
                            : 'opacity-55 group-hover:opacity-90'
                          : 'opacity-0'
                      }`}
                      style={{ height: `${heightPct}%`, animationDelay: `${Math.min(n * 28, 340)}ms` }}
                    />
                  </button>
                )
              })}
            </div>

            {!hasAnyData && emptyHint && (
              <div className="pointer-events-none absolute inset-0 grid place-content-center px-3 text-center">
                <p className="rounded-lg bg-black/75 px-2.5 py-1 text-xs text-zinc-400">
                  {emptyHint}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* X-axis day labels */}
        <div className="mt-1.5 grid grid-cols-[auto_1fr] gap-2" aria-hidden="true">
          <span className="w-11" />
          <div className="flex gap-1 text-center text-[11px]">
            {data.map((d, n) => {
              const isToday = n === todayIdx
              const showLabel = data.length <= 7 || n === 0 || n === Math.floor(data.length / 2) || isToday
              const label = data.length <= 7
                ? parseKey(d.date).toLocaleDateString('en-GB', { weekday: 'narrow' })
                : showLabel
                  ? fmtDay(d.date)
                  : ''
              return (
                <span
                  key={d.date}
                  className={`flex-1 whitespace-nowrap ${
                    isToday
                      ? 'font-bold text-white'
                      : n === selectedIdx
                        ? 'font-semibold text-zinc-200'
                        : 'text-zinc-500'
                  }`}
                >
                  {label}
                </span>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

/** Daily weigh-ins (dots) with a 7-day moving average (line), spaced by real dates. */
export function WeightTrend({ data }: { data: { date: string; kg: number }[] }) {
  if (data.length < 2) return <p className="py-6 text-center text-sm text-zinc-500">Log two or more days to see a trend.</p>
  const day = (k: string) => Math.round(parseKey(k).getTime() / 86_400_000)
  const first = day(data[0]!.date)
  const span = Math.max(1, day(data.at(-1)!.date) - first)
  const avg = data.map((d) => {
    const window = data.filter((o) => day(o.date) <= day(d.date) && day(o.date) > day(d.date) - 7)
    return window.reduce((s, o) => s + o.kg, 0) / window.length
  })
  const lo = Math.min(...data.map((d) => d.kg)) - 0.5
  const hi = Math.max(...data.map((d) => d.kg)) + 0.5
  const x = (k: string) => 8 + ((day(k) - first) / span) * 284
  const y = (kg: number) => 8 + (1 - (kg - lo) / (hi - lo)) * 104
  const linePts = data.map((d, n) => `${x(d.date)},${y(avg[n]!)}`).join(' ')
  const areaPts = `${x(data[0]!.date)},112 ${linePts} ${x(data.at(-1)!.date)},112`
  return (
    <figure>
      <svg viewBox="0 0 300 120" className="w-full" role="img"
        aria-label={`Weight from ${data[0]!.kg} to ${data.at(-1)!.kg} kg`}>
        <defs>
          <linearGradient id="weightAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3987e5" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#3987e5" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[lo + 0.5, hi - 0.5].map((v, n) => (
          <g key={n}>
            <line x1="0" x2="300" y1={y(v)} y2={y(v)} className="stroke-line" strokeDasharray="3 4" />
            <text x="0" y={y(v) - 3} className="fill-zinc-500 text-[11px]">{round(v, 1)}</text>
          </g>
        ))}
        <polygon points={areaPts} fill="url(#weightAreaFill)" />
        <polyline fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="stroke-info draw-line" points={linePts} />
        {data.map((d) => (
          <circle key={d.date} cx={x(d.date)} cy={y(d.kg)} r="3.2" className="fill-white stroke-info" strokeWidth="1.2">
            <title>{`${fmtDay(d.date)}: ${d.kg} kg`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="flex justify-between text-[11px] text-zinc-400">
        <span>{fmtDay(data[0]!.date)}</span><span>● weigh-in · <span className="text-info">━</span> 7-day avg</span><span>{fmtDay(data.at(-1)!.date)}</span>
      </figcaption>
    </figure>
  )
}

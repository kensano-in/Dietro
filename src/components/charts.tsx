import { useState } from 'react'
import { fmtDay, parseKey } from '../lib/date.ts'
import { round } from '../lib/nutrition.ts'

export interface Point { date: string; value: number; target: number }

/** Single-series bars with a dashed target line. Tap a bar for its value. */
export function WeekBars({ title, unit, data, color }: { title: string; unit: string; data: Point[]; color: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  const max = Math.max(1, ...data.flatMap((d) => [d.value, d.target])) * 1.1
  const i = picked ?? data.length - 1
  const sel = data[i]
  const logged = data.filter((d) => d.value > 0)
  const avg = logged.length ? logged.reduce((s, d) => s + d.value, 0) / logged.length : 0
  const target = data.at(-1)?.target ?? 0
  return (
    <section className="card">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        <p className="text-xs text-zinc-500 tabular-nums">avg {round(avg)} · goal {target} {unit}</p>
      </div>
      <p className="mt-1 text-sm tabular-nums" aria-live="polite">
        {sel && <><strong>{round(sel.value)} {unit}</strong> <span className="text-zinc-500">on {fmtDay(sel.date)}</span></>}
      </p>
      <p className="mt-1 text-[10px] text-zinc-600">{round(max)} {unit}</p>
      <div className="relative h-32">
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-zinc-600" style={{ bottom: `${(target / max) * 100}%` }} />
        <div className="flex h-full items-end gap-0.5 border-b border-line">
          {data.map((d, n) => (
            <button key={d.date} type="button" className="flex h-full min-w-0 flex-1 items-end justify-center" aria-label={`${fmtDay(d.date)}: ${round(d.value)} ${unit}`}
              onClick={() => setPicked(n)} onPointerEnter={() => setPicked(n)}>
              <span className={`w-full max-w-6 rounded-t ${color} ${n === i ? '' : 'opacity-60'}`} style={{ height: `${(d.value / max) * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1 flex gap-0.5 text-center text-[11px] text-zinc-500" aria-hidden="true">
        {data.map((d) => <span key={d.date} className="flex-1">{data.length <= 7 && parseKey(d.date).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>)}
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
  return (
    <figure>
      <svg viewBox="0 0 300 120" className="w-full" role="img"
        aria-label={`Weight from ${data[0]!.kg} to ${data.at(-1)!.kg} kg`}>
        {[lo + 0.5, hi - 0.5].map((v, n) => (
          <g key={n}>
            <line x1="0" x2="300" y1={y(v)} y2={y(v)} className="stroke-line" />
            <text x="0" y={y(v) - 3} className="fill-zinc-500 text-[9px]">{round(v, 1)}</text>
          </g>
        ))}
        <polyline fill="none" strokeWidth="2" strokeLinejoin="round" className="stroke-info" points={data.map((d, n) => `${x(d.date)},${y(avg[n]!)}`).join(' ')} />
        {data.map((d) => (
          <circle key={d.date} cx={x(d.date)} cy={y(d.kg)} r="3" className="fill-zinc-300">
            <title>{`${fmtDay(d.date)}: ${d.kg} kg`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="flex justify-between text-[11px] text-zinc-500">
        <span>{fmtDay(data[0]!.date)}</span><span>● weigh-in · <span className="text-info">━</span> 7-day avg</span><span>{fmtDay(data.at(-1)!.date)}</span>
      </figcaption>
    </figure>
  )
}

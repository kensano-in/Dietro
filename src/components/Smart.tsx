import { CountUp } from './CountUp.tsx'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addEntries, db } from '../lib/db.ts'
import { recordFoodPick } from '../lib/foodHabits.ts'
import { addDays } from '../lib/date.ts'
import { round, totals, type Macros, type Portion } from '../lib/nutrition.ts'
import { mealName } from '../lib/prefs.ts'
import type { Meal } from '../../shared/schema.ts'
import { APP_NAME, APP_SLUG } from '../lib/app.ts'

function mealNow(): Meal {
  const h = new Date().getHours()
  return h >= 4 && h < 11 ? 'breakfast' : h >= 11 && h < 16 ? 'lunch' : h >= 18 && h < 23 ? 'dinner' : 'snacks'
}

/** Foods logged at this meal on 2+ of the last 21 days, not yet logged today. */
export function Usual({ date }: { date: string }) {
  const meal = mealNow()
  const picks = useLiveQuery(async () => {
    const rows = await db.entries.where('date').between(addDays(date, -21), date, true, true).toArray()
    const done = new Set(rows.filter((e) => e.date === date && e.meal === meal).map((e) => e.name.toLowerCase()))
    const seen = new Map<string, { days: Set<string>; last: Portion; at: number }>()
    for (const { id, date: d, meal: m, createdAt, ...p } of rows) {
      const key = p.name.toLowerCase()
      if (d === date || m !== meal || done.has(key)) continue
      const hit = seen.get(key) ?? { days: new Set<string>(), last: p, at: 0 }
      hit.days.add(d)
      if (createdAt > hit.at) { hit.last = p; hit.at = createdAt }
      seen.set(key, hit)
    }
    return [...seen.values()].filter((v) => v.days.size >= 2).sort((a, b) => b.days.size - a.days.size).slice(0, 6).map((v) => v.last)
  }, [date, meal])
  if (!picks?.length) return null
  return (
    <section className="space-y-1.5 px-0.5">
      <h2 className="text-xs font-medium text-zinc-400">Your usual {mealName(meal).toLowerCase()}</h2>
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {picks.map((p) => (
          <button key={p.name} type="button" className="icon-spring shrink-0 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-accent/45"
            onClick={(e) => { e.currentTarget.disabled = true; navigator.vibrate?.(10); recordFoodPick(p, meal); void addEntries(date, meal, [p]) }}>
            + {p.name} · <span className="text-zinc-400 tabular-nums">{round(totals(p).calories)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** 40 points calories, 40 protein, 20 water. */
export function DayScore({ total, kcalGoal, proteinGoal, water, waterGoal }: {
  total: Macros; kcalGoal: number; proteinGoal: number; water: number; waterGoal: number
}) {
  if (!total.calories) return null
  const over = total.calories > kcalGoal * 1.1
  const calPts = round(40 * (over ? Math.max(0, 1 - (total.calories / (kcalGoal || 1) - 1.1) * 3) : Math.min(1, total.calories / (kcalGoal || 1))))
  const proPts = round(40 * Math.min(1, total.proteinG / (proteinGoal || 1)))
  const watPts = round(20 * Math.min(1, water / (waterGoal || 1)))
  const score = calPts + proPts + watPts
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line pt-3 text-xs tabular-nums" aria-label="Day score">
      <div className="flex min-w-0 items-center gap-2.5 text-zinc-400">
        <span className="font-medium text-zinc-200">Day score</span>
        <span className="truncate">Cal {calPts} · Pro {proPts} · Water {watPts}</span>
      </div>
      <p className="shrink-0 font-bold text-accent">
        <CountUp value={score} />
        <span className="font-normal text-zinc-500">/100</span>
      </p>
    </div>
  )
}

export function ReportImage({ range, days, stats, split }: {
  range: string; days: { kcal: number; goal: number }[]; stats: [string, string][]; split: number[]
}) {
  const [status, setStatus] = useState('')
  function make() {
    const canvas = document.createElement('canvas')
    canvas.width = 1080; canvas.height = 1350
    const c = canvas.getContext('2d')!
    const accent = localStorage.getItem('accent') ?? '#34d399'
    const box = (x: number, y: number, w: number, h: number, color: string) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, Math.min(24, h / 2)); c.fill() }
    const text = (s: string, x: number, y: number, size: number, color = '#f4f4f5') => { c.fillStyle = color; c.font = `bold ${size}px sans-serif`; c.fillText(s, x, y) }
    const bg = c.createLinearGradient(0, 0, 1080, 1350)
    bg.addColorStop(0, '#06231b'); bg.addColorStop(0.45, '#000'); bg.addColorStop(1, '#08152b')
    c.fillStyle = bg; c.fillRect(0, 0, 1080, 1350)
    const glow = c.createRadialGradient(240, 430, 40, 240, 430, 520)
    glow.addColorStop(0, `${accent}40`); glow.addColorStop(1, `${accent}00`)
    c.fillStyle = glow; c.fillRect(0, 0, 1080, 1350)
    text(`${APP_NAME}.`, 70, 130, 80, accent); text(range, 70, 190, 34, '#a1a1aa')
    const logged = days.filter((d) => d.kcal > 0)
    const hit = logged.filter((d) => Math.abs(d.kcal - d.goal) <= d.goal * 0.1).length
    const last = days.at(-1)!
    // With nothing on target yet, show today's progress instead of 0%.
    const ratio = hit ? hit / logged.length : Math.min(1, last.kcal / (last.goal || 1))
    const caption = hit ? 'on target' : 'of today’s goal'
    c.lineWidth = 36; c.lineCap = 'round'
    c.strokeStyle = '#1f1f26'; c.beginPath(); c.arc(240, 430, 160, 0, Math.PI * 2); c.stroke()
    if (ratio) { c.strokeStyle = accent; c.beginPath(); c.arc(240, 430, 160, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio); c.stroke() }
    c.textAlign = 'center'; text(`${Math.round(ratio * 100)}%`, 240, 440, 70); text(caption, 240, 488, 30, '#a1a1aa'); c.textAlign = 'left'
    const max = Math.max(1, ...days.map((d) => Math.max(d.kcal, d.goal)))
    days.forEach((d, i) => box(480 + i * 76, 590 - (d.kcal / max) * 320, 52, Math.max(6, (d.kcal / max) * 320), d.kcal > d.goal * 1.1 ? '#c98500' : accent))
    c.textAlign = 'center'
    'MTWTFSS'.split('').forEach((_, i) => { const d = new Date(Date.now() - (days.length - 1 - i) * 86_400_000); text(d.toLocaleDateString('en-GB', { weekday: 'narrow' }), 506 + i * 76, 630, 26, '#a1a1aa') })
    c.textAlign = 'left'
    stats.forEach(([label, value], i) => {
      const x = 70 + (i % 2) * 480, y = 660 + Math.floor(i / 2) * 230
      box(x, y, 460, 200, '#111114'); text(value, x + 36, y + 105, 76); text(label, x + 36, y + 162, 32, '#a1a1aa')
    })
    let x = 70
    const colors = ['#3987e5', '#c98500', '#ec4899']
    split.forEach((v, i) => { const w = (v / 100) * 940; if (w > 0) box(x, 1160, w, 36, colors[i]!); x += w })
    text(`Protein ${split[0]}%   Carbs ${split[1]}%   Fat ${split[2]}%`, 70, 1260, 36, '#a1a1aa')
    canvas.toBlob((blob) => {
      if (!blob) return setStatus('Couldn’t create the image.')
      const file = new File([blob], `${APP_SLUG}-week.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => undefined)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click()
      setStatus('Image downloaded.')
    })
  }
  return (
    <>
      <button type="button" className="btn btn-primary w-full" onClick={make}>Share as image</button>
      {status && <p role="status" className="text-xs text-zinc-400">{status}</p>}
    </>
  )
}

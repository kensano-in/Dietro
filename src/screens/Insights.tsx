import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Settings as Gear } from 'lucide-react'
import { History } from '../components/History.tsx'
import { WeekBars, WeightTrend } from '../components/charts.tsx'
import { adherence } from '../lib/adherence.ts'
import { aggregateStepsByDay, effectiveStrideCm, getStepGoal } from '../lib/activity.ts'
import { addDays, dateKey, fmtDay, parseKey } from '../lib/date.ts'
import { toKg, toUnit, weightUnit } from '../lib/units.ts'
import { fiberGoal } from '../lib/prefs.ts'
import { ReportImage } from '../components/Smart.tsx'
import { maintenance } from '../lib/smart.ts'
import { db } from '../lib/db.ts'
import type { Profile, Targets } from '../lib/goals.ts'
import { round, sum, totals, type Macros } from '../lib/nutrition.ts'
import { APP_NAME } from '../lib/app.ts'

const CELL = { none: ['text-zinc-600', ''], under: ['bg-info/20 text-info', '▼'], on: ['bg-accent text-black', '✓'], over: ['bg-carbs/25 text-carbs', '▲'] } as const
const avg = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0)

export function Insights({ today, targets, profile, onDay, onSettings }: {
  today: string; targets: Targets; profile: Profile; onDay: (d: string) => void; onSettings: () => void
}) {
  const [range, setRange] = useState(7)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [kg, setKg] = useState('')
  const [history, setHistory] = useState(false)
  const data = useLiveQuery(async () => {
    const byDay = new Map<string, Macros[]>()
    for (const e of await db.entries.toArray()) byDay.set(e.date, [...(byDay.get(e.date) ?? []), totals(e)])
    return {
      days: new Map([...byDay].map(([d, list]) => [d, sum(list)])),
      goals: new Map((await db.dayGoals.toArray()).map((g) => [g.date, g])),
      water: new Map((await db.water.toArray()).map((w) => [w.date, w.ml])),
      stepLogs: await db.stepLogs.toArray(),
    }
  }, [])
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), []) ?? []
  if (!data) return <p className="py-10 text-center text-zinc-500">Loading…</p>

  const period = Array.from({ length: range }, (_, i) => addDays(today, i - range + 1))
  const logged = period.filter((d) => data.days.has(d))
  const meals = logged.map((d) => data.days.get(d)!)
  const kcal = avg(meals.map((m) => m.calories))
  const protein = avg(meals.map((m) => m.proteinG))
  const waterDays = period.map((d) => data.water.get(d) ?? 0).filter(Boolean)
  const stepGoal = getStepGoal()
  const strideCm = effectiveStrideCm(profile.heightCm, profile.sex)
  const stepsByDay = aggregateStepsByDay(data.stepLogs, profile.weightKg, strideCm)
  const stepPoints = period.map((d) => ({ date: d, value: stepsByDay.get(d)?.steps ?? 0, target: stepGoal }))

  // Streak: consecutive logged days. Today not being logged yet doesn't break it.
  let best = 0, run = 0, prev = ''
  for (const d of [...data.days.keys()].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  const streak = prev === today || prev === addDays(today, -1) ? run : 0

  const kpis = [
    ['Avg calories', `${round(kcal)}`, kcal ? `${kcal >= targets.calories ? '+' : ''}${round(kcal - targets.calories)} vs target` : 'No logs'],
    ['Avg protein', `${round(protein)} g`, `${round((protein / (targets.proteinG || 1)) * 100)}% of target`],
    ['Logging streak', `${streak} day${streak === 1 ? '' : 's'}`, `Best ${best}`],
    ['Water · Fiber', `${round(avg(waterDays) / 1000, 1)} L`, `${round(avg(meals.map((m) => m.fiberG)))} /${fiberGoal()} g fiber`],
  ]
  const split = (p: number, c: number, f: number) => {
    const parts = [p * 4, c * 4, f * 9]
    const all = parts.reduce((a, b) => a + b, 0) || 1
    return parts.map((x) => round((x / all) * 100))
  }
  const actual = split(protein, avg(meals.map((m) => m.carbsG)), avg(meals.map((m) => m.fatG)))
  const goalSplit = split(targets.proteinG, targets.carbsG, targets.fatG)
  const points = (key: 'calories' | 'proteinG') => period.map((d) => ({ date: d, value: data.days.get(d)?.[key] ?? 0, target: data.goals.get(d)?.[key] ?? targets[key] }))

  const firstDate = parseKey(`${month}-01`)
  const count = new Date(firstDate.getFullYear(), firstDate.getMonth() + 1, 0).getDate()
  const monthDays = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const status = (d: string) => {
    const s = adherence(data.days.get(d)?.calories ?? 0, data.goals.get(d)?.calories ?? targets.calories)
    return d === today && s === 'under' ? 'none' : s
  }
  const monthLogged = monthDays.filter((d) => data.days.has(d))
  const moveMonth = (n: number) => setMonth(dateKey(new Date(firstDate.getFullYear(), firstDate.getMonth() + n, 1)).slice(0, 7))

  const latest = weights.at(-1)
  const weekAgo = latest && [...weights].reverse().find((w) => w.date <= addDays(latest.date, -7))
  const bmi = (latest?.kg ?? profile.weightKg) / (profile.heightCm / 100) ** 2
  const unit = weightUnit()
  const kgNum = toKg(Number(kg))
  const kgOk = kg !== '' && kgNum >= 20 && kgNum <= 300

  return (
    <div className="space-y-3">
      <header className="flex min-h-11 items-center">
        <h1 className="flex-1 px-2 text-lg font-bold">Insights</h1>
        <button type="button" className="icon-btn" aria-label="Settings" onClick={onSettings}><Gear size={20} /></button>
      </header>
      <div className="grid grid-cols-2 gap-2">
        {[7, 30].map((n) => (
          <button key={n} type="button" aria-pressed={range === n} className={`btn ${range === n ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setRange(n)}>{n} Days</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {kpis.map(([label, value, hint]) => (
          <div key={label} className="card !p-3">
            <p className="text-xs text-zinc-400">{label}</p>
            <p className="text-2xl font-bold tabular-nums">{value}</p>
            <p className="text-xs text-zinc-500">{hint}</p>
          </div>
        ))}
      </div>
      <WeekBars key={`c${range}`} title={`Calories · ${range} days`} unit="kcal" color="bg-accent" data={points('calories')} />
      <WeekBars key={`p${range}`} title={`Protein · ${range} days`} unit="g" color="bg-protein" data={points('proteinG')} />
      <WeekBars key={`st${range}`} title={`Steps · ${range} days`} unit="steps" color="bg-info" data={stepPoints} />

      {(() => {
        const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).filter((d) => data.days.has(d))
        const hit = week.filter((d) => data.days.get(d)!.proteinG >= targets.proteinG * 0.9).length
        const onTarget = week.filter((d) => adherence(data.days.get(d)!.calories, data.goals.get(d)?.calories ?? targets.calories) === 'on').length
        const real = maintenance([...data.days].map(([date, m]) => ({ date, kcal: m.calories })), weights, today)
        const report = `${APP_NAME} week: ${week.length}/7 days logged, calories on target ${onTarget}, protein goal hit ${hit}.`
        return (
          <section className="card space-y-2 text-sm">
            <h2 className="font-bold">Weekly report</h2>
            <p>{report}</p>
            <p className="text-zinc-400">{real ? `Estimated maintenance: about ${real} kcal/day` : 'Maintenance estimate: not enough data (needs 14 logged days and 4 weigh-ins over 2 weeks).'}</p>
            <ReportImage range={`${fmtDay(addDays(today, -6))} – ${fmtDay(today)}`}
              days={Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ kcal: data.days.get(d)?.calories ?? 0, goal: data.goals.get(d)?.calories ?? targets.calories }))}
              stats={[['Days logged', `${week.length}/7`], ['On target', `${onTarget}`], ['Protein hits', `${hit}`], ['Streak', `${streak}`]]}
              split={actual} />
          </section>
        )
      })()}

      <section className="card space-y-2">
        <h2 className="font-bold">Macro split</h2>
        {([['You', actual], ['Goal', goalSplit]] as const).map(([who, v]) => (
          <div key={who} className="text-xs text-zinc-400">
            <p>{who}: P {v[0]}% · C {v[1]}% · F {v[2]}%</p>
            <div className="mt-1 flex h-2.5 overflow-hidden rounded-full bg-raised">
              {['#3987e5', '#c98500', '#ec4899'].map((c, i) => <span key={c} style={{ width: `${v[i]}%`, background: c }} />)}
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <div className="flex items-center">
          <h2 className="flex-1 font-bold">{firstDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={18} /></button>
          <button type="button" className="icon-btn" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => moveMonth(1)}><ChevronRight size={18} /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="text-zinc-500">{d}</span>)}
          {Array.from({ length: (firstDate.getDay() + 6) % 7 }, (_, i) => <span key={`b${i}`} />)}
          {monthDays.map((d, i) => (
            <button key={d} type="button" disabled={d > today} aria-label={`Open ${fmtDay(d)}`} onClick={() => onDay(d)}
              className={`grid aspect-square place-content-center rounded-lg leading-none ${CELL[status(d)][0]} ${d === today ? 'ring-1 ring-white' : ''}`}>
              <span>{i + 1}</span><span className="h-2 text-[8px]">{CELL[status(d)][1]}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-zinc-400">
          {monthLogged.length} logged · {monthDays.filter((d) => status(d) === 'on').length} on target · avg {round(avg(monthLogged.map((d) => data.days.get(d)!.calories)))} kcal
        </p>
        <p className="text-xs text-zinc-500">✓ within 10% · ▼ under · ▲ over · tap a day to open it</p>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Bodyweight</h2>
        <p className="text-sm text-zinc-400 tabular-nums">
          {latest ? `${toUnit(latest.kg)} ${unit}` : 'No weigh-ins yet'} · BMI {round(bmi, 1)}
          {latest && weekAgo && ` · ${latest.kg > weekAgo.kg ? '+' : ''}${round(toUnit(latest.kg) - toUnit(weekAgo.kg), 1)} ${unit} in 7+ days`}
        </p>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (kgOk) void db.weights.put({ date: today, kg: kgNum }).then(() => setKg('')) }}>
          <input className="field" type="text" inputMode="decimal" placeholder={`Today’s weight (${unit})`} aria-label={`Today’s weight in ${unit}`} value={kg} onChange={(e) => setKg(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={!kgOk}>Log</button>
        </form>
        {kg !== '' && !kgOk && <p role="alert" className="text-sm text-red-300">Enter a weight between {toUnit(20)} and {toUnit(300)} {unit}</p>}
        <WeightTrend data={weights.slice(-90).map((w) => ({ ...w, kg: toUnit(w.kg) }))} />
        {weights.length > 0 && (
          <button type="button" className="min-h-11 text-sm underline" aria-expanded={history} onClick={() => setHistory(!history)}>{history ? 'Hide' : 'Show'} history</button>
        )}
        {history && [...weights].reverse().slice(0, 30).map((w) => (
          <p key={w.date} className="flex items-center text-sm tabular-nums">
            <span className="flex-1">{fmtDay(w.date)} · {toUnit(w.kg)} {unit}</span>
            <button type="button" className="min-h-10 px-2 text-xs text-red-300" onClick={() => void db.weights.delete(w.date)}>Delete</button>
          </p>
        ))}
      </section>
      <History onDay={onDay} proteinGoal={targets.proteinG} />
    </div>
  )
}

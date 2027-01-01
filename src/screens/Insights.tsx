import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Beef, Check, ChevronDown, ChevronLeft, ChevronRight, Droplets, Flame, Settings as Gear, Share2, ShieldCheck, TrendingUp, Zap } from 'lucide-react'
import { History } from '../components/History.tsx'
import { WeekBars, WeightTrend } from '../components/charts.tsx'
import { Segmented } from '../components/ui.tsx'
import { adherence } from '../lib/adherence.ts'
import { aggregateStepsByDay, effectiveStrideCm, getStepGoal } from '../lib/activity.ts'
import { evaluateAdaptiveCheckIn, markCheckInComplete } from '../lib/adaptiveCalories.ts'
import { addDays, dateKey, fmtDay, parseKey } from '../lib/date.ts'
import { toKg, toUnit, weightUnit } from '../lib/units.ts'
import { fiberGoal } from '../lib/prefs.ts'
import { loadHealthProfile, type HealthProfile } from '../lib/healthProfile.ts'
import { ReportImage } from '../components/Smart.tsx'
import { renderStreakShareCard, shareOrDownloadBlob, streakShareFilename } from '../lib/shareCard.ts'
import { db, saveGoals } from '../lib/db.ts'
import type { Profile, Targets } from '../lib/goals.ts'
import { round, sum, totals, type Macros } from '../lib/nutrition.ts'
import { APP_NAME } from '../lib/app.ts'

type InsightsTab = 'overview' | 'trends' | 'log'

const CELL = { none: 'text-zinc-600', under: 'bg-info/20 text-info', on: 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]', over: 'bg-carbs/25 text-carbs' } as const
const avg = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0)

export function Insights({ today, targets, profile, onDay, onSettings }: {
  today: string; targets: Targets; profile: Profile; onDay: (d: string) => void; onSettings: () => void
}) {
  const [tab, setTab] = useState<InsightsTab>('overview')
  const [range, setRange] = useState(7)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [kg, setKg] = useState('')
  const [history, setHistory] = useState(false)
  const [checkInNote, setCheckInNote] = useState('')
  const [streakNote, setStreakNote] = useState('')
  const [deletedWeight, setDeletedWeight] = useState<{ date: string; kg: number } | null>(null)
  const [healthProfile] = useState<HealthProfile>(loadHealthProfile)

  const data = useLiveQuery(async () => {
    const byDay = new Map<string, Macros[]>()
    for (const e of await db.entries.toArray()) byDay.set(e.date, [...(byDay.get(e.date) ?? []), totals(e)])
    return {
      days: new Map([...byDay].map(([d, list]) => [d, sum(list)])),
      goals: new Map((await db.dayGoals.toArray()).map((g) => [g.date, g])),
      water: new Map((await db.water.toArray()).map((w) => [w.date, w.ml])),
      stepLogs: await db.stepLogs.toArray(),
      workouts: await db.workoutSessions.orderBy('startedAt').reverse().limit(40).toArray(),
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

  let best = 0, run = 0, prev = ''
  for (const d of [...data.days.keys()].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  const streak = prev === today || prev === addDays(today, -1) ? run : 0

  const kpis = [
    { label: 'Avg calories', value: `${round(kcal)}`, hint: kcal ? `${kcal >= targets.calories ? '+' : ''}${round(kcal - targets.calories)} vs target` : 'No logs', Icon: Flame, tone: 'text-zinc-200' },
    { label: 'Avg protein', value: `${round(protein)} g`, hint: `${round((protein / (targets.proteinG || 1)) * 100)}% of target`, Icon: Beef, tone: 'text-protein' },
    { label: 'Logging streak', value: `${streak} day${streak === 1 ? '' : 's'}`, hint: `Best ${best} days`, Icon: Zap, tone: 'text-amber-300' },
    { label: 'Water · Fiber', value: `${round(avg(waterDays) / 1000, 1)} L`, hint: `${round(avg(meals.map((m) => m.fiberG)))} / ${fiberGoal()} g fiber`, Icon: Droplets, tone: 'text-sky-300' },
  ]
  const split = (p: number, c: number, f: number) => {
    const parts = [p * 4, c * 4, f * 9]
    const all = parts.reduce((a, b) => a + b, 0) || 1
    return parts.map((x) => round((x / all) * 100))
  }
  const actual = split(protein, avg(meals.map((m) => m.carbsG)), avg(meals.map((m) => m.fatG)))
  const goalSplit = split(targets.proteinG, targets.carbsG, targets.fatG)
  const points = (key: 'calories' | 'proteinG') => period.map((d) => ({ date: d, value: data.days.get(d)?.[key] ?? 0, target: data.goals.get(d)?.[key] ?? targets[key] }))

  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).filter((d) => data.days.has(d))
  const hit = week.filter((d) => data.days.get(d)!.proteinG >= targets.proteinG * 0.9).length
  const onTarget = week.filter((d) => adherence(data.days.get(d)!.calories, data.goals.get(d)?.calories ?? targets.calories) === 'on').length
  const checkIn = evaluateAdaptiveCheckIn({
    days: [...data.days].map(([date, m]) => ({ date, kcal: m.calories })),
    weights,
    profile,
    targets,
    diet: healthProfile.diet,
    today,
  })
  const weekCutoff = parseKey(addDays(today, -6)).getTime()
  const workouts7d = data.workouts.filter((w) => w.startedAt >= weekCutoff).length
  const report = `${APP_NAME} week: ${week.length}/7 days logged, calories on target ${onTarget}, protein goal hit ${hit}.`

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
    <div className="space-y-3.5">
      <header className="flex min-h-11 items-center">
        <h1 className="flex-1 px-1 text-lg font-bold">Insights</h1>
        <button type="button" className="icon-btn" aria-label="Settings" onClick={onSettings}><Gear size={20} /></button>
      </header>

      <Segmented
        label="Insights sections"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'overview', label: 'Overview' },
          { id: 'trends', label: 'Trends' },
          { id: 'log', label: 'Log' },
        ]}
      />

      {tab === 'overview' && (
        <div className="space-y-3.5">
          <div className="card grid grid-cols-2 divide-x divide-y divide-line overflow-hidden !p-0">
            {kpis.map(({ label, value, hint, Icon, tone }) => (
              <div key={label} className="p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-zinc-400">{label}</p>
                  <Icon size={14} className={tone} aria-hidden="true" />
                </div>
                <p className="mt-1.5 text-xl font-bold tracking-tight text-white tabular-nums">{value}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">{hint}</p>
              </div>
            ))}
          </div>

          <section className="card space-y-2.5 text-sm">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                <TrendingUp size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-bold leading-tight">Weekly adaptive check-in</h2>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {checkIn.estimatedMaintenance
                    ? `Est. maintenance ${checkIn.estimatedMaintenance} kcal · target ${checkIn.currentCalories} kcal`
                    : `${checkIn.loggedDaysCount}/14 logged days · ${checkIn.weighInsCount}/4 weigh-ins`}
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-zinc-300">{checkIn.reason}</p>
            {checkIn.safetyNote && (
              <p className="flex items-start gap-1.5 rounded-xl border border-line bg-raised px-2.5 py-1.5 text-[11px] leading-snug text-zinc-300">
                <ShieldCheck size={13} className="mt-0.5 shrink-0 text-zinc-200" aria-hidden="true" />
                <span>{checkIn.safetyNote}</span>
              </p>
            )}
            {checkIn.ready && checkIn.nextTargets && Math.abs(checkIn.deltaKcal) >= 30 && (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  className="btn btn-primary !min-h-10 text-xs"
                  onClick={() => {
                    void saveGoals(profile, checkIn.nextTargets!).then(() => {
                      markCheckInComplete(today)
                      setCheckInNote(`Target updated to ${checkIn.nextTargets!.calories} kcal/day.`)
                    })
                  }}
                >
                  Apply {checkIn.recommendedCalories} kcal
                </button>
                <button
                  type="button"
                  className="btn btn-ghost !min-h-10 text-xs"
                  onClick={() => {
                    markCheckInComplete(today)
                    setCheckInNote('Kept current calorie target for this week.')
                  }}
                >
                  Keep current
                </button>
              </div>
            )}
            {checkInNote && <p role="status" className="text-xs text-zinc-200">{checkInNote}</p>}
          </section>

          <section className="card space-y-3">
            <h2 className="text-sm font-bold">Macro split</h2>
            {([['You', actual], ['Goal', goalSplit]] as const).map(([who, v]) => (
              <div key={who} className="space-y-1.5 text-xs text-zinc-400">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-200">{who}</span>
                  <span className="flex items-center gap-2 tabular-nums">
                    <span><i className="mr-1 inline-block size-1.5 rounded-full bg-protein" />P {v[0]}%</span>
                    <span><i className="mr-1 inline-block size-1.5 rounded-full bg-carbs" />C {v[1]}%</span>
                    <span><i className="mr-1 inline-block size-1.5 rounded-full bg-pink-500" />F {v[2]}%</span>
                  </span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-raised">
                  {['#3987e5', '#c98500', '#ec4899'].map((c, i) => (
                    <span key={c} className="transition-[width] duration-500" style={{ width: `${v[i]}%`, background: c }} />
                  ))}
                </div>
              </div>
            ))}
          </section>

          <details className="card text-sm">
            <summary className="flex min-h-9 items-center justify-between gap-2 font-bold">
              <span>Weekly report &amp; share card</span>
              <ChevronDown size={16} className="summary-chevron text-zinc-400" aria-hidden="true" />
            </summary>
            <div className="space-y-2.5 pt-3">
              <p className="text-xs text-zinc-300">{report}</p>
              <ReportImage range={`${fmtDay(addDays(today, -6))} – ${fmtDay(today)}`}
                days={Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ kcal: data.days.get(d)?.calories ?? 0, goal: data.goals.get(d)?.calories ?? targets.calories }))}
                stats={[['Days logged', `${week.length}/7`], ['On target', `${onTarget}`], ['Protein hits', `${hit}`], ['Streak', `${streak}`]]}
                split={actual} />
              <button
                type="button"
                className="btn btn-ghost w-full text-xs"
                onClick={() => {
                  void renderStreakShareCard({
                    streak,
                    best,
                    avgKcal: kcal,
                    avgProtein: protein,
                    workouts7d,
                    rangeLabel: `${fmtDay(addDays(today, -6))} – ${fmtDay(today)}`,
                  }).then(async (blob) => {
                    if (!blob) return setStreakNote('Could not create card.')
                    const out = await shareOrDownloadBlob(blob, streakShareFilename())
                    setStreakNote(out === 'downloaded' ? 'Streak card downloaded.' : 'Streak card shared.')
                  })
                }}
              >
                <Share2 size={15} /> Share streak card
              </button>
              {streakNote && <p role="status" className="text-xs text-zinc-400">{streakNote}</p>}
            </div>
          </details>
        </div>
      )}

      {tab === 'trends' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 rounded-2xl border border-line bg-card p-1">
            {[7, 30].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={range === n}
                className={`min-h-9 rounded-xl text-xs font-semibold transition-colors ${range === n ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400 hover:text-zinc-200'}`}
                onClick={() => setRange(n)}
              >
                {n} Days
              </button>
            ))}
          </div>

          <WeekBars key={`c${range}`} title={`Calories · ${range} days`} unit="kcal" color="bg-[var(--color-cta-bg)]" data={points('calories')} />
          <WeekBars key={`p${range}`} title={`Protein · ${range} days`} unit="g" color="bg-protein" data={points('proteinG')} />
          <WeekBars key={`st${range}`} title={`Steps · ${range} days`} unit="steps" color="bg-info" data={stepPoints} />

          <section className="card space-y-3">
            <h2 className="text-sm font-bold">Bodyweight</h2>
            <p className="text-xs text-zinc-400 tabular-nums">
              {latest ? `${toUnit(latest.kg)} ${unit}` : 'No weigh-ins yet'} · BMI {round(bmi, 1)}
              {latest && weekAgo && ` · ${latest.kg > weekAgo.kg ? '+' : ''}${round(toUnit(latest.kg) - toUnit(weekAgo.kg), 1)} ${unit} in 7+ days`}
            </p>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (kgOk) void db.weights.put({ date: today, kg: kgNum }).then(() => setKg('')) }}>
              <input className="field !min-h-10" type="text" inputMode="decimal" placeholder={`Today’s weight (${unit})`} aria-label={`Today’s weight in ${unit}`} value={kg} onChange={(e) => setKg(e.target.value)} />
              <button type="submit" className="btn btn-primary !min-h-10" disabled={!kgOk}>Log</button>
            </form>
            {kg !== '' && !kgOk && <p role="alert" className="text-xs text-red-300">Enter a weight between {toUnit(20)} and {toUnit(300)} {unit}</p>}
            <WeightTrend data={weights.slice(-90).map((w) => ({ ...w, kg: toUnit(w.kg) }))} />
            {weights.length > 0 && (
              <button type="button" className="min-h-9 text-xs underline text-zinc-400" aria-expanded={history} onClick={() => setHistory(!history)}>{history ? 'Hide' : 'Show'} weigh-in history</button>
            )}
            {history && (
              <div className="divide-y divide-line">
                {[...weights].reverse().slice(0, 30).map((w) => (
                  <p key={w.date} className="flex items-center py-1.5 text-sm tabular-nums">
                    <span className="flex-1">{fmtDay(w.date)} · {toUnit(w.kg)} {unit}</span>
                    <button
                      type="button"
                      className="min-h-9 px-2.5 text-xs font-medium text-rose-400 hover:underline"
                      onClick={() => {
                        void db.weights.delete(w.date).then(() => setDeletedWeight(w))
                      }}
                    >
                      Delete
                    </button>
                  </p>
                ))}
              </div>
            )}
            {deletedWeight && (
              <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-line bg-raised px-3 py-2 text-xs text-zinc-200">
                <span>Removed {fmtDay(deletedWeight.date)} weigh-in</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="font-bold text-amber-300 hover:underline"
                    onClick={() => {
                      const row = deletedWeight
                      setDeletedWeight(null)
                      void db.weights.put(row)
                    }}
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    className="text-zinc-400 hover:text-white"
                    onClick={() => setDeletedWeight(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'log' && (
        <div className="space-y-3.5">
          <section className="card">
            <div className="flex items-center">
              <h2 className="flex-1 text-sm font-bold">{firstDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
              <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={18} /></button>
              <button type="button" className="icon-btn" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => moveMonth(1)}><ChevronRight size={18} /></button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="text-zinc-500">{d}</span>)}
              {Array.from({ length: (firstDate.getDay() + 6) % 7 }, (_, i) => <span key={`b${i}`} />)}
              {monthDays.map((d, i) => {
                const st = status(d)
                return (
                  <button key={d} type="button" disabled={d > today} aria-label={`Open ${fmtDay(d)}`} onClick={() => onDay(d)}
                    className={`icon-spring grid aspect-square place-content-center justify-items-center rounded-xl leading-none tabular-nums ${CELL[st]} ${d === today ? 'ring-1 ring-[var(--color-cta-bg)]' : ''}`}>
                    <span>{i + 1}</span>
                    <span className="flex h-2.5 items-center justify-center">
                      {st === 'on' && <Check size={9} strokeWidth={3} />}
                      {st === 'under' && <ArrowDown size={9} strokeWidth={2.5} />}
                      {st === 'over' && <ArrowUp size={9} strokeWidth={2.5} />}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              {monthLogged.length} logged · {monthDays.filter((d) => status(d) === 'on').length} on target · avg {round(avg(monthLogged.map((d) => data.days.get(d)!.calories)))} kcal
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1"><Check size={11} className="text-zinc-200" /> within 10%</span>
              <span className="inline-flex items-center gap-1"><ArrowDown size={11} className="text-info" /> under</span>
              <span className="inline-flex items-center gap-1"><ArrowUp size={11} className="text-carbs" /> over</span>
              <span>· tap a day to open it</span>
            </p>
          </section>

          <History onDay={onDay} proteinGoal={targets.proteinG} />
        </div>
      )}
    </div>
  )
}

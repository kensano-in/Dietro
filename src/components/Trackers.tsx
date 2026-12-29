import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Flame, Footprints, Link2, MapPin, Plus, Timer, Trash2 } from 'lucide-react'
import {
  SOURCE_META,
  STEP_GOAL_PRESETS,
  aggregateStepsByDay,
  computeStepStreak,
  effectiveStrideCm,
  estimateActiveMinutes,
  estimateStepCalories,
  formatDistance,
  getCustomStrideCm,
  getDistanceUnit,
  getStepGoal,
  isStepBurnEnabled,
  setCustomStrideCm,
  setStepBurnEnabled,
  setStepGoal,
  stepsToKm,
} from '../lib/activity.ts'
import { addDays, dateKey, fmtDay } from '../lib/date.ts'
import { addStepLog, db, migrateLegacyStepLogs, replaceDaySteps } from '../lib/db.ts'
import type { Profile } from '../lib/goals.ts'
import { WeekBars } from './charts.tsx'
import { ConnectedApps } from './ConnectedApps.tsx'
import { StepRing } from './StepRing.tsx'
import { Field, Segmented } from './ui.tsx'
import { WalkTracker } from './WalkTracker.tsx'

export type HealthTab = 'steps' | 'walk' | 'apps' | 'more'

type Kind = 'sleep' | 'glucose' | 'exercise'
interface Log { id: number; kind: Kind; date: string; value: number }
const KINDS: Record<Kind, [title: string, unit: string, max: number]> = {
  sleep: ['Sleep', 'hours', 24],
  glucose: ['Glucose', 'mg/dL', 600],
  exercise: ['Exercise', 'minutes', 600],
}
const GOALS: Partial<Record<Kind, number>> = { sleep: 8, exercise: 30 }
const QUICK: Record<Kind, number[]> = { sleep: [7, 8], glucose: [], exercise: [15, 30] }
const DEFAULT_HABITS = ['Eat protein', 'Eat fruit', 'Eat vegetables', 'Drink water', 'Move more', 'Sleep on time']
const createLogId = () => Date.now()

function load<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback } catch { return fallback }
}

/** Opens a pre-filled daily event; the phone's calendar does the ringing. */
function reminder(title: string, time: string) {
  const at = `${dateKey().replace(/-/g, '')}T${time.replace(':', '')}00`
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${at}/${at}`, recur: 'RRULE:FREQ=DAILY' })
  window.open(`https://calendar.google.com/calendar/render?${q.toString()}`, '_blank', 'noopener')
}

function Fasting() {
  const [start, setStart] = useState(() => Number(localStorage.getItem('fastStart')) || 0)
  const [goal, setGoal] = useState(() => Number(localStorage.getItem('fastGoal')) || 14)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  const mins = start ? Math.max(0, Math.floor((now - start) / 60_000)) : 0
  function toggle() {
    const next = start ? 0 : Date.now()
    localStorage.setItem('fastStart', String(next)); setStart(next); setNow(Date.now())
  }
  const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">⏱ Intermittent fasting</h3>
      {start > 0 && <p className="text-xs text-zinc-500">Started {clock(start)} · ends {clock(start + goal * 3_600_000)}</p>}
      <div className="relative mx-auto size-44">
        <svg viewBox="0 0 100 100" className="-rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="44" fill="none" strokeWidth="8" className="stroke-zinc-800" />
          <circle cx="50" cy="50" r="44" fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-accent" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - Math.min(100, (mins / (goal * 60)) * 100)} opacity={mins ? 1 : 0} />
        </svg>
        <p className="absolute inset-0 grid place-content-center text-center text-2xl font-bold tabular-nums">{Math.floor(mins / 60)}h {mins % 60}m<span className="block text-xs font-normal text-zinc-500">of {goal}h</span></p>
      </div>
      <div className="flex flex-wrap gap-2">
        {[12, 14, 16, 18].map((g) => (
          <button key={g} type="button" aria-pressed={goal === g} className={`btn ${goal === g ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { localStorage.setItem('fastGoal', String(g)); setGoal(g) }}>{g}:{24 - g}</button>
        ))}
        <button type="button" className="btn btn-ghost flex-1" onClick={toggle}>{start ? 'End fast' : 'Start fast'}</button>
      </div>
    </div>
  )
}

const SLOTS = [['Log breakfast', '09:00'], ['Log lunch', '13:00'], ['Log dinner', '20:00'], ['Drink water', '11:00'], ['Evening walk', '18:30'], ['Weigh in', '07:30']] as const

function Reminders() {
  const [state, setState] = useState<Record<string, { time: string; on: boolean }>>(() => load('reminders', {}))
  const set = (name: string, next: { time: string; on: boolean }) => {
    const all = { ...state, [name]: next }
    localStorage.setItem('reminders', JSON.stringify(all)); setState(all)
    if (next.on && 'Notification' in window) void Notification.requestPermission()
  }
  return (
    <section className="card space-y-2">
      <h3 className="font-semibold">🔔 Reminders</h3>
      {SLOTS.map(([name, def]) => {
        const r = state[name] ?? { time: def, on: false }
        return (
          <div key={name} className="flex items-center gap-2 border-t border-line pt-2 text-sm">
            <span className="flex-1">{name}</span>
            <input type="time" className="field !w-28 !px-2" aria-label={`${name} time`} value={r.time} onChange={(e) => set(name, { ...r, time: e.target.value })} />
            <button type="button" aria-label={`Add ${name} to calendar`} className="icon-btn" onClick={() => reminder(name, r.time)}>📅</button>
            <input type="checkbox" className="size-5 accent-accent" aria-label={`${name} in-app reminder`} checked={r.on} onChange={(e) => set(name, { ...r, on: e.target.checked })} />
          </div>
        )
      })}
      <p className="text-xs text-zinc-500">The switch notifies only while Thali is open. Use 📅 for reminders that ring when it’s closed.</p>
    </section>
  )
}

function MoreHealth() {
  const today = dateKey()
  const [logs, setLogs] = useState<Log[]>(() => load<Log[]>('trackers', []).filter((l) => l.kind in KINDS))
  const [kind, setKind] = useState<Kind>('sleep')
  const [value, setValue] = useState('')
  const [habits, setHabits] = useState<Record<string, string[]>>(() => load('habits', {}))
  const [list, setList] = useState<string[]>(() => load('habitList', DEFAULT_HABITS))
  const [habit, setHabit] = useState('')
  const [editing, setEditing] = useState(false)

  const [title, unit, max] = KINDS[kind]
  const n = Number(value)
  const save = (next: Log[]) => { localStorage.setItem('trackers', JSON.stringify(next)); setLogs(next) }
  const addLog = (entryValue: number) => {
    save([{ id: createLogId(), kind, date: today, value: entryValue }, ...logs].slice(0, 600))
  }
  const saveList = (next: string[]) => { localStorage.setItem('habitList', JSON.stringify(next)); setList(next) }
  const done = (habits[today] ?? []).filter((h) => list.includes(h))
  const streak = (h: string) => { let c = 0; while (habits[addDays(today, -c - (habits[today]?.includes(h) ? 0 : 1))]?.includes(h)) c++; return c }

  return (
    <div className="space-y-3">
      <section className="card">
        <Fasting />
      </section>

      <section className="card space-y-2">
        <div className="grid grid-cols-3 gap-1">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} className={`min-h-10 rounded-xl text-xs font-semibold ${kind === k ? 'bg-accent text-black' : 'bg-raised'}`} onClick={() => { setKind(k); setValue('') }}>{KINDS[k][0]}</button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (n > 0 && n <= max) { addLog(n); setValue('') } }}>
          <input className="field" inputMode="decimal" aria-label={`${title} in ${unit}`} placeholder={`${title} (${unit})`} value={value} onChange={(e) => setValue(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={!(n > 0 && n <= max)}>Log</button>
        </form>
        {(() => {
          const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
            const v = logs.filter((l) => l.kind === kind && l.date === d)
            return kind === 'glucose' ? v[0]?.value ?? 0 : v.reduce((t, l) => t + l.value, 0)
          })
          const goal = GOALS[kind]
          const top = Math.max(1, goal ?? 0, ...week)
          return (
            <>
              {goal && <>
                <p className="text-sm tabular-nums">Today: {week[6]!.toLocaleString('en-IN')} / {goal.toLocaleString('en-IN')} {unit}</p>
                <div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full bg-accent transition-[width]" style={{ width: `${Math.min(100, (week[6]! / goal) * 100)}%` }} /></div>
              </>}
              <div className="flex gap-2">{QUICK[kind].map((q) => <button key={q} type="button" className="btn btn-ghost flex-1 text-xs" onClick={() => addLog(q)}>+{q} {unit}</button>)}</div>
              <div className="flex h-12 items-end gap-1" aria-label="Last 7 days">{week.map((v, i) => <span key={i} className="flex-1 rounded-t bg-accent/70" style={{ height: `${Math.max(4, (v / top) * 100)}%` }} />)}</div>
            </>
          )
        })()}
        {logs.filter((l) => l.kind === kind).slice(0, 7).map((l) => (
          <p key={l.id} className="flex items-center text-sm">
            <span className="flex-1">{fmtDay(l.date)} · {l.value} {unit}</span>
            <button type="button" className="min-h-9 px-2 text-zinc-500" aria-label="Delete entry" onClick={() => save(logs.filter((x) => x.id !== l.id))}>×</button>
          </p>
        ))}
      </section>

      <section className="card space-y-2">
        <h3 className="font-semibold">Today’s habits · {done.length}/{list.length}</h3>
        <div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full bg-accent transition-[width]" style={{ width: `${(done.length / (list.length || 1)) * 100}%` }} /></div>
        <div className="flex flex-wrap gap-2">
          {list.map((h) => (
            <button key={h} type="button" aria-pressed={done.includes(h)} className={`min-h-10 rounded-full px-3 text-xs ${done.includes(h) ? 'bg-accent text-black' : 'bg-raised'}`}
              onClick={() => { if (editing) return saveList(list.filter((x) => x !== h)); const next = { ...habits, [today]: done.includes(h) ? done.filter((x) => x !== h) : [...done, h] }; localStorage.setItem('habits', JSON.stringify(next)); setHabits(next) }}>{h}{editing ? ' ×' : streak(h) > 1 ? ` · ${streak(h)}🔥` : ''}</button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const h = habit.trim(); if (h && !list.includes(h)) saveList([...list, h].slice(0, 20)); setHabit('') }}>
          <input className="field" maxLength={30} placeholder="Add custom habit" aria-label="New habit" value={habit} onChange={(e) => setHabit(e.target.value)} />
          <button type="submit" className="btn btn-ghost">Add</button>
          <button type="button" className="btn btn-ghost" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
        </form>
      </section>

      <Reminders />
    </div>
  )
}

export function Trackers({
  profile,
  initialTab = 'steps',
}: {
  profile?: Profile
  initialTab?: HealthTab
}) {
  const today = dateKey()
  const [tab, setTab] = useState<HealthTab>(initialTab)
  const [range, setRange] = useState<7 | 30>(7)
  const [stepInput, setStepInput] = useState('')
  const [logMode, setLogMode] = useState<'add' | 'set'>('add')
  const [goal, setGoalState] = useState(getStepGoal)
  const [customStride, setCustomStrideState] = useState<string>(() => {
    const s = getCustomStrideCm()
    return s === null ? '' : String(s)
  })
  const [distUnit, setDistUnit] = useState<'km' | 'mi'>(getDistanceUnit)
  const [burnOn, setBurnOn] = useState(isStepBurnEnabled)

  const heightCm = profile?.heightCm ?? 170
  const weightKg = profile?.weightKg ?? 70
  const sex = profile?.sex ?? 'male'
  const strideCm = customStride ? Number(customStride) || effectiveStrideCm(heightCm, sex) : effectiveStrideCm(heightCm, sex)

  useEffect(() => {
    void migrateLegacyStepLogs()
  }, [])

  const rawLogs = useLiveQuery(() => db.stepLogs.orderBy('createdAt').reverse().toArray(), [])
  const logs = rawLogs ?? []

  const dayTotals = aggregateStepsByDay(logs, weightKg, strideCm)
  const todayStats = dayTotals.get(today) ?? {
    date: today,
    steps: 0,
    distanceKm: 0,
    activeMin: 0,
    calories: 0,
    sources: [],
  }
  const streak = computeStepStreak(dayTotals, goal, today)
  const chartData = Array.from({ length: range }, (_, i) => {
    const d = addDays(today, i - range + 1)
    return { date: d, value: dayTotals.get(d)?.steps ?? 0, target: goal }
  })

  const remainingSteps = Math.max(0, goal - todayStats.steps)
  const goalPct = Math.min(100, Math.round((todayStats.steps / Math.max(1, goal)) * 100))

  function updateGoal(next: number) {
    setGoalState(setStepGoal(next))
  }

  async function submitSteps(e: React.FormEvent) {
    e.preventDefault()
    const n = Math.round(Number(stepInput))
    if (!Number.isFinite(n) || n <= 0 || n > 200_000) return
    const km = stepsToKm(n, strideCm)
    const kcal = estimateStepCalories(n, weightKg, strideCm)
    const min = estimateActiveMinutes(n)
    if (logMode === 'set') {
      await replaceDaySteps(today, n, 'manual', { distanceKm: km, calories: kcal, activeMin: min, note: 'Daily total set' })
    } else {
      await addStepLog({ date: today, steps: n, source: 'manual', distanceKm: km, calories: kcal, activeMin: min })
    }
    setStepInput('')
  }

  async function quickAdd(n: number) {
    navigator.vibrate?.(10)
    await addStepLog({
      date: today,
      steps: n,
      source: 'manual',
      distanceKm: stepsToKm(n, strideCm),
      calories: estimateStepCalories(n, weightKg, strideCm),
      activeMin: estimateActiveMinutes(n),
    })
  }

  return (
    <div className="space-y-3">
      <header className="flex min-h-11 items-center justify-between px-1">
        <h1 className="text-lg font-bold">Health &amp; Activity</h1>
        <button
          type="button"
          className="btn btn-ghost min-h-9 !px-2.5 text-xs"
          onClick={() => setTab(tab === 'apps' ? 'steps' : 'apps')}
        >
          <Link2 size={14} className="text-accent" /> {tab === 'apps' ? 'Steps' : 'Apps'}
        </button>
      </header>

      <Segmented
        label="Health sections"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'steps', label: 'Steps' },
          { id: 'walk', label: 'Walk' },
          { id: 'apps', label: 'Apps' },
          { id: 'more', label: 'More' },
        ]}
      />

      {tab === 'steps' && (
        <div className="space-y-3">
          <section className="card space-y-4" aria-label="Daily step summary">
            <StepRing
              value={todayStats.steps}
              max={goal}
              label="Daily steps"
              valueText={`${todayStats.steps.toLocaleString('en-IN')} of ${goal.toLocaleString('en-IN')} steps (${goalPct}%)`}
            >
              <Footprints size={18} className="mx-auto mb-0.5 text-accent" />
              <p className="text-3xl font-bold tabular-nums">{todayStats.steps.toLocaleString('en-IN')}</p>
              <p className="text-xs text-zinc-500">/ {goal.toLocaleString('en-IN')} steps</p>
              <p className="mt-1 text-xs font-semibold text-accent">
                {remainingSteps === 0 ? 'Goal reached ✓' : `${remainingSteps.toLocaleString('en-IN')} left`}
              </p>
            </StepRing>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-raised p-2.5">
                <MapPin size={14} className="mx-auto mb-0.5 text-info" />
                <p className="text-sm font-bold tabular-nums">{formatDistance(todayStats.distanceKm, distUnit)}</p>
                <p className="text-[10px] text-zinc-500">Distance</p>
              </div>
              <div className="rounded-xl bg-raised p-2.5">
                <Timer size={14} className="mx-auto mb-0.5 text-accent" />
                <p className="text-sm font-bold tabular-nums">{todayStats.activeMin} min</p>
                <p className="text-[10px] text-zinc-500">Active</p>
              </div>
              <div className="rounded-xl bg-raised p-2.5">
                <Flame size={14} className="mx-auto mb-0.5 text-carbs" />
                <p className="text-sm font-bold tabular-nums">{todayStats.calories} kcal</p>
                <p className="text-[10px] text-zinc-500">Est. burn</p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-line pt-2.5 text-xs text-zinc-400">
              <span>Streak: <strong className="text-white tabular-nums">{streak.current}d</strong> · Best {streak.best}d</span>
              <button
                type="button"
                className="font-semibold text-accent"
                onClick={() => setTab('walk')}
              >
                Start live walk →
              </button>
            </div>
          </section>

          <section className="card space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              {[500, 1000, 2500].map((n) => (
                <button key={n} type="button" className="btn btn-ghost text-xs tabular-nums" onClick={() => void quickAdd(n)}>
                  <Plus size={14} /> {n.toLocaleString('en-IN')}
                </button>
              ))}
            </div>

            <form className="flex gap-2" onSubmit={(e) => void submitSteps(e)}>
              <input
                className="field"
                type="text"
                inputMode="numeric"
                aria-label={logMode === 'add' ? 'Steps to add' : 'Set today total steps'}
                placeholder={logMode === 'add' ? 'Add steps (e.g. 1200)' : 'Set today total (e.g. 8450)'}
                value={stepInput}
                onChange={(e) => setStepInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button type="submit" className="btn btn-primary" disabled={!Number(stepInput)}>
                {logMode === 'add' ? 'Add' : 'Set'}
              </button>
            </form>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                aria-pressed={logMode === 'add'}
                className={`min-h-8 rounded-full px-3 ${logMode === 'add' ? 'bg-raised font-semibold text-white' : 'text-zinc-500'}`}
                onClick={() => setLogMode('add')}
              >
                Add to total
              </button>
              <button
                type="button"
                aria-pressed={logMode === 'set'}
                className={`min-h-8 rounded-full px-3 ${logMode === 'set' ? 'bg-raised font-semibold text-white' : 'text-zinc-500'}`}
                onClick={() => setLogMode('set')}
              >
                Replace today’s total
              </button>
              <button
                type="button"
                className="ml-auto text-info"
                onClick={() => setTab('apps')}
              >
                Sync app
              </button>
            </div>
          </section>

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {([7, 30] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={range === r}
                  className={`btn min-h-9 text-xs ${range === r ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setRange(r)}
                >
                  {r} Days
                </button>
              ))}
            </div>
            <WeekBars key={`s${range}`} title={`Steps · ${range} days`} unit="steps" color="bg-accent" data={chartData} />
          </div>

          <details className="card">
            <summary className="min-h-10 font-semibold">Step goal &amp; walking settings</summary>
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap gap-1.5">
                {STEP_GOAL_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={goal === p}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold tabular-nums ${goal === p ? 'bg-accent text-black' : 'bg-raised text-zinc-300'}`}
                    onClick={() => updateGoal(p)}
                  >
                    {(p / 1000)}k
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Custom goal (steps)">
                  <input
                    className="field"
                    type="number"
                    min={1000}
                    max={100000}
                    step={500}
                    value={goal}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (v >= 1000 && v <= 100000) updateGoal(v)
                    }}
                  />
                </Field>
                <Field label={`Stride length (cm) · auto ${effectiveStrideCm(heightCm, sex)}`}>
                  <input
                    className="field"
                    type="number"
                    min={40}
                    max={120}
                    placeholder={String(effectiveStrideCm(heightCm, sex))}
                    value={customStride}
                    onChange={(e) => {
                      setCustomStrideState(e.target.value)
                      const v = Number(e.target.value)
                      if (e.target.value === '') setCustomStrideCm(null)
                      else if (v >= 40 && v <= 120) setCustomStrideCm(v)
                    }}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['km', 'mi'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={distUnit === u}
                    className={`btn min-h-10 text-xs ${distUnit === u ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => {
                      localStorage.setItem('dUnit', u)
                      setDistUnit(u)
                    }}
                  >
                    Distance: {u === 'km' ? 'Kilometres (km)' : 'Miles (mi)'}
                  </button>
                ))}
              </div>
              <label className="flex min-h-11 items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  className="size-5 accent-accent"
                  checked={burnOn}
                  onChange={(e) => {
                    setBurnOn(e.target.checked)
                    setStepBurnEnabled(e.target.checked)
                  }}
                />
                <span>
                  Add estimated walking burn to Today’s remaining calories
                  <span className="block text-[11px] text-zinc-500">Conservative estimate (~0.57 kcal/kg/km)</span>
                </span>
              </label>
            </div>
          </details>

          <section className="card space-y-2">
            <h3 className="text-sm font-bold">Recent step activity</h3>
            {logs.length === 0 ? (
              <p className="py-3 text-center text-xs text-zinc-500">No steps logged yet. Use quick-add, start a live walk, or connect a health app.</p>
            ) : (
              <ul className="divide-y divide-line">
                {logs.slice(0, 12).map((l) => {
                  const meta = SOURCE_META[l.source]
                  return (
                    <li key={l.id} className="flex items-center gap-2 py-2 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 font-medium tabular-nums">
                          <span>{l.steps.toLocaleString('en-IN')} steps</span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                            style={{ background: `${meta.color}33`, color: meta.color }}
                          >
                            {meta.short}
                          </span>
                        </p>
                        <p className="truncate text-xs text-zinc-500">
                          {fmtDay(l.date)}
                          {l.distanceKm ? ` · ${formatDistance(l.distanceKm, distUnit)}` : ''}
                          {l.calories ? ` · ${l.calories} kcal` : ''}
                          {l.note ? ` · ${l.note}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Delete step entry"
                        onClick={() => void db.stepLogs.delete(l.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === 'walk' && (
        <WalkTracker today={today} strideCm={strideCm} weightKg={weightKg} stepGoal={goal} />
      )}

      {tab === 'apps' && <ConnectedApps onImported={() => setTab('steps')} />}

      {tab === 'more' && <MoreHealth />}
    </div>
  )
}

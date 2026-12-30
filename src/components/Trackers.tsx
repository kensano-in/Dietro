import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Bell,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Footprints,
  MapPin,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react'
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
import { APP_NAME, formatCount } from '../lib/app.ts'
import { addDays, dateKey, fmtDay, parseKey } from '../lib/date.ts'
import { addStepLog, db, migrateLegacyStepLogs, replaceDaySteps } from '../lib/db.ts'
import type { Profile } from '../lib/goals.ts'
import { WeekBars } from './charts.tsx'
import { ConnectedApps } from './ConnectedApps.tsx'
import { StepRing } from './StepRing.tsx'
import { Field, Segmented, TimePill, ToggleSwitch } from './ui.tsx'
import { WalkTracker } from './WalkTracker.tsx'

export type HealthTab = 'steps' | 'walk' | 'apps' | 'more'

type Kind = 'sleep' | 'glucose' | 'exercise'
interface Log { id: number; kind: Kind; date: string; value: number }
interface ReminderEntry { time: string; on: boolean }
interface FastRecord { date: string; durationMin: number; goalHours: number }

const KINDS: Record<Kind, [title: string, unit: string, max: number]> = {
  sleep: ['Sleep', 'hrs', 24],
  glucose: ['Glucose', 'mg/dL', 600],
  exercise: ['Exercise', 'min', 600],
}
const GOALS: Partial<Record<Kind, number>> = { sleep: 8, exercise: 30 }
const SLEEP_CHIPS = [6, 6.5, 7, 7.5, 8, 9] as const
const EXERCISE_CHIPS = [15, 30, 45, 60] as const
const FAST_PRESETS = [12, 14, 16, 18, 20] as const
const DEFAULT_HABITS = ['Eat protein', 'Eat fruit', 'Eat vegetables', 'Drink water', 'Move more', 'Sleep on time']
const DEFAULT_REMINDERS: readonly [string, string][] = [
  ['Log breakfast', '09:00'],
  ['Log lunch', '13:00'],
  ['Log dinner', '20:00'],
  ['Drink water', '11:00'],
  ['Evening walk', '18:30'],
  ['Weigh in', '07:30'],
]
const DEFAULT_REMINDER_NAMES = new Set(DEFAULT_REMINDERS.map(([n]) => n))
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

function formatEndTime(targetMs: number): string {
  const target = new Date(targetMs)
  const now = new Date()
  const isToday = target.toDateString() === now.toDateString()
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const isTomorrow = target.toDateString() === tomorrow.toDateString()
  const timeStr = target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (isToday) return `today ${timeStr}`
  if (isTomorrow) return `tomorrow ${timeStr}`
  return `${target.toLocaleDateString([], { weekday: 'short' })} ${timeStr}`
}

function fastingStage(hours: number): { label: string; note: string; color: string } {
  if (hours >= 18) return { label: 'Ketosis', note: 'Deep fat oxidation', color: 'text-emerald-400' }
  if (hours >= 12) return { label: 'Fat Burning', note: 'Glycogen depleting', color: 'text-amber-400' }
  return { label: 'Digesting', note: 'Using recent meal fuel', color: 'text-zinc-300' }
}

function computeFastStreak(history: FastRecord[], today: string): number {
  const days = new Set(history.map((h) => h.date))
  let streak = 0
  let cursor = days.has(today) ? today : addDays(today, -1)
  while (days.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

function Fasting() {
  const today = dateKey()
  const [start, setStart] = useState(() => Number(localStorage.getItem('fastStart')) || 0)
  const [goal, setGoal] = useState(() => Number(localStorage.getItem('fastGoal')) || 16)
  const [history, setHistory] = useState<FastRecord[]>(() => load<FastRecord[]>('fastHistory', []))
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const mins = start ? Math.max(0, Math.floor((now - start) / 60_000)) : 0
  const elapsedHours = mins / 60
  const targetEndMs = (start || now) + goal * 3_600_000
  const stage = fastingStage(elapsedHours)
  const fastStreak = computeFastStreak(history, today)

  function toggle() {
    if (start) {
      if (mins >= goal * 60) {
        const nextHistory = [{ date: today, durationMin: mins, goalHours: goal }, ...history].slice(0, 90)
        localStorage.setItem('fastHistory', JSON.stringify(nextHistory))
        setHistory(nextHistory)
      }
      localStorage.setItem('fastStart', '0')
      setStart(0)
    } else {
      const next = Date.now()
      localStorage.setItem('fastStart', String(next))
      setStart(next)
    }
    setNow(Date.now())
  }

  const startClock = start ? new Date(start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock size={18} className="text-accent" />
          <h3 className="font-bold text-white">Intermittent fasting</h3>
        </div>
        {start > 0 && (
          <span className={`text-xs font-semibold ${stage.color}`}>
            {stage.label}
          </span>
        )}
      </div>

      <StepRing
        value={mins}
        max={goal * 60}
        label="Fasting progress"
        valueText={`${Math.floor(mins / 60)} hours ${mins % 60} minutes of ${goal} hours`}
        size="12rem"
        thickness={10}
      >
        <p className="text-2xl font-bold text-white tabular-nums">
          {Math.floor(mins / 60)}h {mins % 60}m
        </p>
        <p className="text-xs text-zinc-400">of {goal}h goal</p>
        <p className="mt-1 text-[11px] font-medium text-emerald-400">
          {start > 0 ? stage.note : 'Ready to start'}
        </p>
      </StepRing>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        {start > 0 ? (
          <span>Started {startClock} · Ends {formatEndTime(targetEndMs)}</span>
        ) : (
          <span>If started now · ends {formatEndTime(targetEndMs)}</span>
        )}
        <span className="tabular-nums text-zinc-500">
          {history.length} done{fastStreak > 0 ? ` · ${fastStreak}d streak` : ''}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Fasting schedule">
        {FAST_PRESETS.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={goal === g}
            className={`min-h-9 whitespace-nowrap rounded-lg text-xs font-semibold tabular-nums transition-colors ${
              goal === g ? 'bg-accent text-black' : 'bg-raised text-zinc-300'
            }`}
            onClick={() => {
              localStorage.setItem('fastGoal', String(g))
              setGoal(g)
            }}
          >
            {g}:{24 - g}
          </button>
        ))}
      </div>

      <button type="button" className={`btn w-full ${start ? 'btn-ghost' : 'btn-primary'}`} onClick={toggle}>
        {start ? 'End fast' : 'Start fast'}
      </button>
    </div>
  )
}

function Reminders() {
  const [state, setState] = useState<Record<string, ReminderEntry>>(() => load('reminders', {}))
  const [adding, setAdding] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newTime, setNewTime] = useState('15:00')
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  )

  const set = (name: string, next: ReminderEntry) => {
    const all = { ...state, [name]: next }
    localStorage.setItem('reminders', JSON.stringify(all))
    setState(all)
    if (next.on && perm === 'default' && 'Notification' in window) {
      void Notification.requestPermission().then(setPerm)
    }
  }

  function removeCustom(name: string) {
    const next = { ...state }
    delete next[name]
    localStorage.setItem('reminders', JSON.stringify(next))
    setState(next)
  }

  function addCustom(e: React.FormEvent) {
    e.preventDefault()
    const clean = newTitle.trim()
    if (!clean) return
    set(clean, { time: newTime, on: true })
    setNewTitle('')
    setAdding(false)
  }

  function requestPermission() {
    if (!('Notification' in window)) return
    void Notification.requestPermission().then(setPerm)
  }

  const customNames = Object.keys(state).filter((k) => !DEFAULT_REMINDER_NAMES.has(k))
  const allRows: [string, string, boolean][] = [
    ...DEFAULT_REMINDERS.map(([name, def]) => [name, def, false] as [string, string, boolean]),
    ...customNames.map((name) => [name, state[name]?.time ?? '12:00', true] as [string, string, boolean]),
  ]

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell size={18} className="text-accent" />
          <h3 className="font-bold text-white">Reminders</h3>
        </div>
        {perm === 'granted' ? (
          <span className="text-[11px] font-medium text-emerald-400">Notifications: Allowed</span>
        ) : perm === 'unsupported' ? (
          <span className="text-[11px] text-zinc-500">Calendar only</span>
        ) : (
          <button
            type="button"
            className="text-[11px] font-semibold text-amber-400 hover:text-amber-300"
            onClick={requestPermission}
          >
            {perm === 'denied' ? 'Notifications: Blocked' : 'Notifications: Off — Enable'}
          </button>
        )}
      </div>

      <div className="divide-y divide-line">
        {allRows.map(([name, def, isCustom]) => {
          const r = state[name] ?? { time: def, on: false }
          return (
            <div key={name} className="flex min-h-14 items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <span className="block truncate font-medium text-zinc-100">{name}</span>
                {isCustom && (
                  <button
                    type="button"
                    className="text-[10px] text-zinc-500 hover:text-red-300"
                    onClick={() => removeCustom(name)}
                  >
                    Remove
                  </button>
                )}
              </div>
              <TimePill
                value={r.time}
                label={`${name} time`}
                onChange={(time) => set(name, { ...r, time })}
              />
              <button
                type="button"
                aria-label={`Add ${name} to device calendar`}
                className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-700/60 bg-zinc-800/80 p-2 text-zinc-200 transition-colors hover:bg-zinc-700"
                onClick={() => reminder(name, r.time)}
              >
                <CalendarPlus size={16} />
              </button>
              <ToggleSwitch
                checked={r.on}
                label={`${name} in-app reminder`}
                onChange={(on) => set(name, { ...r, on })}
              />
            </div>
          )
        })}
      </div>

      {adding ? (
        <form className="space-y-2 border-t border-line pt-3" onSubmit={addCustom}>
          <div className="flex gap-2">
            <input
              className="field !min-h-10 text-sm"
              maxLength={32}
              placeholder="Reminder title (e.g. Take vitamins)"
              aria-label="Custom reminder title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <TimePill value={newTime} label="Custom reminder time" onChange={setNewTime} />
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost min-h-9 flex-1 text-xs" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary min-h-9 flex-1 text-xs" disabled={!newTitle.trim()}>
              Save reminder
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="btn btn-ghost min-h-9 w-full text-xs"
          onClick={() => setAdding(true)}
        >
          <Plus size={14} /> Add custom reminder
        </button>
      )}

      <p className="text-xs leading-relaxed text-zinc-500">
        In-app switches notify while {APP_NAME} is open. Tap the calendar icon to save a recurring alert on your device.
      </p>
    </section>
  )
}

function WellnessTab() {
  const today = dateKey()
  const [logs, setLogs] = useState<Log[]>(() => load<Log[]>('trackers', []).filter((l) => l.kind in KINDS))
  const [kind, setKind] = useState<Kind>('sleep')
  const [value, setValue] = useState('')
  const [habits, setHabits] = useState<Record<string, string[]>>(() => load('habits', {}))
  const [list, setList] = useState<string[]>(() => load('habitList', DEFAULT_HABITS))
  const [habit, setHabit] = useState('')
  const [addingHabit, setAddingHabit] = useState(false)
  const [editing, setEditing] = useState(false)
  const [pickedBar, setPickedBar] = useState<number | null>(null)

  const [title, unit, max] = KINDS[kind]
  const n = Number(value)
  const save = (next: Log[]) => { localStorage.setItem('trackers', JSON.stringify(next)); setLogs(next) }

  // Sleep always replaces today's entry so chips & form stay clean (prior days preserved).
  const logValue = (entryValue: number) => {
    const clean = kind === 'sleep'
      ? logs.filter((l) => !(l.kind === 'sleep' && l.date === today))
      : logs
    save([{ id: createLogId(), kind, date: today, value: entryValue }, ...clean].slice(0, 600))
  }

  const saveList = (next: string[]) => { localStorage.setItem('habitList', JSON.stringify(next)); setList(next) }
  const done = (habits[today] ?? []).filter((h) => list.includes(h))
  const streak = (h: string) => {
    let c = 0
    while (habits[addDays(today, -c - (habits[today]?.includes(h) ? 0 : 1))]?.includes(h)) c++
    return c
  }

  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const weekValues = weekDates.map((d) => {
    const matching = logs.filter((l) => l.kind === kind && l.date === d)
    if (kind === 'sleep' || kind === 'glucose') return matching[0]?.value ?? 0
    return matching.reduce((t, l) => t + l.value, 0)
  })
  const todayValue = weekValues[6]!
  const goal = GOALS[kind]
  const top = Math.max(1, goal ?? 0, ...weekValues)
  const selectedDayIdx = pickedBar ?? 6

  return (
    <div className="space-y-3">
      <section className="card">
        <Fasting />
      </section>

      <section className="card space-y-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-900 p-1">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              className={`min-h-9 whitespace-nowrap rounded-lg text-xs font-semibold transition-colors ${
                kind === k ? 'bg-accent text-black' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              onClick={() => { setKind(k); setValue(''); setPickedBar(null) }}
            >
              {KINDS[k][0]}
            </button>
          ))}
        </div>

        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (n > 0 && n <= max) { logValue(n); setValue('') } }}>
          <input
            className="field"
            inputMode="decimal"
            aria-label={`${title} in ${unit}`}
            placeholder={kind === 'sleep' ? `Set today (${unit})` : `${title} (${unit})`}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!(n > 0 && n <= max)}>
            {kind === 'sleep' && todayValue > 0 ? 'Update' : 'Log'}
          </button>
        </form>

        {goal && (
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between text-sm tabular-nums">
              <span className="font-semibold text-white">
                Today: {todayValue > 0 ? `${todayValue.toLocaleString()} ${unit}` : 'Not logged'}
              </span>
              <span className="text-xs text-zinc-400">goal {goal} {unit}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                style={{ width: `${Math.min(100, (todayValue / goal) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {kind === 'sleep' && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-zinc-400">Set for today (replaces previous entry)</p>
            <div className="grid grid-cols-6 gap-1.5">
              {SLEEP_CHIPS.map((h) => {
                const active = todayValue === h
                return (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={active}
                    className={`min-h-9 whitespace-nowrap rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      active ? 'bg-accent text-black' : 'bg-raised text-zinc-300 hover:text-white'
                    }`}
                    onClick={() => logValue(h)}
                  >
                    {h}h
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {kind === 'exercise' && (
          <div className="grid grid-cols-4 gap-1.5">
            {EXERCISE_CHIPS.map((m) => (
              <button
                key={m}
                type="button"
                className="btn btn-ghost min-h-9 !px-1 text-xs tabular-nums"
                onClick={() => logValue(m)}
              >
                +{m}m
              </button>
            ))}
          </div>
        )}

        {/* Labeled 7-day strip */}
        <div className="space-y-1.5 border-t border-line pt-3">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-zinc-300">Last 7 days</span>
            <span className="text-zinc-400 tabular-nums">
              {selectedDayIdx === 6 ? 'Today' : fmtDay(weekDates[selectedDayIdx]!)}: {weekValues[selectedDayIdx]} {unit}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5" aria-label={`Last 7 days of ${title}`}>
            {weekDates.map((d, i) => {
              const v = weekValues[i]!
              const isToday = i === 6
              const pct = v > 0 ? Math.max(12, Math.round((v / top) * 100)) : 0
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setPickedBar(i)}
                  aria-label={`${fmtDay(d)}: ${v} ${unit}`}
                  className="flex flex-col items-center gap-1 rounded-lg py-1 transition-colors hover:bg-zinc-900"
                >
                  <div className="flex h-12 w-full items-end justify-center">
                    {v > 0 ? (
                      <span
                        className={`w-full max-w-5 rounded-t ${isToday ? 'bg-emerald-500' : 'bg-emerald-500/60'}`}
                        style={{ height: `${pct}%` }}
                      />
                    ) : (
                      <span className="size-1.5 rounded-full bg-zinc-700" />
                    )}
                  </div>
                  <span className={`text-[11px] ${isToday ? 'font-bold text-emerald-400' : 'text-zinc-500'}`}>
                    {parseKey(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {logs.filter((l) => l.kind === kind).slice(0, 7).map((l) => (
          <p key={l.id} className="flex items-center border-t border-line/60 pt-2 text-sm">
            <span className="flex-1 tabular-nums text-zinc-200">
              {fmtDay(l.date)} · {l.value} {unit}
            </span>
            <button
              type="button"
              className="min-h-9 px-2 text-zinc-500 hover:text-red-300"
              aria-label={`Delete ${title} entry`}
              onClick={() => save(logs.filter((x) => x.id !== l.id))}
            >
              ×
            </button>
          </p>
        ))}
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white">
            Today’s habits <span className="font-normal text-zinc-400 tabular-nums">· {done.length}/{list.length}</span>
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="btn btn-ghost min-h-8 !px-2.5 text-xs"
              onClick={() => setAddingHabit((v) => !v)}
            >
              <Plus size={13} /> New
            </button>
            <button
              type="button"
              aria-pressed={editing}
              className={`btn min-h-8 !px-2.5 text-xs ${editing ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setEditing(!editing)}
            >
              {editing ? 'Done' : 'Edit'}
            </button>
          </div>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${(done.length / (list.length || 1)) * 100}%` }}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {list.map((h) => {
            const checked = done.includes(h)
            const s = streak(h)
            return (
              <button
                key={h}
                type="button"
                aria-pressed={checked}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                  checked
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-zinc-800 bg-raised text-zinc-200 hover:border-zinc-700'
                }`}
                onClick={() => {
                  if (editing) return saveList(list.filter((x) => x !== h))
                  const next = { ...habits, [today]: checked ? done.filter((x) => x !== h) : [...done, h] }
                  localStorage.setItem('habits', JSON.stringify(next))
                  setHabits(next)
                }}
              >
                {editing ? (
                  <span className="text-red-300">×</span>
                ) : checked ? (
                  <CheckCircle2 size={15} className="shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Circle size={15} className="shrink-0 text-zinc-500" aria-hidden="true" />
                )}
                <span>{h}</span>
                {!editing && s > 0 && (
                  <span className="text-[10px] text-zinc-400 tabular-nums">{s}d</span>
                )}
              </button>
            )
          })}
        </div>

        {addingHabit && (
          <form
            className="flex gap-2 border-t border-line pt-3"
            onSubmit={(e) => {
              e.preventDefault()
              const h = habit.trim()
              if (h && !list.includes(h)) saveList([...list, h].slice(0, 20))
              setHabit('')
              setAddingHabit(false)
            }}
          >
            <input
              className="field !min-h-10 text-sm"
              maxLength={30}
              placeholder="New habit name"
              aria-label="New habit"
              value={habit}
              onChange={(e) => setHabit(e.target.value)}
            />
            <button type="submit" className="btn btn-primary min-h-10 text-xs" disabled={!habit.trim()}>Add</button>
          </form>
        )}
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
  const autoStride = effectiveStrideCm(heightCm, sex)
  const strideCm = customStride ? Number(customStride) || autoStride : autoStride

  useEffect(() => {
    void migrateLegacyStepLogs()
  }, [])

  const rawLogs = useLiveQuery(async () => (await db.stepLogs.toArray()).sort((a, b) => b.createdAt - a.createdAt), [])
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
    <div className="space-y-3 pb-4">
      <header className="flex min-h-11 items-center px-1">
        <h1 className="text-lg font-bold text-white">Health &amp; Activity</h1>
      </header>

      <Segmented
        label="Health sections"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'steps', label: 'Steps' },
          { id: 'walk', label: 'Walk' },
          { id: 'apps', label: 'Apps' },
          { id: 'more', label: 'Wellness' },
        ]}
      />

      {tab === 'steps' && (
        <div className="space-y-3">
          <section className="card space-y-4" aria-label="Daily step summary">
            <StepRing
              value={todayStats.steps}
              max={goal}
              label="Daily steps"
              valueText={`${formatCount(todayStats.steps)} of ${formatCount(goal)} steps (${goalPct}%)`}
              thickness={10}
            >
              <Footprints size={18} className="mx-auto mb-0.5 text-accent" />
              <p className="text-3xl font-bold text-white tabular-nums">{formatCount(todayStats.steps)}</p>
              <p className="text-xs text-zinc-400">/ {formatCount(goal)} steps</p>
              <p className="mt-1 text-xs font-semibold text-emerald-400">
                {remainingSteps === 0 ? 'Goal reached ✓' : `${formatCount(remainingSteps)} left`}
              </p>
            </StepRing>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-raised p-2.5">
                <MapPin size={14} className="mx-auto mb-0.5 text-info" />
                <p className="text-sm font-bold text-white tabular-nums">{formatDistance(todayStats.distanceKm, distUnit)}</p>
                <p className="text-[10px] text-zinc-400">Distance</p>
              </div>
              <div className="rounded-xl bg-raised p-2.5">
                <Timer size={14} className="mx-auto mb-0.5 text-accent" />
                <p className="text-sm font-bold text-white tabular-nums">{formatCount(todayStats.activeMin)} min</p>
                <p className="text-[10px] text-zinc-400">Active</p>
              </div>
              <div className="rounded-xl bg-raised p-2.5">
                <Flame size={14} className="mx-auto mb-0.5 text-carbs" />
                <p className="text-sm font-bold text-white tabular-nums">{formatCount(todayStats.calories)} kcal</p>
                <p className="text-[10px] text-zinc-400">Est. burn</p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-line pt-2.5 text-xs text-zinc-400">
              <span>Streak: <strong className="text-white tabular-nums">{streak.current}d</strong> · Best {streak.best}d</span>
              <button
                type="button"
                className="font-semibold text-emerald-400"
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
                  <Plus size={14} /> {formatCount(n)}
                </button>
              ))}
            </div>

            <form className="flex gap-2" onSubmit={(e) => void submitSteps(e)}>
              <input
                className="field"
                type="text"
                inputMode="numeric"
                aria-label={logMode === 'add' ? 'Steps to add' : 'Set today total steps'}
                placeholder={logMode === 'add' ? 'Add steps (e.g. 1,200)' : 'Set today total (e.g. 8,450)'}
                value={stepInput}
                onChange={(e) => setStepInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button type="submit" className="btn btn-primary" disabled={!Number(stepInput)}>
                {logMode === 'add' ? 'Add' : 'Set'}
              </button>
            </form>

            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-0.5 rounded-lg bg-zinc-900 p-1" role="group" aria-label="Step entry mode">
                <button
                  type="button"
                  aria-pressed={logMode === 'add'}
                  className={`min-h-8 whitespace-nowrap rounded-md px-2.5 transition-colors ${
                    logMode === 'add' ? 'bg-zinc-800 font-semibold text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  onClick={() => setLogMode('add')}
                >
                  Add to total
                </button>
                <button
                  type="button"
                  aria-pressed={logMode === 'set'}
                  className={`min-h-8 whitespace-nowrap rounded-md px-2.5 transition-colors ${
                    logMode === 'set' ? 'bg-zinc-800 font-semibold text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  onClick={() => setLogMode('set')}
                >
                  Replace today’s total
                </button>
              </div>
              <button
                type="button"
                className="shrink-0 whitespace-nowrap font-semibold text-info"
                onClick={() => setTab('apps')}
              >
                Sync app →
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
            <WeekBars
              key={`s${range}`}
              title={`Steps · ${range} days`}
              unit="steps"
              color="bg-emerald-500"
              data={chartData}
              emptyHint="Log steps or start a walk to see your trend"
            />
          </div>

          <details className="card">
            <summary className="min-h-10 font-semibold text-white">Step goal &amp; walking settings</summary>
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap gap-1.5">
                {STEP_GOAL_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={goal === p}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold tabular-nums transition-colors ${
                      goal === p ? 'bg-accent text-black' : 'bg-raised text-zinc-300'
                    }`}
                    onClick={() => updateGoal(p)}
                  >
                    {p / 1000}k
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 items-start gap-2">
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
                <div className="min-w-0">
                  <Field label="Stride length (cm)">
                    <input
                      className="field"
                      type="number"
                      min={40}
                      max={120}
                      placeholder={String(autoStride)}
                      value={customStride}
                      onChange={(e) => {
                        setCustomStrideState(e.target.value)
                        const v = Number(e.target.value)
                        if (e.target.value === '') setCustomStrideCm(null)
                        else if (v >= 40 && v <= 120) setCustomStrideCm(v)
                      }}
                    />
                  </Field>
                  <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">Auto: {autoStride} cm</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['km', 'mi'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={distUnit === u}
                    className={`btn min-h-10 whitespace-nowrap !px-2 text-xs ${distUnit === u ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => {
                      localStorage.setItem('dUnit', u)
                      setDistUnit(u)
                    }}
                  >
                    {u === 'km' ? 'Kilometres (km)' : 'Miles (mi)'}
                  </button>
                ))}
              </div>
              <div className="flex min-h-11 items-center justify-between gap-3 pt-1">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-zinc-100">Add estimated walking burn to Today’s remaining calories</p>
                  <p className="text-[11px] text-zinc-500">Conservative estimate (~0.57 kcal/kg/km)</p>
                </div>
                <ToggleSwitch
                  checked={burnOn}
                  label="Add estimated walking burn to Today's remaining calories"
                  onChange={(next) => {
                    setBurnOn(next)
                    setStepBurnEnabled(next)
                  }}
                />
              </div>
            </div>
          </details>

          <section className="card space-y-2">
            <h3 className="text-sm font-bold text-white">Recent step activity</h3>
            {logs.length === 0 ? (
              <p className="py-3 text-center text-xs text-zinc-500">No steps logged yet. Use quick-add, start a live walk, or import from a health app.</p>
            ) : (
              <ul className="divide-y divide-line">
                {logs.slice(0, 12).map((l) => {
                  const meta = SOURCE_META[l.source]
                  return (
                    <li key={l.id} className="flex items-center gap-2 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 font-medium text-white tabular-nums">
                          <span>{formatCount(l.steps)} steps</span>
                          <span className="text-[11px] font-medium" style={{ color: meta.color }}>
                            {meta.short}
                          </span>
                        </p>
                        <p className="truncate text-xs text-zinc-400">
                          {fmtDay(l.date)}
                          {l.distanceKm ? ` · ${formatDistance(l.distanceKm, distUnit)}` : ''}
                          {l.calories ? ` · ${formatCount(l.calories)} kcal` : ''}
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

      {tab === 'more' && <WellnessTab />}
    </div>
  )
}

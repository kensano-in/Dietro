import { useEffect, useState } from 'react'
import {
  Bell,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  X,
} from 'lucide-react'
import { APP_NAME } from '../lib/app.ts'
import { addDays, dateKey, fmtClockTime, fmtDay, parseKey } from '../lib/date.ts'
import { StepRing } from './StepRing.tsx'
import { TimePill, ToggleSwitch } from './ui.tsx'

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

/** Builds a pre-filled daily event URL; the phone's calendar does the ringing. */
function reminderUrl(title: string, time: string): string {
  const at = `${dateKey().replace(/-/g, '')}T${time.replace(':', '')}00`
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${at}/${at}`, recur: 'RRULE:FREQ=DAILY' })
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}

function formatEndTime(targetMs: number): string {
  const target = new Date(targetMs)
  const now = new Date()
  const isToday = target.toDateString() === now.toDateString()
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const isTomorrow = target.toDateString() === tomorrow.toDateString()
  const timeStr = fmtClockTime(target)
  if (isToday) return `today ${timeStr}`
  if (isTomorrow) return `tomorrow ${timeStr}`
  return `${target.toLocaleDateString('en-GB', { weekday: 'short' })} ${timeStr}`
}

function fastingStage(hours: number): { label: string; note: string; color: string } {
  if (hours >= 18) return { label: 'Ketosis', note: 'Deep fat oxidation', color: 'text-white' }
  if (hours >= 12) return { label: 'Fat Burning', note: 'Glycogen depleting', color: 'text-amber-300' }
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

  const startClock = start ? fmtClockTime(start) : ''

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock size={17} className="text-zinc-200" />
          <h3 className="text-sm font-bold text-white">Intermittent fasting</h3>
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
        size="11.5rem"
        thickness={9}
      >
        <p className="text-2xl font-bold text-white tabular-nums">
          {Math.floor(mins / 60)}h {mins % 60}m
        </p>
        <p className="text-xs text-zinc-400">of {goal}h goal</p>
        <p className="mt-1 text-[11px] font-medium text-zinc-200">
          {start > 0 ? stage.note : 'Ready to start'}
        </p>
      </StepRing>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        {start > 0 ? (
          <span>Started {startClock} · Ends {formatEndTime(targetEndMs)}</span>
        ) : (
          <span>If started now · ends {formatEndTime(targetEndMs)}</span>
        )}
        <span className="text-zinc-500 tabular-nums">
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
              goal === g ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'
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
  const activeInAppCount = allRows.filter(([name]) => state[name]?.on).length

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell size={17} className="text-zinc-200" />
          <h3 className="text-sm font-bold text-white">Reminders</h3>
        </div>
        {perm === 'granted' ? (
          <span className="text-[11px] font-medium text-zinc-300">In-app allowed</span>
        ) : perm === 'unsupported' ? (
          <span className="text-[11px] text-zinc-500">Calendar alerts only</span>
        ) : (
          <button
            type="button"
            className="text-[11px] font-semibold text-amber-400 hover:text-amber-300"
            onClick={requestPermission}
          >
            {perm === 'denied' ? 'Blocked in browser' : 'Enable alerts'}
          </button>
        )}
      </div>

      <p className="rounded-xl border border-line bg-raised px-3 py-2 text-[11px] leading-relaxed text-zinc-400">
        {perm === 'unsupported' || perm === 'denied'
          ? `Browser notifications aren’t active here. Use the calendar button on any row to add a reliable repeating alert to your phone.`
          : activeInAppCount > 0
            ? `${activeInAppCount} in-app switch${activeInAppCount === 1 ? '' : 'es'} active — they only fire while ${APP_NAME} stays open. For guaranteed rings when closed, tap the calendar icon.`
            : `In-app switches only notify while ${APP_NAME} is open. For guaranteed background alerts, tap the calendar icon on any row.`}
      </p>

      <div className="divide-y divide-line">
        {allRows.map(([name, def, isCustom]) => {
          const r = state[name] ?? { time: def, on: false }
          return (
            <div key={name} className="flex min-h-13 items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <span className="block truncate font-medium text-zinc-100">{name}</span>
                {isCustom && (
                  <button
                    type="button"
                    className="min-h-8 text-[11px] text-zinc-400 hover:text-red-300"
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
              <a
                href={reminderUrl(name, r.time)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Add ${name} to device calendar`}
                className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-raised p-2 text-zinc-200 transition-colors hover:border-zinc-500"
              >
                <CalendarPlus size={16} />
              </a>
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
    </section>
  )
}

export function WellnessTab() {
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
  const [undoLog, setUndoLog] = useState<Log | null>(null)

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
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-raised p-1">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              className={`min-h-9 whitespace-nowrap rounded-lg text-xs font-semibold transition-colors ${
                kind === k ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400 hover:text-zinc-200'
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
            <div className="h-1.5 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-[var(--color-cta-bg)] transition-[width] duration-300"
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
                      active ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300 hover:text-white'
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
                  className="flex flex-col items-center gap-1 rounded-lg py-1 transition-colors hover:bg-raised"
                >
                  <div className="flex h-12 w-full items-end justify-center">
                    {v > 0 ? (
                      <span
                        className={`w-full max-w-5 rounded-t ${isToday ? 'bg-[var(--color-cta-bg)]' : 'bg-zinc-500'}`}
                        style={{ height: `${pct}%` }}
                      />
                    ) : (
                      <span className="size-1.5 rounded-full bg-line" />
                    )}
                  </div>
                  <span className={`text-[11px] ${isToday ? 'font-bold text-white' : 'text-zinc-500'}`}>
                    {parseKey(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {logs.filter((l) => l.kind === kind).slice(0, 7).map((l) => (
          <div key={l.id} className="flex items-center border-t border-line pt-2 text-sm">
            <span className="flex-1 text-zinc-200 tabular-nums">
              {fmtDay(l.date)} · {l.value} {unit}
            </span>
            <button
              type="button"
              className="grid size-9 place-items-center rounded-lg text-zinc-500 hover:bg-raised hover:text-red-300"
              aria-label={`Delete ${title} entry`}
              onClick={() => {
                setUndoLog(l)
                save(logs.filter((x) => x.id !== l.id))
              }}
            >
              <X size={14} />
            </button>
          </div>
        ))}
        {undoLog && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-raised px-3 py-2 text-xs text-zinc-200">
            <span>Removed {fmtDay(undoLog.date)} entry</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="font-bold text-white underline underline-offset-2"
                onClick={() => {
                  save([undoLog, ...logs].slice(0, 600))
                  setUndoLog(null)
                }}
              >
                Undo
              </button>
              <button type="button" aria-label="Dismiss" className="text-zinc-500 hover:text-zinc-300" onClick={() => setUndoLog(null)}>
                <X size={13} />
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">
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

        <div className="h-1.5 overflow-hidden rounded-full bg-raised">
          <div
            className="h-full rounded-full bg-[var(--color-cta-bg)] transition-[width] duration-300"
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
                    ? 'border-[var(--color-cta-bg)]/60 bg-white/10 text-white'
                    : 'border-line bg-raised text-zinc-200 hover:border-zinc-500'
                }`}
                onClick={() => {
                  if (editing) return saveList(list.filter((x) => x !== h))
                  const next = { ...habits, [today]: checked ? done.filter((x) => x !== h) : [...done, h] }
                  localStorage.setItem('habits', JSON.stringify(next))
                  setHabits(next)
                }}
              >
                {editing ? (
                  <X size={13} className="shrink-0 text-red-300" aria-hidden="true" />
                ) : checked ? (
                  <CheckCircle2 size={15} className="shrink-0 text-white" aria-hidden="true" />
                ) : (
                  <Circle size={15} className="shrink-0 text-zinc-500" aria-hidden="true" />
                )}
                <span>{h}</span>
                {!editing && s > 0 && (
                  <span className="text-[11px] text-zinc-400 tabular-nums">{s}d</span>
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

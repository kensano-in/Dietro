import { useEffect, useState } from 'react'
import { addDays, dateKey, fmtDay } from '../lib/date.ts'
import { mealName } from '../lib/prefs.ts'

type Kind = 'steps' | 'sleep' | 'glucose' | 'exercise'
interface Log { id: number; kind: Kind; date: string; value: number }
const KINDS: Record<Kind, [title: string, unit: string, max: number]> = {
  steps: ['Steps', 'steps', 100_000], sleep: ['Sleep', 'hours', 24], glucose: ['Glucose', 'mg/dL', 600], exercise: ['Exercise', 'minutes', 600],
}
const GOALS: Partial<Record<Kind, number>> = { steps: 8000, sleep: 8, exercise: 30 }
const QUICK: Record<Kind, number[]> = { steps: [1000, 2500], sleep: [7, 8], glucose: [], exercise: [15, 30] }
const DEFAULT_HABITS = ['Eat protein', 'Eat fruit', 'Eat vegetables', 'Drink water', 'Move more', 'Sleep on time']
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

const SLOTS = [['Log breakfast', '09:00'], ['Log lunch', '13:00'], ['Log dinner', '20:00'], ['Drink water', '11:00'], ['Weigh in', '07:30']] as const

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

export function Trackers() {
  const today = dateKey()
  const [logs, setLogs] = useState<Log[]>(() => load('trackers', []))
  const [kind, setKind] = useState<Kind>('steps')
  const [value, setValue] = useState('')
  const [habits, setHabits] = useState<Record<string, string[]>>(() => load('habits', {}))
  const [title, unit, max] = KINDS[kind]
  const n = Number(value)
  const save = (next: Log[]) => { localStorage.setItem('trackers', JSON.stringify(next)); setLogs(next) }
  const [list, setList] = useState<string[]>(() => load('habitList', DEFAULT_HABITS))
  const [habit, setHabit] = useState('')
  const [editing, setEditing] = useState(false)
  const saveList = (next: string[]) => { localStorage.setItem('habitList', JSON.stringify(next)); setList(next) }
  const done = (habits[today] ?? []).filter((h) => list.includes(h))
  const streak = (h: string) => { let n = 0; while (habits[addDays(today, -n - (habits[today]?.includes(h) ? 0 : 1))]?.includes(h)) n++; return n }
  return (
    <div className="space-y-3">
      <h1 className="px-2 py-2 text-lg font-bold">Health</h1>
      <p className="card !p-3 text-xs text-zinc-400">Google Fit and Health Connect can’t be read by this web app, so enter values here.</p>
        <section className="card">
        <Fasting />
        </section>
        <section className="card space-y-2">
          <div className="grid grid-cols-4 gap-1">
            {(Object.keys(KINDS) as Kind[]).map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} className={`min-h-10 rounded-xl text-xs ${kind === k ? 'bg-accent text-black' : 'bg-raised'}`} onClick={() => { setKind(k); setValue('') }}>{KINDS[k][0]}</button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (n > 0 && n <= max) { save([{ id: Date.now(), kind, date: today, value: n }, ...logs].slice(0, 600)); setValue('') } }}>
            <input className="field" inputMode="decimal" aria-label={`${title} in ${unit}`} placeholder={title === 'Steps' ? 'Steps walked' : `${title} (${unit})`} value={value} onChange={(e) => setValue(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={!(n > 0 && n <= max)}>Log</button>
          </form>
          {(() => {
            const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
              const v = logs.filter((l) => l.kind === kind && l.date === d)
              return kind === 'glucose' ? v[0]?.value ?? 0 : v.reduce((t, l) => t + l.value, 0)
            })
            const goal = GOALS[kind]
            const max = Math.max(1, goal ?? 0, ...week)
            return (
              <>
                {goal && <><p className="text-sm tabular-nums">Today: {week[6]!.toLocaleString('en-IN')} / {goal.toLocaleString('en-IN')} {unit}</p>
                  <div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full bg-accent transition-[width]" style={{ width: `${Math.min(100, (week[6]! / goal) * 100)}%` }} /></div></>}
                <div className="flex gap-2">{QUICK[kind].map((q) => <button key={q} type="button" className="btn btn-ghost flex-1 text-xs" onClick={() => save([{ id: Date.now(), kind, date: today, value: q }, ...logs].slice(0, 600))}>+{q} {unit}</button>)}</div>
                <div className="flex h-12 items-end gap-1" aria-label="Last 7 days">{week.map((v, i) => <span key={i} className="flex-1 rounded-t bg-accent/70" style={{ height: `${Math.max(4, (v / max) * 100)}%` }} />)}</div>
              </>
            )
          })()}
          {logs.filter((l) => l.kind === kind).slice(0, 7).map((l) => (
            <p key={l.id} className="flex items-center text-sm"><span className="flex-1">{fmtDay(l.date)} · {l.value} {unit}</span>
              <button type="button" className="min-h-9 px-2 text-zinc-500" aria-label="Delete entry" onClick={() => save(logs.filter((x) => x.id !== l.id))}>×</button></p>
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

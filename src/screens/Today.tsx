import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Droplet, Footprints, Plus, Settings as Gear, Trash2 } from 'lucide-react'
import { MEALS, type Meal } from '../../shared/schema.ts'
import { fiberGoal, mealName } from '../lib/prefs.ts'
import {
  effectiveStrideCm,
  estimateStepCalories,
  formatDistance,
  getDistanceUnit,
  getStepGoal,
  isStepBurnEnabled,
  stepsToKm,
} from '../lib/activity.ts'
import type { HealthTab } from '../components/Trackers.tsx'
import { DayScore, Usual } from '../components/Smart.tsx'
import { CountUp } from '../components/CountUp.tsx'
import { WeekStrip } from '../components/WeekStrip.tsx'
import { Coach, Templates } from '../components/Extras.tsx'
import { addEntries, addWater, db, type Entry } from '../lib/db.ts'
import { addDays, dayTitle } from '../lib/date.ts'
import type { Profile, Targets } from '../lib/goals.ts'
import { displayQty, displayUnit, round, sum, totals } from '../lib/nutrition.ts'
import { formatCount } from '../lib/app.ts'

function Ring({ consumed, target, protein, carbs, fat }: { consumed: number; target: number; protein: number; carbs: number; fat: number }) {
  const r = 84
  const c = 2 * Math.PI * r
  const left = target - round(consumed)
  const over = left < 0
  return (
    <div className="relative mx-auto size-72">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="100" cy="100" r={r} fill="none" strokeWidth="8" className="stroke-zinc-800" />
        {consumed > 0 && (
          <circle cx="100" cy="100" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
            className={`transition-[stroke-dashoffset] duration-500 ${over ? 'stroke-carbs' : 'stroke-accent'}`}
            strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, consumed / target))} />
        )}
        {([[80, protein, '#3987e5'], [72, carbs, '#c98500'], [64, fat, '#ec4899']] as const).map(([rad, part, color]) => (
          <g key={rad} fill="none" strokeWidth="6">
            <circle cx="100" cy="100" r={rad} stroke={color} opacity="0.18" />
            {part > 0 && <circle cx="100" cy="100" r={rad} stroke={color} strokeLinecap="round" className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
              strokeDasharray={2 * Math.PI * rad} strokeDashoffset={2 * Math.PI * rad * (1 - Math.min(1, part))} />}
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center tabular-nums">
        <p className="text-3xl font-bold tabular-nums"><CountUp value={round(consumed)} /></p>
        <p className="text-sm text-zinc-500">/ {target} kcal</p>
        <p className={`mt-1 text-sm font-semibold ${over ? 'text-carbs' : 'text-accent'}`}>
          {over ? `${-left} over` : `${left} remaining`}
        </p>
      </div>
    </div>
  )
}

function Bar({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-zinc-400">{label}</p>
      <p className="text-sm font-bold tabular-nums">{round(value)}<span className="font-normal text-zinc-500">/{target}g</span>
        </p>
      <p className="h-4 truncate text-xs text-carbs tabular-nums">{round(value) > target ? `+${round(value) - target}g` : ''}</p>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(target, round(value))}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full" style={{ background: color, width: `${target ? Math.min(100, (value / target) * 100) : 0}%` }} />
      </div>
    </div>
  )
}

export function Today({ date, today, targets, profile, onDate, onLog, onEdit, onSettings, onActivity }: {
  date: string; today: string; targets: Targets; profile: Profile
  onDate: (d: string) => void; onLog: (m: Meal) => void; onEdit: (e: Entry) => void; onSettings: () => void; onActivity: (tab?: HealthTab) => void
}) {
  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date])
  const water = useLiveQuery(async () => (await db.water.get(date))?.ml ?? 0, [date]) ?? 0
  const daySteps = useLiveQuery(() => db.stepLogs.where('date').equals(date).toArray(), [date]) ?? []
  const goal = useLiveQuery(() => db.dayGoals.get(date), [date])
  const before = useLiveQuery(() => db.entries.where('date').equals(addDays(date, -1)).sortBy('createdAt'), [date])
  const [removed, setRemoved] = useState<Entry | null>(null)
  useEffect(() => {
    if (!removed) return
    const id = window.setTimeout(() => setRemoved(null), 5000)
    return () => window.clearTimeout(id)
  }, [removed])
  const cup = Number(localStorage.getItem('cup')) || 250
  const [exact, setExact] = useState<string | null>(null)
  const [closed, setClosed] = useState<Meal[]>([])
  // Ignore rows left over from the previous date while the query updates.
  const list = (entries ?? []).filter((e) => e.date === date)
  const total = sum(list.map(totals))
  const stepGoal = getStepGoal()
  const strideCm = effectiveStrideCm(profile.heightCm, profile.sex)
  const distUnit = getDistanceUnit()
  const stepsToday = daySteps.filter((s) => s.date === date).reduce((acc, s) => acc + s.steps, 0)
  const distanceKm = daySteps.filter((s) => s.date === date).reduce((acc, s) => acc + (s.distanceKm ?? stepsToKm(s.steps, strideCm)), 0)
  const activeBurn = daySteps.filter((s) => s.date === date).reduce((acc, s) => acc + (s.calories ?? estimateStepCalories(s.steps, profile.weightKg, strideCm)), 0)
  const burnEnabled = isStepBurnEnabled()
  const baseCalorieTarget = date !== today && goal?.date === date ? goal.calories : targets.calories
  const calorieTarget = baseCalorieTarget + (burnEnabled ? activeBurn : 0)

  if (!entries) {
    return (
      <div className="animate-pulse space-y-3 motion-reduce:animate-none" aria-label="Loading">
        {['h-11', 'h-80', 'h-28', 'h-20', 'h-20'].map((h, i) => <div key={i} className={`rounded-2xl bg-card ${h}`} />)}
      </div>
    )
  }

  return (
    <div className="space-y-3 pb-8">
      <header className="flex items-center">
        <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => onDate(addDays(date, -1))}><ChevronLeft /></button>
        <h1 className="min-w-0 flex-1 text-center text-lg font-bold">
          <button type="button" className="min-h-11 rounded-xl px-3" onClick={() => onDate(today)}>{dayTitle(date, today)}</button>
        </h1>
        <button type="button" className="icon-btn" aria-label="Next day" disabled={date >= today} onClick={() => onDate(addDays(date, 1))}><ChevronRight /></button>
        <button type="button" className="icon-btn" aria-label="Settings" onClick={onSettings}><Gear size={20} /></button>
      </header>
      <WeekStrip date={date} today={today} onDay={onDate} />

      <section className="card" aria-label="Daily summary">
        <Ring consumed={total.calories} target={calorieTarget} protein={total.proteinG / (targets.proteinG || 1)} carbs={total.carbsG / (targets.carbsG || 1)} fat={total.fatG / (targets.fatG || 1)} />
        <div className="mt-4 grid grid-cols-3 gap-3">
          <Bar label="Protein" value={total.proteinG} target={targets.proteinG} color="#3987e5" />
          <Bar label="Carbs" value={total.carbsG} target={targets.carbsG} color="#c98500" />
          <Bar label="Fat" value={total.fatG} target={targets.fatG} color="#ec4899" />
        </div>
        <p className="mt-2 text-center text-xs text-zinc-500 tabular-nums">
          Fiber {round(total.fiberG)} / {fiberGoal()} g
          {burnEnabled && activeBurn > 0 ? ` · +${activeBurn} kcal walking` : ''}
        </p>
      </section>

      {entries && <DayScore total={total} kcalGoal={calorieTarget} proteinGoal={targets.proteinG} water={water} waterGoal={targets.waterMl} />}
      {date === today && <Usual date={date} />}


      <section className="card !p-3" aria-label="Water">
        <div className="mb-2 flex items-center gap-2">
        <Droplet className="shrink-0 text-info" size={20} />
        <button type="button" className="min-h-9 whitespace-nowrap rounded-lg px-1 text-sm font-bold tabular-nums active:bg-raised" onClick={() => setExact(exact === null ? String(water) : null)}>{water}<span className="font-normal text-zinc-500"> / {targets.waterMl} ml</span></button>
        {water >= 6_000 && <span className="text-xs text-carbs">Max 6L</span>}
        {water >= targets.waterMl && <span className="ml-auto text-xs font-semibold text-info">Goal reached ✓</span>}
        </div>
        {exact !== null && (
          <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (Number(exact) > 6000) return; void addWater(date, Math.round(Number(exact) || 0) - water); setExact(null) }}>
            <input className="field" type="text" inputMode="numeric" maxLength={4} aria-label="Exact water in ml" value={exact}
              onChange={(e) => setExact(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''))} />
            <button type="submit" className="btn btn-primary" disabled={Number(exact) > 6000}>Set</button>
            <button type="button" className="btn btn-ghost" onClick={() => { void addWater(date, -water); setExact(null) }}>Reset</button>
          </form>
        )}
        {exact !== null && Number(exact) > 6000 && <p role="alert" className="mb-2 text-xs text-red-300">Daily water limit is 6,000 ml</p>}
        <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-raised">
          <div className="h-full rounded-full bg-info transition-[width] duration-300" style={{ width: `${Math.min(100, (water / (targets.waterMl || 1)) * 100)}%` }} />
        </div>
        <div className="grid grid-cols-[3rem_1fr_1fr] gap-2">
        <button type="button" className="btn btn-ghost !px-2.5" aria-label={`Remove ${cup} ml`} disabled={!water} onClick={() => void addWater(date, -cup)}>−{cup}</button>
        <button type="button" className="btn btn-ghost !px-2.5" disabled={water >= 6_000} onClick={() => { navigator.vibrate?.(10); void addWater(date, cup) }}>+{cup}ml</button>
        <button type="button" className="btn btn-ghost !px-2.5" disabled={water >= 6_000} onClick={() => void addWater(date, cup * 2)}>+{cup * 2}ml</button>
        </div>
      </section>

      <section className="card !p-3" aria-label="Steps and activity">
        <div className="mb-2 flex items-center gap-2">
          <Footprints className="shrink-0 text-accent" size={20} />
          <button
            type="button"
            className="min-h-9 whitespace-nowrap rounded-lg px-1 text-left text-sm font-bold tabular-nums active:bg-raised"
            onClick={() => onActivity('steps')}
          >
            {formatCount(stepsToday)}<span className="font-normal text-zinc-500"> / {formatCount(stepGoal)} steps</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost ml-auto min-h-9 !px-3 text-xs"
            onClick={() => onActivity('walk')}
          >
            Walk
          </button>
        </div>
        <div className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label="Daily step goal" aria-valuemin={0} aria-valuemax={stepGoal} aria-valuenow={Math.min(stepGoal, stepsToday)}>
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.min(100, (stepsToday / (stepGoal || 1)) * 100)}%` }} />
        </div>
        <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
          <span>{formatDistance(distanceKm, distUnit)} · {activeBurn} kcal burned</span>
          <button type="button" className="font-medium text-accent" onClick={() => onActivity('apps')}>
            Sync app
          </button>
        </div>
      </section>

      {MEALS.map((meal) => {
        const items = list.filter((e) => e.meal === meal)
        const name = mealName(meal)
        return (
          <section key={meal} className="card !py-2" aria-label={name}>
            <div className="flex items-center gap-2">
              <h2 className="min-w-0 flex-1 font-bold">
                <button type="button" className="min-h-11 w-full text-left" aria-expanded={!closed.includes(meal)}
                  onClick={() => setClosed((c) => (c.includes(meal) ? c.filter((m) => m !== meal) : [...c, meal]))}>
                  {name} {items.length > 0 && <span className="text-xs text-zinc-500">{closed.includes(meal) ? '▸' : '▾'}</span>}
                  {items.length > 0 && (
                    <span className="block text-xs font-normal text-zinc-500 tabular-nums">
                      P {round(sum(items.map(totals)).proteinG)} · C {round(sum(items.map(totals)).carbsG)} · F {round(sum(items.map(totals)).fatG)}
                    </span>
                  )}
                </button>
              </h2>
              <span className="text-sm text-zinc-400 tabular-nums">{round(sum(items.map(totals)).calories)} kcal</span>
              <button type="button" className="icon-btn -mr-2 !text-accent" aria-label={`Add to ${name}`} onClick={() => onLog(meal)}><Plus /></button>
            </div>
            {entries && items.length === 0 && (() => {
              const prev = (before ?? []).filter((e) => e.meal === meal && e.date === addDays(date, -1))
              return prev.length > 0 && (
                <button type="button" className="btn btn-ghost mb-1 w-full text-sm"
                  onClick={(ev) => { ev.currentTarget.disabled = true; void addEntries(date, meal, prev.map(({ id, date: _d, meal: _m, createdAt, ...p }) => p)) }}>
                  Repeat previous day · {round(sum(prev.map(totals)).calories)} kcal
                </button>
              )
            })()}
            {entries && <Templates date={date} meal={meal} items={items} />}
            {items.length > 0 && !closed.includes(meal) && (
              <ul className="divide-y divide-line border-t border-line">
                {items.map((e) => (
                  <li key={e.id} className="flex touch-pan-y items-center gap-1"
                    onTouchStart={(ev) => { ev.currentTarget.dataset.x = String(ev.touches[0]!.clientX) }}
                    onTouchEnd={(ev) => {
                      if (Number(ev.currentTarget.dataset.x) - ev.changedTouches[0]!.clientX < 100) return
                      navigator.vibrate?.(20)
                      void db.entries.delete(e.id).then(() => setRemoved(e))
                    }}>
                    <button type="button" className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-1 text-left" onClick={() => onEdit(e)}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{e.name}</span>
                        <span className="block text-xs text-zinc-500 tabular-nums">{displayQty(e)} {displayUnit(e)} · P {round(totals(e).proteinG)}g</span>
                      </span>
                      <span className="text-sm tabular-nums">{round(totals(e).calories)}</span>
                    </button>
                    <button type="button" className="icon-btn -mr-2" aria-label={`Delete ${e.name}`} onClick={() => void db.entries.delete(e.id).then(() => setRemoved(e))}><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
      {date === today && entries && <Coach kcalLeft={round(calorieTarget - total.calories)} proteinLeft={round(targets.proteinG - total.proteinG)} />}
      {removed && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit items-center gap-3 rounded-full bg-zinc-100 py-1 pr-1 pl-4 text-sm font-semibold text-black">
          Deleted
          <button type="button" className="min-h-10 rounded-full bg-black px-4 text-white"
            onClick={() => { const e = removed; setRemoved(null); void db.entries.put(e) }}>Undo</button>
        </div>
      )}
    </div>
  )
}

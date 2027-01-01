import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cookie,
  Droplet,
  Dumbbell,
  Flame,
  Footprints,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  Settings as Gear,
  ShieldCheck,
  ShoppingBasket,
  Sun,
  Sunrise,
  Trash2,
} from 'lucide-react'
import { MEALS, type Meal } from '../../shared/schema.ts'
import { fiberGoal, mealName } from '../lib/prefs.ts'
import {
  effectiveStrideCm,
  estimateActiveMinutes,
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
import { GrocerySheet } from '../components/GrocerySheet.tsx'
import { HealthScreeningModal } from '../components/HealthScreeningModal.tsx'
import { addEntries, addWater, db, saveGoals, type Entry } from '../lib/db.ts'
import { loadHealthProfile, type HealthProfile } from '../lib/healthProfile.ts'
import { recordFoodPick } from '../lib/foodHabits.ts'
import { isWorkoutBurnEnabled, summarizeDayTraining } from '../lib/recoverySync.ts'
import { addDays, dayTitle } from '../lib/date.ts'
import type { Profile, Targets } from '../lib/goals.ts'
import { round, displayQty, displayUnit, sum, totals } from '../lib/nutrition.ts'
import { formatCount } from '../lib/app.ts'
import { alwaysWarnMeal, getMealTimeStatus, isMealTimeLockEnabled, MEAL_WINDOWS } from '../lib/mealTime.ts'

const MEAL_VISUAL: Record<Meal, { Icon: typeof Sunrise }> = {
  breakfast: { Icon: Sunrise },
  lunch: { Icon: Sun },
  dinner: { Icon: Moon },
  snacks: { Icon: Cookie },
  late_night: { Icon: Flame },
}

function Ring({ consumed, target, protein, carbs, fat }: { consumed: number; target: number; protein: number; carbs: number; fat: number }) {
  const r = 84
  const c = 2 * Math.PI * r
  const left = target - round(consumed)
  const over = left < 0
  const pct = target > 0 ? Math.min(999, Math.round((consumed / target) * 100)) : 0
  return (
    <div className="relative mx-auto size-[14.25rem]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="100" cy="100" r={r} fill="none" strokeWidth="8" className="stroke-white/10" />
        {consumed > 0 && (
          <circle
            cx="100"
            cy="100"
            r={r}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            stroke={over ? '#c89445' : 'var(--color-cta-bg)'}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - Math.min(1, consumed / (target || 1)))}
          />
        )}
        {([[73.5, protein, '#6e9ed4'], [64, carbs, '#c89445'], [54.5, fat, '#c46d87']] as const).map(([rad, part, color]) => (
          <g key={rad} fill="none" strokeWidth="4.5">
            <circle cx="100" cy="100" r={rad} stroke={color} opacity="0.14" />
            {part > 0 && (
              <circle
                cx="100"
                cy="100"
                r={rad}
                stroke={color}
                strokeLinecap="round"
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
                strokeDasharray={2 * Math.PI * rad}
                strokeDashoffset={2 * Math.PI * rad * (1 - Math.min(1, part))}
              />
            )}
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center tabular-nums">
        <p className="text-[11px] font-medium text-zinc-400">{pct}% of goal</p>
        <p className="mt-0.5 text-[2.4rem] leading-none font-bold tracking-[-0.04em] text-white tabular-nums">
          <CountUp value={round(consumed)} />
        </p>
        <p className="mt-1 text-[11px] text-zinc-400">of {formatCount(target)} kcal</p>
        <p className={`mt-1.5 text-[11px] font-medium ${over ? 'text-carbs' : 'text-zinc-300'}`}>
          {over ? `${formatCount(-left)} kcal over` : `${formatCount(left)} kcal left`}
        </p>
      </div>
    </div>
  )
}

function Bar({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  const overAmt = round(value) - target
  return (
    <div className="min-w-0 px-1">
      <div className="flex items-baseline justify-between gap-1">
        <p className="text-xs font-medium text-zinc-400">{label}</p>
        <span className={`text-[11px] font-semibold tabular-nums ${overAmt > 0 ? 'text-carbs' : 'text-zinc-400'}`}>
          {round(value)}<span className="font-normal text-zinc-500">/{target}g</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(target, round(value))}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/40"
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ background: color, width: `${target ? Math.min(100, (value / target) * 100) : 0}%` }}
        />
      </div>
    </div>
  )
}

export function Today({ date, today, targets, profile, onDate, onLog, onGuardMeal, onEdit, onSettings, onActivity }: {
  date: string; today: string; targets: Targets; profile: Profile
  onDate: (d: string) => void; onLog: (m: Meal) => void; onGuardMeal: (m: Meal, action: () => void) => void; onEdit: (e: Entry) => void; onSettings: () => void; onActivity: (tab?: HealthTab) => void
}) {
  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date])
  const water = useLiveQuery(async () => (await db.water.get(date))?.ml ?? 0, [date]) ?? 0
  const daySteps = useLiveQuery(() => db.stepLogs.where('date').equals(date).toArray(), [date]) ?? []
  const dayActivities = useLiveQuery(() => db.activities.where('date').equals(date).toArray(), [date]) ?? []
  const goal = useLiveQuery(() => db.dayGoals.get(date), [date])
  const before = useLiveQuery(() => db.entries.where('date').equals(addDays(date, -1)).sortBy('createdAt'), [date])
  const recentWorkouts = useLiveQuery(() => db.workoutSessions.orderBy('startedAt').reverse().limit(12).toArray(), [])
  const [removed, setRemoved] = useState<Entry | null>(null)
  const [showGrocery, setShowGrocery] = useState(false)
  const [healthProfile, setHealthProfile] = useState<HealthProfile>(loadHealthProfile)
  const [showDietScreening, setShowDietScreening] = useState(false)
  const [nowTs, setNowTs] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])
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
  const matchingSteps = daySteps.filter((s) => s.date === date)
  const matchingActs = dayActivities.filter((a) => a.date === date)
  const stepsToday = matchingSteps.reduce((acc, s) => acc + s.steps, 0)
  const extraActDist = matchingActs.filter((a) => a.steps === 0 && a.distanceKm > 0).reduce((acc, a) => acc + a.distanceKm, 0)
  const distanceKm = matchingSteps.reduce((acc, s) => acc + (s.distanceKm ?? stepsToKm(s.steps, strideCm)), 0) + extraActDist
  const stepBurn = matchingSteps.reduce((acc, s) => acc + (s.calories ?? estimateStepCalories(s.steps, profile.weightKg, strideCm)), 0)
  const nonStepBurn = matchingActs.filter((a) => a.steps === 0).reduce((acc, a) => acc + a.activeCalories, 0)
  const unmatchedStepActBurn = matchingActs
    .filter((a) => a.steps > 0 && a.activeCalories > 0 && !matchingSteps.some((s) => s.note === a.title && Math.abs(s.createdAt - a.endedAt) < 10_000))
    .reduce((acc, a) => acc + a.activeCalories, 0)
  const activeBurn = Math.round(stepBurn + nonStepBurn + unmatchedStepActBurn)
  const moveMinToday = Math.round(
    matchingActs.reduce((acc, a) => acc + (a.durationSec < 30 ? 0 : Math.min(a.moveMinutes, Math.round(a.durationSec / 60))), 0) +
      (matchingActs.some((a) => a.steps > 0) ? 0 : estimateActiveMinutes(stepsToday)),
  )
  const burnEnabled = isStepBurnEnabled()
  const workoutBurnEnabled = isWorkoutBurnEnabled()
  const recovery = summarizeDayTraining(recentWorkouts ?? [], date)
  const workoutBurn = workoutBurnEnabled && recovery ? recovery.caloriesBurned : 0
  const baseCalorieTarget = date !== today && goal?.date === date ? goal.calories : targets.calories
  const calorieTarget = baseCalorieTarget + (burnEnabled ? activeBurn : 0) + workoutBurn
  const prevDayItems = (before ?? []).filter((e) => e.date === addDays(date, -1))

  if (!entries) {
    return (
      <div className="animate-pulse space-y-3 motion-reduce:animate-none" aria-label="Loading">
        {['h-11', 'h-80', 'h-28', 'h-20', 'h-20'].map((h, i) => <div key={i} className={`rounded-2xl bg-card ${h}`} />)}
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center">
        <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => onDate(addDays(date, -1))}><ChevronLeft /></button>
        <h1 className="min-w-0 flex-1 text-center text-lg font-bold">
          <button type="button" className="min-h-11 rounded-xl px-3" onClick={() => onDate(today)}>{dayTitle(date, today)}</button>
        </h1>
        <button type="button" className="icon-btn" aria-label="Next day" disabled={date >= today} onClick={() => onDate(addDays(date, 1))}><ChevronRight /></button>
        <button type="button" className="icon-btn" aria-label="Settings" onClick={onSettings}><Gear size={20} /></button>
      </header>
      <WeekStrip date={date} today={today} onDay={onDate} />

      <section className="card hero-card space-y-3" aria-label="Daily summary">
        <Ring consumed={total.calories} target={calorieTarget} protein={total.proteinG / (targets.proteinG || 1)} carbs={total.carbsG / (targets.carbsG || 1)} fat={total.fatG / (targets.fatG || 1)} />
        <div className="grid grid-cols-3 gap-3 border-t border-line pt-3">
          <Bar label="Protein" value={total.proteinG} target={targets.proteinG} color="#6e9ed4" />
          <Bar label="Carbs" value={total.carbsG} target={targets.carbsG} color="#c89445" />
          <Bar label="Fat" value={total.fatG} target={targets.fatG} color="#c46d87" />
        </div>
        <div className="flex items-center gap-3 px-1 text-[11px] text-zinc-400 tabular-nums">
          <span className="shrink-0">Fiber {round(total.fiberG)} / {fiberGoal()} g</span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full bg-zinc-300 transition-[width] duration-500" style={{ width: `${Math.min(100, (total.fiberG / (fiberGoal() || 1)) * 100)}%` }} />
          </div>
          {burnEnabled && activeBurn > 0 && (
            <span className="shrink-0 font-medium text-zinc-300">+{activeBurn} kcal walk</span>
          )}
        </div>
        {entries && <DayScore total={total} kcalGoal={calorieTarget} proteinGoal={targets.proteinG} water={water} waterGoal={targets.waterMl} />}
      </section>

      {recovery && (
        <div className="flex items-center gap-2.5 px-1 text-xs text-zinc-400" aria-label="Workout recovery">
          <Dumbbell size={14} className="shrink-0 text-info" />
          <p className="min-w-0 flex-1 truncate">
            <span className="font-medium text-zinc-200">{recovery.summaryLine}</span>
            {workoutBurn > 0 ? ` · +${workoutBurn} kcal` : ''}
          </p>
        </div>
      )}
      {entries && list.length === 0 && prevDayItems.length > 0 && (
        <button
          type="button"
          className="btn btn-ghost w-full !min-h-11 justify-between text-sm"
          onClick={(ev) => {
            ev.currentTarget.disabled = true
            navigator.vibrate?.(12)
            const byMeal = new Map<Meal, Entry[]>()
            for (const row of prevDayItems) {
              byMeal.set(row.meal, [...(byMeal.get(row.meal) ?? []), row])
            }
            for (const [m, rows] of byMeal.entries()) {
              const clean = rows.map(({ id, date: _d, meal: _m, createdAt, ...p }) => p)
              for (const p of clean) recordFoodPick(p, m)
              void addEntries(date, m, clean)
            }
          }}
        >
          <span className="flex items-center gap-2"><RotateCcw size={15} className="text-zinc-300" /> Repeat yesterday’s full day</span>
          <span className="text-xs text-zinc-400 tabular-nums">{round(sum(prevDayItems.map(totals)).calories)} kcal</span>
        </button>
      )}
      {date === today && <Usual date={date} />}
      {date === today && !healthProfile.diet.completedAt && (
        <button
          type="button"
          onClick={() => setShowDietScreening(true)}
          className="flex w-full items-center gap-2.5 rounded-2xl border border-line bg-card/60 px-3.5 py-2.5 text-left transition-colors hover:border-zinc-500"
        >
          <ShieldCheck size={15} className="shrink-0 text-zinc-300" />
          <span className="min-w-0 flex-1 truncate text-xs text-zinc-300">Add allergies or health conditions (lactose, cholesterol…)</span>
          <ChevronRight size={15} className="shrink-0 text-zinc-500" />
        </button>
      )}


      <div className="grid grid-cols-2 gap-2.5">
        <section className="card flex flex-col justify-between gap-2 !p-3" aria-label="Water">
          <div className="flex items-start gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-300">
              <Droplet size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <button type="button" className="min-h-6 text-left text-sm font-bold leading-tight text-white tabular-nums active:opacity-80" onClick={() => setExact(exact === null ? String(water) : null)}>
                {formatCount(water)}<span className="block text-[11px] font-normal text-zinc-400">/ {formatCount(targets.waterMl)} ml</span>
              </button>
            </div>
            {water >= targets.waterMl && (
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-raised text-white" aria-label="Goal reached">
                <Check size={12} strokeWidth={3} />
              </span>
            )}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full bg-info transition-[width] duration-300" style={{ width: `${Math.min(100, (water / (targets.waterMl || 1)) * 100)}%` }} />
          </div>
          <div className="flex gap-1.5">
            <button type="button" className="btn btn-ghost !min-h-9 !w-10 !px-0 text-xs" aria-label={`Remove ${cup} ml`} disabled={!water} onClick={() => void addWater(date, -cup)}>−{cup}</button>
            <button type="button" className="btn btn-ghost flex-1 !min-h-9 !px-2 text-xs" disabled={water >= 6_000} onClick={() => { navigator.vibrate?.(10); void addWater(date, cup) }}>+{cup} ml</button>
          </div>
        </section>

        <section className="card flex flex-col justify-between gap-2 !p-3" aria-label="Steps and activity">
          <div className="flex items-start gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-300">
              <Footprints size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <button type="button" className="min-h-6 text-left text-sm font-bold leading-tight text-white tabular-nums active:opacity-80" onClick={() => onActivity('steps')}>
                {formatCount(stepsToday)}<span className="block text-[11px] font-normal text-zinc-400">/ {formatCount(stepGoal)} steps</span>
              </button>
            </div>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label="Daily step goal" aria-valuemin={0} aria-valuemax={stepGoal} aria-valuenow={Math.min(stepGoal, stepsToday)}>
            <div className="h-full rounded-full bg-[var(--color-cta-bg)] transition-[width] duration-300" style={{ width: `${Math.min(100, (stepsToday / (stepGoal || 1)) * 100)}%` }} />
          </div>
          <div className="flex items-center justify-between gap-1 text-[11px] text-zinc-400 tabular-nums">
            <span className="truncate">{formatDistance(distanceKm, distUnit)} · {moveMinToday}m · {activeBurn} kcal</span>
            <button type="button" className="icon-spring shrink-0 font-semibold text-zinc-200 hover:underline" onClick={() => onActivity('walk')}>
              Walk
            </button>
          </div>
        </section>
      </div>
      {exact !== null && (
        <section className="card !p-3" aria-label="Set exact water">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (Number(exact) > 6000) return; void addWater(date, Math.round(Number(exact) || 0) - water); setExact(null) }}>
            <input className="field" type="text" inputMode="numeric" maxLength={4} aria-label="Exact water in ml" value={exact}
              onChange={(e) => setExact(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''))} />
            <button type="submit" className="btn btn-primary" disabled={Number(exact) > 6000}>Set</button>
            <button type="button" className="btn btn-ghost" onClick={() => { void addWater(date, -water); setExact(null) }}>Reset</button>
          </form>
          {Number(exact) > 6000 && <p role="alert" className="mt-1.5 text-xs text-red-400">Daily water limit is 6,000 ml</p>}
        </section>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-zinc-200">Meals</h2>
          <button
            type="button"
            className="icon-spring flex min-h-8 items-center gap-1.5 px-1 text-xs font-medium text-zinc-400 hover:text-white"
            onClick={() => setShowGrocery(true)}
          >
            <ShoppingBasket size={14} className="text-zinc-300" />
            Grocery list
          </button>
        </div>

        <section className="card divide-y divide-line !p-0 overflow-hidden" aria-label="Daily meals">
          {MEALS.map((meal) => {
            const items = list.filter((e) => e.meal === meal)
            const mealTotals = sum(items.map(totals))
            const name = mealName(meal)
            const isClosed = closed.includes(meal)
            const { Icon: MealIcon } = MEAL_VISUAL[meal]
            const lockEnabled = isMealTimeLockEnabled()
            const timeStatus = getMealTimeStatus(meal, date, today, new Date(nowTs))
            const isWarnMeal = alwaysWarnMeal(meal, date, today)
            const isLocked = !isWarnMeal && lockEnabled && (timeStatus === 'passed' || timeStatus === 'early')
            const win = MEAL_WINDOWS[meal]
            const windowHint = isWarnMeal
              ? timeStatus === 'open'
                ? `${win.shortLabel} · Open · Coach check`
                : `${win.shortLabel} · Coach check`
              : timeStatus === 'open'
                ? `${win.shortLabel} · Open now`
                : timeStatus === 'passed'
                  ? `${win.shortLabel} · Closed`
                  : timeStatus === 'early'
                    ? `Opens ${win.shortLabel.split('–')[0]!.trim()}`
                    : win.shortLabel
            return (
              <div key={meal} className="px-3.5 py-2" aria-label={name}>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-xl border ${
                      isWarnMeal
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                        : 'border-line bg-raised text-zinc-300'
                    }`}
                    aria-hidden="true"
                  >
                    <MealIcon size={15} strokeWidth={1.8} />
                  </span>
                  <h2 className="min-w-0 flex-1 font-bold">
                    <button type="button" className="flex min-h-11 w-full flex-col justify-center text-left" aria-expanded={!isClosed}
                      onClick={() => setClosed((c) => (c.includes(meal) ? c.filter((m) => m !== meal) : [...c, meal]))}>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                        <span>{name}</span>
                        {isWarnMeal && (
                          <AlertTriangle size={11} className="shrink-0 text-amber-400" aria-label="Coach warning always enabled" />
                        )}
                        {isLocked && (
                          <Lock size={11} className="shrink-0 text-amber-400/85" aria-label="Time locked" />
                        )}
                        {items.length > 0 && (
                          <ChevronDown size={13} className={`text-zinc-400 transition-transform duration-200 ${isClosed ? '-rotate-90' : ''}`} />
                        )}
                      </span>
                      {items.length > 0 ? (
                        <span className="flex items-center gap-2 text-[11px] font-normal text-zinc-400 tabular-nums">
                          <span>P {round(mealTotals.proteinG)}g</span>
                          <span>C {round(mealTotals.carbsG)}g</span>
                          <span>F {round(mealTotals.fatG)}g</span>
                        </span>
                      ) : (
                        <span className={`text-[11px] font-normal tabular-nums ${isWarnMeal ? 'text-amber-300/80' : timeStatus === 'open' ? 'text-zinc-300' : 'text-zinc-500'}`}>
                          {lockEnabled || isWarnMeal ? windowHint : 'Tap + to log'}
                        </span>
                      )}
                    </button>
                  </h2>
                  <span className="text-sm font-medium text-zinc-300 tabular-nums">{round(mealTotals.calories)}</span>
                  <button
                    type="button"
                    className={`icon-btn -mr-2 ${isWarnMeal || isLocked ? '!text-amber-400/90' : '!text-zinc-200 hover:!text-white'}`}
                    aria-label={isWarnMeal ? `${name} — coach check-in required` : isLocked ? `${name} is time locked — tap to check in` : `Add to ${name}`}
                    onClick={() => onLog(meal)}
                  >
                    {isWarnMeal ? <AlertTriangle size={15} /> : isLocked ? <Lock size={15} /> : <Plus size={19} />}
                  </button>
                </div>
                {entries && items.length === 0 && (() => {
                  const prev = (before ?? []).filter((e) => e.meal === meal && e.date === addDays(date, -1))
                  return prev.length > 0 && (
                    <button type="button" className="mb-1 ml-10.5 text-xs font-medium text-zinc-300 hover:underline"
                      onClick={() => {
                        onGuardMeal(meal, () => {
                          const clean = prev.map(({ id, date: _d, meal: _m, createdAt, ...p }) => p)
                          for (const p of clean) recordFoodPick(p, meal)
                          void addEntries(date, meal, clean)
                        })
                      }}>
                      Repeat yesterday · {round(sum(prev.map(totals)).calories)} kcal
                    </button>
                  )
                })()}
                {entries && items.length > 0 && <Templates date={date} meal={meal} items={items} />}
                {items.length > 0 && !closed.includes(meal) && (
                  <ul className="mt-1 divide-y divide-line border-t border-line/70 pl-10.5">
                    {items.map((e) => (
                      <li key={e.id} className="flex touch-pan-y items-center gap-1"
                        onTouchStart={(ev) => { ev.currentTarget.dataset.x = String(ev.touches[0]!.clientX) }}
                        onTouchEnd={(ev) => {
                          if (Number(ev.currentTarget.dataset.x) - ev.changedTouches[0]!.clientX < 100) return
                          navigator.vibrate?.(20)
                          void db.entries.delete(e.id).then(() => setRemoved(e))
                        }}>
                        <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-1 text-left" onClick={() => onEdit(e)}>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-zinc-100">{e.name}</span>
                            <span className="block text-[11px] text-zinc-500 tabular-nums">{displayQty(e)} {displayUnit(e)} · P {round(totals(e).proteinG)}g</span>
                          </span>
                          <span className="text-sm text-zinc-300 tabular-nums">{round(totals(e).calories)}</span>
                        </button>
                        <button type="button" className="icon-btn -mr-2" aria-label={`Delete ${e.name}`} onClick={() => void db.entries.delete(e.id).then(() => setRemoved(e))}><Trash2 size={15} /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </section>
      </div>
      {date === today && entries && (
        <Coach
          kcalLeft={round(calorieTarget - total.calories)}
          proteinLeft={round(targets.proteinG - total.proteinG)}
          recoveryNote={recovery ? `${recovery.summaryLine}. ${recovery.coachingTip}` : undefined}
          diet={healthProfile.diet}
        />
      )}
      {showGrocery && <GrocerySheet onClose={() => setShowGrocery(false)} />}
      {showDietScreening && (
        <HealthScreeningModal
          mode="diet"
          profile={profile}
          targets={targets}
          onClose={() => setShowDietScreening(false)}
          onSaved={(saved) => {
            setHealthProfile(saved)
            setShowDietScreening(false)
          }}
          onApplyTargets={(nextTargets, fiberGoalG) => {
            localStorage.setItem('fiberGoal', String(fiberGoalG))
            void saveGoals(profile, nextTargets)
          }}
        />
      )}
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

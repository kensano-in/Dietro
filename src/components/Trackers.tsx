import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Footprints,
  Plus,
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
import { formatCount } from '../lib/app.ts'
import { addDays, dateKey, fmtDay } from '../lib/date.ts'
import { addStepLog, db, migrateLegacyStepLogs, replaceDaySteps } from '../lib/db.ts'
import type { Profile } from '../lib/goals.ts'
import { WeekBars } from './charts.tsx'
import { ConnectedApps } from './ConnectedApps.tsx'
import { StepRing } from './StepRing.tsx'
import { Field, Segmented, ToggleSwitch } from './ui.tsx'
import { WalkTracker } from './WalkTracker.tsx'
import { WellnessTab } from './WellnessTab.tsx'

export type HealthTab = 'steps' | 'walk' | 'apps' | 'more'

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
          { id: 'apps', label: 'Sync' },
          { id: 'more', label: 'Wellness' },
        ]}
      />

      {tab === 'steps' && (
        <div className="space-y-3">
          <section className="card space-y-3.5" aria-label="Daily step summary">
            <StepRing
              value={todayStats.steps}
              max={goal}
              label="Daily steps"
              valueText={`${formatCount(todayStats.steps)} of ${formatCount(goal)} steps (${goalPct}%)`}
              size="12.5rem"
              thickness={9}
            >
              <Footprints size={16} className="mx-auto mb-0.5 text-accent" />
              <p className="text-3xl font-bold text-white tabular-nums">{formatCount(todayStats.steps)}</p>
              <p className="text-xs text-zinc-400">/ {formatCount(goal)}</p>
              <p className="mt-1 flex items-center justify-center gap-1 text-[11px] font-semibold text-accent">
                {remainingSteps === 0 ? <><Check size={12} strokeWidth={3} /> Goal reached</> : `${formatCount(remainingSteps)} left`}
              </p>
            </StepRing>

            <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
              <div>
                <p className="text-sm font-bold text-white tabular-nums">{formatDistance(todayStats.distanceKm, distUnit)}</p>
                <p className="text-[11px] text-zinc-500">Distance</p>
              </div>
              <div>
                <p className="text-sm font-bold text-white tabular-nums">{formatCount(todayStats.activeMin)} min</p>
                <p className="text-[11px] text-zinc-500">Active</p>
              </div>
              <div>
                <p className="text-sm font-bold text-white tabular-nums">{formatCount(todayStats.calories)}</p>
                <p className="text-[11px] text-zinc-500">Est. kcal</p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-line pt-2.5 text-xs text-zinc-400">
              <span>Streak <strong className="text-white tabular-nums">{streak.current}d</strong> · Best {streak.best}d</span>
              <button
                type="button"
                className="inline-flex items-center gap-1 font-semibold text-accent"
                onClick={() => setTab('walk')}
              >
                Live walk <ArrowRight size={13} />
              </button>
            </div>
          </section>

          <section className="card space-y-2.5">
            <div className="flex items-center gap-1.5">
              {[500, 1000, 2500].map((n) => (
                <button key={n} type="button" className="btn btn-ghost min-h-9 flex-1 !px-2 text-xs tabular-nums" onClick={() => void quickAdd(n)}>
                  <Plus size={13} /> {formatCount(n)}
                </button>
              ))}
            </div>

            <form className="flex gap-2" onSubmit={(e) => void submitSteps(e)}>
              <input
                className="field !min-h-10 text-sm"
                type="text"
                inputMode="numeric"
                aria-label={logMode === 'add' ? 'Steps to add' : 'Set today total steps'}
                placeholder={logMode === 'add' ? 'Add steps (e.g. 1,200)' : 'Set total (e.g. 8,450)'}
                value={stepInput}
                onChange={(e) => setStepInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button type="submit" className="btn btn-primary !min-h-10" disabled={!Number(stepInput)}>
                {logMode === 'add' ? 'Add' : 'Set'}
              </button>
            </form>

            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-raised p-0.5" role="group" aria-label="Step entry mode">
                <button
                  type="button"
                  aria-pressed={logMode === 'add'}
                  className={`min-h-7 whitespace-nowrap rounded-md px-2.5 transition-colors ${
                    logMode === 'add' ? 'bg-accent font-semibold text-[#03150e]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  onClick={() => setLogMode('add')}
                >
                  Add
                </button>
                <button
                  type="button"
                  aria-pressed={logMode === 'set'}
                  className={`min-h-7 whitespace-nowrap rounded-md px-2.5 transition-colors ${
                    logMode === 'set' ? 'bg-accent font-semibold text-[#03150e]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  onClick={() => setLogMode('set')}
                >
                  Replace total
                </button>
              </div>
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-info"
                onClick={() => setTab('apps')}
              >
                Sync app <ArrowRight size={13} />
              </button>
            </div>
          </section>

          <div className="space-y-2">
            <div className="grid grid-cols-2 rounded-2xl border border-line bg-card p-1">
              {([7, 30] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={range === r}
                  className={`min-h-8 rounded-xl text-xs font-semibold transition-colors ${
                    range === r ? 'bg-accent text-[#03150e]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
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
              color="bg-accent"
              data={chartData}
              emptyHint="Log steps or start a walk to see your trend"
            />
          </div>

          <details className="card">
            <summary className="flex min-h-9 items-center justify-between gap-2 text-sm font-semibold text-white">
              <span>Goal &amp; walking settings</span>
              <ChevronDown size={16} className="summary-chevron text-zinc-400" aria-hidden="true" />
            </summary>
            <div className="space-y-3 pt-3">
              <div className="flex flex-wrap gap-1.5">
                {STEP_GOAL_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={goal === p}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold tabular-nums transition-colors ${
                      goal === p ? 'bg-accent text-[#03150e]' : 'bg-raised text-zinc-300'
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
                  <p className="text-sm text-zinc-100">Add walking burn to Today’s calories</p>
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
              <p className="py-3 text-center text-xs text-zinc-500">No steps logged yet. Use quick-add, start a live walk, or sync an app.</p>
            ) : (
              <ul className="divide-y divide-line">
                {logs.slice(0, 10).map((l) => {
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

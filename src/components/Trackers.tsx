import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Droplet,
  HeartPulse,
  Moon,
  Plus,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Timer,
  Trash2,
  Utensils,
} from 'lucide-react'
import {
  STEP_GOAL_PRESETS,
  effectiveStrideCm,
  estimateActiveMinutes,
  estimateStepCalories,
  formatDistance,
  formatDuration,
  getCustomStrideCm,
  getDistanceUnit,
  getStepGoal,
  isStepBurnEnabled,
  setCustomStrideCm,
  setStepBurnEnabled,
  setStepGoal,
  stepsToKm,
} from '../lib/activity.ts'
import {
  HEART_PT_GOAL_PRESETS,
  WEEKLY_HEART_PT_TARGET,
  getActivityDef,
  getHeartPointGoal,
  setHeartPointGoal,
} from '../lib/activityCatalog.ts'
import { formatCount } from '../lib/app.ts'
import { addDays, dateKey, fmtClockTime, fmtDay } from '../lib/date.ts'
import {
  addStepLog,
  db,
  migrateLegacyStepLogs,
  replaceDaySteps,
  type ActivitySession,
  type StepLog,
  type VitalEntry,
  type VitalKind,
  type WalkSession,
  type WorkoutSession,
} from '../lib/db.ts'
import { buildDailyFitMap, buildUnifiedJournal, buildWeeklyHeartPoints } from '../lib/fitSummary.ts'
import { bmr, type Profile } from '../lib/goals.ts'
import {
  checkHealthPermissions,
  detectHealthRuntime,
  isNativePermissionsComplete,
  requestAllHealthPermissions,
  syncFromNativeHealth,
  type HealthPermissionState,
} from '../lib/nativeHealth.ts'
import { round, sum, totals } from '../lib/nutrition.ts'
import { getWorkoutWeightUnit } from '../lib/workoutMath.ts'
import { ActivityDrilldownModal, type DrillMetric } from './ActivityDrilldownModal.tsx'
import {
  ActivityDetailModal,
  AddActivityModal,
  AddVitalModal,
  WalkDetailModal,
  WorkoutJournalDetailModal,
} from './ActivityModals.tsx'
import {
  ActivityIcon,
  DualFitRing,
  MiniBarSpark,
  MiniDualRing,
  RouteMapSvg,
} from './ActivityVisuals.tsx'
import { BodyMeasurementsSheet } from './BodyMeasurementsSheet.tsx'
import { ConnectedApps } from './ConnectedApps.tsx'
import { LiveActivityTracker } from './LiveActivityTracker.tsx'
import { Field, NumberInput, Segmented, ToggleSwitch } from './ui.tsx'
import { WellnessTab } from './WellnessTab.tsx'

export type HealthTab = 'steps' | 'walk' | 'apps' | 'more'
type HubTab = 'home' | 'track' | 'journal' | 'browse'
type BrowseSection = 'menu' | 'vitals' | 'nutrition' | 'wellness' | 'sync'

const EMPTY_STEPS: StepLog[] = []
const EMPTY_ACTIVITIES: ActivitySession[] = []
const EMPTY_WALKS: WalkSession[] = []
const EMPTY_WORKOUTS: WorkoutSession[] = []
const EMPTY_VITALS: VitalEntry[] = []

export function Trackers({
  profile,
  initialTab = 'steps',
}: {
  profile?: Profile
  initialTab?: HealthTab
}) {
  const today = dateKey()
  const [hub, setHub] = useState<HubTab>(() =>
    initialTab === 'walk' ? 'track' : initialTab === 'apps' || initialTab === 'more' ? 'browse' : 'home',
  )
  const [browseSection, setBrowseSection] = useState<BrowseSection>(() =>
    initialTab === 'apps' ? 'sync' : initialTab === 'more' ? 'wellness' : 'menu',
  )
  const [trackStartActivity, setTrackStartActivity] = useState<string>('walking')

  const [goal, setGoalState] = useState(getStepGoal)
  const [hpGoal, setHpGoalState] = useState(getHeartPointGoal)
  const [customStride, setCustomStrideState] = useState<string>(() => {
    const s = getCustomStrideCm()
    return s === null ? '' : String(s)
  })
  const [distUnit, setDistUnit] = useState<'km' | 'mi'>(getDistanceUnit)
  const [burnOn, setBurnOn] = useState(isStepBurnEnabled)

  const [stepInput, setStepInput] = useState('')
  const [logMode, setLogMode] = useState<'add' | 'set'>('add')
  const [showAddActivity, setShowAddActivity] = useState(false)
  const [addActivityType, setAddActivityType] = useState('biking')
  const [vitalModalKind, setVitalModalKind] = useState<VitalKind | null>(null)
  const [weightModalOpen, setWeightModalOpen] = useState(false)
  const [showMeasurements, setShowMeasurements] = useState(false)
  const [weightInput, setWeightInput] = useState(() => String(profile?.weightKg ?? 70))
  const [detailActivity, setDetailActivity] = useState<ActivitySession | null>(null)
  const [detailWalk, setDetailWalk] = useState<WalkSession | null>(null)
  const [detailWorkout, setDetailWorkout] = useState<WorkoutSession | null>(null)
  const [drillMetric, setDrillMetric] = useState<DrillMetric | null>(null)

  const runtime = useMemo(() => detectHealthRuntime(), [])
  const isNative = runtime === 'native_health_connect' || runtime === 'native_healthkit'
  const [nativePerms, setNativePerms] = useState<HealthPermissionState | null>(null)
  const [syncingNative, setSyncingNative] = useState(false)
  const [nativeNotice, setNativeNotice] = useState('')

  const heightCm = profile?.heightCm ?? 170
  const weightKg = profile?.weightKg ?? 70
  const age = profile?.age ?? 25
  const sex = profile?.sex ?? 'male'
  const bmrKcal = profile ? Math.round(bmr(profile)) : 1550
  const autoStride = effectiveStrideCm(heightCm, sex)
  const strideCm = customStride ? Number(customStride) || autoStride : autoStride

  useEffect(() => {
    void migrateLegacyStepLogs()
  }, [])

  // Auto-check & auto-request permissions when wrapped as a native Android/iOS app.
  useEffect(() => {
    if (!isNative) return
    let cancelled = false
    const boot = async () => {
      const perms = await checkHealthPermissions()
      if (cancelled) return
      setNativePerms(perms)
      if (!isNativePermissionsComplete(perms)) {
        const next = await requestAllHealthPermissions()
        if (cancelled) return
        setNativePerms(next)
        if (isNativePermissionsComplete(next)) {
          const res = await syncFromNativeHealth({ sinceDate: addDays(today, -7), weightKg, age })
          if (!cancelled && res.ok) {
            setNativeNotice(`Synced ${res.daysSynced} day${res.daysSynced === 1 ? '' : 's'} from device`)
          }
        }
      } else {
        const res = await syncFromNativeHealth({ sinceDate: addDays(today, -7), weightKg, age })
        if (!cancelled && res.ok && res.daysSynced > 0) {
          setNativeNotice(`Synced ${res.daysSynced} day${res.daysSynced === 1 ? '' : 's'} from device`)
        }
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [isNative, today, weightKg, age])

  async function handleGrantNativeAndSync() {
    setSyncingNative(true)
    try {
      const next = await requestAllHealthPermissions()
      setNativePerms(next)
      const res = await syncFromNativeHealth({ sinceDate: addDays(today, -14), weightKg, age })
      setNativeNotice(
        res.ok
          ? `Synced ${res.daysSynced} days · ${res.sessionsSynced} activities`
          : 'Permissions updated.',
      )
    } finally {
      setSyncingNative(false)
    }
  }

  const stepLogs = useLiveQuery(() => db.stepLogs.toArray(), []) ?? EMPTY_STEPS
  const activities = useLiveQuery(() => db.activities.orderBy('startedAt').reverse().toArray(), []) ?? EMPTY_ACTIVITIES
  const walkSessions = useLiveQuery(() => db.walkSessions.orderBy('startedAt').reverse().toArray(), []) ?? EMPTY_WALKS
  const workoutSessions = useLiveQuery(() => db.workoutSessions.orderBy('startedAt').reverse().toArray(), []) ?? EMPTY_WORKOUTS
  const vitals = useLiveQuery(() => db.vitals.orderBy('createdAt').reverse().limit(40).toArray(), []) ?? EMPTY_VITALS
  const weights = useLiveQuery(() => db.weights.orderBy('date').reverse().limit(14).toArray(), []) ?? []
  const todayEntries = useLiveQuery(() => db.entries.where('date').equals(today).toArray(), [today]) ?? []
  const todayWater = useLiveQuery(async () => (await db.water.get(today))?.ml ?? 0, [today]) ?? 0

  const dailyMap = useMemo(
    () =>
      buildDailyFitMap({
        stepLogs,
        activities,
        workouts: workoutSessions,
        profile,
        stepGoal: goal,
        heartPtGoal: hpGoal,
        strideCm,
        today,
      }),
    [stepLogs, activities, workoutSessions, profile, goal, hpGoal, strideCm, today],
  )

  const todayFit = dailyMap.get(today) ?? {
    date: today,
    steps: 0,
    heartPoints: 0,
    moveMinutes: 0,
    distanceKm: 0,
    activeCalories: 0,
    restingCalories: bmrKcal,
    energyExpended: bmrKcal,
    hitBothGoals: false,
    hitHeartGoal: false,
    hitStepGoal: false,
  }

  const last7Dates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)),
    [today],
  )
  const last7Rows = useMemo(
    () => last7Dates.map((d) => dailyMap.get(d)),
    [last7Dates, dailyMap],
  )
  const achieved7 = last7Rows.filter((r) => r?.hitBothGoals).length
  const weeklyTarget = useMemo(() => buildWeeklyHeartPoints(dailyMap, today), [dailyMap, today])

  const journalItems = useMemo(
    () => buildUnifiedJournal(activities, walkSessions, workoutSessions),
    [activities, walkSessions, workoutSessions],
  )
  const latestActivity = activities[0] ?? null
  const latestWeight = weights[0] ?? null
  const todayMacros = sum(todayEntries.map(totals))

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

  async function saveWeightLog() {
    const kg = Number(weightInput)
    if (!Number.isFinite(kg) || kg < 25 || kg > 350) return
    await db.weights.put({ date: today, kg: Math.round(kg * 10) / 10 })
    setWeightModalOpen(false)
  }

  async function confirmDetected(item: ActivitySession, switchToDetected: boolean) {
    if (switchToDetected && item.detectedType) {
      const nextDef = getActivityDef(item.detectedType)
      await db.activities.update(item.id, {
        type: item.detectedType,
        title: item.title.replace(/walk|run|jog/i, nextDef.name.toLowerCase()),
        steps: nextDef.countsSteps ? item.steps : 0,
        detectionConfirmed: true,
      })
    } else {
      await db.activities.update(item.id, { detectionConfirmed: true })
    }
  }

  const journalByDate = useMemo(() => {
    const grouped = new Map<string, typeof journalItems>()
    for (const item of journalItems) {
      const arr = grouped.get(item.date) ?? []
      arr.push(item)
      grouped.set(item.date, arr)
    }
    return [...grouped.entries()]
  }, [journalItems])

  return (
    <div className="space-y-3.5 pb-6">
      <header className="flex min-h-11 items-center gap-2">
        <h1 className="flex-1 px-1 text-lg font-bold text-white">Health</h1>
        <button
          type="button"
          onClick={() => {
            setAddActivityType('biking')
            setShowAddActivity(true)
          }}
          className="btn btn-ghost !min-h-9 !rounded-xl !px-3 text-xs font-semibold"
        >
          <Plus size={14} /> Log
        </button>
      </header>

      <Segmented<HubTab>
        label="Health sections"
        value={hub}
        onChange={(next) => {
          setHub(next)
          if (next === 'browse' && browseSection === 'menu') return
          if (next !== 'browse') setBrowseSection('menu')
        }}
        options={[
          { id: 'home', label: 'Overview' },
          { id: 'track', label: 'Track' },
          { id: 'journal', label: 'Journal' },
          { id: 'browse', label: 'More' },
        ]}
      />

      {/* Native Android/iOS permission prompt banner (shown only inside wrapped app shells) */}
      {isNative && nativePerms && !isNativePermissionsComplete(nativePerms) && (
        <section className="card flex items-center justify-between gap-3 !p-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <ShieldCheck size={17} className="mt-0.5 shrink-0 text-zinc-200" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">Enable background tracking</p>
              <p className="text-xs text-zinc-400">Allow Activity Recognition, Location &amp; Health access.</p>
            </div>
          </div>
          <button
            type="button"
            disabled={syncingNative}
            onClick={() => void handleGrantNativeAndSync()}
            className="btn btn-primary !min-h-9 shrink-0 !px-3 text-xs"
          >
            {syncingNative ? 'Checking…' : 'Allow'}
          </button>
        </section>
      )}
      {nativeNotice && (
        <p role="status" className="px-1 text-xs text-zinc-400">{nativeNotice}</p>
      )}

      {/* ==================== OVERVIEW (Dietro native monochrome layout) ==================== */}
      {hub === 'home' && (
        <div className="space-y-3.5">
          {/* Concentric Hero Card matching Today.tsx */}
          <section className="card hero-card space-y-3.5 !pt-5">
            <DualFitRing
              heartPoints={todayFit.heartPoints}
              heartGoal={hpGoal}
              steps={todayFit.steps}
              stepGoal={goal}
            >
              <p className="text-[11px] font-medium text-zinc-400">Heart Points</p>
              <p className="mt-0.5 text-[2.5rem] font-bold leading-none tracking-[-0.04em] text-white tabular-nums">
                {formatCount(todayFit.heartPoints)}
              </p>
              <p className="mt-2 text-sm font-semibold leading-none text-info tabular-nums">
                {formatCount(todayFit.steps)} steps
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                of {formatCount(hpGoal)} pts · {formatCount(goal)}
              </p>
            </DualFitRing>

            <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
              <button type="button" onClick={() => setDrillMetric('energyExpended')} className="hover:opacity-80">
                <p className="text-base font-bold text-white tabular-nums">{formatCount(todayFit.activeCalories)}</p>
                <p className="text-[11px] text-zinc-400">Active kcal</p>
              </button>
              <button type="button" onClick={() => setDrillMetric('steps')} className="hover:opacity-80">
                <p className="text-base font-bold text-white tabular-nums">
                  {formatDistance(todayFit.distanceKm, distUnit)}
                </p>
                <p className="text-[11px] text-zinc-400">Distance</p>
              </button>
              <div>
                <p className="text-base font-bold text-white tabular-nums">{formatCount(todayFit.moveMinutes)}m</p>
                <p className="text-[11px] text-zinc-400">Move time</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrillMetric('energyExpended')}
              className="flex w-full items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px] text-zinc-400 hover:text-zinc-200 tabular-nums"
            >
              <span>Total burn today</span>
              <span>
                <strong className="font-semibold text-zinc-200">{formatCount(todayFit.energyExpended)} kcal</strong>
                {' · '}
                {formatCount(todayFit.restingCalories)} resting + {formatCount(todayFit.activeCalories)} active
              </span>
            </button>
          </section>

          {/* 7-Day Consistency */}
          <button
            type="button"
            onClick={() => setDrillMetric('heartPoints')}
            className="card flex w-full items-center justify-between gap-3 !p-4 text-left hover:border-white/20"
          >
            <div className="shrink-0">
              <p className="text-sm font-bold text-white">Daily goals</p>
              <p className="text-[11px] text-zinc-400">Last 7 days</p>
              <p className="mt-2 text-lg font-bold text-white tabular-nums">
                {achieved7}<span className="text-sm font-normal text-zinc-500">/7</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {last7Dates.map((d, i) => {
                const row = last7Rows[i]
                const ch = new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'narrow' })
                return (
                  <MiniDualRing
                    key={d}
                    heartPct={(row?.heartPoints ?? 0) / Math.max(1, hpGoal)}
                    stepPct={(row?.steps ?? 0) / Math.max(1, goal)}
                    label={ch}
                    active={d === today}
                    complete={Boolean(row?.hitBothGoals)}
                  />
                )
              })}
            </div>
          </button>

          {/* Weekly Heart Points Target */}
          <button
            type="button"
            onClick={() => setDrillMetric('heartPoints')}
            className="card w-full space-y-2.5 !p-4 text-left hover:border-white/20"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-white">Weekly target</p>
                <p className="text-[11px] text-zinc-400">
                  {fmtDay(weeklyTarget.dates[0]!)} – {fmtDay(weeklyTarget.dates[6]!)}
                </p>
              </div>
              <ChevronRight size={17} className="shrink-0 text-zinc-500" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-zinc-400 tabular-nums">
                <strong className="text-base font-bold text-white">{weeklyTarget.total}</strong> / {WEEKLY_HEART_PT_TARGET} Heart Points
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                <div
                  className="h-full rounded-full bg-[var(--color-cta-bg)] transition-[width] duration-500"
                  style={{ width: `${Math.min(100, (weeklyTarget.total / WEEKLY_HEART_PT_TARGET) * 100)}%` }}
                />
              </div>
            </div>
          </button>

          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setTrackStartActivity('paced_walking')
                setHub('track')
              }}
              className="card flex items-center gap-2.5 !p-3 text-left hover:border-white/20"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                <Timer size={15} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold text-white">Paced walk</span>
                <span className="block text-[11px] text-zinc-400">Metronome</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTrackStartActivity('biking')
                setHub('track')
              }}
              className="card flex items-center gap-2.5 !p-3 text-left hover:border-white/20"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                <ActivityIcon activityId="biking" size={15} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold text-white">Track ride</span>
                <span className="block text-[11px] text-zinc-400">GPS · 0 steps</span>
              </span>
            </button>
          </div>

          {/* Last Activity */}
          {latestActivity && (
            <button
              type="button"
              onClick={() => setDetailActivity(latestActivity)}
              className="card w-full space-y-2.5 !p-4 text-left hover:border-white/20"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{latestActivity.title}</p>
                  <p className="mt-0.5 truncate text-xs text-zinc-400 tabular-nums">
                    {fmtDay(latestActivity.date)} · {fmtClockTime(latestActivity.startedAt)} · {formatDuration(latestActivity.durationSec)} · {latestActivity.heartPoints} pts
                  </p>
                </div>
                <ChevronRight size={17} className="shrink-0 text-zinc-500" />
              </div>
              {latestActivity.route && latestActivity.route.length >= 2 && (
                <RouteMapSvg route={latestActivity.route} height={116} compact />
              )}
            </button>
          )}

          {/* 2×2 Trends Grid matching Insights.tsx */}
          <div className="card grid grid-cols-2 divide-x divide-y divide-line overflow-hidden !p-0">
            <button
              type="button"
              onClick={() => setDrillMetric('heartPoints')}
              className="flex flex-col justify-between gap-2 p-3.5 text-left hover:bg-raised/40"
            >
              <div>
                <p className="text-[11px] font-medium text-zinc-400">Heart Points</p>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">{todayFit.heartPoints} pts</p>
              </div>
              <MiniBarSpark values={last7Rows.map((r) => r?.heartPoints ?? 0)} color="var(--color-cta-bg)" height={26} />
            </button>

            <button
              type="button"
              onClick={() => setDrillMetric('steps')}
              className="flex flex-col justify-between gap-2 p-3.5 text-left hover:bg-raised/40"
            >
              <div>
                <p className="text-[11px] font-medium text-zinc-400">Steps</p>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">{formatCount(todayFit.steps)}</p>
              </div>
              <MiniBarSpark values={last7Rows.map((r) => r?.steps ?? 0)} color="#6e9ed4" height={26} />
            </button>

            <button
              type="button"
              onClick={() => setDrillMetric('energyExpended')}
              className="flex flex-col justify-between gap-2 p-3.5 text-left hover:bg-raised/40"
            >
              <div>
                <p className="text-[11px] font-medium text-zinc-400">Active burn</p>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">{formatCount(todayFit.activeCalories)} kcal</p>
                <p className="text-[10px] text-zinc-500 tabular-nums">{formatCount(todayFit.energyExpended)} total w/ BMR</p>
              </div>
              <MiniBarSpark values={last7Rows.map((r) => r?.activeCalories ?? 0)} color="#c89445" height={24} />
            </button>

            <button
              type="button"
              onClick={() => setWeightModalOpen(true)}
              className="flex flex-col justify-between gap-2 p-3.5 text-left hover:bg-raised/40"
            >
              <div>
                <p className="text-[11px] font-medium text-zinc-400">Weight</p>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">
                  {latestWeight ? `${latestWeight.kg} kg` : `${weightKg} kg`}
                </p>
              </div>
              <p className="text-[11px] text-zinc-500">
                {latestWeight ? fmtDay(latestWeight.date) : 'Tap to log'}
              </p>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TRACK (Live 65+ Sports + GPS + Paced Walk) ==================== */}
      {hub === 'track' && (
        <div className="space-y-3">
          <LiveActivityTracker
            key={trackStartActivity}
            today={today}
            strideCm={strideCm}
            weightKg={weightKg}
            age={age}
            initialActivityId={trackStartActivity}
            onSaved={(s) => setDetailActivity(s)}
            onOpenSync={() => {
              setBrowseSection('sync')
              setHub('browse')
            }}
          />

          {/* Quick manual steps card */}
          <section className="card space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Manual steps</h3>
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300 hover:text-white"
                onClick={() => {
                  setBrowseSection('sync')
                  setHub('browse')
                }}
              >
                Sync 24/7 <ArrowRight size={13} />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {[500, 1000, 2500].map((n) => (
                <button
                  key={n}
                  type="button"
                  className="btn btn-ghost min-h-9 flex-1 !px-2 text-xs tabular-nums"
                  onClick={() => {
                    navigator.vibrate?.(10)
                    void addStepLog({
                      date: today,
                      steps: n,
                      source: 'manual',
                      distanceKm: stepsToKm(n, strideCm),
                      calories: estimateStepCalories(n, weightKg, strideCm),
                      activeMin: estimateActiveMinutes(n),
                    })
                  }}
                >
                  <Plus size={13} /> {formatCount(n)}
                </button>
              ))}
            </div>
            <form className="flex gap-2" onSubmit={(e) => void submitSteps(e)}>
              <input
                className="field !min-h-10 text-sm"
                type="text"
                inputMode="numeric"
                aria-label="Steps"
                placeholder={logMode === 'add' ? 'Add steps' : 'Replace daily total'}
                value={stepInput}
                onChange={(e) => setStepInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button type="submit" className="btn btn-primary !min-h-10" disabled={!Number(stepInput)}>
                {logMode === 'add' ? 'Add' : 'Set'}
              </button>
            </form>
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-raised p-0.5 text-xs">
              {(['add', 'set'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={logMode === m}
                  onClick={() => setLogMode(m)}
                  className={`min-h-7 rounded-md px-2.5 ${logMode === m ? 'bg-[var(--color-cta-bg)] font-semibold text-[var(--color-cta-fg)]' : 'text-zinc-400'}`}
                >
                  {m === 'add' ? 'Add' : 'Replace total'}
                </button>
              ))}
            </div>
          </section>

          {/* Goals & Sensor Calibration */}
          <details className="card">
            <summary className="flex min-h-9 items-center justify-between text-sm font-semibold text-white">
              <span>Goals &amp; calibration</span>
              <ChevronDown size={16} className="summary-chevron text-zinc-400" />
            </summary>
            <div className="space-y-3 pt-3">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-zinc-400">Daily Heart Points goal</p>
                <div className="flex flex-wrap gap-1.5">
                  {HEART_PT_GOAL_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setHpGoalState(setHeartPointGoal(p))}
                      className={`min-h-9 rounded-lg px-3 text-xs font-semibold tabular-nums ${hpGoal === p ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'}`}
                    >
                      {p} pts
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-zinc-400">Daily Steps goal</p>
                <div className="flex flex-wrap gap-1.5">
                  {STEP_GOAL_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setGoalState(setStepGoal(p))}
                      className={`min-h-9 rounded-lg px-3 text-xs font-semibold tabular-nums ${goal === p ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'}`}
                    >
                      {p / 1000}k
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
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
                <Field label="Distance unit">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['km', 'mi'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => {
                          localStorage.setItem('dUnit', u)
                          setDistUnit(u)
                        }}
                        className={`min-h-11 rounded-xl text-xs font-semibold ${distUnit === u ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'}`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-zinc-100">Add walking burn to Today’s calories</p>
                  <p className="text-[11px] text-zinc-500">Conservative net burn (~0.57 kcal/kg/km)</p>
                </div>
                <ToggleSwitch
                  checked={burnOn}
                  label="Add walking burn to Today's calories"
                  onChange={(next) => {
                    setBurnOn(next)
                    setStepBurnEnabled(next)
                  }}
                />
              </div>
            </div>
          </details>
        </div>
      )}

      {/* ==================== JOURNAL (Unified Timeline — every row clickable) ==================== */}
      {hub === 'journal' && (
        <div className="space-y-4">
          {journalByDate.length === 0 ? (
            <div className="card space-y-2 py-8 text-center">
              <p className="text-sm font-bold text-white">No activities recorded yet</p>
              <p className="text-xs text-zinc-400">Start tracking in Track or tap Log above to record biking, walking, cricket, or yoga.</p>
              <button type="button" className="btn btn-primary mx-auto mt-2" onClick={() => setHub('track')}>
                Track activity
              </button>
            </div>
          ) : (
            journalByDate.map(([d, items]) => {
              const dayStats = dailyMap.get(d)
              return (
                <section key={d} className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-semibold text-zinc-300">{fmtDay(d)}</h2>
                    <span className="text-[11px] text-zinc-400 tabular-nums">
                      {formatCount(dayStats?.steps ?? 0)} steps · {dayStats?.heartPoints ?? 0} pts
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map((item) => (
                      <div key={item.id} className="space-y-1.5">
                        {item.needsConfirmation && item.rawActivity && item.detectedType && (
                          <div className="card flex flex-wrap items-center justify-between gap-2 !p-3 text-xs">
                            <span className="font-medium text-zinc-200">
                              Was this {getActivityDef(item.detectedType).name.toLowerCase()}?
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                className="font-medium text-zinc-400 hover:text-white"
                                onClick={() => void confirmDetected(item.rawActivity!, false)}
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary !min-h-7 !px-2.5 text-xs"
                                onClick={() => void confirmDetected(item.rawActivity!, true)}
                              >
                                Switch
                              </button>
                            </div>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (item.rawActivity) setDetailActivity(item.rawActivity)
                            else if (item.rawWalk) setDetailWalk(item.rawWalk)
                            else if (item.rawWorkout) setDetailWorkout(item.rawWorkout)
                          }}
                          className="card flex w-full items-center gap-3 !p-3.5 text-left transition-colors hover:border-white/20"
                        >
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                            <ActivityIcon activityId={item.type} size={18} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-white">{item.title}</p>
                            <p className="mt-0.5 truncate text-xs text-zinc-400 tabular-nums">
                              {fmtClockTime(item.startedAt)} · {formatDuration(item.durationSec)}
                              {item.distanceKm > 0 ? ` · ${formatDistance(item.distanceKm, distUnit)}` : ''}
                              {item.heartPoints > 0 ? ` · ${item.heartPoints} pts` : ''}
                            </p>
                          </div>
                          {item.hasRoute && item.rawActivity?.route ? (
                            <div className="w-16 shrink-0 overflow-hidden rounded-lg border border-line">
                              <RouteMapSvg route={item.rawActivity.route} height={42} compact />
                            </div>
                          ) : (
                            <ChevronRight size={16} className="shrink-0 text-zinc-600" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )
            })
          )}
        </div>
      )}

      {/* ==================== MORE (Monochrome Dietro hub) ==================== */}
      {hub === 'browse' && (
        <div className="space-y-3">
          {browseSection !== 'menu' && (
            <button
              type="button"
              onClick={() => setBrowseSection('menu')}
              className="inline-flex min-h-9 items-center gap-1.5 px-1 text-xs font-semibold text-zinc-300 hover:text-white"
            >
              ← Back
            </button>
          )}

          {browseSection === 'menu' && (
            <ul className="card divide-y divide-line overflow-hidden !p-0">
              {[
                {
                  id: 'activity',
                  title: 'Activity',
                  sub: `${todayFit.heartPoints} pts · ${formatCount(todayFit.steps)} steps today`,
                  Icon: Activity,
                  onClick: () => setDrillMetric('heartPoints'),
                },
                {
                  id: 'measurements',
                  title: 'Body measurements',
                  sub: `Weight ${latestWeight ? `${latestWeight.kg} kg` : `${weightKg} kg`} · Height ${heightCm} cm`,
                  Icon: Ruler,
                  onClick: () => setShowMeasurements(true),
                },
                {
                  id: 'vitals',
                  title: 'Vitals',
                  sub: 'Blood pressure, heart rate, SpO₂, glucose, temp',
                  Icon: HeartPulse,
                  onClick: () => setBrowseSection('vitals'),
                },
                {
                  id: 'nutrition',
                  title: 'Nutrition',
                  sub: `${formatCount(round(todayMacros.calories))} kcal · ${formatCount(todayWater)} ml water today`,
                  Icon: Utensils,
                  onClick: () => setBrowseSection('nutrition'),
                },
                {
                  id: 'wellness',
                  title: 'Sleep & wellness',
                  sub: 'Sleep logs, fasting timer, habits & reminders',
                  Icon: Moon,
                  onClick: () => setBrowseSection('wellness'),
                },
                {
                  id: 'sync',
                  title: 'Sync & apps',
                  sub: isNative ? 'Native background sync active' : 'Google Fit, Health Connect, Apple Health, Garmin',
                  Icon: RefreshCw,
                  onClick: () => setBrowseSection('sync'),
                },
              ].map(({ id, title, sub, Icon, onClick }) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={onClick}
                    className="flex min-h-14 w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-raised/40"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                      <Icon size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-white">{title}</span>
                      <span className="block truncate text-xs text-zinc-400 tabular-nums">{sub}</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-zinc-500" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {browseSection === 'vitals' && (
            <div className="space-y-3">
              <div className="card grid grid-cols-2 divide-x divide-y divide-line overflow-hidden !p-0">
                {([
                  ['blood_pressure', 'Blood pressure'],
                  ['heart_rate', 'Heart rate'],
                  ['resting_hr', 'Resting HR'],
                  ['spo2', 'SpO₂'],
                  ['glucose', 'Blood glucose'],
                  ['body_temp', 'Body temp'],
                  ['respiratory_rate', 'Respiratory rate'],
                  ['sleep_hours', 'Sleep hours'],
                ] as const).map(([kind, label]) => {
                  const latest = vitals.find((v) => v.kind === kind)
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setVitalModalKind(kind)}
                      className="flex flex-col justify-between gap-1 p-3.5 text-left hover:bg-raised/40"
                    >
                      <span className="text-[11px] font-medium text-zinc-400">{label}</span>
                      <span className="text-base font-bold text-white tabular-nums">
                        {latest
                          ? kind === 'blood_pressure'
                            ? `${latest.value}/${latest.value2 ?? 80}`
                            : `${latest.value} ${latest.unit}`
                          : 'Add'}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        {latest ? fmtDay(latest.date) : 'Tap to log'}
                      </span>
                    </button>
                  )
                })}
              </div>
              {vitals.length > 0 && (
                <section className="card space-y-2">
                  <h3 className="text-sm font-bold text-white">Recent logs</h3>
                  <ul className="divide-y divide-line">
                    {vitals.slice(0, 12).map((v) => (
                      <li key={v.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold text-white tabular-nums">
                            {v.kind === 'blood_pressure' ? `${v.value}/${v.value2 ?? 80} mmHg` : `${v.value} ${v.unit}`}
                            <span className="ml-2 text-xs font-normal capitalize text-zinc-400">{v.kind.replace(/_/g, ' ')}</span>
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {fmtDay(v.date)}
                            {v.bodyPosition ? ` · ${v.bodyPosition}` : ''}
                            {v.armLocation ? ` · ${v.armLocation} arm` : ''}
                            {v.pulse ? ` · ${v.pulse} bpm` : ''}
                            {v.note ? ` · ${v.note}` : ''}
                          </p>
                        </div>
                        <button type="button" className="icon-btn" aria-label="Delete vital" onClick={() => void db.vitals.delete(v.id)}>
                          <Trash2 size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {browseSection === 'nutrition' && (
            <div className="card space-y-3">
              <div className="flex items-center gap-2.5">
                <Utensils size={16} className="text-zinc-200" />
                <h3 className="text-sm font-bold text-white">Today’s nutrition</h3>
              </div>
              <div className="grid grid-cols-2 divide-x divide-line rounded-xl border border-line bg-raised/45 py-3 text-center">
                <div>
                  <p className="text-[11px] text-zinc-400">Calories in</p>
                  <p className="mt-0.5 text-xl font-bold text-white tabular-nums">{formatCount(round(todayMacros.calories))}</p>
                </div>
                <div>
                  <p className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                    <Droplet size={11} className="text-info" /> Water
                  </p>
                  <p className="mt-0.5 text-xl font-bold text-white tabular-nums">{formatCount(todayWater)} ml</p>
                </div>
              </div>
              <div className="grid grid-cols-4 divide-x divide-line border-t border-line pt-3 text-center text-xs tabular-nums">
                <div>
                  <p className="text-zinc-400">Protein</p>
                  <p className="mt-0.5 font-bold text-protein">{round(todayMacros.proteinG)}g</p>
                </div>
                <div>
                  <p className="text-zinc-400">Carbs</p>
                  <p className="mt-0.5 font-bold text-carbs">{round(todayMacros.carbsG)}g</p>
                </div>
                <div>
                  <p className="text-zinc-400">Fat</p>
                  <p className="mt-0.5 font-bold text-fat">{round(todayMacros.fatG)}g</p>
                </div>
                <div>
                  <p className="text-zinc-400">Fiber</p>
                  <p className="mt-0.5 font-bold text-zinc-200">{round(todayMacros.fiberG)}g</p>
                </div>
              </div>
              <p className="border-t border-line pt-2.5 text-xs text-zinc-400 tabular-nums">
                Net balance today: <strong className="text-white">{round(todayMacros.calories) - todayFit.energyExpended >= 0 ? '+' : ''}{formatCount(round(todayMacros.calories) - todayFit.energyExpended)} kcal</strong> vs {formatCount(todayFit.energyExpended)} total ({formatCount(todayFit.restingCalories)} BMR + {formatCount(todayFit.activeCalories)} active).
              </p>
            </div>
          )}

          {browseSection === 'wellness' && <WellnessTab />}
          {browseSection === 'sync' && (
            <div className="space-y-3">
              {isNative && (
                <section className="card flex items-center justify-between gap-3 !p-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">Device background sync</p>
                    <p className="text-xs text-zinc-400">
                      {nativePerms && isNativePermissionsComplete(nativePerms)
                        ? 'Hardware step counter & location permissions granted.'
                        : 'Grant permissions to sync steps automatically.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncingNative}
                    className="btn btn-primary !min-h-9 shrink-0 !px-3 text-xs"
                    onClick={() => void handleGrantNativeAndSync()}
                  >
                    {syncingNative ? 'Syncing…' : 'Sync now'}
                  </button>
                </section>
              )}
              <ConnectedApps onImported={() => setHub('home')} />
            </div>
          )}
        </div>
      )}

      {/* ==================== Modals ==================== */}
      {showAddActivity && (
        <AddActivityModal
          today={today}
          weightKg={weightKg}
          age={age}
          initialType={addActivityType}
          onClose={() => setShowAddActivity(false)}
          onSaved={() => setHub('journal')}
        />
      )}

      {vitalModalKind && (
        <AddVitalModal kind={vitalModalKind} onClose={() => setVitalModalKind(null)} />
      )}

      {detailActivity && (
        <ActivityDetailModal activity={detailActivity} onClose={() => setDetailActivity(null)} />
      )}

      {detailWalk && (
        <WalkDetailModal walk={detailWalk} onClose={() => setDetailWalk(null)} />
      )}

      {detailWorkout && (
        <WorkoutJournalDetailModal workout={detailWorkout} onClose={() => setDetailWorkout(null)} />
      )}

      {showMeasurements && (
        <BodyMeasurementsSheet weightUnit={getWorkoutWeightUnit()} onClose={() => setShowMeasurements(false)} />
      )}

      {drillMetric && (
        <ActivityDrilldownModal
          initialMetric={drillMetric}
          dailyMap={dailyMap}
          stepLogs={stepLogs}
          activities={activities}
          walkSessions={walkSessions}
          workoutSessions={workoutSessions}
          stepGoal={goal}
          heartPtGoal={hpGoal}
          bmrKcal={bmrKcal}
          today={today}
          suspended={Boolean(showAddActivity || detailActivity || detailWalk || detailWorkout)}
          onAddActivity={() => {
            setAddActivityType('walking')
            setShowAddActivity(true)
          }}
          onOpenActivity={(a) => setDetailActivity(a)}
          onOpenWalk={(w) => setDetailWalk(w)}
          onOpenWorkout={(wo) => setDetailWorkout(wo)}
          onOpenSync={() => {
            setDrillMetric(null)
            setBrowseSection('sync')
            setHub('browse')
          }}
          onClose={() => setDrillMetric(null)}
        />
      )}

      {weightModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Log weight"
          className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4"
          onClick={() => setWeightModalOpen(false)}
        >
          <div className="card w-full max-w-xs space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Log weight</h3>
              <button
                type="button"
                className="text-xs font-medium text-zinc-400 hover:text-white"
                onClick={() => {
                  setWeightModalOpen(false)
                  setShowMeasurements(true)
                }}
              >
                All body stats →
              </button>
            </div>
            <Field label="Weight (kg)">
              <NumberInput label="Weight in kg" value={Number(weightInput) || weightKg} onChange={(v) => setWeightInput(String(v))} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setWeightModalOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={() => void saveWeightLog()}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

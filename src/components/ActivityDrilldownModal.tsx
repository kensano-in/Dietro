import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Footprints,
  HeartPulse,
  MoreVertical,
  Plus,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { formatDuration } from '../lib/activity.ts'
import { getWeekDatesSunSat } from '../lib/activityCatalog.ts'
import { formatCount } from '../lib/app.ts'
import { addDays, fmtClockTime } from '../lib/date.ts'
import { db, type ActivitySession, type StepLog, type WalkSession, type WorkoutSession } from '../lib/db.ts'
import {
  buildHourlySeriesForDay,
  buildMonthWeeksSummary,
  buildSourceDataForDay,
  formatFullDayTitle,
  formatWeekRangeTitle,
  niceYAxis,
  type AnalyticsMetric,
} from '../lib/fitAnalytics.ts'
import { buildUnifiedJournal, type DailyFitMetrics } from '../lib/fitSummary.ts'
import { ActivityIcon } from './ActivityVisuals.tsx'
import { useBodyScrollLock, useEscapeKey } from './ui.tsx'

export type DrillMetric = AnalyticsMetric
type PeriodTab = 'day' | 'week' | 'month'

const METRIC_META: Record<
  DrillMetric,
  { label: string; short: string; unit: string; color: string; bgBar: string; desc: string }
> = {
  heartPoints: {
    label: 'Heart Points',
    short: 'Heart Points',
    unit: 'pts',
    color: '#f4f4f5',
    bgBar: 'bg-[var(--color-cta-bg)]',
    desc: 'Earn 1 Heart Point per minute for moderate effort (brisk walking, casual biking) and 2 for vigorous effort.',
  },
  steps: {
    label: 'Steps',
    short: 'Steps',
    unit: 'steps',
    color: '#6e9ed4',
    bgBar: 'bg-info',
    desc: 'Steps are a useful measure of how much you’re moving around, and can help you spot changes in your activity levels.',
  },
  energyExpended: {
    label: 'Energy expended',
    short: 'Energy',
    unit: 'kcal',
    color: '#c89445',
    bgBar: 'bg-carbs',
    desc: 'Total burn combines your resting metabolism (Mifflin–St Jeor BMR accrued minute-by-minute) with active burn from steps, cardio, and strength training.',
  },
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function formatShortDayTooltip(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const wk = new Date(y!, (m ?? 1) - 1, d ?? 1).toLocaleDateString('en-US', { weekday: 'short' })
  return `${d} ${wk}`
}

export function ActivityDrilldownModal({
  initialMetric,
  initialPeriod = 'week',
  dailyMap,
  stepLogs,
  activities,
  walkSessions,
  workoutSessions,
  stepGoal,
  heartPtGoal,
  bmrKcal,
  today,
  onClose,
  onAddActivity,
  onOpenActivity,
  onOpenWalk,
  onOpenWorkout,
  onOpenSync,
  suspended = false,
}: {
  initialMetric: DrillMetric
  initialPeriod?: PeriodTab
  dailyMap: Map<string, DailyFitMetrics>
  stepLogs: StepLog[]
  activities: ActivitySession[]
  walkSessions: WalkSession[]
  workoutSessions: WorkoutSession[]
  stepGoal: number
  heartPtGoal: number
  bmrKcal: number
  today: string
  onClose: () => void
  onAddActivity?: () => void
  onOpenActivity?: (a: ActivitySession) => void
  onOpenWalk?: (w: WalkSession) => void
  onOpenWorkout?: (wo: WorkoutSession) => void
  onOpenSync?: () => void
  suspended?: boolean
}) {
  useBodyScrollLock()

  const [period, setPeriod] = useState<PeriodTab>(initialPeriod)
  const [metric, setMetric] = useState<DrillMetric>(initialMetric)
  const [anchorDate, setAnchorDate] = useState(today)
  const [selectedDayHour, setSelectedDayHour] = useState<number | null>(null)
  const [selectedWeekIdx, setSelectedWeekIdx] = useState<number | null>(null)
  const [showSources, setShowSources] = useState(false)
  const [showMenu, setShowMenu] = useState(false)

  useEscapeKey(() => {
    if (suspended) return
    if (showMenu) { setShowMenu(false); return }
    if (showSources) { setShowSources(false); return }
    onClose()
  })

  const touchStartX = useRef<number | null>(null)

  const meta = METRIC_META[metric]
  const goal =
    metric === 'heartPoints'
      ? heartPtGoal
      : metric === 'steps'
        ? stepGoal
        : Math.max(1200, bmrKcal + 300)

  const yearNum = Number(anchorDate.slice(0, 4)) || 2026
  const monthIdx = Math.max(0, (Number(anchorDate.slice(5, 7)) || 1) - 1)

  const todayYear = Number(today.slice(0, 4)) || 2026
  const todayMonthIdx = Math.max(0, (Number(today.slice(5, 7)) || 1) - 1)

  // Week data (Sun – Sat)
  const weekDates = useMemo(() => getWeekDatesSunSat(anchorDate), [anchorDate])
  const weekRows = useMemo(
    () =>
      weekDates.map((d) => {
        const m = dailyMap.get(d)
        return {
          date: d,
          value: m?.[metric] ?? 0,
          resting: m?.restingCalories ?? 0,
          active: m?.activeCalories ?? 0,
        }
      }),
    [weekDates, dailyMap, metric],
  )
  const weekTotal = weekRows.reduce((s, r) => s + r.value, 0)
  const weekResting = weekRows.reduce((s, r) => s + r.resting, 0)
  const weekActive = weekRows.reduce((s, r) => s + r.active, 0)
  const weekScale = useMemo(
    () => niceYAxis(weekRows.map((r) => r.value), metric === 'energyExpended' ? 0 : goal),
    [weekRows, goal, metric],
  )

  // Day 24-hour data
  const hourlyRows = useMemo(
    () =>
      buildHourlySeriesForDay({
        date: anchorDate,
        stepLogs,
        activities,
        workouts: workoutSessions,
        bmrKcal,
        isToday: anchorDate === today,
      }),
    [anchorDate, stepLogs, activities, workoutSessions, bmrKcal, today],
  )
  const dayEntry = dailyMap.get(anchorDate)
  const dayTotal = dayEntry?.[metric] ?? 0
  const dayResting = dayEntry?.restingCalories ?? (anchorDate === today ? hourlyRows.reduce((s, b) => s + b.restingKcal, 0) : bmrKcal)
  const dayActive = dayEntry?.activeCalories ?? 0
  const dayScale = useMemo(
    () => niceYAxis(hourlyRows.map((r) => r[metric]), 0),
    [hourlyRows, metric],
  )
  const dayActivities = useMemo(
    () => buildUnifiedJournal(activities, walkSessions, workoutSessions).filter((i) => i.date === anchorDate),
    [activities, walkSessions, workoutSessions, anchorDate],
  )
  const sourceRows = useMemo(
    () =>
      buildSourceDataForDay({
        date: anchorDate,
        stepLogs,
        activities,
        walks: walkSessions,
        workouts: workoutSessions,
      }),
    [anchorDate, stepLogs, activities, walkSessions, workoutSessions],
  )

  // Month data (proportional heat bubbles + weekly rows)
  const monthPrefix = `${yearNum}-${String(monthIdx + 1).padStart(2, '0')}-`
  const daysInMonth = new Date(yearNum, monthIdx + 1, 0).getDate()
  const leadBlanks = new Date(yearNum, monthIdx, 1).getDay()
  const monthDayValues = useMemo(() => {
    const y = Number(anchorDate.slice(0, 4)) || 2026
    const mIdx = Math.max(0, (Number(anchorDate.slice(5, 7)) || 1) - 1)
    const prefix = `${y}-${String(mIdx + 1).padStart(2, '0')}-`
    const count = new Date(y, mIdx + 1, 0).getDate()
    const map = new Map<string, number>()
    let maxV = 0
    let total = 0
    for (let d = 1; d <= count; d++) {
      const key = `${prefix}${String(d).padStart(2, '0')}`
      const val = dailyMap.get(key)?.[metric] ?? 0
      map.set(key, val)
      if (val > maxV) maxV = val
      total += val
    }
    return { map, maxV, total }
  }, [anchorDate, dailyMap, metric])

  const monthWeeks = useMemo(() => {
    const y = Number(anchorDate.slice(0, 4)) || 2026
    const mIdx = Math.max(0, (Number(anchorDate.slice(5, 7)) || 1) - 1)
    return buildMonthWeeksSummary(y, mIdx, dailyMap)
  }, [anchorDate, dailyMap])

  const canGoNext =
    period === 'day'
      ? anchorDate < today
      : period === 'week'
        ? weekDates[6]! < today
        : yearNum < todayYear || (yearNum === todayYear && monthIdx < todayMonthIdx)

  function shiftPeriod(dir: -1 | 1) {
    if (dir === 1 && !canGoNext) return
    setSelectedDayHour(null)
    setSelectedWeekIdx(null)
    if (period === 'day') {
      const next = addDays(anchorDate, dir)
      setAnchorDate(next > today ? today : next)
    } else if (period === 'week') {
      const next = addDays(anchorDate, dir * 7)
      setAnchorDate(next > today ? today : next)
    } else {
      const dt = new Date(yearNum, monthIdx + dir, 1)
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`
      setAnchorDate(key > today ? today : key)
    }
  }

  function onChartTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null
  }
  function onChartTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return
    const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current
    touchStartX.current = null
    if (Math.abs(dx) > 55) {
      shiftPeriod(dx < 0 ? 1 : -1)
    }
  }

  const periodTitle =
    period === 'day'
      ? formatFullDayTitle(anchorDate)
      : period === 'week'
        ? formatWeekRangeTitle(weekDates[0]!, weekDates[6]!)
        : `${MONTH_NAMES[monthIdx]} ${yearNum}`

  const headlineTotal = period === 'day' ? dayTotal : period === 'week' ? weekTotal : monthDayValues.total

  const todayDow = new Date(`${today}T12:00:00`).getDay()
  const MetricIcon = metric === 'heartPoints' ? HeartPulse : metric === 'steps' ? Footprints : Zap

  // Selected tooltip position math (clamped inside container so it never clips off-screen)
  const clampedTooltipPct = (idx: number, totalCount: number) => {
    const raw = ((idx + 0.5) / totalCount) * 100
    return Math.min(76, Math.max(24, raw))
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="My activity"
      className="opaque-screen fixed inset-0 z-[45] flex flex-col overflow-y-auto"
    >
      {/* Sticky Native Header */}
      <header className="sticky top-0 z-20 border-b border-line bg-[var(--color-canvas)]/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-14 max-w-md items-center gap-1 px-2 pt-[env(safe-area-inset-top)]">
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <ArrowLeft size={21} />
          </button>
          <h2 className="min-w-0 flex-1 truncate px-1 text-lg font-bold text-white">My activity</h2>
          {onAddActivity && (
            <button type="button" className="icon-btn" aria-label="Log activity" onClick={onAddActivity}>
              <Plus size={21} />
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              className="icon-btn"
              aria-label="More options"
              onClick={() => setShowMenu((m) => !m)}
            >
              <MoreVertical size={19} />
            </button>
            {showMenu && (
              <div
                role="menu"
                className="absolute right-1 top-11 z-30 w-48 overflow-hidden rounded-xl border border-line bg-card py-1 shadow-2xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMenu(false)
                    setShowSources(true)
                  }}
                  className="flex w-full items-center px-3.5 py-2.5 text-left text-xs font-medium text-zinc-200 hover:bg-raised"
                >
                  See source data
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMenu(false)
                    setAnchorDate(today)
                    setSelectedDayHour(null)
                    setSelectedWeekIdx(null)
                  }}
                  className="flex w-full items-center px-3.5 py-2.5 text-left text-xs font-medium text-zinc-200 hover:bg-raised"
                >
                  Jump to today
                </button>
                {onOpenSync && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowMenu(false)
                      onClose()
                      onOpenSync()
                    }}
                    className="flex w-full items-center px-3.5 py-2.5 text-left text-xs font-medium text-zinc-200 hover:bg-raised"
                  >
                    Sync &amp; connected apps
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Clean underline tabs: Day | Week | Month */}
        <div role="tablist" aria-label="Activity timeframe" className="mx-auto grid max-w-md grid-cols-3">
          {([
            ['day', 'Day'],
            ['week', 'Week'],
            ['month', 'Month'],
          ] as const).map(([id, label]) => {
            const active = period === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setPeriod(id)
                  setSelectedDayHour(null)
                  setSelectedWeekIdx(null)
                }}
                className={`relative min-h-11 text-sm font-semibold transition-colors ${
                  active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-6 bottom-0 h-[2px] rounded-full bg-[var(--color-cta-bg)]"
                  />
                )}
              </button>
            )
          })}
        </div>
      </header>

      <div
        className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pt-4 pb-[calc(4rem+env(safe-area-inset-bottom))]"
        onClick={() => showMenu && setShowMenu(false)}
      >
        {/* Period navigator + total */}
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="icon-btn" aria-label="Previous period" onClick={() => shiftPeriod(-1)}>
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-[15px] font-bold text-white">{periodTitle}</p>
            <p className="mt-1 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-zinc-300 tabular-nums">
              <MetricIcon size={14} style={{ color: meta.color }} aria-hidden="true" />
              <span>
                {formatCount(headlineTotal)} {meta.unit}
              </span>
            </p>
            {metric === 'energyExpended' && (() => {
              const rest = period === 'day'
                ? dayResting
                : period === 'week'
                  ? weekResting
                  : monthWeeks.reduce((s, w) => s + w.restingKcal, 0)
              const act = period === 'day'
                ? dayActive
                : period === 'week'
                  ? weekActive
                  : monthWeeks.reduce((s, w) => s + w.activeKcal, 0)
              return (
                <p className="mt-1 text-[11px] text-zinc-400 tabular-nums">
                  {formatCount(rest)} resting BMR · <span className="font-semibold text-carbs">{formatCount(act)} active</span>
                </p>
              )
            })()}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next period"
            disabled={!canGoNext}
            onClick={() => shiftPeriod(1)}
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Interactive Chart Stage (swipe left/right to navigate periods) */}
        <div
          className="touch-pan-y select-none"
          onTouchStart={onChartTouchStart}
          onTouchEnd={onChartTouchEnd}
        >
          {/* ─── DAY: 24-Hour Timeline Bar Chart ─── */}
          {period === 'day' && (
            <div className="relative pt-10">
              {selectedDayHour !== null && (() => {
                const b = hourlyRows[selectedDayHour]
                if (!b) return null
                const val = b[metric]
                const timeStr = b.peakTimestamp
                  ? fmtClockTime(b.peakTimestamp)
                  : `${String(b.hour).padStart(2, '0')}:00`
                const leftPct = clampedTooltipPct(selectedDayHour, 24)
                return (
                  <div
                    role="status"
                    className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-white shadow-xl tabular-nums"
                    style={{ left: `${leftPct}%` }}
                  >
                    <span style={{ color: meta.color }}>
                      {formatCount(val)} {meta.unit}
                    </span>{' '}
                    {metric === 'energyExpended' && (
                      <span className="font-normal text-zinc-400">
                        ({formatCount(b.restingKcal)} BMR · {formatCount(b.activeKcal)} act){' '}
                      </span>
                    )}
                    <span className="font-normal text-zinc-300">at {timeStr}</span>
                  </div>
                )
              })()}

              <div className="relative flex h-40 items-end gap-1 border-b border-line pr-11">
                {/* Horizontal gridlines + right Y-axis labels */}
                {dayScale.ticks.map((tick) => {
                  const pct = (tick / dayScale.max) * 100
                  return (
                    <div
                      key={tick}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 flex items-center"
                      style={{ bottom: `${pct}%` }}
                    >
                      <span className="h-px flex-1 bg-white/8" />
                      <span className="w-11 pl-1.5 text-right text-[10px] text-zinc-500 tabular-nums">
                        {formatCount(tick)}
                      </span>
                    </div>
                  )
                })}

                {hourlyRows.map((b) => {
                  const val = b[metric]
                  const pct = val > 0 ? Math.max(4, (val / dayScale.max) * 100) : 0
                  const selected = selectedDayHour === b.hour
                  return (
                    <button
                      key={b.hour}
                      type="button"
                      aria-label={`${b.hour}:00 — ${formatCount(val)} ${meta.unit}`}
                      onClick={() => setSelectedDayHour(selected ? null : b.hour)}
                      className="group relative flex h-full flex-1 items-end justify-center focus:outline-none"
                    >
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed border-white/40"
                        />
                      )}
                      {val > 0 && (
                        metric === 'energyExpended' ? (
                          <span
                            className={`flex w-full max-w-[8px] flex-col justify-end overflow-hidden rounded-t-[2px] transition-all duration-200 ${
                              selected ? 'opacity-100 brightness-115' : 'opacity-90 group-hover:opacity-100'
                            }`}
                            style={{ height: `${Math.min(100, pct)}%` }}
                          >
                            {b.activeKcal > 0 && (
                              <span
                                className="block w-full bg-carbs"
                                style={{ height: `${Math.max(8, (b.activeKcal / val) * 100)}%` }}
                              />
                            )}
                            {b.restingKcal > 0 && (
                              <span
                                className="block w-full flex-1 bg-zinc-600/80"
                              />
                            )}
                          </span>
                        ) : (
                          <span
                            className={`block w-full max-w-[8px] rounded-t-[2px] transition-all duration-200 ${
                              selected ? 'opacity-100 brightness-115' : 'opacity-90 group-hover:opacity-100'
                            }`}
                            style={{
                              height: `${Math.min(100, pct)}%`,
                              backgroundColor: meta.color,
                            }}
                          />
                        )
                      )}
                    </button>
                  )
                })}
              </div>

              {/* X-axis 0 · 4 · 8 · 12 · 16 · 20 · 24 */}
              <div className="mt-1.5 flex items-center justify-between pr-11 text-[10px] text-zinc-500 tabular-nums">
                {[0, 4, 8, 12, 16, 20, 24].map((h) => (
                  <span key={h}>{h}</span>
                ))}
              </div>
            </div>
          )}

          {/* ─── WEEK: 7-Day Bar Chart with Tappable Floating Callout ─── */}
          {period === 'week' && (
            <div className="relative pt-10">
              {selectedWeekIdx !== null && (() => {
                const row = weekRows[selectedWeekIdx]
                if (!row) return null
                const leftPct = clampedTooltipPct(selectedWeekIdx, 7)
                return (
                  <div
                    role="status"
                    className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-white shadow-xl tabular-nums"
                    style={{ left: `${leftPct}%` }}
                  >
                    <span style={{ color: meta.color }}>
                      {formatCount(row.value)} {meta.unit}
                    </span>{' '}
                    {metric === 'energyExpended' && (
                      <span className="font-normal text-zinc-400">
                        ({formatCount(row.resting)} BMR · {formatCount(row.active)} act){' '}
                      </span>
                    )}
                    <span className="font-normal text-zinc-300">on {formatShortDayTooltip(row.date)}</span>
                  </div>
                )
              })()}

              <div className="relative flex h-44 items-end justify-between gap-2 border-b border-line pr-12">
                {weekScale.ticks.map((tick) => {
                  const pct = (tick / weekScale.max) * 100
                  const isGoalLine = metric !== 'energyExpended' && tick === goal
                  return (
                    <div
                      key={tick}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 flex items-center"
                      style={{ bottom: `${pct}%` }}
                    >
                      <span
                        className={`h-px flex-1 ${
                          isGoalLine ? 'border-t border-dashed border-white/25 bg-transparent' : 'bg-white/8'
                        }`}
                      />
                      <span className="w-12 pl-1.5 text-right text-[10px] text-zinc-500 tabular-nums">
                        {formatCount(tick)}
                      </span>
                    </div>
                  )
                })}

                {metric !== 'energyExpended' && !weekScale.ticks.includes(goal) && goal < weekScale.max && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 pr-12"
                    style={{ bottom: `${(goal / weekScale.max) * 100}%` }}
                  >
                    <span className="block border-t border-dashed border-white/25" />
                  </div>
                )}

                {weekRows.map((row, idx) => {
                  const pct = row.value > 0 ? Math.max(4, (row.value / weekScale.max) * 100) : 0
                  const selected = selectedWeekIdx === idx
                  return (
                    <button
                      key={row.date}
                      type="button"
                      aria-label={`${formatFullDayTitle(row.date)}: ${formatCount(row.value)} ${meta.unit}`}
                      onClick={() => setSelectedWeekIdx(selected ? null : idx)}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                    >
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed border-white/40"
                        />
                      )}
                      {row.value > 0 ? (
                        metric === 'energyExpended' ? (
                          <span
                            className={`flex w-3.5 flex-col justify-end overflow-hidden rounded-t-[3px] transition-all duration-300 ${
                              selected ? 'brightness-115 scale-x-110' : 'opacity-90 group-hover:opacity-100'
                            }`}
                            style={{ height: `${Math.min(100, pct)}%` }}
                          >
                            {row.active > 0 && (
                              <span
                                className="block w-full bg-carbs"
                                style={{ height: `${Math.max(6, (row.active / row.value) * 100)}%` }}
                              />
                            )}
                            {row.resting > 0 && (
                              <span className="block w-full flex-1 bg-zinc-600/80" />
                            )}
                          </span>
                        ) : (
                          <span
                            className={`block w-3.5 rounded-t-[3px] transition-all duration-300 ${
                              selected ? 'brightness-115 scale-x-110' : 'opacity-90 group-hover:opacity-100'
                            }`}
                            style={{
                              height: `${Math.min(100, pct)}%`,
                              backgroundColor: meta.color,
                            }}
                          />
                        )
                      ) : (
                        <span className="block h-0.5 w-3.5 rounded-full bg-white/15" />
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Weekday labels */}
              <div className="mt-2 flex items-center justify-between gap-2 pr-12 text-center">
                {weekRows.map((row, idx) => {
                  const wk = new Date(`${row.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })
                  const isToday = row.date === today
                  const selected = selectedWeekIdx === idx
                  return (
                    <button
                      key={row.date}
                      type="button"
                      onClick={() => {
                        setAnchorDate(row.date)
                        setPeriod('day')
                      }}
                      className={`flex-1 text-[11px] transition-colors ${
                        isToday || selected ? 'font-bold text-white' : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {wk}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* ─── MONTH: Proportional Scaled Heat-Circle Calendar ─── */}
          {period === 'month' && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-7 gap-y-2 text-center">
                {Array.from({ length: leadBlanks }).map((_, i) => (
                  <div key={`b-${i}`} className="h-11" />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const dayNum = i + 1
                  const key = `${monthPrefix}${String(dayNum).padStart(2, '0')}`
                  const val = monthDayValues.map.get(key) ?? 0
                  const refPeak = Math.max(goal * 1.4, monthDayValues.maxV, 1)
                  const ratio = val > 0 ? Math.min(1, Math.sqrt(val / refPeak)) : 0
                  // Proportional diameter from 22px (zero/empty) up to 44px (peak days)
                  const diameter = val > 0 ? Math.round(24 + ratio * 22) : 28
                  const isFuture = key > today
                  const isToday = key === today
                  const hitGoal = metric !== 'energyExpended' && val >= goal

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={isFuture}
                      onClick={() => {
                        setAnchorDate(key)
                        setPeriod('day')
                        setSelectedDayHour(null)
                      }}
                      aria-label={`${formatFullDayTitle(key)}: ${formatCount(val)} ${meta.unit}`}
                      className="relative grid h-11 place-items-center disabled:opacity-35"
                    >
                      {val > 0 ? (
                        <span
                          className="grid place-items-center rounded-full transition-transform duration-200 hover:scale-105"
                          style={{
                            width: diameter,
                            height: diameter,
                            backgroundColor:
                              metric === 'heartPoints'
                                ? `rgba(244, 244, 245, ${0.22 + ratio * 0.65})`
                                : metric === 'steps'
                                  ? `rgba(110, 158, 212, ${0.24 + ratio * 0.66})`
                                  : `rgba(200, 148, 69, ${0.24 + ratio * 0.66})`,
                          }}
                        >
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              metric === 'heartPoints' && ratio > 0.45 ? 'text-[#09090b]' : 'text-white'
                            }`}
                          >
                            {dayNum}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={`grid size-7 place-items-center rounded-full text-xs tabular-nums ${
                            isToday
                              ? 'border border-white/50 font-bold text-white'
                              : isFuture
                                ? 'text-zinc-600'
                                : 'bg-raised/70 text-zinc-400'
                          }`}
                        >
                          {dayNum}
                        </span>
                      )}
                      {hitGoal && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0.5 size-1 rounded-full bg-white"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="grid grid-cols-7 border-t border-line pt-2 text-center text-[11px]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, idx) => (
                  <span
                    key={d}
                    className={
                      yearNum === todayYear && monthIdx === todayMonthIdx && idx === todayDow
                        ? 'font-bold text-white'
                        : 'text-zinc-500'
                    }
                  >
                    {d}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Metric Toggle (Heart Points | Steps | Energy) */}
        <div className="flex items-center justify-center gap-2 pt-1">
          {(['heartPoints', 'steps', 'energyExpended'] as const).map((id) => {
            const active = metric === id
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setMetric(id)
                  setSelectedDayHour(null)
                  setSelectedWeekIdx(null)
                }}
                className={`min-h-9 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-transparent bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                    : 'border-line bg-card text-zinc-300 hover:border-white/20'
                }`}
              >
                {METRIC_META[id].short}
              </button>
            )
          })}
        </div>

        {/* Concise educational explanation + Energy legend */}
        {metric === 'energyExpended' && (
          <div className="flex items-center justify-center gap-4 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] bg-zinc-600/80" aria-hidden="true" />
              Resting BMR
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] bg-carbs" aria-hidden="true" />
              Active burn
            </span>
          </div>
        )}
        <p className="text-xs leading-relaxed text-zinc-400">{meta.desc}</p>

        {/* See source data trigger on Day view */}
        {period === 'day' && (
          <div className="border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setShowSources(true)}
              className="text-xs font-semibold text-info hover:underline"
            >
              See source data ({sourceRows.length})
            </button>
          </div>
        )}

        {/* ─── Contextual Breakdown Lists ─── */}
        {period === 'day' && (
          <section className="space-y-2 border-t border-line pt-4">
            {dayActivities.length === 0 ? (
              <p className="py-4 text-center text-xs text-zinc-500">
                No sessions logged on {formatFullDayTitle(anchorDate)}.
              </p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
                {dayActivities.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.rawActivity && onOpenActivity) onOpenActivity(item.rawActivity)
                        else if (item.rawWalk && onOpenWalk) onOpenWalk(item.rawWalk)
                        else if (item.rawWorkout && onOpenWorkout) onOpenWorkout(item.rawWorkout)
                      }}
                      className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-raised/45"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                        <ActivityIcon activityId={item.type} size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] text-zinc-500 tabular-nums">{fmtClockTime(item.startedAt)}</p>
                        <p className="truncate text-sm font-bold text-white">{item.title}</p>
                        <p className="text-xs text-zinc-400 tabular-nums">
                          {formatDuration(item.durationSec)}
                          {item.steps > 0 ? ` · ${formatCount(item.steps)} steps` : ''}
                          {item.distanceKm > 0 ? ` · ${item.distanceKm.toFixed(2)} km` : ''}
                          {item.heartPoints > 0 ? ` · ${item.heartPoints} pts` : ''}
                        </p>
                      </div>
                      <ChevronRight size={16} className="shrink-0 text-zinc-600" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {period === 'week' && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
            {weekRows.map((row) => (
              <li key={row.date}>
                <button
                  type="button"
                  disabled={row.date > today}
                  onClick={() => {
                    setAnchorDate(row.date)
                    setPeriod('day')
                    setSelectedDayHour(null)
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-raised/45 disabled:opacity-40"
                >
                  <div>
                    <p className="text-xs text-zinc-400">{formatFullDayTitle(row.date)}</p>
                    <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                      {formatCount(row.value)} {meta.unit}
                      {metric === 'energyExpended' && (
                        <span className="ml-1.5 text-xs font-normal text-zinc-400">
                          ({formatCount(row.resting)} BMR · {formatCount(row.active)} active)
                        </span>
                      )}
                    </p>
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-zinc-600" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {period === 'month' && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
            {monthWeeks.map((w) => {
              const val = w[metric]
              return (
                <li key={w.startDate}>
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(w.startDate <= today ? w.startDate : today)
                      setPeriod('week')
                      setSelectedWeekIdx(null)
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-raised/45"
                  >
                    <div>
                      <p className="text-xs text-zinc-400">{formatWeekRangeTitle(w.startDate, w.endDate)}</p>
                      <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                        {formatCount(val)} {meta.unit}
                        {metric === 'energyExpended' && (
                          <span className="ml-1.5 text-xs font-normal text-zinc-400">
                            ({formatCount(w.restingKcal)} BMR · {formatCount(w.activeKcal)} active)
                          </span>
                        )}
                      </p>
                    </div>
                    <ChevronRight size={16} className="shrink-0 text-zinc-600" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* ─── Source Data Audit Modal ("See source data") ─── */}
      {showSources && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Source data"
          className="fixed inset-0 z-[55] grid place-items-end bg-black/80 p-0 sm:place-items-center sm:p-4"
          onClick={() => setShowSources(false)}
        >
          <div
            className="opaque-sheet flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-2xl border border-line sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <div>
                <h3 className="text-base font-bold text-white">Source data</h3>
                <p className="text-xs text-zinc-400">{formatFullDayTitle(anchorDate)}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close source data" onClick={() => setShowSources(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              {sourceRows.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No recorded source entries for this day.
                </p>
              ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
                  {sourceRows.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-2 px-3.5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{row.title}</p>
                        <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                          {row.timeLabel} · {row.sourceLabel}
                          {row.steps > 0 ? ` · ${formatCount(row.steps)} steps` : ''}
                          {row.heartPoints > 0 ? ` · ${row.heartPoints} pts` : ''}
                          {row.calories > 0 ? ` · ${row.calories} kcal` : ''}
                        </p>
                      </div>
                      {row.deletable && (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Delete ${row.title}`}
                          onClick={() => {
                            if (row.kind === 'stepLog') void db.stepLogs.delete(row.rawId)
                            else if (row.kind === 'activity') void db.activities.delete(row.rawId)
                            else if (row.kind === 'walk') void db.walkSessions.delete(row.rawId)
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

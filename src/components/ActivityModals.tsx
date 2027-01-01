import { useMemo, useState } from 'react'
import {
  Check,
  Clock,
  Footprints,
  LocateFixed,
  Search,
  Trash2,
} from 'lucide-react'
import {
  ACTIVITY_CATALOG,
  ACTIVITY_CATEGORIES,
  autoActivityTitle,
  calculateActivitySummary,
  getActivityDef,
  type ActivityCategory,
} from '../lib/activityCatalog.ts'
import { formatDistance, formatDuration, getDistanceUnit } from '../lib/activity.ts'
import { formatCount } from '../lib/app.ts'
import { dateKey, fmtClockTime, fmtDay } from '../lib/date.ts'
import { db, saveActivitySession, saveVitalEntry, type ActivitySession, type VitalKind, type WalkSession, type WorkoutSession } from '../lib/db.ts'
import { formatPaceMinKm } from '../lib/motionGps.ts'
import { findExercise } from '../lib/workoutData.ts'
import { ActivityIcon, RouteMapSvg, SmoothAreaChart } from './ActivityVisuals.tsx'
import { Field, NumberInput, Sheet } from './ui.tsx'

/** Searchable 65+ activity picker (Google Fit library + Indian favorites). */
export function ActivityPickerSheet({
  selectedId,
  onSelect,
  onClose,
}: {
  selectedId?: string
  onSelect: (id: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<ActivityCategory | 'all'>('all')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return ACTIVITY_CATALOG.filter((a) => {
      if (cat !== 'all' && a.category !== cat) return false
      if (q && !a.name.toLowerCase().includes(q) && !a.category.toLowerCase().includes(q)) return false
      return true
    })
  }, [query, cat])

  return (
    <Sheet title="Choose activity" onClose={onClose}>
      <div className="space-y-3">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            className="field !pl-10"
            placeholder="Search biking, cricket, yoga, swimming…"
            aria-label="Search activities"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {ACTIVITY_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                cat === c.id ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {filtered.map((a) => {
            const active = a.id === selectedId
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onSelect(a.id)}
                  className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-raised/60"
                >
                  <span className={`grid size-9 shrink-0 place-items-center rounded-xl border ${active ? 'border-white/30 bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'border-line bg-raised text-zinc-200'}`}>
                    <ActivityIcon activityId={a.id} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <span className="truncate">{a.name}</span>
                      {active && <Check size={14} className="shrink-0 text-white" />}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums">
                      <span>{a.met} MET</span>
                      {a.usesGps && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-info">
                            <LocateFixed size={10} /> GPS
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{a.countsSteps ? 'Counts steps' : 'No steps'}</span>
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
          {filtered.length === 0 && (
            <li className="px-4 py-6 text-center text-xs text-zinc-500">No matching activity found.</li>
          )}
        </ul>
      </div>
    </Sheet>
  )
}

/** Manual "Add activity" modal using Compendium MET & Heart Points science. */
export function AddActivityModal({
  today,
  weightKg,
  age,
  initialType = 'biking',
  onClose,
  onSaved,
}: {
  today: string
  weightKg: number
  age?: number
  initialType?: string
  onClose: () => void
  onSaved?: () => void
}) {
  const [activityId, setActivityId] = useState(initialType)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today)
  const [durationMin, setDurationMin] = useState(30)
  const [distanceKm, setDistanceKm] = useState(0)
  const [steps, setSteps] = useState(0)
  const [avgHr, setAvgHr] = useState(0)
  const [saving, setSaving] = useState(false)
  const [defaultTs] = useState(() => Date.now())

  const def = getActivityDef(activityId)
  const preview = useMemo(
    () =>
      calculateActivitySummary({
        activityId,
        durationSec: Math.max(1, durationMin) * 60,
        weightKg,
        age,
        distanceKm: distanceKm > 0 ? distanceKm : undefined,
        steps: def.countsSteps && steps > 0 ? steps : undefined,
        avgHr: avgHr > 0 ? avgHr : undefined,
      }),
    [activityId, durationMin, weightKg, age, distanceKm, steps, avgHr, def.countsSteps],
  )

  async function submit() {
    if (durationMin <= 0 || saving) return
    setSaving(true)
    const now = Date.now()
    const durSec = Math.max(60, Math.round(durationMin * 60))
    const startedAt = date === today ? now - durSec * 1000 : new Date(`${date}T18:00:00`).getTime()
    await saveActivitySession(
      {
        type: activityId,
        title: title.trim() || autoActivityTitle(activityId, startedAt),
        date,
        startedAt,
        endedAt: startedAt + durSec * 1000,
        durationSec: durSec,
        moveMinutes: preview.moveMinutes,
        heartPoints: preview.heartPoints,
        distanceKm: distanceKm > 0 ? Math.round(distanceKm * 100) / 100 : 0,
        steps: preview.steps,
        activeCalories: preview.activeCalories,
        grossCalories: preview.grossCalories,
        avgSpeedKmh: preview.avgSpeedKmh,
        avgCadence: preview.avgCadence || undefined,
        avgHr: avgHr > 0 ? avgHr : undefined,
        met: preview.met,
        source: 'manual',
      },
      { alsoAddSteps: def.countsSteps && preview.steps > 0 },
    )
    onSaved?.()
    onClose()
  }

  return (
    <>
      <Sheet
        title="Add activity"
        onClose={onClose}
        footer={
          <button type="button" className="btn btn-primary w-full !min-h-12" disabled={durationMin <= 0 || saving} onClick={() => void submit()}>
            Save activity · {preview.heartPoints} Heart Pts
          </button>
        }
      >
        <div className="space-y-3.5">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="card flex w-full items-center gap-3 !p-3 text-left"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-100">
              <ActivityIcon activityId={activityId} size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-white">{def.name}</span>
              <span className="block text-xs text-zinc-400">
                Tap to change · {def.countsSteps ? 'Counts steps' : 'Steps suppressed'}
              </span>
            </span>
          </button>

          <Field label="Title (optional)">
            <input
              className="field"
              placeholder={autoActivityTitle(activityId, defaultTs)}
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Date">
              <input type="date" className="field" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </Field>
            <Field label="Duration (min)">
              <NumberInput label="Duration in minutes" value={durationMin} onChange={setDurationMin} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Distance km (optional)">
              <NumberInput label="Distance in km" value={distanceKm} onChange={setDistanceKm} />
            </Field>
            <Field label="Avg Heart Rate (optional)">
              <NumberInput label="Average heart rate bpm" value={avgHr} onChange={setAvgHr} />
            </Field>
          </div>

          {def.countsSteps && (
            <Field label="Steps (optional)">
              <NumberInput label="Steps" value={steps} onChange={setSteps} />
            </Field>
          )}

          {/* Live Science Preview */}
          <div className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-raised/50 py-3 text-center">
            <div>
              <p className="text-[11px] text-zinc-400">Heart Pts</p>
              <p className="text-base font-bold text-white tabular-nums">{preview.heartPoints}</p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Active kcal</p>
              <p className="text-base font-bold text-white tabular-nums">{formatCount(preview.activeCalories)}</p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Intensity</p>
              <p className="text-base font-bold text-white tabular-nums">{preview.met.toFixed(1)} MET</p>
            </div>
          </div>
          <p className="text-[11px] text-zinc-500">
            Calculated via Adult Compendium METs &amp; AHA/WHO guidelines (gross session burn: {formatCount(preview.grossCalories)} kcal).
          </p>
        </div>
      </Sheet>
      {pickerOpen && (
        <ActivityPickerSheet
          selectedId={activityId}
          onSelect={(id) => {
            setActivityId(id)
            setPickerOpen(false)
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </>
  )
}

/**
 * Full Google Fit–style Activity Detail Sheet (mirrors the bike ride detail view in the video):
 * Route map with km pins, Heart Points, Active time, Distance, Energy, Move Min,
 * Speed graph, Km Splits table, and Elevation graph!
 */
export function ActivityDetailModal({
  activity,
  onClose,
  onDeleted,
}: {
  activity: ActivitySession
  onClose: () => void
  onDeleted?: () => void
}) {
  const def = getActivityDef(activity.type)
  const distUnit = getDistanceUnit()

  return (
    <Sheet
      title={activity.title}
      onClose={onClose}
      footer={
        <button
          type="button"
          className="btn btn-ghost w-full !text-red-400"
          onClick={() => {
            void db.activities.delete(activity.id).then(() => {
              onDeleted?.()
              onClose()
            })
          }}
        >
          <Trash2 size={16} /> Delete activity
        </button>
      }
    >
      <div className="space-y-4">
        {activity.route && activity.route.length >= 2 && (
          <RouteMapSvg route={activity.route} splits={activity.splits} height={210} />
        )}

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-white">
              <ActivityIcon activityId={activity.type} size={19} className="text-info" />
              <span className="truncate text-lg font-bold">{activity.title}</span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
              {fmtDay(activity.date)} · {fmtClockTime(activity.startedAt)} – {fmtClockTime(activity.endedAt)}
            </p>
          </div>
          <div className="shrink-0 text-right tabular-nums">
            <p className="text-xl font-bold leading-none text-white">{activity.heartPoints}</p>
            <p className="mt-0.5 text-[11px] text-zinc-400">Heart Pts</p>
          </div>
        </div>

        {/* Google Fit Key Stats List */}
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="flex items-center gap-2.5 text-zinc-400"><Clock size={15} /> Active time</span>
            <span className="font-semibold text-white tabular-nums">{formatDuration(activity.durationSec)}</span>
          </li>
          {activity.distanceKm > 0 && (
            <li className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="text-zinc-400">Distance</span>
              <span className="font-semibold text-white tabular-nums">{formatDistance(activity.distanceKm, distUnit)}</span>
            </li>
          )}
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-zinc-400">Energy expended</span>
            <span className="font-semibold text-white tabular-nums">
              {formatCount(activity.grossCalories)} Cal <span className="text-xs font-normal text-zinc-500">({formatCount(activity.activeCalories)} active)</span>
            </span>
          </li>
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-zinc-400">Move Minutes</span>
            <span className="font-semibold text-white tabular-nums">{activity.moveMinutes} min</span>
          </li>
          {activity.avgSpeedKmh > 0 && (
            <li className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="text-zinc-400">{def.category === 'cycling' ? 'Avg speed' : 'Avg pace'}</span>
              <span className="font-semibold text-white tabular-nums">
                {def.category === 'cycling'
                  ? `${activity.avgSpeedKmh.toFixed(2)} km/h`
                  : `${formatPaceMinKm(activity.avgSpeedKmh)} (${activity.avgSpeedKmh.toFixed(1)} km/h)`}
              </span>
            </li>
          )}
          {def.countsSteps ? (
            activity.steps > 0 && (
              <li className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-zinc-400"><Footprints size={15} /> Steps</span>
                <span className="font-semibold text-white tabular-nums">{formatCount(activity.steps)}</span>
              </li>
            )
          ) : (
            <li className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="text-zinc-400">Steps</span>
              <span className="text-xs font-medium text-zinc-300">Suppressed ({def.name})</span>
            </li>
          )}
          {activity.elevationGainM !== undefined && activity.elevationGainM > 0 && (
            <li className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="text-zinc-400">Elevation gain</span>
              <span className="font-semibold text-white tabular-nums">+{activity.elevationGainM} m</span>
            </li>
          )}
        </ul>

        {/* Speed Curve */}
        {activity.speedSamples && activity.speedSamples.length >= 2 && (
          <section className="card space-y-2 !p-3.5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-bold text-white">Speed</h3>
              <span className="text-xs text-zinc-400 tabular-nums">
                {activity.avgSpeedKmh.toFixed(1)} km/h avg{activity.maxSpeedKmh ? ` · ${activity.maxSpeedKmh.toFixed(1)} max` : ''}
              </span>
            </div>
            <SmoothAreaChart samples={activity.speedSamples} color="#6e9ed4" unit="km/h" height={125} />
          </section>
        )}

        {activity.splits && activity.splits.length > 0 && (
          <section className="card space-y-2 !p-3.5">
            <div className="grid grid-cols-[4.5rem_1fr_4rem] text-[11px] font-medium text-zinc-500">
              <span>Distance</span>
              <span>Speed (km/h)</span>
              <span className="text-right">Active time</span>
            </div>
            {(() => {
              const maxSpd = Math.max(1, ...activity.splits.map((s) => s.speedKmh))
              return activity.splits.map((s, i) => (
                <div key={i} className="grid grid-cols-[4.5rem_1fr_4rem] items-center gap-2 text-xs tabular-nums">
                  <span className="font-medium text-zinc-200">
                    {Number.isInteger(s.distanceKm) ? `${s.distanceKm} km` : `${s.distanceKm.toFixed(2)} km`}
                  </span>
                  <div className="relative flex h-6 items-center overflow-hidden rounded bg-raised px-2">
                    <div
                      className="absolute inset-y-0 left-0 bg-info/30"
                      style={{ width: `${Math.max(12, Math.round((s.speedKmh / maxSpd) * 100))}%` }}
                    />
                    <span className="relative font-semibold text-white">{s.speedKmh.toFixed(2)}</span>
                  </div>
                  <span className="text-right text-zinc-300">{formatDuration(s.totalSec)}</span>
                </div>
              ))
            })()}
          </section>
        )}

        {activity.elevationSamples && activity.elevationSamples.length >= 2 && (
          <section className="card space-y-2 !p-3.5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-bold text-white">Elevation</h3>
              <span className="text-xs text-zinc-400 tabular-nums">meters</span>
            </div>
            <SmoothAreaChart samples={activity.elevationSamples} color="#6e9ed4" unit="m" height={115} />
          </section>
        )}
      </div>
    </Sheet>
  )
}

const VITAL_META: Record<VitalKind, { title: string; unit: string; defaultVal: number; hint: string }> = {
  blood_pressure: { title: 'Blood pressure', unit: 'mmHg', defaultVal: 120, hint: 'Systolic / Diastolic' },
  heart_rate: { title: 'Heart rate', unit: 'bpm', defaultVal: 72, hint: 'Instant pulse reading' },
  resting_hr: { title: 'Resting heart rate', unit: 'bpm', defaultVal: 60, hint: 'Morning seated RHR' },
  respiratory_rate: { title: 'Respiratory rate', unit: 'br/min', defaultVal: 14, hint: 'Breaths per minute' },
  glucose: { title: 'Blood glucose', unit: 'mg/dL', defaultVal: 95, hint: 'Fasting or post-meal' },
  spo2: { title: 'Oxygen saturation', unit: '%', defaultVal: 98, hint: 'SpO₂ reading' },
  body_temp: { title: 'Body temperature', unit: '°C', defaultVal: 36.8, hint: 'Oral / skin reading' },
  sleep_hours: { title: 'Sleep duration', unit: 'hrs', defaultVal: 7.5, hint: 'Total sleep time' },
}

/** Add Vital Data sheet (Google Fit Blood Pressure with position & arm location + all vitals). */
export function AddVitalModal({
  kind = 'blood_pressure',
  onClose,
  onSaved,
}: {
  kind?: VitalKind
  onClose: () => void
  onSaved?: () => void
}) {
  const meta = VITAL_META[kind]
  const isBp = kind === 'blood_pressure'
  const [val, setVal] = useState(meta.defaultVal)
  const [val2, setVal2] = useState(80)
  const [pulse, setPulse] = useState(0)
  const [bodyPos, setBodyPos] = useState<'sitting' | 'standing' | 'lying'>('sitting')
  const [armLoc, setArmLoc] = useState<'left' | 'right'>('left')
  const [note, setNote] = useState('')

  async function save() {
    if (val <= 0) return
    await saveVitalEntry({
      date: dateKey(),
      createdAt: Date.now(),
      kind,
      value: val,
      value2: isBp ? val2 : undefined,
      pulse: isBp && pulse > 0 ? pulse : undefined,
      bodyPosition: isBp ? bodyPos : undefined,
      armLocation: isBp ? armLoc : undefined,
      unit: meta.unit,
      note: note.trim() || undefined,
    })
    onSaved?.()
    onClose()
  }

  return (
    <Sheet
      title={`Add ${meta.title.toLowerCase()}`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary w-full !min-h-12" onClick={() => void save()}>
          Save {meta.title.toLowerCase()}
        </button>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-zinc-400">{meta.hint} ({meta.unit})</p>
        {isBp ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Systolic (top)">
                <NumberInput label="Systolic mmHg" value={val} onChange={setVal} />
              </Field>
              <Field label="Diastolic (bottom)">
                <NumberInput label="Diastolic mmHg" value={val2} onChange={setVal2} />
              </Field>
            </div>
            <Field label="Pulse bpm (optional)">
              <NumberInput label="Pulse bpm" value={pulse} onChange={setPulse} />
            </Field>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-zinc-400">Body position</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['sitting', 'standing', 'lying'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={bodyPos === p}
                    onClick={() => setBodyPos(p)}
                    className={`min-h-10 rounded-xl text-xs font-semibold capitalize ${bodyPos === p ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-zinc-400">Arm location</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['left', 'right'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={armLoc === a}
                    onClick={() => setArmLoc(a)}
                    className={`min-h-10 rounded-xl text-xs font-semibold capitalize ${armLoc === a ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'}`}
                  >
                    {a} arm
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <Field label={`${meta.title} (${meta.unit})`}>
            <NumberInput label={meta.title} value={val} onChange={setVal} />
          </Field>
        )}
        <Field label="Note (optional)">
          <input className="field" maxLength={120} placeholder="e.g. morning fasting, post-workout…" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  )
}

export function WalkDetailModal({
  walk,
  onClose,
}: {
  walk: WalkSession
  onClose: () => void
}) {
  const distUnit = getDistanceUnit()
  return (
    <Sheet
      title={walk.source === 'walk_sensor' ? 'Recorded walk' : 'Logged walk'}
      onClose={onClose}
      footer={
        <button
          type="button"
          className="btn btn-ghost w-full !text-red-400"
          onClick={() => void db.walkSessions.delete(walk.id).then(onClose)}
        >
          <Trash2 size={16} /> Delete walk
        </button>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-zinc-400 tabular-nums">
          {fmtDay(walk.date)} · {fmtClockTime(walk.startedAt)} – {fmtClockTime(walk.endedAt)}
        </p>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-zinc-400">Duration</span>
            <span className="font-semibold text-white tabular-nums">{formatDuration(walk.durationSec)}</span>
          </li>
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-zinc-400">Steps</span>
            <span className="font-semibold text-white tabular-nums">{formatCount(walk.steps)}</span>
          </li>
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-zinc-400">Distance</span>
            <span className="font-semibold text-white tabular-nums">{formatDistance(walk.distanceKm, distUnit)}</span>
          </li>
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-zinc-400">Avg cadence</span>
            <span className="font-semibold text-white tabular-nums">{Math.round(walk.avgCadence)} spm</span>
          </li>
          <li className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-zinc-400">Est. burn</span>
            <span className="font-semibold text-white tabular-nums">{formatCount(Math.round(walk.calories))} kcal</span>
          </li>
        </ul>
      </div>
    </Sheet>
  )
}

export function WorkoutJournalDetailModal({
  workout,
  onClose,
}: {
  workout: WorkoutSession
  onClose: () => void
}) {
  return (
    <Sheet title={workout.name} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-zinc-400 tabular-nums">
          {fmtDay(dateKey(new Date(workout.startedAt)))} · {fmtClockTime(workout.startedAt)} – {fmtClockTime(workout.endedAt)}
        </p>
        <div className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-card py-3 text-center">
          <div>
            <p className="text-[11px] text-zinc-400">Duration</p>
            <p className="mt-0.5 text-sm font-bold text-white tabular-nums">{formatDuration(workout.durationSec)}</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Volume</p>
            <p className="mt-0.5 text-sm font-bold text-white tabular-nums">{formatCount(Math.round(workout.totalVolumeKg))} kg</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Sets</p>
            <p className="mt-0.5 text-sm font-bold text-white tabular-nums">{workout.completedSets}</p>
          </div>
        </div>
        {workout.caloriesBurned > 0 && (
          <p className="text-xs text-zinc-400 tabular-nums">
            Estimated burn: <strong className="text-white">{formatCount(Math.round(workout.caloriesBurned))} kcal</strong>
            {workout.prCount ? ` · ${workout.prCount} PR${workout.prCount === 1 ? '' : 's'}` : ''}
          </p>
        )}
        {workout.exercises.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
            {workout.exercises.map((ex, i) => {
              const done = ex.sets.filter((s) => s.completed)
              return (
                <li key={`${ex.exerciseId}-${i}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="truncate text-zinc-200">{findExercise(ex.exerciseId)?.name ?? ex.exerciseId}</span>
                  <span className="shrink-0 text-xs text-zinc-400 tabular-nums">{done.length} sets</span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Sheet>
  )
}


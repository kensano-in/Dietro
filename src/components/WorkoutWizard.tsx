import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Dumbbell,
  Flame,
  HeartPulse,
  Home,
  Lightbulb,
  Search,
  ShieldCheck,
  TrendingUp,
  Warehouse,
} from 'lucide-react'
import type { Profile } from '../lib/goals.ts'
import { APP_NAME } from '../lib/app.ts'
import { useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'
import {
  DEFAULT_EQUIPMENT_BY_LOCATION,
  EQUIPMENT_GROUPS,
  generatePersonalizedRoutines,
  type CardioPref,
  type DistanceUnitPref,
  type EquipmentId,
  type ExperienceLevel,
  type FocusMuscle,
  type LocationPref,
  type MeasureUnitPref,
  type TrainingGoal,
  type WeightUnitPref,
  type WorkoutLength,
  type WorkoutProgram,
  type WorkoutRoutine,
} from '../lib/workoutData.ts'
import { applySafetyToRoutine, buildWorkoutSafetyRules, loadHealthProfile } from '../lib/healthProfile.ts'
import { FocusMuscleBadge, EquipmentIcon } from './MuscleSvg.tsx'

type WizardStep =
  | 'units'
  | 'health'
  | 'gender'
  | 'birthday'
  | 'weight'
  | 'height'
  | 'goal'
  | 'experience'
  | 'mode'
  | 'frequency'
  | 'cardio'
  | 'focus'
  | 'length'
  | 'location'
  | 'equipment'
  | 'preparing'
  | 'summary'

const GUIDED_BAR_STEPS: WizardStep[] = ['frequency', 'cardio', 'focus', 'length', 'location', 'equipment', 'preparing']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const YEARS = Array.from({ length: 70 }, (_, i) => new Date().getFullYear() - 12 - i).reverse()
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

function RadioRow({
  selected,
  onClick,
  icon,
  title,
  subtitle,
  badge,
}: {
  selected: boolean
  onClick: () => void
  icon?: React.ReactNode
  title: string
  subtitle?: string
  badge?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3.5 rounded-xl border px-4 py-4 text-left transition-colors ${
        selected
          ? 'border-[var(--color-cta-bg)] bg-raised'
          : 'border-line bg-card hover:border-zinc-500'
      }`}
    >
      {icon && <div className="shrink-0 text-zinc-200">{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold text-white">{title}</span>
          {badge && (
            <span className="rounded-md border border-line bg-raised px-2 py-0.5 text-[11px] font-medium text-zinc-200">
              {badge}
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
      </div>
      <span
        aria-hidden="true"
        className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
          selected ? 'border-[var(--color-cta-bg)]' : 'border-zinc-500'
        }`}
      >
        {selected && <span className="size-2.5 rounded-full bg-[var(--color-cta-bg)]" />}
      </span>
    </button>
  )
}

function UnitToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="grid grid-cols-2 rounded-xl border border-line bg-card p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`min-h-10 whitespace-nowrap rounded-[10px] px-3 text-sm font-semibold transition-colors ${
            value === o.id ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function formatCmToFtIn(cm: number) {
  const totalIn = Math.round(cm / 2.54)
  return { ft: Math.floor(totalIn / 12), inch: totalIn % 12 }
}

const GOAL_LABELS: Record<TrainingGoal, string> = {
  build_muscle: 'Build Muscle',
  gain_strength: 'Gain Strength',
  fat_loss: 'Fat Loss',
}
const EXP_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}
const LOC_LABELS: Record<LocationPref, string> = {
  large_gym: 'Large Gym',
  commercial_gym: 'Commercial Gym',
  garage_gym: 'Garage Gym',
  at_home: 'At Home',
}

export function WorkoutWizard({
  profile,
  initialProgram,
  onClose,
  onComplete,
}: {
  profile: Profile
  initialProgram: WorkoutProgram | null
  onClose: () => void
  onComplete: (program: WorkoutProgram, generatedRoutines: WorkoutRoutine[]) => void
}) {
  const [step, setStep] = useState<WizardStep>('units')
  useBodyScrollLock()
  useEscapeKey(onClose)
  useFocusRestore()
  const [weightUnit, setWeightUnit] = useState<WeightUnitPref>(initialProgram?.weightUnit ?? 'kg')
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnitPref>(initialProgram?.distanceUnit ?? 'km')
  const [measureUnit, setMeasureUnit] = useState<MeasureUnitPref>(initialProgram?.measureUnit ?? 'cm')
  const [gender, setGender] = useState<'male' | 'female' | 'other'>(initialProgram?.gender ?? (profile.sex === 'female' ? 'female' : 'male'))
  const [birthDay, setBirthDay] = useState(initialProgram?.birthDay ?? 15)
  const [birthMonth, setBirthMonth] = useState(initialProgram?.birthMonth ?? 6)
  const [birthYear, setBirthYear] = useState(initialProgram?.birthYear ?? Math.max(1955, new Date().getFullYear() - (profile.age || 26)))
  const [weightKg, setWeightKg] = useState(initialProgram?.weightKg ?? (profile.weightKg || 72))
  const [heightCm, setHeightCm] = useState(initialProgram?.heightCm ?? (profile.heightCm || 170))
  const [goal, setGoal] = useState<TrainingGoal>(initialProgram?.goal ?? 'build_muscle')
  const [experience, setExperience] = useState<ExperienceLevel>(initialProgram?.experience ?? 'intermediate')
  const [guided, setGuided] = useState<boolean>(initialProgram?.guided ?? true)
  const [daysPerWeek, setDaysPerWeek] = useState(initialProgram?.daysPerWeek ?? 4)
  const [cardio, setCardio] = useState<CardioPref>(initialProgram?.cardio ?? 'none')
  const [focus, setFocus] = useState<FocusMuscle>(initialProgram?.focus ?? 'balanced')
  const [length, setLength] = useState<WorkoutLength>(initialProgram?.length ?? 'short')
  const [location, setLocation] = useState<LocationPref>(initialProgram?.location ?? 'commercial_gym')
  const [equipmentChecked, setEquipmentChecked] = useState<Set<string>>(() => {
    const allowed = new Set(initialProgram?.equipment ?? DEFAULT_EQUIPMENT_BY_LOCATION[initialProgram?.location ?? 'commercial_gym'])
    const ids = new Set<string>()
    for (const grp of EQUIPMENT_GROUPS) {
      for (const item of grp.items) {
        if (allowed.has(item.equipment)) ids.add(item.id)
      }
    }
    return ids
  })
  const [eqSearch, setEqSearch] = useState('')
  const [prepPct, setPrepPct] = useState(0)

  const selectedEquipmentIds = useMemo<EquipmentId[]>(() => {
    const set = new Set<EquipmentId>(['none'])
    for (const grp of EQUIPMENT_GROUPS) {
      for (const item of grp.items) {
        if (equipmentChecked.has(item.id)) set.add(item.equipment)
      }
    }
    return [...set]
  }, [equipmentChecked])

  const programObj: WorkoutProgram = useMemo(
    () => ({
      weightUnit,
      distanceUnit,
      measureUnit,
      gender,
      birthDay,
      birthMonth,
      birthYear,
      weightKg,
      heightCm,
      goal,
      experience,
      guided,
      daysPerWeek,
      cardio,
      focus,
      length,
      location,
      equipment: selectedEquipmentIds,
      createdAt: initialProgram?.createdAt ?? 0,
    }),
    [weightUnit, distanceUnit, measureUnit, gender, birthDay, birthMonth, birthYear, weightKg, heightCm, goal, experience, guided, daysPerWeek, cardio, focus, length, location, selectedEquipmentIds, initialProgram?.createdAt],
  )

  useEffect(() => {
    if (step !== 'preparing') return
    const start = Date.now()
    const duration = 1600
    const id = window.setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - start) / duration) * 100))
      setPrepPct(pct)
      if (pct >= 100) {
        window.clearInterval(id)
        window.setTimeout(() => setStep('summary'), 250)
      }
    }, 35)
    return () => window.clearInterval(id)
  }, [step])

  const order: WizardStep[] = [
    'units', 'health', 'gender', 'birthday', 'weight', 'height', 'goal', 'experience', 'mode',
    'frequency', 'cardio', 'focus', 'length', 'location', 'equipment', 'preparing', 'summary',
  ]

  function goBack() {
    if (step === 'units') { onClose(); return }
    const idx = order.indexOf(step)
    if (idx <= 0) { onClose(); return }
    if (step === 'summary') { setStep('equipment'); return }
    setStep(order[idx - 1]!)
  }

  function applyLocationPreset(loc: LocationPref) {
    setLocation(loc)
    const allowed = new Set(DEFAULT_EQUIPMENT_BY_LOCATION[loc])
    const ids = new Set<string>()
    for (const grp of EQUIPMENT_GROUPS) {
      for (const item of grp.items) {
        if (allowed.has(item.equipment)) ids.add(item.id)
      }
    }
    setEquipmentChecked(ids)
  }

  function finishSelfBuilt() {
    onComplete({ ...programObj, guided: false, createdAt: Date.now() }, [])
  }

  function finishGuided() {
    const stamped = { ...programObj, createdAt: Date.now() }
    const workoutScreening = loadHealthProfile().workout
    const routines = generatePersonalizedRoutines(stamped).map((r) =>
      applySafetyToRoutine(r, workoutScreening, stamped.equipment),
    )
    onComplete(stamped, routines)
  }

  const barIndex = GUIDED_BAR_STEPS.indexOf(step)
  const displayWeight = weightUnit === 'lbs' ? `${(weightKg * 2.20462).toFixed(1)}` : weightKg.toFixed(1)
  const ftIn = formatCmToFtIn(heightCm)

  const filteredEqGroups = EQUIPMENT_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => i.label.toLowerCase().includes(eqSearch.trim().toLowerCase())),
  })).filter((g) => g.items.length > 0)

  const ringRadius = 86
  const ringCirc = 2 * Math.PI * ringRadius
  const ringOffset = ringCirc * (1 - prepPct / 100)

  return (
    <div role="dialog" aria-modal="true" aria-label="Workout setup" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Header */}
      {step !== 'preparing' && step !== 'summary' && (
        <header className="mx-auto w-full max-w-md px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
          <div className="flex min-h-11 items-center justify-between gap-2">
            {step === 'units' ? (
              <button type="button" onClick={onClose} className="text-sm font-medium text-zinc-400 hover:text-white">
                Close
              </button>
            ) : (
              <button type="button" onClick={goBack} aria-label="Back" className="grid size-10 place-items-center -ml-2 rounded-full text-zinc-200 hover:bg-raised">
                <ArrowLeft size={22} />
              </button>
            )}
            {step === 'mode' && (
              <button type="button" onClick={finishSelfBuilt} className="text-sm font-semibold text-zinc-200 hover:text-white">
                Skip
              </button>
            )}
          </div>
          {barIndex >= 0 && (
            <div className="mt-2 grid grid-cols-7 gap-1.5" aria-label={`Step ${barIndex + 1} of 7`}>
              {GUIDED_BAR_STEPS.map((s, i) => (
                <span
                  key={s}
                  className={`h-1 rounded-full transition-colors ${i <= barIndex ? 'bg-[var(--color-cta-bg)]' : 'bg-zinc-800'}`}
                />
              ))}
            </div>
          )}
        </header>
      )}

      {/* Body */}
      <div className="mx-auto min-h-0 w-full max-w-md flex-1 overflow-y-auto px-4 pt-3 pb-6">
        {step === 'units' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold tracking-tight">Select Units</h2>
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-sm font-medium text-zinc-300">Weight</p>
                <UnitToggle value={weightUnit} onChange={setWeightUnit} options={[{ id: 'kg', label: 'kg' }, { id: 'lbs', label: 'lbs' }]} />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-zinc-300">Distance</p>
                <UnitToggle value={distanceUnit} onChange={setDistanceUnit} options={[{ id: 'km', label: 'kilometers' }, { id: 'mi', label: 'miles' }]} />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-zinc-300">Body Measurements</p>
                <UnitToggle value={measureUnit} onChange={setMeasureUnit} options={[{ id: 'cm', label: 'cm' }, { id: 'in', label: 'in' }]} />
              </div>
            </div>
          </div>
        )}

        {step === 'health' && (
          <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
            <div className="mb-6 grid size-20 place-items-center rounded-3xl border border-line bg-raised text-white">
              <HeartPulse size={40} />
            </div>
            <h2 className="text-2xl font-bold">On-Device Health Sync</h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-zinc-400">
              {APP_NAME} saves your workouts, personal records, and volume history privately on this device. You can import Apple Health, Google Fit, or Health Connect exports anytime from Health → Apps.
            </p>
          </div>
        )}

        {step === 'gender' && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold tracking-tight">What is your gender?</h2>
            <div className="space-y-3">
              <RadioRow selected={gender === 'male'} onClick={() => setGender('male')} title="Male" />
              <RadioRow selected={gender === 'female'} onClick={() => setGender('female')} title="Female" />
              <RadioRow selected={gender === 'other'} onClick={() => setGender('other')} title="Other" />
            </div>
          </div>
        )}

        {step === 'birthday' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold tracking-tight">When is your birthday?</h2>
            <div className="grid grid-cols-3 gap-3 pt-6">
              <label className="space-y-1 text-center">
                <span className="text-xs text-zinc-400">Day</span>
                <select value={birthDay} onChange={(e) => setBirthDay(Number(e.target.value))} className="w-full rounded-xl border border-line bg-card px-3 py-4 text-center text-lg font-semibold text-white">
                  {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-center">
                <span className="text-xs text-zinc-400">Month</span>
                <select value={birthMonth} onChange={(e) => setBirthMonth(Number(e.target.value))} className="w-full rounded-xl border border-line bg-card px-3 py-4 text-center text-lg font-semibold text-white">
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-center">
                <span className="text-xs text-zinc-400">Year</span>
                <select value={birthYear} onChange={(e) => setBirthYear(Number(e.target.value))} className="w-full rounded-xl border border-line bg-card px-3 py-4 text-center text-lg font-semibold text-white">
                  {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
            </div>
          </div>
        )}

        {step === 'weight' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <h2 className="text-2xl font-bold tracking-tight">What is your weight?</h2>
              <UnitToggle value={weightUnit} onChange={setWeightUnit} options={[{ id: 'kg', label: 'Kilograms' }, { id: 'lbs', label: 'Pounds' }]} />
            </div>
            <div className="pt-10 text-center">
              <p className="text-5xl font-bold tracking-tight tabular-nums">
                {displayWeight} <span className="text-xl font-medium text-zinc-400">{weightUnit}</span>
              </p>
              <div className="relative mt-8 px-2">
                <div className="mb-2 flex justify-between text-xs text-zinc-500 tabular-nums">
                  <span>{weightUnit === 'lbs' ? '88' : '40'}</span>
                  <span>{weightUnit === 'lbs' ? '220' : '100'}</span>
                  <span>{weightUnit === 'lbs' ? '352' : '160'}</span>
                </div>
                <input
                  type="range"
                  aria-label="Weight"
                  min={40}
                  max={160}
                  step={0.5}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-zinc-800 accent-accent"
                />
                <div className="mt-3 flex justify-between px-0.5" aria-hidden="true">
                  {Array.from({ length: 25 }).map((_, i) => (
                    <span key={i} className={`w-px bg-zinc-600 ${i % 4 === 0 ? 'h-5 bg-zinc-400' : 'h-2.5'}`} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 'height' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <h2 className="text-2xl font-bold tracking-tight">What is your height?</h2>
              <UnitToggle value={measureUnit} onChange={setMeasureUnit} options={[{ id: 'cm', label: 'Centimeters' }, { id: 'in', label: 'Feet and Inches' }]} />
            </div>
            <div className="pt-8 text-center">
              {measureUnit === 'cm' ? (
                <>
                  <p className="text-5xl font-bold tabular-nums">{heightCm} <span className="text-xl font-medium text-zinc-400">cm</span></p>
                  <input
                    type="range"
                    aria-label="Height in cm"
                    min={130}
                    max={220}
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="mt-8 h-2 w-full cursor-pointer appearance-none rounded-lg bg-zinc-800 accent-accent"
                  />
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-center">
                    <span className="text-xs text-zinc-400">Feet</span>
                    <select
                      value={ftIn.ft}
                      onChange={(e) => setHeightCm(Math.round((Number(e.target.value) * 12 + ftIn.inch) * 2.54))}
                      className="w-full rounded-xl border border-line bg-card px-3 py-4 text-center text-xl font-bold text-white"
                    >
                      {[4, 5, 6, 7].map((f) => <option key={f} value={f}>{f} ft</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 text-center">
                    <span className="text-xs text-zinc-400">Inches</span>
                    <select
                      value={ftIn.inch}
                      onChange={(e) => setHeightCm(Math.round((ftIn.ft * 12 + Number(e.target.value)) * 2.54))}
                      className="w-full rounded-xl border border-line bg-card px-3 py-4 text-center text-xl font-bold text-white"
                    >
                      {Array.from({ length: 12 }, (_, i) => i).map((inch) => <option key={inch} value={inch}>{inch} in</option>)}
                    </select>
                  </label>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 'goal' && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold tracking-tight">What is your top goal?</h2>
            <div className="space-y-3">
              <RadioRow selected={goal === 'build_muscle'} onClick={() => setGoal('build_muscle')} icon={<Dumbbell size={20} />} title="Build Muscle" />
              <RadioRow selected={goal === 'gain_strength'} onClick={() => setGoal('gain_strength')} icon={<TrendingUp size={20} />} title="Gain Strength" />
              <RadioRow selected={goal === 'fat_loss'} onClick={() => setGoal('fat_loss')} icon={<Flame size={20} />} title="Fat Loss" />
            </div>
          </div>
        )}

        {step === 'experience' && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold tracking-tight">How much training experience do you have?</h2>
            <div className="space-y-3">
              <RadioRow selected={experience === 'beginner'} onClick={() => setExperience('beginner')} title="Beginner" subtitle="0–1 year" />
              <RadioRow selected={experience === 'intermediate'} onClick={() => setExperience('intermediate')} title="Intermediate" subtitle="1–3 years" />
              <RadioRow selected={experience === 'advanced'} onClick={() => setExperience('advanced')} title="Advanced" subtitle="3+ years" />
            </div>
          </div>
        )}

        {step === 'mode' && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold tracking-tight">Would you like to build your own workouts or be guided?</h2>
            <div className="space-y-3">
              <RadioRow selected={!guided} onClick={() => setGuided(false)} title="I want to build my own workouts" />
              <RadioRow selected={guided} onClick={() => setGuided(true)} title="I want to be guided" />
            </div>
          </div>
        )}

        {step === 'frequency' && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold tracking-tight">How often do you want to work out?</h2>
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <RadioRow
                  key={d}
                  selected={daysPerWeek === d}
                  onClick={() => setDaysPerWeek(d)}
                  title={`${d} per week`}
                  badge={d === 4 ? 'Recommended' : undefined}
                />
              ))}
            </div>
          </div>
        )}

        {step === 'cardio' && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold tracking-tight">Do you want to add cardio to your workouts?</h2>
            <div className="space-y-3">
              <RadioRow selected={cardio === 'none'} onClick={() => setCardio('none')} title="No" />
              <RadioRow selected={cardio === 'start'} onClick={() => setCardio('start')} title="Yes, at the beginning" />
              <RadioRow selected={cardio === 'end'} onClick={() => setCardio('end')} title="Yes, at the end" />
            </div>
          </div>
        )}

        {step === 'focus' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Which muscle group do you want to focus on?</h2>
              <p className="mt-1.5 text-sm text-zinc-400">Your program will be well-rounded, but you can highlight one muscle group for extra attention.</p>
            </div>
            <button
              type="button"
              onClick={() => setFocus('balanced')}
              className={`w-full rounded-xl border px-4 py-4 text-left text-base font-semibold transition-colors ${
                focus === 'balanced' ? 'border-[var(--color-cta-bg)] bg-raised text-white' : 'border-line bg-card text-zinc-200'
              }`}
            >
              Balanced Program
            </button>
            <p className="text-center text-sm text-zinc-500">+</p>
            <div className="space-y-2.5">
              {(['core', 'chest', 'arms', 'legs', 'shoulders', 'back'] as const).map((m) => (
                <RadioRow
                  key={m}
                  selected={focus === m}
                  onClick={() => setFocus(m)}
                  icon={<FocusMuscleBadge focus={m} />}
                  title={m[0]!.toUpperCase() + m.slice(1)}
                />
              ))}
            </div>
          </div>
        )}

        {step === 'length' && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold tracking-tight">How long would you like your workouts to be?</h2>
            <div className="space-y-3">
              <RadioRow selected={length === 'short'} onClick={() => setLength('short')} title="Short" subtitle="~1h 5min" badge="Recommended" />
              <RadioRow selected={length === 'medium'} onClick={() => setLength('medium')} title="Medium" subtitle="~1h 20min" />
              <RadioRow selected={length === 'long'} onClick={() => setLength('long')} title="Long" subtitle="~1h 35min" />
            </div>
          </div>
        )}

        {step === 'location' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Where do you work out?</h2>
              <p className="mt-1 text-sm text-zinc-400">Choose where you usually train</p>
            </div>
            <div className="space-y-3">
              <RadioRow selected={location === 'large_gym'} onClick={() => applyLocationPreset('large_gym')} icon={<Building2 size={20} />} title="Large Gym" subtitle="Full fitness clubs" />
              <RadioRow selected={location === 'commercial_gym'} onClick={() => applyLocationPreset('commercial_gym')} icon={<Dumbbell size={20} />} title="Commercial Gym" subtitle="Compact public gym with basic machines and equipment" />
              <RadioRow selected={location === 'garage_gym'} onClick={() => applyLocationPreset('garage_gym')} icon={<Warehouse size={20} />} title="Garage Gym" subtitle="Barbells, squat rack, dumbbells, bench" />
              <RadioRow selected={location === 'at_home'} onClick={() => applyLocationPreset('at_home')} icon={<Home size={20} />} title="At Home" subtitle="Limited equipment such as dumbbells, pull-up bar and bench" />
            </div>
          </div>
        )}

        {step === 'equipment' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Optionally personalize equipment selections</h2>
              <p className="mt-1 text-sm text-zinc-400">You can customize the selection later</p>
            </div>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={eqSearch}
                onChange={(e) => setEqSearch(e.target.value)}
                placeholder="Search equipment"
                className="w-full rounded-xl border border-line bg-card py-2.5 pr-3 pl-10 text-sm text-white placeholder:text-zinc-500 focus:border-[var(--color-cta-bg)] focus:outline-none"
              />
            </div>
            <div className="space-y-5">
              {filteredEqGroups.map((grp) => (
                <div key={grp.title} className="space-y-2">
                  <h3 className="text-sm font-semibold text-zinc-300">{grp.title}</h3>
                  <div className="divide-y divide-line">
                    {grp.items.map((item) => {
                      const on = equipmentChecked.has(item.id)
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            const next = new Set(equipmentChecked)
                            if (next.has(item.id)) next.delete(item.id)
                            else next.add(item.id)
                            setEquipmentChecked(next)
                          }}
                          className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left"
                        >
                          <span
                            aria-hidden="true"
                            className={`grid size-9 shrink-0 place-items-center rounded-[10px] border transition-colors ${
                              on
                                ? 'border-zinc-500/60 bg-raised text-white'
                                : 'border-line bg-card text-zinc-300'
                            }`}
                          >
                            <EquipmentIcon id={item.id} size={20} />
                          </span>
                          <span className="flex-1 text-sm font-medium text-white">{item.label}</span>
                          <span
                            aria-hidden="true"
                            className={`grid size-5 shrink-0 place-items-center rounded-[6px] border transition-colors ${
                              on ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'border-zinc-600'
                            }`}
                          >
                            {on && <Check size={14} strokeWidth={3} />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 'preparing' && (
          <div className="flex min-h-[75dvh] flex-col items-center justify-center text-center">
            <h2 className="mb-10 max-w-xs text-2xl font-bold tracking-tight">We’re preparing your personalized program</h2>
            <div className="relative grid size-52 place-items-center">
              <svg viewBox="0 0 200 200" className="size-full -rotate-90" fill="none">
                <circle cx="100" cy="100" r={ringRadius} stroke="rgba(255,255,255,0.12)" strokeWidth="14" />
                <circle
                  cx="100"
                  cy="100"
                  r={ringRadius}
                  stroke="var(--color-accent)"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="absolute text-5xl font-bold text-white tabular-nums">{prepPct}%</span>
            </div>
          </div>
        )}

        {step === 'summary' && (
          <div className="space-y-5 pt-[max(1rem,env(safe-area-inset-top))]">
            <div>
              <h2 className="text-3xl font-bold leading-tight tracking-tight">Your Personalized Program</h2>
              <p className="mt-2 text-sm text-zinc-400">
                Boost your {goal === 'fat_loss' ? 'fat loss' : goal === 'gain_strength' ? 'strength gain' : 'muscle growth'} with a custom training program tailored to your experience level.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="card">
                <p className="text-xs text-zinc-400">Goal</p>
                <p className="mt-1 text-base font-bold text-white">{GOAL_LABELS[goal]}</p>
                <Dumbbell size={18} className="mt-3 text-zinc-300" />
              </div>
              <div className="card">
                <p className="text-xs text-zinc-400">Equipment</p>
                <p className="mt-1 text-base font-bold text-white">{LOC_LABELS[location]}</p>
                <Building2 size={18} className="mt-3 text-zinc-300" />
              </div>
              <div className="card">
                <p className="text-xs text-zinc-400">Level</p>
                <p className="mt-1 text-base font-bold text-white">{EXP_LABELS[experience]}</p>
                <div className="mt-3 flex gap-1.5" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className={`h-3.5 flex-1 rounded-sm ${
                        i < (experience === 'beginner' ? 1 : experience === 'intermediate' ? 2 : 3)
                          ? 'bg-[var(--color-cta-bg)]'
                          : 'bg-line'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="card">
                <p className="text-xs text-zinc-400">Workouts/week</p>
                <p className="mt-1 text-base font-bold text-white tabular-nums">{daysPerWeek}</p>
                <div className="mt-3 grid grid-cols-7 gap-1" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                    <span key={i} className={`h-3.5 rounded-sm ${i < daysPerWeek ? 'bg-[var(--color-cta-bg)]' : 'bg-line'}`} />
                  ))}
                </div>
              </div>
            </div>

            {(() => {
              const ws = loadHealthProfile().workout
              if (!ws.hasDisability && !ws.hasHealthIssue && ws.activityHoursPerWeek < 3) return null
              const rules = buildWorkoutSafetyRules(ws)
              return (
                <section className="rounded-2xl border border-line bg-raised p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={17} className="shrink-0 text-zinc-200" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-white">Safety Profile Applied</h3>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Intensity cap: <strong className="text-white capitalize">{rules.intensityCap}</strong>
                    {` · min rest ${rules.minRestSec}s · ${rules.volumeMultiplier < 1 ? 'reduced volume' : 'standard volume'}`}
                  </p>
                  {rules.medicalClearanceRequired && (
                    <p className="text-[11px] text-amber-300">
                      Medical clearance recommended before increasing load or heart rate.
                    </p>
                  )}
                </section>
              )
            })()}

            <section className="space-y-2.5">
              <h3 className="text-base font-bold text-white">Training Strategy</h3>
              <div className="card divide-y divide-line !py-0">
                <div className="flex gap-3 py-3.5">
                  <TrendingUp size={18} className="mt-0.5 shrink-0 text-zinc-200" />
                  <div>
                    <p className="text-sm font-semibold text-white">Progressive Overload</p>
                    <p className="text-xs text-zinc-400">Gradually increase weight or reps to keep making progress.</p>
                  </div>
                </div>
                <div className="flex gap-3 py-3.5">
                  <Calendar size={18} className="mt-0.5 shrink-0 text-zinc-200" />
                  <div>
                    <p className="text-sm font-semibold text-white">Progress Report</p>
                    <p className="text-xs text-zinc-400">Track volume, 1RM curves, and PRs automatically on-device.</p>
                  </div>
                </div>
                <div className="flex gap-3 py-3.5">
                  <Lightbulb size={18} className="mt-0.5 shrink-0 text-zinc-200" />
                  <div>
                    <p className="text-sm font-semibold text-white">Form &amp; Logging Tips</p>
                    <p className="text-xs text-zinc-400">Pinned exercise cues and step-by-step instructions for every lift.</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-2.5">
              <h3 className="text-base font-bold text-white">Proven Progress</h3>
              <div className="card">
                <p className="text-sm font-bold text-white">Structured Training</p>
                <p className="mt-1 text-xs text-zinc-400">Consistent volume tracking beats guesswork over time.</p>
                <svg viewBox="0 0 280 110" className="mt-4 w-full" aria-hidden="true">
                  <line x1="16" y1="95" x2="268" y2="95" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1" />
                  <path d="M16 95 Q110 72 260 66" fill="none" stroke="#71717a" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M16 95 Q95 45 260 18" fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
                  <circle cx="260" cy="66" r="4" fill="#71717a" />
                  <circle cx="260" cy="18" r="5" fill="var(--color-accent)" />
                  <text x="195" y="14" fill="var(--color-accent)" fontSize="10" fontWeight="600">With {APP_NAME} Plan</text>
                  <text x="205" y="83" fill="#a1a1aa" fontSize="10">Without</text>
                </svg>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Footer CTA */}
      {step !== 'preparing' && (
        <footer className="mx-auto w-full max-w-md border-t border-line bg-black px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {step === 'health' ? (
            <div className="space-y-2.5">
              <button type="button" onClick={() => setStep('gender')} className="min-h-12 w-full rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)]">
                Got it, Continue
              </button>
              <button type="button" onClick={() => setStep('gender')} className="min-h-11 w-full rounded-xl bg-raised text-sm font-semibold text-zinc-200">
                Not Now
              </button>
            </div>
          ) : step === 'summary' ? (
            <button type="button" onClick={finishGuided} className="min-h-12 w-full rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)]">
              Save Program ({daysPerWeek} Routines)
            </button>
          ) : (
            <div className="space-y-2">
              {['gender', 'birthday', 'weight', 'height'].includes(step) && (
                <p className="text-center text-xs text-zinc-500">Your data stays private on this device.</p>
              )}
              <button
                type="button"
                onClick={() => {
                  if (step === 'mode') {
                    if (guided) setStep('frequency')
                    else finishSelfBuilt()
                    return
                  }
                  if (step === 'equipment') {
                    setPrepPct(0)
                    setStep('preparing')
                    return
                  }
                  const idx = order.indexOf(step)
                  if (idx >= 0 && idx < order.length - 1) setStep(order[idx + 1]!)
                }}
                className="min-h-12 w-full rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)] active:scale-[0.99]"
              >
                Continue
              </button>
            </div>
          )}
        </footer>
      )}
    </div>
  )
}

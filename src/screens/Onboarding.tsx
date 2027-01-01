import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Drumstick,
  Dumbbell,
  Egg,
  Flame,
  Leaf,
  Scale,
  ShieldCheck,
  Sprout,
  TrendingDown,
  TrendingUp,
  User,
  X,
} from 'lucide-react'
import { Wheel, range } from '../components/Wheel.tsx'
import { CountUp } from '../components/CountUp.tsx'
import { Segmented } from '../components/ui.tsx'
import { ACTIVITY, bmi, computeTargets, tdee, type Profile, type Targets } from '../lib/goals.ts'
import { ageFrom } from '../lib/units.ts'
import { APP_NAME, formatCount } from '../lib/app.ts'

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const GOAL_OPTIONS = [
  { id: 'lose', label: 'Lose weight', hint: 'Steady deficit up to 500 kcal/day', Icon: TrendingDown },
  { id: 'maintain', label: 'Maintain weight', hint: 'Balanced fuel matching daily burn', Icon: Scale },
  { id: 'gain', label: 'Gain weight', hint: 'Clean +300 kcal surplus for growth', Icon: TrendingUp },
] as const

const DIET_OPTIONS = [
  { id: 'nonveg', label: 'Non-veg', hint: 'All foods included', Icon: Drumstick },
  { id: 'egg', label: 'Eggetarian', hint: 'Veg plus eggs', Icon: Egg },
  { id: 'veg', label: 'Vegetarian', hint: 'No meat or eggs', Icon: Leaf },
  { id: 'jain', label: 'Jain', hint: 'Pure veg, root-free', Icon: Sprout },
] as const

const STEP_META = [
  { kicker: 'Welcome', title: '', subtitle: '' },
  { kicker: 'Profile', title: 'What should we call you?', subtitle: 'Optional — used to personalize greetings and daily check-ins.' },
  { kicker: 'Goal', title: 'What is your primary goal?', subtitle: 'Sets your daily calorie pace and protein target.' },
  { kicker: 'Activity', title: 'How active is your week?', subtitle: 'Helps estimate your real daily energy burn accurately.' },
  { kicker: 'Nutrition', title: 'What do you eat?', subtitle: 'Tailors smart food suggestions and protein picks.' },
  { kicker: 'Metabolism', title: 'Select your biological sex', subtitle: 'Used only for the Mifflin–St Jeor resting burn equation.' },
  { kicker: 'Age', title: 'When were you born?', subtitle: 'Metabolic needs shift slightly over time.' },
  { kicker: 'Height', title: 'How tall are you?', subtitle: 'Combines with weight to size your baseline targets.' },
  { kicker: 'Weight', title: 'What is your current weight?', subtitle: 'Anchors protein and hydration goals to your body.' },
  { kicker: 'Summary', title: 'Your daily plan is ready', subtitle: 'Private to this device — adjust anytime in Settings.' },
] as const

const TOTAL_FORM_STEPS = STEP_META.length - 1

function BrandMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="var(--color-cta-bg)" />
      <circle cx="20" cy="20" r="10.5" fill="none" stroke="var(--color-cta-fg)" strokeOpacity="0.22" strokeWidth="2.5" />
      <path
        d="M20 9.5 A 10.5 10.5 0 1 1 10.9 25.25"
        fill="none"
        stroke="var(--color-cta-fg)"
        strokeWidth="2.75"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="2.2" fill="var(--color-cta-fg)" />
    </svg>
  )
}

function CheckDot({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors ${
        active
          ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
          : 'border-zinc-600/80'
      }`}
    >
      {active && <Check size={12} strokeWidth={3} />}
    </span>
  )
}

function PlanRing({ targets }: { targets: Targets }) {
  const totalMacroKcal = Math.max(1, targets.proteinG * 4 + targets.carbsG * 4 + targets.fatG * 9)
  const pShare = (targets.proteinG * 4) / totalMacroKcal
  const cShare = (targets.carbsG * 4) / totalMacroKcal
  const fShare = (targets.fatG * 9) / totalMacroKcal

  const r = 84
  const c = 2 * Math.PI * r

  return (
    <div className="relative mx-auto size-[13.5rem]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="100" cy="100" r={r} fill="none" strokeWidth="8" className="stroke-white/10" />
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke="var(--color-cta-bg)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * 0.14}
          className="draw-line"
        />
        {([
          [73, pShare, '#6e9ed4'],
          [63.5, cShare, '#c89445'],
          [54, fShare, '#c46d87'],
        ] as const).map(([rad, part, color]) => (
          <g key={rad} fill="none" strokeWidth="4.5">
            <circle cx="100" cy="100" r={rad} stroke={color} opacity="0.16" />
            <circle
              cx="100"
              cy="100"
              r={rad}
              stroke={color}
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * rad}
              strokeDashoffset={2 * Math.PI * rad * (1 - Math.min(0.92, Math.max(0.18, part * 1.45)))}
              className="transition-[stroke-dashoffset] duration-700 ease-out"
            />
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center tabular-nums">
        <p className="text-[11px] font-medium text-zinc-400">Daily target</p>
        <p className="mt-0.5 text-[2.45rem] leading-none font-bold tracking-[-0.04em] text-white">
          <CountUp value={targets.calories} />
        </p>
        <p className="mt-1 text-xs text-zinc-400">kcal / day</p>
      </div>
    </div>
  )
}

function ActivityBars({ level, active }: { level: number; active: boolean }) {
  return (
    <span className="flex h-4 items-end gap-[2.5px]" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={`w-[3px] rounded-full transition-colors ${
            n <= level
              ? active ? 'bg-[var(--color-cta-bg)]' : 'bg-zinc-400'
              : 'bg-line'
          }`}
          style={{ height: `${30 + n * 14}%` }}
        />
      ))}
    </span>
  )
}

function bmiLabel(val: number): string {
  if (val < 18.5) return 'Underweight'
  if (val < 25) return 'Healthy range'
  if (val < 30) return 'Overweight'
  return 'Obese range'
}

/** Restrained flagship welcome and guided setup matching Dietro's refined monochrome system. */
export function Onboarding({
  onSave,
  onClosePreview,
}: {
  onSave: (p: Profile, t: Targets) => void | Promise<void>
  onClosePreview?: () => void
}) {
  const [step, setStep] = useState(0)
  const [heightUnit, setHeightUnit] = useState<'ft' | 'cm'>(() => (localStorage.getItem('hUnit') === 'cm' ? 'cm' : 'ft'))
  const [weightUnitPref, setWeightUnitPref] = useState<'kg' | 'lbs'>(() => (localStorage.getItem('wUnit') === 'lbs' ? 'lbs' : 'kg'))
  const [saving, setSaving] = useState(false)

  const [p, setP] = useState<Profile>({
    name: '',
    age: 25,
    dob: `${new Date().getFullYear() - 25}-01-01`,
    sex: 'male',
    heightCm: 170,
    weightKg: 70,
    activity: 'light',
    goal: 'maintain',
    diet: 'nonveg',
  })

  const set = (next: Partial<Profile>) => setP((old) => ({ ...old, ...next }))
  const [y = 2000, m = 1, d = 1] = p.dob!.split('-').map(Number)

  const born = (yy: number, mm: number, dd: number) =>
    setP((old) => {
      const [oy = yy, om = mm, od = dd] = old.dob!.split('-').map(Number)
      const year = yy || oy
      const month = mm || om
      const day = Math.min(dd || od, new Date(year, month, 0).getDate())
      const dob = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      return { ...old, dob, age: ageFrom(dob) }
    })

  const totalInches = Math.round(p.heightCm / 2.54)
  const ftVal = Math.floor(totalInches / 12)
  const inVal = totalInches % 12
  const setFtIn = (ft: number | null, inch: number | null) =>
    setP((old) => {
      const now = Math.round(old.heightCm / 2.54)
      return { ...old, heightCm: Math.round(((ft ?? Math.floor(now / 12)) * 12 + (inch ?? now % 12)) * 2.54) }
    })

  const weightLbs = Math.round(p.weightKg * 2.20462)
  const targets = computeTargets(p)
  const maintenance = tdee(p)
  const bmiVal = bmi(p)
  const adult = p.age >= 18
  const currentYear = new Date().getFullYear()
  const meta = STEP_META[step]!
  const firstName = p.name?.trim().split(/\s+/)[0] || ''

  const macroKcal = Math.max(1, targets.proteinG * 4 + targets.carbsG * 4 + targets.fatG * 9)
  const macroItems = [
    { label: 'Protein', grams: targets.proteinG, pct: Math.round((targets.proteinG * 4 * 100) / macroKcal), color: '#6e9ed4' },
    { label: 'Carbs', grams: targets.carbsG, pct: Math.round((targets.carbsG * 4 * 100) / macroKcal), color: '#c89445' },
    { label: 'Fat', grams: targets.fatG, pct: Math.round((targets.fatG * 9 * 100) / macroKcal), color: '#c46d87' },
  ]

  async function finish() {
    if (onClosePreview) {
      onClosePreview()
      return
    }
    if (saving) return
    setSaving(true)
    const cleanProfile: Profile = { ...p, name: p.name?.trim() || undefined }
    try {
      await onSave(cleanProfile, targets)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="opaque-screen relative min-h-dvh overflow-x-clip">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {/* Minimal Editorial Welcome Cover (Step 0) */}
        {step === 0 ? (
          <div className="step-in flex flex-1 flex-col justify-between py-6">
            <header className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <BrandMark />
                <span className="text-lg font-semibold tracking-[-0.025em] text-white">{APP_NAME}</span>
              </div>
              {onClosePreview && (
                <button type="button" className="icon-btn -mr-2" aria-label="Close preview" onClick={onClosePreview}>
                  <X size={20} />
                </button>
              )}
            </header>

            <div className="my-auto space-y-9 py-10">
              <div className="space-y-3">
                <h1 className="text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.035em] text-white [text-wrap:balance]">
                  Nutrition and training, tuned to you.
                </h1>
                <p className="text-[15px] leading-relaxed text-zinc-400">
                  Precision calorie targets, meal timing windows, and safety-first workouts — private on this device.
                </p>
              </div>

              <div className="divide-y divide-line border-y border-line">
                {[
                  {
                    Icon: Flame,
                    title: 'Personal macro plan',
                    desc: 'Mifflin–St Jeor baseline calibrated to your goal and activity.',
                  },
                  {
                    Icon: Dumbbell,
                    title: 'Science-based lifting',
                    desc: 'Structured splits, symmetric plate math, and recovery tracking.',
                  },
                  {
                    Icon: ShieldCheck,
                    title: 'Health-aware safety',
                    desc: 'Adapts meals and exercises to allergies, injuries, and sports.',
                  },
                ].map(({ Icon, title, desc }) => (
                  <div key={title} className="flex items-start gap-3.5 py-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                      <Icon size={17} strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{title}</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-zinc-400">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                className="btn btn-primary w-full !min-h-[3.2rem] text-[15px]"
                onClick={() => {
                  navigator.vibrate?.(10)
                  setStep(1)
                }}
              >
                <span>Get started</span>
                <ArrowRight size={16} />
              </button>
              <p className="text-center text-xs text-zinc-500">Takes under a minute · Zero account required</p>
            </div>
          </div>
        ) : (
          /* Guided Setup Flow (Steps 1–9) */
          <>
            <header className="flex items-center gap-3 py-1">
              <button
                type="button"
                aria-label="Back"
                className="icon-btn -ml-2 !size-10"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                <ChevronLeft size={21} />
              </button>
              <div
                className="flex flex-1 gap-1"
                role="progressbar"
                aria-label={`Step ${step} of ${TOTAL_FORM_STEPS}`}
                aria-valuemin={1}
                aria-valuemax={TOTAL_FORM_STEPS}
                aria-valuenow={step}
              >
                {Array.from({ length: TOTAL_FORM_STEPS }, (_, i) => (
                  <span
                    key={i}
                    className={`h-[3px] flex-1 rounded-full transition-colors duration-200 ${
                      i < step ? 'bg-[var(--color-cta-bg)]' : 'bg-line'
                    }`}
                  />
                ))}
              </div>
              {onClosePreview ? (
                <button type="button" aria-label="Close preview" className="icon-btn -mr-2 !size-10" onClick={onClosePreview}>
                  <X size={19} />
                </button>
              ) : (
                <span className="w-10 text-right text-xs font-medium text-zinc-400 tabular-nums">
                  {step}/{TOTAL_FORM_STEPS}
                </span>
              )}
            </header>

            <div key={step} className="step-in flex flex-1 flex-col pt-6 pb-5">
              <div className="mb-6 space-y-1.5">
                <p className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">{meta.kicker}</p>
                <h1 className="text-[1.6rem] leading-[1.16] font-semibold tracking-[-0.03em] text-white [text-wrap:balance]">
                  {step === 9 && firstName ? `${firstName}, your plan is ready` : meta.title}
                </h1>
                <p className="text-[13.5px] leading-relaxed text-zinc-400">{meta.subtitle}</p>
              </div>

              {/* Step 1: Name */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-line bg-card p-4">
                    <label className="block space-y-2">
                      <span className="text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">First name (optional)</span>
                      <input
                        type="text"
                        maxLength={40}
                        autoFocus
                        placeholder="e.g. Arjun or Priya"
                        value={p.name ?? ''}
                        onChange={(e) => set({ name: e.target.value })}
                        className="field !min-h-12 !text-base font-medium"
                      />
                    </label>
                    <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                      {firstName
                        ? `Nice to meet you, ${firstName}. Your targets and meal check-ins stay personalized on this device.`
                        : 'Skip if you prefer — you can always add it later in Settings.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Step 2: Goal */}
              {step === 2 && (
                <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                  {GOAL_OPTIONS.map(({ id, label, hint, Icon }) => {
                    const active = p.goal === id
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          navigator.vibrate?.(8)
                          set({ goal: id })
                        }}
                        className={`flex min-h-[4.6rem] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors ${
                          active ? 'bg-raised/70' : 'hover:bg-raised/40'
                        }`}
                      >
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                          <Icon size={17} strokeWidth={1.8} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold text-white">{label}</span>
                          <span className="mt-0.5 block text-[12.5px] text-zinc-400">{hint}</span>
                        </span>
                        <CheckDot active={active} />
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Step 3: Activity */}
              {step === 3 && (
                <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                  {ACTIVITY.map((a, idx) => {
                    const active = p.activity === a.id
                    return (
                      <button
                        key={a.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          navigator.vibrate?.(8)
                          set({ activity: a.id })
                        }}
                        className={`flex min-h-[4.25rem] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors ${
                          active ? 'bg-raised/70' : 'hover:bg-raised/40'
                        }`}
                      >
                        <ActivityBars level={idx + 1} active={active} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] font-semibold text-white">{a.label}</span>
                          <span className="mt-0.5 block text-[12.5px] text-zinc-400">{a.hint}</span>
                        </span>
                        <CheckDot active={active} />
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Step 4: Diet */}
              {step === 4 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {DIET_OPTIONS.map(({ id, label, hint, Icon }) => {
                    const active = (p.diet ?? 'nonveg') === id
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          navigator.vibrate?.(8)
                          localStorage.setItem('veg', id === 'veg' || id === 'jain' ? '1' : '0')
                          set({ diet: id })
                        }}
                        className={`flex min-h-[8.25rem] flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                          active ? 'border-[var(--color-cta-bg)]/55 bg-raised/70' : 'border-line bg-card hover:bg-raised/40'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between">
                          <span className="grid size-9 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                            <Icon size={17} strokeWidth={1.8} />
                          </span>
                          <CheckDot active={active} />
                        </div>
                        <div>
                          <span className="block text-[15px] font-semibold text-white">{label}</span>
                          <span className="mt-0.5 block text-xs text-zinc-400">{hint}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Step 5: Sex */}
              {step === 5 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {([
                    { id: 'male', label: 'Male', hint: 'Standard male RMR baseline' },
                    { id: 'female', label: 'Female', hint: 'Standard female RMR baseline' },
                  ] as const).map((o) => {
                    const active = p.sex === o.id
                    return (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          navigator.vibrate?.(8)
                          set({ sex: o.id })
                        }}
                        className={`flex min-h-[9rem] flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                          active ? 'border-[var(--color-cta-bg)]/55 bg-raised/70' : 'border-line bg-card hover:bg-raised/40'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between">
                          <span className="grid size-9 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
                            <User size={17} strokeWidth={1.8} />
                          </span>
                          <CheckDot active={active} />
                        </div>
                        <div>
                          <span className="block text-base font-semibold text-white">{o.label}</span>
                          <span className="mt-0.5 block text-xs leading-snug text-zinc-400">{o.hint}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Step 6: Date of birth */}
              {step === 6 && (
                <div className="space-y-5">
                  <div className="flex gap-2.5">
                    <Wheel label="Day" value={d} options={range(1, 31)} onChange={(v) => born(0, 0, v)} />
                    <Wheel
                      label="Month"
                      value={m}
                      options={range(1, 12)}
                      format={(v) => MONTH_SHORT[v - 1] ?? String(v)}
                      onChange={(v) => born(0, v, 0)}
                    />
                    <Wheel label="Year" value={y} options={range(currentYear - 100, currentYear - 18)} onChange={(v) => born(v, 0, 0)} />
                  </div>
                  <div className="flex items-center justify-between border-t border-line pt-3.5 text-sm tabular-nums">
                    <span className="text-zinc-400">Calculated age</span>
                    <span className={`font-semibold ${adult ? 'text-white' : 'text-red-400'}`}>
                      {adult ? `${p.age} years` : `Under 18 — ${APP_NAME} is for 18+`}
                    </span>
                  </div>
                </div>
              )}

              {/* Step 7: Height */}
              {step === 7 && (
                <div className="space-y-5">
                  <Segmented
                    label="Height unit"
                    value={heightUnit}
                    onChange={(u) => {
                      localStorage.setItem('hUnit', u)
                      setHeightUnit(u)
                    }}
                    options={[
                      { id: 'ft', label: 'ft / in' },
                      { id: 'cm', label: 'cm' },
                    ]}
                  />
                  {heightUnit === 'ft' ? (
                    <div className="flex gap-3">
                      <Wheel label="Feet" value={ftVal} options={range(4, 7)} format={(v) => `${v} ft`} onChange={(v) => setFtIn(v, null)} />
                      <Wheel label="Inches" value={inVal} options={range(0, 11)} format={(v) => `${v} in`} onChange={(v) => setFtIn(null, v)} />
                    </div>
                  ) : (
                    <Wheel
                      label="Centimeters"
                      value={Math.min(230, Math.max(120, Math.round(p.heightCm)))}
                      options={range(120, 230)}
                      format={(v) => `${v} cm`}
                      onChange={(heightCm) => set({ heightCm })}
                    />
                  )}
                  <div className="flex items-center justify-between border-t border-line pt-3.5 text-sm tabular-nums">
                    <span className="text-zinc-400">Selected height</span>
                    <span className="font-semibold text-white">
                      {p.heightCm} cm <span className="font-normal text-zinc-500">· {ftVal}′ {inVal}″</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Step 8: Weight */}
              {step === 8 && (
                <div className="space-y-5">
                  <Segmented
                    label="Weight unit"
                    value={weightUnitPref}
                    onChange={(u) => {
                      localStorage.setItem('wUnit', u)
                      setWeightUnitPref(u)
                    }}
                    options={[
                      { id: 'kg', label: 'kg' },
                      { id: 'lbs', label: 'lbs' },
                    ]}
                  />
                  {weightUnitPref === 'kg' ? (
                    <Wheel
                      label="Kilograms"
                      value={Math.min(200, Math.max(35, Math.round(p.weightKg)))}
                      options={range(35, 200)}
                      format={(v) => `${v} kg`}
                      onChange={(weightKg) => set({ weightKg })}
                    />
                  ) : (
                    <Wheel
                      label="Pounds"
                      value={Math.min(440, Math.max(77, weightLbs))}
                      options={range(77, 440)}
                      format={(v) => `${v} lbs`}
                      onChange={(lbs) => set({ weightKg: Math.round(lbs / 2.20462) })}
                    />
                  )}
                  <div className="flex items-center justify-between border-t border-line pt-3.5 text-sm tabular-nums">
                    <span className="text-zinc-400">Body mass index</span>
                    <span className="font-semibold text-white">
                      {bmiVal.toFixed(1)} <span className="font-normal text-zinc-400">· {bmiLabel(bmiVal)}</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Step 9: Flagship Daily Plan Reveal */}
              {step === 9 && (
                <div className="space-y-4">
                  <section className="card space-y-4 !p-5" aria-label="Your daily targets">
                    <PlanRing targets={targets} />
                    <div className="grid grid-cols-3 gap-3 border-t border-line pt-4">
                      {macroItems.map((m) => (
                        <div key={m.label} className="min-w-0">
                          <div className="flex items-baseline justify-between gap-1 text-xs">
                            <span className="text-zinc-400">{m.label}</span>
                            <span className="font-medium text-zinc-500 tabular-nums">{m.pct}%</span>
                          </div>
                          <p className="mt-0.5 text-base font-bold text-white tabular-nums">{m.grams}g</p>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
                            <div
                              className="h-full rounded-full transition-[width] duration-700"
                              style={{ background: m.color, width: `${Math.min(100, m.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <div className="divide-y divide-line border-y border-line text-sm">
                    <div className="flex items-center justify-between py-3 tabular-nums">
                      <span className="text-zinc-400">Daily water target</span>
                      <span className="font-semibold text-white">{formatCount(targets.waterMl)} ml</span>
                    </div>
                    <div className="flex items-center justify-between py-3 tabular-nums">
                      <span className="text-zinc-400">Maintenance estimate</span>
                      <span className="font-semibold text-white">{formatCount(maintenance)} kcal</span>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <span className="text-zinc-400">Setup</span>
                      <span className="font-semibold text-white capitalize">
                        {p.goal} · {p.diet ?? 'nonveg'}
                      </span>
                    </div>
                  </div>

                  {p.goal === 'lose' && bmiVal < 18.5 && (
                    <p role="alert" className="text-xs leading-relaxed text-amber-300">
                      Your BMI is under 18.5, so we kept calories at maintenance instead of a deficit.
                    </p>
                  )}

                  <p className="text-center text-xs leading-relaxed text-zinc-500">
                    Estimates based on Mifflin–St Jeor, not medical advice. You can edit every target anytime in Settings.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-auto pt-2">
              {step < TOTAL_FORM_STEPS ? (
                <button
                  type="button"
                  disabled={step === 6 && !adult}
                  className="btn btn-primary w-full !min-h-[3.2rem] text-[15px]"
                  onClick={() => {
                    navigator.vibrate?.(8)
                    setStep((s) => s + 1)
                  }}
                >
                  <span>{step === 1 && !firstName ? 'Skip for now' : 'Continue'}</span>
                  <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  className="btn btn-primary w-full !min-h-[3.2rem] text-[15px]"
                  onClick={() => void finish()}
                >
                  <span>{onClosePreview ? 'Done previewing' : saving ? 'Preparing your plan…' : 'Start tracking'}</span>
                  {!saving && <ArrowRight size={16} />}
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  )
}

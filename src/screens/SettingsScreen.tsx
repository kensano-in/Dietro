import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Droplets,
  HardDriveDownload,
  HeartPulse,
  Palette,
  Play,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { PROVIDERS, PROVIDER_IDS, type ProviderId } from '../../shared/providers.ts'
import { parseFood } from '../lib/ai.ts'
import { BackupSchema, db, exportBackup, importBackup, saveGoals, type Backup, type Settings } from '../lib/db.ts'
import { dateKey } from '../lib/date.ts'
import { MEALS } from '../../shared/schema.ts'
import { fiberGoal, mealName } from '../lib/prefs.ts'
import { Recipe } from '../components/Extras.tsx'
import { ACCENT_META, ACCENTS, applyTheme, getAccent, getTheme, resolveAccentForTheme, THEMES, type ThemeId } from '../lib/theme.ts'
import { Choice } from '../components/Choice.tsx'
import { MyData } from '../components/MyData.tsx'
import { sum, totals } from '../lib/nutrition.ts'
import { Field, ToggleSwitch } from '../components/ui.tsx'
import { GoalForm } from './GoalForm.tsx'
import { HealthScreeningModal } from '../components/HealthScreeningModal.tsx'
import { loadHealthProfile, type HealthProfile } from '../lib/healthProfile.ts'
import { isWorkoutBurnEnabled, setWorkoutBurnEnabled } from '../lib/recoverySync.ts'
import { isMealTimeLockEnabled, setMealTimeLockEnabled } from '../lib/mealTime.ts'
import { APP_NAME, APP_SLUG } from '../lib/app.ts'
import { useInstall } from '../lib/install.ts'

export function SettingsScreen({ settings, userKey, onUserKey, onBack, onPreviewIntro }: {
  settings: Settings; userKey: string; onUserKey: (k: string) => void; onBack: () => void; onPreviewIntro?: () => void
}) {
  const { ai } = settings
  const spec = PROVIDERS[ai.provider]
  const [byok, setByok] = useState(userKey !== '')
  const [server, setServer] = useState<{ configured: ProviderId[]; accessCodeRequired: boolean } | null>(null)
  const [test, setTest] = useState('')
  const [testing, setTesting] = useState(false)
  const [pending, setPending] = useState<Backup | null>(null)
  const [status, setStatus] = useState('')
  const [goalStatus, setGoalStatus] = useState('')
  const [version, setVersion] = useState(0)
  const install = useInstall()
  const [cup, setCup] = useState(() => Number(localStorage.getItem('cup')) || 250)
  const [confirmReset, setConfirmReset] = useState(false)
  const [theme, setTheme] = useState<ThemeId>(getTheme)
  const [accent, setAccent] = useState<string>(getAccent)
  const [workoutBurnOn, setWorkoutBurnOn] = useState(isWorkoutBurnEnabled)
  const [mealLockOn, setMealLockOn] = useState(isMealTimeLockEnabled)
  const [healthProfile, setHealthProfile] = useState<HealthProfile>(loadHealthProfile)
  const [screeningMode, setScreeningMode] = useState<'none' | 'workout' | 'diet'>('none')

  function pickTheme(next: ThemeId) {
    setTheme(next)
    localStorage.setItem('theme', next)
    applyTheme(next, accent)
  }

  function pickAccent(next: string) {
    setAccent(next)
    localStorage.setItem('accent', next)
    applyTheme(theme, next)
  }

  useEffect(() => {
    const c = new AbortController()
    fetch('/api/ai-parse', { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => Array.isArray(d?.configured) && setServer(d))
      .catch(() => undefined)
    return () => c.abort()
  }, [])

  const setAi = (patch: Partial<Settings['ai']>) => {
    setTest('')
    void db.settings.update('main', { ai: { ...ai, ...patch } })
  }

  async function runTest() {
    setTesting(true); setTest('')
    const started = performance.now()
    try {
      const r = await parseFood({ mode: 'text', input: '1 medium banana', mealType: 'snacks', ai, userKey: userKey || undefined })
      setTest(`ok:Working — ${r.providerLabel}, ${r.model}, ${Math.round(performance.now() - started)} ms`)
    } catch (e) {
      setTest(`err:${e instanceof Error ? e.message : 'Test failed.'}`)
    } finally {
      setTesting(false)
    }
  }

  async function download() {
    const blob = new Blob([JSON.stringify(await exportBackup(), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${APP_SLUG}-backup-${dateKey()}.json`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function downloadCsv() {
    const rows = (await db.entries.orderBy('date').toArray()).map((e) => {
      const m = sum([totals(e)])
      const name = `"${e.name.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`
      return [e.date, e.meal, name, e.servings, e.unit, m.calories, m.proteinG, m.carbsG, m.fatG, m.fiberG].join(',')
    })
    const url = URL.createObjectURL(new Blob([['date,meal,food,servings,unit,kcal,protein,carbs,fat,fiber', ...rows].join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${APP_SLUG}-${dateKey()}.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function resetToday() {
    const today = dateKey()
    await db.entries.where('date').equals(today).delete()
    await db.water.delete(today)
    setConfirmReset(false)
    setStatus('Today’s food and water cleared.')
  }

  async function pickFile(file: File | undefined) {
    setStatus(''); setPending(null)
    if (!file) return
    try {
      if (file.size > 20_000_000) throw new Error('too big')
      setPending(BackupSchema.parse(JSON.parse(await file.text())))
    } catch {
      setStatus(`That isn’t a valid ${APP_NAME} backup. Nothing was changed.`)
    }
  }

  const modelSelect = (label: string, key: 'textModel' | 'visionModel', models: readonly string[]) => (
    <Choice label={label} value={models.includes(ai[key]) ? ai[key] : models[0]!} options={models.map((m) => ({ id: m, label: m }))} onChange={(v) => setAi({ [key]: v })} />
  )

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-1">
        <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}><ArrowLeft /></button>
        <h1 className="text-lg font-bold">Settings</h1>
      </header>

      <details className="card">
        <summary className="flex min-h-11 items-center gap-3 font-bold">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200"><Sparkles size={15} /></span>
          <span className="flex-1">AI provider</span>
          <ChevronDown size={18} className="summary-chevron text-zinc-400" />
        </summary>
        <div className="space-y-3 pt-3">
        <div className="flex flex-wrap gap-1 text-xs">
          {PROVIDER_IDS.map((p) => (
            <span key={p} className={`rounded-full px-2 py-1 ${server?.configured.includes(p) ? 'border border-line bg-raised text-white' : 'bg-raised/60 text-zinc-500'}`}>
              {server?.configured.includes(p) ? '●' : '○'} {PROVIDERS[p].label}
            </span>
          ))}
        </div>
        <Choice label="Provider" value={ai.provider} onChange={(v) => setAi({ provider: v, textModel: '', visionModel: '' })}
          options={PROVIDER_IDS.map((p) => ({ id: p, label: PROVIDERS[p].label, hint: server?.configured.includes(p) ? 'Server key ready' : 'No server key' }))} />
        {modelSelect('Text model', 'textModel', spec.textModels)}
        {modelSelect('Vision model', 'visionModel', spec.visionModels)}

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5 accent-accent" checked={byok}
            onChange={(e) => { setByok(e.target.checked); setTest(''); if (!e.target.checked) onUserKey('') }} />
          Use my own API key (memory only)
        </label>
        {server?.configured.includes(ai.provider) && (
          <p className="text-xs text-zinc-500">
            This provider already has a key in <code>.env</code>. You don’t need your own; turning it on also disables fallback to other providers.
          </p>
        )}
        {byok && (
          <>
            <Field label={`${spec.label} key`}>
              <input className="field" type="password" autoComplete="off" spellCheck={false} value={userKey} onChange={(e) => { setTest(''); onUserKey(e.target.value.trim()) }} />
            </Field>
            <p className="text-xs text-zinc-500">Never saved to this device. It’s gone when you reload or close the app.</p>
          </>
        )}
        {server?.accessCodeRequired && !userKey && (
          <Field label="App access code (for server keys)">
            <input className="field" type="password" autoComplete="off" value={ai.accessCode} onChange={(e) => setAi({ accessCode: e.target.value.trim() })} />
          </Field>
        )}
        <button type="button" className="btn btn-ghost w-full" disabled={testing || (byok && !userKey)} onClick={() => void runTest()}>
          {testing ? 'Testing…' : byok ? 'Test my key' : 'Test connection'}
        </button>
        {test && (
          <p role="status" className={`flex items-start gap-1.5 text-sm break-words ${test.startsWith('ok:') ? 'text-zinc-100' : 'text-red-400'}`}>
            <span className="mt-0.5 shrink-0">{test.startsWith('ok:') ? <Check size={15} /> : <X size={15} />}</span>
            <span>{test.replace(/^(ok:|err:)/, '')}</span>
          </p>
        )}
      </div>
      </details>

      {install && (
        <button type="button" className="btn btn-primary w-full" onClick={() => void install()}>
          <Download size={18} /> Install app
        </button>
      )}

      <section className="space-y-3">
        <h2 className="px-1 font-bold">Goals</h2>
        <details className="card">
          <summary className="flex min-h-11 items-center gap-3 font-bold">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200"><Target size={15} /></span>
            <span className="min-w-0 flex-1">
              <span className="block">Profile, body and daily targets</span>
              <span className="block text-xs font-normal text-zinc-400">{settings.profile.age} yrs · {settings.profile.heightCm} cm · {settings.profile.weightKg} kg · {settings.profile.activity}</span>
            </span>
            <ChevronDown size={18} className="summary-chevron text-zinc-400" />
          </summary>
          <GoalForm key={version} initial={settings} submitLabel="Save goals"
          onSave={async (p, t) => { await saveGoals(p, t); setGoalStatus('Goals saved.') }} />
        </details>
        <div className="card flex items-center justify-between gap-3 !p-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Add workout burn to daily goal</p>
            <p className="text-xs text-zinc-400">Off by default so activity multipliers aren’t double-counted.</p>
          </div>
          <ToggleSwitch
            label="Add workout burn to daily calorie goal"
            checked={workoutBurnOn}
            onChange={(next) => {
              setWorkoutBurnOn(next)
              setWorkoutBurnEnabled(next)
            }}
          />
        </div>
        <div className="card flex items-center justify-between gap-3 !p-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Meal time lock</p>
            <p className="text-xs text-zinc-400">Breakfast 6–12 · Lunch 12–4 · Snacks 4–10 · Dinner 6–11:59 PM. Late-night cravings (12–4 AM) always check in.</p>
          </div>
          <ToggleSwitch
            label="Enable meal time lock"
            checked={mealLockOn}
            onChange={(next) => {
              setMealLockOn(next)
              setMealTimeLockEnabled(next)
            }}
          />
        </div>
        {goalStatus && <p role="status" className="text-sm text-zinc-200">{goalStatus}</p>}
      </section>

      <section className="space-y-2.5">
        <h2 className="px-1 font-bold">Health &amp; Safety Profile</h2>
        <div className="card divide-y divide-line !p-0">
          <button
            type="button"
            onClick={() => setScreeningMode('workout')}
            className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
              <HeartPulse size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-white">Workout safety &amp; sports</span>
              <span className="block truncate text-xs text-zinc-400">
                {healthProfile.workout.completedAt
                  ? `${healthProfile.workout.injuries.length + healthProfile.workout.disabilities.length} flagged · ${healthProfile.workout.activities.length} sports`
                  : 'Not completed yet'}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-zinc-400" />
          </button>
          <button
            type="button"
            onClick={() => setScreeningMode('diet')}
            className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200">
              <ShieldCheck size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-white">Diet allergies &amp; health</span>
              <span className="block truncate text-xs text-zinc-400">
                {healthProfile.diet.completedAt
                  ? `${healthProfile.diet.intolerances.length} intolerances · ${healthProfile.diet.conditions.length} conditions`
                  : 'Not completed yet'}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-zinc-400" />
          </button>
        </div>
      </section>

      <MyData />
      <Recipe />

      <details open className="card">
        <summary className="flex min-h-11 items-center gap-3 font-bold">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200"><Palette size={15} /></span>
          <span className="min-w-0 flex-1">
            <span className="block">Appearance &amp; Theme</span>
            <span className="block text-xs font-normal text-zinc-400">{THEMES.find((t) => t.id === theme)?.label} · {ACCENT_META[accent] ?? 'Custom'}</span>
          </span>
          <ChevronDown size={18} className="summary-chevron text-zinc-400" />
        </summary>
        <div className="space-y-4 pt-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {THEMES.map((t) => {
              const active = theme === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickTheme(t.id)}
                  className={`icon-spring relative flex flex-col items-start gap-2 rounded-2xl border p-2.5 text-left transition-colors ${
                    active ? 'border-[var(--color-cta-bg)] bg-raised/70' : 'border-line bg-raised/35 hover:border-zinc-500'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`relative flex h-11 w-full items-end overflow-hidden rounded-xl border p-1.5 ${
                      t.id === 'light'
                        ? 'border-zinc-300 bg-[#f5f5f7]'
                        : t.id === 'glass'
                          ? 'border-white/15 bg-[linear-gradient(180deg,#161d29_0%,#090c12_100%)]'
                          : t.id === 'grey'
                            ? 'border-zinc-700 bg-[#141519]'
                            : 'border-zinc-800 bg-[#08080a]'
                    }`}
                  >
                    <span
                      className={`h-4 w-full rounded-md ${
                        t.id === 'light'
                          ? 'border border-zinc-200 bg-white'
                          : t.id === 'glass'
                            ? 'border border-white/15 bg-white/10'
                            : t.id === 'grey'
                              ? 'bg-zinc-700/75'
                              : 'border border-zinc-800 bg-zinc-900'
                      }`}
                    />
                  </span>
                  <span className="flex w-full items-center justify-between gap-1">
                    <span className="truncate text-[11px] font-semibold text-white">{t.label}</span>
                    {active && (
                      <span className="grid size-4 shrink-0 place-items-center rounded-full bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]">
                        <Check size={10} strokeWidth={3} />
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-400">Highlight tint</p>
            <div className="grid grid-cols-5 gap-2">
              {ACCENTS.map((c) => {
                const selected = accent.toLowerCase() === c.toLowerCase()
                const swatch = resolveAccentForTheme(theme, c)
                const darkSwatch = theme === 'light' && c === '#f4f4f5'
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`${ACCENT_META[c] ?? c} tint`}
                    aria-pressed={selected}
                    onClick={() => pickAccent(c)}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span
                      className={`icon-spring grid size-10 place-items-center rounded-full border transition-transform ${
                        selected ? 'border-[var(--color-cta-bg)] ring-2 ring-[var(--color-cta-bg)]/35 ring-offset-2 ring-offset-card' : 'border-line opacity-90 hover:opacity-100'
                      }`}
                      style={{ background: swatch }}
                    >
                      {selected && (
                        <Check size={15} strokeWidth={3} className={darkSwatch ? 'text-white' : 'text-[#09090b]'} />
                      )}
                    </span>
                    <span className={`text-[10.5px] font-medium ${selected ? 'text-white' : 'text-zinc-500'}`}>
                      {ACCENT_META[c]}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          {onPreviewIntro && (
            <button
              type="button"
              onClick={onPreviewIntro}
              className="btn btn-ghost w-full !min-h-10 justify-between text-xs"
            >
              <span className="flex items-center gap-2"><Play size={13} /> Preview welcome intro</span>
              <ChevronRight size={14} className="text-zinc-500" />
            </button>
          )}
        </div>
      </details>

      <details key={`prefs${version}`} className="card">
        <summary className="flex min-h-11 items-center gap-3 font-bold">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200"><UtensilsCrossed size={15} /></span>
          <span className="flex-1">Fiber goal and meal names</span>
          <ChevronDown size={18} className="summary-chevron text-zinc-400" />
        </summary>
        <div className="space-y-3 pt-3">
        <Field label="Fiber goal (g)">
          <input className="field" type="number" min={5} max={100} defaultValue={fiberGoal()}
            onChange={(e) => { const n = Number(e.target.value); if (n >= 5 && n <= 100) localStorage.setItem('fiberGoal', String(n)) }} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          {MEALS.map((m) => (
            <input key={m} className={`field ${m === 'late_night' ? 'col-span-2' : ''}`} maxLength={24} aria-label={`Name for ${m}`} defaultValue={mealName(m)}
              onChange={(e) => localStorage.setItem(`meal-${m}`, e.target.value.trim())} />
          ))}
        </div>
      </div>
      </details>

      <details className="card">
        <summary className="flex min-h-11 items-center gap-3 font-bold">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200"><Droplets size={15} /></span>
          <span className="flex-1">Water cup size</span>
          <ChevronDown size={18} className="summary-chevron text-zinc-400" />
        </summary>
        <div className="space-y-3 pt-3">
        <div className="grid grid-cols-3 gap-2">
          {[200, 250, 300].map((n) => (
            <button key={n} type="button" aria-pressed={cup === n} className={`btn ${cup === n ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { localStorage.setItem('cup', String(n)); setCup(n) }}>{n} ml</button>
          ))}
        </div>
      </div>
      </details>

      <details className="card">
        <summary className="flex min-h-11 items-center gap-3 font-bold">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-200"><HardDriveDownload size={15} /></span>
          <span className="flex-1">Backup</span>
          <ChevronDown size={18} className="summary-chevron text-zinc-400" />
        </summary>
        <div className="space-y-3 pt-3">
        <p className="text-xs text-zinc-500">Includes meals, workouts, routines, exercise notes, learned habits, and grocery list. Stays strictly on this device.</p>
        <button type="button" className="btn btn-ghost w-full" onClick={() => void download()}><Download size={18} /> Export JSON</button>
        <label className="btn btn-ghost w-full cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent">
          <Upload size={18} /> Import JSON
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {pending && (
          <div role="alertdialog" aria-label="Confirm import" className="space-y-2 rounded-2xl border border-carbs p-3">
            <p className="text-sm">
              Replace all current data with this backup ({pending.entries.length} meals · {pending.workoutSessions?.length ?? 0} workouts · {pending.workoutRoutines?.length ?? 0} routines · {pending.bodyMeasurements?.length ?? 0} measurements)?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setPending(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={() => {
                void importBackup(pending)
                  .then(() => { setStatus('Backup restored.'); setPending(null); setVersion((v) => v + 1); setCup(Number(localStorage.getItem('cup')) || 250); setWorkoutBurnOn(isWorkoutBurnEnabled()) })
                  .catch(() => setStatus('Import failed. Nothing was changed.'))
              }}>Replace</button>
            </div>
          </div>
        )}
        <button type="button" className="btn btn-ghost w-full" onClick={() => void downloadCsv()}><Download size={18} /> Export CSV</button>
        <button type="button" className="btn btn-ghost w-full !text-red-300" onClick={() => (confirmReset ? void resetToday() : setConfirmReset(true))}>
          {confirmReset ? 'Tap again to clear today' : 'Reset today'}
        </button>
        {status && <p role="status" className="text-sm text-zinc-300">{status}</p>}
      </div>
      </details>

      {screeningMode !== 'none' && (
        <HealthScreeningModal
          mode={screeningMode}
          profile={settings.profile}
          targets={settings.targets}
          onClose={() => setScreeningMode('none')}
          onSaved={(saved) => {
            setHealthProfile(saved)
            setScreeningMode('none')
            setStatus('Health profile updated.')
          }}
          onApplyTargets={(nextTargets, fiberGoalG) => {
            localStorage.setItem('fiberGoal', String(fiberGoalG))
            void saveGoals(settings.profile, nextTargets)
            setGoalStatus('Safety-adjusted goals saved.')
          }}
        />
      )}
    </div>
  )
}

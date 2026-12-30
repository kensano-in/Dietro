import { useEffect, useState } from 'react'
import { ArrowLeft, Download, Upload } from 'lucide-react'
import { PROVIDERS, PROVIDER_IDS, type ProviderId } from '../../shared/providers.ts'
import { parseFood } from '../lib/ai.ts'
import { BackupSchema, db, exportBackup, importBackup, saveGoals, type Backup, type Settings } from '../lib/db.ts'
import { dateKey } from '../lib/date.ts'
import { MEALS } from '../../shared/schema.ts'
import { fiberGoal, mealName } from '../lib/prefs.ts'
import { Recipe } from '../components/Extras.tsx'
import { ACCENTS, applyTheme } from '../lib/theme.ts'
import { Choice } from '../components/Choice.tsx'
import { MyData } from '../components/MyData.tsx'
import { sum, totals } from '../lib/nutrition.ts'
import { Field } from '../components/ui.tsx'
import { GoalForm } from './GoalForm.tsx'
import { APP_NAME, APP_SLUG } from '../lib/app.ts'
import { useInstall } from '../lib/install.ts'

export function SettingsScreen({ settings, userKey, onUserKey, onBack }: {
  settings: Settings; userKey: string; onUserKey: (k: string) => void; onBack: () => void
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
      setTest(`✓ Working — ${r.providerLabel}, ${r.model}, ${Math.round(performance.now() - started)} ms`)
    } catch (e) {
      setTest(`✗ ${e instanceof Error ? e.message : 'Test failed.'}`)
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
        <summary className="min-h-10 font-bold">AI provider</summary>
        <div className="space-y-3 pt-2">
        <div className="flex flex-wrap gap-1 text-xs">
          {PROVIDER_IDS.map((p) => (
            <span key={p} className={`rounded-full px-2 py-1 ${server?.configured.includes(p) ? 'bg-accent/20 text-accent' : 'bg-raised text-zinc-500'}`}>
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
        {test && <p role="status" className={`text-sm break-words ${test.startsWith('✓') ? 'text-accent' : 'text-red-300'}`}>{test}</p>}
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
          <summary className="min-h-10 font-bold">Profile, body and daily targets<span className="block text-xs font-normal text-zinc-500">{settings.profile.age} yrs · {settings.profile.heightCm} cm · {settings.profile.weightKg} kg · {settings.profile.activity}</span></summary>
          <GoalForm key={version} initial={settings} submitLabel="Save goals"
          onSave={async (p, t) => { await saveGoals(p, t); setGoalStatus('Goals saved.') }} />
        </details>
        {goalStatus && <p role="status" className="text-sm text-accent">{goalStatus}</p>}
      </section>

      <MyData />
      <Recipe />

      <details className="card">
        <summary className="min-h-10 font-bold">Theme</summary>
        <div className="space-y-3 pt-2">
        <div className="grid grid-cols-2 gap-2">
          {[['oled', 'OLED black'], ['grey', 'Dark grey']].map(([id, label]) => (
            <button key={id} type="button" className="btn btn-ghost" onClick={() => { localStorage.setItem('theme', id!); applyTheme() }}>{label}</button>
          ))}
        </div>
        <div className="flex justify-between">
          {ACCENTS.map((c) => (
            <button key={c} type="button" aria-label={`Accent ${c}`} className="size-11 rounded-full" style={{ background: c }} onClick={() => { localStorage.setItem('accent', c); applyTheme() }} />
          ))}
        </div>
      </div>
      </details>

      <details key={`prefs${version}`} className="card">
        <summary className="min-h-10 font-bold">Fiber goal and meal names</summary>
        <div className="space-y-3 pt-2">
        <Field label="Fiber goal (g)">
          <input className="field" type="number" min={5} max={100} defaultValue={fiberGoal()}
            onChange={(e) => { const n = Number(e.target.value); if (n >= 5 && n <= 100) localStorage.setItem('fiberGoal', String(n)) }} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          {MEALS.map((m) => (
            <input key={m} className="field" maxLength={20} aria-label={`Name for ${m}`} defaultValue={mealName(m)}
              onChange={(e) => localStorage.setItem(`meal-${m}`, e.target.value.trim())} />
          ))}
        </div>
      </div>
      </details>

      <details className="card">
        <summary className="min-h-10 font-bold">Water cup size</summary>
        <div className="space-y-3 pt-2">
        <div className="grid grid-cols-3 gap-2">
          {[200, 250, 300].map((n) => (
            <button key={n} type="button" aria-pressed={cup === n} className={`btn ${cup === n ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { localStorage.setItem('cup', String(n)); setCup(n) }}>{n} ml</button>
          ))}
        </div>
      </div>
      </details>

      <details className="card">
        <summary className="min-h-10 font-bold">Backup</summary>
        <div className="space-y-3 pt-2">
        <p className="text-xs text-zinc-500">Your data lives only on this device. Export regularly.</p>
        <button type="button" className="btn btn-ghost w-full" onClick={() => void download()}><Download size={18} /> Export JSON</button>
        <label className="btn btn-ghost w-full cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent">
          <Upload size={18} /> Import JSON
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {pending && (
          <div role="alertdialog" aria-label="Confirm import" className="space-y-2 rounded-2xl border border-carbs p-3">
            <p className="text-sm">Replace all current data with this backup ({pending.entries.length} logged items)?</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setPending(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={() => {
                void importBackup(pending)
                  .then(() => { setStatus('Backup restored.'); setPending(null); setVersion((v) => v + 1); setCup(Number(localStorage.getItem('cup')) || 250) })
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
    </div>
  )
}

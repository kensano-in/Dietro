import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  Heart,
  HeartPulse,
  Info,
  Link2,
  Route,
  Smartphone,
  Upload,
  Watch,
  type LucideIcon,
} from 'lucide-react'
import {
  clearConnectedApp,
  loadConnectedApps,
  recordConnectedAppSync,
  type ConnectedAppId,
  type ConnectedAppMeta,
} from '../lib/activity.ts'
import { APP_NAME, APP_SLUG, formatCount } from '../lib/app.ts'
import {
  buildSyncUrlTemplate,
  exportStepsToCsv,
  isPreviewOrigin,
  parseActivityExport,
  type ActivityImportResult,
} from '../lib/activityImport.ts'
import { dateKey, fmtDay } from '../lib/date.ts'
import { db, importStepDays } from '../lib/db.ts'

interface AppDef {
  id: ConnectedAppId
  name: string
  platform: string
  icon: LucideIcon
  color: string
  formats: string
  steps: string[]
}

const APPS: AppDef[] = [
  {
    id: 'google_fit',
    name: 'Google Fit',
    platform: 'Android / Takeout',
    icon: Activity,
    color: '#4285f4',
    formats: 'Takeout JSON or daily metrics CSV',
    steps: [
      'Open Google Takeout (takeout.google.com) and select only “Fit”.',
      'Download the archive and locate Daily activity metrics CSV or step JSON.',
      `Tap Import on Google Fit above to load steps privately into ${APP_NAME}.`,
    ],
  },
  {
    id: 'health_connect',
    name: 'Health Connect',
    platform: 'Android 14+',
    icon: HeartPulse,
    color: '#3987e5',
    formats: 'CSV export or 1-tap sync link',
    steps: [
      'Export daily steps as CSV from Health Connect or a companion exporter app.',
      'Or automate daily syncing using the Health Connect template in the 1-Tap sync section below.',
    ],
  },
  {
    id: 'apple_health',
    name: 'Apple Health',
    platform: 'iPhone / Apple Watch',
    icon: Heart,
    color: '#f43f5e',
    formats: 'export.xml or iOS Shortcut',
    steps: [
      'Open Apple Health → tap your profile photo → Export All Health Data.',
      'Unzip the archive and pick export.xml using the Import button above.',
      'For daily automatic syncing, use the iOS Shortcuts template below.',
    ],
  },
  {
    id: 'samsung_health',
    name: 'Samsung Health',
    platform: 'Galaxy Phone / Watch',
    icon: Smartphone,
    color: '#22c55e',
    formats: 'Step count CSV export',
    steps: [
      'Open Samsung Health → Settings → Download personal data.',
      'Pick the pedometer_day_summary or step_count CSV file from the export folder.',
    ],
  },
  {
    id: 'fitbit',
    name: 'Fitbit',
    platform: 'Fitbit / Pixel Watch',
    icon: Watch,
    color: '#00b0b9',
    formats: 'Steps CSV or JSON export',
    steps: [
      'Request your Fitbit archive via Google Takeout or your Fitbit account privacy settings.',
      'Upload the exported daily steps CSV or JSON file here.',
    ],
  },
  {
    id: 'garmin',
    name: 'Garmin Connect',
    platform: 'Garmin Watch',
    icon: Watch,
    color: '#007cc3',
    formats: 'Steps CSV or JSON export',
    steps: [
      'Sign in to Garmin Connect on the web → Reports → Steps.',
      'Choose Export CSV and select the downloaded file above.',
    ],
  },
  {
    id: 'strava',
    name: 'Strava',
    platform: 'Walk & Run',
    icon: Route,
    color: '#fc4c02',
    formats: 'Activity CSV or JSON',
    steps: [
      'Export your Strava activities CSV from Settings → My Account → Download or Delete Your Account.',
      'Upload any CSV or JSON that includes date and step counts.',
    ],
  },
  {
    id: 'csv',
    name: 'CSV / JSON file',
    platform: 'Any app',
    icon: FileSpreadsheet,
    color: '#c98500',
    formats: 'Any CSV or JSON with date & steps',
    steps: [
      'Prepare a CSV with headers like Date,Steps (optional: Distance, Calories, Active minutes).',
      'Or provide a JSON array of objects containing date and steps.',
    ],
  },
]

const SYNC_GUIDES: Record<'health_connect' | 'apple_health' | 'google_fit', { title: string; steps: string[] }> = {
  health_connect: {
    title: 'Android Tasker / MacroDroid setup',
    steps: [
      'Read today’s total steps from Health Connect in Tasker or MacroDroid.',
      `Replace {{steps}} with the step variable and YYYY-MM-DD with today’s date in the link above.`,
      `Open the URL to launch ${APP_NAME} and confirm saving in one tap.`,
    ],
  },
  apple_health: {
    title: 'iOS Shortcuts setup',
    steps: [
      'In Shortcuts, add “Find Health Samples” (Type: Steps, Start Date: Today).',
      'Add “Calculate Statistics” set to Sum, then format the result as a whole number.',
      `Add “Open URLs” with the link above, replacing {{steps}} and YYYY-MM-DD with the Shortcut variables.`,
    ],
  },
  google_fit: {
    title: 'Google Fit sync options',
    steps: [
      'Google Fit’s REST API is transitioning to Health Connect; direct cloud tokens are no longer available for new web apps.',
      'Use a bridge app (or Health Connect sync) to read today’s steps and open the template link above.',
      'For full history, export Daily activity metrics CSV from Google Takeout and import it above.',
    ],
  },
}

const MAX_IMPORT_BYTES = 40_000_000

export function ConnectedApps({ onImported }: { onImported?: () => void }) {
  const stepLogs = useLiveQuery(() => db.stepLogs.toArray(), []) ?? []
  const fileRef = useRef<HTMLInputElement>(null)
  const [apps, setApps] = useState<Partial<Record<ConnectedAppId, ConnectedAppMeta>>>(loadConnectedApps)
  const [selectedApp, setSelectedApp] = useState<ConnectedAppId>('google_fit')
  const [guideOpen, setGuideOpen] = useState(false)
  const [preview, setPreview] = useState<{ result: ActivityImportResult; appId: ConnectedAppId } | null>(null)
  const [strategy, setStrategy] = useState<'keep_higher' | 'replace'>('keep_higher')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [shortcutSource, setShortcutSource] = useState<'health_connect' | 'apple_health' | 'google_fit'>('health_connect')
  const [customDomain, setCustomDomain] = useState('')
  const [copied, setCopied] = useState(false)

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : `https://your-${APP_SLUG}-app.vercel.app`
  const previewDetected = isPreviewOrigin(currentOrigin)
  const effectiveOrigin = customDomain.trim()
    ? (/^https?:\/\//i.test(customDomain.trim()) ? customDomain.trim() : `https://${customDomain.trim()}`)
    : currentOrigin
  const syncTemplate = buildSyncUrlTemplate(effectiveOrigin, shortcutSource)
  const activeGuide = SYNC_GUIDES[shortcutSource]

  function openPicker(appId: ConnectedAppId) {
    setSelectedApp(appId)
    setError('')
    setStatus('')
    fileRef.current?.click()
  }

  async function onFile(file: File | undefined) {
    setError('')
    setStatus('')
    setPreview(null)
    if (!file) return
    if (file.size > MAX_IMPORT_BYTES) {
      setError('File is too large (max 40 MB). For huge Apple Health exports, export a shorter date range or CSV.')
      return
    }
    setBusy(true)
    try {
      const text = await file.text()
      const result = parseActivityExport(text, file.name, selectedApp)
      if (!result.days.length) {
        setError('No step records found in that file. Check that it contains date and step count values.')
        return
      }
      setPreview({ result, appId: selectedApp })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.')
    } finally {
      setBusy(false)
    }
  }

  async function confirmImport() {
    if (!preview) return
    setBusy(true)
    setError('')
    try {
      const { savedDays, skippedDays } = await importStepDays(
        preview.result.days,
        preview.result.source,
        strategy,
      )
      const nextApps = recordConnectedAppSync(preview.appId, {
        importedDays: preview.result.days.length,
        totalSteps: preview.result.totalSteps,
        mode: 'file',
      })
      setApps(nextApps)
      setStatus(
        `Imported ${savedDays} day${savedDays === 1 ? '' : 's'} from ${preview.result.sourceLabel}` +
        (skippedDays ? ` (${skippedDays} skipped)` : '') + '.',
      )
      setPreview(null)
      onImported?.()
    } catch {
      setError('Import failed. Nothing was changed.')
    } finally {
      setBusy(false)
    }
  }

  function copyTemplate() {
    void navigator.clipboard?.writeText(syncTemplate).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    }).catch(() => undefined)
  }

  function downloadCsv() {
    const csv = exportStepsToCsv(stepLogs)
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${APP_SLUG}-steps-${dateKey()}.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const activeDef = APPS.find((a) => a.id === selectedApp)!

  return (
    <div className="space-y-3">
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.json,.xml,text/csv,application/json,text/xml,application/xml"
        className="sr-only"
        aria-label="Import health app step export"
        onChange={(e) => {
          void onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <section className="card space-y-2">
        <div className="flex items-start gap-2.5">
          <Info size={18} className="mt-0.5 shrink-0 text-info" />
          <div className="space-y-1 text-xs text-zinc-300">
            <p className="font-semibold text-white">How app syncing works on the web</p>
            <p className="text-zinc-400">
              Google Fit’s REST API is closed to new apps and transitioning to Health Connect. Browsers can’t read on-device Health Connect or Apple Health directly, so {APP_NAME} gives you <strong className="text-zinc-200">3 private, working options</strong>: live phone step counting, direct file import (CSV/JSON/XML), and 1-tap sync links for Shortcuts &amp; Android automation.
            </p>
          </div>
        </div>
      </section>

      {preview && (
        <section role="region" aria-label="Import preview" className="card space-y-3 border border-[var(--color-cta-bg)]/40">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-white">Ready to import</h3>
            <span className="text-xs font-medium text-zinc-400">
              {preview.result.sourceLabel}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-raised p-2">
              <p className="text-zinc-500">Days</p>
              <p className="text-base font-bold text-white tabular-nums">{formatCount(preview.result.days.length)}</p>
            </div>
            <div className="rounded-xl bg-raised p-2">
              <p className="text-zinc-500">Total steps</p>
              <p className="text-base font-bold text-white tabular-nums">{formatCount(preview.result.totalSteps)}</p>
            </div>
            <div className="rounded-xl bg-raised p-2">
              <p className="text-zinc-500">Avg / day</p>
              <p className="text-base font-bold text-white tabular-nums">
                {formatCount(preview.result.totalSteps / Math.max(1, preview.result.days.length))}
              </p>
            </div>
          </div>
          <p className="text-xs text-zinc-400">
            Range: {fmtDay(preview.result.days[0]!.date)} – {fmtDay(preview.result.days.at(-1)!.date)}
          </p>
          {preview.result.warnings.length > 0 && (
            <p className="text-[11px] text-carbs">{preview.result.warnings.join(' ')}</p>
          )}
          <div className="space-y-1.5">
            <p className="text-xs text-zinc-400">If a day already has steps:</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={strategy === 'keep_higher'}
                className={`btn text-xs ${strategy === 'keep_higher' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setStrategy('keep_higher')}
              >
                Keep higher total
              </button>
              <button
                type="button"
                aria-pressed={strategy === 'replace'}
                className={`btn text-xs ${strategy === 'replace' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setStrategy('replace')}
              >
                Replace day
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setPreview(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirmImport()}>
              {busy ? 'Importing…' : 'Import steps'}
            </button>
          </div>
        </section>
      )}

      {status && <p role="status" className="flex items-center gap-1.5 rounded-xl bg-raised px-3 py-2 text-xs font-semibold text-white"><Check size={14} strokeWidth={3} /> {status}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-300">{error}</p>}

      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Watch size={16} className="text-zinc-200" /> Import from health apps
          </h2>
          <span className="text-[11px] text-zinc-400">100% on-device</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {APPS.map((app) => {
            const meta = apps[app.id]
            const isSelected = selectedApp === app.id
            const Icon = app.icon
            return (
              <div
                key={app.id}
                className={`card flex h-full flex-col justify-between gap-2.5 !p-3 transition-colors ${isSelected ? 'border-[var(--color-cta-bg)]/50' : ''}`}
                onClick={() => setSelectedApp(app.id)}
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/10"
                      style={{ background: `${app.color}22`, color: app.color }}
                      aria-hidden="true"
                    >
                      <Icon size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{app.name}</p>
                      <p className="truncate text-[11px] text-zinc-500">{app.platform}</p>
                    </div>
                  </div>
                  {meta?.lastSyncedAt ? (
                    <p className="text-[11px] leading-snug text-zinc-200">
                      Last imported {new Date(meta.lastSyncedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                      {meta.importedDays ? ` · ${meta.importedDays}d` : ''}
                    </p>
                  ) : (
                    <p className="text-[11px] leading-snug text-zinc-400">{app.formats}</p>
                  )}
                </div>
                <div className="flex gap-1.5 pt-1">
                  <button
                    type="button"
                    className="btn btn-ghost min-h-9 flex-1 !px-2 text-xs"
                    disabled={busy}
                    onClick={(e) => {
                      e.stopPropagation()
                      openPicker(app.id)
                    }}
                  >
                    <Upload size={13} /> Import
                  </button>
                  {meta?.lastSyncedAt && (
                    <button
                      type="button"
                      className="btn btn-ghost min-h-9 !px-2.5 text-xs text-zinc-400"
                      aria-label={`Clear ${app.name} import record`}
                      onClick={(e) => {
                        e.stopPropagation()
                        setApps(clearConnectedApp(app.id))
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <section className="card !p-3">
          <button
            type="button"
            className="flex min-h-9 w-full items-center justify-between gap-2 text-left text-xs font-semibold text-white"
            aria-expanded={guideOpen}
            onClick={() => setGuideOpen((v) => !v)}
          >
            <span className="flex items-center gap-2">
              <HeartPulse size={15} className="text-zinc-200" />
              Export guide: {activeDef.name}
            </span>
            <ChevronDown
              size={16}
              className={`shrink-0 text-zinc-400 transition-transform ${guideOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          {guideOpen && (
            <div className="mt-3 space-y-3 border-t border-line pt-3">
              <div className="flex flex-wrap gap-1.5">
                {APPS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={selectedApp === a.id}
                    onClick={() => setSelectedApp(a.id)}
                    className={`min-h-8 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-medium transition-colors ${
                      selectedApp === a.id ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-300'
                    }`}
                  >
                    {a.name}
                  </button>
                ))}
              </div>
              <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-300">
                {activeDef.steps.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </section>

      <section className="card space-y-3">
        <div className="flex items-start gap-2">
          <Link2 size={18} className="mt-0.5 shrink-0 text-zinc-200" />
          <div>
            <h3 className="text-sm font-bold text-white">1-Tap automatic sync link</h3>
            <p className="text-[11px] text-zinc-400">
              Automate daily steps from Shortcuts, Tasker, or MacroDroid
            </p>
          </div>
        </div>

        {previewDetected && !customDomain.trim() && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
            <span>
              Preview URL detected — deploy {APP_NAME} to your live domain before saving this link in Shortcuts/Tasker.
            </span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-line bg-raised p-1" role="group" aria-label="Shortcut source app">
          {([
            ['health_connect', 'Health Connect'],
            ['apple_health', 'Apple Health'],
            ['google_fit', 'Google Fit'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={shortcutSource === id}
              className={`min-h-9 whitespace-nowrap rounded-lg px-1 text-[11px] font-semibold transition-colors ${
                shortcutSource === id ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              onClick={() => setShortcutSource(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] text-zinc-400">Live domain override (optional)</span>
          <input
            className="field !min-h-10 text-xs"
            type="url"
            inputMode="url"
            placeholder={`https://your-${APP_SLUG}-app.vercel.app`}
            value={customDomain}
            onChange={(e) => setCustomDomain(e.target.value)}
          />
        </label>

        <div className="space-y-2 rounded-xl border border-line bg-raised p-3">
          <code className="block break-all text-[11px] leading-relaxed text-zinc-200">
            {syncTemplate}
          </code>
          <button
            type="button"
            className="btn btn-ghost min-h-9 w-full text-xs"
            onClick={copyTemplate}
          >
            {copied ? <><Check size={14} className="text-white" /> Copied link template</> : <><Copy size={14} /> Copy link template</>}
          </button>
        </div>

        <div className="space-y-1.5 rounded-xl bg-raised p-3 text-[11px]">
          <p className="font-semibold text-white">{activeGuide.title}</p>
          <ol className="list-decimal space-y-1 pl-4 text-zinc-400">
            {activeGuide.steps.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </div>
      </section>

      <section className="card space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Export your activity</h3>
            <p className="text-[11px] text-zinc-400 tabular-nums">
              {formatCount(stepLogs.length)} step record{stepLogs.length === 1 ? '' : 's'} saved on this device
            </p>
          </div>
          <button type="button" className="btn btn-ghost text-xs" disabled={stepLogs.length === 0} onClick={downloadCsv}>
            <Download size={15} /> CSV
          </button>
        </div>
      </section>
    </div>
  )
}

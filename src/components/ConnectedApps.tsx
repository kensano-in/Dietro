import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Activity,
  Check,
  Copy,
  Download,
  HeartPulse,
  Info,
  Link2,
  Smartphone,
  Upload,
  Watch,
} from 'lucide-react'
import {
  clearConnectedApp,
  loadConnectedApps,
  recordConnectedAppSync,
  type ConnectedAppId,
  type ConnectedAppMeta,
} from '../lib/activity.ts'
import {
  buildSyncUrlTemplate,
  exportStepsToCsv,
  parseActivityExport,
  type ActivityImportResult,
} from '../lib/activityImport.ts'
import { dateKey, fmtDay } from '../lib/date.ts'
import { db, importStepDays } from '../lib/db.ts'

interface AppDef {
  id: ConnectedAppId
  name: string
  platform: string
  badge: string
  color: string
  formats: string
  howTo: string
}

const APPS: AppDef[] = [
  {
    id: 'google_fit',
    name: 'Google Fit',
    platform: 'Android / Takeout',
    badge: 'GF',
    color: '#4285f4',
    formats: 'Takeout JSON or Daily metrics CSV',
    howTo: 'Export your Fit data from takeout.google.com (select "Fit"), then import Daily activity metrics CSV or step JSON here.',
  },
  {
    id: 'health_connect',
    name: 'Health Connect',
    platform: 'Android 14+',
    badge: 'HC',
    color: '#3987e5',
    formats: 'CSV export or 1-tap sync link',
    howTo: 'Google’s replacement for Google Fit. Export steps CSV via Health Connect / bridge app, or trigger the 1-tap sync link from Tasker or MacroDroid.',
  },
  {
    id: 'apple_health',
    name: 'Apple Health',
    platform: 'iPhone / Apple Watch',
    badge: 'AH',
    color: '#f43f5e',
    formats: 'export.xml or iOS Shortcut',
    howTo: 'In Health app → Profile → Export All Health Data (upload export.xml), or use the 1-tap iOS Shortcut URL below to sync today’s steps daily.',
  },
  {
    id: 'samsung_health',
    name: 'Samsung Health',
    platform: 'Galaxy Phone / Watch',
    badge: 'SH',
    color: '#22c55e',
    formats: 'Step count CSV export',
    howTo: 'In Samsung Health → Settings → Download personal data, then pick the step_count or pedometer_day_summary CSV file.',
  },
  {
    id: 'fitbit',
    name: 'Fitbit',
    platform: 'Fitbit / Pixel Watch',
    badge: 'FB',
    color: '#00b0b9',
    formats: 'Steps CSV or JSON export',
    howTo: 'Export your activity history from Google Takeout (Fitbit) or your Fitbit account as CSV/JSON and import it here.',
  },
  {
    id: 'garmin',
    name: 'Garmin Connect',
    platform: 'Garmin Watch',
    badge: 'GC',
    color: '#007cc3',
    formats: 'Steps CSV or JSON export',
    howTo: 'Export daily steps from Garmin Connect web (Reports → Steps → Export CSV) and upload it directly here.',
  },
  {
    id: 'strava',
    name: 'Strava',
    platform: 'Walk & Run',
    badge: 'ST',
    color: '#fc4c02',
    formats: 'Activity CSV or JSON',
    howTo: 'Upload any activity CSV/JSON containing date and step count columns.',
  },
  {
    id: 'csv',
    name: 'CSV / JSON file',
    platform: 'Any app',
    badge: 'CSV',
    color: '#c98500',
    formats: 'date,steps[,distance,calories]',
    howTo: 'Import any simple CSV with columns like Date,Steps or JSON array [{ "date": "2026-12-29", "steps": 8500 }].',
  },
]

const MAX_IMPORT_BYTES = 40_000_000

export function ConnectedApps({ onImported }: { onImported?: () => void }) {
  const stepLogs = useLiveQuery(() => db.stepLogs.toArray(), []) ?? []
  const fileRef = useRef<HTMLInputElement>(null)
  const [apps, setApps] = useState<Partial<Record<ConnectedAppId, ConnectedAppMeta>>>(loadConnectedApps)
  const [selectedApp, setSelectedApp] = useState<ConnectedAppId>('google_fit')
  const [preview, setPreview] = useState<{ result: ActivityImportResult; appId: ConnectedAppId } | null>(null)
  const [strategy, setStrategy] = useState<'keep_higher' | 'replace'>('keep_higher')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [shortcutSource, setShortcutSource] = useState<'apple_health' | 'health_connect' | 'google_fit'>('health_connect')
  const [copied, setCopied] = useState(false)

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-thali-app.vercel.app'
  const syncTemplate = buildSyncUrlTemplate(origin, shortcutSource)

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
        `Synced ${savedDays} day${savedDays === 1 ? '' : 's'} from ${preview.result.sourceLabel}` +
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
    a.download = `thali-steps-${dateKey()}.csv`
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
              Google Fit’s REST API is closed to new apps and transitioning to Health Connect / Google Health. Browsers can’t read on-device Health Connect or Apple Health directly, so Thali gives you <strong className="text-zinc-200">3 private, working options</strong>: live phone step counting, direct file import (CSV/JSON/XML), and 1-tap sync links for Shortcuts &amp; Android automation.
            </p>
          </div>
        </div>
      </section>

      {preview && (
        <section role="region" aria-label="Import preview" className="card space-y-3 border border-accent/40">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-accent">Ready to import</h3>
            <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
              {preview.result.sourceLabel}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-raised p-2">
              <p className="text-zinc-500">Days</p>
              <p className="text-base font-bold tabular-nums">{preview.result.days.length}</p>
            </div>
            <div className="rounded-xl bg-raised p-2">
              <p className="text-zinc-500">Total steps</p>
              <p className="text-base font-bold tabular-nums">{preview.result.totalSteps.toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-xl bg-raised p-2">
              <p className="text-zinc-500">Avg / day</p>
              <p className="text-base font-bold tabular-nums">
                {Math.round(preview.result.totalSteps / Math.max(1, preview.result.days.length)).toLocaleString('en-IN')}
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

      {status && <p role="status" className="rounded-xl bg-accent/15 px-3 py-2 text-xs font-semibold text-accent">✓ {status}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-300">{error}</p>}

      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <Watch size={16} className="text-accent" /> Connected health apps
          </h2>
          <span className="text-[11px] text-zinc-500">100% on-device</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {APPS.map((app) => {
            const meta = apps[app.id]
            const isSelected = selectedApp === app.id
            return (
              <div
                key={app.id}
                className={`card flex flex-col gap-2 !p-3 transition-colors ${isSelected ? 'border-accent/50' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-xl text-xs font-extrabold text-white"
                    style={{ background: app.color }}
                    aria-hidden="true"
                  >
                    {app.badge}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{app.name}</p>
                    <p className="truncate text-[10px] text-zinc-500">{app.platform}</p>
                  </div>
                </div>
                {meta?.lastSyncedAt ? (
                  <p className="text-[10px] text-accent">
                    ● Synced {new Date(meta.lastSyncedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                    {meta.importedDays ? ` · ${meta.importedDays}d` : ''}
                  </p>
                ) : (
                  <p className="text-[10px] text-zinc-500">{app.formats}</p>
                )}
                <div className="mt-auto flex gap-1.5">
                  <button
                    type="button"
                    className="btn btn-ghost min-h-9 flex-1 !px-2 text-xs"
                    disabled={busy}
                    onClick={() => openPicker(app.id)}
                  >
                    <Upload size={13} /> Import
                  </button>
                  {meta?.lastSyncedAt && (
                    <button
                      type="button"
                      className="btn btn-ghost min-h-9 !px-2 text-[10px] text-zinc-400"
                      aria-label={`Disconnect ${app.name}`}
                      onClick={() => setApps(clearConnectedApp(app.id))}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <details className="card !p-3">
          <summary className="flex min-h-9 items-center gap-2 text-xs font-semibold">
            <HeartPulse size={15} className="text-accent" />
            How to export from {activeDef.name}
          </summary>
          <p className="mt-2 text-xs text-zinc-400">{activeDef.howTo}</p>
        </details>
      </section>

      <section className="card space-y-3">
        <div className="flex items-center gap-2">
          <Link2 size={18} className="text-accent" />
          <div>
            <h3 className="text-sm font-bold">1-Tap automatic sync link</h3>
            <p className="text-[11px] text-zinc-500">Works with iOS Shortcuts (Apple Health) &amp; Android Tasker / MacroDroid (Health Connect)</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Shortcut source app">
          {([
            ['health_connect', 'Health Connect'],
            ['apple_health', 'Apple Health'],
            ['google_fit', 'Google Fit'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={shortcutSource === id}
              className={`min-h-10 rounded-xl px-1 text-[11px] font-semibold ${shortcutSource === id ? 'bg-accent text-black' : 'bg-raised text-zinc-300'}`}
              onClick={() => setShortcutSource(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-line bg-black/50 p-2.5">
          <code className="min-w-0 flex-1 overflow-x-auto text-[11px] text-accent whitespace-nowrap">
            {syncTemplate}
          </code>
          <button
            type="button"
            className="btn btn-ghost min-h-9 shrink-0 !px-2.5 text-xs"
            onClick={copyTemplate}
          >
            {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
          </button>
        </div>

        <div className="space-y-1 text-[11px] text-zinc-400">
          <p className="flex items-start gap-1.5">
            <Smartphone size={13} className="mt-0.5 shrink-0 text-zinc-500" />
            <span><strong className="text-zinc-200">iOS Shortcuts:</strong> Find Health Samples (Steps, Today) → Sum → Open URL with the template above.</span>
          </p>
          <p className="flex items-start gap-1.5">
            <Activity size={13} className="mt-0.5 shrink-0 text-zinc-500" />
            <span><strong className="text-zinc-200">Android:</strong> Read today’s steps via Health Connect in MacroDroid/Tasker → Browse URL to open Thali and confirm in one tap.</span>
          </p>
        </div>
      </section>

      <section className="card space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Export your activity</h3>
            <p className="text-[11px] text-zinc-500">{stepLogs.length} step record{stepLogs.length === 1 ? '' : 's'} saved on this device</p>
          </div>
          <button type="button" className="btn btn-ghost text-xs" disabled={stepLogs.length === 0} onClick={downloadCsv}>
            <Download size={15} /> CSV
          </button>
        </div>
      </section>
    </div>
  )
}

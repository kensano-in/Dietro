import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Ruler, Trash2, TrendingDown, TrendingUp, X } from 'lucide-react'
import { db, uid, type BodyMeasurement } from '../lib/db.ts'
import { dateKey } from '../lib/date.ts'
import type { MeasureUnitPref, WeightUnitPref } from '../lib/workoutData.ts'
import { useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'

type NumericMeasureKey = Exclude<keyof BodyMeasurement, 'id' | 'date' | 'createdAt' | 'notes'>
type RangeKey = '1M' | '3M' | '6M' | '1Y' | 'All'

const RANGE_DAYS: Record<RangeKey, number | null> = {
  '1M': 30,
  '3M': 90,
  '6M': 180,
  '1Y': 365,
  All: null,
}

const MEASURE_FIELDS: { key: NumericMeasureKey; label: string; kind: 'weight' | 'pct' | 'len' }[] = [
  { key: 'weightKg', label: 'Body Weight', kind: 'weight' },
  { key: 'bodyFatPct', label: 'Body Fat', kind: 'pct' },
  { key: 'neckCm', label: 'Neck', kind: 'len' },
  { key: 'shouldersCm', label: 'Shoulders', kind: 'len' },
  { key: 'chestCm', label: 'Chest', kind: 'len' },
  { key: 'leftBicepCm', label: 'Left Bicep', kind: 'len' },
  { key: 'rightBicepCm', label: 'Right Bicep', kind: 'len' },
  { key: 'leftForearmCm', label: 'Left Forearm', kind: 'len' },
  { key: 'rightForearmCm', label: 'Right Forearm', kind: 'len' },
  { key: 'waistCm', label: 'Waist', kind: 'len' },
  { key: 'abdomenCm', label: 'Abdomen', kind: 'len' },
  { key: 'hipsCm', label: 'Hips', kind: 'len' },
  { key: 'leftThighCm', label: 'Left Thigh', kind: 'len' },
  { key: 'rightThighCm', label: 'Right Thigh', kind: 'len' },
  { key: 'leftCalfCm', label: 'Left Calf', kind: 'len' },
  { key: 'rightCalfCm', label: 'Right Calf', kind: 'len' },
]

const CM_PER_IN = 2.54
const LBS_PER_KG = 2.20462262

function toDisplay(val: number, kind: 'weight' | 'pct' | 'len', wUnit: WeightUnitPref, mUnit: MeasureUnitPref): number {
  if (kind === 'weight') return Math.round((wUnit === 'lbs' ? val * LBS_PER_KG : val) * 10) / 10
  if (kind === 'len') return Math.round((mUnit === 'in' ? val / CM_PER_IN : val) * 10) / 10
  return Math.round(val * 10) / 10
}

function fromDisplay(val: number, kind: 'weight' | 'pct' | 'len', wUnit: WeightUnitPref, mUnit: MeasureUnitPref): number {
  if (kind === 'weight') return wUnit === 'lbs' ? Math.round((val / LBS_PER_KG) * 100) / 100 : val
  if (kind === 'len') return mUnit === 'in' ? Math.round(val * CM_PER_IN * 100) / 100 : val
  return val
}

function unitSuffix(kind: 'weight' | 'pct' | 'len', wUnit: WeightUnitPref, mUnit: MeasureUnitPref): string {
  if (kind === 'weight') return wUnit
  if (kind === 'len') return mUnit
  return '%'
}

export function BodyMeasurementsSheet({
  weightUnit,
  onClose,
}: {
  weightUnit: WeightUnitPref
  onClose: () => void
}) {
  const rowsRaw = useLiveQuery(
    async () => (await db.bodyMeasurements.toArray()).sort((a, b) => a.date.localeCompare(b.date)),
    [],
  )
  const rows = useMemo(() => rowsRaw ?? [], [rowsRaw])
  const [nowTs] = useState(() => Date.now())
  const [mUnit, setMUnit] = useState<MeasureUnitPref>('cm')
  const [selectedKey, setSelectedKey] = useState<NumericMeasureKey>('waistCm')
  const [range, setRange] = useState<RangeKey>('3M')
  const [logging, setLogging] = useState(false)
  const [draftDate, setDraftDate] = useState(dateKey)
  const [draftValues, setDraftValues] = useState<Partial<Record<NumericMeasureKey, string>>>({})
  const [draftNotes, setDraftNotes] = useState('')
  const [undoRow, setUndoRow] = useState<BodyMeasurement | null>(null)
  useBodyScrollLock()
  useFocusRestore()
  useEscapeKey(() => {
    if (logging) setLogging(false)
    else onClose()
  })

  const selectedMeta = MEASURE_FIELDS.find((f) => f.key === selectedKey) ?? MEASURE_FIELDS[0]!

  const chartPoints = useMemo(() => {
    const days = RANGE_DAYS[range]
    const cutoff = days ? nowTs - days * 86_400_000 : 0
    return rows
      .filter((r) => typeof r[selectedKey] === 'number' && r.createdAt >= cutoff)
      .map((r) => ({
        date: r.date,
        value: toDisplay(r[selectedKey] as number, selectedMeta.kind, weightUnit, mUnit),
      }))
  }, [rows, selectedKey, selectedMeta.kind, weightUnit, mUnit, range, nowTs])

  const minVal = chartPoints.length > 0 ? Math.min(...chartPoints.map((p) => p.value)) : 0
  const maxVal = chartPoints.length > 0 ? Math.max(...chartPoints.map((p) => p.value)) : 1
  const span = Math.max(0.5, maxVal - minVal)

  const latestByKey = useMemo(() => {
    const map = new Map<NumericMeasureKey, { latest: number; delta: number | null; date: string }>()
    for (const field of MEASURE_FIELDS) {
      const entries = rows.filter((r) => typeof r[field.key] === 'number')
      if (entries.length === 0) continue
      const last = entries[entries.length - 1]!
      const prev = entries.length >= 2 ? entries[entries.length - 2]! : null
      const latestVal = toDisplay(last[field.key] as number, field.kind, weightUnit, mUnit)
      const prevVal = prev ? toDisplay(prev[field.key] as number, field.kind, weightUnit, mUnit) : null
      map.set(field.key, {
        latest: latestVal,
        delta: prevVal !== null ? Math.round((latestVal - prevVal) * 10) / 10 : null,
        date: last.date,
      })
    }
    return map
  }, [rows, weightUnit, mUnit])

  async function saveEntry(e: React.FormEvent) {
    e.preventDefault()
    const record: BodyMeasurement = {
      id: uid(),
      date: draftDate || dateKey(),
      createdAt: new Date(`${draftDate || dateKey()}T12:00:00`).getTime() || Date.now(),
      notes: draftNotes.trim() || undefined,
    }
    let hasAny = false
    for (const field of MEASURE_FIELDS) {
      const raw = draftValues[field.key]?.trim()
      if (!raw) continue
      const num = Number(raw)
      if (!Number.isFinite(num) || num <= 0) continue
      record[field.key] = fromDisplay(num, field.kind, weightUnit, mUnit)
      hasAny = true
    }
    if (!hasAny) return
    await db.bodyMeasurements.put(record)
    if (record.weightKg && record.weightKg >= 20) {
      await db.weights.put({ date: record.date, kg: record.weightKg })
    }
    setDraftValues({})
    setDraftNotes('')
    setLogging(false)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Body measurements" className="fixed inset-0 z-[65] flex flex-col bg-[var(--color-canvas)] text-white">
      <header className="mx-auto w-full max-w-md border-b border-line px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="flex min-h-10 items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ruler size={18} className="text-zinc-200" />
            <h2 className="text-lg font-bold">Measurements</h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-raised p-0.5 text-[11px] font-semibold">
              {(['cm', 'in'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setMUnit(u)}
                  className={`rounded-md px-2.5 py-1 ${mUnit === u ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400'}`}
                >
                  {u}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close measurements"
              className="grid size-9 place-items-center rounded-full text-zinc-300 hover:bg-raised"
            >
              <X size={20} />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto min-h-0 w-full max-w-md flex-1 space-y-4 overflow-y-auto px-4 pt-4 pb-28">
        {/* Selected Metric Trend Chart */}
        <div className="rounded-2xl border border-line bg-card p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-zinc-400">{selectedMeta.label}</p>
              <p className="mt-0.5 text-xl font-bold text-white tabular-nums">
                {latestByKey.has(selectedKey)
                  ? `${latestByKey.get(selectedKey)!.latest} ${unitSuffix(selectedMeta.kind, weightUnit, mUnit)}`
                  : '—'}
              </p>
            </div>
            <div className="flex gap-1 rounded-lg bg-card p-0.5 text-[11px] font-semibold">
              {(['1M', '3M', '6M', '1Y', 'All'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-md px-2 py-1 ${range === r ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'text-zinc-400'}`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {chartPoints.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">
              No entries yet for {selectedMeta.label.toLowerCase()}. Tap Log Entry below to start tracking.
            </div>
          ) : (
            <svg viewBox="0 0 280 110" className="w-full" aria-label={`${selectedMeta.label} trend`}>
              <line x1="12" y1="88" x2="268" y2="88" stroke="#27272a" strokeWidth="1" />
              <line x1="12" y1="48" x2="268" y2="48" stroke="#27272a" strokeDasharray="4 4" strokeWidth="1" />
              {chartPoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={chartPoints
                    .map((p, idx) => {
                      const x = 18 + (idx / Math.max(1, chartPoints.length - 1)) * 244
                      const y = 84 - ((p.value - minVal) / span) * 64
                      return `${x},${y}`
                    })
                    .join(' ')}
                />
              )}
              {chartPoints.map((p, idx) => {
                const x = chartPoints.length === 1 ? 140 : 18 + (idx / Math.max(1, chartPoints.length - 1)) * 244
                const y = 84 - ((p.value - minVal) / span) * 64
                return (
                  <g key={`${p.date}-${idx}`}>
                    <circle cx={x} cy={y} r="3.5" fill="var(--color-accent)" />
                    {(idx === 0 || idx === chartPoints.length - 1) && (
                      <text x={x} y="103" textAnchor="middle" fill="#a1a1aa" fontSize="9">
                        {p.date.slice(5)}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          )}
        </div>

        {/* All 16 Measurements Grid */}
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-zinc-400">All Body Sites</h3>
          <div className="grid grid-cols-2 gap-2.5">
            {MEASURE_FIELDS.map((field) => {
              const info = latestByKey.get(field.key)
              const active = selectedKey === field.key
              const suffix = unitSuffix(field.kind, weightUnit, mUnit)
              return (
                <button
                  key={field.key}
                  type="button"
                  onClick={() => setSelectedKey(field.key)}
                  className={`rounded-2xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-[var(--color-cta-bg)] bg-white/10'
                      : 'border-line bg-card hover:border-zinc-700'
                  }`}
                >
                  <p className="text-xs text-zinc-400">{field.label}</p>
                  <p className="mt-1 text-base font-bold text-white tabular-nums">
                    {info ? `${info.latest} ${suffix}` : '—'}
                  </p>
                  {info?.delta !== null && info?.delta !== undefined && (
                    <p
                      className={`mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                        info.delta === 0 ? 'text-zinc-500' : info.delta > 0 ? 'text-white' : 'text-zinc-300'
                      }`}
                    >
                      {info.delta > 0 ? <TrendingUp size={11} /> : info.delta < 0 ? <TrendingDown size={11} /> : null}
                      {info.delta > 0 ? '+' : ''}
                      {info.delta} {suffix}
                    </p>
                  )}
                </button>
              )
            })}
          </div>
        </section>

        {/* Recent History */}
        {rows.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-zinc-400">History ({rows.length})</h3>
            <div className="space-y-2">
              {[...rows].reverse().slice(0, 10).map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-card px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white tabular-nums">{row.date}</p>
                    <p className="truncate text-xs text-zinc-400 tabular-nums">
                      {MEASURE_FIELDS.filter((f) => typeof row[f.key] === 'number')
                        .slice(0, 4)
                        .map((f) => `${f.label}: ${toDisplay(row[f.key] as number, f.kind, weightUnit, mUnit)}${unitSuffix(f.kind, weightUnit, mUnit)}`)
                        .join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete entry from ${row.date}`}
                    onClick={() => {
                      setUndoRow(row)
                      void db.bodyMeasurements.delete(row.id)
                    }}
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
            {undoRow && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-raised px-3.5 py-2.5 text-xs text-zinc-200">
                <span>Removed {undoRow.date} entry</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    className="font-bold text-white underline underline-offset-2"
                    onClick={() => {
                      void db.bodyMeasurements.put(undoRow)
                      setUndoRow(null)
                    }}
                  >
                    Undo
                  </button>
                  <button type="button" aria-label="Dismiss" className="text-zinc-500 hover:text-zinc-300" onClick={() => setUndoRow(null)}>
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Sticky Log Entry CTA */}
      <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md bg-gradient-to-t from-[var(--color-canvas)] via-[var(--color-canvas)] to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => setLogging(true)}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)]"
        >
          <Plus size={18} /> Log Measurements
        </button>
      </div>

      {/* Log Measurement Modal */}
      {logging && (
        <div role="dialog" aria-modal="true" aria-label="Log body measurements" className="fixed inset-0 z-[75] flex items-end bg-black/75" onClick={() => setLogging(false)}>
          <form
            onSubmit={(e) => void saveEntry(e)}
            onClick={(e) => e.stopPropagation()}
            className="sheet-up mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-line bg-card pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3.5">
              <h3 className="text-base font-bold text-white">Log Body Measurements</h3>
              <button type="button" onClick={() => setLogging(false)} className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800">
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Date</span>
                <input type="date" value={draftDate} onChange={(e) => setDraftDate(e.target.value)} className="field" />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {MEASURE_FIELDS.map((field) => (
                  <label key={field.key} className="space-y-1">
                    <span className="text-[11px] text-zinc-400">
                      {field.label} ({unitSuffix(field.kind, weightUnit, mUnit)})
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      placeholder={latestByKey.has(field.key) ? String(latestByKey.get(field.key)!.latest) : '—'}
                      value={draftValues[field.key] ?? ''}
                      onChange={(e) => setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="field text-sm tabular-nums"
                    />
                  </label>
                ))}
              </div>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Notes (optional)</span>
                <input
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Morning fasted check-in…"
                  className="field text-sm"
                />
              </label>
            </div>
            <div className="shrink-0 border-t border-line px-5 pt-3">
              <button type="submit" className="min-h-12 w-full rounded-xl bg-[var(--color-cta-bg)] text-sm font-semibold text-[var(--color-cta-fg)]">
                Save Measurements
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

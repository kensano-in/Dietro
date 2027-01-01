import { useMemo, useState } from 'react'
import { Calculator, Check, Flame, Plus, X } from 'lucide-react'
import type { WeightUnitPref } from '../lib/workoutData.ts'
import { displayToKg } from '../lib/workoutMath.ts'
import { computePlateBreakdown, computeWarmupSets, type PlateItem } from '../lib/smartCoach.ts'
import { useBodyScrollLock, useEscapeKey, useSheetDrag } from './ui.tsx'

const BAR_PRESETS_KG = [20, 15, 10, 0]
const BAR_PRESETS_LBS = [45, 35, 25, 0]

interface PlatePaletteStyle {
  top: string
  mid: string
  bot: string
  rim: string
  ink: string
  widthWeight: number
}

function getPlateStyle(plate: PlateItem, unit: WeightUnitPref): PlatePaletteStyle {
  const c = plate.color.toLowerCase()
  const isHeavy = unit === 'lbs' ? plate.weight >= 35 : plate.weight >= 15
  const isMicro = unit === 'lbs' ? plate.weight <= 5 : plate.weight <= 2.5
  const widthWeight = isMicro ? 0.68 : isHeavy ? 1.0 : 0.86

  // Authentic IWF/IPF competition colors with metallic top/bottom bevel shading
  if (c === '#ef4444') {
    return { top: '#f87171', mid: '#dc2626', bot: '#991b1b', rim: '#7f1d1d', ink: '#ffffff', widthWeight }
  }
  if (c === '#2563eb' || c === '#3b82f6') {
    return { top: '#60a5fa', mid: '#2563eb', bot: '#1e3a8a', rim: '#172554', ink: '#ffffff', widthWeight }
  }
  if (c === '#eab308') {
    return { top: '#fde047', mid: '#eab308', bot: '#a16207', rim: '#713f12', ink: '#0f172a', widthWeight }
  }
  if (c === '#22c55e') {
    return { top: '#4ade80', mid: '#16a34a', bot: '#166534', rim: '#14532d', ink: '#ffffff', widthWeight }
  }
  if (c === '#f8fafc') {
    return { top: '#ffffff', mid: '#e2e8f0', bot: '#94a3b8', rim: '#64748b', ink: '#0f172a', widthWeight }
  }
  return { top: '#e2e8f0', mid: '#94a3b8', bot: '#475569', rim: '#334155', ink: '#0f172a', widthWeight }
}

function getStoredBarWeight(unit: WeightUnitPref): number {
  try {
    const raw = Number(localStorage.getItem('dietro_bar_weight_kg'))
    if (Number.isFinite(raw) && raw >= 0 && raw <= 40) {
      return unit === 'lbs' ? Math.round(raw * 2.20462) : raw
    }
  } catch {
    /* ignore */
  }
  return unit === 'lbs' ? 45 : 20
}

function SymmetricBarbell({
  plates,
  barWeight,
  unit,
  achievedTotal,
}: {
  plates: PlateItem[]
  barWeight: number
  unit: WeightUnitPref
  achievedTotal: number
}) {
  const flat = plates.flatMap((p) => Array.from({ length: p.count }, () => p))
  const perSideWeight = Math.max(0, Math.round(((achievedTotal - barWeight) / 2) * 100) / 100)

  // Symmetric SVG geometry scaled dynamically so even 8 plates/side fit cleanly
  const W = 380
  const H = 148
  const cy = H / 2
  const centerShaftHalf = barWeight === 0 ? 18 : 50
  const innerCollarW = 7
  const outerCollarW = flat.length > 0 ? 6 : 0
  const endCapW = 6
  const maxSleeveInner = W / 2 - centerShaftHalf - innerCollarW - outerCollarW - endCapW - 14

  const plateGap = flat.length >= 6 ? 1.5 : 2.2
  const rawWidths = flat.map((p) => getPlateStyle(p, unit).widthWeight * 16)
  const rawTotal = rawWidths.reduce((a, b) => a + b, 0) + Math.max(0, flat.length - 1) * plateGap
  const scale = rawTotal > maxSleeveInner && rawTotal > 0 ? maxSleeveInner / rawTotal : 1
  const widths = rawWidths.map((w) => Math.max(8, w * scale))

  const stackW = widths.reduce((a, b) => a + b, 0) + Math.max(0, flat.length - 1) * plateGap
  const sleeveExtra = flat.length === 0 ? 48 : 18
  const sleeveLen = stackW + outerCollarW + sleeveExtra

  const rightCollarX = W / 2 + centerShaftHalf
  const leftCollarX = W / 2 - centerShaftHalf - innerCollarW
  const rightSleeveStart = rightCollarX + innerCollarW
  const leftSleeveEnd = leftCollarX
  const leftSleeveStart = leftSleeveEnd - sleeveLen
  const rightSleeveEnd = rightSleeveStart + sleeveLen

  // Pure cumulative offsets symmetrically outward from both inner collars
  const offsets = flat.map((_, i) =>
    widths.slice(0, i).reduce((sum, w) => sum + w + plateGap, 0),
  )
  const rightPlates = flat.map((p, i) => {
    const w = widths[i]!
    const h = Math.round(42 + (p.heightPct / 100) * 74)
    const x = rightSleeveStart + 1.5 + offsets[i]!
    return { p, x, w, h, key: `r-${p.weight}-${i}` }
  })

  const leftPlates = flat.map((p, i) => {
    const w = widths[i]!
    const h = Math.round(42 + (p.heightPct / 100) * 74)
    const x = leftSleeveEnd - 1.5 - offsets[i]! - w
    return { p, x, w, h, key: `l-${p.weight}-${i}` }
  })

  const totalPlateSpan = flat.length > 0 ? stackW + 1.5 : 0
  const rightLockX = flat.length > 0 ? rightSleeveStart + totalPlateSpan + plateGap : null
  const leftLockX = flat.length > 0 ? leftSleeveEnd - totalPlateSpan - plateGap - outerCollarW : null

  return (
    <div className="rounded-2xl border border-line bg-raised/55 px-3 pt-4 pb-3.5">
      <div className="mb-1 flex items-baseline justify-between px-1 text-xs tabular-nums">
        <span className="text-zinc-400">
          {barWeight > 0 ? `${barWeight} ${unit} bar` : 'Plates only'}
          <span aria-hidden="true"> · </span>
          {perSideWeight > 0 ? `${perSideWeight} ${unit}/side` : 'empty'}
        </span>
        <span className="font-bold text-white">{achievedTotal} {unit}</span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          flat.length === 0
            ? `Empty ${barWeight} ${unit} barbell`
            : `Symmetric barbell loaded with ${perSideWeight} ${unit} per side totaling ${achievedTotal} ${unit}`
        }
        className="mx-auto block h-auto w-full max-w-[360px]"
      >
        <defs>
          <linearGradient id="bb-steel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="22%" stopColor="#cbd5e1" />
            <stop offset="52%" stopColor="#64748b" />
            <stop offset="82%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id="bb-sleeve" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="28%" stopColor="#94a3b8" />
            <stop offset="68%" stopColor="#475569" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <linearGradient id="bb-collar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="35%" stopColor="#94a3b8" />
            <stop offset="75%" stopColor="#475569" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <linearGradient id="bb-lock" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#52525b" />
            <stop offset="50%" stopColor="#27272a" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
          <pattern id="bb-knurl" width="3" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 0 L3 6 M3 0 L0 6" stroke="rgba(15,23,42,0.42)" strokeWidth="0.6" />
          </pattern>
        </defs>

        {/* Ground contact shadow for physical depth */}
        <ellipse cx={W / 2} cy={cy + 62} rx={flat.length > 0 ? 142 : 106} ry="3.5" fill="rgba(0,0,0,0.22)" />

        {/* Left & Right Loading Sleeves */}
        <rect x={leftSleeveStart} y={cy - 7} width={sleeveLen} height={14} rx="2" fill="url(#bb-sleeve)" />
        <rect x={rightSleeveStart} y={cy - 7} width={sleeveLen} height={14} rx="2" fill="url(#bb-sleeve)" />

        {/* Rounded Sleeve End-Caps */}
        <rect x={leftSleeveStart - endCapW + 1} y={cy - 8.5} width={endCapW} height={17} rx="3" fill="url(#bb-collar)" />
        <rect x={rightSleeveEnd - 1} y={cy - 8.5} width={endCapW} height={17} rx="3" fill="url(#bb-collar)" />

        {/* Center Brushed Steel Shaft */}
        <rect x={leftCollarX + innerCollarW - 1} y={cy - 4.5} width={centerShaftHalf * 2 + 2} height={9} fill="url(#bb-steel)" />

        {/* Subtle Center & Shoulder Knurl Grip Bands */}
        {barWeight > 0 && (
          <>
            <rect x={W / 2 - 14} y={cy - 4.5} width={28} height={9} fill="url(#bb-knurl)" />
            <rect x={W / 2 - centerShaftHalf + 8} y={cy - 4.5} width={18} height={9} fill="url(#bb-knurl)" />
            <rect x={W / 2 + centerShaftHalf - 26} y={cy - 4.5} width={18} height={9} fill="url(#bb-knurl)" />
          </>
        )}

        {/* Machined Flanged Inner Collars */}
        <rect x={leftCollarX} y={cy - 18} width={innerCollarW} height={36} rx="2" fill="url(#bb-collar)" stroke="rgba(15,23,42,0.45)" strokeWidth="0.6" />
        <rect x={rightCollarX} y={cy - 18} width={innerCollarW} height={36} rx="2" fill="url(#bb-collar)" stroke="rgba(15,23,42,0.45)" strokeWidth="0.6" />

        {/* Both Sides Mirrored Competition Plates */}
        {[...leftPlates, ...rightPlates].map(({ p, x, w, h, key }) => {
          const st = getPlateStyle(p, unit)
          const gradId = `plate-${key}`
          const y = cy - h / 2
          const label = String(p.weight)
          const fontSize = w >= 14 ? (label.length >= 3 ? 7.5 : 8.5) : w >= 11 ? 6.8 : 5.8
          return (
            <g key={key}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={st.top} />
                  <stop offset="16%" stopColor={st.mid} />
                  <stop offset="82%" stopColor={st.mid} />
                  <stop offset="100%" stopColor={st.bot} />
                </linearGradient>
              </defs>
              {/* Beveled Plate Body */}
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx="3.2"
                fill={`url(#${gradId})`}
                stroke={st.rim}
                strokeWidth="0.7"
              />
              {/* Calibrated Inner Lip Highlight */}
              <rect
                x={x + 1.2}
                y={y + 2}
                width={Math.max(1, w - 2.4)}
                height={3}
                rx="1.2"
                fill="rgba(255,255,255,0.28)"
              />
              {/* Plate Weight Stamp */}
              <text
                x={x + w / 2}
                y={cy + 0.5}
                textAnchor="middle"
                dominantBaseline="central"
                fill={st.ink}
                fontSize={fontSize}
                fontWeight="800"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {label}
              </text>
            </g>
          )
        })}

        {/* Outer Locking Snap-Collars */}
        {leftLockX !== null && (
          <g>
            <rect x={leftLockX} y={cy - 12} width={outerCollarW} height={24} rx="1.8" fill="url(#bb-lock)" />
            <rect x={leftLockX + 1.5} y={cy - 16} width={2.2} height={4.5} rx="1" fill="#71717a" />
          </g>
        )}
        {rightLockX !== null && (
          <g>
            <rect x={rightLockX} y={cy - 12} width={outerCollarW} height={24} rx="1.8" fill="url(#bb-lock)" />
            <rect x={rightLockX + outerCollarW - 3.7} y={cy - 16} width={2.2} height={4.5} rx="1" fill="#71717a" />
          </g>
        )}
      </svg>

      {flat.length === 0 && (
        <p className="mt-1 text-center text-xs text-zinc-400">
          {barWeight > 0 ? `Load just the ${barWeight} ${unit} bar` : 'Enter a weight above 0 to see plates'}
        </p>
      )}
    </div>
  )
}

export function WarmupPlateCalculator({
  unit,
  initialWeightDisplay,
  initialBarWeightDisplay,
  exerciseName,
  onBarWeightChange,
  onApplyWorkingWeight,
  onInsertWarmups,
  onApplyBoth,
  onClose,
}: {
  unit: WeightUnitPref
  initialWeightDisplay?: number
  initialBarWeightDisplay?: number
  exerciseName?: string
  onBarWeightChange?: (barWeightKg: number) => void
  onApplyWorkingWeight?: (workingWeightKg: number, barWeightKg: number) => void
  onInsertWarmups?: (sets: { weightKg: number; reps: number }[]) => void
  onApplyBoth?: (workingWeightKg: number, barWeightKg: number, warmups: { weightKg: number; reps: number }[]) => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'warmup' | 'plates'>(onInsertWarmups || onApplyBoth ? 'warmup' : 'plates')
  const [barWeight, setBarWeight] = useState<number>(() =>
    initialBarWeightDisplay !== undefined ? initialBarWeightDisplay : getStoredBarWeight(unit),
  )
  const [targetWeight, setTargetWeight] = useState<string>(() => {
    const start = initialWeightDisplay && initialWeightDisplay > 0 ? initialWeightDisplay : unit === 'lbs' ? 135 : 60
    return String(start)
  })
  useBodyScrollLock()
  useEscapeKey(onClose)
  const { dragY, dragging, dragHandlers } = useSheetDrag(onClose)

  const barPresets = unit === 'lbs' ? BAR_PRESETS_LBS : BAR_PRESETS_KG
  const targetNum = Math.max(0, Number(targetWeight) || 0)
  const targetKg = displayToKg(targetNum, unit)
  const barKg = displayToKg(barWeight, unit)

  const breakdown = useMemo(
    () => computePlateBreakdown(targetNum, barWeight, unit),
    [targetNum, barWeight, unit],
  )
  const warmupPlan = useMemo(
    () => computeWarmupSets(targetNum, barWeight, unit),
    [targetNum, barWeight, unit],
  )

  function selectBar(val: number) {
    setBarWeight(val)
    const kgVal = unit === 'lbs' ? Math.round((val / 2.20462262) * 10) / 10 : val
    try {
      localStorage.setItem('dietro_bar_weight_kg', String(kgVal))
    } catch {
      /* ignore */
    }
    onBarWeightChange?.(kgVal)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Warm-up and Plate Calculator"
      className="fixed inset-0 z-[75] flex touch-none items-end overscroll-none bg-black/80"
      style={{
        opacity: dragY > 0 ? Math.max(0.35, 1 - dragY / 420) : undefined,
      }}
      onClick={onClose}
    >
      <div
        className="sheet-up opaque-sheet mx-auto flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl border-t pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white"
        style={{
          animation: dragging || dragY > 0 ? 'none' : undefined,
          transform: dragY > 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pb-2">
          <div
            {...dragHandlers}
            className="cursor-grab touch-none pt-3 pb-1 select-none active:cursor-grabbing"
          >
            <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-zinc-500/60" />
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">Warm-up &amp; Plate Calculator</h3>
                {exerciseName && <p className="truncate text-xs text-zinc-400">{exerciseName}</p>}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onClose()
                }}
                aria-label="Close calculator"
                className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-raised hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl border border-line bg-raised p-1">
            <button
              type="button"
              onClick={() => setTab('warmup')}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === 'warmup'
                  ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Flame size={14} /> Warm-up Sets
            </button>
            <button
              type="button"
              onClick={() => setTab('plates')}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === 'plates'
                  ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Calculator size={14} /> Plate Loader
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 touch-pan-y space-y-4 overflow-y-auto overscroll-contain px-5 pt-2 pb-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-zinc-400">
                {tab === 'warmup' ? `Working Weight (${unit})` : `Target Weight (${unit})`}
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={targetWeight}
                onChange={(e) => setTargetWeight(e.target.value)}
                className="field text-center text-base font-bold tabular-nums"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-zinc-400">Bar Weight ({unit})</span>
              <div className="grid grid-cols-4 gap-1">
                {barPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => selectBar(preset)}
                    className={`min-h-11 rounded-xl text-xs font-bold tabular-nums transition-colors ${
                      barWeight === preset
                        ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                        : 'border border-line bg-raised text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    {preset === 0 ? 'None' : preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {tab === 'plates' ? (
            <div className="space-y-3">
              <SymmetricBarbell
                plates={breakdown.platesPerSide}
                barWeight={barWeight}
                unit={unit}
                achievedTotal={breakdown.achievedTotal}
              />

              <div className="space-y-2 border-t border-line pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-zinc-300">Plates per side</span>
                  <span className="text-xs text-zinc-400 tabular-nums">
                    Mirror on both ends
                  </span>
                </div>

                {breakdown.platesPerSide.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    {barWeight > 0 ? `No plates needed — use just the ${barWeight} ${unit} bar.` : 'Enter a weight above 0.'}
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {breakdown.platesPerSide.map((p) => {
                      const st = getPlateStyle(p, unit)
                      return (
                        <div key={p.weight} className="flex items-center justify-between py-2 text-sm tabular-nums">
                          <div className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className="size-3.5 rounded-full border"
                              style={{ backgroundColor: st.mid, borderColor: st.rim }}
                            />
                            <span className="font-semibold text-white">{p.weight} {unit} plate</span>
                          </div>
                          <span className="text-xs font-bold text-zinc-300">
                            {p.count} per side
                            <span className="font-normal text-zinc-500"> · {p.count * 2} total</span>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}

                {breakdown.remainderPerSide > 0 && (
                  <p className="pt-1 text-xs text-amber-400">
                    Nearest loadable weight is {breakdown.achievedTotal} {unit} ({breakdown.remainderPerSide} {unit}/side short).
                  </p>
                )}
              </div>

              {onApplyWorkingWeight && targetNum > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyWorkingWeight(targetKg, barKg)
                    onClose()
                  }}
                  className="btn btn-primary w-full !min-h-12"
                >
                  <Check size={16} strokeWidth={2.5} /> Apply {breakdown.achievedTotal > 0 ? breakdown.achievedTotal : targetNum} {unit} to Working Sets
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="divide-y divide-line rounded-2xl border border-line bg-raised/45">
                {warmupPlan.map((step, i) => (
                  <div key={step.label} className="flex items-center gap-3 px-4 py-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-xs font-bold text-amber-400">
                      W{i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white tabular-nums">
                        {step.weightDisplay} {unit} × {step.reps} reps
                      </p>
                      <p className="truncate text-[11px] text-zinc-400 tabular-nums">
                        {step.pct === 0 ? `${step.label} (bar only)` : `${step.pct}% of working weight`}
                        {step.platesPerSide.length > 0
                          ? ` · ${step.platesPerSide.map((p) => `${p.count}×${p.weight}`).join(' + ')}/side`
                          : ''}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="flex items-center gap-3 bg-white/[0.06] px-4 py-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--color-cta-bg)] text-xs font-bold text-[var(--color-cta-fg)]">
                    1
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white tabular-nums">
                      {targetNum} {unit} — Working Sets
                    </p>
                    <p className="text-[11px] text-zinc-300">Rest 2–3 min before your first heavy set</p>
                  </div>
                </div>
              </div>

              {onApplyBoth && targetNum > 0 && warmupPlan.length > 0 ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyBoth(
                        targetKg,
                        barKg,
                        warmupPlan.map((w) => ({ weightKg: w.weightKg, reps: w.reps })),
                      )
                      onClose()
                    }}
                    className="btn btn-primary w-full !min-h-12"
                  >
                    <Plus size={16} /> Apply {targetNum} {unit} + {warmupPlan.length} Warm-ups
                  </button>
                  {onInsertWarmups && (
                    <button
                      type="button"
                      onClick={() => {
                        onInsertWarmups(warmupPlan.map((w) => ({ weightKg: w.weightKg, reps: w.reps })))
                        onClose()
                      }}
                      className="btn btn-ghost w-full !min-h-10 text-xs"
                    >
                      Insert warm-up sets only
                    </button>
                  )}
                </div>
              ) : (
                onInsertWarmups &&
                warmupPlan.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onInsertWarmups(warmupPlan.map((w) => ({ weightKg: w.weightKg, reps: w.reps })))
                      onClose()
                    }}
                    className="btn btn-primary w-full !min-h-12"
                  >
                    <Plus size={16} /> Insert {warmupPlan.length} Warm-up Sets
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

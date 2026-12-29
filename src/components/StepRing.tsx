import type { CSSProperties, ReactNode } from 'react'

export function StepRing({
  value,
  max,
  label,
  valueText,
  size = '13rem',
  thickness = '12px',
  children,
}: {
  value: number
  max: number
  label: string
  valueText: string
  size?: string
  thickness?: string
  children: ReactNode
}) {
  const safeMax = Math.max(1, max)
  const pct = Math.min(100, Math.max(0, (value / safeMax) * 100))
  const style = {
    '--ring-value': pct,
    '--size': size,
    '--thickness': thickness,
  } as CSSProperties

  return (
    <div className="progress-ring-wrapper mx-auto w-fit">
      <progress
        className="progress-ring"
        value={Math.min(safeMax, Math.max(0, Math.round(value)))}
        max={safeMax}
        aria-label={label}
        aria-valuetext={valueText}
        style={style}
      />
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

import type { ReactNode } from 'react'

export function StepRing({
  value,
  max,
  label,
  valueText,
  size = '13rem',
  thickness = 10,
  children,
}: {
  value: number
  max: number
  label: string
  valueText: string
  size?: string
  thickness?: number
  children: ReactNode
}) {
  const safeMax = Math.max(1, max)
  const safeVal = Math.min(safeMax, Math.max(0, value))
  const pct = safeVal / safeMax
  const radius = 100 - thickness
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - pct)

  return (
    <div
      className="relative mx-auto grid place-items-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.round(safeVal)}
      aria-valuetext={valueText}
    >
      <svg
        viewBox="0 0 200 200"
        className="size-full -rotate-90 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="100"
          cy="100"
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth={thickness}
        />
        {pct > 0 && (
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="var(--color-accent, #22c55e)"
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
          />
        )}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center px-4 text-center" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

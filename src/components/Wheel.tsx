import { useEffect, useRef } from 'react'

/** Tactile scroll-drum picker with fade mask and subtle native-style selection band. */
export function Wheel({
  label,
  value,
  options,
  onChange,
  format,
}: {
  label: string
  value: number
  options: number[]
  onChange: (v: number) => void
  format?: (v: number) => string
}) {
  const box = useRef<HTMLDivElement>(null)
  const itemH = 44

  useEffect(() => {
    const idx = Math.max(0, options.indexOf(value))
    box.current?.scrollTo({ top: idx * itemH })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-w-0 flex-1 text-center">
      <p className="mb-2 text-xs font-medium text-zinc-400">{label}</p>
      <div className="relative mx-auto overflow-hidden rounded-2xl border border-line bg-card/75">
        {/* Subtle centered selection band (replaces harsh neon oval) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-[88px] h-11 rounded-xl border-y border-[var(--color-cta-bg)]/35 bg-raised/70"
        />
        <div
          ref={box}
          role="listbox"
          aria-label={label}
          className="relative h-[220px] snap-y snap-mandatory overflow-y-auto py-[88px] [mask-image:linear-gradient(to_bottom,transparent,black_24%,black_76%,transparent)] [scrollbar-width:none] [-webkit-mask-image:linear-gradient(to_bottom,transparent,black_24%,black_76%,transparent)]"
          onScroll={(e) => {
            const idx = Math.round(e.currentTarget.scrollTop / itemH)
            const next = options[idx]
            if (next !== undefined && next !== value) {
              navigator.vibrate?.(5)
              onChange(next)
            }
          }}
        >
          {options.map((o, i) => {
            const selected = o === value
            const distance = Math.abs(options.indexOf(value) - i)
            return (
              <button
                key={o}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  box.current?.scrollTo({ top: i * itemH, behavior: 'smooth' })
                  if (!selected) onChange(o)
                }}
                className={`block h-11 w-full snap-center transition-all duration-150 tabular-nums ${
                  selected
                    ? 'scale-105 text-[1.45rem] font-bold text-white'
                    : distance === 1
                      ? 'text-base font-medium text-zinc-400'
                      : 'text-sm font-normal text-zinc-600'
                }`}
              >
                {format ? format(o) : o}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

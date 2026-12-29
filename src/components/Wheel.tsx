import { useEffect, useRef } from 'react'

/** Scroll-drum picker: the value in the middle band is selected. */
export function Wheel({ label, value, options, onChange }: {
  label: string; value: number; options: number[]; onChange: (v: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo({ top: Math.max(0, options.indexOf(value)) * 44 }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex-1 text-center">
      <p className="mb-1 text-xs text-zinc-500">{label}</p>
      <div className="relative">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[88px] h-11 rounded-full border border-accent bg-accent/10" />
        <div ref={box} role="listbox" aria-label={label} className="h-[220px] snap-y snap-mandatory overflow-y-auto py-[88px] [scrollbar-width:none]"
          onScroll={(e) => {
            const next = options[Math.round(e.currentTarget.scrollTop / 44)]
            if (next !== undefined && next !== value) { navigator.vibrate?.(5); onChange(next) }
          }}>
          {options.map((o, i) => (
            <button key={o} type="button" role="option" aria-selected={o === value} onClick={() => box.current?.scrollTo({ top: i * 44, behavior: 'smooth' })}
              className={`block h-11 w-full snap-center tabular-nums ${o === value ? 'text-2xl font-bold' : 'text-lg text-zinc-600'}`}>{o}</button>
          ))}
        </div>
      </div>
    </div>
  )
}

export const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

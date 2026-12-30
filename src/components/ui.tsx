import { useId, useState, type ReactNode } from 'react'
import { Clock, X } from 'lucide-react'
import { formatTime12h } from '../lib/app.ts'

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-2xl bg-card p-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`min-h-10 min-w-0 flex-1 whitespace-nowrap rounded-xl px-1 text-sm font-semibold transition-colors ${value === o.id ? 'bg-raised text-white' : 'text-zinc-500'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-zinc-400">{label}</span>
      {children}
    </label>
  )
}

/** Keeps the typed text locally so a half-typed or empty value never wipes the stored number. */
export function NumberInput({ value, onChange, label, className = 'field', step = 'any' }: {
  value: number; onChange: (n: number) => void; label: string; className?: string; step?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input type="number" inputMode="decimal" min="0" step={step} aria-label={label} className={className}
      value={draft ?? (Number.isFinite(value) ? String(value) : '')}
      onFocus={(e) => e.target.select()}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value !== '' && Number.isFinite(n)) onChange(n)
      }} />
  )
}

/** Accessible OLED-dark toggle switch replacing raw native checkboxes. */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40 ${
        checked ? 'border-emerald-500 bg-emerald-500' : 'border-zinc-700 bg-zinc-800'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

/** Custom dark time pill backed by a native time input so AM/PM never clips on narrow phones. */
export function TimePill({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (next: string) => void
  label: string
}) {
  return (
    <div className="relative inline-flex min-h-10 min-w-[106px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-700/70 bg-zinc-900 px-3 text-xs font-semibold text-zinc-100 tabular-nums transition-colors focus-within:border-emerald-500 hover:bg-zinc-800">
      <span className="whitespace-nowrap">{formatTime12h(value)}</span>
      <Clock size={13} className="shrink-0 text-zinc-400" aria-hidden="true" />
      <input
        type="time"
        aria-label={label}
        value={value}
        onChange={(e) => { if (e.target.value) onChange(e.target.value) }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </div>
  )
}

export function Sheet({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode
}) {
  const id = useId()
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={id} className="fixed inset-0 z-50 bg-black/70">
      <div className="sheet-up mx-auto flex h-[calc(100dvh-1.5rem)] max-w-md translate-y-6 flex-col rounded-t-3xl border-t border-line bg-black">
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-raised" />
        <header className="flex items-center gap-2 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
          <h2 id={id} className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={22} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && (
          <footer className="border-t border-line bg-black px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>
        )}
      </div>
    </div>
  )
}

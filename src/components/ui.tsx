import { useId, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-2xl bg-card p-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`min-h-10 min-w-0 flex-1 rounded-xl px-1 text-sm font-semibold ${value === o.id ? 'bg-raised text-white' : 'text-zinc-500'}`}>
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

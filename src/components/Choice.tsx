export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { id: T; label: string; hint?: string }[]; onChange: (v: T) => void
}) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-xs text-zinc-400">{label}</legend>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`block min-h-11 w-full rounded-xl bg-raised px-3 py-2 text-left text-sm ${value === o.id ? 'ring-2 ring-[var(--color-cta-bg)]' : ''}`}>
          <span className="font-semibold">{o.label}</span>
          {o.hint && <span className="block text-xs text-zinc-500">{o.hint}</span>}
        </button>
      ))}
    </fieldset>
  )
}

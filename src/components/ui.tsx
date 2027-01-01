import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Clock, X } from 'lucide-react'
import { formatTime12h } from '../lib/app.ts'

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void
}) {
  const dense = options.length > 4
  return (
    <div role="group" aria-label={label} className={`surface flex gap-1 rounded-2xl border border-line bg-card p-1 ${dense ? 'overflow-x-auto' : ''}`}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`icon-spring min-h-10 min-w-0 flex-1 whitespace-nowrap rounded-xl font-semibold transition-colors duration-150 ${
            dense ? 'px-2 text-xs' : 'px-1.5 text-sm'
          } ${
            value === o.id
              ? 'surface-raised bg-raised text-white shadow-[0_2px_10px_rgba(0,0,0,0.28)]'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}>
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
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-180 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-cta-bg)] disabled:opacity-40 ${
        checked ? 'border-[var(--color-cta-bg)] bg-[var(--color-cta-bg)]' : 'border-zinc-600/80 bg-zinc-800'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-4 rounded-full shadow-sm transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          checked ? 'translate-x-6 bg-[var(--color-cta-fg)]' : 'translate-x-1 bg-zinc-200'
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
    <div className="relative inline-flex min-h-10 min-w-[106px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-raised px-3 text-xs font-semibold text-zinc-100 tabular-nums transition-colors focus-within:border-[var(--color-cta-bg)] hover:bg-zinc-800">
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

let scrollLockCount = 0
let savedScrollStyles: {
  htmlOverflow: string
  bodyOverflow: string
  htmlOverscroll: string
  bodyOverscroll: string
} | null = null

/** Prevents background page scrolling while one or more modal sheets are mounted. */
export function useBodyScrollLock() {
  useEffect(() => {
    if (scrollLockCount === 0) {
      savedScrollStyles = {
        htmlOverflow: document.documentElement.style.overflow,
        bodyOverflow: document.body.style.overflow,
        htmlOverscroll: document.documentElement.style.overscrollBehavior,
        bodyOverscroll: document.body.style.overscrollBehavior,
      }
      document.documentElement.style.overflow = 'hidden'
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overscrollBehavior = 'none'
      document.body.style.overscrollBehavior = 'none'
    }
    scrollLockCount += 1
    return () => {
      scrollLockCount = Math.max(0, scrollLockCount - 1)
      if (scrollLockCount === 0 && savedScrollStyles) {
        document.documentElement.style.overflow = savedScrollStyles.htmlOverflow
        document.body.style.overflow = savedScrollStyles.bodyOverflow
        document.documentElement.style.overscrollBehavior = savedScrollStyles.htmlOverscroll
        document.body.style.overscrollBehavior = savedScrollStyles.bodyOverscroll
        savedScrollStyles = null
      }
    }
  }, [])
}

/** Closes the active dialog when the user presses Escape. */
export function useEscapeKey(onClose: () => void) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

/** Restores keyboard focus to the trigger element when a modal/sheet unmounts. */
export function useFocusRestore() {
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => {
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true })
      }
    }
  }, [])
}

/** Pointer-based vertical swipe-down gesture for bottom-sheet handles and headers. */
export function useSheetDrag(onClose: () => void) {
  const [drag, setDrag] = useState({ y: 0, dragging: false })
  const stateRef = useRef({ active: false, pointerId: -1, startY: 0, startTime: 0 })

  const handlePointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, input, select, textarea')) return
    stateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: performance.now(),
    }
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* ignore synthetic events */ }
    setDrag({ y: 0, dragging: true })
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!stateRef.current.active || stateRef.current.pointerId !== e.pointerId) return
    const dy = Math.max(0, e.clientY - stateRef.current.startY)
    setDrag({ y: dy, dragging: true })
  }

  const finishDrag = (e: ReactPointerEvent<HTMLElement>, allowClose: boolean) => {
    if (!stateRef.current.active || stateRef.current.pointerId !== e.pointerId) return
    const dy = Math.max(0, e.clientY - stateRef.current.startY)
    const dt = Math.max(1, performance.now() - stateRef.current.startTime)
    stateRef.current.active = false
    stateRef.current.pointerId = -1
    try { e.currentTarget.releasePointerCapture?.(e.pointerId) } catch { /* ignore */ }
    if (allowClose && (dy > 80 || (dy > 32 && dy / dt > 0.45))) {
      onClose()
      return
    }
    setDrag({ y: 0, dragging: false })
  }

  return {
    dragY: drag.y,
    dragging: drag.dragging,
    dragHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finishDrag(e, true),
      onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finishDrag(e, false),
    },
  }
}

export function Sheet({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode
}) {
  const id = useId()
  useBodyScrollLock()
  useEscapeKey(onClose)
  useFocusRestore()
  const { dragY, dragging, dragHandlers } = useSheetDrag(onClose)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={id}
      className="fade-in fixed inset-0 z-50 flex touch-none items-end overscroll-none bg-black/80"
      style={{
        opacity: dragY > 0 ? Math.max(0.35, 1 - dragY / 420) : undefined,
      }}
      onClick={onClose}
    >
      <div
        className="sheet-up opaque-sheet mx-auto flex h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col rounded-t-3xl border-t border-line"
        style={{
          animation: dragging || dragY > 0 ? 'none' : undefined,
          transform: dragY > 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...dragHandlers}
          className="flex shrink-0 cursor-grab touch-none flex-col select-none active:cursor-grabbing"
        >
          <div aria-hidden="true" className="flex justify-center pt-3 pb-1.5">
            <span className="h-1.5 w-11 rounded-full bg-zinc-500/60" />
          </div>
          <header className="flex items-center gap-2 px-4 pt-0.5 pb-2">
            <h2 id={id} className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h2>
            <button
              type="button"
              className="icon-btn relative z-10"
              aria-label="Close"
              onClick={(e) => {
                e.stopPropagation()
                onClose()
              }}
            >
              <X size={22} />
            </button>
          </header>
        </div>
        <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && (
          <footer className="shrink-0 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>
        )}
      </div>
    </div>
  )
}

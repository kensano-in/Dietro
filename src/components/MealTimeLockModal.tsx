import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Cookie, Flame, Heart, Lock, Moon, Sun, Sunrise, X } from 'lucide-react'
import type { Meal } from '../../shared/schema.ts'
import type { MealTimePrompt } from '../lib/mealTime.ts'
import { useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'

const MEAL_ICON: Record<Meal, { Icon: typeof Sunrise; tint: string }> = {
  breakfast: { Icon: Sunrise, tint: 'bg-amber-500/15 text-amber-300' },
  lunch: { Icon: Sun, tint: 'bg-raised text-zinc-200' },
  dinner: { Icon: Moon, tint: 'bg-raised text-zinc-200' },
  snacks: { Icon: Cookie, tint: 'bg-raised text-zinc-200' },
  late_night: { Icon: Flame, tint: 'bg-amber-500/15 text-amber-300' },
}

export function MealTimeLockModal({
  prompt,
  onAllowOnce,
  onSwitchMeal,
  onClose,
}: {
  prompt: MealTimePrompt
  onAllowOnce: () => void
  onSwitchMeal: (meal: Meal | null) => void
  onClose: () => void
}) {
  useBodyScrollLock()
  useFocusRestore()
  useEscapeKey(onClose)

  const { Icon: MealIcon, tint } = MEAL_ICON[prompt.meal]
  const isWarning = Boolean(prompt.isWarning)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="meal-lock-title"
      className="fade-in fixed inset-0 z-[70] flex touch-none items-center justify-center overscroll-none bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        className={`sheet-up opaque-sheet relative w-full max-w-sm rounded-3xl border p-5 text-white ${
          isWarning ? 'border-amber-500/40' : 'border-line'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="icon-btn absolute top-3 right-3 !size-10"
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-3 pr-10">
          <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-raised">
            <span className={`grid size-9 place-items-center rounded-xl ${tint}`}>
              <MealIcon size={20} />
            </span>
            <span
              aria-hidden="true"
              className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border border-line bg-card text-amber-400"
            >
              {isWarning ? <AlertTriangle size={10} strokeWidth={2.5} /> : <Lock size={10} strokeWidth={2.5} />}
            </span>
          </span>
          <div className="min-w-0">
            <h2 id="meal-lock-title" className="text-base leading-snug font-bold text-white">
              {prompt.title}
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-400 tabular-nums">
              <Clock size={12} className="shrink-0" />
              <span>Now {prompt.clockLabel} · {prompt.rangeLabel}</span>
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 text-sm leading-relaxed">
          <p className="font-semibold text-white">{prompt.headline}</p>
          <p className="text-zinc-300">{prompt.question}</p>
        </div>

        <div
          className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 ${
            isWarning ? 'border-amber-500/30 bg-amber-500/10' : 'border-line bg-raised'
          }`}
        >
          {isWarning ? (
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-300" />
          ) : (
            <Heart size={15} className="mt-0.5 shrink-0 text-zinc-200" />
          )}
          <p className={`text-xs leading-relaxed ${isWarning ? 'text-amber-100' : 'text-zinc-200'}`}>
            {prompt.healthTip}
          </p>
        </div>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            className="btn btn-primary w-full !min-h-12 flex-col gap-0.5 py-2"
            onClick={() => onSwitchMeal(prompt.suggestedMeal)}
          >
            <span className="flex items-center gap-1.5 text-sm font-bold">
              <span>{prompt.switchLabel}</span>
              {prompt.suggestedMeal && <ArrowRight size={15} />}
            </span>
            <span className="text-[11px] font-medium opacity-80">{prompt.switchHint}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost w-full !min-h-11 text-xs"
            onClick={onAllowOnce}
          >
            <CheckCircle2 size={15} className="shrink-0 text-zinc-200" />
            <span>{prompt.yesLabel}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

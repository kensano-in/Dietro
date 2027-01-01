import { useEffect, useState } from 'react'
import { Download, Share2, X } from 'lucide-react'
import type { WeightUnitPref, WorkoutSession } from '../lib/workoutData.ts'
import {
  renderWorkoutShareCard,
  shareOrDownloadBlob,
  workoutShareFilename,
  type PosterDetail,
  type PosterFormat,
  type PosterTheme,
} from '../lib/shareCard.ts'
import type { SessionSummaryInsights } from '../lib/workoutSummaryInsights.ts'
import { useBodyScrollLock, useEscapeKey } from './ui.tsx'

export function SharePosterModal({
  session,
  unit,
  muscles,
  insights,
  onClose,
}: {
  session: WorkoutSession
  unit: WeightUnitPref
  muscles: string[]
  insights: SessionSummaryInsights
  onClose: () => void
}) {
  const [format, setFormat] = useState<PosterFormat>('post')
  const [theme, setTheme] = useState<PosterTheme>('dark')
  const [detail, setDetail] = useState<PosterDetail>('simple')
  const optionKey = `${session.id}:${unit}:${format}:${theme}:${detail}`
  const [rendered, setRendered] = useState<{ key: string; url: string | null; blob: Blob | null } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const previewUrl = rendered?.url ?? null
  const blob = rendered?.blob ?? null
  const busy = rendered?.key !== optionKey

  useBodyScrollLock()
  useEscapeKey(onClose)

  useEffect(() => {
    let active = true
    let localUrl: string | null = null
    void renderWorkoutShareCard(session, unit, muscles, insights, { format, theme, detail }).then((nextBlob) => {
      if (!active) return
      if (nextBlob) {
        localUrl = URL.createObjectURL(nextBlob)
      }
      setRendered({ key: optionKey, url: localUrl, blob: nextBlob })
    })
    return () => {
      active = false
      if (localUrl) URL.revokeObjectURL(localUrl)
    }
  }, [optionKey, session, unit, muscles, insights, format, theme, detail])

  async function handleShare(mode: 'share' | 'download') {
    if (!blob) return
    if (mode === 'download') {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = workoutShareFilename(session.name)
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNote('Saved to device')
      return
    }
    const out = await shareOrDownloadBlob(blob, workoutShareFilename(session.name))
    setNote(out === 'downloaded' ? 'Saved to device' : 'Shared')
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preview and share workout poster"
      className="fixed inset-0 z-[85] flex flex-col bg-black/95 text-white"
    >
      <header className="mx-auto flex w-full max-w-md shrink-0 items-center justify-between border-b border-line px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div>
          <h3 className="text-base font-bold">Share Poster</h3>
          <p className="text-xs text-zinc-400">Live preview before saving</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close poster preview"
          className="grid size-10 place-items-center rounded-full text-zinc-400 hover:bg-raised hover:text-white"
        >
          <X size={20} />
        </button>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-5 py-4">
        <div
          className={`relative flex w-full items-center justify-center overflow-hidden rounded-2xl border border-line bg-zinc-950 shadow-2xl ${
            format === 'story' ? 'max-h-[54vh] max-w-[260px] aspect-[9/16]' : 'max-h-[54vh] max-w-[340px] aspect-[4/5]'
          }`}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`${session.name} workout summary poster preview`}
              className={`h-full w-full object-contain transition-opacity ${busy ? 'opacity-50' : 'opacity-100'}`}
            />
          ) : (
            <p className="text-xs text-zinc-500">Rendering preview…</p>
          )}
        </div>

        {/* Clean Segmented Style Controls */}
        <div className="w-full space-y-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-raised p-1">
            {([
              ['post', '4:5 Post'],
              ['story', '9:16 Story'],
            ] as [PosterFormat, string][]).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFormat(val)}
                className={`min-h-9 rounded-lg text-xs font-semibold transition-colors ${
                  format === val
                    ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-raised p-1">
              {([
                ['dark', 'Dark'],
                ['light', 'Light'],
              ] as [PosterTheme, string][]).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTheme(val)}
                  className={`min-h-9 rounded-lg text-xs font-semibold transition-colors ${
                    theme === val
                      ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-raised p-1">
              {([
                ['simple', 'Simple'],
                ['pro', 'Pro Stats'],
              ] as [PosterDetail, string][]).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDetail(val)}
                  className={`min-h-9 rounded-lg text-xs font-semibold transition-colors ${
                    detail === val
                      ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {note && <p className="text-xs font-medium text-zinc-300">{note}</p>}
      </div>

      <div className="mx-auto grid w-full max-w-md shrink-0 grid-cols-2 gap-2.5 border-t border-line px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={!blob || busy}
          onClick={() => void handleShare('download')}
          className="btn btn-ghost !min-h-12 text-sm disabled:opacity-50"
        >
          <Download size={16} /> Save PNG
        </button>
        <button
          type="button"
          disabled={!blob || busy}
          onClick={() => void handleShare('share')}
          className="btn btn-primary !min-h-12 text-sm disabled:opacity-50"
        >
          <Share2 size={16} /> Share
        </button>
      </div>
    </div>
  )
}

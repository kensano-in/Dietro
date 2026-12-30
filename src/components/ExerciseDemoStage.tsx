import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import {
  getExerciseMedia,
  isMediaFailed,
  markMediaFailed,
  preloadExerciseFrames,
} from '../lib/exerciseMedia.ts'
import {
  getCachedDecodedGif,
  loadDecodedGif,
  supportsImageDecoder,
  type DecodedGif,
} from '../lib/smoothGif.ts'
import type { ExerciseDef } from '../lib/workoutData.ts'
import { DualMusclePreview, MuscleThumb } from './MuscleSvg.tsx'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Uniform crisp circular exercise row thumbnail (matching Hevy's Add Exercise list).
 * Always uses lightweight still thumbnails (white backing) for instant 120 fps list scrolling,
 * falling back cleanly to a zoomed-in anatomical muscle badge offline.
 */
export function ExerciseRowThumb({
  exercise,
  size = 48,
  gender = 'male',
}: {
  exercise: ExerciseDef
  size?: number
  gender?: 'male' | 'female'
}) {
  return <ExerciseRowThumbInner key={exercise.id} exercise={exercise} size={size} gender={gender} />
}

function ExerciseRowThumbInner({
  exercise,
  size,
  gender,
}: {
  exercise: ExerciseDef
  size: number
  gender: 'male' | 'female'
}) {
  const media = getExerciseMedia(exercise)
  const primaryUrl = media
    ? media.kind === 'frames'
      ? media.frames[0]
      : media.thumb
    : ''
  const fallbackUrl = media
    ? media.kind === 'frames'
      ? media.fallbackFrames[0]
      : media.thumbFallback
    : ''

  const initialTier: 'primary' | 'fallback' | 'failed' = !media
    ? 'failed'
    : !isMediaFailed(primaryUrl)
      ? 'primary'
      : !isMediaFailed(fallbackUrl)
        ? 'fallback'
        : 'failed'

  const [tier, setTier] = useState<'primary' | 'fallback' | 'failed'>(initialTier)

  if (!media || tier === 'failed') {
    return (
      <MuscleThumb
        muscle={exercise.primaryMuscle}
        secondary={exercise.secondaryMuscles}
        size={size}
        highlight="#3b82f6"
        gender={gender}
      />
    )
  }

  const src = tier === 'primary' ? primaryUrl : fallbackUrl
  const isStudioWhite = media.kind !== 'frames'

  return (
    <div
      style={{ width: size, height: size }}
      className="relative shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-white/20"
    >
      <img
        src={src}
        alt={exercise.name}
        loading="lazy"
        decoding="async"
        className={`size-full ${isStudioWhite ? 'object-contain p-0.5' : 'object-cover object-center'}`}
        onError={() => {
          markMediaFailed(src)
          setTier((cur) => (cur === 'primary' ? 'fallback' : 'failed'))
        }}
      />
    </div>
  )
}

/**
 * Silky 60 fps canvas player for decoded GIFs.
 * - For baked 2-pose crossfade GIFs (`mode === 'keyframes'`): holds ONLY the two razor-sharp
 *   Start & Peak poses with a fluid cubic ease-in-out fade and a subtle rep-phase hairline
 *   (completely eliminating the muddy 10 fps double-barbell ghosting baked into raw GIFs).
 * - For genuine multi-frame GIFs (`mode === 'sequence'`): renders every crisp real frame
 *   at smooth athletic cadence with zero blurry double-blending.
 */
function SmoothGifCanvas({
  decoded,
  playing,
  ariaLabel,
  onFatalError,
}: {
  decoded: DecodedGif
  playing: boolean
  ariaLabel: string
  onFatalError: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)
  const phaseRef = useRef(0)
  const lastTsRef = useRef<number | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || decoded.frames.length < 2) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const size = 180
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    // Keyframe timing: crisp Start hold -> smooth glide -> crisp Peak hold -> smooth return
    const HOLD_MS = 780
    const FADE_MS = 380
    const KEYFRAME_TOTAL = (HOLD_MS + FADE_MS) * 2
    const seqTotal =
      decoded.mode === 'sequence'
        ? decoded.durationsMs.reduce((a, b) => a + b, 0)
        : KEYFRAME_TOTAL
    const totalMs = Math.max(1, seqTotal)

    const drawAt = (elapsedMs: number) => {
      try {
        const t = ((elapsedMs % totalMs) + totalMs) % totalMs
        ctx.globalAlpha = 1
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, size, size)

        if (decoded.mode === 'keyframes') {
          const [startBmp, peakBmp] = decoded.frames
          let fade = 0
          let phaseFrac = 0
          if (t < HOLD_MS) {
            fade = 0
            phaseFrac = 0
          } else if (t < HOLD_MS + FADE_MS) {
            const u = (t - HOLD_MS) / FADE_MS
            fade = u * u * (3 - 2 * u)
            phaseFrac = fade
          } else if (t < HOLD_MS * 2 + FADE_MS) {
            fade = 1
            phaseFrac = 1
          } else {
            const u = (t - (HOLD_MS * 2 + FADE_MS)) / FADE_MS
            fade = 1 - u * u * (3 - 2 * u)
            phaseFrac = fade
          }

          if (fade <= 0.002) {
            ctx.drawImage(startBmp, 0, 0, size, size)
          } else if (fade >= 0.998) {
            ctx.drawImage(peakBmp, 0, 0, size, size)
          } else {
            ctx.drawImage(startBmp, 0, 0, size, size)
            ctx.globalAlpha = fade
            ctx.drawImage(peakBmp, 0, 0, size, size)
            ctx.globalAlpha = 1
          }

          if (barRef.current) {
            barRef.current.style.transform = `scaleX(${phaseFrac.toFixed(4)})`
          }
        } else {
          let rem = t
          let idx = 0
          while (idx < decoded.durationsMs.length - 1 && rem >= decoded.durationsMs[idx]!) {
            rem -= decoded.durationsMs[idx]!
            idx += 1
          }
          ctx.drawImage(decoded.frames[idx]!, 0, 0, size, size)
          if (barRef.current) {
            barRef.current.style.transform = `scaleX(${(t / totalMs).toFixed(4)})`
          }
        }
      } catch {
        onFatalError()
      }
    }

    drawAt(phaseRef.current)
    if (!playing) {
      lastTsRef.current = null
      return
    }

    let rafId = 0
    const tick = (now: number) => {
      if (lastTsRef.current !== null) {
        const dt = Math.min(64, now - lastTsRef.current)
        phaseRef.current = (phaseRef.current + dt) % totalMs
      }
      lastTsRef.current = now
      drawAt(phaseRef.current)
      rafId = window.requestAnimationFrame(tick)
    }
    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      lastTsRef.current = null
    }
  }, [decoded, playing, onFatalError])

  return (
    <>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        className="size-[180px] shrink-0 select-none"
      />
      <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-[3px] bg-zinc-200/70">
        <div
          ref={barRef}
          className="h-full origin-left bg-[#2b7fff]/80 will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </>
  )
}

/**
 * Full-width Hevy-style exercise demonstration stage.
 * - Tier 1/2/3 (184 exercises): Hardware-accelerated 20–30 fps H.264 3D MP4 `<video>`
 *   loops (MuscleFrames, SportsReflector, Open Exercise Animations) with zero ghosting and
 *   instant Play/Pause.
 * - Tier 4 (true 20 fps multi-frame anatomical GIF): Crisp native looping playback.
 * - Tier 5 (GymVisual tail exercises): Auto-cleaned 2-pose 60 fps keyframe stage (no baked
 *   muddy double-exposure frames), with graceful Muscles fallback offline.
 */
export function ExerciseDemoStage({
  exercise,
  gender = 'male',
  onChangeGender,
}: {
  exercise: ExerciseDef
  gender?: 'male' | 'female'
  onChangeGender?: (g: 'male' | 'female') => void
}) {
  return (
    <ExerciseDemoStageInner
      key={exercise.id}
      exercise={exercise}
      gender={gender}
      onChangeGender={onChangeGender}
    />
  )
}

function ExerciseDemoStageInner({
  exercise,
  gender,
  onChangeGender,
}: {
  exercise: ExerciseDef
  gender: 'male' | 'female'
  onChangeGender?: (g: 'male' | 'female') => void
}) {
  const media = getExerciseMedia(exercise)
  const initialReduced = prefersReducedMotion()

  const [videoFailed, setVideoFailed] = useState(() =>
    media?.kind === 'video' ? isMediaFailed(media.video) : false,
  )
  const [videoReady, setVideoReady] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const hasVideoTier = Boolean(media?.kind === 'video' && !videoFailed)
  const hasGifFallbackFromVideo = Boolean(media?.kind === 'video' && videoFailed && media.gifFallback)

  const gifPrimaryUrl =
    media?.kind === 'gif'
      ? media.gif
      : hasGifFallbackFromVideo && media?.kind === 'video'
        ? media.gifFallback ?? ''
        : ''
  const gifFallbackUrl =
    media?.kind === 'gif'
      ? media.gifFallback
      : media?.kind === 'video'
        ? media.thumbFallback
        : ''
  const gifThumbUrl = media?.kind === 'gif' || media?.kind === 'video' ? media.thumb : ''
  const isHighFpsGif = media?.kind === 'gif' && Boolean(media.isHighFps)

  const initialFramePrimary = media?.kind === 'frames' ? media.frames[0] : ''
  const initialFrameFallback = media?.kind === 'frames' ? media.fallbackFrames[0] : ''

  const [tier, setTier] = useState<'primary' | 'fallback' | 'failed'>(() => {
    if (!media) return 'failed'
    if (media.kind === 'video') {
      if (!isMediaFailed(media.video)) return 'primary'
      if (media.gifFallback && !isMediaFailed(media.gifFallback)) return 'primary'
      return 'failed'
    }
    if (media.kind === 'gif') {
      return !isMediaFailed(media.gif)
        ? 'primary'
        : !isMediaFailed(media.gifFallback)
          ? 'fallback'
          : 'failed'
    }
    return !isMediaFailed(initialFramePrimary)
      ? 'primary'
      : !isMediaFailed(initialFrameFallback)
        ? 'fallback'
        : 'failed'
  })

  const [mode, setMode] = useState<'demo' | 'muscles'>(tier === 'failed' ? 'muscles' : 'demo')
  const [playing, setPlaying] = useState(!initialReduced && tier !== 'failed')
  const [frameIdx, setFrameIdx] = useState<0 | 1>(0)
  const [gifLoaded, setGifLoaded] = useState(false)
  const [thumbLoaded, setThumbLoaded] = useState(false)
  const [loaded0, setLoaded0] = useState(false)
  const [loaded1, setLoaded1] = useState(false)

  const usingVideo = hasVideoTier && mode === 'demo' && tier !== 'failed'
  const usingGif = (media?.kind === 'gif' || hasGifFallbackFromVideo) && !hasVideoTier && tier !== 'failed'
  const activeGifUrl = usingGif ? (tier === 'primary' ? gifPrimaryUrl : gifFallbackUrl) : ''
  const shouldDecodeGif = Boolean(usingGif && activeGifUrl && !isHighFpsGif)

  const [decodedGif, setDecodedGif] = useState<DecodedGif | null>(() =>
    shouldDecodeGif ? getCachedDecodedGif(activeGifUrl) : null,
  )

  const useCanvas = Boolean(shouldDecodeGif && decodedGif && decodedGif.frames.length >= 2 && mode === 'demo')
  const isDarkStage = usingVideo && media?.kind === 'video' && media.surface !== 'light'

  const showPlayPause =
    mode === 'demo' &&
    tier !== 'failed' &&
    ((usingVideo && videoReady) ||
      (usingGif && (useCanvas || gifLoaded)) ||
      (media?.kind === 'frames' && loaded0 && loaded1))

  // Sync Play/Pause directly with native <video> element
  useEffect(() => {
    const el = videoRef.current
    if (!el || !usingVideo) return
    if (playing) {
      void el.play().catch(() => {
        /* autoplay policy fallback */
      })
    } else {
      el.pause()
    }
  }, [playing, usingVideo])

  // Preload fallback GIF/images
  useEffect(() => {
    if (!media || tier === 'failed' || hasVideoTier) return
    if (media.kind === 'gif') {
      preloadExerciseFrames(
        tier === 'primary' ? [media.thumb, media.gif] : [media.thumbFallback, media.gifFallback],
      )
    } else if (media.kind === 'frames') {
      preloadExerciseFrames(tier === 'primary' ? media.frames : media.fallbackFrames)
    }
  }, [media, tier, hasVideoTier])

  // Decode GymVisual 2-pose GIFs into sharp Start/Peak keyframes
  useEffect(() => {
    if (!shouldDecodeGif || !activeGifUrl || !supportsImageDecoder()) return
    if (getCachedDecodedGif(activeGifUrl)) return
    let cancelled = false
    void loadDecodedGif(activeGifUrl).then((res) => {
      if (!cancelled && res && res.frames.length >= 2) {
        setDecodedGif(res)
      }
    })
    return () => {
      cancelled = true
    }
  }, [shouldDecodeGif, activeGifUrl])

  // Fallback photo pair timer
  const canAnimateFrames = Boolean(media?.kind === 'frames' && tier !== 'failed' && loaded0 && loaded1 && mode === 'demo')
  useEffect(() => {
    if (!canAnimateFrames || !playing) return
    const id = window.setInterval(() => {
      setFrameIdx((idx) => (idx === 0 ? 1 : 0))
    }, 1100)
    return () => window.clearInterval(id)
  }, [canAnimateFrames, playing])

  const handleMediaError = (url: string) => {
    markMediaFailed(url)
    setGifLoaded(false)
    setThumbLoaded(false)
    setLoaded0(false)
    setLoaded1(false)
    setDecodedGif(null)
    setTier((cur) => {
      if (cur === 'primary') return 'fallback'
      setMode('muscles')
      setPlaying(false)
      return 'failed'
    })
  }

  const stageBgStyle =
    usingVideo && media?.kind === 'video' ? { backgroundColor: media.bgHex } : undefined

  return (
    <div
      style={stageBgStyle}
      className={`relative w-full overflow-hidden rounded-2xl transition-[height] duration-200 ${
        usingVideo ? 'h-80' : 'h-64'
      } ${isDarkStage ? 'text-white' : 'bg-white text-zinc-900'}`}
    >
      {mode === 'demo' && media && tier !== 'failed' ? (
        usingVideo && media.kind === 'video' ? (
          /* Hardware-accelerated 20–30 fps 3D H.264 MP4 loop */
          <div className="relative flex size-full items-center justify-center">
            {!videoReady && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div
                  className={`size-8 animate-spin rounded-full border-2 ${
                    isDarkStage
                      ? 'border-white/15 border-t-[#3b82f6]'
                      : 'border-zinc-300 border-t-[#2b7fff]'
                  }`}
                />
              </div>
            )}
            <video
              ref={videoRef}
              src={media.video}
              poster={media.poster}
              autoPlay={!initialReduced}
              loop
              muted
              playsInline
              preload="auto"
              aria-label={`${exercise.name} animated demonstration`}
              onCanPlay={() => setVideoReady(true)}
              onLoadedData={() => setVideoReady(true)}
              onError={() => {
                markMediaFailed(media.video)
                setVideoReady(false)
                setVideoFailed(true)
                if (!media.gifFallback) {
                  setMode('muscles')
                  setPlaying(false)
                  setTier('failed')
                }
              }}
              className="size-full object-contain"
            />
            {media.showCreditPill && (
              <a
                href={media.attributionUrl}
                target="_blank"
                rel="noreferrer"
                className={`absolute right-3 bottom-2 text-[9px] font-medium transition-colors ${
                  isDarkStage
                    ? 'text-zinc-500 hover:text-zinc-300'
                    : 'text-zinc-500 hover:text-zinc-700'
                }`}
              >
                {media.attribution}
              </a>
            )}
          </div>
        ) : usingGif ? (
          /* Studio-white GIF stage: native 20 fps for HQ anatomical GIFs or clean 60 fps Start/Peak canvas */
          <div className="relative flex size-full items-center justify-center bg-white pt-8 pb-3">
            {useCanvas && decodedGif ? (
              <SmoothGifCanvas
                decoded={decodedGif}
                playing={playing}
                ariaLabel={`${exercise.name} smooth demonstration`}
                onFatalError={() => setDecodedGif(null)}
              />
            ) : (
              <>
                {!gifLoaded && !thumbLoaded && (
                  <div className="absolute inset-0 grid place-items-center bg-white pt-6">
                    <div className="size-8 animate-spin rounded-full border-2 border-zinc-200 border-t-[#2b7fff]" />
                  </div>
                )}

                {gifThumbUrl && (
                  <img
                    src={tier === 'primary' ? gifThumbUrl : gifFallbackUrl}
                    alt={`${exercise.name} pose`}
                    decoding="async"
                    onLoad={() => setThumbLoaded(true)}
                    onError={() => {
                      if (!isHighFpsGif) handleMediaError(tier === 'primary' ? gifThumbUrl : gifFallbackUrl)
                    }}
                    className={`${isHighFpsGif ? 'size-[190px]' : 'size-[180px]'} object-contain transition-opacity duration-150 ${
                      playing && gifLoaded ? 'opacity-0' : thumbLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                )}

                <img
                  src={activeGifUrl}
                  alt={`${exercise.name} animated demonstration`}
                  decoding="async"
                  onLoad={() => setGifLoaded(true)}
                  onError={() => handleMediaError(activeGifUrl)}
                  className={`absolute ${isHighFpsGif ? 'max-h-[205px] w-auto' : 'size-[180px]'} object-contain transition-opacity duration-150 ${
                    playing && gifLoaded ? 'opacity-100' : 'pointer-events-none opacity-0'
                  }`}
                />
              </>
            )}

            <a
              href={media.kind === 'gif' ? media.attributionUrl : 'https://gymvisual.com/'}
              target="_blank"
              rel="noreferrer"
              className="absolute right-3 bottom-2.5 text-[9px] font-medium text-zinc-400 transition-colors hover:text-zinc-600"
            >
              {media.kind === 'gif' ? media.attribution : '© Gym visual'}
            </a>
          </div>
        ) : media.kind === 'frames' ? (
          /* Start/End photo fallback for the few exercises without a video/GIF match */
          <div className="relative size-full bg-zinc-950/95">
            {!loaded0 && (
              <div className="absolute inset-0 grid place-items-center bg-white">
                <div className="size-8 animate-spin rounded-full border-2 border-zinc-200 border-t-[#2b7fff]" />
              </div>
            )}
            <img
              src={tier === 'primary' ? media.frames[0] : media.fallbackFrames[0]}
              alt={`${exercise.name} start position`}
              decoding="async"
              onLoad={() => setLoaded0(true)}
              onError={() => handleMediaError(tier === 'primary' ? media.frames[0] : media.fallbackFrames[0])}
              className={`absolute inset-0 size-full object-contain transition-opacity duration-200 ${
                frameIdx === 0 && loaded0 ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <img
              src={tier === 'primary' ? media.frames[1] : media.fallbackFrames[1]}
              alt={`${exercise.name} end position`}
              decoding="async"
              onLoad={() => setLoaded1(true)}
              onError={() => handleMediaError(tier === 'primary' ? media.frames[1] : media.fallbackFrames[1])}
              className={`absolute inset-0 size-full object-contain transition-opacity duration-200 ${
                frameIdx === 1 && loaded1 ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {canAnimateFrames && (initialReduced || !playing) && (
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/75 p-0.5 text-[11px] font-semibold backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => { setPlaying(false); setFrameIdx(0) }}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    frameIdx === 0 ? 'bg-white text-zinc-950' : 'text-zinc-200'
                  }`}
                >
                  Start
                </button>
                <button
                  type="button"
                  onClick={() => { setPlaying(false); setFrameIdx(1) }}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    frameIdx === 1 ? 'bg-white text-zinc-950' : 'text-zinc-200'
                  }`}
                >
                  End
                </button>
              </div>
            )}
          </div>
        ) : null
      ) : (
        /* Muscles View: Clinical light-stage Front/Back anatomical diagram */
        <div className="flex size-full flex-col items-center justify-center bg-white pt-8 pb-2">
          <DualMusclePreview
            primary={[exercise.primaryMuscle]}
            secondary={exercise.secondaryMuscles}
            primaryColor="#ef4444"
            secondaryColor="#f59e0b"
            size={84}
            gender={gender}
            darkSurface={false}
            gapClass="gap-7"
          />
          <div className="mt-1.5 flex items-center gap-4 text-[11px] font-medium text-zinc-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#ef4444]" /> Primary
            </span>
            {exercise.secondaryMuscles.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#f59e0b]" /> Secondary
              </span>
            )}
          </div>
          {onChangeGender && (
            <div
              role="group"
              aria-label="Anatomy model"
              className="mt-2 flex items-center gap-0.5 rounded-full bg-zinc-100 p-0.5 text-[10px] font-semibold text-zinc-600"
            >
              {(['male', 'female'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={gender === g}
                  onClick={() => onChangeGender(g)}
                  className={`rounded-full px-2.5 py-0.5 capitalize transition-colors ${
                    gender === g ? 'bg-zinc-900 text-white' : 'hover:text-zinc-900'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
          {tier === 'failed' && (
            <p className="mt-0.5 text-[10px] text-zinc-400">Anatomical muscle map (offline preview)</p>
          )}
        </div>
      )}

      {/* Top-left Demo | Muscles Switcher */}
      <div
        role="tablist"
        aria-label="Stage view"
        className={`absolute top-3 left-3 flex items-center gap-0.5 rounded-full p-0.5 text-[11px] font-semibold transition-colors ${
          mode === 'demo' && (isDarkStage || media?.kind === 'frames')
            ? 'bg-black/65 text-zinc-300 backdrop-blur-sm ring-1 ring-white/10'
            : 'bg-zinc-100/95 text-zinc-600'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'demo'}
          disabled={tier === 'failed'}
          onClick={() => setMode('demo')}
          className={`rounded-full px-2.5 py-1 transition-colors disabled:opacity-40 ${
            mode === 'demo'
              ? isDarkStage || media?.kind === 'frames'
                ? 'bg-white text-zinc-950'
                : 'bg-zinc-900 text-white'
              : 'hover:text-zinc-900'
          }`}
        >
          Demo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'muscles'}
          onClick={() => setMode('muscles')}
          className={`rounded-full px-2.5 py-1 transition-colors ${
            mode === 'muscles'
              ? 'bg-zinc-900 text-white'
              : isDarkStage || media?.kind === 'frames'
                ? 'hover:text-white'
                : 'hover:text-zinc-900'
          }`}
        >
          Muscles
        </button>
      </div>

      {/* Top-right Play / Pause ONLY when an actual animation is loaded */}
      {showPlayPause && (
        <button
          type="button"
          aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
          onClick={() => setPlaying((p) => !p)}
          className={`absolute top-3 right-3 grid size-8 place-items-center rounded-full shadow-sm transition-transform active:scale-95 ${
            isDarkStage || media?.kind === 'frames'
              ? 'bg-black/65 text-white ring-1 ring-white/10 backdrop-blur-sm hover:bg-black/85'
              : 'bg-zinc-100/95 text-zinc-700 hover:bg-zinc-200'
          }`}
        >
          {playing ? <Pause size={14} /> : <Play size={14} className="translate-x-px" />}
        </button>
      )}
    </div>
  )
}

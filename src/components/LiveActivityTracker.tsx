import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Footprints,
  LocateFixed,
  LocateOff,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  autoActivityTitle,
  calculateActivitySummary,
  dynamicMet,
  getActivityDef,
  heartPointsPerMinute,
} from '../lib/activityCatalog.ts'
import { formatDistance, formatDuration, getDistanceUnit, stepsToKm } from '../lib/activity.ts'
import { formatCount } from '../lib/app.ts'
import { saveActivitySession, type ActivitySession } from '../lib/db.ts'
import {
  acceptGpsPoint,
  analyzeGpsRoute,
  classifyMotionState,
  downsampleRoute,
  formatPaceMinKm,
  RhythmicStepDetector,
  type GpsTrackPoint,
  type MotionState,
} from '../lib/motionGps.ts'
import {
  detectHealthRuntime,
  describeRuntimeNote,
  getWebSensorSupport,
  requestAllHealthPermissions,
} from '../lib/nativeHealth.ts'
import { ActivityIcon, RouteMapSvg } from './ActivityVisuals.tsx'
import { ActivityPickerSheet } from './ActivityModals.tsx'

type SessionStatus = 'idle' | 'running' | 'paused'

const DRAFT_KEY = 'dietro_live_activity_v1'
const nowMs = () => Date.now()

interface LiveDraft {
  activityId: string
  startedAt: number
  accumulatedMs: number
  steps: number
  gpsEnabled: boolean
  route: GpsTrackPoint[]
}

function loadDraft(): LiveDraft | null {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as LiveDraft | null
    if (!raw || typeof raw.activityId !== 'string' || typeof raw.startedAt !== 'number') return null
    if (Date.now() - raw.startedAt > 12 * 3_600_000) {
      localStorage.removeItem(DRAFT_KEY)
      return null
    }
    return raw
  } catch {
    return null
  }
}

export function LiveActivityTracker({
  today,
  strideCm,
  weightKg,
  age,
  initialActivityId = 'walking',
  onSaved,
  onOpenSync,
}: {
  today: string
  strideCm: number
  weightKg: number
  age?: number
  initialActivityId?: string
  onSaved?: (session: ActivitySession) => void
  onOpenSync?: () => void
}) {
  const [activityId, setActivityId] = useState(() => loadDraft()?.activityId ?? initialActivityId)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [status, setStatus] = useState<SessionStatus>(() => (loadDraft() ? 'paused' : 'idle'))
  const [gpsEnabled, setGpsEnabled] = useState(() => {
    const d = loadDraft()
    if (d) return d.gpsEnabled
    return getActivityDef(initialActivityId).usesGps
  })
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null)
  const [gpsFixCount, setGpsFixCount] = useState(() => loadDraft()?.route.length ?? 0)
  const [gpsStatusText, setGpsStatusText] = useState('')
  const [gpsError, setGpsError] = useState('')
  const [motionLive, setMotionLive] = useState<boolean | null>(null)
  const [noMotionWarning, setNoMotionWarning] = useState(false)

  const [steps, setSteps] = useState(() => loadDraft()?.steps ?? 0)
  const [elapsedSec, setElapsedSec] = useState(() => {
    const d = loadDraft()
    return d ? Math.round(d.accumulatedMs / 1000) : 0
  })
  const [route, setRoute] = useState<GpsTrackPoint[]>(() => loadDraft()?.route ?? [])
  const [liveSpeedKmh, setLiveSpeedKmh] = useState(0)
  const [cadence, setCadence] = useState(0)
  const [motionState, setMotionState] = useState<MotionState>('still')
  const [autoSuppressBanner, setAutoSuppressBanner] = useState<MotionState | null>(null)
  const [sensitivity, setSensitivity] = useState<'low' | 'normal' | 'high'>('normal')
  const [wakeLockActive, setWakeLockActive] = useState(false)
  const [toast, setToast] = useState('')
  const [permBusy, setPermBusy] = useState(false)

  // Paced walking metronome state
  const [paceGoalSpm, setPaceGoalSpm] = useState(100)
  const [audioBeatOn, setAudioBeatOn] = useState(true)
  const [beatFlash, setBeatFlash] = useState(false)

  const detectorRef = useRef(new RhythmicStepDetector('normal'))
  const startedAtRef = useRef<number | null>(loadDraft()?.startedAt ?? null)
  const accumulatedMsRef = useRef(loadDraft()?.accumulatedMs ?? 0)
  const runStartMsRef = useRef<number | null>(null)
  const routeRef = useRef<GpsTrackPoint[]>(loadDraft()?.route ?? [])
  const fastBikeTicksRef = useRef(0)
  const motionEventsRef = useRef(0)
  const wakeLockRef = useRef<WakeLockSentinel | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const liveSpeedKmhRef = useRef(0)

  const def = getActivityDef(activityId)
  const isPacedWalk = activityId === 'paced_walking'
  const distUnit = getDistanceUnit()
  const sensorSupport = useMemo(() => getWebSensorSupport(), [])
  const runtime = useMemo(() => detectHealthRuntime(), [])
  const gpsSupported = sensorSupport.hasGeolocation
  const wakeLockSupported = sensorSupport.hasWakeLock

  useEffect(() => {
    detectorRef.current.setSensitivity(sensitivity)
  }, [sensitivity])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(id)
  }, [toast])

  // Persist live draft every 5s so refreshing/backgrounding never loses a session
  useEffect(() => {
    if (status === 'idle') return
    const persist = () => {
      const totalMs =
        accumulatedMsRef.current + (runStartMsRef.current ? Date.now() - runStartMsRef.current : 0)
      const draft: LiveDraft = {
        activityId,
        startedAt: startedAtRef.current ?? Date.now(),
        accumulatedMs: totalMs,
        steps,
        gpsEnabled,
        route: downsampleRoute(routeRef.current, 180),
      }
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
      } catch {
        /* ignore quota */
      }
    }
    const id = window.setInterval(persist, 5000)
    return () => window.clearInterval(id)
  }, [status, activityId, steps, gpsEnabled])

  // Web Audio metronome for Paced Walking
  useEffect(() => {
    if (status !== 'running' || !isPacedWalk) return
    const intervalMs = Math.round(60_000 / Math.min(180, Math.max(60, paceGoalSpm)))

    const tick = () => {
      setBeatFlash(true)
      window.setTimeout(() => setBeatFlash(false), 120)
      navigator.vibrate?.(8)
      if (!audioBeatOn) return
      try {
        const AudioCtor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AudioCtor) return
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtor()
        const ctx = audioCtxRef.current
        if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(660, ctx.currentTime)
        gain.gain.setValueAtTime(0.06, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start()
        osc.stop(ctx.currentTime + 0.06)
      } catch {
        /* ignore blocked audio */
      }
    }

    tick()
    const id = window.setInterval(tick, intervalMs)
    return () => window.clearInterval(id)
  }, [status, isPacedWalk, paceGoalSpm, audioBeatOn])

  function releaseWakeLock() {
    const lock = wakeLockRef.current
    wakeLockRef.current = null
    setWakeLockActive(false)
    if (lock) void lock.release().catch(() => undefined)
  }

  // Main live sensor fusion effect (Wake Lock + GPS watchPosition + DeviceMotion + diagnostics)
  useEffect(() => {
    if (status !== 'running') return
    let cancelled = false
    const sessionTickStart = Date.now()

    const acquireWake = async () => {
      if (!wakeLockSupported) return
      try {
        if (!wakeLockRef.current) {
          const s = await navigator.wakeLock.request('screen')
          if (cancelled) {
            void s.release().catch(() => undefined)
            return
          }
          wakeLockRef.current = s
          setWakeLockActive(true)
          s.addEventListener('release', () => {
            if (wakeLockRef.current === s) wakeLockRef.current = null
            setWakeLockActive(false)
          })
        }
      } catch {
        if (!cancelled) setWakeLockActive(false)
      }
    }
    void acquireWake()
    const onVis = () => {
      if (document.visibilityState === 'visible' && !cancelled) void acquireWake()
    }
    document.addEventListener('visibilitychange', onVis)

    let watchId: number | null = null
    if (gpsEnabled && gpsSupported) {
      const maxSpd = def.category === 'cycling' || def.category === 'outdoor' ? 95 : 32
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (cancelled) return
          const pt: GpsTrackPoint = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            alt: pos.coords.altitude,
            ts: pos.timestamp || Date.now(),
            speedMs: pos.coords.speed,
            accuracyM: pos.coords.accuracy,
          }
          const acc = Math.round(pos.coords.accuracy)
          setGpsError('')
          setGpsAccuracy(acc)
          setGpsStatusText(acc <= 12 ? `GPS ±${acc}m` : acc <= 30 ? `GPS ±${acc}m (fair)` : `GPS ±${acc}m (weak)`)

          const prev = routeRef.current.at(-1) ?? null
          const res = acceptGpsPoint(prev, pt, { maxAccuracyM: 38, minMoveM: 3, maxSpeedKmh: maxSpd })
          if (res.accepted) {
            routeRef.current = [...routeRef.current, pt]
            liveSpeedKmhRef.current = res.speedKmh
            setRoute(routeRef.current)
            setGpsFixCount(routeRef.current.length)
            setLiveSpeedKmh(res.speedKmh)
          }
        },
        (err) => {
          if (cancelled) return
          setGpsStatusText('GPS blocked')
          setGpsError(
            err.code === 1
              ? 'Location permission denied or blocked by this frame.'
              : err.code === 2
                ? 'GPS signal unavailable indoors — move near open sky.'
                : 'GPS timed out — waiting for signal.',
          )
        },
        { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 },
      )
    }

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return
      motionEventsRef.current += 1
      const now = Date.now()
      const currentCad = detectorRef.current.getCadence(now)
      const currentState = classifyMotionState({
        gpsSpeedKmh: gpsEnabled ? liveSpeedKmhRef.current : null,
        cadenceSpm: currentCad,
      })
      const suppress = !def.countsSteps || currentState === 'cycling' || currentState === 'vehicle'
      const added = detectorRef.current.sample(acc.x, acc.y, acc.z, now, suppress)
      if (added > 0) {
        setSteps((s) => s + added)
      }
    }
    window.addEventListener('devicemotion', onMotion)

    const timer = window.setInterval(() => {
      const now = Date.now()
      const runningMs = runStartMsRef.current ? now - runStartMsRef.current : 0
      setElapsedSec(Math.floor((accumulatedMsRef.current + runningMs) / 1000))
      const curCad = detectorRef.current.getCadence(now)
      setCadence(curCad)
      const st = classifyMotionState({
        gpsSpeedKmh: gpsEnabled && routeRef.current.length >= 2 ? liveSpeedKmhRef.current : null,
        cadenceSpm: curCad,
      })
      setMotionState(st)

      // Real sensor liveness diagnostic — never silently pretend sensors are working
      const evCount = motionEventsRef.current
      if (evCount > 0) {
        setMotionLive(true)
        setNoMotionWarning(false)
      } else if (def.countsSteps && now - sessionTickStart > 2800) {
        setMotionLive(false)
        setNoMotionWarning(true)
      }

      if (def.countsSteps && (st === 'cycling' || st === 'vehicle')) {
        fastBikeTicksRef.current += 1
        if (fastBikeTicksRef.current >= 8) {
          setAutoSuppressBanner(st)
        }
      } else {
        fastBikeTicksRef.current = Math.max(0, fastBikeTicksRef.current - 1)
      }
    }, 500)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('devicemotion', onMotion)
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      window.clearInterval(timer)
      releaseWakeLock()
    }
  }, [status, gpsEnabled, gpsSupported, def.category, def.countsSteps, wakeLockSupported])

  const routeStats = useMemo(() => analyzeGpsRoute(route), [route])
  const effectiveDistanceKm =
    route.length >= 2 && routeStats.distanceKm > 0
      ? routeStats.distanceKm
      : def.countsSteps
        ? stepsToKm(steps, strideCm)
        : 0

  const liveMet = dynamicMet(activityId, liveSpeedKmh > 0 ? liveSpeedKmh : routeStats.avgSpeedKmh || undefined)
  const liveBurnKcal = Math.round(((Math.max(0, liveMet - 1) * 3.5 * Math.max(30, weightKg)) / 200) * (elapsedSec / 60))
  const liveHpRate = heartPointsPerMinute({
    activityId,
    met: liveMet,
    age,
    cadence: def.countsSteps ? cadence : undefined,
  })
  const liveHeartPoints = Math.round(liveHpRate * Math.floor(elapsedSec / 60))

  async function handleEnablePermissions() {
    setPermBusy(true)
    try {
      const perms = await requestAllHealthPermissions()
      if (perms.locationForeground === 'denied') {
        setGpsError('Location access was denied in your browser/system settings.')
      } else if (perms.locationForeground === 'granted') {
        setGpsError('')
        setToast('Location access granted')
      }
      if (perms.activityRecognition === 'denied') {
        setNoMotionWarning(true)
        setToast('Motion access denied — allow Motion & Orientation in settings.')
      } else if (perms.activityRecognition === 'granted' && perms.locationForeground !== 'denied') {
        setToast('Sensors ready for live tracking')
      }
    } finally {
      setPermBusy(false)
    }
  }

  async function startOrResume() {
    const perms = await requestAllHealthPermissions()
    if (gpsEnabled && perms.locationForeground === 'denied') {
      setGpsError('Location denied — GPS route disabled until permission is allowed.')
    }
    const now = nowMs()
    if (status === 'idle') {
      detectorRef.current.reset()
      startedAtRef.current = now
      accumulatedMsRef.current = 0
      routeRef.current = []
      fastBikeTicksRef.current = 0
      motionEventsRef.current = 0
      setRoute([])
      setGpsFixCount(0)
      setSteps(0)
      setElapsedSec(0)
      setCadence(0)
      liveSpeedKmhRef.current = 0
      setLiveSpeedKmh(0)
      setAutoSuppressBanner(null)
      setMotionLive(null)
      setNoMotionWarning(false)
    }
    if (gpsEnabled && gpsSupported && perms.locationForeground !== 'denied') {
      setGpsError('')
      setGpsStatusText('Acquiring GPS…')
    }
    runStartMsRef.current = now
    setStatus('running')
  }

  function pause() {
    if (runStartMsRef.current) {
      accumulatedMsRef.current += Date.now() - runStartMsRef.current
      runStartMsRef.current = null
    }
    setCadence(0)
    releaseWakeLock()
    setStatus('paused')
  }

  function discard() {
    releaseWakeLock()
    detectorRef.current.reset()
    localStorage.removeItem(DRAFT_KEY)
    startedAtRef.current = null
    accumulatedMsRef.current = 0
    runStartMsRef.current = null
    routeRef.current = []
    fastBikeTicksRef.current = 0
    motionEventsRef.current = 0
    setRoute([])
    setGpsFixCount(0)
    setSteps(0)
    setElapsedSec(0)
    setCadence(0)
    liveSpeedKmhRef.current = 0
    setLiveSpeedKmh(0)
    setAutoSuppressBanner(null)
    setMotionLive(null)
    setNoMotionWarning(false)
    setGpsStatusText('')
    setGpsError('')
    setStatus('idle')
  }

  async function finishAndSave() {
    const now = nowMs()
    const totalMs = accumulatedMsRef.current + (runStartMsRef.current ? now - runStartMsRef.current : 0)
    const durationSec = Math.max(1, Math.round(totalMs / 1000))
    const startedAt = startedAtRef.current ?? now - durationSec * 1000
    const analyzed = analyzeGpsRoute(routeRef.current)
    const distKm = analyzed.distanceKm > 0 ? analyzed.distanceKm : def.countsSteps ? stepsToKm(steps, strideCm) : 0

    const calc = calculateActivitySummary({
      activityId,
      durationSec,
      weightKg,
      age,
      distanceKm: distKm,
      steps: def.countsSteps ? steps : 0,
      elevationGainM: analyzed.elevationGainM,
      useDefaultSpeed: false,
    })

    const detectedType = def.countsSteps && autoSuppressBanner === 'cycling' ? 'biking' : undefined

    const payload: Omit<ActivitySession, 'id'> = {
      type: activityId,
      title: autoActivityTitle(activityId, startedAt),
      date: today,
      startedAt,
      endedAt: now,
      durationSec,
      moveMinutes: calc.moveMinutes,
      heartPoints: calc.heartPoints,
      distanceKm: distKm,
      steps: calc.steps,
      activeCalories: calc.activeCalories,
      grossCalories: calc.grossCalories,
      avgSpeedKmh: analyzed.avgSpeedKmh || calc.avgSpeedKmh,
      maxSpeedKmh: analyzed.maxSpeedKmh || undefined,
      avgCadence: calc.avgCadence || undefined,
      elevationGainM: analyzed.elevationGainM || undefined,
      met: calc.met,
      source: routeRef.current.length >= 2 ? 'live_gps' : 'live_sensor',
      route: routeRef.current.length >= 2 ? downsampleRoute(routeRef.current, 240) : undefined,
      speedSamples: analyzed.speedSamples.length >= 2 ? analyzed.speedSamples : undefined,
      elevationSamples: analyzed.elevationSamples.length >= 2 ? analyzed.elevationSamples : undefined,
      splits: analyzed.splits.length > 0 ? analyzed.splits : undefined,
      detectedType,
      detectionConfirmed: false,
    }

    const id = await saveActivitySession(payload, { alsoAddSteps: def.countsSteps && calc.steps > 0 })
    discard()
    setToast(`Saved ${payload.title} · ${calc.heartPoints} pts`)
    onSaved?.({ ...payload, id })
  }

  return (
    <div className="space-y-3">
      {/* Honest runtime / permission notice */}
      {(runtime === 'web_iframe_restricted' || !sensorSupport.isSecureContext) && (
        <div role="note" className="card flex items-start gap-2.5 !p-3 text-xs leading-relaxed text-zinc-300">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-carbs" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold text-white">Live hardware sensors limited in this view</p>
            <p className="text-zinc-400">{describeRuntimeNote(runtime)}</p>
            {onOpenSync && (
              <button
                type="button"
                onClick={onOpenSync}
                className="font-semibold text-info hover:underline"
              >
                Import real steps via Sync →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Activity selector row (Dietro card style) */}
      <button
        type="button"
        disabled={status !== 'idle'}
        onClick={() => setPickerOpen(true)}
        className="card flex w-full items-center gap-3 !p-3.5 text-left transition-colors hover:border-white/20 disabled:opacity-80"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-raised text-zinc-100">
          <ActivityIcon activityId={activityId} size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-white">{def.name}</span>
          <span className="block truncate text-xs text-zinc-400 tabular-nums">
            {def.met} MET · {def.countsSteps ? 'Counts steps & cadence' : 'Steps suppressed'}
          </span>
        </span>
        {status === 'idle' && <ChevronDown size={17} className="shrink-0 text-zinc-500" />}
      </button>

      {/* Auto-cycling suppression alert */}
      {autoSuppressBanner && status !== 'idle' && (
        <div role="alert" className="card flex items-center justify-between gap-2.5 !p-3 text-xs text-zinc-200">
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-carbs" aria-hidden="true" />
            <span>
              Speed {Math.round(liveSpeedKmh)} km/h detected — steps paused. Looks like{' '}
              <strong className="text-white">{autoSuppressBanner === 'cycling' ? 'cycling' : 'a vehicle'}</strong>.
            </span>
          </div>
          {autoSuppressBanner === 'cycling' && (
            <button
              type="button"
              onClick={() => {
                setActivityId('biking')
                setSteps(0)
                setAutoSuppressBanner(null)
              }}
              className="btn btn-primary !min-h-8 shrink-0 !px-3 text-xs"
            >
              Switch to Bike
            </button>
          )}
        </div>
      )}

      {/* Main live recorder card */}
      <section className="card space-y-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={status === 'running'}
            onClick={() => {
              setGpsEnabled((g) => !g)
              setGpsError('')
            }}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 font-medium text-zinc-200 transition-colors hover:border-white/20 disabled:opacity-70"
          >
            {gpsEnabled ? <LocateFixed size={13} className="text-info" /> : <LocateOff size={13} className="text-zinc-500" />}
            <span>{gpsEnabled ? gpsStatusText || 'GPS on' : 'GPS off'}</span>
          </button>

          <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
            <span>
              {status === 'running'
                ? motionState === 'cycling'
                  ? 'Riding'
                  : motionState === 'running'
                    ? 'Running'
                    : 'Live'
                : status === 'paused'
                  ? 'Paused'
                  : 'Ready'}
            </span>
            {status === 'running' && wakeLockActive && <span>· Screen awake</span>}
          </div>
        </div>

        {/* Hero Time & Heart Points */}
        <div className="grid grid-cols-2 divide-x divide-line rounded-xl border border-line bg-raised/45 py-4 text-center">
          <div>
            <p className="text-[11px] font-medium text-zinc-400">Duration</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-white tabular-nums">{formatDuration(elapsedSec)}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-zinc-400">Heart Points</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-white tabular-nums">{liveHeartPoints}</p>
            <p className="text-[11px] text-zinc-500 tabular-nums">+{liveHpRate}/min pace</p>
          </div>
        </div>

        {/* Secondary metrics matching Insights 3-col hairline rhythm */}
        <div className="grid grid-cols-3 divide-x divide-line border-y border-line py-3 text-center">
          <div>
            <p className="text-[11px] text-zinc-400">Distance</p>
            <p className="mt-0.5 text-sm font-bold text-white tabular-nums">{formatDistance(effectiveDistanceKm, distUnit)}</p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">{def.category === 'cycling' ? 'Speed' : 'Pace'}</p>
            <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
              {def.category === 'cycling'
                ? `${(liveSpeedKmh || routeStats.avgSpeedKmh).toFixed(1)} km/h`
                : liveSpeedKmh > 0.8
                  ? formatPaceMinKm(liveSpeedKmh)
                  : `${cadence} spm`}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Active kcal</p>
            <p className="mt-0.5 text-sm font-bold text-white tabular-nums">{formatCount(liveBurnKcal)}</p>
          </div>
        </div>

        {/* Steps / sensor health row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          {def.countsSteps ? (
            <span className="flex items-center gap-1.5 font-medium text-zinc-200 tabular-nums">
              <Footprints size={14} className="text-info" />
              <span>{formatCount(steps)} steps</span>
              {(motionState === 'cycling' || motionState === 'vehicle') && (
                <span className="text-carbs">· paused</span>
              )}
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <Footprints size={14} className="opacity-40" />
              <span>Steps suppressed for {def.name}</span>
            </span>
          )}
          <span className="tabular-nums">
            {gpsEnabled && routeStats.elevationGainM > 0 ? `+${routeStats.elevationGainM} m` : `${liveMet.toFixed(1)} MET`}
            {gpsFixCount > 0 ? ` · ${gpsFixCount} fixes` : ''}
          </span>
        </div>

        {/* Explicit sensor warning when running with 0 incoming motion events */}
        {status === 'running' && noMotionWarning && def.countsSteps && (
          <div role="alert" className="rounded-xl border border-line bg-raised p-3 text-xs leading-relaxed text-zinc-300">
            No accelerometer events received yet. On a phone, ensure Motion &amp; Orientation access is allowed and open Dietro directly (not inside a preview frame). Desktop browsers have no step sensor.
          </div>
        )}

        {gpsError && <p role="alert" className="text-xs text-carbs">{gpsError}</p>}

        {/* Live GPS route preview */}
        {gpsEnabled && route.length >= 2 && (
          <RouteMapSvg route={route} splits={routeStats.splits} height={148} compact />
        )}

        {/* Paced walking metronome */}
        {isPacedWalk && (
          <div className="space-y-3 rounded-xl border border-line bg-raised/50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">Pace metronome</span>
              <button
                type="button"
                onClick={() => setAudioBeatOn((a) => !a)}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300 hover:text-white"
              >
                {audioBeatOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
                {audioBeatOn ? 'Audio on' : 'Vibrate only'}
              </button>
            </div>
            <div className="flex items-center justify-center gap-5">
              <button
                type="button"
                aria-label="Decrease pace"
                onClick={() => setPaceGoalSpm((p) => Math.max(60, p - 5))}
                className="grid size-10 place-items-center rounded-full border border-line bg-card text-white"
              >
                <Minus size={16} />
              </button>
              <div
                className={`grid size-24 place-content-center rounded-full border text-center transition-transform duration-100 ${
                  beatFlash ? 'scale-105 border-white bg-raised' : 'border-line bg-card'
                }`}
              >
                <span className="text-2xl font-bold text-white tabular-nums">{paceGoalSpm}</span>
                <span className="text-[11px] text-zinc-400">steps/min</span>
              </div>
              <button
                type="button"
                aria-label="Increase pace"
                onClick={() => setPaceGoalSpm((p) => Math.min(180, p + 5))}
                className="grid size-10 place-items-center rounded-full border border-line bg-card text-white"
              >
                <Plus size={16} />
              </button>
            </div>
            <p className="text-center text-[11px] text-zinc-500">
              Target 100+ steps/min for brisk walking (~1 Heart Point/min).
            </p>
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap gap-2">
          {status === 'idle' && (
            <>
              <button type="button" className="btn btn-primary flex-1 !min-h-12" onClick={() => void startOrResume()}>
                <Play size={17} /> Start {def.name.toLowerCase()}
              </button>
              <button
                type="button"
                disabled={permBusy}
                onClick={() => void handleEnablePermissions()}
                className="btn btn-ghost !min-h-12 !px-3.5"
                title="Check or request GPS & motion sensor permissions"
              >
                <ShieldCheck size={17} />
              </button>
            </>
          )}
          {status === 'running' && (
            <>
              <button type="button" className="btn btn-ghost flex-1 !min-h-12" onClick={pause}>
                <Pause size={17} /> Pause
              </button>
              <button type="button" className="btn btn-primary flex-1 !min-h-12" onClick={() => void finishAndSave()}>
                <Square size={15} /> Finish
              </button>
              <button type="button" className="icon-btn size-12 border border-line bg-raised text-zinc-400" aria-label="Discard session" onClick={discard}>
                <RotateCcw size={17} />
              </button>
            </>
          )}
          {status === 'paused' && (
            <>
              <button type="button" className="btn btn-primary flex-1 !min-h-12" onClick={() => void startOrResume()}>
                <Play size={17} /> Resume
              </button>
              <button type="button" className="btn btn-ghost flex-1 !min-h-12" onClick={() => void finishAndSave()}>
                <Square size={15} /> Finish
              </button>
              <button type="button" className="icon-btn size-12 border border-line bg-raised text-zinc-400" aria-label="Discard session" onClick={discard}>
                <RotateCcw size={17} />
              </button>
            </>
          )}
        </div>

        {/* Sensor sensitivity (step sports only) */}
        {def.countsSteps && (
          <div className="space-y-1.5 border-t border-line pt-3">
            <div className="flex items-center justify-between text-xs">
              <p className="font-medium text-zinc-400">Step filter sensitivity</p>
              <span className="text-[11px] text-zinc-500">
                {motionLive === true ? 'Motion stream active' : motionLive === false ? 'No motion stream' : '4-step rhythm lock'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Step sensor sensitivity">
              {([['low', 'Low'], ['normal', 'Normal'], ['high', 'High']] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={sensitivity === id}
                  className={`min-h-9 rounded-lg text-xs font-semibold transition-colors ${
                    sensitivity === id ? 'bg-[var(--color-cta-bg)] text-[var(--color-cta-fg)]' : 'bg-raised text-zinc-400 hover:text-zinc-200'
                  }`}
                  onClick={() => setSensitivity(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="text-[11px] leading-relaxed text-zinc-500">
          {gpsAccuracy !== null ? `Signal ±${gpsAccuracy}m · ` : ''}
          {describeRuntimeNote(runtime)}
        </p>

        {toast && (
          <p role="status" className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-zinc-200">
            <Check size={14} strokeWidth={3} /> {toast}
          </p>
        )}
      </section>

      {pickerOpen && (
        <ActivityPickerSheet
          selectedId={activityId}
          onSelect={(id) => {
            setActivityId(id)
            if (status === 'idle') {
              setGpsEnabled(getActivityDef(id).usesGps)
              setAutoSuppressBanner(null)
            }
            setPickerOpen(false)
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  )
}

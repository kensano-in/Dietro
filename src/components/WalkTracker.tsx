import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Footprints, Pause, Play, RotateCcw, Smartphone, Square, Trash2 } from 'lucide-react'
import {
  StepDetector,
  estimateStepCalories,
  formatDistance,
  formatDuration,
  getDistanceUnit,
  stepsToKm,
  type StepSensitivity,
} from '../lib/activity.ts'
import { fmtDay } from '../lib/date.ts'
import { db, saveWalkSession } from '../lib/db.ts'
import { StepRing } from './StepRing.tsx'
import { Field } from './ui.tsx'

type MotionConstructor = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

type WalkStatus = 'idle' | 'running' | 'paused'
const nowMs = () => Date.now()

export function WalkTracker({
  today,
  strideCm,
  weightKg,
  stepGoal,
}: {
  today: string
  strideCm: number
  weightKg: number
  stepGoal: number
}) {
  const sessions = useLiveQuery(
    () => db.walkSessions.orderBy('startedAt').reverse().limit(15).toArray(),
    [],
  ) ?? []

  const [status, setStatus] = useState<WalkStatus>('idle')
  const [steps, setSteps] = useState(0)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [cadence, setCadence] = useState(0)
  const [sensitivity, setSensitivity] = useState<StepSensitivity>('normal')
  const [sensorNote, setSensorNote] = useState('')
  const [motionSeen, setMotionSeen] = useState(false)
  const [toast, setToast] = useState('')
  const [manualSteps, setManualSteps] = useState('')
  const [manualMin, setManualMin] = useState('')

  const detectorRef = useRef(new StepDetector('normal'))
  const startedAtRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef(0)
  const runStartMsRef = useRef<number | null>(null)
  const wakeLockRef = useRef<WakeLockSentinel | null>(null)

  const distUnit = getDistanceUnit()
  const distanceKm = stepsToKm(steps, strideCm)
  const calories = estimateStepCalories(steps, weightKg, strideCm)
  const supported = typeof window !== 'undefined' && 'DeviceMotionEvent' in window

  useEffect(() => {
    detectorRef.current.setSensitivity(sensitivity)
  }, [sensitivity])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(id)
  }, [toast])

  async function acquireWakeLock() {
    try {
      if ('wakeLock' in navigator && !wakeLockRef.current) {
        wakeLockRef.current = await navigator.wakeLock.request('screen')
        wakeLockRef.current.addEventListener('release', () => { wakeLockRef.current = null })
      }
    } catch {
      // Optional enhancement: unsupported or battery-saver mode.
    }
  }

  function releaseWakeLock() {
    const lock = wakeLockRef.current
    wakeLockRef.current = null
    if (lock) void lock.release().catch(() => undefined)
  }

  // Listen to device motion & update elapsed timer while actively walking.
  useEffect(() => {
    if (status !== 'running') {
      releaseWakeLock()
      return
    }
    void acquireWakeLock()
    let sawEvent = false
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return
      if (!sawEvent) {
        sawEvent = true
        setMotionSeen(true)
        setSensorNote('')
      }
      if (detectorRef.current.sample(acc.x, acc.y, acc.z, Date.now())) {
        setSteps((s) => s + 1)
        navigator.vibrate?.(6)
      }
    }
    window.addEventListener('devicemotion', onMotion)
    const timer = window.setInterval(() => {
      const now = Date.now()
      const runningMs = runStartMsRef.current ? now - runStartMsRef.current : 0
      setElapsedSec(Math.floor((accumulatedMsRef.current + runningMs) / 1000))
      setCadence(detectorRef.current.getCadence(now))
    }, 500)
    const warn = window.setTimeout(() => {
      if (!sawEvent) {
        setSensorNote('No motion sensor detected. Walk tracking works on phones; use manual entry below on desktop.')
      }
    }, 1800)
    return () => {
      window.removeEventListener('devicemotion', onMotion)
      window.clearInterval(timer)
      window.clearTimeout(warn)
      releaseWakeLock()
    }
  }, [status])

  useEffect(() => () => releaseWakeLock(), [])

  async function startOrResume() {
    if (!supported) {
      setSensorNote('Motion sensors aren’t available in this browser. Log your walk manually below.')
      return
    }
    const motion = window.DeviceMotionEvent as MotionConstructor
    if (typeof motion.requestPermission === 'function') {
      try {
        const res = await motion.requestPermission()
        if (res !== 'granted') {
          setSensorNote('Motion permission was denied. Enable it in browser settings or log manually below.')
          return
        }
      } catch {
        setSensorNote('Could not request motion permission on this device.')
        return
      }
    }
    setSensorNote('')
    const now = nowMs()
    if (status === 'idle') {
      detectorRef.current.reset()
      startedAtRef.current = now
      accumulatedMsRef.current = 0
      setSteps(0)
      setElapsedSec(0)
      setCadence(0)
      setMotionSeen(false)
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
    setStatus('paused')
  }

  function discard() {
    releaseWakeLock()
    detectorRef.current.reset()
    startedAtRef.current = null
    accumulatedMsRef.current = 0
    runStartMsRef.current = null
    setSteps(0)
    setElapsedSec(0)
    setCadence(0)
    setMotionSeen(false)
    setSensorNote('')
    setStatus('idle')
  }

  async function finishAndSave() {
    const now = nowMs()
    const totalMs = accumulatedMsRef.current + (runStartMsRef.current ? now - runStartMsRef.current : 0)
    const durationSec = Math.max(1, Math.round(totalMs / 1000))
    const finalSteps = steps
    if (finalSteps <= 0) {
      discard()
      return
    }
    const km = stepsToKm(finalSteps, strideCm)
    const kcal = estimateStepCalories(finalSteps, weightKg, strideCm)
    const avgCadence = Math.round((finalSteps / durationSec) * 60)
    await saveWalkSession({
      date: today,
      startedAt: startedAtRef.current ?? now - durationSec * 1000,
      endedAt: now,
      durationSec,
      steps: finalSteps,
      distanceKm: km,
      calories: kcal,
      avgCadence,
      source: 'walk_sensor',
    })
    discard()
    setToast(`Saved ${finalSteps.toLocaleString('en-IN')} steps · ${formatDistance(km, distUnit)}`)
  }

  async function saveManualWalk(e: React.FormEvent) {
    e.preventDefault()
    const s = Math.round(Number(manualSteps))
    const m = Math.round(Number(manualMin))
    if (!Number.isFinite(s) || s < 1 || s > 150_000) return
    const durSec = Number.isFinite(m) && m > 0 ? Math.min(86_400, m * 60) : Math.max(60, Math.round((s / 100) * 60))
    const now = Date.now()
    const km = stepsToKm(s, strideCm)
    const kcal = estimateStepCalories(s, weightKg, strideCm)
    await saveWalkSession({
      date: today,
      startedAt: now - durSec * 1000,
      endedAt: now,
      durationSec: durSec,
      steps: s,
      distanceKm: km,
      calories: kcal,
      avgCadence: Math.round((s / durSec) * 60),
      source: 'manual',
    })
    setManualSteps('')
    setManualMin('')
    setToast(`Walk logged · ${s.toLocaleString('en-IN')} steps`)
  }

  const ringGoal = status === 'idle' ? stepGoal : Math.max(1000, Math.ceil(steps / 1000) * 1000)

  return (
    <div className="space-y-3">
      <section className="card space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Footprints size={18} className="text-accent" />
            <h2 className="font-bold">Live walk tracker</h2>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${status === 'running' ? 'bg-accent/20 text-accent' : 'bg-raised text-zinc-400'}`}>
            <span className={`size-1.5 rounded-full ${status === 'running' ? 'animate-pulse bg-accent' : 'bg-zinc-500'}`} />
            {status === 'running' ? (motionSeen ? 'Counting' : 'Starting…') : status === 'paused' ? 'Paused' : 'Ready'}
          </span>
        </div>

        <StepRing
          value={steps}
          max={ringGoal}
          label="Walk session steps"
          valueText={`${steps.toLocaleString('en-IN')} steps`}
          size="12.5rem"
          thickness="12px"
        >
          <p className="text-3xl font-bold tabular-nums">{steps.toLocaleString('en-IN')}</p>
          <p className="text-xs text-zinc-400">steps this walk</p>
          <p className="mt-1 text-sm font-semibold text-accent tabular-nums">{formatDuration(elapsedSec)}</p>
        </StepRing>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-raised p-2.5">
            <p className="text-[11px] text-zinc-500">Distance</p>
            <p className="text-sm font-bold tabular-nums">{formatDistance(distanceKm, distUnit)}</p>
          </div>
          <div className="rounded-xl bg-raised p-2.5">
            <p className="text-[11px] text-zinc-500">Pace</p>
            <p className="text-sm font-bold tabular-nums">{cadence} <span className="text-[11px] font-normal text-zinc-400">spm</span></p>
          </div>
          <div className="rounded-xl bg-raised p-2.5">
            <p className="text-[11px] text-zinc-500">Est. burn</p>
            <p className="text-sm font-bold tabular-nums">{calories} <span className="text-[11px] font-normal text-zinc-400">kcal</span></p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {status === 'idle' && (
            <button type="button" className="btn btn-primary w-full" onClick={() => void startOrResume()}>
              <Play size={18} /> Start walk
            </button>
          )}
          {status === 'running' && (
            <>
              <button type="button" className="btn btn-ghost flex-1" onClick={pause}>
                <Pause size={18} /> Pause
              </button>
              <button type="button" className="btn btn-primary flex-1" onClick={() => void finishAndSave()}>
                <Square size={16} /> Finish &amp; save
              </button>
            </>
          )}
          {status === 'paused' && (
            <>
              <button type="button" className="btn btn-primary flex-1" onClick={() => void startOrResume()}>
                <Play size={18} /> Resume
              </button>
              <button type="button" className="btn btn-ghost flex-1" onClick={() => void finishAndSave()}>
                <Square size={16} /> Save
              </button>
              <button type="button" className="icon-btn" aria-label="Discard walk" onClick={discard}>
                <RotateCcw size={18} />
              </button>
            </>
          )}
        </div>

        {sensorNote && (
          <p role="status" className="flex items-start gap-2 rounded-xl border border-line bg-raised p-2.5 text-xs text-zinc-300">
            <Smartphone size={16} className="mt-0.5 shrink-0 text-carbs" />
            <span>{sensorNote}</span>
          </p>
        )}

        <div className="space-y-1.5 border-t border-line pt-3">
          <p className="text-xs font-medium text-zinc-400">Sensor sensitivity</p>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Step sensor sensitivity">
            {([['low', 'Low'], ['normal', 'Normal'], ['high', 'High']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={sensitivity === id}
                className={`min-h-10 rounded-xl text-xs font-semibold ${sensitivity === id ? 'bg-accent text-black' : 'bg-raised text-zinc-300'}`}
                onClick={() => setSensitivity(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-zinc-500">
            Uses your phone’s accelerometer directly on-device — no GPS or internet needed. Keep the screen on while walking for best accuracy.
          </p>
        </div>

        {toast && <p role="status" className="text-center text-xs font-semibold text-accent">✓ {toast}</p>}
      </section>

      <section className="card space-y-2">
        <h3 className="text-sm font-bold">Log a completed walk</h3>
        <form className="grid grid-cols-[1fr_1fr_auto] items-end gap-2" onSubmit={(e) => void saveManualWalk(e)}>
          <Field label="Steps">
            <input
              className="field"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 4200"
              aria-label="Walk steps"
              value={manualSteps}
              onChange={(e) => setManualSteps(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </Field>
          <Field label="Minutes (opt)">
            <input
              className="field"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 40"
              aria-label="Walk minutes"
              value={manualMin}
              onChange={(e) => setManualMin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </Field>
          <button type="submit" className="btn btn-primary" disabled={!Number(manualSteps)}>Add</button>
        </form>
      </section>

      <section className="card space-y-2">
        <h3 className="text-sm font-bold">Recent walk sessions</h3>
        {sessions.length === 0 ? (
          <p className="py-3 text-center text-xs text-zinc-500">No walks saved yet. Start a live walk or add one above.</p>
        ) : (
          <ul className="divide-y divide-line">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-2 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold tabular-nums">
                    {s.steps.toLocaleString('en-IN')} steps · {formatDistance(s.distanceKm, distUnit)}
                  </p>
                  <p className="text-xs text-zinc-500 tabular-nums">
                    {fmtDay(s.date)} · {formatDuration(s.durationSec)} · {s.calories} kcal · {s.avgCadence} spm · {s.source === 'walk_sensor' ? 'Live Walk' : 'Manual'}
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Delete walk session"
                  onClick={() => void db.walkSessions.delete(s.id)}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

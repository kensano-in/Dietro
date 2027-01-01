export interface GpsTrackPoint {
  lat: number
  lng: number
  alt?: number | null
  ts: number
  speedMs?: number | null
  accuracyM?: number
}

export interface ActivitySplit {
  /** Split number (1, 2, ... or fractional distance for final partial split). */
  distanceKm: number
  /** Duration for this split segment (seconds). */
  splitSec: number
  /** Cumulative elapsed time at end of this split (seconds). */
  totalSec: number
  /** Average speed in this split (km/h). */
  speedKmh: number
  /** Pace in min/km (optional for running/walking). */
  paceMinPerKm?: number
}

export interface SeriesSample {
  sec: number
  value: number
}

export type MotionState = 'still' | 'walking' | 'running' | 'cycling' | 'vehicle'

const EARTH_RADIUS_M = 6_371_000
const toRad = (deg: number) => (deg * Math.PI) / 180

/** Exact Haversine great-circle distance in metres. */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return EARTH_RADIUS_M * c
}

export interface GpsFilterOptions {
  /** Reject fixes worse than this accuracy (default 35 m). */
  maxAccuracyM?: number
  /** Ignore tiny jitter smaller than this distance (default 3 m). */
  minMoveM?: number
  /** Reject impossible GPS teleport speeds above this km/h (default 90 km/h biking, 30 km/h walking). */
  maxSpeedKmh?: number
}

/**
 * Smart GPS point gate: discards poor accuracy fixes, stationary drift jitter,
 * and impossible teleportation spikes.
 */
export function acceptGpsPoint(
  prev: GpsTrackPoint | null,
  next: GpsTrackPoint,
  opts: GpsFilterOptions = {},
): { accepted: boolean; deltaMeters: number; speedKmh: number; reason?: string } {
  const maxAcc = opts.maxAccuracyM ?? 35
  const minMove = opts.minMoveM ?? 3
  const maxSpd = opts.maxSpeedKmh ?? 95

  if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng)) {
    return { accepted: false, deltaMeters: 0, speedKmh: 0, reason: 'invalid' }
  }
  if (next.accuracyM !== undefined && Number.isFinite(next.accuracyM) && next.accuracyM > maxAcc) {
    return { accepted: false, deltaMeters: 0, speedKmh: 0, reason: 'low_accuracy' }
  }
  if (!prev) {
    return { accepted: true, deltaMeters: 0, speedKmh: Math.max(0, (next.speedMs ?? 0) * 3.6) }
  }

  const dtSec = Math.max(0.25, (next.ts - prev.ts) / 1000)
  const distM = haversineMeters(prev.lat, prev.lng, next.lat, next.lng)
  const computedKmh = (distM / dtSec) * 3.6
  const sensorKmh =
    next.speedMs !== null && next.speedMs !== undefined && Number.isFinite(next.speedMs) && next.speedMs >= 0
      ? next.speedMs * 3.6
      : null

  if (computedKmh > maxSpd) {
    return { accepted: false, deltaMeters: 0, speedKmh: 0, reason: 'spike' }
  }

  // Stationary drift guard: if movement is smaller than jitter floor AND accuracy uncertainty, skip adding distance
  const effectiveJitter = Math.max(minMove, Math.min(12, (next.accuracyM ?? 5) * 0.45))
  if (distM < effectiveJitter && (sensorKmh === null || sensorKmh < 1.2)) {
    return { accepted: false, deltaMeters: 0, speedKmh: 0, reason: 'jitter' }
  }

  const speedKmh = sensorKmh !== null ? sensorKmh * 0.65 + computedKmh * 0.35 : computedKmh
  return { accepted: true, deltaMeters: distM, speedKmh: Math.round(speedKmh * 100) / 100 }
}

/**
 * Compute total distance, elevation gain (with 2.5m hysteresis against drift),
 * avg/max speed, and Google Fit–style km splits from a recorded GPS route.
 */
export function analyzeGpsRoute(points: GpsTrackPoint[]): {
  distanceKm: number
  elevationGainM: number
  avgSpeedKmh: number
  maxSpeedKmh: number
  splits: ActivitySplit[]
  speedSamples: SeriesSample[]
  elevationSamples: SeriesSample[]
} {
  if (points.length < 2) {
    return {
      distanceKm: 0,
      elevationGainM: 0,
      avgSpeedKmh: 0,
      maxSpeedKmh: 0,
      splits: [],
      speedSamples: [],
      elevationSamples: [],
    }
  }

  const startTs = points[0]!.ts
  let totalM = 0
  let maxKmh = 0
  let elevGain = 0
  let lastElevRef: number | null = typeof points[0]!.alt === 'number' && Number.isFinite(points[0]!.alt) ? points[0]!.alt : null

  const speedSamples: SeriesSample[] = []
  const elevationSamples: SeriesSample[] = []
  const splits: ActivitySplit[] = []

  let nextSplitKm = 1
  let splitStartDistM = 0
  let splitStartSec = 0
  let emaSpeed = 0

  if (lastElevRef !== null) {
    elevationSamples.push({ sec: 0, value: Math.round(lastElevRef) })
  }

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!
    const cur = points[i]!
    const dtSec = Math.max(0.25, (cur.ts - prev.ts) / 1000)
    const elapsedSec = Math.max(0, Math.round((cur.ts - startTs) / 1000))
    const dM = haversineMeters(prev.lat, prev.lng, cur.lat, cur.lng)
    const rawKmh = (dM / dtSec) * 3.6
    const sensorKmh =
      cur.speedMs !== null && cur.speedMs !== undefined && Number.isFinite(cur.speedMs) && cur.speedMs >= 0
        ? cur.speedMs * 3.6
        : rawKmh
    const kmh = Math.min(95, Math.max(0, sensorKmh * 0.6 + rawKmh * 0.4))

    totalM += dM
    emaSpeed = i === 1 ? kmh : emaSpeed * 0.72 + kmh * 0.28
    if (emaSpeed > maxKmh) maxKmh = emaSpeed

    // Sample series (downsampled nicely to keep DB lightweight)
    if (speedSamples.length === 0 || elapsedSec - speedSamples.at(-1)!.sec >= 5 || i === points.length - 1) {
      speedSamples.push({ sec: elapsedSec, value: Math.round(emaSpeed * 100) / 100 })
    }

    if (typeof cur.alt === 'number' && Number.isFinite(cur.alt)) {
      if (lastElevRef === null) {
        lastElevRef = cur.alt
      } else {
        const diff = cur.alt - lastElevRef
        if (Math.abs(diff) >= 2.5) {
          if (diff > 0) elevGain += diff
          lastElevRef = cur.alt
        }
      }
      if (elevationSamples.length === 0 || elapsedSec - elevationSamples.at(-1)!.sec >= 8 || i === points.length - 1) {
        elevationSamples.push({ sec: elapsedSec, value: Math.round(cur.alt) })
      }
    }

    // Complete 1 km splits
    while (totalM >= nextSplitKm * 1000) {
      const splitSec = Math.max(1, elapsedSec - splitStartSec)
      const splitDistKm = 1
      const splitKmh = (splitDistKm / (splitSec / 3600))
      splits.push({
        distanceKm: nextSplitKm,
        splitSec,
        totalSec: elapsedSec,
        speedKmh: Math.round(splitKmh * 100) / 100,
        paceMinPerKm: Math.round((splitSec / 60) * 100) / 100,
      })
      splitStartDistM = nextSplitKm * 1000
      splitStartSec = elapsedSec
      nextSplitKm += 1
    }
  }

  // Trailing partial split (matching Google Fit "2.36 km · 11.97 km/h · 10:25")
  const totalSec = Math.max(1, Math.round((points.at(-1)!.ts - startTs) / 1000))
  const remM = totalM - splitStartDistM
  if (remM >= 80 && totalM >= 200) {
    const remKm = remM / 1000
    const splitSec = Math.max(1, totalSec - splitStartSec)
    splits.push({
      distanceKm: Math.round((totalM / 1000) * 100) / 100,
      splitSec,
      totalSec,
      speedKmh: Math.round((remKm / (splitSec / 3600)) * 100) / 100,
      paceMinPerKm: Math.round((splitSec / 60 / remKm) * 100) / 100,
    })
  }

  const distanceKm = Math.round((totalM / 1000) * 100) / 100
  const avgSpeedKmh = totalSec > 0 ? Math.round((distanceKm / (totalSec / 3600)) * 100) / 100 : 0

  return {
    distanceKm,
    elevationGainM: Math.round(elevGain),
    avgSpeedKmh,
    maxSpeedKmh: Math.round(maxKmh * 100) / 100,
    splits,
    speedSamples: speedSamples.slice(-120),
    elevationSamples: elevationSamples.slice(-120),
  }
}

/**
 * Multi-sensor motion state classifier (Google Fit-inspired fusion).
 * Detects cycling / vehicle so steps are suppressed when riding on wheels!
 */
export function classifyMotionState(opts: {
  gpsSpeedKmh?: number | null
  cadenceSpm?: number
  accelVariance?: number
}): MotionState {
  const spd = opts.gpsSpeedKmh ?? null
  const cad = opts.cadenceSpm ?? 0

  if (spd !== null && Number.isFinite(spd)) {
    // High speed with zero/minimal walking rhythm => vehicle or fast cycling
    if (spd >= 28) return 'vehicle'
    if (spd >= 11.5 && cad < 125) return 'cycling'
    if (spd >= 8.2 && cad < 90) return 'cycling'
    if (spd >= 7.2 && cad >= 130) return 'running'
    if (spd >= 2.2 && cad >= 45) return 'walking'
    if (spd >= 11) return 'cycling'
    if (spd < 1.2 && cad < 25) return 'still'
  }

  if (cad >= 132) return 'running'
  if (cad >= 45) return 'walking'
  return 'still'
}

/**
 * Google Fit-inspired rhythmic step detector with a 4-step confirmation gate.
 * Rejects bike handlebar vibrations, random phone shakes, and car potholes while
 * locking onto steady human gait rhythm (step intervals 260–1,400 ms, low jitter).
 */
export class RhythmicStepDetector {
  private gravity: number | null = null
  private smoothWin: number[] = []
  private above = false
  private lastPeakAt = 0
  private pendingIntervals: number[] = []
  private pendingSteps = 0
  private confirmed = false
  private recentSteps: number[] = []
  private varianceWin: number[] = []
  private threshold: number

  constructor(sensitivity: 'low' | 'normal' | 'high' = 'normal') {
    this.threshold = sensitivity === 'low' ? 2.2 : sensitivity === 'high' ? 1.15 : 1.55
  }

  setSensitivity(sensitivity: 'low' | 'normal' | 'high') {
    this.threshold = sensitivity === 'low' ? 2.2 : sensitivity === 'high' ? 1.15 : 1.55
  }

  reset() {
    this.gravity = null
    this.smoothWin = []
    this.above = false
    this.lastPeakAt = 0
    this.pendingIntervals = []
    this.pendingSteps = 0
    this.confirmed = false
    this.recentSteps = []
    this.varianceWin = []
  }

  /**
   * Returns how many *newly confirmed* steps to add (0, 1, or 4 when the gate unlocks).
   * Pass `suppress = true` during cycling/vehicle states to pause counting cleanly.
   */
  sample(x: number, y: number, z: number, timestampMs: number, suppress = false): number {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return 0
    const mag = Math.sqrt(x * x + y * y + z * z)
    if (this.gravity === null) {
      this.gravity = mag
      return 0
    }
    this.gravity = 0.88 * this.gravity + 0.12 * mag
    const linear = mag - this.gravity

    this.varianceWin.push(linear)
    if (this.varianceWin.length > 25) this.varianceWin.shift()

    if (suppress) {
      this.confirmed = false
      this.pendingSteps = 0
      this.pendingIntervals = []
      return 0
    }

    // Reject violent drops / taps
    if (Math.abs(linear) > 16) return 0

    this.smoothWin.push(linear)
    if (this.smoothWin.length > 3) this.smoothWin.shift()
    const smoothed = this.smoothWin.reduce((a, b) => a + b, 0) / this.smoothWin.length

    if (!this.above && smoothed >= this.threshold) {
      this.above = true
      const gap = this.lastPeakAt === 0 ? 0 : timestampMs - this.lastPeakAt

      // Too fast = bike/engine vibration or double-bounce
      if (this.lastPeakAt > 0 && gap < 260) return 0

      // Long pause resets the rhythmic confirmation gate
      if (gap > 1600) {
        this.confirmed = false
        this.pendingSteps = 1
        this.pendingIntervals = []
        this.lastPeakAt = timestampMs
        return 0
      }

      this.lastPeakAt = timestampMs

      if (gap > 0) {
        this.pendingIntervals.push(gap)
        if (this.pendingIntervals.length > 6) this.pendingIntervals.shift()
      }

      if (this.confirmed) {
        this.recentSteps.push(timestampMs)
        this.recentSteps = this.recentSteps.filter((t) => timestampMs - t <= 10_000)
        return 1
      }

      this.pendingSteps += 1
      if (this.pendingSteps >= 4 && this.pendingIntervals.length >= 3) {
        const avg = this.pendingIntervals.reduce((a, b) => a + b, 0) / this.pendingIntervals.length
        const variance =
          this.pendingIntervals.reduce((a, b) => a + (b - avg) * (b - avg), 0) / this.pendingIntervals.length
        const cv = Math.sqrt(variance) / Math.max(1, avg)
        // Human walking/running cadence is regular (CV <= 0.38). Random bumps/vibration fail this gate!
        if (cv <= 0.38) {
          this.confirmed = true
          const unlocked = this.pendingSteps
          this.pendingSteps = 0
          this.recentSteps.push(timestampMs)
          this.recentSteps = this.recentSteps.filter((t) => timestampMs - t <= 10_000)
          return unlocked
        }
        // Keep searching from latest 2 beats
        this.pendingIntervals = this.pendingIntervals.slice(-2)
        this.pendingSteps = 2
      }
      return 0
    }

    if (this.above && smoothed <= this.threshold * 0.35) {
      this.above = false
    }
    return 0
  }

  getCadence(nowMs: number): number {
    this.recentSteps = this.recentSteps.filter((t) => nowMs - t <= 10_000)
    if (this.recentSteps.length < 2) return 0
    const spanSec = Math.max(1, (nowMs - this.recentSteps[0]!) / 1000)
    if (nowMs - this.recentSteps.at(-1)! > 3_500) return 0
    return Math.round(((this.recentSteps.length - 1) / spanSec) * 60)
  }

  getAccelVariance(): number {
    if (this.varianceWin.length < 4) return 0
    const mean = this.varianceWin.reduce((a, b) => a + b, 0) / this.varianceWin.length
    return this.varianceWin.reduce((a, b) => a + (b - mean) * (b - mean), 0) / this.varianceWin.length
  }
}

/** Format pace as mm:ss /km (e.g. 5:24 /km). */
export function formatPaceMinKm(speedKmh: number): string {
  if (!Number.isFinite(speedKmh) || speedKmh <= 0.5) return '—'
  const minPerKm = 60 / speedKmh
  const mins = Math.floor(minPerKm)
  const secs = Math.round((minPerKm - mins) * 60)
  return `${secs === 60 ? mins + 1 : mins}:${String(secs === 60 ? 0 : secs).padStart(2, '0')} /km`
}

/** Downsample route points to max N points while keeping start and end intact. */
export function downsampleRoute(points: GpsTrackPoint[], maxPoints = 240): GpsTrackPoint[] {
  if (points.length <= maxPoints) return points
  const step = (points.length - 1) / (maxPoints - 1)
  const out: GpsTrackPoint[] = []
  for (let i = 0; i < maxPoints - 1; i++) {
    out.push(points[Math.round(i * step)]!)
  }
  out.push(points.at(-1)!)
  return out
}

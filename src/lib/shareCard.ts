import { APP_NAME, APP_SLUG } from './app.ts'
import { getAccent } from './theme.ts'
import type { WeightUnitPref, WorkoutSession } from './workoutData.ts'
import { formatVolume, formatWorkoutDuration } from './workoutFormat.ts'

function drawRounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, Math.min(r, h / 2))
  c.fill()
}

function drawBackdrop(c: CanvasRenderingContext2D, accent: string) {
  const bg = c.createLinearGradient(0, 0, 1080, 1350)
  bg.addColorStop(0, '#071c1b')
  bg.addColorStop(0.5, '#050811')
  bg.addColorStop(1, '#08152b')
  c.fillStyle = bg
  c.fillRect(0, 0, 1080, 1350)

  const glow = c.createRadialGradient(240, 260, 40, 240, 260, 620)
  glow.addColorStop(0, `${accent}3a`)
  glow.addColorStop(1, `${accent}00`)
  c.fillStyle = glow
  c.fillRect(0, 0, 1080, 1350)

  const glow2 = c.createRadialGradient(900, 1040, 20, 900, 1040, 520)
  glow2.addColorStop(0, '#3b82f628')
  glow2.addColorStop(1, '#3b82f600')
  c.fillStyle = glow2
  c.fillRect(0, 0, 1080, 1350)
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}

export async function shareOrDownloadBlob(blob: Blob, filename: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch {
      /* user cancelled or fallback to download */
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}

export async function renderWorkoutShareCard(
  session: WorkoutSession,
  unit: WeightUnitPref,
  muscles: string[],
): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const c = canvas.getContext('2d')
  if (!c) return null

  const accent = getAccent()
  drawBackdrop(c, accent)

  const text = (s: string, x: number, y: number, size: number, color = '#f4f4f5', weight = 'bold') => {
    c.fillStyle = color
    c.font = `${weight} ${size}px ui-sans-serif, system-ui, -apple-system, sans-serif`
    c.fillText(s, x, y)
  }

  text(`${APP_NAME}.`, 72, 132, 72, accent)
  const dateStr = new Date(session.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  text(`WORKOUT SUMMARY  ·  ${dateStr}`, 72, 192, 28, '#a1a1aa', '600')

  text(session.name.slice(0, 26), 72, 300, 68, '#ffffff')
  if (muscles.length) {
    text(muscles.slice(0, 4).join('  ·  '), 72, 360, 32, '#d4d4d8', '500')
  }

  const stats: [string, string][] = [
    ['TOTAL VOLUME', formatVolume(session.totalVolumeKg, unit)],
    ['DURATION', formatWorkoutDuration(session.durationSec)],
    ['COMPLETED SETS', String(session.completedSets)],
    ['EST. BURN', `${Math.round(session.caloriesBurned)} kcal`],
  ]

  stats.forEach(([label, value], i) => {
    const x = 72 + (i % 2) * 484
    const y = 440 + Math.floor(i / 2) * 240
    drawRounded(c, x, y, 452, 206, 32, 'rgba(255,255,255,0.065)')
    c.strokeStyle = 'rgba(255,255,255,0.12)'
    c.lineWidth = 2
    c.beginPath()
    c.roundRect(x, y, 452, 206, 32)
    c.stroke()
    text(value, x + 40, y + 110, 64, '#ffffff')
    text(label, x + 40, y + 162, 24, '#a1a1aa', '600')
  })

  if ((session.prCount ?? 0) > 0) {
    drawRounded(c, 72, 956, 936, 118, 28, `${accent}22`)
    c.strokeStyle = `${accent}66`
    c.lineWidth = 2
    c.beginPath()
    c.roundRect(72, 956, 936, 118, 28)
    c.stroke()
    text(`${session.prCount} Personal Record${session.prCount === 1 ? '' : 's'} hit this session`, 112, 1028, 38, accent)
  }

  text(`Logged offline with ${APP_NAME}`, 72, 1255, 28, '#71717a', '500')
  return canvasToPngBlob(canvas)
}

export async function renderStreakShareCard({
  streak,
  best,
  avgKcal,
  avgProtein,
  workouts7d,
  rangeLabel,
}: {
  streak: number
  best: number
  avgKcal: number
  avgProtein: number
  workouts7d: number
  rangeLabel: string
}): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const c = canvas.getContext('2d')
  if (!c) return null

  const accent = getAccent()
  drawBackdrop(c, accent)

  const text = (s: string, x: number, y: number, size: number, color = '#f4f4f5', weight = 'bold') => {
    c.fillStyle = color
    c.font = `${weight} ${size}px ui-sans-serif, system-ui, -apple-system, sans-serif`
    c.fillText(s, x, y)
  }

  text(`${APP_NAME}.`, 72, 132, 72, accent)
  text(rangeLabel, 72, 192, 30, '#a1a1aa', '600')

  c.textAlign = 'center'
  drawRounded(c, 190, 260, 700, 390, 48, 'rgba(255,255,255,0.055)')
  c.strokeStyle = `${accent}55`
  c.lineWidth = 3
  c.beginPath()
  c.roundRect(190, 260, 700, 390, 48)
  c.stroke()
  text(`${streak}`, 540, 480, 178, accent)
  text(`DAY LOGGING STREAK`, 540, 558, 34, '#ffffff', '700')
  text(`Personal best: ${best} days`, 540, 610, 28, '#a1a1aa', '500')
  c.textAlign = 'left'

  const tiles: [string, string][] = [
    ['AVG CALORIES', `${Math.round(avgKcal)} kcal`],
    ['AVG PROTEIN', `${Math.round(avgProtein)} g`],
    ['WORKOUTS (7D)', `${workouts7d}`],
    ['CONSISTENCY', streak >= 7 ? 'Locked in' : 'Building'],
  ]
  tiles.forEach(([label, value], i) => {
    const x = 72 + (i % 2) * 484
    const y = 710 + Math.floor(i / 2) * 230
    drawRounded(c, x, y, 452, 198, 32, 'rgba(255,255,255,0.065)')
    text(value, x + 40, y + 105, 58, '#ffffff')
    text(label, x + 40, y + 158, 24, '#a1a1aa', '600')
  })

  text(`Tracked privately on-device with ${APP_NAME}`, 72, 1255, 28, '#71717a', '500')
  return canvasToPngBlob(canvas)
}

export const workoutShareFilename = (name: string) =>
  `${APP_SLUG}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}.png`

export const streakShareFilename = () => `${APP_SLUG}-streak.png`

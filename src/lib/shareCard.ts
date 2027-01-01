import { APP_NAME, APP_SLUG } from './app.ts'
import type { WeightUnitPref, WorkoutSession } from './workoutData.ts'
import { formatVolume, formatWeight, formatWorkoutDuration } from './workoutMath.ts'
import { buildSessionSummaryInsights, type SessionSummaryInsights } from './workoutSummaryInsights.ts'

export type PosterFormat = 'post' | 'story'
export type PosterTheme = 'dark' | 'light'
export type PosterDetail = 'simple' | 'pro'

export interface PosterOptions {
  format?: PosterFormat
  theme?: PosterTheme
  detail?: PosterDetail
}

function getWeightComparison(totalVolumeKg: number): string {
  if (totalVolumeKg >= 12000) {
    const cars = Math.max(1, Math.round(totalVolumeKg / 1400))
    return `About the weight of ${cars} compact car${cars === 1 ? '' : 's'}`
  }
  if (totalVolumeKg >= 3500) {
    const elephants = (totalVolumeKg / 4500).toFixed(1).replace(/\.0$/, '')
    return `Roughly ${elephants} elephant${elephants === '1' ? '' : 's'} worth of weight`
  }
  if (totalVolumeKg >= 1000) {
    const scooters = Math.max(1, Math.round(totalVolumeKg / 120))
    return `About the weight of ${scooters} scooters`
  }
  if (totalVolumeKg >= 150) {
    const people = Math.max(1, Math.round(totalVolumeKg / 70))
    return `Like lifting ${people} adult${people === 1 ? '' : 's'}`
  }
  return 'Every rep counts — consistency builds strength'
}

interface Palette {
  bg1: string
  bg2: string
  keyGlow: string
  frame: string
  rule: string
  ruleSoft: string
  ink: string
  sub: string
  muted: string
  faint: string
  cardBg: string
  cardBorder: string
  gold: string
  goldBg: string
  goldBorder: string
  barShades: string[]
}

function getPalette(theme: PosterTheme): Palette {
  if (theme === 'light') {
    return {
      bg1: '#faf9f6',
      bg2: '#f0eee8',
      keyGlow: 'rgba(24, 24, 27, 0.04)',
      frame: 'rgba(24, 24, 27, 0.09)',
      rule: 'rgba(24, 24, 27, 0.14)',
      ruleSoft: 'rgba(24, 24, 27, 0.07)',
      ink: '#09090b',
      sub: '#3f3f46',
      muted: '#71717a',
      faint: '#a1a1aa',
      cardBg: 'rgba(24, 24, 27, 0.04)',
      cardBorder: 'rgba(24, 24, 27, 0.10)',
      gold: '#9a6b15',
      goldBg: 'rgba(180, 130, 35, 0.09)',
      goldBorder: 'rgba(180, 130, 35, 0.35)',
      barShades: ['#18181b', '#52525b', '#a1a1aa', '#d4d4d8'],
    }
  }
  return {
    bg1: '#0c0c10',
    bg2: '#060608',
    keyGlow: 'rgba(255, 255, 255, 0.07)',
    frame: 'rgba(255, 255, 255, 0.08)',
    rule: 'rgba(255, 255, 255, 0.14)',
    ruleSoft: 'rgba(255, 255, 255, 0.07)',
    ink: '#ffffff',
    sub: '#d4d4d8',
    muted: '#8e8e98',
    faint: '#52525b',
    cardBg: 'rgba(255, 255, 255, 0.045)',
    cardBorder: 'rgba(255, 255, 255, 0.11)',
    gold: '#e5be6a',
    goldBg: 'rgba(229, 190, 106, 0.08)',
    goldBorder: 'rgba(229, 190, 106, 0.38)',
    barShades: ['#f4f4f5', '#a1a1aa', '#52525b', '#27272a'],
  }
}

function drawCanvasBackdrop(c: CanvasRenderingContext2D, w: number, h: number, p: Palette, hasPr: boolean) {
  const bg = c.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, p.bg1)
  bg.addColorStop(1, p.bg2)
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)

  const glow = c.createRadialGradient(w * 0.25, h * 0.08, 20, w * 0.25, h * 0.08, w * 0.85)
  glow.addColorStop(0, p.keyGlow)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = glow
  c.fillRect(0, 0, w, h)

  if (hasPr) {
    const pg = c.createRadialGradient(w * 0.78, h * 0.56, 20, w * 0.78, h * 0.56, w * 0.55)
    pg.addColorStop(0, p.goldBg)
    pg.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = pg
    c.fillRect(0, 0, w, h)
  }

  c.strokeStyle = p.frame
  c.lineWidth = 1.5
  c.strokeRect(32, 32, w - 64, h - 64)
}

function drawLine(c: CanvasRenderingContext2D, x: number, y: number, w: number, color: string) {
  c.fillStyle = color
  c.fillRect(x, y, w, 1.5)
}

function setFont(c: CanvasRenderingContext2D, size: number, weight = '600', tracking = '0px') {
  c.font = `${weight} ${size}px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
  if ('letterSpacing' in c) {
    ;(c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = tracking
  }
}

function fitText(c: CanvasRenderingContext2D, raw: string, maxWidth: number): string {
  if (c.measureText(raw).width <= maxWidth) return raw
  let out = raw
  while (out.length > 3 && c.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out.trimEnd()}…`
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
  providedInsights?: SessionSummaryInsights,
  options: PosterOptions = {},
): Promise<Blob | null> {
  const format: PosterFormat = options.format ?? 'post'
  const theme: PosterTheme = options.theme ?? 'dark'
  const detail: PosterDetail = options.detail ?? 'simple'

  const W = 1080
  const H = format === 'story' ? 1920 : 1350
  const PAD = 82
  const INNER = W - PAD * 2

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')
  if (!c) return null

  const insights = providedInsights ?? buildSessionSummaryInsights(session, [], [], unit)
  const hasPr = insights.prTotalCount > 0 || insights.prHighlights.length > 0
  const p = getPalette(theme)
  drawCanvasBackdrop(c, W, H, p, hasPr)

  const txt = (
    s: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = '700',
    align: CanvasTextAlign = 'left',
    tracking = '0px',
  ) => {
    c.textAlign = align
    c.fillStyle = color
    setFont(c, size, weight, tracking)
    c.fillText(s, x, y)
  }

  const dateStr = new Date(session.startedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  // Vertical scale offset for generous Story framing
  const topY = format === 'story' ? 190 : 112
  const footerY = H - (format === 'story' ? 140 : 84)

  // ── Minimal Header ────────────────────────────────────────
  txt(APP_NAME, PAD, topY, 38, p.ink, '800', 'left', '1px')
  txt(dateStr, W - PAD, topY - 2, 24, p.muted, '500', 'right')
  drawLine(c, PAD, topY + 36, INNER, p.rule)

  // ── Human Title Block ─────────────────────────────────────
  const heroY = topY + (format === 'story' ? 130 : 96)
  txt(insights.splitLabel.toUpperCase(), PAD, heroY, 22, p.muted, '700', 'left', '3px')

  const rawTitle = session.name.trim() || `${insights.splitLabel} Complete`
  const titleSize = rawTitle.length > 20 ? 64 : 78
  setFont(c, titleSize, '800', '-1.5px')
  txt(fitText(c, rawTitle, INNER), PAD, heroY + 86, titleSize, p.ink, '800', 'left', '-1.5px')

  const exCount = insights.exercisesPerformed.length
  const subtitleParts = [
    `${exCount} exercise${exCount === 1 ? '' : 's'}`,
    `${session.completedSets} sets done`,
  ]
  if ((session.skippedSets ?? 0) > 0) subtitleParts.push(`${session.skippedSets} skipped`)
  txt(subtitleParts.join('   ·   '), PAD, heroY + 138, 28, p.sub, '500')

  // ── Clean Monumental Metrics ──────────────────────────────
  if (detail === 'simple') {
    const statY = heroY + (format === 'story' ? 280 : 214)

    // Primary hero number: Total weight lifted + relatable comparison
    txt(formatVolume(session.totalVolumeKg, unit), PAD, statY + 72, 106, p.ink, '800', 'left', '-2px')
    txt('total weight lifted', PAD, statY + 114, 26, p.muted, '500')
    txt(getWeightComparison(session.totalVolumeKg), PAD, statY + 150, 22, p.sub, '500')

    drawLine(c, PAD, statY + 190, INNER, p.ruleSoft)

    // Side-by-side simple secondary pair: Time & Calories
    const pairY = statY + 278
    txt(formatWorkoutDuration(session.durationSec), PAD, pairY, 62, p.ink, '800', 'left', '-1px')
    const timeCaption =
      session.totalRestSec && session.totalRestSec >= 60
        ? `time  ·  ${formatWorkoutDuration(session.activeSec ?? Math.max(0, session.durationSec - session.totalRestSec))} active, ${formatWorkoutDuration(session.totalRestSec)} rest`
        : 'time spent working out'
    txt(timeCaption, PAD, pairY + 42, 23, p.muted, '500')

    const midX = PAD + INNER * 0.56
    c.fillStyle = p.ruleSoft
    c.fillRect(midX - 36, pairY - 52, 1.5, 106)

    txt(`${Math.round(session.caloriesBurned)} kcal`, midX, pairY, 62, p.ink, '800', 'left', '-1px')
    txt('estimated energy burned', midX, pairY + 42, 23, p.muted, '500')

    // ── Single Clean Highlight Moment ─────────────────────────
    const spotY = pairY + (format === 'story' ? 140 : 96)
    const spotlight = insights.prHighlights[0] ?? insights.topLift
    if (spotlight) {
      const boxH = 148
      c.fillStyle = hasPr ? p.goldBg : p.cardBg
      c.beginPath()
      c.roundRect(PAD, spotY, INNER, boxH, 24)
      c.fill()
      c.strokeStyle = hasPr ? p.goldBorder : p.cardBorder
      c.lineWidth = 1.5
      c.beginPath()
      c.roundRect(PAD, spotY, INNER, boxH, 24)
      c.stroke()

      const badge = hasPr
        ? `★  New Personal Best${insights.prTotalCount > 1 ? ` (${insights.prTotalCount} total)` : ''}`
        : 'Strongest Lift Today'
      txt(badge, PAD + 36, spotY + 46, 22, hasPr ? p.gold : p.muted, '700')

      setFont(c, 36, '800')
      txt(fitText(c, spotlight.name, INNER - 280), PAD + 36, spotY + 98, 36, p.ink, '800')

      const deltaLine =
        spotlight.prKinds.includes('weight') && spotlight.previousBestWeightKg > 0
          ? `Beat your previous best of ${formatWeight(spotlight.previousBestWeightKg, unit)}`
          : `${spotlight.workingSets} sets completed`
      txt(deltaLine, PAD + 36, spotY + 128, 20, p.muted, '500')

      const bestVal = spotlight.topWeightKg > 0 ? formatWeight(spotlight.topWeightKg, unit) : spotlight.topSetLabel
      txt(bestVal, W - PAD - 36, spotY + 98, 40, hasPr ? p.gold : p.ink, '800', 'right')
    }

    // ── Friendly Muscle Bars + Compact Move Names ─────────────
    const musY = spotY + (spotlight ? (format === 'story' ? 236 : 200) : 40)
    const shares = (insights.muscleShare.length > 0
      ? insights.muscleShare
      : muscles.slice(0, 3).map((label) => ({ label, pct: Math.round(100 / Math.max(1, Math.min(3, muscles.length))), sets: 0 }))
    ).slice(0, 3)

    if (shares.length > 0) {
      txt('MAIN FOCUS', PAD, musY, 19, p.muted, '700', 'left', '2.5px')
      const barY = musY + 22
      const gap = 8
      const sumPct = shares.reduce((s, r) => s + r.pct, 0) || 100
      let bx = PAD
      shares.forEach((m, i) => {
        const sw = Math.max(24, ((INNER - gap * (shares.length - 1)) * m.pct) / sumPct)
        c.fillStyle = p.barShades[i] ?? p.barShades[2]!
        c.beginPath()
        c.roundRect(bx, barY, Math.min(sw, W - PAD - bx), 14, 7)
        c.fill()
        bx += sw + gap
      })
      const legText = shares.map((m) => `${m.label} ${m.pct}%`).join('   ·   ')
      txt(legText, PAD, barY + 48, 23, p.sub, '500')
    }

    if (insights.exercisesPerformed.length > 0) {
      const namesY = musY + (format === 'story' ? 160 : 126)
      const shown = insights.exercisesPerformed.slice(0, 4).map((e) => e.name.replace(/\s*\([^)]*\)/g, '').trim())
      const more = Math.max(0, insights.exercisesPerformed.length - shown.length)
      const line = `${shown.join('  ·  ')}${more > 0 ? `  +${more} more` : ''}`
      setFont(c, 22, '500')
      txt(fitText(c, line, INNER), PAD, namesY, 22, p.muted, '500')
    }
  } else {
    // ── Pro Stats View (for lifters who want sets, top set & e1RM) ──
    const kpiY = heroY + 186
    drawLine(c, PAD, kpiY, INNER, p.rule)
    drawLine(c, PAD, kpiY + 128, INNER, p.rule)

    const kpis: [string, string][] = [
      ['VOLUME', formatVolume(session.totalVolumeKg, unit)],
      ['TIME', formatWorkoutDuration(session.durationSec)],
      ['SETS / REPS', `${session.completedSets} / ${insights.totalReps || '—'}`],
      ['BURN', `${Math.round(session.caloriesBurned)} kcal`],
    ]
    const colW = INNER / 4
    kpis.forEach(([label, val], i) => {
      const cx = PAD + i * colW
      if (i > 0) {
        c.fillStyle = p.ruleSoft
        c.fillRect(cx, kpiY + 22, 1.5, 84)
      }
      const tx = i === 0 ? cx : cx + 22
      txt(label, tx, kpiY + 42, 17, p.muted, '700', 'left', '2px')
      setFont(c, 34, '800')
      txt(fitText(c, val, colW - 28), tx, kpiY + 94, 34, p.ink, '800')
    })

    const subBits: string[] = []
    if (session.totalRestSec && session.totalRestSec > 0) {
      subBits.push(`Active ${formatWorkoutDuration(session.activeSec ?? Math.max(0, session.durationSec - session.totalRestSec))}`)
      subBits.push(`Rest ${formatWorkoutDuration(session.totalRestSec)}`)
    }
    if (insights.avgVolumePerSetKg > 0) subBits.push(`Avg ${formatWeight(insights.avgVolumePerSetKg, unit)}/set`)
    if (insights.volumePerMinKg > 0) subBits.push(`Pace ${formatWeight(insights.volumePerMinKg, unit)}/min`)
    if (subBits.length > 0) {
      txt(subBits.join('  ·  '), PAD, kpiY + 162, 19, p.muted, '600', 'left', '1px')
    }

    const listTop = kpiY + 222
    txt('EXERCISES', PAD, listTop, 19, p.muted, '700', 'left', '2px')
    txt('SETS · BEST · EST. 1RM', W - PAD, listTop, 19, p.muted, '600', 'right', '1.5px')
    drawLine(c, PAD, listTop + 18, INNER, p.rule)

    const maxRows = format === 'story' ? 12 : 8
    const rows = insights.exercisesPerformed.slice(0, maxRows)
    const hidden = Math.max(0, insights.exercisesPerformed.length - rows.length)
    const rowStep = format === 'story' ? 68 : 54

    rows.forEach((row, i) => {
      const ry = listTop + 28 + i * rowStep + 34
      const isRowPr = row.prKinds.length > 0
      txt(String(i + 1).padStart(2, '0'), PAD, ry, 19, p.faint, '700')
      const rightStr = row.bestE1RMKg > 0
        ? `${row.completedSets}× · ${row.topSetLabel} · ${formatWeight(row.bestE1RMKg, unit)}`
        : `${row.completedSets}× · ${row.topSetLabel}`
      setFont(c, 21, '600')
      const rightW = c.measureText(rightStr).width
      const maxNameW = Math.max(160, INNER - 52 - rightW - (isRowPr ? 54 : 0) - 20)
      setFont(c, 23, '600')
      const safeName = fitText(c, row.name, maxNameW)
      txt(safeName, PAD + 44, ry, 23, p.ink, '600')
      if (isRowPr) {
        txt('★ PR', PAD + 44 + c.measureText(safeName).width + 12, ry - 1, 17, p.gold, '800')
      }
      txt(rightStr, W - PAD, ry, 21, isRowPr ? p.gold : p.sub, isRowPr ? '700' : '500', 'right')
      if (i < rows.length - 1) {
        drawLine(c, PAD, ry + Math.round(rowStep * 0.34), INNER, p.ruleSoft)
      }
    })

    if (hidden > 0) {
      txt(`+ ${hidden} more exercise${hidden === 1 ? '' : 's'}`, PAD + 44, listTop + 28 + rows.length * rowStep + 26, 20, p.muted, '500')
    }
  }

  // ── Clean Footer ──────────────────────────────────────────
  drawLine(c, PAD, footerY - 38, INNER, p.ruleSoft)
  txt(`Logged with ${APP_NAME}`, PAD, footerY, 22, p.muted, '600')
  txt(detail === 'simple' ? 'WORKOUT SUMMARY' : 'PRO BREAKDOWN', W - PAD, footerY, 19, p.faint, '700', 'right', '2px')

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
  const W = 1080
  const H = 1350
  const PAD = 82
  const INNER = W - PAD * 2

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')
  if (!c) return null

  const p = getPalette('dark')
  drawCanvasBackdrop(c, W, H, p, streak >= 7)

  const txt = (
    s: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = '700',
    align: CanvasTextAlign = 'left',
    tracking = '0px',
  ) => {
    c.textAlign = align
    c.fillStyle = color
    setFont(c, size, weight, tracking)
    c.fillText(s, x, y)
  }

  txt(APP_NAME, PAD, 114, 38, p.ink, '800', 'left', '1px')
  txt(rangeLabel, W - PAD, 112, 24, p.muted, '500', 'right')
  drawLine(c, PAD, 148, INNER, p.rule)

  txt(`${streak}`, W / 2, 470, 220, p.ink, '800', 'center', '-4px')
  txt('DAY STREAK', W / 2, 540, 28, streak >= 7 ? p.gold : p.sub, '700', 'center', '4px')
  txt(`Best streak so far: ${best} days`, W / 2, 596, 26, p.muted, '500', 'center')

  const gTop = 710
  drawLine(c, PAD, gTop, INNER, p.rule)
  drawLine(c, PAD, gTop + 186, INNER, p.ruleSoft)
  drawLine(c, PAD, gTop + 372, INNER, p.rule)
  c.fillStyle = p.ruleSoft
  c.fillRect(W / 2, gTop + 26, 1.5, 320)

  const tiles: [string, string][] = [
    ['DAILY CALORIES', `${Math.round(avgKcal).toLocaleString()} kcal`],
    ['DAILY PROTEIN', `${Math.round(avgProtein)} g`],
    ['WORKOUTS THIS WEEK', `${workouts7d}`],
    ['MOMENTUM', streak >= 14 ? 'Unstoppable' : streak >= 7 ? 'Locked In' : 'Building'],
  ]
  tiles.forEach(([label, val], i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    const tx = PAD + col * (INNER / 2) + (col === 1 ? 48 : 8)
    const ty = gTop + row * 186
    txt(label, tx, ty + 62, 18, p.muted, '700', 'left', '2px')
    txt(val, tx, ty + 132, 48, p.ink, '800')
  })

  drawLine(c, PAD, H - 122, INNER, p.ruleSoft)
  txt(`Logged with ${APP_NAME}`, PAD, H - 84, 22, p.muted, '600')
  txt('CONSISTENCY', W - PAD, H - 84, 19, p.faint, '700', 'right', '2px')
  return canvasToPngBlob(canvas)
}

export const workoutShareFilename = (name: string) =>
  `${APP_SLUG}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}.png`

export const streakShareFilename = () => `${APP_SLUG}-streak.png`

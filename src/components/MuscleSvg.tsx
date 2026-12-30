import Body, { type ExtendedBodyPart, type Slug } from 'react-muscle-highlighter'
import {
  Activity,
  Anchor,
  Cable,
  CircleDot,
  Cog,
  Disc,
  Dumbbell,
  Minus,
  MoreHorizontal,
  User,
} from 'lucide-react'
import type { EquipmentId, FocusMuscle, MuscleId } from '../lib/workoutData.ts'

/** All anatomical slugs present in react-muscle-highlighter's front & back vector assets. */
const ALL_BODY_SLUGS: Slug[] = [
  'abs',
  'adductors',
  'ankles',
  'biceps',
  'calves',
  'chest',
  'deltoids',
  'feet',
  'forearm',
  'gluteal',
  'hamstring',
  'hands',
  'hair',
  'head',
  'knees',
  'lower-back',
  'neck',
  'obliques',
  'quadriceps',
  'tibialis',
  'trapezius',
  'triceps',
  'upper-back',
]

/** Maps Dietro's MuscleId union to react-muscle-highlighter's anatomical SVG slugs. */
export const MUSCLE_TO_SLUGS: Record<MuscleId, Slug[]> = {
  abdominals: ['abs', 'obliques'],
  abductors: ['gluteal'],
  adductors: ['adductors'],
  biceps: ['biceps'],
  calves: ['calves'],
  chest: ['chest'],
  forearms: ['forearm'],
  glutes: ['gluteal'],
  hamstrings: ['hamstring'],
  lats: ['upper-back'],
  lower_back: ['lower-back'],
  neck: ['neck'],
  quadriceps: ['quadriceps'],
  shoulders: ['deltoids'],
  traps: ['trapezius'],
  triceps: ['triceps'],
  upper_back: ['upper-back', 'trapezius'],
  cardio: ['quadriceps', 'calves', 'abs'],
  full_body: ['chest', 'abs', 'quadriceps', 'deltoids', 'biceps', 'upper-back', 'gluteal', 'hamstring', 'calves'],
  other: [],
}

/** Reverse map from SVG slug back to Dietro's human-readable label. */
export const SLUG_LABEL: Partial<Record<Slug, string>> = {
  abs: 'Abdominals',
  obliques: 'Obliques',
  adductors: 'Adductors',
  biceps: 'Biceps',
  calves: 'Calves',
  chest: 'Chest',
  deltoids: 'Shoulders',
  forearm: 'Forearms',
  gluteal: 'Glutes',
  hamstring: 'Hamstrings',
  'lower-back': 'Lower Back',
  neck: 'Neck',
  quadriceps: 'Quadriceps',
  tibialis: 'Tibialis',
  trapezius: 'Traps',
  triceps: 'Triceps',
  'upper-back': 'Upper Back',
}

function scaleBlueByIntensity(intensity: number): string {
  // Smooth electric-blue ramp matching active-workout volume depth
  if (intensity >= 0.85) return '#3b82f6'
  if (intensity >= 0.55) return '#2563eb'
  if (intensity >= 0.3) return '#1d4ed8'
  return '#1e40af'
}

/**
 * Explicitly overrides styles for every slug in react-muscle-highlighter so the library's
 * hardcoded #3f3f3f/#bebebe asset colors never bleed through on dark or light surfaces.
 */
export function buildBodyData(
  primary: MuscleId[],
  secondary: MuscleId[] = [],
  opts: {
    darkSurface: boolean
    primaryColor?: string
    secondaryColor?: string
    intensityByMuscle?: Partial<Record<MuscleId, number>>
  },
): ExtendedBodyPart[] {
  const { darkSurface, primaryColor, secondaryColor, intensityByMuscle } = opts
  const baseFill = darkSurface ? '#27272a' : '#cbd5e1'
  const baseStroke = darkSurface ? '#3f3f46' : '#94a3b8'
  const headFill = darkSurface ? '#2c2c32' : '#cbd5e1'
  const hairFill = darkSurface ? '#222228' : '#94a3b8'
  const strokeWidth = darkSurface ? 4 : 3.5

  const bySlug = new Map<Slug, ExtendedBodyPart>()
  for (const slug of ALL_BODY_SLUGS) {
    bySlug.set(slug, {
      slug,
      styles: {
        fill: slug === 'hair' ? hairFill : slug === 'head' ? headFill : baseFill,
        stroke: baseStroke,
        strokeWidth: slug === 'hair' ? 2 : strokeWidth,
      },
    })
  }

  const resolvedSecondary = secondaryColor ?? (darkSurface ? 'rgba(96, 165, 250, 0.45)' : '#f59e0b')
  const secStroke = darkSurface ? '#60a5fa' : '#d97706'
  for (const m of secondary) {
    for (const slug of MUSCLE_TO_SLUGS[m] ?? []) {
      bySlug.set(slug, {
        slug,
        intensity: 1,
        styles: {
          fill: resolvedSecondary,
          stroke: secStroke,
          strokeWidth: 3.5,
        },
      })
    }
  }

  for (const m of primary) {
    const intensity = intensityByMuscle?.[m]
    const fill =
      primaryColor ??
      (darkSurface
        ? intensity !== undefined
          ? scaleBlueByIntensity(intensity)
          : '#3b82f6'
        : '#ef4444')
    const pStroke = darkSurface ? '#60a5fa' : '#dc2626'
    for (const slug of MUSCLE_TO_SLUGS[m] ?? []) {
      bySlug.set(slug, {
        slug,
        intensity: 2,
        styles: {
          fill,
          stroke: pStroke,
          strokeWidth: 3.5,
        },
      })
    }
  }

  return [...bySlug.values()]
}

/**
 * High-fidelity anatomical front or back human muscle diagram powered by react-muscle-highlighter.
 * Supports male & female models, dark charcoal & clinical light palettes, and interactive tap inspection.
 */
export function MuscleFigure({
  view,
  primary = [],
  secondary = [],
  primaryColor,
  secondaryColor,
  intensityByMuscle,
  size = 56,
  gender = 'male',
  darkSurface = true,
  onPressSlug,
  className = '',
}: {
  view: 'front' | 'back'
  primary?: MuscleId[]
  secondary?: MuscleId[]
  primaryColor?: string
  secondaryColor?: string
  intensityByMuscle?: Partial<Record<MuscleId, number>>
  size?: number
  gender?: 'male' | 'female'
  darkSurface?: boolean
  onPressSlug?: (slug: Slug) => void
  className?: string
}) {
  const data = buildBodyData(primary, secondary, {
    darkSurface,
    primaryColor,
    secondaryColor,
    intensityByMuscle,
  })
  // react-muscle-highlighter renders width = 200 * scale, height = 400 * scale
  const scale = size / 200

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: Math.round(size * 2) }}
      aria-hidden={!onPressSlug}
    >
      <Body
        data={data}
        side={view}
        gender={gender}
        scale={scale}
        border={darkSurface ? '#3f3f46' : '#94a3b8'}
        defaultFill={darkSurface ? '#27272a' : '#cbd5e1'}
        defaultStroke={darkSurface ? '#3f3f46' : '#94a3b8'}
        defaultStrokeWidth={darkSurface ? 4 : 3.5}
        onBodyPartPress={
          onPressSlug
            ? (part) => {
                if (part.slug) onPressSlug(part.slug)
              }
            : undefined
        }
      />
    </div>
  )
}

/** Dual front/back anatomical body preview used in Workout header, Muscle Distribution sheet & Detail Muscles tab. */
export function DualMusclePreview({
  primary = [],
  secondary = [],
  primaryColor,
  secondaryColor,
  intensityByMuscle,
  size = 38,
  gender = 'male',
  darkSurface = true,
  gapClass = 'gap-1',
  onPressSlug,
}: {
  primary?: MuscleId[]
  secondary?: MuscleId[]
  primaryColor?: string
  secondaryColor?: string
  intensityByMuscle?: Partial<Record<MuscleId, number>>
  size?: number
  gender?: 'male' | 'female'
  darkSurface?: boolean
  gapClass?: string
  onPressSlug?: (slug: Slug) => void
}) {
  return (
    <div className={`inline-flex items-center ${gapClass}`} aria-hidden={!onPressSlug}>
      <MuscleFigure
        view="front"
        primary={primary}
        secondary={secondary}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        intensityByMuscle={intensityByMuscle}
        size={size}
        gender={gender}
        darkSurface={darkSurface}
        onPressSlug={onPressSlug}
      />
      <MuscleFigure
        view="back"
        primary={primary}
        secondary={secondary}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        intensityByMuscle={intensityByMuscle}
        size={size}
        gender={gender}
        darkSurface={darkSurface}
        onPressSlug={onPressSlug}
      />
    </div>
  )
}

const BACK_MUSCLES = new Set<MuscleId>([
  'lats',
  'upper_back',
  'lower_back',
  'traps',
  'triceps',
  'glutes',
  'hamstrings',
  'calves',
  'abductors',
])

/** Exact vertical center (0 = head top, 1 = feet bottom) & zoom factor for circular muscle crops. */
const MUSCLE_CROP: Record<MuscleId, { y: number; zoom: number }> = {
  neck: { y: 0.19, zoom: 1.9 },
  traps: { y: 0.22, zoom: 1.75 },
  shoulders: { y: 0.26, zoom: 1.55 },
  chest: { y: 0.29, zoom: 1.65 },
  lats: { y: 0.32, zoom: 1.55 },
  upper_back: { y: 0.30, zoom: 1.6 },
  biceps: { y: 0.34, zoom: 1.5 },
  triceps: { y: 0.34, zoom: 1.5 },
  abdominals: { y: 0.42, zoom: 1.65 },
  lower_back: { y: 0.42, zoom: 1.65 },
  forearms: { y: 0.46, zoom: 1.4 },
  glutes: { y: 0.53, zoom: 1.7 },
  abductors: { y: 0.53, zoom: 1.65 },
  adductors: { y: 0.62, zoom: 1.55 },
  quadriceps: { y: 0.62, zoom: 1.55 },
  hamstrings: { y: 0.62, zoom: 1.55 },
  calves: { y: 0.80, zoom: 1.65 },
  cardio: { y: 0.50, zoom: 0.52 },
  full_body: { y: 0.50, zoom: 0.52 },
  other: { y: 0.50, zoom: 0.52 },
}

/**
 * Circular zoomed-in anatomical muscle badge matching Hevy's Muscle Group filter grid.
 * Uses calibrated zoom + vertical center onto the target region inside a crisp white circle.
 */
export function MuscleThumb({
  muscle,
  secondary = [],
  size = 44,
  highlight = '#3b82f6',
  dark = false,
  gender = 'male',
}: {
  muscle: MuscleId
  secondary?: MuscleId[]
  size?: number
  highlight?: string
  dark?: boolean
  gender?: 'male' | 'female'
}) {
  if (muscle === 'other') {
    return (
      <div
        style={{ width: size, height: size }}
        className="grid shrink-0 place-items-center rounded-full bg-white text-zinc-700"
        aria-hidden="true"
      >
        <MoreHorizontal size={Math.round(size * 0.48)} />
      </div>
    )
  }

  const view = BACK_MUSCLES.has(muscle) ? 'back' : 'front'
  const crop = MUSCLE_CROP[muscle] ?? { y: 0.5, zoom: 0.52 }
  const figW = Math.round(size * crop.zoom)
  const figH = figW * 2
  const topPx = Math.round(size / 2 - crop.y * figH)

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-full ${
        dark ? 'border border-zinc-700 bg-zinc-900' : 'bg-white'
      }`}
      aria-hidden="true"
    >
      <div
        className="absolute left-1/2 -translate-x-1/2"
        style={{ top: topPx, width: figW, height: figH }}
      >
        <MuscleFigure
          view={view}
          primary={[muscle]}
          secondary={secondary}
          primaryColor={highlight}
          secondaryColor={dark ? 'rgba(96, 165, 250, 0.45)' : '#f59e0b'}
          size={figW}
          gender={gender}
          darkSurface={dark}
        />
      </div>
    </div>
  )
}

export function FocusMuscleBadge({ focus, gender = 'male' }: { focus: FocusMuscle; gender?: 'male' | 'female' }) {
  const map: Record<FocusMuscle, MuscleId> = {
    balanced: 'full_body',
    core: 'abdominals',
    chest: 'chest',
    arms: 'biceps',
    legs: 'quadriceps',
    shoulders: 'shoulders',
    back: 'lats',
  }
  return <MuscleThumb muscle={map[focus]} size={44} highlight="#3b82f6" gender={gender} />
}

export function EquipmentIcon({ id, size = 20, className = '' }: { id: EquipmentId; size?: number; className?: string }) {
  switch (id) {
    case 'none':
      return <User size={size} className={className} />
    case 'barbell':
      return <Minus size={size} strokeWidth={3} className={className} />
    case 'dumbbell':
      return <Dumbbell size={size} className={className} />
    case 'kettlebell':
      return <CircleDot size={size} className={className} />
    case 'machine':
      return <Cog size={size} className={className} />
    case 'cable':
      return <Cable size={size} className={className} />
    case 'plate':
      return <Disc size={size} className={className} />
    case 'resistance_band':
      return <Activity size={size} className={className} />
    case 'suspension':
      return <Anchor size={size} className={className} />
    default:
      return <MoreHorizontal size={size} className={className} />
  }
}

export function EquipmentCircle({ id, size = 40 }: { id: EquipmentId; size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="grid shrink-0 place-items-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-200"
      aria-hidden="true"
    >
      <EquipmentIcon id={id} size={Math.round(size * 0.48)} />
    </div>
  )
}

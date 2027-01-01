import {
  findExercise,
  type ExerciseDef,
  type MuscleId,
  type WeightUnitPref,
  type WorkoutExercise,
} from './workoutData.ts'
import { computePlateBreakdown, computeWarmupSets } from './smartCoach.ts'

export type DetectedWorkoutTypeId =
  | 'leg_day'
  | 'chest_push'
  | 'back_pull'
  | 'shoulders_arms'
  | 'upper_body'
  | 'core_cardio'
  | 'full_body'

export interface WarmupDrill {
  id: string
  name: string
  detail: string
  duration: string
}

export interface DayWarmupPlan {
  typeId: DetectedWorkoutTypeId
  title: string
  durationMin: number
  focus: string
  drills: WarmupDrill[]
  rampNote: string
}

export interface DetectedWorkoutType {
  id: DetectedWorkoutTypeId
  label: string
  shortLabel: string
  confidence: number
  focusMuscles: string[]
  warmup: DayWarmupPlan
}

export type ExerciseOrderTier = 1 | 2 | 3 | 4 | 5

export interface ExerciseOrderMeta {
  tier: ExerciseOrderTier
  roleLabel: string
  recommendedRestSec: number
  pattern: string
  reason: string
}

export interface OverlapWarning {
  pattern: string
  label: string
  exerciseIds: string[]
  exerciseNames: string[]
}

const LOWER_MUSCLES = new Set<MuscleId>(['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'])
const CHEST_PUSH_MUSCLES = new Set<MuscleId>(['chest'])
const BACK_PULL_MUSCLES = new Set<MuscleId>(['lats', 'upper_back', 'lower_back', 'traps'])
const SHOULDER_ARM_MUSCLES = new Set<MuscleId>(['shoulders', 'biceps', 'triceps', 'forearms'])
const CORE_CARDIO_MUSCLES = new Set<MuscleId>(['abdominals', 'cardio'])

const DAY_WARMUPS: Record<DetectedWorkoutTypeId, DayWarmupPlan> = {
  leg_day: {
    typeId: 'leg_day',
    title: 'Leg Day Warm-Up',
    durationMin: 6,
    focus: 'Hips, ankles, glutes & knees',
    rampNote: 'Do 2–4 light ramp sets on your #1 squat or hinge before loading heavy.',
    drills: [
      { id: 'leg_cardio', name: 'Easy bike / brisk walk', detail: 'Raise heart rate & knee blood flow', duration: '2 min' },
      { id: 'leg_swings', name: 'Front & side leg swings', detail: 'Open hip flexors & adductors', duration: '12/side' },
      { id: 'leg_ankle', name: 'Knee-to-wall ankle rocks', detail: 'Improve squat depth & heel drive', duration: '10/side' },
      { id: 'leg_squat', name: 'Deep bodyweight squat hold', detail: 'Pry hips open, chest tall', duration: '30 sec' },
      { id: 'leg_glute', name: 'Glute bridges', detail: 'Activate posterior chain cleanly', duration: '12 reps' },
      { id: 'leg_lunge', name: 'Bodyweight reverse lunges', detail: 'Prime balance & knee stability', duration: '6/side' },
    ],
  },
  chest_push: {
    typeId: 'chest_push',
    title: 'Chest / Push Warm-Up',
    durationMin: 5,
    focus: 'Shoulders, scapulae, upper back & elbows',
    rampNote: 'Start with the empty bar × 10 reps on your #1 press before jumping up.',
    drills: [
      { id: 'push_circles', name: 'Forward & backward arm circles', detail: 'Lubricate shoulder joints', duration: '15 each' },
      { id: 'push_band', name: 'Band pull-aparts (or Y-T-W)', detail: 'Wake up rear delts & upper back', duration: '15 reps' },
      { id: 'push_scap', name: 'Scapular push-ups', detail: 'Smooth shoulder-blade control', duration: '10 reps' },
      { id: 'push_tspine', name: 'Open-book thoracic twists', detail: 'Unlock arch & rib mobility', duration: '8/side' },
      { id: 'push_incline', name: 'Slow incline push-ups', detail: 'Warm pecs, front delts & triceps', duration: '10 reps' },
    ],
  },
  back_pull: {
    typeId: 'back_pull',
    title: 'Back / Pull Warm-Up',
    durationMin: 5,
    focus: 'Lats, thoracic spine, grip & rear delts',
    rampNote: 'Pause 1 second on light warm-up pulls to lock in lat mind-muscle.',
    drills: [
      { id: 'pull_catcow', name: 'Cat-cow spinal waves', detail: 'Mobilize upper & lower back', duration: '10 reps' },
      { id: 'pull_hang', name: 'Relaxed dead hang', detail: 'Decompress shoulders & wake grip', duration: '25 sec' },
      { id: 'pull_scap', name: 'Scapular pull-ups / pulldowns', detail: 'Depress shoulders before rowing', duration: '10 reps' },
      { id: 'pull_band', name: 'Band pull-aparts / face pulls', detail: 'Prime rhomboids & rotator cuff', duration: '15 reps' },
      { id: 'pull_hinge', name: 'Hip hinge (good morning)', detail: 'Brace core for bent-over rows', duration: '10 reps' },
    ],
  },
  shoulders_arms: {
    typeId: 'shoulders_arms',
    title: 'Shoulders & Arms Warm-Up',
    durationMin: 4,
    focus: 'Rotator cuff, wrists & elbows',
    rampNote: 'Keep warm-up raises feather-light before overhead pressing.',
    drills: [
      { id: 'arm_wrist', name: 'Wrist & elbow circles', detail: 'Prep tendons for curls & presses', duration: '30 sec' },
      { id: 'arm_circles', name: 'Arm circles (small → big)', detail: 'Warm all three deltoid heads', duration: '12 each' },
      { id: 'arm_rot', name: 'External shoulder rotations', detail: 'Protect rotator cuff under load', duration: '12/side' },
      { id: 'arm_pull', name: 'Band pull-aparts', detail: 'Posture & rear delt activation', duration: '15 reps' },
      { id: 'arm_raise', name: 'Light lateral & front raises', detail: 'Controlled tempo blood flow', duration: '12 reps' },
    ],
  },
  upper_body: {
    typeId: 'upper_body',
    title: 'Upper Body Warm-Up',
    durationMin: 5,
    focus: 'T-spine, shoulders, chest & lats',
    rampNote: 'Ramp both your first press and first pull with 2 lighter sets.',
    drills: [
      { id: 'up_circles', name: 'Arm circles & shoulder rolls', detail: 'Full upper-joint mobility', duration: '12 each' },
      { id: 'up_catcow', name: 'Cat-cow + thoracic reach', detail: 'Open chest & upper spine', duration: '8/side' },
      { id: 'up_band', name: 'Band pull-aparts', detail: 'Balance pressing & pulling', duration: '15 reps' },
      { id: 'up_scap', name: 'Scapular push-ups', detail: 'Stabilize shoulder blades', duration: '10 reps' },
      { id: 'up_push', name: 'Easy push-ups or dead hang', detail: 'Final CNS & grip primer', duration: '10 reps' },
    ],
  },
  core_cardio: {
    typeId: 'core_cardio',
    title: 'Core & Conditioning Warm-Up',
    durationMin: 4,
    focus: 'Trunk bracing, hips & heart rate',
    rampNote: 'Start easy for the first 2 minutes and gradually build pace.',
    drills: [
      { id: 'cc_jacks', name: 'Jumping jacks / brisk march', detail: 'Gradually elevate heart rate', duration: '45 sec' },
      { id: 'cc_wgs', name: 'World’s greatest stretch', detail: 'Hips, hamstrings & T-spine', duration: '5/side' },
      { id: 'cc_catcow', name: 'Cat-cow', detail: 'Neutral spine awareness', duration: '10 reps' },
      { id: 'cc_deadbug', name: 'Slow dead bugs', detail: 'Deep core & rib-down bracing', duration: '8/side' },
      { id: 'cc_plank', name: 'High plank shoulder taps', detail: 'Anti-rotation trunk primer', duration: '10/side' },
    ],
  },
  full_body: {
    typeId: 'full_body',
    title: 'Full Body Warm-Up',
    durationMin: 6,
    focus: 'Hips, spine, shoulders & core',
    rampNote: 'Ramp up your first lower-body and upper-body compounds separately.',
    drills: [
      { id: 'fb_jacks', name: 'Easy pace / jumping jacks', detail: 'Full-body temperature lift', duration: '60 sec' },
      { id: 'fb_wgs', name: 'World’s greatest stretch', detail: 'Open hips, ankles & T-spine', duration: '5/side' },
      { id: 'fb_squat', name: 'Bodyweight squats', detail: 'Lower-body groove & knees', duration: '12 reps' },
      { id: 'fb_band', name: 'Band pull-aparts / arm circles', detail: 'Wake shoulders & upper back', duration: '15 reps' },
      { id: 'fb_glute', name: 'Glute bridges', detail: 'Lock in hip extension', duration: '12 reps' },
      { id: 'fb_push', name: 'Controlled push-ups', detail: 'Core & upper-body primer', duration: '8–10 reps' },
    ],
  },
}

/** Auto-detects the workout split type from the exercises in the active session. */
export function detectWorkoutType(
  exercises: WorkoutExercise[],
  customExercises: ExerciseDef[] = [],
): DetectedWorkoutType {
  if (exercises.length === 0) {
    return {
      id: 'full_body',
      label: 'Full Body',
      shortLabel: 'Full Body',
      confidence: 0,
      focusMuscles: [],
      warmup: DAY_WARMUPS.full_body,
    }
  }

  let lower = 0
  let chest = 0
  let back = 0
  let arms = 0
  let coreCardio = 0
  const muscleTotals = new Map<MuscleId, number>()

  for (const we of exercises) {
    const def = findExercise(we.exerciseId, customExercises)
    if (!def) continue
    const w = Math.max(1, we.sets.filter((s) => s.type !== 'warmup').length || we.sets.length)
    muscleTotals.set(def.primaryMuscle, (muscleTotals.get(def.primaryMuscle) ?? 0) + w)

    if (LOWER_MUSCLES.has(def.primaryMuscle)) lower += w
    else if (CHEST_PUSH_MUSCLES.has(def.primaryMuscle)) chest += w
    else if (BACK_PULL_MUSCLES.has(def.primaryMuscle)) back += w
    else if (SHOULDER_ARM_MUSCLES.has(def.primaryMuscle)) arms += w
    else if (CORE_CARDIO_MUSCLES.has(def.primaryMuscle)) coreCardio += w
    else {
      lower += w * 0.4
      chest += w * 0.3
      back += w * 0.3
    }

    for (const sec of def.secondaryMuscles) {
      muscleTotals.set(sec, (muscleTotals.get(sec) ?? 0) + w * 0.35)
      if (LOWER_MUSCLES.has(sec)) lower += w * 0.2
      else if (CHEST_PUSH_MUSCLES.has(sec)) chest += w * 0.2
      else if (BACK_PULL_MUSCLES.has(sec)) back += w * 0.2
    }
  }

  const upper = chest + back + arms
  const total = Math.max(1, lower + upper + coreCardio)
  const focusMuscles = [...muscleTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m]) => m.replace('_', ' '))

  const pick = (id: DetectedWorkoutTypeId, label: string, shortLabel: string, share: number): DetectedWorkoutType => ({
    id,
    label,
    shortLabel,
    confidence: Math.min(1, Math.round((share / total) * 100) / 100),
    focusMuscles,
    warmup: DAY_WARMUPS[id],
  })

  if (coreCardio / total >= 0.55) return pick('core_cardio', 'Core & Conditioning', 'Core / Cardio', coreCardio)
  if (lower / total >= 0.58) return pick('leg_day', 'Leg Day', 'Legs', lower)
  if (back / total >= 0.48 && chest < back * 0.4) return pick('back_pull', 'Back & Pull Day', 'Back / Pull', back)
  if ((chest + arms * 0.35) / total >= 0.48 && back < chest * 0.45) return pick('chest_push', 'Chest & Push Day', 'Chest / Push', chest + arms * 0.35)
  if (arms / total >= 0.58) return pick('shoulders_arms', 'Shoulders & Arms', 'Arms / Delts', arms)
  if (upper / total >= 0.65 && lower / total <= 0.25) return pick('upper_body', 'Upper Body Day', 'Upper', upper)
  return pick('full_body', 'Full Body Day', 'Full Body', total)
}

function detectPattern(def: ExerciseDef): string {
  const n = def.name.toLowerCase()
  if (/(romanian deadlift|straight leg deadlift|stiff leg deadlift|\brdl\b|good morning)/.test(n)) return 'hip_hinge'
  if (/(deadlift|sumo deadlift|trap bar)/.test(n)) return 'deadlift'
  if (/(split squat|lunge|pistol|step[- ]up)/.test(n)) return 'unilateral_leg'
  if (/(goblet squat|back squat|front squat|hack squat|leg press|squat)/.test(n) && def.primaryMuscle === 'quadriceps') return 'squat'
  if (/(leg extension)/.test(n)) return 'quad_iso'
  if (/(leg curl|hamstring curl)/.test(n)) return 'ham_iso'
  if (/(calf|calves)/.test(n)) return 'calf'
  if (/(hip adduction|hip abduction|adductor|abductor)/.test(n)) return 'hip_iso'
  if (/(hip thrust|glute bridge|kickback)/.test(n)) return 'glute_thrust'
  if (/(incline.*press|bench press|chest press|push[- ]up|dip)/.test(n) && def.primaryMuscle === 'chest') return 'h_press'
  if (/(fly|flye|crossover|pec deck)/.test(n)) return 'chest_iso'
  if (/(overhead press|shoulder press|military press|arnold press)/.test(n)) return 'v_press'
  if (/(pull[- ]up|chin[- ]up|lat pulldown|pulldown)/.test(n)) return 'v_pull'
  if (/(row)/.test(n)) return 'h_pull'
  if (/(lateral raise|front raise|rear delt|face pull)/.test(n)) return 'delt_iso'
  if (/(curl)/.test(n)) return 'bicep_iso'
  if (/(pushdown|tricep|skullcrusher|extension)/.test(n) && def.primaryMuscle === 'triceps') return 'tricep_iso'
  if (def.primaryMuscle === 'abdominals') return 'core'
  if (def.cardio) return 'cardio'
  return def.primaryMuscle
}

const PATTERN_LABELS: Record<string, string> = {
  hip_hinge: 'Hip Hinge',
  deadlift: 'Deadlift',
  squat: 'Squat Pattern',
  unilateral_leg: 'Single-Leg',
  quad_iso: 'Quad Isolation',
  ham_iso: 'Hamstring Isolation',
  calf: 'Calves',
  hip_iso: 'Hip Machine',
  h_press: 'Chest Press',
  chest_iso: 'Chest Fly',
  v_press: 'Overhead Press',
  v_pull: 'Vertical Pull',
  h_pull: 'Row',
}

/** Classifies any exercise into optimal training order (1st Primary → 5th Finisher). */
export function getExerciseOrderMeta(def: ExerciseDef): ExerciseOrderMeta {
  const n = def.name.toLowerCase()
  const pattern = detectPattern(def)

  if (def.cardio) {
    return {
      tier: 5,
      roleLabel: 'Conditioning',
      recommendedRestSec: 60,
      pattern,
      reason: 'Finish with cardio so strength stays sharp.',
    }
  }

  // Tier 5: Calves, core, forearms, neck, pure hip isolation finishers
  if (
    ['calves', 'abdominals', 'forearms', 'neck'].includes(def.primaryMuscle) ||
    pattern === 'calf' ||
    pattern === 'hip_iso' ||
    pattern === 'core'
  ) {
    return {
      tier: 5,
      roleLabel: 'Finisher',
      recommendedRestSec: 60,
      pattern,
      reason: 'Best last — small stabilizers & isolation.',
    }
  }

  // Tier 1: Primary heavy multi-joint barbell / bodyweight anchors
  const isHeavyAnchor =
    def.equipment === 'barbell' &&
    /(squat|deadlift|bench press|overhead press|military press|bent[- ]over row|barbell row|hip thrust)/.test(n) &&
    !/(romanian|straight leg|stiff leg|split squat|reverse|calf)/.test(n)
  const isPullupAnchor = def.equipment === 'none' && /^(pull[- ]up|chin[- ]up|dip)/i.test(n)

  if (isHeavyAnchor || isPullupAnchor) {
    return {
      tier: 1,
      roleLabel: 'Primary',
      recommendedRestSec: LOWER_MUSCLES.has(def.primaryMuscle) || pattern === 'deadlift' ? 150 : 120,
      pattern,
      reason: 'Heavy compound first while energy is highest.',
    }
  }

  // Tier 2: Secondary compound / hinge / heavy machine press / pulldown / row
  if (
    ['hip_hinge', 'glute_thrust', 'h_press', 'v_press', 'v_pull', 'h_pull', 'squat'].includes(pattern) &&
    !/(split squat|lunge|pistol|goblet)/.test(n)
  ) {
    return {
      tier: 2,
      roleLabel: 'Secondary',
      recommendedRestSec: pattern === 'hip_hinge' || def.equipment === 'barbell' ? 120 : 90,
      pattern,
      reason: 'Multi-joint builder after your main lift.',
    }
  }

  // Tier 3: Unilateral / dumbbell / kettlebell accessory builders
  if (
    pattern === 'unilateral_leg' ||
    /(goblet|pistol|split squat|lunge|bulgarian|single[- ]arm|step[- ]up)/.test(n) ||
    def.secondaryMuscles.length >= 2
  ) {
    return {
      tier: 3,
      roleLabel: 'Unilateral',
      recommendedRestSec: 90,
      pattern,
      reason: 'Balance & volume after heavy barbell work.',
    }
  }

  // Tier 4: Isolations (leg extension, leg curl, curls, pushdowns, flyes, lateral raises)
  return {
    tier: 4,
    roleLabel: 'Isolation',
    recommendedRestSec: 60,
    pattern,
    reason: 'Focused muscle pump once compounds are done.',
  }
}

/** Sorts exercises into optimal biomechanical order (Primary → Secondary → Unilateral → Isolation → Finisher). */
export function smartOrderExercises(
  exercises: WorkoutExercise[],
  customExercises: ExerciseDef[] = [],
  tuneRest = false,
): WorkoutExercise[] {
  const indexed = exercises.map((we, originalIdx) => {
    const def = findExercise(we.exerciseId, customExercises)
    const meta = def ? getExerciseOrderMeta(def) : {
      tier: 4 as ExerciseOrderTier,
      roleLabel: 'Accessory',
      recommendedRestSec: 90,
      pattern: 'other',
      reason: '',
    }
    // Keep same-pattern barbell slightly ahead of dumbbell/machine within same tier
    const eqBias = def?.equipment === 'barbell' ? 0 : def?.equipment === 'dumbbell' ? 1 : def?.equipment === 'kettlebell' ? 2 : def?.equipment === 'machine' ? 3 : 4
    // Keep straight hip hinge ahead of single-leg if both are compound; put assisted pistol after goblet
    const assistedBias = def && def.name.toLowerCase().includes('assisted') ? 1 : 0
    return {
      we: tuneRest ? { ...we, restSec: meta.recommendedRestSec } : we,
      meta,
      eqBias,
      assistedBias,
      originalIdx,
    }
  })

  // Keep superset pairs intact by ordering using each group's first occurrence / best tier
  indexed.sort((a, b) => {
    if (a.meta.tier !== b.meta.tier) return a.meta.tier - b.meta.tier
    if (a.eqBias !== b.eqBias) return a.eqBias - b.eqBias
    if (a.assistedBias !== b.assistedBias) return a.assistedBias - b.assistedBias
    return a.originalIdx - b.originalIdx
  })

  return indexed.map((item) => item.we)
}

/** True when exercises are currently out of optimal tier sequence. */
export function needsSmartOrdering(
  exercises: WorkoutExercise[],
  customExercises: ExerciseDef[] = [],
): boolean {
  if (exercises.length < 2) return false
  let maxTierSeen = 0
  for (const we of exercises) {
    const def = findExercise(we.exerciseId, customExercises)
    if (!def) continue
    const tier = getExerciseOrderMeta(def).tier
    if (tier < maxTierSeen) return true
    maxTierSeen = tier
  }
  return false
}

/** Detects overlapping movement patterns (e.g. RDL + Straight Leg Deadlift in the same workout). */
export function detectExerciseOverlaps(
  exercises: WorkoutExercise[],
  customExercises: ExerciseDef[] = [],
): OverlapWarning[] {
  const byPattern = new Map<string, { ids: string[]; names: string[] }>()
  for (const we of exercises) {
    const def = findExercise(we.exerciseId, customExercises)
    if (!def) continue
    const pattern = detectPattern(def)
    if (!['hip_hinge', 'deadlift', 'quad_iso', 'ham_iso'].includes(pattern)) continue
    const row = byPattern.get(pattern) ?? { ids: [], names: [] }
    row.ids.push(we.id)
    row.names.push(def.name)
    byPattern.set(pattern, row)
  }
  const out: OverlapWarning[] = []
  for (const [pattern, row] of byPattern.entries()) {
    if (row.ids.length >= 2) {
      out.push({
        pattern,
        label: PATTERN_LABELS[pattern] ?? pattern,
        exerciseIds: row.ids,
        exerciseNames: row.names,
      })
    }
  }
  return out
}

/** Formats a quick per-side plate summary string for barbell working sets. */
export function formatQuickPlateSummary(
  totalDisplay: number,
  barDisplay: number,
  unit: WeightUnitPref,
): string {
  if (totalDisplay <= 0) return barDisplay > 0 ? `Bar: ${barDisplay} ${unit}` : 'No weight set'
  if (barDisplay > 0 && totalDisplay < barDisplay) return `Below ${barDisplay} ${unit} bar`
  if (barDisplay > 0 && totalDisplay === barDisplay) return `Empty ${barDisplay} ${unit} bar`
  const { platesPerSide } = computePlateBreakdown(totalDisplay, barDisplay, unit)
  const perSide = Math.round(((totalDisplay - barDisplay) / 2) * 100) / 100
  const plateStr = platesPerSide.map((p) => `${p.count}×${p.weight}`).join('+')
  if (barDisplay === 0) return plateStr ? `${perSide} ${unit}/side (${plateStr})` : `${totalDisplay} ${unit}`
  return `${barDisplay} bar + ${perSide}/side${plateStr ? ` (${plateStr})` : ''}`
}

/** Convenience wrapper reusing the existing warm-up ramp generator for 1-tap auto warm-up sets. */
export function buildAutoWarmupSets(
  workingWeightDisplay: number,
  barWeightDisplay: number,
  unit: WeightUnitPref,
) {
  return computeWarmupSets(workingWeightDisplay, barWeightDisplay, unit)
}

/**
 * Detects exercises commonly performed one limb/side at a time
 * (e.g. Bulgarian Split Squat, Concentration Curl, Single-Arm Row, Lunges, Pistol Squat)
 * so the workout tracker can offer Left / Right rep tracking automatically.
 */
export function isUnilateralExercise(def: ExerciseDef | undefined): boolean {
  if (!def || def.cardio) return false
  const n = def.name.toLowerCase()
  return /(split squat|bulgarian|lunge|pistol|step[- ]up|single[- ]arm|single[- ]leg|one[- ]arm|one[- ]leg|concentration curl|kickback|side plank|suit[- ]case|alternating|unilateral|archer|woodchop|pallof)/.test(n)
}


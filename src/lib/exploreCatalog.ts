import {
  makeId,
  makeSets,
  type WorkoutExercise,
  type WorkoutRoutine,
} from './workoutData.ts'

export type ProgramLevel = 'Beginner' | 'Intermediate' | 'Advanced'
export type ProgramGoal = 'Gain Muscle' | 'Build Strength' | 'Fat Loss'
export type ProgramEquipment = 'Gym' | 'Dumbbells' | 'Bodyweight'

export interface CatalogExerciseSpec {
  id: string
  sets: number
  reps: string
  restSec?: number
  warmup?: boolean
  supersetGroup?: number
}

export interface CatalogRoutineSpec {
  name: string
  description: string
  exercises: CatalogExerciseSpec[]
}

export interface CatalogProgram {
  id: string
  badge: string
  badgeTone: 'blue' | 'cyan' | 'emerald' | 'violet' | 'amber'
  title: string
  level: ProgramLevel
  goal: ProgramGoal
  equipment: ProgramEquipment
  description: string
  routines: CatalogRoutineSpec[]
}

export type RoutineCategoryId =
  | 'at_home'
  | 'travel'
  | 'dumbbells'
  | 'band'
  | 'cardio_hiit'
  | 'gym'
  | 'bodyweight'
  | 'suspension'

export interface RoutineCategory {
  id: RoutineCategoryId
  label: string
  shortHint: string
  routines: CatalogRoutineSpec[]
}

const ex = (
  id: string,
  sets: number,
  reps: string,
  restSec = 90,
  opts?: { warmup?: boolean; supersetGroup?: number },
): CatalogExerciseSpec => ({
  id,
  sets,
  reps,
  restSec,
  ...opts,
})

function parseFirstRep(repStr: string): number {
  const m = repStr.match(/(\d+)\s*[-–]\s*(\d+)/)
  if (m) return Number(m[2])
  const s = repStr.match(/(\d+)/)
  return s ? Number(s[1]) : 10
}

/** Converts a catalog routine spec into a live saved WorkoutRoutine. */
export function instantiateCatalogRoutine(
  spec: CatalogRoutineSpec,
  folder?: string,
  source: WorkoutRoutine['source'] = 'template',
): WorkoutRoutine {
  const now = Date.now()
  const exercises: WorkoutExercise[] = spec.exercises.map((item) => ({
    id: makeId('we'),
    exerciseId: item.id,
    restSec: item.restSec ?? 90,
    repRange: item.reps,
    supersetGroup: item.supersetGroup,
    sets: makeSets(item.sets, parseFirstRep(item.reps), 0, Boolean(item.warmup)),
  }))
  return {
    id: makeId('routine'),
    name: spec.name,
    subtitle: spec.description.slice(0, 88),
    folder,
    source,
    createdAt: now,
    updatedAt: now,
    exercises,
  }
}

export const CATALOG_PROGRAMS: CatalogProgram[] = [
  {
    id: 'beg_ppl_gym',
    badge: 'PUSH\nPULL\nLEGS',
    badgeTone: 'blue',
    title: 'Beginner Push/Pull/Legs (Gym Equipment)',
    level: 'Beginner',
    goal: 'Gain Muscle',
    equipment: 'Gym',
    description:
      'Classic 3-day push, pull, and legs split built on foundational barbell, machine, and cable movements for balanced strength and hypertrophy.',
    routines: [
      {
        name: 'Push',
        description: 'Focuses on chest, front/side shoulders, and triceps with progressive pressing.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bench_press_barbell', 4, '6-10 reps', 120, { warmup: true }),
          ex('shoulder_press_dumbbell', 3, '10-12 reps', 90),
          ex('pec_deck_fly', 3, '12-15 reps', 60),
          ex('lateral_raise_dumbbell', 3, '15-20 reps', 60),
          ex('triceps_rope_pushdown', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Pull',
        description: 'Targets upper back, lats, rear delts, and biceps.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('lat_pulldown_cable', 4, '8-12 reps', 90, { warmup: true }),
          ex('seated_cable_row', 3, '10-12 reps', 90),
          ex('face_pull', 3, '15-20 reps', 60),
          ex('hammer_curl_dumbbell', 3, '12-15 reps', 60),
          ex('bicep_curl_barbell', 3, '10-12 reps', 60),
        ],
      },
      {
        name: 'Legs',
        description: 'Balanced lower-body growth hitting quads, hamstrings, glutes, and calves.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('leg_press_machine', 4, '8-12 reps', 120, { warmup: true }),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 90),
          ex('leg_extension_machine', 3, '12-15 reps', 90),
          ex('standing_calf_raise', 4, '12-15 reps', 60),
          ex('plank', 3, '45-60 sec', 45),
        ],
      },
    ],
  },
  {
    id: 'int_fb_gym',
    badge: 'FULL\nBODY',
    badgeTone: 'cyan',
    title: 'Intermediate Full-Body (Gym Equipment)',
    level: 'Intermediate',
    goal: 'Gain Muscle',
    equipment: 'Gym',
    description:
      'Three high-frequency full-body sessions hitting every major muscle group twice to three times per week with evidence-based rep ranges.',
    routines: [
      {
        name: 'Full Body 1',
        description: 'Squat and incline press anchored day with balanced upper pull.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('squat_barbell', 4, '5-8 reps', 150, { warmup: true }),
          ex('incline_bench_dumbbell', 4, '8-12 reps', 90),
          ex('lying_leg_curl_machine', 3, '10-12 reps', 90),
          ex('lat_pulldown_cable', 3, '10-12 reps', 90),
          ex('lateral_raise_dumbbell', 3, '12-15 reps', 60),
          ex('plank', 3, '60 sec', 45),
        ],
      },
      {
        name: 'Full Body 2',
        description: 'Hinge and horizontal press focus for total-body strength.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('romanian_deadlift_barbell', 4, '6-10 reps', 150, { warmup: true }),
          ex('bench_press_barbell', 4, '6-10 reps', 120),
          ex('bent_over_row_barbell', 3, '8-12 reps', 90),
          ex('bulgarian_split_squat', 3, '10-12 reps', 90),
          ex('bicep_curl_dumbbell', 3, '12-15 reps', 60, { supersetGroup: 1 }),
          ex('triceps_rope_pushdown', 3, '12-15 reps', 60, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Full Body 3',
        description: 'Overhead, glute, and chest-isolation finisher day.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('shoulder_press_dumbbell', 4, '8-12 reps', 90, { warmup: true }),
          ex('ex_hip_thrust_machine', 4, '10-12 reps', 90),
          ex('shrug_barbell', 3, '12-15 reps', 60),
          ex('leg_extension_machine', 3, '12-15 reps', 60),
          ex('cable_fly_crossovers', 3, '15-20 reps', 60),
          ex('standing_calf_raise', 4, '15-20 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'int_ppl_gym',
    badge: 'PUSH\nPULL\nLEGS',
    badgeTone: 'blue',
    title: 'Intermediate Push/Pull/Legs (Gym Equipment)',
    level: 'Intermediate',
    goal: 'Gain Muscle',
    equipment: 'Gym',
    description:
      'Higher-volume PPL blueprint pairing heavy compound anchors with controlled cable and machine hypertrophy work.',
    routines: [
      {
        name: 'Push',
        description: 'Heavy barbell press, incline dumbbell work, and medial delt + triceps focus.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bench_press_barbell', 4, '5-8 reps', 150, { warmup: true }),
          ex('incline_bench_dumbbell', 4, '8-12 reps', 90),
          ex('ex_seated_shoulder_press_machine', 3, '10-12 reps', 90),
          ex('cable_fly_crossovers', 3, '12-15 reps', 60),
          ex('lateral_raise_cable', 3, '12-15 reps', 60),
          ex('triceps_rope_pushdown', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Pull',
        description: 'Width, thickness, rear delts, and peak biceps work.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('deadlift_barbell', 3, '5-6 reps', 180, { warmup: true }),
          ex('pull_up', 3, '8-10 reps', 120),
          ex('seated_cable_row', 4, '8-12 reps', 90),
          ex('face_pull', 3, '15-20 reps', 60),
          ex('bicep_curl_barbell', 3, '8-12 reps', 60),
          ex('hammer_curl_dumbbell', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Legs',
        description: 'High-output squat, leg press, posterior chain, and calf development.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('squat_barbell', 4, '5-8 reps', 150, { warmup: true }),
          ex('leg_press_machine', 4, '10-12 reps', 120),
          ex('ex_glute_ham_raise', 3, '10-12 reps', 90),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 90),
          ex('leg_extension_machine', 3, '12-15 reps', 60),
          ex('standing_calf_raise', 4, '12-15 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'beg_fb_bw',
    badge: 'FULL\nBODY',
    badgeTone: 'emerald',
    title: 'Beginner Full-Body (Equipment-Free)',
    level: 'Beginner',
    goal: 'Fat Loss',
    equipment: 'Bodyweight',
    description: 'Zero-equipment 3-day plan ideal for home starters building strength, posture, and daily energy.',
    routines: [
      {
        name: 'Full Body A',
        description: 'Foundational squat, push, row, and core stability.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bodyweight_squat', 3, '12-15 reps', 60),
          ex('ex_incline_push_ups', 3, '8-12 reps', 60),
          ex('ex_inverted_row', 3, '8-12 reps', 60),
          ex('ex_glute_bridge', 3, '15 reps', 45),
          ex('plank', 3, '30-45 sec', 45),
        ],
      },
      {
        name: 'Full Body B',
        description: 'Unilateral legs, shoulders, and conditioning core.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_reverse_lunge', 3, '10-12 reps', 60),
          ex('ex_kneeling_push_up', 3, '10-12 reps', 60),
          ex('ex_superman', 3, '12-15 reps', 45),
          ex('ex_dead_bug', 3, '10-12 reps', 45),
          ex('ex_jumping_jack', 3, '30-40 reps', 45),
        ],
      },
      {
        name: 'Full Body C',
        description: 'Full-range bodyweight endurance and lower back control.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bodyweight_squat', 3, '15 reps', 60),
          ex('push_up', 3, '8-12 reps', 60),
          ex('ex_pike_pushup', 3, '6-10 reps', 60),
          ex('ex_single_leg_glute_bridge', 3, '10-12 reps', 45),
          ex('ex_bicycle_crunch', 3, '16-20 reps', 45),
        ],
      },
    ],
  },
  {
    id: 'beg_fb_db',
    badge: 'FULL\nBODY',
    badgeTone: 'cyan',
    title: 'Beginner Full-Body (Dumbbells)',
    level: 'Beginner',
    goal: 'Gain Muscle',
    equipment: 'Dumbbells',
    description: 'Everything you need with one pair of dumbbells and a bench — 3 crisp days per week.',
    routines: [
      {
        name: 'Dumbbell A',
        description: 'Flat press, row, goblet squat, and arms.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('goblet_squat', 3, '10-12 reps', 90),
          ex('bench_press_dumbbell', 3, '8-12 reps', 90),
          ex('single_arm_dumbbell_row', 3, '10-12 reps', 75),
          ex('lateral_raise_dumbbell', 3, '12-15 reps', 60),
          ex('bicep_curl_dumbbell', 2, '12-15 reps', 60),
        ],
      },
      {
        name: 'Dumbbell B',
        description: 'Romanian deadlift, shoulder press, split squats, and core.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('romanian_deadlift_dumbbell', 3, '10-12 reps', 90),
          ex('shoulder_press_dumbbell', 3, '8-12 reps', 90),
          ex('bulgarian_split_squat', 3, '8-10 reps', 90),
          ex('triceps_kickback_dumbbell', 2, '12-15 reps', 60),
          ex('plank', 3, '45 sec', 45),
        ],
      },
      {
        name: 'Dumbbell C',
        description: 'Incline chest, lunge power, rear delts, and calves.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('incline_bench_dumbbell', 3, '8-12 reps', 90),
          ex('walking_lunge_dumbbell', 3, '10-12 reps', 90),
          ex('ex_bent_over_row_dumbbell', 3, '10-12 reps', 75),
          ex('rear_delt_fly_dumbbell', 3, '12-15 reps', 60),
          ex('ex_standing_calf_raise_dumbbell', 3, '15-20 reps', 45),
        ],
      },
    ],
  },
  {
    id: 'beg_ul_db',
    badge: 'UPPER\nLOWER',
    badgeTone: 'violet',
    title: 'Beginner Upper/Lower (Dumbbells)',
    level: 'Beginner',
    goal: 'Gain Muscle',
    equipment: 'Dumbbells',
    description: 'Clean 2-routine alternating split you can run 3–4 days per week with minimal home gear.',
    routines: [
      {
        name: 'Upper (Dumbbells)',
        description: 'Press, row, shoulders, and superset arms.',
        exercises: [
          ex('bench_press_dumbbell', 3, '8-12 reps', 90),
          ex('single_arm_dumbbell_row', 3, '10-12 reps', 75),
          ex('shoulder_press_dumbbell', 3, '10-12 reps', 75),
          ex('lateral_raise_dumbbell', 3, '12-15 reps', 60),
          ex('hammer_curl_dumbbell', 2, '12-15 reps', 60, { supersetGroup: 1 }),
          ex('ex_skullcrusher_dumbbell', 2, '12-15 reps', 60, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Lower (Dumbbells)',
        description: 'Quads, posterior chain, calves, and core stability.',
        exercises: [
          ex('goblet_squat', 3, '10-12 reps', 90),
          ex('romanian_deadlift_dumbbell', 3, '10-12 reps', 90),
          ex('ex_lunge_dumbbell', 3, '10-12 reps', 75),
          ex('ex_single_leg_hip_thrust_dumbbell', 3, '12-15 reps', 60),
          ex('ex_standing_calf_raise_dumbbell', 3, '15-20 reps', 45),
          ex('plank', 3, '45-60 sec', 45),
        ],
      },
    ],
  },
  {
    id: 'beg_ppl_db',
    badge: 'PUSH\nPULL\nLEGS',
    badgeTone: 'blue',
    title: 'Beginner Push/Pull/Legs (Dumbbells)',
    level: 'Beginner',
    goal: 'Gain Muscle',
    equipment: 'Dumbbells',
    description: 'Home-friendly 3-day dumbbell PPL delivering focused stimulus to each muscle group.',
    routines: [
      {
        name: 'Push (DB)',
        description: 'Chest, shoulders, and triceps with dumbbells.',
        exercises: [
          ex('bench_press_dumbbell', 4, '8-12 reps', 90),
          ex('incline_bench_dumbbell', 3, '10-12 reps', 75),
          ex('arnold_press_dumbbell', 3, '10-12 reps', 75),
          ex('lateral_raise_dumbbell', 3, '12-15 reps', 60),
          ex('ex_triceps_extension_dumbbell', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Pull (DB)',
        description: 'Back thickness, traps, rear delts, and curls.',
        exercises: [
          ex('ex_bent_over_row_dumbbell', 4, '8-12 reps', 90),
          ex('single_arm_dumbbell_row', 3, '10-12 reps', 75),
          ex('ex_shrug_dumbbell', 3, '12-15 reps', 60),
          ex('rear_delt_fly_dumbbell', 3, '12-15 reps', 60),
          ex('bicep_curl_dumbbell', 3, '10-12 reps', 60),
        ],
      },
      {
        name: 'Legs (DB)',
        description: 'Full lower-body dumbbell workout.',
        exercises: [
          ex('goblet_squat', 4, '10-12 reps', 90),
          ex('romanian_deadlift_dumbbell', 4, '10-12 reps', 90),
          ex('bulgarian_split_squat', 3, '10 reps', 90),
          ex('ex_standing_calf_raise_dumbbell', 3, '15-20 reps', 45),
        ],
      },
    ],
  },
  {
    id: 'beg_5x5_gym',
    badge: '5×5',
    badgeTone: 'amber',
    title: 'Beginner 5×5',
    level: 'Beginner',
    goal: 'Build Strength',
    equipment: 'Gym',
    description: 'Timeless linear-progression strength program built on compound barbell lifts — add small weight each session.',
    routines: [
      {
        name: 'Workout A (5×5)',
        description: 'Squat, Bench Press, and Bent Over Row.',
        exercises: [
          ex('squat_barbell', 5, '5 reps', 180, { warmup: true }),
          ex('bench_press_barbell', 5, '5 reps', 180, { warmup: true }),
          ex('bent_over_row_barbell', 5, '5 reps', 150, { warmup: true }),
        ],
      },
      {
        name: 'Workout B (5×5)',
        description: 'Squat, Overhead Press, and Deadlift.',
        exercises: [
          ex('squat_barbell', 5, '5 reps', 180, { warmup: true }),
          ex('overhead_press_barbell', 5, '5 reps', 180, { warmup: true }),
          ex('deadlift_barbell', 1, '5 reps', 240, { warmup: true }),
        ],
      },
    ],
  },
  {
    id: 'phul_4day_gym',
    badge: 'PHUL',
    badgeTone: 'violet',
    title: '4-Day PHUL (Gym Equipment)',
    level: 'Intermediate',
    goal: 'Build Strength',
    equipment: 'Gym',
    description: 'Power Hypertrophy Upper Lower — combines heavy strength days with high-volume hypertrophy days.',
    routines: [
      {
        name: 'Upper Power',
        description: 'Heavy barbell & dumbbell strength pressing and rowing.',
        exercises: [
          ex('bench_press_barbell', 4, '3-5 reps', 180, { warmup: true }),
          ex('incline_bench_dumbbell', 3, '6-10 reps', 120),
          ex('bent_over_row_barbell', 4, '3-5 reps', 150),
          ex('lat_pulldown_cable', 3, '6-10 reps', 90),
          ex('overhead_press_barbell', 3, '5-8 reps', 120),
          ex('bicep_curl_barbell', 3, '6-10 reps', 75, { supersetGroup: 1 }),
          ex('skullcrusher_barbell', 3, '6-10 reps', 75, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Lower Power',
        description: 'Heavy squat, deadlift, and leg press foundation.',
        exercises: [
          ex('squat_barbell', 4, '3-5 reps', 180, { warmup: true }),
          ex('deadlift_barbell', 3, '3-5 reps', 210, { warmup: true }),
          ex('leg_press_machine', 4, '10-15 reps', 120),
          ex('lying_leg_curl_machine', 3, '6-10 reps', 90),
          ex('standing_calf_raise', 4, '6-10 reps', 60),
        ],
      },
      {
        name: 'Upper Hypertrophy',
        description: 'Higher-rep chest, back, shoulders, and arm pump.',
        exercises: [
          ex('incline_bench_barbell', 4, '8-12 reps', 90),
          ex('cable_fly_crossovers', 3, '12-15 reps', 60),
          ex('seated_cable_row', 4, '8-12 reps', 90),
          ex('single_arm_dumbbell_row', 3, '10-12 reps', 75),
          ex('lateral_raise_dumbbell', 4, '12-15 reps', 60),
          ex('hammer_curl_dumbbell', 3, '10-12 reps', 60, { supersetGroup: 1 }),
          ex('triceps_rope_pushdown', 3, '10-12 reps', 60, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Lower Hypertrophy',
        description: 'Volume quads, hamstrings, glutes, and calves.',
        exercises: [
          ex('leg_press_machine', 4, '10-12 reps', 120),
          ex('romanian_deadlift_barbell', 4, '8-12 reps', 90),
          ex('bulgarian_split_squat', 3, '10-12 reps', 90),
          ex('leg_extension_machine', 3, '12-15 reps', 60),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 60),
          ex('ex_seated_calf_raise', 4, '12-15 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'madcow_5x5',
    badge: '5×5',
    badgeTone: 'amber',
    title: 'Madcow 5×5',
    level: 'Intermediate',
    goal: 'Build Strength',
    equipment: 'Gym',
    description: 'Classic weekly ramping progression for intermediate lifters breaking through beginner strength plateaus.',
    routines: [
      {
        name: 'Monday (Volume)',
        description: 'Ramping 5×5 sets on Squat, Bench Press, and Row.',
        exercises: [
          ex('squat_barbell', 5, '5 reps', 180, { warmup: true }),
          ex('bench_press_barbell', 5, '5 reps', 180, { warmup: true }),
          ex('bent_over_row_barbell', 5, '5 reps', 150),
          ex('back_extension', 2, '10-12 reps', 60),
        ],
      },
      {
        name: 'Wednesday (Light)',
        description: 'Light squat recovery paired with overhead press and deadlift.',
        exercises: [
          ex('squat_barbell', 4, '5 reps', 150),
          ex('overhead_press_barbell', 4, '5 reps', 180, { warmup: true }),
          ex('deadlift_barbell', 4, '5 reps', 210, { warmup: true }),
        ],
      },
      {
        name: 'Friday (Intensity)',
        description: 'Top triple PR attempt plus back-off volume sets.',
        exercises: [
          ex('squat_barbell', 5, '3-5 reps', 180, { warmup: true }),
          ex('bench_press_barbell', 5, '3-5 reps', 180, { warmup: true }),
          ex('bent_over_row_barbell', 5, '3-5 reps', 150),
          ex('bicep_curl_barbell', 3, '8 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'int_ul_gym',
    badge: 'UPPER\nLOWER',
    badgeTone: 'violet',
    title: 'Intermediate Upper/Lower (Gym Equipment)',
    level: 'Intermediate',
    goal: 'Gain Muscle',
    equipment: 'Gym',
    description: 'Efficient 4-day gym split balancing strength, hypertrophy, and smart recovery.',
    routines: [
      {
        name: 'Upper A',
        description: 'Strength-leaning upper body.',
        exercises: [
          ex('bench_press_barbell', 4, '6-8 reps', 150, { warmup: true }),
          ex('bent_over_row_barbell', 4, '6-8 reps', 120),
          ex('shoulder_press_dumbbell', 3, '8-12 reps', 90),
          ex('lat_pulldown_cable', 3, '10-12 reps', 90),
          ex('triceps_rope_pushdown', 3, '12-15 reps', 60, { supersetGroup: 1 }),
          ex('hammer_curl_dumbbell', 3, '12-15 reps', 60, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Lower A',
        description: 'Quad-dominant lower body.',
        exercises: [
          ex('squat_barbell', 4, '6-8 reps', 150, { warmup: true }),
          ex('romanian_deadlift_barbell', 3, '8-10 reps', 120),
          ex('leg_press_machine', 3, '10-12 reps', 90),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 60),
          ex('standing_calf_raise', 4, '12-15 reps', 60),
        ],
      },
      {
        name: 'Upper B',
        description: 'Volume & hypertrophy upper body.',
        exercises: [
          ex('incline_bench_dumbbell', 4, '8-12 reps', 90),
          ex('seated_cable_row', 4, '8-12 reps', 90),
          ex('cable_fly_crossovers', 3, '12-15 reps', 60),
          ex('face_pull', 3, '15-20 reps', 60),
          ex('lateral_raise_cable', 4, '12-15 reps', 60),
          ex('bicep_curl_barbell', 3, '10-12 reps', 60),
        ],
      },
      {
        name: 'Lower B',
        description: 'Posterior-chain & glute focus.',
        exercises: [
          ex('deadlift_barbell', 3, '5-6 reps', 180, { warmup: true }),
          ex('hip_thrust_barbell', 4, '8-12 reps', 120),
          ex('bulgarian_split_squat', 3, '10-12 reps', 90),
          ex('leg_extension_machine', 3, '12-15 reps', 60),
          ex('ex_seated_calf_raise', 4, '12-15 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'adv_ppl_gym',
    badge: 'PUSH\nPULL\nLEGS',
    badgeTone: 'blue',
    title: 'Advanced Push/Pull/Legs (Gym Equipment)',
    level: 'Advanced',
    goal: 'Gain Muscle',
    equipment: 'Gym',
    description: 'High-output 6-day specialization split with distinct Strength & Hypertrophy rotations.',
    routines: [
      {
        name: 'Push A (Strength)',
        description: 'Heavy barbell press & overhead strength.',
        exercises: [
          ex('bench_press_barbell', 4, '4-6 reps', 180, { warmup: true }),
          ex('incline_bench_dumbbell', 4, '8-10 reps', 120),
          ex('overhead_press_barbell', 3, '6-8 reps', 120),
          ex('cable_fly_crossovers', 3, '12-15 reps', 60),
          ex('lateral_raise_dumbbell', 4, '12-15 reps', 60),
          ex('triceps_rope_pushdown', 4, '10-12 reps', 60),
        ],
      },
      {
        name: 'Pull A (Strength)',
        description: 'Heavy rows, weighted pulls, and brachialis thickness.',
        exercises: [
          ex('bent_over_row_barbell', 4, '6-8 reps', 150, { warmup: true }),
          ex('pull_up', 4, '6-10 reps', 120),
          ex('seated_cable_row', 3, '10-12 reps', 90),
          ex('face_pull', 3, '15-20 reps', 60),
          ex('bicep_curl_barbell', 3, '8-12 reps', 60),
          ex('hammer_curl_dumbbell', 3, '10-12 reps', 60),
        ],
      },
      {
        name: 'Legs A (Quad Focus)',
        description: 'Deep squat volume paired with leg extension burnout.',
        exercises: [
          ex('squat_barbell', 4, '5-8 reps', 180, { warmup: true }),
          ex('leg_press_machine', 4, '10-12 reps', 120),
          ex('bulgarian_split_squat', 3, '10-12 reps', 90),
          ex('leg_extension_machine', 3, '12-15 reps', 60),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 60),
          ex('standing_calf_raise', 4, '12-15 reps', 60),
        ],
      },
      {
        name: 'Push B (Volume)',
        description: 'Upper-chest incline focus, cable delts, and long-head triceps.',
        exercises: [
          ex('incline_bench_barbell', 4, '8-12 reps', 120),
          ex('chest_press_machine', 3, '10-12 reps', 90),
          ex('pec_deck_fly', 3, '12-15 reps', 60),
          ex('lateral_raise_cable', 4, '15-20 reps', 60),
          ex('overhead_triceps_cable', 3, '12-15 reps', 60),
          ex('triceps_pushdown_bar', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Pull B (Volume)',
        description: 'Lat stretch isolation and controlled hypertrophy pulling.',
        exercises: [
          ex('lat_pulldown_cable', 4, '10-12 reps', 90),
          ex('single_arm_dumbbell_row', 4, '10-12 reps', 90),
          ex('straight_arm_pulldown', 3, '12-15 reps', 60),
          ex('rear_delt_fly_dumbbell', 4, '15-20 reps', 60),
          ex('preacher_curl_barbell', 3, '10-12 reps', 60),
          ex('ex_concentration_curl', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Legs B (Posterior)',
        description: 'RDL & hip thrust powerhouse targeting glutes and hamstrings.',
        exercises: [
          ex('romanian_deadlift_barbell', 4, '6-10 reps', 150, { warmup: true }),
          ex('hip_thrust_barbell', 4, '8-12 reps', 120),
          ex('ex_glute_ham_raise', 3, '10-12 reps', 90),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 60),
          ex('hip_abduction_machine', 3, '15-20 reps', 60),
          ex('ex_seated_calf_raise', 4, '15-20 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'phul_6day_gym',
    badge: 'PHUL',
    badgeTone: 'cyan',
    title: '6-Day PHUL (Gym Equipment)',
    level: 'Advanced',
    goal: 'Build Strength',
    equipment: 'Gym',
    description: 'High-frequency Power + Hypertrophy split across 6 disciplined sessions with built-in weak-point work.',
    routines: [
      {
        name: 'Day 1: Upper Power',
        description: 'Heavy pressing and pulling.',
        exercises: [
          ex('bench_press_barbell', 4, '4-6 reps', 180, { warmup: true }),
          ex('bent_over_row_barbell', 4, '4-6 reps', 150),
          ex('overhead_press_barbell', 3, '6-8 reps', 120),
          ex('pull_up', 3, '6-10 reps', 120),
        ],
      },
      {
        name: 'Day 2: Lower Power',
        description: 'Heavy squat and hip hinge.',
        exercises: [
          ex('squat_barbell', 4, '4-6 reps', 180, { warmup: true }),
          ex('deadlift_barbell', 3, '4-6 reps', 210, { warmup: true }),
          ex('leg_press_machine', 3, '8-10 reps', 120),
          ex('standing_calf_raise', 4, '10-12 reps', 60),
        ],
      },
      {
        name: 'Day 3: Push Volume',
        description: 'Chest, shoulders, and triceps volume.',
        exercises: [
          ex('incline_bench_dumbbell', 4, '8-12 reps', 90),
          ex('cable_fly_crossovers', 3, '12-15 reps', 60),
          ex('lateral_raise_dumbbell', 4, '12-15 reps', 60),
          ex('triceps_rope_pushdown', 4, '12-15 reps', 60),
        ],
      },
      {
        name: 'Day 4: Pull Volume',
        description: 'Back width, rear delts, and biceps.',
        exercises: [
          ex('lat_pulldown_cable', 4, '10-12 reps', 90),
          ex('seated_cable_row', 4, '10-12 reps', 90),
          ex('face_pull', 4, '15-20 reps', 60),
          ex('hammer_curl_dumbbell', 4, '10-12 reps', 60),
        ],
      },
      {
        name: 'Day 5: Legs Volume',
        description: 'High-rep quads, hamstrings, and glutes.',
        exercises: [
          ex('romanian_deadlift_dumbbell', 4, '10-12 reps', 90),
          ex('bulgarian_split_squat', 3, '10-12 reps', 90),
          ex('leg_extension_machine', 4, '12-15 reps', 60),
          ex('lying_leg_curl_machine', 4, '12-15 reps', 60),
        ],
      },
      {
        name: 'Day 6: Arms & Core',
        description: 'Focused arm supersets, calves, and abs.',
        exercises: [
          ex('ex_ez_bar_biceps_curl', 3, '10-12 reps', 60, { supersetGroup: 1 }),
          ex('skullcrusher_barbell', 3, '10-12 reps', 60, { supersetGroup: 1 }),
          ex('cable_curl', 3, '12-15 reps', 60, { supersetGroup: 2 }),
          ex('overhead_triceps_cable', 3, '12-15 reps', 60, { supersetGroup: 2 }),
          ex('ex_cable_crunch', 4, '12-15 reps', 60),
          ex('ex_seated_calf_raise', 4, '15-20 reps', 45),
        ],
      },
    ],
  },
  {
    id: 'int_fb_db',
    badge: 'FULL\nBODY',
    badgeTone: 'cyan',
    title: 'Intermediate Full-Body (Dumbbells)',
    level: 'Intermediate',
    goal: 'Fat Loss',
    equipment: 'Dumbbells',
    description: 'High-efficiency dumbbell circuits built for lean muscle retention and metabolic conditioning.',
    routines: [
      {
        name: 'DB Conditioning 1',
        description: 'Press, squat, row, and core.',
        exercises: [
          ex('goblet_squat', 4, '12-15 reps', 75),
          ex('bench_press_dumbbell', 4, '10-12 reps', 75),
          ex('ex_bent_over_row_dumbbell', 4, '10-12 reps', 75),
          ex('lateral_raise_dumbbell', 3, '15 reps', 60),
          ex('plank', 3, '60 sec', 45),
        ],
      },
      {
        name: 'DB Conditioning 2',
        description: 'Hinge, overhead, lunge, and arms.',
        exercises: [
          ex('romanian_deadlift_dumbbell', 4, '10-12 reps', 75),
          ex('arnold_press_dumbbell', 4, '10-12 reps', 75),
          ex('walking_lunge_dumbbell', 3, '12 reps', 75),
          ex('hammer_curl_dumbbell', 3, '12-15 reps', 60, { supersetGroup: 1 }),
          ex('ex_triceps_extension_dumbbell', 3, '12-15 reps', 60, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'DB Conditioning 3',
        description: 'Metabolic strength finisher.',
        exercises: [
          ex('ex_renegade_row_dumbbell', 3, '10 reps', 60),
          ex('incline_bench_dumbbell', 4, '10-12 reps', 75),
          ex('bulgarian_split_squat', 3, '10-12 reps', 75),
          ex('ex_dumbbell_snatch', 3, '8-10 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'adv_fb_bw',
    badge: 'FULL\nBODY',
    badgeTone: 'emerald',
    title: 'Advanced Full-Body (Equipment-Free)',
    level: 'Advanced',
    goal: 'Fat Loss',
    equipment: 'Bodyweight',
    description: 'High-skill calisthenics and plyometric sessions for serious strength-to-weight mastery.',
    routines: [
      {
        name: 'BW Strength A',
        description: 'Negative pull-ups, decline push-ups, and nordic hinges.',
        exercises: [
          ex('ex_negative_pull_up', 4, '6-8 reps', 90),
          ex('ex_decline_push_up', 4, '12-15 reps', 75),
          ex('ex_nordic_hamstrings_curls', 3, '6-8 reps', 90),
          ex('ex_pike_pushup', 3, '8-12 reps', 75),
          ex('ex_side_plank', 3, '45 sec', 45),
        ],
      },
      {
        name: 'BW Explosive B',
        description: 'Fast-twitch jumps, clap push-ups, and core.',
        exercises: [
          ex('ex_clap_push_ups', 4, '6-10 reps', 90),
          ex('ex_jump_squat', 4, '10-12 reps', 75),
          ex('ex_jumping_lunge', 3, '10 reps', 75),
          ex('burpee', 3, '12-15 reps', 60),
          ex('ex_bicycle_crunch', 3, '20 reps', 45),
        ],
      },
      {
        name: 'BW Stability C',
        description: 'Control, balance, and posterior-chain durability.',
        exercises: [
          ex('ex_inverted_row', 4, '10-15 reps', 75),
          ex('ex_push_up_close_grip', 4, '12-15 reps', 75),
          ex('ex_single_leg_hip_thrust', 3, '12-15 reps', 60),
          ex('ex_dead_bug', 3, '12 reps', 45),
          ex('ex_superman', 3, '15 reps', 45),
        ],
      },
    ],
  },
]

export const ROUTINE_CATEGORIES: RoutineCategory[] = [
  {
    id: 'at_home',
    label: 'At home',
    shortHint: 'Minimal gear',
    routines: [
      {
        name: 'Full Body Muscle Builder',
        description: 'Use a sturdy chair or bench for split squats and inverted rows with a light resistance band.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_pike_pushup', 3, '8-12 reps', 60),
          ex('bulgarian_split_squat', 3, '10-12 reps', 75),
          ex('push_up', 3, '10-15 reps', 60),
          ex('ex_inverted_row', 3, '8-12 reps', 75),
          ex('ex_single_leg_hip_thrust', 3, '12-15 reps', 60),
          ex('ex_lat_pulldown_band', 3, '15-20 reps', 60),
          ex('ex_hammer_curl_band', 2, '15-20 reps', 45, { supersetGroup: 1 }),
          ex('ex_bench_dip', 2, '10-15 reps', 45, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Push-up Routine',
        description: 'Hit upper, middle, inner, and lower chest fibers using push-up angles.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_decline_push_up', 3, '10-12 reps', 60),
          ex('ex_pike_pushup', 3, '8-10 reps', 60),
          ex('ex_push_up_close_grip', 3, '10-12 reps', 60),
          ex('push_up', 3, '12-15 reps', 60),
          ex('ex_incline_push_ups', 3, '15-20 reps', 60),
        ],
      },
      {
        name: 'Upper Body Beginner',
        description: 'Simple home upper-body workout using bodyweight and optional light dumbbells.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('push_up', 3, '8-12 reps', 60),
          ex('ex_inverted_row', 3, '8-12 reps', 60),
          ex('shoulder_press_dumbbell', 3, '12-15 reps', 60),
          ex('bicep_curl_dumbbell', 3, '15-20 reps', 45, { supersetGroup: 1 }),
          ex('ex_bench_dip', 3, '10-15 reps', 45, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Home Pull Workout',
        description: 'Build back width, traps, and biceps at home with a pull-up bar or band.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_negative_pull_up', 3, '5-8 reps', 90),
          ex('ex_bent_over_row_dumbbell', 3, '10-12 reps', 75),
          ex('ex_lat_pulldown_band', 3, '15-20 reps', 60),
          ex('ex_shrug_dumbbell', 3, '12-15 reps', 60),
          ex('bicep_curl_dumbbell', 3, '15-20 reps', 60),
        ],
      },
      {
        name: 'No Equipment Lower Body',
        description: 'Unilateral legs and posterior chain with zero machines.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bulgarian_split_squat', 3, '10-12 reps', 75),
          ex('ex_nordic_hamstrings_curls', 3, '6-8 reps', 90),
          ex('bodyweight_squat', 3, '15-20 reps', 60),
          ex('ex_reverse_lunge', 3, '12 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'travel',
    label: 'Travel',
    shortHint: 'Hotel ready',
    routines: [
      {
        name: 'HIIT Circuit (No Equipment)',
        description: 'Move briskly with crisp form between exercises to spike conditioning anywhere.',
        exercises: [
          ex('ex_jump_squat', 3, '12-15 reps', 30),
          ex('ex_jumping_jack', 3, '30-35 reps', 30),
          ex('ex_high_knees', 3, '30-40 reps', 30),
          ex('ex_mountain_climber', 3, '30-40 reps', 30),
          ex('ex_jumping_lunge', 3, '10-12 reps', 30),
        ],
      },
      {
        name: 'Quick Core Blaster',
        description: 'Perform back-to-back with 20s rest for deep trunk stability.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('plank', 3, '45-60 sec', 20, { supersetGroup: 1 }),
          ex('ex_bicycle_crunch', 3, '20 reps', 20, { supersetGroup: 1 }),
          ex('ex_russian_twist_bodyweight', 3, '20 reps', 20, { supersetGroup: 1 }),
          ex('ex_dead_bug', 3, '12 reps', 30, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Leg and Glute Workout',
        description: 'Hotel-floor lower body burn without weights.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_single_leg_hip_thrust', 3, '12-15 reps', 45),
          ex('ex_lunge', 3, '12 reps', 45),
          ex('ex_glute_kickback_on_floor', 3, '15 reps', 45),
          ex('ex_single_leg_standing_calf_raise', 3, '15-20 reps', 45),
        ],
      },
      {
        name: 'Upper Body Workout',
        description: 'Crisp upper-body maintenance routine for busy trips.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('push_up', 3, '12-15 reps', 60),
          ex('ex_inverted_row', 3, '8-12 reps', 60),
          ex('ex_push_up_close_grip', 3, '10-12 reps', 60),
          ex('plank', 3, '45 sec', 45),
          ex('ex_superman', 3, '15 reps', 45),
        ],
      },
    ],
  },
  {
    id: 'dumbbells',
    label: 'Dumbbells Only',
    shortHint: 'Pair of DBs',
    routines: [
      {
        name: 'Dumbbell Arm Focus',
        description: 'High-pump supersets targeting biceps peaks and all three triceps heads.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bicep_curl_dumbbell', 3, '8-15 reps', 60),
          ex('ex_concentration_curl', 2, '15-20 reps', 45),
          ex('ex_skullcrusher_dumbbell', 2, '12-15 reps', 60, { supersetGroup: 1 }),
          ex('ex_single_arm_tricep_extension_dumbbell', 2, '15-20 reps', 60, { supersetGroup: 1 }),
          ex('triceps_kickback_dumbbell', 2, '15-20 reps', 45),
        ],
      },
      {
        name: 'Dumbbell Upper Body Focus',
        description: 'Moderate-volume upper-body workout for beginners and intermediates.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('incline_bench_dumbbell', 4, '10-12 reps', 90),
          ex('single_arm_dumbbell_row', 3, '12-15 reps', 75),
          ex('shoulder_press_dumbbell', 3, '12-15 reps', 75),
          ex('ex_bent_over_row_dumbbell', 3, '12-15 reps', 75),
          ex('lateral_raise_dumbbell', 2, '15-20 reps', 60),
          ex('hammer_curl_dumbbell', 2, '15-20 reps', 60),
        ],
      },
      {
        name: 'Full Body Dumbbell Workout for Mass',
        description: 'Only requires adjustable dumbbells for balanced full-body hypertrophy.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_floor_press_dumbbell', 4, '10-12 reps', 90),
          ex('bulgarian_split_squat', 4, '10-12 reps', 90),
          ex('ex_bent_over_row_dumbbell', 3, '12-15 reps', 75),
          ex('shoulder_press_dumbbell', 3, '12-15 reps', 75),
          ex('ex_single_leg_hip_thrust_dumbbell', 3, '12-15 reps', 60),
          ex('bicep_curl_dumbbell', 2, '15-20 reps', 60, { supersetGroup: 1 }),
          ex('ex_triceps_extension_dumbbell', 2, '15-20 reps', 60, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Dumbbell Lower Body and Glutes',
        description: 'Moderate volume leg and glute builder.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bulgarian_split_squat', 3, '12-15 reps', 90),
          ex('romanian_deadlift_dumbbell', 3, '10-12 reps', 90),
          ex('ex_split_squat_dumbbell', 3, '12-15 reps', 75),
          ex('ex_standing_calf_raise_dumbbell', 4, '15-20 reps', 45),
        ],
      },
      {
        name: 'Dumbbell HIIT Session',
        description: 'Total-body metabolic conditioning with one pair of dumbbells.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_renegade_row_dumbbell', 3, '10 reps', 45, { supersetGroup: 1 }),
          ex('ex_lunge_dumbbell', 3, '12 reps', 45, { supersetGroup: 1 }),
          ex('ex_bent_over_row_dumbbell', 3, '12 reps', 45, { supersetGroup: 1 }),
          ex('ex_frog_pumps_dumbbell', 3, '15 reps', 45, { supersetGroup: 1 }),
          ex('ex_dumbbell_snatch', 3, '10 reps', 60, { supersetGroup: 1 }),
        ],
      },
    ],
  },
  {
    id: 'band',
    label: 'Band',
    shortHint: 'Elastic tension',
    routines: [
      {
        name: 'Full Body (Resistance Band + Bodyweight)',
        description: 'Elastic-tension strength session ideal for joint-friendly training.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('push_up', 3, '10-15 reps', 60),
          ex('ex_negative_pull_up', 3, '6-8 reps', 75),
          ex('bulgarian_split_squat', 3, '12 reps', 75),
          ex('ex_lat_pulldown_band', 2, '15-25 reps', 45),
          ex('ex_chest_fly_band', 2, '15-25 reps', 45),
          ex('ex_single_leg_glute_bridge', 2, '15 reps', 45),
          ex('ex_lateral_raise_band', 2, '15-25 reps', 45),
        ],
      },
      {
        name: 'Resistance Band Leg Builder',
        description: 'Use loop bands for constant peak tension on glutes and quads.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_deadlift_band', 3, '8-10 reps', 75),
          ex('ex_squat_band', 3, '12-15 reps', 60),
          ex('ex_lateral_band_walks', 3, '15-20 reps', 45),
        ],
      },
      {
        name: 'Bands and Bodyweight Quick HIIT',
        description: 'Fast elastic-band conditioning circuit.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_squat_band', 2, '15 reps', 30, { supersetGroup: 1 }),
          ex('push_up', 2, '12 reps', 30, { supersetGroup: 1 }),
          ex('resistance_band_row', 2, '15 reps', 30, { supersetGroup: 1 }),
          ex('ex_jumping_lunge', 2, '10 reps', 30, { supersetGroup: 1 }),
          ex('ex_mountain_climber', 2, '30 reps', 45, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Band and Bodyweight Cardio Circuit',
        description: 'Keep an even tempo to maintain heart rate throughout.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('burpee', 2, '10 reps', 30),
          ex('ex_jump_squat', 2, '12 reps', 30),
          ex('ex_high_knees', 2, '30 reps', 30),
          ex('ex_lat_pulldown_band', 2, '20-25 reps', 30),
          ex('ex_lateral_band_walks', 2, '15 reps', 30),
          ex('ex_bicycle_crunch', 2, '20 reps', 30),
        ],
      },
    ],
  },
  {
    id: 'cardio_hiit',
    label: 'Cardio & HIIT',
    shortHint: 'Conditioning',
    routines: [
      {
        name: 'Core & Cardio',
        description: 'Perform each move for time or target reps with 30s recovery between sets.',
        exercises: [
          ex('ex_plank_pushup', 3, '10-12 reps', 30, { supersetGroup: 1 }),
          ex('ex_russian_twist_bodyweight', 3, '20 reps', 30, { supersetGroup: 1 }),
          ex('ex_mountain_climber', 3, '30 reps', 30, { supersetGroup: 1 }),
          ex('ex_superman', 3, '15 reps', 30, { supersetGroup: 1 }),
          ex('ex_high_knees', 3, '40 sec', 45, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'High-Intensity Blast',
        description: '40s work / 20s recovery cycling through explosive bodyweight drills.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_jumping_jack', 3, '40 sec', 20),
          ex('ex_flutter_kicks', 3, '40 sec', 20),
          ex('ex_frog_jumps', 3, '40 sec', 20),
          ex('ex_high_knee_skips', 3, '40 sec', 20),
        ],
      },
      {
        name: 'Full Body Burn',
        description: 'Endurance and strength-based movements to elevate athletic capacity.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('burpee', 2, '10-12 reps', 30),
          ex('ex_high_knees', 2, '30 sec', 30),
          ex('ex_jump_squat', 2, '12 reps', 30),
          ex('ex_mountain_climber', 2, '30 sec', 30),
          ex('ex_kneeling_push_up', 2, '12 reps', 30),
        ],
      },
      {
        name: 'Explosive HIIT Workout',
        description: '30s work / 30s recover across five dynamic plyometric exercises.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_box_jump', 3, '30 sec', 30, { supersetGroup: 1 }),
          ex('ex_clap_push_ups', 3, '30 sec', 30, { supersetGroup: 1 }),
          ex('ex_single_leg_glute_bridge', 3, '30 sec', 30, { supersetGroup: 1 }),
          ex('ex_mountain_climber', 3, '30 sec', 30, { supersetGroup: 1 }),
          ex('ex_jumping_lunge', 3, '30 sec', 45, { supersetGroup: 1 }),
        ],
      },
    ],
  },
  {
    id: 'gym',
    label: 'Gym',
    shortHint: 'Full equipment',
    routines: [
      {
        name: 'Arm Blaster',
        description: 'Three tight supersets condensing high arm volume into ~40 minutes.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_ez_bar_biceps_curl', 2, '8-10 reps', 60, { supersetGroup: 1 }),
          ex('skullcrusher_barbell', 2, '8-10 reps', 60, { supersetGroup: 1 }),
          ex('bicep_curl_dumbbell', 2, '12-15 reps', 60, { supersetGroup: 2 }),
          ex('ex_triceps_extension_dumbbell', 2, '12-15 reps', 60, { supersetGroup: 2 }),
          ex('ex_preacher_curl_machine', 2, '15-20 reps', 60, { supersetGroup: 3 }),
          ex('triceps_rope_pushdown', 2, '15-20 reps', 60, { supersetGroup: 3 }),
        ],
      },
      {
        name: 'Lower Power & Glutes',
        description: 'Box squat, hip thrust, and heavy posterior chain.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_box_squat_barbell', 5, '4-10 reps', 150, { warmup: true }),
          ex('hip_thrust_barbell', 4, '8-10 reps', 120),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 90),
          ex('ex_cable_pull_through', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Forearms & Calves Blaster',
        description: 'Short low-pressure routine for symmetrical grip and lower-leg growth.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_standing_calf_raise_machine', 2, '10-15 reps', 60),
          ex('ex_wrist_roller', 2, '15-20 reps', 45),
          ex('ex_seated_calf_raise', 2, '15-20 reps', 60),
        ],
      },
      {
        name: '3D Shoulders Workout',
        description: 'Balanced front, lateral, and rear deltoid specialization.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('shoulder_press_dumbbell', 4, '8-12 reps', 90, { warmup: true }),
          ex('ex_seated_shoulder_press_machine', 3, '10-12 reps', 90),
          ex('lateral_raise_dumbbell', 3, '12-15 reps', 60),
          ex('face_pull', 3, '20-25 reps', 60),
        ],
      },
      {
        name: 'Back Builder',
        description: 'Complete upper-back, lat width, and trap thickness workout.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_negative_pull_up', 3, '6-8 reps', 90),
          ex('bent_over_row_barbell', 3, '8-10 reps', 120, { warmup: true }),
          ex('lat_pulldown_cable', 3, '12-15 reps', 90),
          ex('ex_shrug_dumbbell', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Leg Growth Workout',
        description: 'Progressive hypertrophy for quads, hamstrings, and calves.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('squat_barbell', 5, '8-10 reps', 150, { warmup: true }),
          ex('romanian_deadlift_barbell', 4, '8-10 reps', 120),
          ex('leg_extension_machine', 3, '12-15 reps', 60),
          ex('lying_leg_curl_machine', 3, '12-15 reps', 60),
          ex('ex_standing_calf_raise_machine', 3, '15-20 reps', 60),
        ],
      },
      {
        name: 'Core Strength Workout',
        description: 'Weighted flexion, rotation, and spinal erector balance.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_cable_twist_down_to_up', 3, '12-15 reps', 60),
          ex('ex_cable_crunch', 3, '12-15 reps', 60),
          ex('back_extension', 3, '12-15 reps', 60),
        ],
      },
      {
        name: 'Barrel Chest Workout',
        description: 'Full chest development from heavy barbell pressing to peak cable contraction.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bench_press_barbell', 5, '4-10 reps', 150, { warmup: true }),
          ex('incline_bench_dumbbell', 3, '10-12 reps', 90),
          ex('ex_chest_dip', 3, '8-12 reps', 90),
          ex('cable_fly_crossovers', 3, '12-15 reps', 60),
        ],
      },
    ],
  },
  {
    id: 'bodyweight',
    label: 'Bodyweight',
    shortHint: 'No equipment',
    routines: [
      {
        name: 'Bodyweight Strength & Stability (Full Body)',
        description: 'Aim for controlled full-range reps on every set.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_negative_pull_up', 3, '6-8 reps', 90),
          ex('push_up', 3, '10-15 reps', 60),
          ex('bulgarian_split_squat', 3, '10-12 reps', 75),
          ex('ex_single_leg_glute_bridge', 2, '12-15 reps', 45),
          ex('bodyweight_squat', 2, '15-20 reps', 60),
          ex('plank', 2, '45-60 sec', 45),
        ],
      },
      {
        name: 'Bodyweight Upper Body',
        description: 'Push, pull, and core hold progression.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('ex_pike_pushup', 3, '8-12 reps', 60),
          ex('ex_negative_pull_up', 3, '6-8 reps', 90),
          ex('ex_bench_dip', 3, '10-15 reps', 60),
          ex('ex_superman', 3, '15 reps', 45),
          ex('plank', 3, '60 sec', 45),
        ],
      },
      {
        name: 'Bodyweight Lower Body',
        description: 'Deep unilateral legs and hamstring eccentrics.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('bulgarian_split_squat', 3, '10-12 reps', 75),
          ex('ex_nordic_hamstrings_curls', 3, '6-8 reps', 90),
          ex('ex_reverse_lunge', 3, '12 reps', 60),
          ex('ex_single_leg_standing_calf_raise', 3, '15-20 reps', 45),
        ],
      },
      {
        name: 'Bodyweight Plyometric Workout',
        description: 'Target fast-twitch athletic power with crisp soft landings.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('burpee', 3, '10 reps', 60),
          ex('ex_jump_squat', 3, '10-12 reps', 60),
          ex('ex_clap_push_ups', 3, '8-10 reps', 60),
          ex('ex_jumping_lunge', 3, '10 reps', 60),
        ],
      },
      {
        name: 'Bodyweight Core Workout',
        description: 'Anti-extension, anti-rotation, and lower-back stability.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('plank', 3, '45-60 sec', 30),
          ex('ex_dead_bug', 3, '12 reps', 30),
          ex('ex_side_plank', 3, '40 sec', 30),
          ex('ex_single_leg_glute_bridge', 3, '12 reps', 30),
          ex('ex_superman', 3, '15 reps', 30),
        ],
      },
    ],
  },
  {
    id: 'suspension',
    label: 'Suspension Band',
    shortHint: 'TRX / Rings',
    routines: [
      {
        name: 'Suspension Full Body',
        description: 'Total-body instability training building control and core bracing.',
        exercises: [
          ex('ex_squat_suspension', 3, '12-15 reps', 60),
          ex('ex_chest_fly_suspension', 3, '10-12 reps', 60),
          ex('ex_jack_knife_suspension', 3, '10-12 reps', 60),
          ex('ex_glute_bridge', 3, '15 reps', 45),
          ex('ex_triceps_extension_suspension', 3, '10-12 reps', 60, { supersetGroup: 1 }),
          ex('ex_bicep_curl_suspension', 3, '10-12 reps', 60, { supersetGroup: 1 }),
        ],
      },
      {
        name: 'Upper Body & Bodyweight',
        description: 'Slow controlled reps leaving 1–2 reps in reserve.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('push_up', 3, '12-15 reps', 60),
          ex('ex_front_raise_suspension', 3, '10-12 reps', 60),
          ex('ex_bicep_curl_suspension', 3, '10-12 reps', 60),
          ex('ex_triceps_extension_suspension', 3, '10-12 reps', 60),
          ex('crunch', 3, '15-20 reps', 45),
        ],
      },
      {
        name: 'Cardio & Bodyweight Circuit',
        description: 'Fast continuous circuit mixing suspension rows and plyometrics.',
        exercises: [
          ex('ex_warm_up', 1, '5 min', 0),
          ex('suspension_row', 3, '12 reps', 30, { supersetGroup: 1 }),
          ex('ex_frog_jumps', 3, '12 reps', 30, { supersetGroup: 1 }),
          ex('ex_front_raise_suspension', 3, '10 reps', 30, { supersetGroup: 1 }),
          ex('ex_jack_knife_suspension', 3, '10 reps', 30, { supersetGroup: 1 }),
          ex('ex_mountain_climber', 3, '30 reps', 45, { supersetGroup: 1 }),
        ],
      },
    ],
  },
]

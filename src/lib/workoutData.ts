import { EXTRA_BUILTIN_EXERCISES } from './exerciseCatalogExtra.ts'

export type EquipmentId =
  | 'none'
  | 'barbell'
  | 'dumbbell'
  | 'kettlebell'
  | 'machine'
  | 'plate'
  | 'cable'
  | 'resistance_band'
  | 'suspension'
  | 'other'

export type MuscleId =
  | 'abdominals'
  | 'abductors'
  | 'adductors'
  | 'biceps'
  | 'calves'
  | 'chest'
  | 'forearms'
  | 'glutes'
  | 'hamstrings'
  | 'lats'
  | 'lower_back'
  | 'neck'
  | 'quadriceps'
  | 'shoulders'
  | 'traps'
  | 'triceps'
  | 'upper_back'
  | 'cardio'
  | 'full_body'
  | 'other'

export type SetType = 'warmup' | 'normal' | 'drop' | 'failure'

export interface WorkoutSet {
  id: string
  type: SetType
  weightKg: number
  reps: number
  /** Per-side reps for unilateral / single-limb exercises (e.g. Bulgarian Split Squat, Concentration Curl). */
  leftReps?: number
  rightReps?: number
  durationSec?: number
  rpe?: number
  completed: boolean
  /** True when user explicitly skips/cuts this set instead of deleting it. */
  skipped?: boolean
  completedAt?: number
}

export interface WorkoutExercise {
  id: string
  exerciseId: string
  notes?: string
  restSec: number
  sets: WorkoutSet[]
  /** Optional shared numeric ID linking paired superset / circuit exercises. */
  supersetGroup?: number
  /** Target rep range guidance (e.g. "8-12 reps") used by smart progression hints. */
  repRange?: string
  /** Optional user override to enable/disable Left & Right side rep tracking. */
  unilateral?: boolean
}

export interface WorkoutRoutine {
  id: string
  name: string
  subtitle?: string
  folder?: string
  exercises: WorkoutExercise[]
  source: 'user' | 'program' | 'template'
  createdAt: number
  updatedAt: number
}

export interface WorkoutSession {
  id: string
  name: string
  routineId?: string
  startedAt: number
  endedAt: number
  durationSec: number
  /** Estimated active lifting time excluding tracked rest periods. */
  activeSec?: number
  /** Total rest timer seconds tracked during this session. */
  totalRestSec?: number
  /** Number of sets intentionally skipped during this session. */
  skippedSets?: number
  totalVolumeKg: number
  completedSets: number
  caloriesBurned: number
  exercises: WorkoutExercise[]
  notes?: string
  prCount?: number
}

export interface ExerciseNote {
  exerciseId: string
  text: string
  updatedAt: number
}

export type WeightUnitPref = 'kg' | 'lbs'
export type DistanceUnitPref = 'km' | 'mi'
export type MeasureUnitPref = 'cm' | 'in'
export type TrainingGoal = 'build_muscle' | 'gain_strength' | 'fat_loss'
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced'
export type CardioPref = 'none' | 'start' | 'end'
export type WorkoutLength = 'short' | 'medium' | 'long'
export type LocationPref = 'large_gym' | 'commercial_gym' | 'garage_gym' | 'at_home'
export type FocusMuscle = 'balanced' | 'core' | 'chest' | 'arms' | 'legs' | 'shoulders' | 'back'

export interface WorkoutProgram {
  weightUnit: WeightUnitPref
  distanceUnit: DistanceUnitPref
  measureUnit: MeasureUnitPref
  gender: 'male' | 'female' | 'other'
  birthDay: number
  birthMonth: number
  birthYear: number
  weightKg: number
  heightCm: number
  goal: TrainingGoal
  experience: ExperienceLevel
  guided: boolean
  daysPerWeek: number
  cardio: CardioPref
  focus: FocusMuscle
  length: WorkoutLength
  location: LocationPref
  equipment: EquipmentId[]
  createdAt: number
}

export interface ExerciseDef {
  id: string
  name: string
  primaryMuscle: MuscleId
  secondaryMuscles: MuscleId[]
  equipment: EquipmentId
  popular?: boolean
  cardio?: boolean
  instructions: string[]
  tip: string
  /** Bodyweight-multiple 1RM ratios for [beginner, intermediate, advanced, elite] */
  standards?: [number, number, number, number]
  custom?: boolean
}

export const EQUIPMENT_META: Record<EquipmentId, { label: string }> = {
  none: { label: 'Bodyweight' },
  barbell: { label: 'Barbell' },
  dumbbell: { label: 'Dumbbell' },
  kettlebell: { label: 'Kettlebell' },
  machine: { label: 'Machine' },
  cable: { label: 'Cable' },
  plate: { label: 'Plate' },
  resistance_band: { label: 'Resistance Band' },
  suspension: { label: 'Suspension Band' },
  other: { label: 'Other' },
}

export function getEquipmentTipHeading(eq: EquipmentId): string {
  if (eq === 'none') return 'How to log bodyweight exercises:'
  return `How to log ${EQUIPMENT_META[eq].label.toLowerCase()} exercises:`
}

export const EQUIPMENT_FILTER_ORDER: EquipmentId[] = [
  'none',
  'barbell',
  'dumbbell',
  'kettlebell',
  'machine',
  'cable',
  'plate',
  'resistance_band',
  'suspension',
  'other',
]

export const MUSCLE_META: Record<MuscleId, { label: string; group: 'upper' | 'lower' | 'other'; view: 'front' | 'back' | 'both' }> = {
  abdominals: { label: 'Abdominals', group: 'upper', view: 'front' },
  biceps: { label: 'Biceps', group: 'upper', view: 'front' },
  chest: { label: 'Chest', group: 'upper', view: 'front' },
  forearms: { label: 'Forearms', group: 'upper', view: 'front' },
  lats: { label: 'Lats', group: 'upper', view: 'back' },
  lower_back: { label: 'Lower Back', group: 'upper', view: 'back' },
  neck: { label: 'Neck', group: 'upper', view: 'front' },
  shoulders: { label: 'Shoulders', group: 'upper', view: 'front' },
  traps: { label: 'Traps', group: 'upper', view: 'back' },
  triceps: { label: 'Triceps', group: 'upper', view: 'back' },
  upper_back: { label: 'Upper Back', group: 'upper', view: 'back' },
  abductors: { label: 'Abductors', group: 'lower', view: 'back' },
  adductors: { label: 'Adductors', group: 'lower', view: 'front' },
  calves: { label: 'Calves', group: 'lower', view: 'back' },
  glutes: { label: 'Glutes', group: 'lower', view: 'back' },
  hamstrings: { label: 'Hamstrings', group: 'lower', view: 'back' },
  quadriceps: { label: 'Quadriceps', group: 'lower', view: 'front' },
  cardio: { label: 'Cardio', group: 'other', view: 'both' },
  full_body: { label: 'Full Body', group: 'other', view: 'both' },
  other: { label: 'Other', group: 'other', view: 'both' },
}

export const EQUIPMENT_GROUPS: { title: string; items: { id: string; label: string; equipment: EquipmentId }[] }[] = [
  {
    title: 'Weights and Bars',
    items: [
      { id: 'dumbbell', label: 'Dumbbell', equipment: 'dumbbell' },
      { id: 'barbell', label: 'Barbell', equipment: 'barbell' },
      { id: 'plate', label: 'Plate', equipment: 'plate' },
      { id: 'kettlebell', label: 'Kettlebell', equipment: 'kettlebell' },
      { id: 'ez_bar', label: 'EZ Bar', equipment: 'barbell' },
      { id: 'landmine', label: 'Landmine', equipment: 'barbell' },
      { id: 'trap_bar', label: 'Trap Bar', equipment: 'barbell' },
    ],
  },
  {
    title: 'Benches and Racks',
    items: [
      { id: 'pullup_bar', label: 'Pull Up Bar', equipment: 'none' },
      { id: 'squat_rack', label: 'Squat Rack', equipment: 'barbell' },
      { id: 'flat_bench', label: 'Flat Bench', equipment: 'dumbbell' },
      { id: 'adjustable_bench', label: 'Adjustable Bench', equipment: 'dumbbell' },
      { id: 'dip_bar', label: 'Dip Bar', equipment: 'none' },
    ],
  },
  {
    title: 'Machines',
    items: [
      { id: 'single_cable', label: 'Single Cable Machine', equipment: 'cable' },
      { id: 'dual_cable', label: 'Dual Cable Machine', equipment: 'cable' },
      { id: 'lat_pulldown', label: 'Lat Pulldown Cable', equipment: 'cable' },
      { id: 'leg_press', label: 'Leg Press Machine', equipment: 'machine' },
      { id: 'smith_machine', label: 'Smith Machine', equipment: 'machine' },
      { id: 'stack_machines', label: 'Stack Machines', equipment: 'machine' },
      { id: 'plate_machines', label: 'Plate Machines', equipment: 'machine' },
    ],
  },
  {
    title: 'Cardio',
    items: [
      { id: 'treadmill', label: 'Treadmill', equipment: 'machine' },
      { id: 'rowing_machine', label: 'Rowing Machine', equipment: 'machine' },
      { id: 'spinning', label: 'Spinning Bike', equipment: 'machine' },
      { id: 'elliptical', label: 'Elliptical Trainer', equipment: 'machine' },
      { id: 'stair_machine', label: 'Stair Machine', equipment: 'machine' },
    ],
  },
  {
    title: 'Other',
    items: [
      { id: 'suspension', label: 'Suspension Band', equipment: 'suspension' },
      { id: 'resistance_band', label: 'Resistance Band', equipment: 'resistance_band' },
      { id: 'battle_rope', label: 'Battle Rope', equipment: 'other' },
      { id: 'jump_rope', label: 'Jump Rope', equipment: 'other' },
    ],
  },
]

export const DEFAULT_EQUIPMENT_BY_LOCATION: Record<LocationPref, EquipmentId[]> = {
  large_gym: ['none', 'barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'plate', 'resistance_band', 'suspension', 'other'],
  commercial_gym: ['none', 'barbell', 'dumbbell', 'machine', 'cable', 'plate'],
  garage_gym: ['none', 'barbell', 'dumbbell', 'plate', 'resistance_band'],
  at_home: ['none', 'dumbbell', 'resistance_band'],
}

export const BUILTIN_EXERCISES: ExerciseDef[] = [
  // Chest
  {
    id: 'bench_press_barbell',
    name: 'Bench Press (Barbell)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['triceps', 'shoulders'],
    equipment: 'barbell',
    popular: true,
    tip: 'Enter the total weight of the bar plus both sides.',
    standards: [0.65, 1.0, 1.35, 1.65],
    instructions: [
      'Lie flat on the bench with your eyes under the bar and feet planted firmly.',
      'Grip slightly wider than shoulder width, retract your shoulder blades, and unrack.',
      'Lower the bar under control to your mid-chest with elbows angled ~45°.',
      'Press powerfully upward until arms are locked while keeping glutes on the bench.',
    ],
  },
  {
    id: 'bench_press_dumbbell',
    name: 'Bench Press (Dumbbell)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['triceps', 'shoulders'],
    equipment: 'dumbbell',
    popular: true,
    tip: 'Log the combined weight or per dumbbell consistently across sessions.',
    standards: [0.5, 0.8, 1.1, 1.35],
    instructions: [
      'Sit on a flat bench with dumbbells resting on your thighs and kick back into position.',
      'Hold dumbbells over your chest with wrists stacked and palms facing forward.',
      'Lower slowly until elbows dip slightly below bench height for a deep stretch.',
      'Press back up along a gentle arc without clanking the dumbbells together.',
    ],
  },
  {
    id: 'incline_bench_dumbbell',
    name: 'Incline Bench Press (Dumbbell)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['shoulders', 'triceps'],
    equipment: 'dumbbell',
    popular: true,
    tip: 'Set the bench to 30° for optimal upper-chest tension.',
    instructions: [
      'Adjust the bench to a 30° incline and plant both feet solidly.',
      'Press dumbbells over your upper chest with elbows slightly tucked.',
      'Lower slowly until you feel a stretch across your clavicular chest.',
      'Drive upward under control to near lockout.',
    ],
  },
  {
    id: 'incline_bench_barbell',
    name: 'Incline Bench Press (Barbell)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['shoulders', 'triceps'],
    equipment: 'barbell',
    tip: 'Keep wrists neutral and touch just below your collarbone.',
    instructions: [
      'Set the bench to 30° and grip the barbell slightly wider than shoulder width.',
      'Retract your shoulder blades, brace your core, and unrack over your collarbones.',
      'Lower steadily to your upper chest while keeping elbows tucked ~45°.',
      'Press smoothly up and slightly back to lockout without shrugging.',
    ],
  },
  {
    id: 'cable_fly_crossovers',
    name: 'Cable Fly Crossovers',
    primaryMuscle: 'chest',
    secondaryMuscles: ['shoulders'],
    equipment: 'cable',
    popular: true,
    tip: 'Log weight per stack side and focus on squeezing across the sternum.',
    instructions: [
      'Set dual pulleys to upper-chest height and step forward into a staggered stance.',
      'Maintain a soft bend in your elbows and bring handles together in a wide arc.',
      'Pause briefly at full contraction, then return slowly under control.',
    ],
  },
  {
    id: 'chest_press_machine',
    name: 'Chest Press (Machine)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['triceps', 'shoulders'],
    equipment: 'machine',
    tip: 'Adjust seat height so handles line up with your mid-chest.',
    instructions: [
      'Sit firmly against the pad with shoulders down and back.',
      'Press the handles forward until arms are nearly extended.',
      'Control the return without letting the weight stack clang.',
    ],
  },
  {
    id: 'pec_deck_fly',
    name: 'Butterfly (Pec Deck)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['shoulders'],
    equipment: 'machine',
    tip: 'Keep your chest lifted and avoid shrugging during the squeeze.',
    instructions: [
      'Align seat height so your forearms are parallel to the floor.',
      'Sweep arms together smoothly until pads meet in front of your chest.',
      'Return slowly until you feel a comfortable stretch across your pecs.',
    ],
  },
  {
    id: 'push_up',
    name: 'Push Up',
    primaryMuscle: 'chest',
    secondaryMuscles: ['triceps', 'shoulders', 'abdominals'],
    equipment: 'none',
    popular: true,
    tip: 'Track bodyweight reps with 0 kg, or enter added belt or plate weight.',
    instructions: [
      'Start in a high plank with hands just outside shoulder width and core braced.',
      'Lower your chest smoothly toward the floor with elbows angled ~45°.',
      'Pause briefly just above the floor without letting your hips sag.',
      'Press the floor away until arms are straight and shoulders stay packed.',
    ],
  },
  {
    id: 'chest_dip',
    name: 'Chest Dip (Weighted)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['triceps', 'shoulders'],
    equipment: 'none',
    tip: 'Lean your torso forward ~20° to emphasize the lower chest.',
    instructions: [
      'Support yourself on parallel bars with a slight forward torso lean.',
      'Lower until upper arms reach parallel or slightly below.',
      'Drive up powerfully without locking harshly at the top.',
    ],
  },
  {
    id: 'chest_fly_dumbbell',
    name: 'Chest Fly (Dumbbell)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['shoulders'],
    equipment: 'dumbbell',
    tip: 'Use moderate weight and control the bottom stretch.',
    instructions: [
      'Lie flat with dumbbells pressed above your chest and palms facing each other.',
      'Open arms wide with a fixed soft bend in the elbows.',
      'Bring dumbbells back together by hugging a barrel with your pecs.',
    ],
  },
  {
    id: 'decline_bench_barbell',
    name: 'Decline Bench Press (Barbell)',
    primaryMuscle: 'chest',
    secondaryMuscles: ['triceps', 'shoulders'],
    equipment: 'barbell',
    tip: 'Secure your legs tightly before unracking.',
    instructions: [
      'Lock ankles under the pads and grip the bar slightly wider than shoulders.',
      'Lower to the lower sternum under full control.',
      'Press straight up over the shoulder line.',
    ],
  },

  // Back & Lats
  {
    id: 'bent_over_row_barbell',
    name: 'Bent Over Row (Barbell)',
    primaryMuscle: 'upper_back',
    secondaryMuscles: ['lats', 'biceps', 'lower_back'],
    equipment: 'barbell',
    popular: true,
    tip: 'Keep a neutral spine and pull toward your lower ribs.',
    standards: [0.55, 0.85, 1.15, 1.4],
    instructions: [
      'Hinge at the hips to roughly 45° with knees softly bent and core braced.',
      'Grip the bar just outside shoulder width with arms hanging vertically.',
      'Drive elbows back to pull the bar cleanly to your lower abdomen.',
      'Lower with control while maintaining your hip hinge.',
    ],
  },
  {
    id: 'deadlift_barbell',
    name: 'Deadlift (Barbell)',
    primaryMuscle: 'glutes',
    secondaryMuscles: ['hamstrings', 'lower_back', 'upper_back', 'traps'],
    equipment: 'barbell',
    popular: true,
    tip: 'Log total barbell + plate weight; keep the bar gliding close to your shins.',
    standards: [1.0, 1.5, 2.0, 2.5],
    instructions: [
      'Stand with feet hip-width and the barbell over the middle of your feet.',
      'Hinge down, grip just outside your shins, lift your chest, and pack your lats.',
      'Push the floor away with your legs, driving hips forward smoothly to lockout.',
      'Return the bar by hinging hips back first, keeping a flat neutral spine.',
    ],
  },
  {
    id: 'lat_pulldown_cable',
    name: 'Lat Pulldown (Cable)',
    primaryMuscle: 'lats',
    secondaryMuscles: ['biceps', 'upper_back'],
    equipment: 'cable',
    popular: true,
    tip: 'Pull elbows down toward your pockets instead of leaning way back.',
    instructions: [
      'Lock thighs firmly under the pad and grip the bar slightly wider than shoulders.',
      'Depress your shoulder blades and pull the bar smoothly to your upper chest.',
      'Pause briefly, then let your arms extend upward for a full lat stretch.',
    ],
  },
  {
    id: 'pull_up',
    name: 'Pull Up',
    primaryMuscle: 'lats',
    secondaryMuscles: ['biceps', 'upper_back', 'forearms'],
    equipment: 'none',
    popular: true,
    tip: 'Track bodyweight reps with 0 kg, or enter added belt weight.',
    instructions: [
      'Hang from the bar with an overhand grip slightly wider than shoulder width.',
      'Initiate by pulling shoulder blades down and bracing your core.',
      'Drive elbows toward your ribs until your chin clears the bar.',
      'Lower under control to a full dead-hang stretch before the next rep.',
    ],
  },
  {
    id: 'chin_up',
    name: 'Chin Up',
    primaryMuscle: 'lats',
    secondaryMuscles: ['biceps', 'upper_back'],
    equipment: 'none',
    tip: 'Use an underhand shoulder-width grip to recruit extra biceps.',
    instructions: [
      'Grip the bar palms-facing-you at shoulder width.',
      'Pull smoothly until your upper chest approaches the bar.',
      'Lower cleanly all the way down between reps.',
    ],
  },
  {
    id: 'seated_cable_row',
    name: 'Seated Cable Row - V Grip (Cable)',
    primaryMuscle: 'upper_back',
    secondaryMuscles: ['lats', 'biceps'],
    equipment: 'cable',
    popular: true,
    tip: 'Stay tall through your torso; avoid rocking for momentum.',
    instructions: [
      'Sit with knees slightly bent, chest lifted, and grab the V-handle.',
      'Pull smoothly toward your lower ribs while squeezing shoulder blades together.',
      'Extend arms forward slowly until you feel a stretch in the mid-back.',
    ],
  },
  {
    id: 'single_arm_dumbbell_row',
    name: 'Dumbbell Row',
    primaryMuscle: 'lats',
    secondaryMuscles: ['upper_back', 'biceps'],
    equipment: 'dumbbell',
    tip: 'Row the dumbbell back toward your hip rather than straight up.',
    instructions: [
      'Brace one knee and hand on a flat bench with your spine parallel to the floor.',
      'Let the dumbbell hang slightly forward, then pull your elbow past your ribs.',
      'Lower slowly to a full stretch before starting the next rep.',
    ],
  },
  {
    id: 'face_pull',
    name: 'Face Pull',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['upper_back', 'traps'],
    equipment: 'cable',
    popular: true,
    tip: 'Use a rope attachment at face height and rotate thumbs backward.',
    instructions: [
      'Set a rope attachment at face height and step back with arms extended.',
      'Hold the rope with a neutral thumb-back grip and shoulders relaxed.',
      'Pull the center of the rope toward your forehead while flaring elbows high.',
      'Externally rotate at peak contraction, pause, then extend smoothly.',
    ],
  },
  {
    id: 'straight_arm_pulldown',
    name: 'Straight Arm Lat Pulldown (Cable)',
    primaryMuscle: 'lats',
    secondaryMuscles: ['triceps', 'abdominals'],
    equipment: 'cable',
    tip: 'Keep a slight fixed elbow bend and hinge slightly forward.',
    instructions: [
      'Grab the rope or straight bar overhead with arms mostly straight.',
      'Sweep your hands down to your thighs by contracting your lats.',
      'Return slowly overhead to a deep stretch.',
    ],
  },
  {
    id: 'shrug_barbell',
    name: 'Shrug (Barbell)',
    primaryMuscle: 'traps',
    secondaryMuscles: ['forearms'],
    equipment: 'barbell',
    tip: 'Lift straight up and pause at the top—do not roll shoulders.',
    instructions: [
      'Stand upright holding a barbell in front of your thighs.',
      'Elevate your shoulders straight toward your ears and hold for one second.',
      'Lower slowly back down to a full stretch.',
    ],
  },
  {
    id: 'back_extension',
    name: 'Back Extension (Hyperextension)',
    primaryMuscle: 'lower_back',
    secondaryMuscles: ['glutes', 'hamstrings'],
    equipment: 'machine',
    tip: 'Stop at a straight line—avoid overextending past neutral.',
    instructions: [
      'Set the hip pad just below your hip crease so you can hinge freely.',
      'Cross arms over your chest or hold a light plate snugly.',
      'Lower your torso down with control while maintaining a flat neutral spine.',
      'Raise back up by squeezing glutes and spinal erectors to a straight line.',
    ],
  },
  {
    id: 'band_pullapart',
    name: 'Band Pullaparts',
    primaryMuscle: 'upper_back',
    secondaryMuscles: ['shoulders'],
    equipment: 'resistance_band',
    tip: 'Great warm-up or posture finisher between pressing sets.',
    instructions: [
      'Hold a light resistance band straight out at chest height.',
      'Pull arms horizontally apart until the band touches your chest.',
      'Return slowly with tension maintained throughout.',
    ],
  },

  // Shoulders
  {
    id: 'overhead_press_barbell',
    name: 'Overhead Press (Barbell)',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['triceps', 'upper_back', 'abdominals'],
    equipment: 'barbell',
    popular: true,
    tip: 'Squeeze glutes and brace abs so your lower back stays neutral.',
    standards: [0.4, 0.65, 0.9, 1.15],
    instructions: [
      'Unrack the bar resting across your front delts just above your collarbone.',
      'Tuck your chin slightly and press vertically until locked out overhead.',
      'Bring your head subtly through once the bar clears your forehead.',
      'Lower under control back to the starting rack position.',
    ],
  },
  {
    id: 'shoulder_press_dumbbell',
    name: 'Shoulder Press (Dumbbell)',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['triceps'],
    equipment: 'dumbbell',
    popular: true,
    tip: 'Position elbows slightly in front of your torso (~30° scapular plane).',
    instructions: [
      'Sit upright against a vertical or high-incline bench.',
      'Press dumbbells overhead until arms are extended without locking violently.',
      'Lower calmly down until handles pass ear level.',
    ],
  },
  {
    id: 'lateral_raise_dumbbell',
    name: 'Lateral Raise (Dumbbell)',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['traps'],
    equipment: 'dumbbell',
    popular: true,
    tip: 'Lead with your elbows and use controlled, swing-free reps.',
    instructions: [
      'Stand tall holding dumbbells at your sides with soft elbows.',
      'Raise arms outward in a slight forward arc until parallel to the floor.',
      'Lower slowly for 2–3 seconds to keep tension on the side delts.',
    ],
  },
  {
    id: 'lateral_raise_cable',
    name: 'Lateral Raise (Cable)',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['traps'],
    equipment: 'cable',
    tip: 'Set pulley to wrist height for constant bottom-range tension.',
    instructions: [
      'Stand sideways to a low pulley and grasp the handle with the far hand.',
      'Sweep the arm outward until roughly shoulder height.',
      'Return slowly across the front of your hips without resting.',
    ],
  },
  {
    id: 'rear_delt_fly_dumbbell',
    name: 'Rear Delt Reverse Fly (Dumbbell)',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['upper_back'],
    equipment: 'dumbbell',
    tip: 'Keep weight light and think about pushing hands outward to the walls.',
    instructions: [
      'Hinge forward until your torso is nearly parallel to the ground.',
      'Raise dumbbells wide to the sides while squeezing your rear delts.',
      'Lower under full control.',
    ],
  },
  {
    id: 'arnold_press_dumbbell',
    name: 'Arnold Press (Dumbbell)',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['triceps'],
    equipment: 'dumbbell',
    tip: 'Rotate smoothly from palms-in to palms-forward as you press.',
    instructions: [
      'Start with dumbbells held at chin level with palms facing you.',
      'Rotate forearms outward while pressing directly overhead.',
      'Reverse the motion on the way down.',
    ],
  },
  {
    id: 'upright_row_barbell',
    name: 'Upright Row (Barbell)',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['traps', 'biceps'],
    equipment: 'barbell',
    tip: 'Take a wider shoulder-width grip to keep shoulders comfortable.',
    instructions: [
      'Hold a barbell at thigh level with hands shoulder-width apart.',
      'Pull elbows upward until upper arms reach chest height.',
      'Lower smoothly to full extension.',
    ],
  },

  // Biceps
  {
    id: 'bicep_curl_barbell',
    name: 'Bicep Curl (Barbell)',
    primaryMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'barbell',
    popular: true,
    tip: 'Log the total weight of the bar plus both sides.',
    standards: [0.35, 0.55, 0.75, 0.95],
    instructions: [
      'Pick the bar up and hold it with a grip slightly wider than your hips. Your arms should be straight, with your palms facing forward.',
      'Straighten your back, bring your chest out, take a breath, and curl the barbell, exhaling at the top. Don’t use body swinging and momentum to lift the bar; only your bicep strength.',
      'Lower the bar slowly as you breathe in, extending your arms and stretching your biceps.',
      'Repeat.',
    ],
  },
  {
    id: 'bicep_curl_dumbbell',
    name: 'Bicep Curl (Dumbbell)',
    primaryMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'dumbbell',
    popular: true,
    tip: 'Keep elbows pinned at your sides and supinate palms at the top.',
    instructions: [
      'Stand tall holding dumbbells at your sides with shoulders relaxed.',
      'Curl smoothly while rotating palms upward, squeezing your biceps at the top.',
      'Lower slowly until arms are fully extended.',
    ],
  },
  {
    id: 'hammer_curl_dumbbell',
    name: 'Hammer Curl (Dumbbell)',
    primaryMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'dumbbell',
    popular: true,
    tip: 'Neutral grip targets the brachialis and forearm thickness.',
    instructions: [
      'Hold dumbbells with palms facing each other at your sides.',
      'Curl up smoothly without twisting your wrists or swinging your torso.',
      'Lower slowly back down to full extension.',
    ],
  },
  {
    id: 'preacher_curl_barbell',
    name: 'Preacher Curl (Barbell)',
    primaryMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'barbell',
    tip: 'Avoid slamming elbows into full lockout at the bottom.',
    instructions: [
      'Rest the backs of your upper arms firmly against the angled pad.',
      'Curl the bar up to the top without lifting your elbows off the pad.',
      'Lower smoothly with controlled tension.',
    ],
  },
  {
    id: 'cable_curl',
    name: 'Bicep Curl (Cable)',
    primaryMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'cable',
    tip: 'Constant cable tension makes the top squeeze especially crisp.',
    instructions: [
      'Attach a straight bar or EZ attachment to a low pulley.',
      'Keep elbows steady beside your torso and curl smoothly to shoulder level.',
      'Lower slowly until arms straighten completely.',
    ],
  },
  {
    id: 'spider_curl_dumbbell',
    name: 'Spider Curl (Dumbbell)',
    primaryMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'dumbbell',
    tip: 'Chest-supported on an incline bench removes all momentum.',
    instructions: [
      'Lie chest-down on a 45° incline bench with arms hanging straight.',
      'Curl dumbbells toward your shoulders while keeping upper arms vertical.',
      'Pause briefly, then lower cleanly.',
    ],
  },

  // Triceps
  {
    id: 'triceps_rope_pushdown',
    name: 'Triceps Rope Pushdown',
    primaryMuscle: 'triceps',
    secondaryMuscles: ['forearms'],
    equipment: 'cable',
    popular: true,
    tip: 'Split the rope handles apart at the bottom for peak contraction.',
    instructions: [
      'Stand facing a high pulley with elbows tucked tightly to your ribs.',
      'Push the rope straight down and spread the ends apart at full extension.',
      'Return smoothly until forearms reach just above parallel.',
    ],
  },
  {
    id: 'triceps_pushdown_bar',
    name: 'Triceps Pushdown',
    primaryMuscle: 'triceps',
    secondaryMuscles: [],
    equipment: 'cable',
    popular: true,
    tip: 'Use a slight forward lean to keep arms vertical under the stack.',
    instructions: [
      'Grab the straight or V-bar overhand with elbows pinned near your sides.',
      'Extend down fully until arms lock softly.',
      'Control the ascent without letting shoulders rise.',
    ],
  },
  {
    id: 'skullcrusher_barbell',
    name: 'Skullcrusher (Barbell)',
    primaryMuscle: 'triceps',
    secondaryMuscles: ['forearms'],
    equipment: 'barbell',
    tip: 'Lower slightly behind your forehead for a deeper long-head stretch.',
    instructions: [
      'Lie flat holding an EZ bar or barbell straight above your eyes.',
      'Bend only at the elbows to lower smoothly behind your forehead.',
      'Extend back upward cleanly while keeping upper arms stable.',
    ],
  },
  {
    id: 'overhead_triceps_cable',
    name: 'Overhead Triceps Extension (Cable)',
    primaryMuscle: 'triceps',
    secondaryMuscles: [],
    equipment: 'cable',
    tip: 'High stretch overhead emphasizes the triceps long head.',
    instructions: [
      'Face away from a low or mid pulley holding the rope behind your head.',
      'Brace your core and extend forearms straight forward/upward.',
      'Allow a controlled stretch behind your head between reps.',
    ],
  },
  {
    id: 'triceps_dip',
    name: 'Triceps Dip',
    primaryMuscle: 'triceps',
    secondaryMuscles: ['chest', 'shoulders'],
    equipment: 'none',
    tip: 'Stay upright to keep the load concentrated on the triceps.',
    instructions: [
      'Hold parallel bars with an upright torso and elbows tucked back.',
      'Lower cleanly until upper arms reach parallel.',
      'Press powerfully back up to lockout.',
    ],
  },
  {
    id: 'triceps_kickback_dumbbell',
    name: 'Triceps Kickback (Dumbbell)',
    primaryMuscle: 'triceps',
    secondaryMuscles: [],
    equipment: 'dumbbell',
    tip: 'Keep upper arms frozen parallel to the floor throughout.',
    instructions: [
      'Hinge forward with elbows tucked tightly alongside your ribs.',
      'Extend forearms straight back until arms are fully straight.',
      'Pause for a beat, then bend elbows back down smoothly.',
    ],
  },

  // Legs — Quadriceps, Hamstrings, Glutes, Calves, Adductors/Abductors
  {
    id: 'squat_barbell',
    name: 'Squat (Barbell)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'hamstrings', 'lower_back', 'abdominals'],
    equipment: 'barbell',
    popular: true,
    tip: 'Enter the total weight of the bar plus both sides.',
    standards: [0.85, 1.25, 1.65, 2.05],
    instructions: [
      'Set the bar securely across your upper traps/rear delts with feet shoulder width.',
      'Take a deep belly breath, brace your core, and sit down between your hips.',
      'Descend until thighs reach at least parallel while knees track over toes.',
      'Drive upward through the mid-foot until standing tall.',
    ],
  },
  {
    id: 'leg_press_machine',
    name: 'Leg Press (Machine)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'hamstrings'],
    equipment: 'machine',
    popular: true,
    tip: 'Keep lower back glued to the pad at the bottom of the rep.',
    instructions: [
      'Place feet shoulder-width on the sled and disengage the safety locks.',
      'Lower slowly until knees reach ~90° without lifting your hips.',
      'Press smoothly back up without hyperextending your knees.',
    ],
  },
  {
    id: 'romanian_deadlift_barbell',
    name: 'Romanian Deadlift (Barbell)',
    primaryMuscle: 'hamstrings',
    secondaryMuscles: ['glutes', 'lower_back', 'forearms'],
    equipment: 'barbell',
    popular: true,
    tip: 'Stop when your hips stop traveling backward to protect your lower back.',
    standards: [0.75, 1.15, 1.5, 1.85],
    instructions: [
      'Stand holding a barbell at hip level with knees softly unlocked.',
      'Push your hips straight back while sliding the bar close to your thighs.',
      'Feel a deep hamstring stretch around mid-shin, then drive hips forward.',
    ],
  },
  {
    id: 'romanian_deadlift_dumbbell',
    name: 'Romanian Deadlift (Dumbbell)',
    primaryMuscle: 'hamstrings',
    secondaryMuscles: ['glutes', 'lower_back'],
    equipment: 'dumbbell',
    tip: 'Great joint-friendly hamstring builder for home or gym.',
    instructions: [
      'Hold dumbbells in front of your thighs with shoulders packed down.',
      'Hinge hips back keeping your spine neutral and dumbbells hugging your legs.',
      'Squeeze glutes forcefully to stand upright.',
    ],
  },
  {
    id: 'leg_extension_machine',
    name: 'Leg Extension (Machine)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: [],
    equipment: 'machine',
    popular: true,
    tip: 'Pause 1 second at peak knee extension for deep quad burn.',
    instructions: [
      'Align your knee joint with the pivot point of the machine.',
      'Extend your legs smoothly upward to full straightness.',
      'Lower under control without resting the weight stack.',
    ],
  },
  {
    id: 'lying_leg_curl_machine',
    name: 'Lying Leg Curl (Machine)',
    primaryMuscle: 'hamstrings',
    secondaryMuscles: ['calves'],
    equipment: 'machine',
    tip: 'Press your hips into the pad throughout each rep.',
    instructions: [
      'Lie face-down with the ankle roller just above your heels.',
      'Curl heels toward your glutes smoothly without arching your back.',
      'Lower slowly to full knee extension.',
    ],
  },
  {
    id: 'bulgarian_split_squat',
    name: 'Bulgarian Split Squat (Dumbbell)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'hamstrings'],
    equipment: 'dumbbell',
    tip: 'Keep a slight forward torso lean to recruit extra glute power.',
    instructions: [
      'Rest the top of your back foot on a bench and step forward with the working leg.',
      'Lower straight down until your back knee hovers just off the floor.',
      'Drive through your front mid-foot back to standing.',
    ],
  },
  {
    id: 'goblet_squat',
    name: 'Goblet Squat',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'abdominals'],
    equipment: 'dumbbell',
    tip: 'Hold one dumbbell or kettlebell tight against your sternum.',
    instructions: [
      'Stand slightly wider than hip width with toes turned out slightly.',
      'Sit smoothly down between your knees while keeping your chest upright.',
      'Drive back up cleanly.',
    ],
  },
  {
    id: 'hip_thrust_barbell',
    name: 'Hip Thrust (Barbell)',
    primaryMuscle: 'glutes',
    secondaryMuscles: ['hamstrings', 'quadriceps'],
    equipment: 'barbell',
    popular: true,
    tip: 'Use a foam pad on the bar and tuck your chin at full hip extension.',
    instructions: [
      'Rest upper back on a bench with barbell across your hips and feet flat.',
      'Drive heels down to lift hips until shins are vertical and glutes fully lock.',
      'Lower under control without losing spinal neutrality.',
    ],
  },
  {
    id: 'glute_bridge_barbell',
    name: 'Glute Bridge (Barbell)',
    primaryMuscle: 'glutes',
    secondaryMuscles: ['hamstrings'],
    equipment: 'barbell',
    tip: 'Pause for a full second squeezing hard at the top.',
    instructions: [
      'Lie flat on the floor with knees bent and bar positioned over your hips.',
      'Drive through your heels to raise hips into a straight shoulder-to-knee line.',
      'Lower slowly back to the floor.',
    ],
  },
  {
    id: 'walking_lunge_dumbbell',
    name: 'Walking Lunge (Dumbbell)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'hamstrings', 'calves'],
    equipment: 'dumbbell',
    tip: 'Take steady, controlled strides keeping knees aligned with toes.',
    instructions: [
      'Hold dumbbells at your sides and step forward into a long stride.',
      'Lower the trailing knee gently toward the floor.',
      'Push through your front foot directly into the next step.',
    ],
  },
  {
    id: 'standing_calf_raise',
    name: 'Standing Calf Raise',
    primaryMuscle: 'calves',
    secondaryMuscles: [],
    equipment: 'machine',
    tip: 'Pause briefly at the bottom stretch to remove elastic bounce.',
    instructions: [
      'Stand with the balls of your feet on the edge of the platform.',
      'Lower heels deeply below platform level for a full stretch.',
      'Drive upward onto your big toes and hold briefly at peak squeeze.',
    ],
  },
  {
    id: 'hip_abduction_machine',
    name: 'Hip Abduction (Machine)',
    primaryMuscle: 'abductors',
    secondaryMuscles: ['glutes'],
    equipment: 'machine',
    tip: 'Keep your back seated solidly or lean slightly forward for glute medius.',
    instructions: [
      'Position knees comfortably against the outer pads.',
      'Push thighs apart smoothly and pause at the widest point.',
      'Return slowly under control.',
    ],
  },
  {
    id: 'hip_adduction_machine',
    name: 'Hip Adduction (Machine)',
    primaryMuscle: 'adductors',
    secondaryMuscles: [],
    equipment: 'machine',
    tip: 'Control the eccentric stretch and avoid slamming the inner pads.',
    instructions: [
      'Start with legs comfortably wide inside the thigh pads.',
      'Squeeze knees smoothly together.',
      'Return with control to your comfortable starting range.',
    ],
  },
  {
    id: 'sumo_squat_kettlebell',
    name: 'Sumo Squat (Kettlebell)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['adductors', 'glutes'],
    equipment: 'kettlebell',
    tip: 'Stand wide with toes pointed ~35° outward.',
    instructions: [
      'Hold a kettlebell between your legs with arms straight down.',
      'Lower straight down keeping torso upright and knees tracking wide.',
      'Drive through your mid-foot back to standing.',
    ],
  },
  {
    id: 'bodyweight_squat',
    name: 'Squat (Bodyweight)',
    primaryMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'hamstrings'],
    equipment: 'none',
    tip: 'Control the descent and keep heels glued to the floor.',
    instructions: [
      'Stand with feet shoulder width and toes slightly turned out.',
      'Sit hips back and down until thighs reach parallel.',
      'Stand tall squeezing glutes at the top.',
    ],
  },

  // Core & Forearms & Neck
  {
    id: 'plank',
    name: 'Plank',
    primaryMuscle: 'abdominals',
    secondaryMuscles: ['shoulders', 'lower_back'],
    equipment: 'none',
    popular: true,
    tip: 'Log seconds in the reps box or use a crisp 60-second hold.',
    instructions: [
      'Support yourself on forearms and toes with body in one rigid line.',
      'Tuck your pelvis slightly and squeeze glutes and quads.',
      'Hold steadily while breathing calmly through your nose.',
    ],
  },
  {
    id: 'crunch',
    name: 'Crunch',
    primaryMuscle: 'abdominals',
    secondaryMuscles: [],
    equipment: 'none',
    tip: 'Curl your ribcage toward your pelvis—don’t pull on your neck.',
    instructions: [
      'Lie on your back with knees bent and fingertips lightly behind your temples.',
      'Exhale as you curl your upper shoulders smoothly off the floor.',
      'Lower slowly back down without losing ab tension.',
    ],
  },
  {
    id: 'hanging_leg_raise',
    name: 'Leg Raise Parallel Bars',
    primaryMuscle: 'abdominals',
    secondaryMuscles: ['forearms'],
    equipment: 'none',
    tip: 'Curl your hips upward at the top so your abs truly flex.',
    instructions: [
      'Brace firmly against the arm pads or hang from a pull-up bar.',
      'Raise legs smoothly upward while rounding your lower spine gently.',
      'Lower slowly without swinging.',
    ],
  },
  {
    id: 'russian_twist',
    name: 'Russian Twist (Weighted)',
    primaryMuscle: 'abdominals',
    secondaryMuscles: ['forearms'],
    equipment: 'plate',
    tip: 'Rotate through your torso, not just your arms.',
    instructions: [
      'Sit with knees bent, lean back ~45°, and hold a light plate or dumbbell.',
      'Rotate smoothly side to side tapping gently beside each hip.',
      'Keep your lower back flat and chest lifted.',
    ],
  },
  {
    id: 'ab_wheel_rollout',
    name: 'Ab Wheel',
    primaryMuscle: 'abdominals',
    secondaryMuscles: ['shoulders', 'lats'],
    equipment: 'other',
    tip: 'Stop before your lower back begins to sag.',
    instructions: [
      'Kneel on a mat holding the wheel directly beneath your shoulders.',
      'Roll forward smoothly while squeezing glutes and bracing your midsection.',
      'Pull back using your abs and lats to the start position.',
    ],
  },
  {
    id: 'wrist_curl_barbell',
    name: 'Seated Wrist Curl (Barbell)',
    primaryMuscle: 'forearms',
    secondaryMuscles: [],
    equipment: 'barbell',
    tip: 'Rest forearms comfortably on your thighs with wrists off your knees.',
    instructions: [
      'Hold a light barbell with palms facing upward.',
      'Let the bar roll gently down toward your fingers, then curl wrists upward.',
      'Perform smooth, high-rep controlled sets.',
    ],
  },
  {
    id: 'neck_curl_weighted',
    name: 'Lying Neck Curls (Weighted)',
    primaryMuscle: 'neck',
    secondaryMuscles: [],
    equipment: 'plate',
    tip: 'Start with bodyweight only and increase load very gradually.',
    instructions: [
      'Lie flat with your head clearing the end of the bench.',
      'Tuck your chin smoothly toward your chest.',
      'Return slowly under complete control.',
    ],
  },

  // Full Body, Kettlebell & Cardio
  {
    id: 'kettlebell_swing',
    name: 'Kettlebell Swing',
    primaryMuscle: 'full_body',
    secondaryMuscles: ['glutes', 'hamstrings', 'lower_back', 'shoulders'],
    equipment: 'kettlebell',
    popular: true,
    tip: 'Snap your hips forcefully—let momentum float the bell to chest height.',
    instructions: [
      'Hinge hips back with the kettlebell hiked securely between your knees.',
      'Drive hips violently forward to stand tall as the bell swings outward.',
      'Absorb the downswing with another crisp hip hinge.',
    ],
  },
  {
    id: 'burpee',
    name: 'Burpee',
    primaryMuscle: 'full_body',
    secondaryMuscles: ['chest', 'quadriceps', 'cardio'],
    equipment: 'none',
    tip: 'Keep a steady rhythmic pace to sustain conditioning.',
    instructions: [
      'Drop hands to the floor, hop feet back to plank, and lower chest down.',
      'Press up, jump feet forward under your hips, and spring vertically.',
      'Land softly straight into the next rep.',
    ],
  },
  {
    id: 'farmers_walk',
    name: 'Farmers Walk',
    primaryMuscle: 'full_body',
    secondaryMuscles: ['forearms', 'traps', 'abdominals'],
    equipment: 'dumbbell',
    tip: 'Walk tall with packed shoulders and tight grip.',
    instructions: [
      'Pick up a heavy pair of dumbbells or kettlebells like a deadlift.',
      'Walk crisp, controlled steps keeping hips level and core braced.',
      'Set weights down safely with a flat back.',
    ],
  },
  {
    id: 'treadmill_run',
    name: 'Treadmill',
    primaryMuscle: 'cardio',
    secondaryMuscles: ['quadriceps', 'calves', 'hamstrings'],
    equipment: 'machine',
    cardio: true,
    tip: 'Log minutes in Reps and speed/incline in Weight or Notes.',
    instructions: [
      'Warm up for 2–3 minutes at a brisk walk.',
      'Maintain steady cadence matching your target heart-rate zone.',
      'Cool down gradually before stepping off.',
    ],
  },
  {
    id: 'rowing_machine',
    name: 'Rowing Machine',
    primaryMuscle: 'cardio',
    secondaryMuscles: ['lats', 'upper_back', 'quadriceps', 'full_body'],
    equipment: 'machine',
    cardio: true,
    tip: 'Sequence: Legs → Hips → Arms on the drive; Arms → Hips → Legs on return.',
    instructions: [
      'Strap feet securely and sit tall with knees bent at the catch.',
      'Drive legs first, lean slightly back, then pull handle to lower ribs.',
      'Recover smoothly without rushing the slide.',
    ],
  },
  {
    id: 'spinning_bike',
    name: 'Spinning',
    primaryMuscle: 'cardio',
    secondaryMuscles: ['quadriceps', 'calves'],
    equipment: 'machine',
    cardio: true,
    tip: 'Set saddle height so your knee stays slightly bent at the bottom.',
    instructions: [
      'Set light-to-moderate resistance for a smooth steady cadence.',
      'Keep upper body relaxed with neutral shoulders.',
      'Log total duration in minutes.',
    ],
  },
  {
    id: 'elliptical_trainer',
    name: 'Elliptical Trainer',
    primaryMuscle: 'cardio',
    secondaryMuscles: ['quadriceps', 'glutes', 'full_body'],
    equipment: 'machine',
    cardio: true,
    tip: 'Joint-friendly option ideal for active recovery or warm-ups.',
    instructions: [
      'Step securely onto the pedals and place hands lightly on the moving handles.',
      'Keep your torso tall with weight spread evenly across your full foot.',
      'Push and pull in a smooth, rhythmic stride matching your target effort.',
      'Log total duration in minutes and note resistance level for progression.',
    ],
  },
  {
    id: 'jump_rope',
    name: 'Jump Rope',
    primaryMuscle: 'cardio',
    secondaryMuscles: ['calves', 'forearms'],
    equipment: 'other',
    cardio: true,
    tip: 'Use crisp wrist turns and tiny springy hops off the balls of your feet.',
    instructions: [
      'Keep elbows tucked close beside your ribs.',
      'Jump only an inch or two off the ground on each turn.',
      'Log minutes or total skips.',
    ],
  },
  {
    id: 'resistance_band_row',
    name: 'Bent Over Row (Band)',
    primaryMuscle: 'upper_back',
    secondaryMuscles: ['lats', 'biceps'],
    equipment: 'resistance_band',
    tip: 'Stand securely on the center of the band and pause at full squeeze.',
    instructions: [
      'Stand hip-width on the resistance band and hinge forward with a flat back.',
      'Pull elbows back past your torso squeezing your shoulder blades together.',
      'Return slowly under continuous elastic tension.',
    ],
  },
  {
    id: 'suspension_row',
    name: 'Low Row (Suspension)',
    primaryMuscle: 'upper_back',
    secondaryMuscles: ['lats', 'biceps', 'abdominals'],
    equipment: 'suspension',
    tip: 'Walk feet further forward to increase difficulty.',
    instructions: [
      'Hold suspension handles with body rigid and angled beneath the anchor.',
      'Pull chest smoothly toward your hands.',
      'Lower cleanly back to straight arms.',
    ],
  },
  {
    id: 'battle_ropes',
    name: 'Battle Ropes',
    primaryMuscle: 'full_body',
    secondaryMuscles: ['shoulders', 'cardio', 'abdominals'],
    equipment: 'other',
    cardio: true,
    tip: 'Stay in a slight athletic half-squat with brisk alternating waves.',
    instructions: [
      'Grip rope ends firmly and brace your core.',
      'Alternate rapid arm waves for 20–40 second intervals.',
    ],
  },
]

let _idCounter = 1
export const makeId = (prefix = 'id') =>
  globalThis.crypto?.randomUUID?.() ?? `${prefix}-${Date.now().toString(36)}-${_idCounter++}`

export function makeSets(count: number, reps = 10, weightKg = 0, warmup = false): WorkoutSet[] {
  const sets: WorkoutSet[] = []
  if (warmup) {
    sets.push({ id: makeId('set'), type: 'warmup', weightKg: Math.max(0, Math.round(weightKg * 0.5)), reps: Math.max(8, reps), completed: false })
  }
  for (let i = 0; i < count; i++) {
    sets.push({ id: makeId('set'), type: 'normal', weightKg, reps, completed: false })
  }
  return sets
}

export const ALL_BUILTIN_EXERCISES: ExerciseDef[] = [...BUILTIN_EXERCISES, ...EXTRA_BUILTIN_EXERCISES]

export function getAllExercises(customExercises: ExerciseDef[] = []): ExerciseDef[] {
  return [...ALL_BUILTIN_EXERCISES, ...customExercises]
}

export function findExercise(id: string, customExercises: ExerciseDef[] = []): ExerciseDef | undefined {
  return ALL_BUILTIN_EXERCISES.find((e) => e.id === id) ?? customExercises.find((e) => e.id === id)
}

export function pickExerciseWithEquipment(
  candidates: string[],
  allowedEquipment: EquipmentId[],
): ExerciseDef {
  for (const id of candidates) {
    const ex = BUILTIN_EXERCISES.find((e) => e.id === id)
    if (ex && allowedEquipment.includes(ex.equipment)) return ex
  }
  return BUILTIN_EXERCISES.find((e) => e.id === candidates[0]) ?? BUILTIN_EXERCISES[0]!
}

function buildWorkoutExercise(
  candidates: string[],
  allowedEquipment: EquipmentId[],
  sets: number,
  reps: number,
  restSec: number,
  warmup = false,
): WorkoutExercise {
  const ex = pickExerciseWithEquipment(candidates, allowedEquipment)
  return {
    id: makeId('we'),
    exerciseId: ex.id,
    restSec: ex.cardio ? 60 : restSec,
    sets: makeSets(sets, ex.cardio ? 10 : reps, 0, warmup && !ex.cardio),
  }
}

export function generatePersonalizedRoutines(program: WorkoutProgram): WorkoutRoutine[] {
  const eq = program.equipment.length > 0 ? program.equipment : DEFAULT_EQUIPMENT_BY_LOCATION[program.location]
  const now = Date.now()
  const isStrength = program.goal === 'gain_strength'
  const isFatLoss = program.goal === 'fat_loss'
  const reps = isStrength ? 5 : isFatLoss ? 12 : 10
  const sets = program.length === 'long' ? 4 : program.length === 'short' ? 3 : 3
  const restSec = isStrength ? 150 : isFatLoss ? 60 : 90
  const useWarmup = program.experience !== 'beginner'

  const cardioEx = () =>
    buildWorkoutExercise(['treadmill_run', 'rowing_machine', 'spinning_bike', 'elliptical_trainer', 'jump_rope', 'burpee'], eq, 1, 12, 60, false)

  const focusAccessory = (): WorkoutExercise[] => {
    switch (program.focus) {
      case 'core':
        return [buildWorkoutExercise(['hanging_leg_raise', 'plank', 'ab_wheel_rollout', 'crunch'], eq, 3, 15, 60)]
      case 'chest':
        return [buildWorkoutExercise(['cable_fly_crossovers', 'pec_deck_fly', 'chest_fly_dumbbell', 'push_up'], eq, 3, 12, 60)]
      case 'arms':
        return [
          buildWorkoutExercise(['bicep_curl_barbell', 'bicep_curl_dumbbell', 'hammer_curl_dumbbell'], eq, 3, 12, 60),
          buildWorkoutExercise(['triceps_rope_pushdown', 'overhead_triceps_cable', 'triceps_dip'], eq, 3, 12, 60),
        ]
      case 'legs':
        return [buildWorkoutExercise(['leg_extension_machine', 'goblet_squat', 'walking_lunge_dumbbell', 'bodyweight_squat'], eq, 3, 12, 75)]
      case 'shoulders':
        return [buildWorkoutExercise(['lateral_raise_dumbbell', 'lateral_raise_cable', 'face_pull'], eq, 3, 15, 60)]
      case 'back':
        return [buildWorkoutExercise(['seated_cable_row', 'single_arm_dumbbell_row', 'resistance_band_row'], eq, 3, 12, 75)]
      default:
        return []
    }
  }

  const wrap = (name: string, subtitle: string, core: WorkoutExercise[]): WorkoutRoutine => {
    const list = [...core]
    if (program.cardio === 'start') list.unshift(cardioEx())
    if (program.cardio === 'end') list.push(cardioEx())
    return {
      id: makeId('routine'),
      name,
      subtitle,
      exercises: list,
      source: 'program',
      createdAt: now,
      updatedAt: now,
    }
  }

  const push = () =>
    wrap('Push Day', 'Chest, shoulders & triceps', [
      buildWorkoutExercise(['bench_press_barbell', 'bench_press_dumbbell', 'chest_press_machine', 'push_up'], eq, sets, reps, restSec, useWarmup),
      buildWorkoutExercise(['incline_bench_dumbbell', 'incline_bench_barbell', 'push_up'], eq, sets, reps + 2, restSec),
      buildWorkoutExercise(['overhead_press_barbell', 'shoulder_press_dumbbell', 'arnold_press_dumbbell', 'push_up'], eq, sets, reps, restSec),
      buildWorkoutExercise(['lateral_raise_dumbbell', 'lateral_raise_cable', 'face_pull'], eq, 3, 14, 60),
      buildWorkoutExercise(['triceps_rope_pushdown', 'triceps_pushdown_bar', 'skullcrusher_barbell', 'triceps_dip'], eq, 3, 12, 60),
      ...(program.focus === 'chest' || program.focus === 'shoulders' || program.focus === 'arms' ? focusAccessory() : []),
    ])

  const pull = () =>
    wrap('Pull Day', 'Back, rear delts & biceps', [
      buildWorkoutExercise(['lat_pulldown_cable', 'pull_up', 'chin_up', 'single_arm_dumbbell_row'], eq, sets, reps, restSec, useWarmup),
      buildWorkoutExercise(['bent_over_row_barbell', 'seated_cable_row', 'single_arm_dumbbell_row', 'resistance_band_row'], eq, sets, reps, restSec),
      buildWorkoutExercise(['face_pull', 'rear_delt_fly_dumbbell', 'band_pullapart'], eq, 3, 15, 60),
      buildWorkoutExercise(['bicep_curl_barbell', 'bicep_curl_dumbbell', 'cable_curl'], eq, 3, 12, 60),
      buildWorkoutExercise(['hammer_curl_dumbbell', 'preacher_curl_barbell'], eq, 3, 12, 60),
      ...(program.focus === 'back' || program.focus === 'core' ? focusAccessory() : []),
    ])

  const legs = () =>
    wrap('Leg Day', 'Quads, hamstrings, glutes & calves', [
      buildWorkoutExercise(['squat_barbell', 'leg_press_machine', 'goblet_squat', 'bodyweight_squat'], eq, sets, reps, restSec, useWarmup),
      buildWorkoutExercise(['romanian_deadlift_barbell', 'romanian_deadlift_dumbbell', 'lying_leg_curl_machine', 'glute_bridge_barbell'], eq, sets, reps + 2, restSec),
      buildWorkoutExercise(['bulgarian_split_squat', 'walking_lunge_dumbbell', 'leg_extension_machine', 'bodyweight_squat'], eq, 3, 12, 75),
      buildWorkoutExercise(['hip_thrust_barbell', 'glute_bridge_barbell', 'lying_leg_curl_machine'], eq, 3, 12, 75),
      buildWorkoutExercise(['standing_calf_raise', 'bodyweight_squat'], eq, 3, 15, 60),
      ...(program.focus === 'legs' || program.focus === 'core' ? focusAccessory() : []),
    ])

  const upper = (label: string) =>
    wrap(label, 'Upper body balanced strength', [
      buildWorkoutExercise(['bench_press_barbell', 'bench_press_dumbbell', 'push_up'], eq, sets, reps, restSec, useWarmup),
      buildWorkoutExercise(['bent_over_row_barbell', 'seated_cable_row', 'single_arm_dumbbell_row', 'resistance_band_row'], eq, sets, reps, restSec),
      buildWorkoutExercise(['overhead_press_barbell', 'shoulder_press_dumbbell', 'lateral_raise_dumbbell'], eq, 3, reps, restSec),
      buildWorkoutExercise(['lat_pulldown_cable', 'pull_up', 'chin_up'], eq, 3, 10, 75),
      buildWorkoutExercise(['bicep_curl_dumbbell', 'bicep_curl_barbell'], eq, 3, 12, 60),
      buildWorkoutExercise(['triceps_rope_pushdown', 'triceps_dip'], eq, 3, 12, 60),
      ...focusAccessory(),
    ])

  const lower = (label: string) =>
    wrap(label, 'Lower body & core', [
      buildWorkoutExercise(['squat_barbell', 'leg_press_machine', 'goblet_squat', 'bodyweight_squat'], eq, sets, reps, restSec, useWarmup),
      buildWorkoutExercise(['romanian_deadlift_barbell', 'romanian_deadlift_dumbbell', 'lying_leg_curl_machine'], eq, sets, reps + 2, restSec),
      buildWorkoutExercise(['walking_lunge_dumbbell', 'bulgarian_split_squat', 'bodyweight_squat'], eq, 3, 12, 75),
      buildWorkoutExercise(['standing_calf_raise', 'glute_bridge_barbell'], eq, 3, 15, 60),
      buildWorkoutExercise(['plank', 'hanging_leg_raise', 'crunch'], eq, 3, 15, 60),
    ])

  const fullBody = (label: string) =>
    wrap(label, 'Full body compound training', [
      buildWorkoutExercise(['squat_barbell', 'goblet_squat', 'leg_press_machine', 'bodyweight_squat'], eq, sets, reps, restSec, useWarmup),
      buildWorkoutExercise(['bench_press_barbell', 'bench_press_dumbbell', 'push_up'], eq, sets, reps, restSec),
      buildWorkoutExercise(['bent_over_row_barbell', 'single_arm_dumbbell_row', 'lat_pulldown_cable', 'pull_up'], eq, sets, reps, restSec),
      buildWorkoutExercise(['overhead_press_barbell', 'shoulder_press_dumbbell', 'lateral_raise_dumbbell'], eq, 3, 10, 75),
      buildWorkoutExercise(['romanian_deadlift_dumbbell', 'romanian_deadlift_barbell', 'glute_bridge_barbell'], eq, 3, 10, 75),
      buildWorkoutExercise(['plank', 'crunch'], eq, 3, 15, 60),
      ...focusAccessory(),
    ])

  if (program.daysPerWeek <= 1) return [fullBody('Full Body Session')]
  if (program.daysPerWeek === 2) return [fullBody('Full Body A'), fullBody('Full Body B')]
  if (program.daysPerWeek === 3) return [push(), pull(), legs()]
  if (program.daysPerWeek === 4) return [upper('Upper A'), lower('Lower A'), upper('Upper B'), lower('Lower B')]
  if (program.daysPerWeek === 5) return [upper('Upper Power'), lower('Lower Power'), push(), pull(), legs()]
  return [push(), pull(), legs(), upper('Upper Volume'), lower('Lower Volume'), fullBody('Conditioning & Core')]
}

export const EXPLORE_TEMPLATES: { id: string; name: string; subtitle: string; badge: string; exercises: { id: string; sets: number; reps: number; restSec: number }[] }[] = [
  {
    id: 'tpl_push',
    name: 'Classic Push Day',
    subtitle: 'Chest, shoulders & triceps · ~55 min',
    badge: 'Gym',
    exercises: [
      { id: 'bench_press_barbell', sets: 4, reps: 8, restSec: 120 },
      { id: 'incline_bench_dumbbell', sets: 3, reps: 10, restSec: 90 },
      { id: 'overhead_press_barbell', sets: 3, reps: 8, restSec: 120 },
      { id: 'lateral_raise_dumbbell', sets: 3, reps: 15, restSec: 60 },
      { id: 'triceps_rope_pushdown', sets: 3, reps: 12, restSec: 60 },
    ],
  },
  {
    id: 'tpl_pull',
    name: 'Classic Pull Day',
    subtitle: 'Lats, upper back & biceps · ~55 min',
    badge: 'Gym',
    exercises: [
      { id: 'lat_pulldown_cable', sets: 4, reps: 10, restSec: 90 },
      { id: 'bent_over_row_barbell', sets: 4, reps: 8, restSec: 120 },
      { id: 'seated_cable_row', sets: 3, reps: 12, restSec: 75 },
      { id: 'face_pull', sets: 3, reps: 15, restSec: 60 },
      { id: 'bicep_curl_barbell', sets: 3, reps: 12, restSec: 60 },
    ],
  },
  {
    id: 'tpl_legs',
    name: 'Leg Day Essentials',
    subtitle: 'Quads, hamstrings, glutes & calves · ~60 min',
    badge: 'Gym',
    exercises: [
      { id: 'squat_barbell', sets: 4, reps: 8, restSec: 150 },
      { id: 'romanian_deadlift_barbell', sets: 3, reps: 10, restSec: 120 },
      { id: 'leg_press_machine', sets: 3, reps: 12, restSec: 90 },
      { id: 'lying_leg_curl_machine', sets: 3, reps: 12, restSec: 75 },
      { id: 'standing_calf_raise', sets: 4, reps: 15, restSec: 60 },
    ],
  },
  {
    id: 'tpl_home',
    name: 'At-Home Full Body',
    subtitle: 'Dumbbells & bodyweight · ~40 min',
    badge: 'Home',
    exercises: [
      { id: 'goblet_squat', sets: 3, reps: 12, restSec: 75 },
      { id: 'push_up', sets: 3, reps: 15, restSec: 60 },
      { id: 'single_arm_dumbbell_row', sets: 3, reps: 12, restSec: 60 },
      { id: 'shoulder_press_dumbbell', sets: 3, reps: 10, restSec: 75 },
      { id: 'plank', sets: 3, reps: 60, restSec: 45 },
    ],
  },
  {
    id: 'tpl_upper',
    name: 'Upper Body Power',
    subtitle: 'Compound strength focus · ~50 min',
    badge: 'Strength',
    exercises: [
      { id: 'bench_press_barbell', sets: 4, reps: 5, restSec: 180 },
      { id: 'bent_over_row_barbell', sets: 4, reps: 5, restSec: 150 },
      { id: 'overhead_press_barbell', sets: 3, reps: 6, restSec: 120 },
      { id: 'pull_up', sets: 3, reps: 8, restSec: 120 },
      { id: 'hammer_curl_dumbbell', sets: 3, reps: 10, restSec: 60 },
    ],
  },
  {
    id: 'tpl_core',
    name: 'Core & Conditioning',
    subtitle: 'Abs, grip & heart rate · ~25 min',
    badge: 'Express',
    exercises: [
      { id: 'kettlebell_swing', sets: 4, reps: 15, restSec: 60 },
      { id: 'hanging_leg_raise', sets: 3, reps: 12, restSec: 60 },
      { id: 'russian_twist', sets: 3, reps: 20, restSec: 45 },
      { id: 'plank', sets: 3, reps: 60, restSec: 45 },
    ],
  },
]

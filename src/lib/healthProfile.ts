import type { Targets } from './goals.ts'
import { findExercise, makeId, makeSets, type ExerciseDef, type WorkoutExercise, type WorkoutProgram, type WorkoutRoutine } from './workoutData.ts'

export const HEALTH_PROFILE_KEY = 'dietro_health_profile'

// ── Types ────────────────────────────────────────────────────────────

export type DisabilityId =
  | 'wheelchair_seated'
  | 'lower_limb_prosthesis'
  | 'upper_limb_limitation'
  | 'balance_coordination'
  | 'visual_hearing'
  | 'other_mobility'

export type InjuryId =
  // Lower body
  | 'acl_meniscus_knee'
  | 'ankle_instability'
  | 'hip_impingement'
  | 'achilles_plantar'
  | 'sciatica_hamstring'
  // Core & spine
  | 'lower_back_disc'
  | 'neck_cervical'
  | 'scoliosis_posture'
  | 'hernia_pelvic'
  // Upper body
  | 'shoulder_rotator_cuff'
  | 'elbow_tendinitis'
  | 'wrist_carpal_tunnel'
  // Cardiovascular & systemic
  | 'heart_condition'
  | 'high_blood_pressure'
  | 'asthma_respiratory'
  | 'diabetes_bp_swings'
  | 'vertigo_dizziness'

export type ActivityId =
  | 'football'
  | 'cricket'
  | 'swimming'
  | 'running'
  | 'cycling'
  | 'badminton'
  | 'basketball'
  | 'tennis'
  | 'yoga_pilates'
  | 'martial_arts'
  | 'hiking'
  | 'kabaddi'

export type IntoleranceId =
  | 'lactose'
  | 'gluten'
  | 'casein_dairy'
  | 'peanut_tree_nut'
  | 'soy'
  | 'egg'
  | 'shellfish_fish'

export type DietConditionId =
  | 'high_cholesterol'
  | 'diabetes_insulin'
  | 'hypertension'
  | 'pcos'
  | 'gerd_reflux'
  | 'gout_kidney'
  | 'hypothyroid'
  | 'iron_anemia'

export interface WorkoutHealthScreening {
  completedAt: number | null
  hasDisability: boolean
  disabilities: DisabilityId[]
  hasHealthIssue: boolean
  injuries: InjuryId[]
  activities: ActivityId[]
  activityHoursPerWeek: number
  otherNotes: string
}

export interface DietHealthScreening {
  completedAt: number | null
  intolerances: IntoleranceId[]
  conditions: DietConditionId[]
  otherNotes: string
}

export interface HealthProfile {
  workout: WorkoutHealthScreening
  diet: DietHealthScreening
}

// ── Catalog Metadata (Ordered Lower Body -> Core/Spine -> Upper Body -> Systemic) ──

export const DISABILITY_OPTIONS: { id: DisabilityId; label: string; hint: string }[] = [
  { id: 'wheelchair_seated', label: 'Wheelchair user / Seated-only', hint: 'Prioritizes seated, cable, band & upper-body patterns' },
  { id: 'lower_limb_prosthesis', label: 'Lower-limb limb difference / Prosthesis', hint: 'Replaces high-impact plyometrics with stable bilateral & machine work' },
  { id: 'upper_limb_limitation', label: 'Upper-limb mobility limitation', hint: 'Favors machines, straps & unilateral variations' },
  { id: 'balance_coordination', label: 'Balance or coordination difficulty', hint: 'Avoids unstable single-leg or free-standing barbell drills' },
  { id: 'visual_hearing', label: 'Visual or hearing support needed', hint: 'Emphasizes stable setups with clear tactile machine guides' },
  { id: 'other_mobility', label: 'Other physical limitation', hint: 'Uses conservative load progression and controlled tempo' },
]

export const INJURY_GROUPS: { group: string; items: { id: InjuryId; label: string; hint: string; highRisk?: boolean }[] }[] = [
  {
    group: 'Lower Body',
    items: [
      { id: 'acl_meniscus_knee', label: 'ACL / Meniscus / Knee injury', hint: 'Avoids jumping & high knee shear; uses posterior-chain focus', highRisk: true },
      { id: 'ankle_instability', label: 'Ankle sprain / instability', hint: 'Replaces jumps & unstable lunges with seated/supported lifts' },
      { id: 'hip_impingement', label: 'Hip pain / impingement', hint: 'Modifies squat depth and avoids deep painful flexion' },
      { id: 'achilles_plantar', label: 'Achilles / Plantar fasciitis', hint: 'Removes running, jumping & heavy ballistic calf loading' },
      { id: 'sciatica_hamstring', label: 'Sciatica / Hamstring strain', hint: 'Replaces heavy straight-leg hinges with gentle hip bridges' },
    ],
  },
  {
    group: 'Core & Spine',
    items: [
      { id: 'lower_back_disc', label: 'Lower back pain / Herniated disc', hint: 'Swaps heavy spinal-loaded deadlifts/rows for supported options', highRisk: true },
      { id: 'neck_cervical', label: 'Neck / Cervical pain', hint: 'Removes shrugs, behind-neck presses & heavy loaded traps' },
      { id: 'scoliosis_posture', label: 'Scoliosis / Postural issue', hint: 'Prioritizes symmetrical cable/machine work & core stability' },
      { id: 'hernia_pelvic', label: 'Hernia / Pelvic floor issue', hint: 'No breath-holding (Valsalva) or heavy intra-abdominal loads', highRisk: true },
    ],
  },
  {
    group: 'Upper Body',
    items: [
      { id: 'shoulder_rotator_cuff', label: 'Rotator cuff / Shoulder impingement', hint: 'Swaps overhead/dips for neutral-grip pressing & scapular work', highRisk: true },
      { id: 'elbow_tendinitis', label: 'Tennis / Golfer’s elbow', hint: 'Lowers grip strain and avoids skullcrushers / straight-bar curls' },
      { id: 'wrist_carpal_tunnel', label: 'Wrist pain / Carpal tunnel', hint: 'Uses neutral-grip dumbbells, cables & machine handles' },
    ],
  },
  {
    group: 'Heart & Systemic Conditions',
    items: [
      { id: 'heart_condition', label: 'Heart condition / Arrhythmia / Chest pain', hint: 'Caps intensity at gentle RPE 6–7; removes HIIT & max-effort lifts', highRisk: true },
      { id: 'high_blood_pressure', label: 'Uncontrolled high blood pressure', hint: 'No Valsalva, no heavy overhead/isometric holds, longer rest', highRisk: true },
      { id: 'asthma_respiratory', label: 'Asthma / Breathing condition', hint: 'Longer warm-up & recovery intervals; avoids sudden max sprints' },
      { id: 'diabetes_bp_swings', label: 'Diabetes / Blood sugar swings', hint: 'Steady pacing, carb readiness & post-exercise monitoring cues' },
      { id: 'vertigo_dizziness', label: 'Vertigo / Dizziness', hint: 'Prefers seated/supported stations; avoids rapid posture changes', highRisk: true },
    ],
  },
]

export const ACTIVITY_OPTIONS: { id: ActivityId; label: string; category: 'field' | 'endurance' | 'low_impact' }[] = [
  { id: 'football', label: 'Football', category: 'field' },
  { id: 'cricket', label: 'Cricket', category: 'field' },
  { id: 'basketball', label: 'Basketball', category: 'field' },
  { id: 'kabaddi', label: 'Kabaddi', category: 'field' },
  { id: 'badminton', label: 'Badminton', category: 'field' },
  { id: 'tennis', label: 'Tennis', category: 'field' },
  { id: 'martial_arts', label: 'Martial Arts', category: 'field' },
  { id: 'running', label: 'Running', category: 'endurance' },
  { id: 'cycling', label: 'Cycling', category: 'endurance' },
  { id: 'swimming', label: 'Swimming', category: 'endurance' },
  { id: 'hiking', label: 'Hiking', category: 'endurance' },
  { id: 'yoga_pilates', label: 'Yoga / Pilates', category: 'low_impact' },
]

export const INTOLERANCE_OPTIONS: { id: IntoleranceId; label: string; hint: string }[] = [
  { id: 'lactose', label: 'Lactose intolerant', hint: 'Swaps regular milk/curd/whey concentrate to lactose-free, isolate or plant options' },
  { id: 'casein_dairy', label: 'Dairy / Milk protein allergy', hint: 'Excludes milk, paneer, curd, ghee, butter & whey' },
  { id: 'gluten', label: 'Gluten / Wheat / Celiac', hint: 'Prioritizes rice, poha, millets, moong dal chilla & oats' },
  { id: 'peanut_tree_nut', label: 'Peanut / Tree nut allergy', hint: 'Excludes peanut butter, almonds & nut-based snacks' },
  { id: 'soy', label: 'Soy allergy', hint: 'Excludes soya chunks, tofu & soy milk' },
  { id: 'egg', label: 'Egg allergy', hint: 'Excludes whole eggs & egg whites' },
  { id: 'shellfish_fish', label: 'Fish / Seafood allergy', hint: 'Excludes fish & seafood suggestions' },
]

export const DIET_CONDITION_OPTIONS: { id: DietConditionId; label: string; hint: string; medicalNote?: string }[] = [
  {
    id: 'high_cholesterol',
    label: 'High cholesterol / High LDL',
    hint: 'Boosts soluble fiber (≥35g/day), swaps full-cream & ghee for lean/toned & heart-healthy fats',
  },
  {
    id: 'diabetes_insulin',
    label: 'Diabetes / Prediabetes / Insulin resistance',
    hint: 'Prioritizes low-GI carbs, fiber-first meals & balanced protein to steady blood sugar',
  },
  {
    id: 'hypertension',
    label: 'High blood pressure (Hypertension)',
    hint: 'DASH-style low-sodium focus; limits pickles, papad, instant noodles & salty snacks',
  },
  {
    id: 'pcos',
    label: 'PCOS / Hormonal balance',
    hint: 'Higher protein + fiber + anti-inflammatory fats with lower refined carb load',
  },
  {
    id: 'gerd_reflux',
    label: 'Acid reflux / GERD',
    hint: 'Smaller balanced meals; avoids late heavy dinners, excess spice & deep-fried triggers',
  },
  {
    id: 'gout_kidney',
    label: 'High uric acid (Gout) / Kidney sensitivity',
    hint: 'Avoids pushing excessive protein (>1.2g/kg), emphasizes hydration & limits heavy red meat/organ foods',
    medicalNote: 'Kidney disease or chronic gout needs protein/potassium targets confirmed by your doctor or renal dietitian.',
  },
  {
    id: 'hypothyroid',
    label: 'Thyroid (Hypothyroidism)',
    hint: 'Whole-food focus; space high-fiber/calcium/iron foods away from thyroid medication timing',
  },
  {
    id: 'iron_anemia',
    label: 'Low iron / Anemia',
    hint: 'Pairs iron-rich dal, spinach, eggs or meat with vitamin C (lemon/amla) for better absorption',
  },
]

// ── Persistence ──────────────────────────────────────────────────────

export const DEFAULT_HEALTH_PROFILE: HealthProfile = {
  workout: {
    completedAt: null,
    hasDisability: false,
    disabilities: [],
    hasHealthIssue: false,
    injuries: [],
    activities: [],
    activityHoursPerWeek: 0,
    otherNotes: '',
  },
  diet: {
    completedAt: null,
    intolerances: [],
    conditions: [],
    otherNotes: '',
  },
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function loadHealthProfile(): HealthProfile {
  const s = safeStorage()
  if (!s) return DEFAULT_HEALTH_PROFILE
  try {
    const raw = JSON.parse(s.getItem(HEALTH_PROFILE_KEY) ?? 'null') as Partial<HealthProfile> | null
    if (!raw || typeof raw !== 'object') return DEFAULT_HEALTH_PROFILE
    const w = raw.workout
    const d = raw.diet
    return {
      workout: {
        completedAt: typeof w?.completedAt === 'number' ? w.completedAt : null,
        hasDisability: Boolean(w?.hasDisability),
        disabilities: Array.isArray(w?.disabilities) ? w.disabilities : [],
        hasHealthIssue: Boolean(w?.hasHealthIssue),
        injuries: Array.isArray(w?.injuries) ? w.injuries : [],
        activities: Array.isArray(w?.activities) ? w.activities : [],
        activityHoursPerWeek: typeof w?.activityHoursPerWeek === 'number' ? Math.max(0, Math.min(30, w.activityHoursPerWeek)) : 0,
        otherNotes: typeof w?.otherNotes === 'string' ? w.otherNotes.slice(0, 300) : '',
      },
      diet: {
        completedAt: typeof d?.completedAt === 'number' ? d.completedAt : null,
        intolerances: Array.isArray(d?.intolerances) ? d.intolerances : [],
        conditions: Array.isArray(d?.conditions) ? d.conditions : [],
        otherNotes: typeof d?.otherNotes === 'string' ? d.otherNotes.slice(0, 300) : '',
      },
    }
  } catch {
    return DEFAULT_HEALTH_PROFILE
  }
}

export function saveHealthProfile(profile: HealthProfile): void {
  try {
    safeStorage()?.setItem(HEALTH_PROFILE_KEY, JSON.stringify(profile))
  } catch {
    /* ignore storage quota */
  }
}

// ── Evidence-Based Workout Safety Engine (ACSM / PAR-Q+ Inspired) ────

export interface WorkoutSafetyRules {
  blockedIds: Set<string>
  blockedPatterns: RegExp[]
  swaps: Record<string, string[]>
  intensityCap: 'normal' | 'moderate' | 'gentle'
  medicalClearanceRequired: boolean
  volumeMultiplier: number
  minRestSec: number
  repRangeFloor: number
  scienceNotes: string[]
  cardioGuideline: string
}

const HIGH_RISK_INJURIES = new Set<InjuryId>([
  'heart_condition',
  'high_blood_pressure',
  'hernia_pelvic',
  'vertigo_dizziness',
  'acl_meniscus_knee',
  'lower_back_disc',
  'shoulder_rotator_cuff',
])

export function buildWorkoutSafetyRules(workout: WorkoutHealthScreening): WorkoutSafetyRules {
  const blockedIds = new Set<string>()
  const blockedPatterns: RegExp[] = []
  const swaps: Record<string, string[]> = {}
  const scienceNotes: string[] = []
  let intensityCap: 'normal' | 'moderate' | 'gentle' = 'normal'
  let volumeMultiplier = 1
  let minRestSec = 60
  let repRangeFloor = 6
  let cardioGuideline = 'Zone 2 aerobic base (2–3×/wk, 20–40 min conversational pace) supports recovery & heart health without blunting strength.'

  const injuries = workout.hasHealthIssue ? new Set<InjuryId>(workout.injuries) : new Set<InjuryId>()
  const disabilities = workout.hasDisability ? new Set<DisabilityId>(workout.disabilities) : new Set<DisabilityId>()
  const medicalClearanceRequired = [...injuries].some((id) => HIGH_RISK_INJURIES.has(id))

  const block = (ids: string[]) => ids.forEach((id) => blockedIds.add(id))
  const setSwap = (from: string, to: string[]) => {
    swaps[from] = to
    blockedIds.add(from)
  }

  // Disability / mobility rules
  if (disabilities.has('wheelchair_seated')) {
    blockedPatterns.push(/squat|lunge|deadlift|calf|leg_press|leg_extension|leg_curl|hip_thrust|glute_bridge|jump|run|treadmill|stair|elliptical|walk/i)
    block(['pull_up', 'chin_up', 'standing_calf_raise', 'bulgarian_split_squat', 'walking_lunge_dumbbell', 'burpee', 'jump_rope', 'kettlebell_swing'])
    setSwap('bench_press_barbell', ['chest_press_machine', 'bench_press_dumbbell', 'cable_fly_crossovers'])
    setSwap('bent_over_row_barbell', ['seated_cable_row', 'lat_pulldown_cable', 'resistance_band_row'])
    setSwap('overhead_press_barbell', ['shoulder_press_dumbbell', 'lateral_raise_dumbbell', 'lateral_raise_cable'])
    scienceNotes.push('Seated/wheelchair mode: lower-body & standing lifts are filtered out in favor of seated machines, cables, dumbbells & bands.')
    cardioGuideline = 'Seated arm-ergometer, wheelchair push intervals, or light band circuits at steady conversational pace.'
  }

  if (disabilities.has('balance_coordination') || disabilities.has('lower_limb_prosthesis')) {
    block(['bulgarian_split_squat', 'walking_lunge_dumbbell', 'jump_rope', 'burpee', 'box_jump', 'pistol_squat'])
    blockedPatterns.push(/jump|plyo|burpee|single_leg|lunge/i)
    setSwap('squat_barbell', ['leg_press_machine', 'goblet_squat', 'glute_bridge_barbell'])
    setSwap('bulgarian_split_squat', ['leg_press_machine', 'lying_leg_curl_machine', 'glute_bridge_barbell'])
    setSwap('walking_lunge_dumbbell', ['leg_press_machine', 'lying_leg_curl_machine'])
    scienceNotes.push('Stability priority: unstable single-leg & jumping movements are replaced with supported bilateral machines and seated stations.')
  }

  if (disabilities.has('upper_limb_limitation')) {
    block(['pull_up', 'chin_up', 'barbell_snatch', 'muscle_up', 'handstand_push_up'])
    setSwap('bench_press_barbell', ['chest_press_machine', 'bench_press_dumbbell', 'cable_fly_crossovers'])
    setSwap('bent_over_row_barbell', ['seated_cable_row', 'single_arm_dumbbell_row', 'resistance_band_row'])
    scienceNotes.push('Upper-limb accommodation: machine-guided and unilateral cable/dumbbell exercises are preferred for joint safety.')
  }

  // Cardiovascular & systemic rules (highest safety precedence)
  if (injuries.has('heart_condition')) {
    intensityCap = 'gentle'
    volumeMultiplier = Math.min(volumeMultiplier, 0.75)
    minRestSec = Math.max(minRestSec, 120)
    repRangeFloor = Math.max(repRangeFloor, 12)
    block(['burpee', 'jump_rope', 'box_jump', 'battle_rope', 'kettlebell_swing', 'hiit_sprint'])
    blockedPatterns.push(/hiit|sprint|burpee|jump|plyo|max_effort|tabata/i)
    setSwap('treadmill_run', ['elliptical_trainer', 'spinning_bike', 'rowing_machine'])
    setSwap('jump_rope', ['elliptical_trainer', 'spinning_bike'])
    setSwap('burpee', ['elliptical_trainer', 'spinning_bike'])
    scienceNotes.push('Cardiac safety (ACSM): HIIT, jumps & near-failure sets are removed. Train at gentle RPE 6–7 (talk-test pace), exhale on exertion (never hold breath), rest ≥2 min, and stop immediately for chest discomfort, dizziness, or unusual shortness of breath.')
    cardioGuideline = 'Low-to-moderate steady aerobic activity only (RPE 5–6, talk-test pace). Get cardiologist clearance before raising intensity.'
  }

  if (injuries.has('high_blood_pressure')) {
    if (intensityCap === 'normal') intensityCap = 'moderate'
    minRestSec = Math.max(minRestSec, 90)
    repRangeFloor = Math.max(repRangeFloor, 10)
    block(['burpee', 'jump_rope', 'deadlift_max', 'leg_press_heavy_hold'])
    blockedPatterns.push(/hiit|sprint|burpee|valsalva/i)
    setSwap('overhead_press_barbell', ['shoulder_press_dumbbell', 'lateral_raise_dumbbell', 'lateral_raise_cable'])
    scienceNotes.push('Blood pressure safety: use smooth rhythmic breathing (exhale on lift, avoid Valsalva breath-holding), moderate loads (10–15 reps), and avoid prolonged heavy isometric holds.')
  }

  if (injuries.has('asthma_respiratory')) {
    minRestSec = Math.max(minRestSec, 90)
    block(['burpee', 'jump_rope'])
    scienceNotes.push('Respiratory pacing: include a gradual 8–10 min warm-up and keep rest intervals ≥90s to minimize exercise-induced bronchospasm.')
  }

  if (injuries.has('diabetes_bp_swings')) {
    scienceNotes.push('Blood sugar safety: avoid training fasted if on insulin/sulfonylureas; keep fast-acting carbs nearby and monitor before/after longer sessions.')
  }

  if (injuries.has('vertigo_dizziness')) {
    if (intensityCap === 'normal') intensityCap = 'moderate'
    block(['burpee', 'jump_rope', 'standing_calf_raise', 'walking_lunge_dumbbell', 'bulgarian_split_squat'])
    setSwap('squat_barbell', ['leg_press_machine', 'lying_leg_curl_machine'])
    setSwap('bent_over_row_barbell', ['seated_cable_row', 'lat_pulldown_cable'])
    scienceNotes.push('Vertigo safety: rapid head-position changes (burpees, bent-over hinges) are replaced with upright seated or supported machines.')
  }

  // Lower-body injury rules
  if (injuries.has('acl_meniscus_knee')) {
    block(['bulgarian_split_squat', 'walking_lunge_dumbbell', 'leg_extension_machine', 'jump_rope', 'burpee', 'box_jump'])
    blockedPatterns.push(/jump|plyo|burpee|lunge|split_squat|sissy/i)
    setSwap('squat_barbell', ['hip_thrust_barbell', 'glute_bridge_barbell', 'lying_leg_curl_machine'])
    setSwap('goblet_squat', ['glute_bridge_barbell', 'lying_leg_curl_machine', 'hip_thrust_barbell'])
    setSwap('leg_extension_machine', ['lying_leg_curl_machine', 'glute_bridge_barbell'])
    setSwap('treadmill_run', ['spinning_bike', 'elliptical_trainer', 'rowing_machine'])
    scienceNotes.push('Knee/ACL protection: jumping, lunges & open-chain knee-shear work are swapped for posterior-chain emphasis (glute bridges, hip thrusts, hamstring curls). Follow physio clearance before reintroducing squatting.')
  }

  if (injuries.has('ankle_instability')) {
    block(['jump_rope', 'burpee', 'walking_lunge_dumbbell', 'bulgarian_split_squat', 'box_jump'])
    setSwap('treadmill_run', ['spinning_bike', 'rowing_machine', 'elliptical_trainer'])
    scienceNotes.push('Ankle stability: ballistic impact and unstable lunges are replaced with flat-foot supported lifts and low-impact cardio.')
  }

  if (injuries.has('hip_impingement')) {
    block(['bulgarian_split_squat', 'deep_squat', 'hanging_leg_raise'])
    setSwap('squat_barbell', ['glute_bridge_barbell', 'leg_press_machine', 'lying_leg_curl_machine'])
    scienceNotes.push('Hip protection: use pain-free partial-to-parallel ranges and avoid pinching deep flexion.')
  }

  if (injuries.has('achilles_plantar')) {
    block(['jump_rope', 'burpee', 'treadmill_run', 'standing_calf_raise'])
    setSwap('treadmill_run', ['spinning_bike', 'rowing_machine', 'elliptical_trainer'])
    setSwap('standing_calf_raise', ['glute_bridge_barbell', 'lying_leg_curl_machine'])
    scienceNotes.push('Achilles/plantar care: high-impact running, jumping & heavy ballistic calf loading are swapped for low-impact cycling/rowing.')
  }

  if (injuries.has('sciatica_hamstring')) {
    block(['romanian_deadlift_barbell', 'good_morning', 'sit_up', 'crunch'])
    setSwap('romanian_deadlift_barbell', ['lying_leg_curl_machine', 'glute_bridge_barbell', 'hip_thrust_barbell'])
    setSwap('romanian_deadlift_dumbbell', ['lying_leg_curl_machine', 'glute_bridge_barbell'])
    scienceNotes.push('Sciatica/hamstring protection: loaded straight-leg hinges are swapped for lying leg curls and supported glute bridges.')
  }

  // Core & spine rules
  if (injuries.has('lower_back_disc')) {
    minRestSec = Math.max(minRestSec, 90)
    repRangeFloor = Math.max(repRangeFloor, 8)
    block(['bent_over_row_barbell', 'romanian_deadlift_barbell', 'squat_barbell', 'ab_wheel_rollout', 'crunch', 'russian_twist', 'good_morning', 'kettlebell_swing', 'burpee'])
    blockedPatterns.push(/good_morning|deadlift_barbell|sit_up|russian_twist|bent_over_row_barbell/i)
    setSwap('squat_barbell', ['leg_press_machine', 'goblet_squat', 'glute_bridge_barbell'])
    setSwap('bent_over_row_barbell', ['seated_cable_row', 'lat_pulldown_cable', 'resistance_band_row'])
    setSwap('romanian_deadlift_barbell', ['lying_leg_curl_machine', 'glute_bridge_barbell'])
    setSwap('crunch', ['plank'])
    setSwap('ab_wheel_rollout', ['plank'])
    scienceNotes.push('Spine protection: heavy axial loading & repeated lumbar flexion (barbell deadlifts, bent-over rows, crunches) are swapped for chest/back-supported lifts & isometric bracing (planks).')
  }

  if (injuries.has('neck_cervical')) {
    block(['overhead_press_barbell', 'behind_neck_press', 'upright_row', 'barbell_shrug'])
    setSwap('overhead_press_barbell', ['lateral_raise_dumbbell', 'lateral_raise_cable', 'face_pull'])
    scienceNotes.push('Cervical protection: heavy overhead barbell loading & shrugs are minimized; keep neck neutral and shoulders depressed.')
  }

  if (injuries.has('scoliosis_posture')) {
    scienceNotes.push('Postural balance: focus on controlled symmetrical cable/machine work, rear-delt face pulls & anti-rotation core stability.')
  }

  if (injuries.has('hernia_pelvic')) {
    if (intensityCap === 'normal') intensityCap = 'moderate'
    minRestSec = Math.max(minRestSec, 90)
    repRangeFloor = Math.max(repRangeFloor, 12)
    block(['squat_barbell', 'romanian_deadlift_barbell', 'hanging_leg_raise', 'ab_wheel_rollout', 'crunch'])
    setSwap('squat_barbell', ['glute_bridge_barbell', 'lying_leg_curl_machine'])
    setSwap('bent_over_row_barbell', ['seated_cable_row', 'resistance_band_row'])
    scienceNotes.push('Hernia/pelvic floor safety: strictly avoid heavy intra-abdominal straining & breath-holding; use lighter controlled sets (12–15 reps) with steady exhales.')
  }

  // Upper-body injury rules
  if (injuries.has('shoulder_rotator_cuff')) {
    block(['overhead_press_barbell', 'arnold_press_dumbbell', 'triceps_dip', 'upright_row', 'behind_neck_press', 'chest_fly_dumbbell'])
    setSwap('overhead_press_barbell', ['lateral_raise_cable', 'face_pull', 'lateral_raise_dumbbell'])
    setSwap('shoulder_press_dumbbell', ['face_pull', 'lateral_raise_cable', 'lateral_raise_dumbbell'])
    setSwap('bench_press_barbell', ['bench_press_dumbbell', 'chest_press_machine', 'push_up'])
    setSwap('incline_bench_barbell', ['incline_bench_dumbbell', 'cable_fly_crossovers', 'push_up'])
    setSwap('triceps_dip', ['triceps_rope_pushdown', 'triceps_pushdown_bar'])
    scienceNotes.push('Shoulder/rotator cuff safety: dips, upright rows & heavy barbell overhead pressing are swapped for neutral-grip presses, cable lateral raises & face pulls.')
  }

  if (injuries.has('elbow_tendinitis')) {
    block(['skullcrusher_barbell', 'preacher_curl_barbell', 'bicep_curl_barbell'])
    setSwap('bicep_curl_barbell', ['hammer_curl_dumbbell', 'cable_curl'])
    setSwap('skullcrusher_barbell', ['triceps_rope_pushdown', 'overhead_triceps_cable'])
    scienceNotes.push('Elbow tendon care: straight-bar curls & skullcrushers are swapped for neutral-grip hammer curls and rope cable pushdowns.')
  }

  if (injuries.has('wrist_carpal_tunnel')) {
    block(['push_up', 'bicep_curl_barbell', 'bench_press_barbell'])
    setSwap('bench_press_barbell', ['chest_press_machine', 'bench_press_dumbbell'])
    setSwap('bicep_curl_barbell', ['hammer_curl_dumbbell', 'cable_curl'])
    scienceNotes.push('Wrist protection: barbells & flat-palm floor presses are swapped for neutral-grip machines, cables & dumbbells.')
  }

  // Sport & activity interference management (Schumann/Coffey concurrent training evidence)
  const fieldSports = workout.activities.filter((a) =>
    ACTIVITY_OPTIONS.some((o) => o.id === a && (o.category === 'field' || o.category === 'endurance')),
  )
  if (fieldSports.length > 0 && workout.activityHoursPerWeek >= 3) {
    volumeMultiplier = Math.min(volumeMultiplier, 0.85)
    const names = fieldSports
      .map((id) => ACTIVITY_OPTIONS.find((o) => o.id === id)?.label ?? id)
      .slice(0, 3)
      .join(', ')
    scienceNotes.push(
      `Concurrent sport (${names}, ~${workout.activityHoursPerWeek}h/wk): working sets trimmed slightly (~15%) to prevent overtraining. Separate heavy leg days from match or long-run days by 24–48h.`,
    )
  }

  if (scienceNotes.length === 0) {
    scienceNotes.push('All exercises cleared under screening. Evidence-based defaults applied: 10–20 hard sets/muscle/week, RIR 1–3, double progression & 2–3 min rests on compounds.')
  }

  return {
    blockedIds,
    blockedPatterns,
    swaps,
    intensityCap,
    medicalClearanceRequired,
    volumeMultiplier,
    minRestSec,
    repRangeFloor,
    scienceNotes,
    cardioGuideline,
  }
}

export function getExerciseCaution(exercise: Pick<ExerciseDef, 'id' | 'name' | 'cardio'>, workout: WorkoutHealthScreening): string | null {
  if (!workout.hasDisability && !workout.hasHealthIssue) return null
  const rules = buildWorkoutSafetyRules(workout)
  if (rules.blockedIds.has(exercise.id)) {
    return 'Flagged by your health screening — safer swap recommended'
  }
  const key = `${exercise.id} ${exercise.name}`.toLowerCase()
  if (rules.blockedPatterns.some((rx) => rx.test(key))) {
    return 'May aggravate a flagged condition — modify or swap'
  }
  return null
}

/**
 * Deterministically adapts any generated routine to the user's screening profile
 * with biomechanically safer swaps, adjusted reps/sets, and rest period floors.
 */
export function applySafetyToRoutine(
  routine: WorkoutRoutine,
  workout: WorkoutHealthScreening,
  availableEquipment?: string[],
): WorkoutRoutine {
  const rules = buildWorkoutSafetyRules(workout)
  if (!workout.hasDisability && !workout.hasHealthIssue && workout.activityHoursPerWeek < 3) {
    return routine
  }

  const eqSet = availableEquipment?.length ? new Set(availableEquipment) : null
  const seen = new Set<string>()
  const nextExercises: WorkoutExercise[] = []

  const isAllowed = (id: string): boolean => {
    const def = findExercise(id)
    if (!def) return false
    if (rules.blockedIds.has(id)) return false
    const key = `${def.id} ${def.name}`.toLowerCase()
    if (rules.blockedPatterns.some((rx) => rx.test(key))) return false
    if (eqSet && def.equipment !== 'none' && !eqSet.has(def.equipment)) return false
    return true
  }

  for (const we of routine.exercises) {
    let targetId = we.exerciseId
    let swappedFromName: string | null = null

    if (!isAllowed(targetId)) {
      const orig = findExercise(targetId)
      const swapCandidates = rules.swaps[targetId] ?? []
      const safePick = swapCandidates.find((c) => isAllowed(c))
      if (safePick) {
        swappedFromName = orig?.name ?? null
        targetId = safePick
      } else {
        // Skip contraindicated exercise if no safe swap exists for user's gear
        continue
      }
    }

    if (seen.has(targetId)) continue
    seen.add(targetId)

    const def = findExercise(targetId)
    const isCardio = Boolean(def?.cardio)
    const baseWorkingSets = we.sets.filter((s) => s.type !== 'warmup').length || 3
    const scaledSets = isCardio ? 1 : Math.max(2, Math.round(baseWorkingSets * rules.volumeMultiplier))
    const rawReps = we.sets.find((s) => s.type !== 'warmup')?.reps ?? 10
    const nextReps = isCardio ? rawReps : Math.max(rawReps, rules.repRangeFloor)
    const nextRest = Math.max(we.restSec, rules.minRestSec)
    const includeWarmup = we.sets.some((s) => s.type === 'warmup') && rules.intensityCap !== 'gentle' && !isCardio

    const noteBits: string[] = []
    if (swappedFromName) noteBits.push(`Swapped from ${swappedFromName} for safety.`)
    if (rules.intensityCap === 'gentle') noteBits.push('Stop at RPE 6–7 (gentle effort, steady breathing).')
    else if (rules.intensityCap === 'moderate') noteBits.push('Smooth breathing, leave 2–3 reps in reserve.')
    else noteBits.push('RIR 1–2 · Double progression.')

    nextExercises.push({
      ...we,
      id: makeId('wex'),
      exerciseId: targetId,
      restSec: nextRest,
      repRange: isCardio ? 'Talk-test steady pace' : `${nextReps}–${nextReps + 3} reps`,
      notes: noteBits.join(' '),
      sets: makeSets(scaledSets, nextReps, 0, includeWarmup),
    })
  }

  return {
    ...routine,
    subtitle: rules.intensityCap === 'gentle'
      ? `${routine.subtitle ?? ''} · Gentle & Joint-Safe`.replace(/^ · /, '')
      : rules.medicalClearanceRequired
        ? `${routine.subtitle ?? ''} · Safety-Adapted`.replace(/^ · /, '')
        : routine.subtitle,
    exercises: nextExercises,
  }
}

export interface SciencePrinciple {
  title: string
  detail: string
}

export function getScienceLiftingGuide(
  program: WorkoutProgram | null,
  workout: WorkoutHealthScreening,
): SciencePrinciple[] {
  const rules = buildWorkoutSafetyRules(workout)
  const goal = program?.goal ?? 'build_muscle'
  const rirLabel = rules.intensityCap === 'gentle'
    ? 'Keep 3–4 reps in reserve (RPE 6–7) — never hold your breath or push to failure.'
    : rules.intensityCap === 'moderate'
      ? 'Keep 2–3 reps in reserve (RPE 7–8) with controlled breathing and smooth tempo.'
      : goal === 'gain_strength'
        ? 'Main lifts: 4–6 reps at RPE 7.5–9 (1–2 RIR). Accessories: 8–12 reps.'
        : 'Most sets: 8–15 reps stopping 1–3 reps shy of failure (RIR 1–3) for maximum hypertrophy with lower joint wear.'

  return [
    {
      title: 'Weekly volume landmarks (Schoenfeld meta-analysis)',
      detail: rules.intensityCap === 'gentle'
        ? 'Start with 6–10 quality sets per muscle per week, progressing slowly over weeks once cleared.'
        : 'Aim for 10–18 hard sets per muscle group per week split across 2+ days for superior growth and recovery.',
    },
    {
      title: 'Double progression & RIR autoregulation',
      detail: rirLabel,
    },
    {
      title: 'Rest intervals for quality output',
      detail: `Rest ${Math.max(120, rules.minRestSec)}s+ on multi-joint compounds and ${Math.max(60, rules.minRestSec)}s+ on isolations so every set recruits high-threshold muscle fibers.`,
    },
    {
      title: 'Warm-up, tempo & planned deloads',
      detail: 'Use 2–3 light ramp-up sets, control the lowering phase (2–3s), and schedule a lighter deload week (~50% sets) every 5–8 hard weeks or when fatigue stalls.',
    },
    {
      title: 'Cardio & concurrent training balance',
      detail: rules.cardioGuideline,
    },
  ]
}

// ── Evidence-Based Diet Safety Engine ────────────────────────────────

export interface DietSafetyPlan {
  adjustedTargets: Targets
  fiberGoalG: number
  waterBoostMl: number
  rules: string[]
  avoidTerms: RegExp[]
  medicalNote: string | null
}

export function buildDietSafetyPlan(
  diet: DietHealthScreening,
  baseTargets: Targets,
  weightKg: number,
): DietSafetyPlan {
  const intolerances = new Set(diet.intolerances)
  const conditions = new Set(diet.conditions)
  const rules: string[] = []
  const avoidTerms: RegExp[] = []
  let fiberGoalG = 30
  let waterBoostMl = 0
  let medicalNote: string | null = null

  const { calories } = baseTargets
  let { proteinG, carbsG, fatG, waterMl } = baseTargets

  // Intolerances & allergies
  if (intolerances.has('lactose')) {
    avoidTerms.push(/\b(milk|doodh|curd|dahi|paneer|whey concentrate|ice cream|kheer|lassi|chaas)\b/i)
    rules.push('Lactose-free swaps: choose lactose-free milk, tofu, soya chunks, eggs, chicken, fish, or whey isolate/plant protein.')
  }
  if (intolerances.has('casein_dairy')) {
    avoidTerms.push(/\b(milk|doodh|curd|dahi|yogurt|skyr|paneer|cheese|butter|ghee|whey|casein|chaas|lassi)\b/i)
    rules.push('Dairy-free protein: prioritize tofu, soya chunks, dal, chana, sattu, plant protein, eggs or meat (if non-veg).')
  }
  if (intolerances.has('gluten')) {
    avoidTerms.push(/\b(bread|atta|wheat|roti|chapati|paratha|naan|suji|rava|sewai|pasta|noodle|maida)\b/i)
    rules.push('Gluten-free carbs: choose rice, poha, bajra/jowar/ragi millets, potatoes, quinoa & moong dal chilla.')
  }
  if (intolerances.has('peanut_tree_nut')) {
    avoidTerms.push(/\b(peanut|groundnut|moongfali|\bpb\b|almond|badam|cashew|kaju|walnut|akhrot|pistachio)\b/i)
    rules.push('Nut-free healthy fats: use seeds (chia, flax, pumpkin) or olive/mustard oil instead of peanut butter or nuts.')
  }
  if (intolerances.has('soy')) {
    avoidTerms.push(/\b(soya|soy|tofu|edamame)\b/i)
    rules.push('Soy-free protein: skip soya chunks & tofu — use dal, paneer (if tolerated), curd, whey, eggs, chicken or fish.')
  }
  if (intolerances.has('egg')) {
    avoidTerms.push(/\b(egg|anda|omelette|bhurji)\b/i)
    rules.push('Egg-free protein: swap eggs for paneer/tofu, Greek yogurt/skyr, soya, dal, whey or chicken/fish.')
  }
  if (intolerances.has('shellfish_fish')) {
    avoidTerms.push(/\b(fish|rohu|salmon|tuna|prawn|shrimp|crab|seafood)\b/i)
    rules.push('Seafood-free omega-3: get ALA fats from flaxseeds, chia seeds & walnuts (if nut-safe).')
  }

  // Clinical & metabolic adjustments (AHA / ADA / DASH / KDIGO aligned)
  if (conditions.has('high_cholesterol')) {
    fiberGoalG = Math.max(fiberGoalG, 35)
    fatG = Math.max(40, Math.round((calories * 0.25) / 9))
    carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4))
    rules.push('Heart-lipid focus (AHA): keep saturated fat <7% of calories; swap full-cream milk, heavy ghee & butter for oats, dal, flaxseeds, toned/skimmed or plant milk.')
  }

  if (conditions.has('diabetes_insulin')) {
    fiberGoalG = Math.max(fiberGoalG, 34)
    proteinG = Math.max(proteinG, Math.round(weightKg * 1.4))
    carbsG = Math.max(80, Math.round((calories * 0.36) / 4))
    fatG = Math.max(40, Math.round((calories - proteinG * 4 - carbsG * 4) / 9))
    rules.push('Glycemic control (ADA): pair carbs with protein + vegetables/fiber first; prefer dal, millets, rolled oats & berries over juices, white bread or sweets.')
  }

  if (conditions.has('pcos')) {
    fiberGoalG = Math.max(fiberGoalG, 32)
    proteinG = Math.max(proteinG, Math.round(weightKg * 1.5))
    carbsG = Math.max(90, Math.round((calories * 0.38) / 4))
    fatG = Math.max(40, Math.round((calories - proteinG * 4 - carbsG * 4) / 9))
    rules.push('PCOS support: steady protein at breakfast, high-fiber whole carbs & anti-inflammatory fats (seeds, olive oil, fish).')
  }

  if (conditions.has('hypertension')) {
    rules.push('Blood pressure (DASH): aim under ~1,500–2,000 mg sodium/day — limit pickles, papad, instant noodles, chips & restaurant gravies; boost potassium (banana, spinach, coconut water).')
  }

  if (conditions.has('gerd_reflux')) {
    rules.push('Reflux comfort: eat smaller, well-spaced meals; avoid deep-fried, very spicy, citrus/caffeine triggers & eating within 2–3 hrs of bedtime.')
  }

  if (conditions.has('gout_kidney')) {
    const safeMaxProtein = Math.max(50, Math.round(weightKg * 1.1))
    if (proteinG > safeMaxProtein) {
      proteinG = safeMaxProtein
      carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4))
    }
    waterBoostMl = 500
    waterMl = Math.min(4500, waterMl + waterBoostMl)
    rules.push('Kidney / uric acid caution: protein kept conservative (~1.0–1.1g/kg), extra hydration emphasized, and limit red meat, organ foods & sugary drinks.')
    medicalNote = 'Confirm exact protein, potassium & sodium limits with your doctor or renal dietitian.'
  }

  if (conditions.has('hypothyroid')) {
    rules.push('Thyroid timing: take thyroid medication on an empty stomach and separate calcium, iron, soy & high-fiber supplements by 3–4 hours.')
  }

  if (conditions.has('iron_anemia')) {
    rules.push('Iron absorption: pair dal, palak, chana, dates or meat with vitamin C (lemon juice, amla, guava); keep tea/coffee 1 hour away from iron-rich meals.')
  }

  return {
    adjustedTargets: { calories, proteinG, carbsG, fatG, waterMl },
    fiberGoalG,
    waterBoostMl,
    rules,
    avoidTerms,
    medicalNote,
  }
}

/** Returns concise inline caution text if a food conflicts with the user's diet screening. */
export function getFoodCautions(foodName: string, diet: DietHealthScreening): string | null {
  const n = foodName.toLowerCase()
  const intolerances = new Set(diet.intolerances)
  const conditions = new Set(diet.conditions)

  if (
    intolerances.has('casein_dairy')
    && /(milk|doodh|curd|dahi|yogurt|skyr|paneer|cheese|butter|ghee|whey|casein|chaas|lassi)/.test(n)
    && !/(peanut butter|almond butter|cashew butter|soy milk|soya milk|almond milk|oat milk|coconut milk|rice milk)/.test(n)
  ) {
    return 'Contains dairy'
  }
  if (
    intolerances.has('lactose')
    && /(milk|doodh|curd|dahi|paneer|ice cream|lassi|chaas|kheer)/.test(n)
    && !/(lactose[- ]free|soy milk|soya milk|almond milk|oat milk|coconut milk|rice milk|tofu)/.test(n)
  ) {
    return 'Contains lactose'
  }
  if (intolerances.has('peanut_tree_nut') && /(peanut|groundnut|moongfali|\bpb\b|almond|badam|cashew|kaju|walnut)/.test(n)) {
    return 'Contains nuts'
  }
  if (intolerances.has('gluten') && /(bread|atta|wheat|roti|chapati|paratha|naan|suji|rava|pasta|noodle|maida)/.test(n) && !/gluten[- ]free/.test(n)) {
    return 'Contains gluten'
  }
  if (intolerances.has('soy') && /(soya|soy|tofu)/.test(n)) {
    return 'Contains soy'
  }
  if (intolerances.has('egg') && /(egg|anda|omelette|bhurji)/.test(n)) {
    return 'Contains egg'
  }
  if (intolerances.has('shellfish_fish') && /(fish|rohu|salmon|tuna|prawn|shrimp|crab)/.test(n)) {
    return 'Contains seafood'
  }
  if (conditions.has('high_cholesterol') && /(full cream|gold milk|ghee|butter|malai|cream|bhatura|poori)/.test(n)) {
    return 'Higher saturated fat'
  }
  if (conditions.has('diabetes_insulin') && /(white bread|sugar|jalebi|gulab|kheer|cold drink|cola|maida|sweet)/.test(n)) {
    return 'Higher glycemic load'
  }
  if (conditions.has('hypertension') && /(pickle|achar|papad|maggi|instant noodle|chips|namkeen|bhujia)/.test(n)) {
    return 'Higher sodium'
  }
  if (conditions.has('gout_kidney') && /(mutton|liver|kidney|organ|red meat|prawn)/.test(n)) {
    return 'Higher purine'
  }
  return null
}

/** Compact one-line diet constraints injected into AI coach prompts when AI mode runs. */
export function dietFlagsShort(diet: DietHealthScreening): string {
  const bits: string[] = []
  if (diet.intolerances.length) bits.push(`Intolerances:${diet.intolerances.join(',')}`)
  if (diet.conditions.length) bits.push(`Health:${diet.conditions.join(',')}`)
  return bits.join(';')
}

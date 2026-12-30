import type { ExerciseDef } from './workoutData.ts'

const GV_PRIMARY_CDN = 'https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@main'
const GV_FALLBACK_CDN = 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main'
const FEDB_PRIMARY_CDN = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises'
const FEDB_FALLBACK_CDN = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises'
const MF_CDN = 'https://cdn.jsdelivr.net/gh/JakhongirIzzatullaev/muscleframes@main/media'
const SR_CDN = 'https://cdn.jsdelivr.net/gh/benjaminpires/sportsreflector-open-gym-animations@main'
const OEA_CDN = 'https://cdn.jsdelivr.net/gh/alejacre/open-exercise-animations@main/media'
const ROMASHKA_CDN = 'https://cdn.jsdelivr.net/gh/RomashkaHEHE/workout-motion-gifs@main/gifs/anatomical'

export interface ExerciseAnimEntry {
  img: string
  gif: string
}

export type VideoSourceKey = 'mf' | 'sr' | 'oea'

export interface ExerciseVideoEntry {
  src: VideoSourceKey
  slug: string
}

/**
 * High-fps (20–30 fps) looping 3D H.264 MP4 demonstrations (184 exercises):
 * - mf: MuscleFrames (720×720, 30 fps, OLED dark #0c0f10, CC BY 4.0)
 * - sr: SportsReflector (720×1280, 24 fps, dark slate #0e141d, CC BY 4.0)
 * - oea: Open Exercise Animations (640×360, 20 fps, studio white #e9eae6, MIT/PD)
 */
export const EXERCISE_VIDEO_MAP: Record<string, ExerciseVideoEntry> = {
  "bench_press_barbell": {
    "src": "mf",
    "slug": "barbell-bench-press"
  },
  "ex_feet_up_bench_press_barbell": {
    "src": "mf",
    "slug": "barbell-bench-press"
  },
  "bench_press_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-bench-press"
  },
  "bent_over_row_barbell": {
    "src": "mf",
    "slug": "barbell-bent-over-row"
  },
  "ex_bent_over_row_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-bent-over-row"
  },
  "bicep_curl_barbell": {
    "src": "mf",
    "slug": "barbell-curl"
  },
  "bicep_curl_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-biceps-curl"
  },
  "ex_21s_bicep_curl": {
    "src": "mf",
    "slug": "barbell-curl"
  },
  "ex_ez_bar_biceps_curl": {
    "src": "mf",
    "slug": "barbell-curl"
  },
  "ex_bench_dip": {
    "src": "mf",
    "slug": "bench-dip"
  },
  "ex_bicycle_crunch": {
    "src": "mf",
    "slug": "bicycle-crunch"
  },
  "ex_bicycle_crunch_raised_legs": {
    "src": "mf",
    "slug": "bicycle-crunch"
  },
  "ex_bird_dog": {
    "src": "mf",
    "slug": "bird-dog"
  },
  "chest_fly_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-fly"
  },
  "crunch": {
    "src": "mf",
    "slug": "crunch"
  },
  "ex_crunch_weighted": {
    "src": "mf",
    "slug": "crunch"
  },
  "deadlift_barbell": {
    "src": "mf",
    "slug": "barbell-deadlift"
  },
  "single_arm_dumbbell_row": {
    "src": "mf",
    "slug": "dumbbell-one-arm-row"
  },
  "ex_front_raise_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-front-raise"
  },
  "ex_front_squat": {
    "src": "mf",
    "slug": "barbell-front-squat"
  },
  "ex_glute_bridge": {
    "src": "mf",
    "slug": "glute-bridge"
  },
  "ex_good_morning_barbell": {
    "src": "mf",
    "slug": "barbell-good-morning"
  },
  "hammer_curl_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-hammer-curl"
  },
  "hip_thrust_barbell": {
    "src": "mf",
    "slug": "barbell-hip-thrust"
  },
  "lateral_raise_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-lateral-raise"
  },
  "ex_seated_lateral_raise_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-lateral-raise"
  },
  "ex_lunge": {
    "src": "mf",
    "slug": "forward-lunge"
  },
  "ex_lunge_dumbbell": {
    "src": "mf",
    "slug": "forward-lunge"
  },
  "ex_lying_leg_raise": {
    "src": "mf",
    "slug": "lying-leg-raise"
  },
  "ex_lying_knee_raise": {
    "src": "mf",
    "slug": "lying-leg-raise"
  },
  "ex_mountain_climber": {
    "src": "mf",
    "slug": "mountain-climber"
  },
  "overhead_press_barbell": {
    "src": "mf",
    "slug": "barbell-overhead-press"
  },
  "ex_standing_military_press_barbell": {
    "src": "mf",
    "slug": "barbell-overhead-press"
  },
  "ex_overhead_press_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-shoulder-press"
  },
  "shoulder_press_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-shoulder-press"
  },
  "ex_seated_overhead_press_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-shoulder-press"
  },
  "ex_seated_overhead_press_barbell": {
    "src": "mf",
    "slug": "barbell-overhead-press"
  },
  "plank": {
    "src": "mf",
    "slug": "plank"
  },
  "pull_up": {
    "src": "mf",
    "slug": "pull-up"
  },
  "ex_pull_up_weighted": {
    "src": "mf",
    "slug": "pull-up"
  },
  "push_up": {
    "src": "mf",
    "slug": "push-up"
  },
  "ex_push_up_weighted": {
    "src": "mf",
    "slug": "push-up"
  },
  "rear_delt_fly_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-reverse-fly"
  },
  "ex_chest_supported_reverse_fly_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-reverse-fly"
  },
  "ex_reverse_lunge_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-reverse-lunge"
  },
  "romanian_deadlift_barbell": {
    "src": "mf",
    "slug": "barbell-romanian-deadlift"
  },
  "ex_straight_leg_deadlift": {
    "src": "mf",
    "slug": "barbell-romanian-deadlift"
  },
  "romanian_deadlift_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-romanian-deadlift"
  },
  "ex_shrug_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-shrug"
  },
  "ex_side_plank": {
    "src": "mf",
    "slug": "side-plank"
  },
  "squat_barbell": {
    "src": "mf",
    "slug": "barbell-back-squat"
  },
  "ex_full_squat": {
    "src": "mf",
    "slug": "barbell-back-squat"
  },
  "ex_pause_squat_barbell": {
    "src": "mf",
    "slug": "barbell-back-squat"
  },
  "bodyweight_squat": {
    "src": "mf",
    "slug": "bodyweight-squat"
  },
  "ex_squat_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-squat"
  },
  "standing_calf_raise": {
    "src": "mf",
    "slug": "standing-calf-raise"
  },
  "ex_superman": {
    "src": "mf",
    "slug": "superman"
  },
  "ex_triceps_extension_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-overhead-triceps-extension"
  },
  "ex_seated_triceps_press": {
    "src": "mf",
    "slug": "dumbbell-overhead-triceps-extension"
  },
  "ex_single_arm_tricep_extension_dumbbell": {
    "src": "mf",
    "slug": "dumbbell-overhead-triceps-extension"
  },
  "walking_lunge_dumbbell": {
    "src": "mf",
    "slug": "forward-lunge"
  },
  "ex_walking_lunge": {
    "src": "mf",
    "slug": "forward-lunge"
  },
  "arnold_press_dumbbell": {
    "src": "sr",
    "slug": "db-arnold-press"
  },
  "ex_bench_press_close_grip_barbell": {
    "src": "sr",
    "slug": "barbell-close-grip-bench"
  },
  "ex_bench_press_cable": {
    "src": "sr",
    "slug": "cable-single-arm-press"
  },
  "cable_curl": {
    "src": "sr",
    "slug": "cable-curl-bar"
  },
  "ex_rope_cable_curl": {
    "src": "sr",
    "slug": "cable-curl-rope"
  },
  "ex_behind_the_back_curl_cable": {
    "src": "sr",
    "slug": "cable-bayesian-curl"
  },
  "ex_bulgarian_split_squat_barbell": {
    "src": "sr",
    "slug": "barbell-bulgarian-split-squat"
  },
  "bulgarian_split_squat": {
    "src": "sr",
    "slug": "db-bulgarian-split-squat"
  },
  "burpee": {
    "src": "sr",
    "slug": "bw-burpee"
  },
  "pec_deck_fly": {
    "src": "sr",
    "slug": "machine-pec-deck"
  },
  "ex_chest_fly_machine": {
    "src": "sr",
    "slug": "machine-pec-deck"
  },
  "ex_cable_crunch": {
    "src": "sr",
    "slug": "cable-crunch"
  },
  "cable_fly_crossovers": {
    "src": "sr",
    "slug": "cable-chest-fly-high-low"
  },
  "ex_low_cable_fly_crossovers": {
    "src": "sr",
    "slug": "cable-chest-fly-low-high"
  },
  "ex_single_arm_cable_crossover": {
    "src": "sr",
    "slug": "cable-chest-fly-high-low"
  },
  "ex_cable_pull_through": {
    "src": "sr",
    "slug": "cable-pull-through"
  },
  "ex_cable_twist_up_to_down": {
    "src": "sr",
    "slug": "cable-woodchop"
  },
  "ex_cable_twist_down_to_up": {
    "src": "sr",
    "slug": "cable-woodchop"
  },
  "ex_chest_dip": {
    "src": "sr",
    "slug": "bw-dip"
  },
  "chest_dip": {
    "src": "sr",
    "slug": "bw-dip"
  },
  "ex_chest_dip_assisted": {
    "src": "sr",
    "slug": "machine-assisted-dip"
  },
  "ex_triceps_dip_assisted": {
    "src": "sr",
    "slug": "machine-assisted-dip"
  },
  "chest_press_machine": {
    "src": "sr",
    "slug": "machine-chest-press"
  },
  "ex_iso_lateral_chest_press_machine": {
    "src": "sr",
    "slug": "machine-chest-press"
  },
  "ex_incline_chest_press_machine": {
    "src": "sr",
    "slug": "machine-incline-chest-press"
  },
  "ex_chest_supported_incline_row_dumbbell": {
    "src": "sr",
    "slug": "db-chest-supported-row"
  },
  "ex_clean_and_press": {
    "src": "sr",
    "slug": "barbell-clean-and-press"
  },
  "ex_clean_and_jerk": {
    "src": "sr",
    "slug": "barbell-clean-and-jerk"
  },
  "ex_concentration_curl": {
    "src": "sr",
    "slug": "db-concentration-curl"
  },
  "ex_crunch_machine": {
    "src": "sr",
    "slug": "machine-crunch"
  },
  "ex_curtsy_lunge_dumbbell": {
    "src": "sr",
    "slug": "db-curtsy-lunge"
  },
  "ex_deadlift_dumbbell": {
    "src": "sr",
    "slug": "db-deadlift"
  },
  "decline_bench_barbell": {
    "src": "sr",
    "slug": "barbell-decline-bench"
  },
  "ex_decline_bench_press_dumbbell": {
    "src": "sr",
    "slug": "db-decline-press"
  },
  "ex_dumbbell_step_up": {
    "src": "sr",
    "slug": "db-step-ups"
  },
  "ex_step_up": {
    "src": "sr",
    "slug": "db-step-ups"
  },
  "face_pull": {
    "src": "sr",
    "slug": "cable-face-pull"
  },
  "ex_front_raise_cable": {
    "src": "sr",
    "slug": "cable-front-raise"
  },
  "glute_bridge_barbell": {
    "src": "sr",
    "slug": "machine-glute-bridge"
  },
  "goblet_squat": {
    "src": "sr",
    "slug": "db-goblet-squat"
  },
  "ex_kettlebell_goblet_squat": {
    "src": "sr",
    "slug": "db-goblet-squat"
  },
  "ex_hack_squat_machine": {
    "src": "sr",
    "slug": "machine-hack-squat"
  },
  "ex_hanging_knee_raise": {
    "src": "sr",
    "slug": "machine-hanging-knee-raise"
  },
  "hip_abduction_machine": {
    "src": "sr",
    "slug": "machine-hip-abduction"
  },
  "hip_adduction_machine": {
    "src": "sr",
    "slug": "machine-hip-adduction"
  },
  "ex_hip_thrust_dumbbell": {
    "src": "sr",
    "slug": "db-hip-thrust"
  },
  "ex_hip_thrust_smith_machine": {
    "src": "sr",
    "slug": "machine-smith-hip-thrust"
  },
  "incline_bench_barbell": {
    "src": "sr",
    "slug": "barbell-incline-bench"
  },
  "incline_bench_dumbbell": {
    "src": "sr",
    "slug": "db-incline-press"
  },
  "ex_iso_lateral_row_machine": {
    "src": "sr",
    "slug": "machine-row-chest-supported"
  },
  "ex_seated_row_machine": {
    "src": "sr",
    "slug": "machine-row-chest-supported"
  },
  "ex_iso_lateral_high_row_machine": {
    "src": "sr",
    "slug": "machine-row-chest-supported"
  },
  "lat_pulldown_cable": {
    "src": "sr",
    "slug": "machine-lat-pulldown-wide"
  },
  "ex_lat_pulldown_close_grip_cable": {
    "src": "sr",
    "slug": "machine-lat-pulldown-close"
  },
  "lateral_raise_cable": {
    "src": "sr",
    "slug": "cable-lateral-raise"
  },
  "ex_single_arm_lateral_raise_cable": {
    "src": "sr",
    "slug": "cable-lateral-raise"
  },
  "leg_extension_machine": {
    "src": "sr",
    "slug": "machine-leg-extension"
  },
  "ex_single_leg_extensions": {
    "src": "sr",
    "slug": "machine-leg-extension"
  },
  "leg_press_machine": {
    "src": "sr",
    "slug": "machine-leg-press"
  },
  "ex_leg_press_horizontal_machine": {
    "src": "sr",
    "slug": "machine-leg-press"
  },
  "lying_leg_curl_machine": {
    "src": "sr",
    "slug": "machine-lying-leg-curl"
  },
  "overhead_triceps_cable": {
    "src": "sr",
    "slug": "cable-overhead-extension"
  },
  "ex_preacher_curl_machine": {
    "src": "sr",
    "slug": "machine-preacher-curl"
  },
  "ex_pull_up_assisted": {
    "src": "sr",
    "slug": "machine-assisted-pullup"
  },
  "ex_chin_up_assisted": {
    "src": "sr",
    "slug": "machine-assisted-pullup"
  },
  "ex_pullover_dumbbell": {
    "src": "sr",
    "slug": "db-pullover"
  },
  "ex_rear_delt_reverse_fly_machine": {
    "src": "sr",
    "slug": "machine-reverse-pec-deck"
  },
  "ex_renegade_row_dumbbell": {
    "src": "sr",
    "slug": "db-renegade-row"
  },
  "russian_twist": {
    "src": "sr",
    "slug": "db-russian-twist"
  },
  "seated_cable_row": {
    "src": "sr",
    "slug": "cable-seated-row"
  },
  "ex_seated_cable_row_bar_grip": {
    "src": "sr",
    "slug": "cable-seated-row"
  },
  "ex_seated_cable_row_bar_wide_grip": {
    "src": "sr",
    "slug": "cable-seated-row"
  },
  "ex_seated_incline_curl_dumbbell": {
    "src": "sr",
    "slug": "db-incline-curl"
  },
  "ex_seated_leg_curl_machine": {
    "src": "sr",
    "slug": "machine-seated-leg-curl"
  },
  "ex_seated_shoulder_press_machine": {
    "src": "sr",
    "slug": "machine-shoulder-press"
  },
  "ex_shoulder_press_machine_plates": {
    "src": "sr",
    "slug": "machine-shoulder-press"
  },
  "ex_side_bend_dumbbell": {
    "src": "sr",
    "slug": "db-side-bend"
  },
  "ex_side_bend": {
    "src": "sr",
    "slug": "db-side-bend"
  },
  "ex_sit_up_weighted": {
    "src": "sr",
    "slug": "db-weighted-situp"
  },
  "ex_snatch": {
    "src": "sr",
    "slug": "barbell-snatch"
  },
  "ex_squat_smith_machine": {
    "src": "sr",
    "slug": "machine-smith-squat"
  },
  "ex_standing_calf_raise_dumbbell": {
    "src": "sr",
    "slug": "db-calf-raises"
  },
  "straight_arm_pulldown": {
    "src": "sr",
    "slug": "cable-straight-arm-pulldown"
  },
  "ex_rope_straight_arm_pulldown": {
    "src": "sr",
    "slug": "cable-straight-arm-pulldown"
  },
  "ex_sumo_deadlift": {
    "src": "sr",
    "slug": "barbell-sumo-deadlift"
  },
  "ex_sumo_squat_dumbbell": {
    "src": "sr",
    "slug": "db-sumo-squat"
  },
  "sumo_squat_kettlebell": {
    "src": "sr",
    "slug": "db-sumo-squat"
  },
  "ex_thruster_barbell": {
    "src": "sr",
    "slug": "barbell-thruster"
  },
  "ex_triceps_kickback_cable": {
    "src": "sr",
    "slug": "cable-kickback"
  },
  "triceps_kickback_dumbbell": {
    "src": "sr",
    "slug": "db-tricep-kickback"
  },
  "ex_triceps_pressdown": {
    "src": "sr",
    "slug": "cable-pushdown-bar"
  },
  "triceps_pushdown_bar": {
    "src": "sr",
    "slug": "cable-pushdown-bar"
  },
  "triceps_rope_pushdown": {
    "src": "sr",
    "slug": "cable-pushdown-rope"
  },
  "ex_single_arm_triceps_pushdown_cable": {
    "src": "sr",
    "slug": "cable-pushdown-rope"
  },
  "ex_zottman_curl_dumbbell": {
    "src": "sr",
    "slug": "db-zottman-curl"
  },
  "ex_dumbbell_squeeze_press": {
    "src": "sr",
    "slug": "db-close-grip-press"
  },
  "ex_hex_press_dumbbell": {
    "src": "sr",
    "slug": "db-close-grip-press"
  },
  "ex_decline_chest_fly_dumbbell": {
    "src": "sr",
    "slug": "db-chest-fly"
  },
  "ex_incline_chest_fly_dumbbell": {
    "src": "sr",
    "slug": "db-chest-fly"
  },
  "triceps_dip": {
    "src": "sr",
    "slug": "bw-dip"
  },
  "ex_triceps_dip_weighted": {
    "src": "sr",
    "slug": "bw-dip"
  },
  "chin_up": {
    "src": "oea",
    "slug": "chin-up"
  },
  "ex_chin_up_weighted": {
    "src": "oea",
    "slug": "chin-up"
  },
  "ex_wide_pull_up": {
    "src": "oea",
    "slug": "wide-grip-pull-up"
  },
  "ex_dead_hang": {
    "src": "oea",
    "slug": "dead-hang"
  },
  "ex_diamond_push_up": {
    "src": "oea",
    "slug": "diamond-push-up"
  },
  "ex_push_up_close_grip": {
    "src": "oea",
    "slug": "diamond-push-up"
  },
  "ex_hanging_leg_raise": {
    "src": "oea",
    "slug": "hanging-leg-raise"
  },
  "ex_toes_to_bar": {
    "src": "oea",
    "slug": "hanging-leg-raise"
  },
  "kettlebell_swing": {
    "src": "oea",
    "slug": "kettlebell-swing"
  },
  "ex_lateral_lunge": {
    "src": "oea",
    "slug": "lateral-lunge"
  },
  "ex_lateral_squat": {
    "src": "oea",
    "slug": "lateral-lunge"
  },
  "ex_reverse_lunge": {
    "src": "oea",
    "slug": "dumbbell-reverse-lunge"
  },
  "skullcrusher_barbell": {
    "src": "oea",
    "slug": "barbell-skullcrusher"
  },
  "ex_split_squat_dumbbell": {
    "src": "oea",
    "slug": "dumbbell-split-squat"
  },
  "ex_single_leg_romanian_deadlift_dumbbell": {
    "src": "oea",
    "slug": "single-leg-romanian-deadlift"
  },
  "ex_single_leg_romanian_deadlift_barbell": {
    "src": "oea",
    "slug": "single-leg-romanian-deadlift"
  },
  "ex_standing_calf_raise_barbell": {
    "src": "oea",
    "slug": "barbell-calf-raise"
  },
  "upright_row_barbell": {
    "src": "oea",
    "slug": "barbell-upright-row"
  },
  "ex_wall_sit": {
    "src": "oea",
    "slug": "wall-sit"
  },
  "ex_triceps_extension_barbell": {
    "src": "oea",
    "slug": "barbell-overhead-triceps-extension"
  },
  "ex_sit_up": {
    "src": "oea",
    "slug": "reach-crunch"
  }
}

/**
 * True 20 fps multi-frame anatomical GIF overrides (RomashkaHEHE/workout-motion-gifs, CC BY-SA 4.0)
 * for bodyweight movements without an MP4 match.
 */
const EXERCISE_HQ_GIF_MAP: Record<string, string> = {
  "ex_hip_abduction_cable": "hip-abduction.gif",
  "ex_jumping_jack": "jumping-jack.gif",
  "ex_kneeling_push_up": "knee-push.gif",
  "ex_scapular_pull_ups": "scapular-pull.gif",
  "ex_dead_bug": "dead-bug.gif",
  "ex_sumo_squat": "sumo-squat.gif"
}

/**
 * Clean studio-white static thumbnails & 2-pose GIFs (439/451 exercises)
 * from hasaneyldrm/exercises-dataset (© Gym visual — https://gymvisual.com/).
 */
export const EXERCISE_ANIM_MAP: Record<string, ExerciseAnimEntry> = {
  "ex_21s_bicep_curl": {
    "img": "images/0023-Yza7XrQ.jpg",
    "gif": "videos/0023-Yza7XrQ.gif"
  },
  "ex_ab_scissors": {
    "img": "images/3219-Eh2v5Iu.jpg",
    "gif": "videos/3219-Eh2v5Iu.gif"
  },
  "ab_wheel_rollout": {
    "img": "images/0857-NAgVB3t.jpg",
    "gif": "videos/0857-NAgVB3t.gif"
  },
  "ex_air_bike": {
    "img": "images/0003-1ZFqTDN.jpg",
    "gif": "videos/0003-1ZFqTDN.gif"
  },
  "arnold_press_dumbbell": {
    "img": "images/2137-Xy4jlWA.jpg",
    "gif": "videos/2137-Xy4jlWA.gif"
  },
  "ex_around_the_world": {
    "img": "images/2143-RSOsp5d.jpg",
    "gif": "videos/2143-RSOsp5d.gif"
  },
  "ex_assisted_pistol_squats": {
    "img": "images/1759-nqs5HGV.jpg",
    "gif": "videos/1759-nqs5HGV.gif"
  },
  "back_extension": {
    "img": "images/0489-zhMwOwE.jpg",
    "gif": "videos/0489-zhMwOwE.gif"
  },
  "ex_back_extension_machine": {
    "img": "images/0573-rUXfn3R.jpg",
    "gif": "videos/0573-rUXfn3R.gif"
  },
  "ex_back_extension_weighted_hyperextension": {
    "img": "images/0835-8urJS9b.jpg",
    "gif": "videos/0835-8urJS9b.gif"
  },
  "ex_ball_slams": {
    "img": "images/1354-oHg8eop.jpg",
    "gif": "videos/1354-oHg8eop.gif"
  },
  "band_pullapart": {
    "img": "images/1022-tc5dYrf.jpg",
    "gif": "videos/1022-tc5dYrf.gif"
  },
  "battle_ropes": {
    "img": "images/0128-RJa4tCo.jpg",
    "gif": "videos/0128-RJa4tCo.gif"
  },
  "ex_bear_crawl": {
    "img": "images/3360-0Yz8WdV.jpg",
    "gif": "videos/3360-0Yz8WdV.gif"
  },
  "ex_behind_the_back_curl_cable": {
    "img": "images/0868-G08RZcQ.jpg",
    "gif": "videos/0868-G08RZcQ.gif"
  },
  "ex_behind_the_back_wrist_curl_barbell": {
    "img": "images/0104-2qTvJAZ.jpg",
    "gif": "videos/0104-2qTvJAZ.gif"
  },
  "ex_belt_squat_machine": {
    "img": "images/0770-jFtipLl.jpg",
    "gif": "videos/0770-jFtipLl.gif"
  },
  "ex_bench_dip": {
    "img": "images/1399-9RT8oQW.jpg",
    "gif": "videos/1399-9RT8oQW.gif"
  },
  "ex_bench_press_close_grip_barbell": {
    "img": "images/0030-J6Dx1Mu.jpg",
    "gif": "videos/0030-J6Dx1Mu.gif"
  },
  "ex_bench_press_wide_grip_barbell": {
    "img": "images/0122-JsKq9so.jpg",
    "gif": "videos/0122-JsKq9so.gif"
  },
  "bench_press_barbell": {
    "img": "images/0025-EIeI8Vf.jpg",
    "gif": "videos/0025-EIeI8Vf.gif"
  },
  "ex_bench_press_cable": {
    "img": "images/0151-7xI5MXA.jpg",
    "gif": "videos/0151-7xI5MXA.gif"
  },
  "bench_press_dumbbell": {
    "img": "images/0289-SpYC0Kp.jpg",
    "gif": "videos/0289-SpYC0Kp.gif"
  },
  "ex_bench_press_smith_machine": {
    "img": "images/0748-trqKQv2.jpg",
    "gif": "videos/0748-trqKQv2.gif"
  },
  "resistance_band_row": {
    "img": "images/0988-km0sQC0.jpg",
    "gif": "videos/0988-km0sQC0.gif"
  },
  "bent_over_row_barbell": {
    "img": "images/0027-eZyBC3j.jpg",
    "gif": "videos/0027-eZyBC3j.gif"
  },
  "ex_bent_over_row_dumbbell": {
    "img": "images/0293-BJ0Hz5L.jpg",
    "gif": "videos/0293-BJ0Hz5L.gif"
  },
  "ex_bent_over_row_smith_machine": {
    "img": "images/1359-ZX9UZmj.jpg",
    "gif": "videos/1359-ZX9UZmj.gif"
  },
  "bicep_curl_barbell": {
    "img": "images/0031-25GPyDY.jpg",
    "gif": "videos/0031-25GPyDY.gif"
  },
  "cable_curl": {
    "img": "images/0868-G08RZcQ.jpg",
    "gif": "videos/0868-G08RZcQ.gif"
  },
  "bicep_curl_dumbbell": {
    "img": "images/0294-NbVPDMW.jpg",
    "gif": "videos/0294-NbVPDMW.gif"
  },
  "ex_bicep_curl_machine": {
    "img": "images/0575-q6y3OhV.jpg",
    "gif": "videos/0575-q6y3OhV.gif"
  },
  "ex_bicep_curl_suspension": {
    "img": "images/1770-sJFIDIp.jpg",
    "gif": "videos/1770-sJFIDIp.gif"
  },
  "ex_bicycle_crunch": {
    "img": "images/0972-tZkGYZ9.jpg",
    "gif": "videos/0972-tZkGYZ9.gif"
  },
  "ex_bicycle_crunch_raised_legs": {
    "img": "images/0274-TFqbd8t.jpg",
    "gif": "videos/0274-TFqbd8t.gif"
  },
  "ex_bird_dog": {
    "img": "images/1366-01qpYSe.jpg",
    "gif": "videos/1366-01qpYSe.gif"
  },
  "ex_box_jump": {
    "img": "images/2612-e1e76I2.jpg",
    "gif": "videos/2612-e1e76I2.gif"
  },
  "ex_box_squat_barbell": {
    "img": "images/0026-W9pFVv1.jpg",
    "gif": "videos/0026-W9pFVv1.gif"
  },
  "ex_boxing": {
    "img": "images/2271-hoXt6wv.jpg",
    "gif": "videos/2271-hoXt6wv.gif"
  },
  "ex_bulgarian_split_squat_barbell": {
    "img": "images/0098-W31mMjd.jpg",
    "gif": "videos/0098-W31mMjd.gif"
  },
  "bulgarian_split_squat": {
    "img": "images/0410-qx4fgX7.jpg",
    "gif": "videos/0410-qx4fgX7.gif"
  },
  "burpee": {
    "img": "images/1160-dK9394r.jpg",
    "gif": "videos/1160-dK9394r.gif"
  },
  "ex_burpee_broad_jumps": {
    "img": "images/1160-dK9394r.jpg",
    "gif": "videos/1160-dK9394r.gif"
  },
  "ex_burpee_over_the_bar": {
    "img": "images/1160-dK9394r.jpg",
    "gif": "videos/1160-dK9394r.gif"
  },
  "pec_deck_fly": {
    "img": "images/0596-v3xmPAR.jpg",
    "gif": "videos/0596-v3xmPAR.gif"
  },
  "ex_cable_core_pallof_press": {
    "img": "images/0151-7xI5MXA.jpg",
    "gif": "videos/0151-7xI5MXA.gif"
  },
  "ex_cable_crunch": {
    "img": "images/0175-WW95auq.jpg",
    "gif": "videos/0175-WW95auq.gif"
  },
  "cable_fly_crossovers": {
    "img": "images/0155-0CXGHya.jpg",
    "gif": "videos/0155-0CXGHya.gif"
  },
  "ex_cable_pull_through": {
    "img": "images/0196-OM46QHm.jpg",
    "gif": "videos/0196-OM46QHm.gif"
  },
  "ex_cable_twist_down_to_up": {
    "img": "images/0862-fhZQPlV.jpg",
    "gif": "videos/0862-fhZQPlV.gif"
  },
  "ex_cable_twist_up_to_down": {
    "img": "images/0862-fhZQPlV.jpg",
    "gif": "videos/0862-fhZQPlV.gif"
  },
  "ex_calf_extension_machine": {
    "img": "images/1383-2ORFMoR.jpg",
    "gif": "videos/1383-2ORFMoR.gif"
  },
  "ex_calf_press_machine": {
    "img": "images/2289-7B4F5nZ.jpg",
    "gif": "videos/2289-7B4F5nZ.gif"
  },
  "ex_chest_dip": {
    "img": "images/0251-9WTm7dq.jpg",
    "gif": "videos/0251-9WTm7dq.gif"
  },
  "ex_chest_dip_assisted": {
    "img": "images/0009-PAgTVaK.jpg",
    "gif": "videos/0009-PAgTVaK.gif"
  },
  "chest_dip": {
    "img": "images/0251-9WTm7dq.jpg",
    "gif": "videos/0251-9WTm7dq.gif"
  },
  "ex_chest_fly_band": {
    "img": "images/3124-4x5Okof.jpg",
    "gif": "videos/3124-4x5Okof.gif"
  },
  "chest_fly_dumbbell": {
    "img": "images/0308-yz9nUhF.jpg",
    "gif": "videos/0308-yz9nUhF.gif"
  },
  "ex_chest_fly_machine": {
    "img": "images/0577-T0yTjgW.jpg",
    "gif": "videos/0577-T0yTjgW.gif"
  },
  "ex_chest_fly_suspension": {
    "img": "images/0251-9WTm7dq.jpg",
    "gif": "videos/0251-9WTm7dq.gif"
  },
  "ex_chest_press_band": {
    "img": "images/3124-4x5Okof.jpg",
    "gif": "videos/3124-4x5Okof.gif"
  },
  "chest_press_machine": {
    "img": "images/0576-DOoWcnA.jpg",
    "gif": "videos/0576-DOoWcnA.gif"
  },
  "ex_chest_supported_incline_row_dumbbell": {
    "img": "images/0327-7vG5o25.jpg",
    "gif": "videos/0327-7vG5o25.gif"
  },
  "ex_chest_supported_reverse_fly_dumbbell": {
    "img": "images/0383-EAs3xL9.jpg",
    "gif": "videos/0383-EAs3xL9.gif"
  },
  "ex_chest_supported_t_bar_row": {
    "img": "images/0606-aaXr7ld.jpg",
    "gif": "videos/0606-aaXr7ld.gif"
  },
  "ex_chest_supported_y_raise_dumbbell": {
    "img": "images/0376-c9MnDRp.jpg",
    "gif": "videos/0376-c9MnDRp.gif"
  },
  "chin_up": {
    "img": "images/1326-T2mxWqc.jpg",
    "gif": "videos/1326-T2mxWqc.gif"
  },
  "ex_chin_up_assisted": {
    "img": "images/1431-7OeHptV.jpg",
    "gif": "videos/1431-7OeHptV.gif"
  },
  "ex_chin_up_weighted": {
    "img": "images/1326-T2mxWqc.jpg",
    "gif": "videos/1326-T2mxWqc.gif"
  },
  "ex_clap_push_ups": {
    "img": "images/1273-wigSg76.jpg",
    "gif": "videos/1273-wigSg76.gif"
  },
  "ex_clean": {
    "img": "images/0648-SiWCcTN.jpg",
    "gif": "videos/0648-SiWCcTN.gif"
  },
  "ex_clean_and_jerk": {
    "img": "images/0648-SiWCcTN.jpg",
    "gif": "videos/0648-SiWCcTN.gif"
  },
  "ex_clean_and_press": {
    "img": "images/0028-SGY8Zui.jpg",
    "gif": "videos/0028-SGY8Zui.gif"
  },
  "ex_clean_pull": {
    "img": "images/0648-SiWCcTN.jpg",
    "gif": "videos/0648-SiWCcTN.gif"
  },
  "ex_climbing": {
    "img": "images/0680-yaAxcQr.jpg",
    "gif": "videos/0680-yaAxcQr.gif"
  },
  "ex_concentration_curl": {
    "img": "images/0297-gvsWLQw.jpg",
    "gif": "videos/0297-gvsWLQw.gif"
  },
  "ex_cross_body_hammer_curl": {
    "img": "images/0298-Qyk5J3p.jpg",
    "gif": "videos/0298-Qyk5J3p.gif"
  },
  "crunch": {
    "img": "images/0274-TFqbd8t.jpg",
    "gif": "videos/0274-TFqbd8t.gif"
  },
  "ex_crunch_machine": {
    "img": "images/0274-TFqbd8t.jpg",
    "gif": "videos/0274-TFqbd8t.gif"
  },
  "ex_crunch_weighted": {
    "img": "images/0832-s8nrDXF.jpg",
    "gif": "videos/0832-s8nrDXF.gif"
  },
  "ex_curtsy_lunge_dumbbell": {
    "img": "images/0336-RRWFUcw.jpg",
    "gif": "videos/0336-RRWFUcw.gif"
  },
  "ex_cycling": {
    "img": "images/0003-1ZFqTDN.jpg",
    "gif": "videos/0003-1ZFqTDN.gif"
  },
  "ex_dead_bug": {
    "img": "images/0276-iny3m5y.jpg",
    "gif": "videos/0276-iny3m5y.gif"
  },
  "ex_dead_hang": {
    "img": "images/0276-iny3m5y.jpg",
    "gif": "videos/0276-iny3m5y.gif"
  },
  "ex_deadlift_band": {
    "img": "images/1009-kuMiR2T.jpg",
    "gif": "videos/1009-kuMiR2T.gif"
  },
  "deadlift_barbell": {
    "img": "images/0032-ila4NZS.jpg",
    "gif": "videos/0032-ila4NZS.gif"
  },
  "ex_deadlift_dumbbell": {
    "img": "images/0300-nUwVh7b.jpg",
    "gif": "videos/0300-nUwVh7b.gif"
  },
  "ex_deadlift_smith_machine": {
    "img": "images/0752-UfePqpx.jpg",
    "gif": "videos/0752-UfePqpx.gif"
  },
  "ex_deadlift_trap_bar": {
    "img": "images/0811-jQGwmxN.jpg",
    "gif": "videos/0811-jQGwmxN.gif"
  },
  "ex_deadlift_high_pull": {
    "img": "images/0032-ila4NZS.jpg",
    "gif": "videos/0032-ila4NZS.gif"
  },
  "decline_bench_barbell": {
    "img": "images/0033-GrO65fd.jpg",
    "gif": "videos/0033-GrO65fd.gif"
  },
  "ex_decline_bench_press_dumbbell": {
    "img": "images/0301-DwhEmmE.jpg",
    "gif": "videos/0301-DwhEmmE.gif"
  },
  "ex_decline_bench_press_machine": {
    "img": "images/0753-ETZfAbZ.jpg",
    "gif": "videos/0753-ETZfAbZ.gif"
  },
  "ex_decline_bench_press_smith_machine": {
    "img": "images/0753-ETZfAbZ.jpg",
    "gif": "videos/0753-ETZfAbZ.gif"
  },
  "ex_decline_chest_fly_dumbbell": {
    "img": "images/0302-xXm4nYq.jpg",
    "gif": "videos/0302-xXm4nYq.gif"
  },
  "ex_decline_crunch": {
    "img": "images/0277-9Ap7miY.jpg",
    "gif": "videos/0277-9Ap7miY.gif"
  },
  "ex_decline_crunch_weighted": {
    "img": "images/0832-s8nrDXF.jpg",
    "gif": "videos/0832-s8nrDXF.gif"
  },
  "ex_decline_push_up": {
    "img": "images/0279-i5cEhka.jpg",
    "gif": "videos/0279-i5cEhka.gif"
  },
  "ex_diamond_push_up": {
    "img": "images/0283-soIB2rj.jpg",
    "gif": "videos/0283-soIB2rj.gif"
  },
  "ex_downward_dog": {
    "img": "images/1366-01qpYSe.jpg",
    "gif": "videos/1366-01qpYSe.gif"
  },
  "ex_drag_curl": {
    "img": "images/0038-IENzBdA.jpg",
    "gif": "videos/0038-IENzBdA.gif"
  },
  "ex_dragon_flag": {
    "img": "images/3303-pQ0Mx1Z.jpg",
    "gif": "videos/3303-pQ0Mx1Z.gif"
  },
  "single_arm_dumbbell_row": {
    "img": "images/0293-BJ0Hz5L.jpg",
    "gif": "videos/0293-BJ0Hz5L.gif"
  },
  "ex_dumbbell_snatch": {
    "img": "images/3888-6pTkI99.jpg",
    "gif": "videos/3888-6pTkI99.gif"
  },
  "ex_dumbbell_squeeze_press": {
    "img": "images/0289-SpYC0Kp.jpg",
    "gif": "videos/0289-SpYC0Kp.gif"
  },
  "ex_dumbbell_step_up": {
    "img": "images/0431-aXtJhlg.jpg",
    "gif": "videos/0431-aXtJhlg.gif"
  },
  "ex_elbow_to_knee": {
    "img": "images/0443-jvp6DiD.jpg",
    "gif": "videos/0443-jvp6DiD.gif"
  },
  "elliptical_trainer": {
    "img": "images/2141-rjtuP6X.jpg",
    "gif": "videos/2141-rjtuP6X.gif"
  },
  "ex_ez_bar_biceps_curl": {
    "img": "images/2404-tJ5nYqo.jpg",
    "gif": "videos/2404-tJ5nYqo.gif"
  },
  "face_pull": {
    "img": "images/0203-wqNPGCg.jpg",
    "gif": "videos/0203-wqNPGCg.gif"
  },
  "farmers_walk": {
    "img": "images/2133-qPEzJjA.jpg",
    "gif": "videos/2133-qPEzJjA.gif"
  },
  "ex_feet_up_bench_press_barbell": {
    "img": "images/0025-EIeI8Vf.jpg",
    "gif": "videos/0025-EIeI8Vf.gif"
  },
  "ex_floor_press_barbell": {
    "img": "images/0025-EIeI8Vf.jpg",
    "gif": "videos/0025-EIeI8Vf.gif"
  },
  "ex_floor_press_dumbbell": {
    "img": "images/0289-SpYC0Kp.jpg",
    "gif": "videos/0289-SpYC0Kp.gif"
  },
  "ex_floor_triceps_dip": {
    "img": "images/0814-X6C6i5Y.jpg",
    "gif": "videos/0814-X6C6i5Y.gif"
  },
  "ex_flutter_kicks": {
    "img": "images/0459-UVo2Qs2.jpg",
    "gif": "videos/0459-UVo2Qs2.gif"
  },
  "ex_frog_jumps": {
    "img": "images/1473-SaDOwk7.jpg",
    "gif": "videos/1473-SaDOwk7.gif"
  },
  "ex_frog_pumps_dumbbell": {
    "img": "images/0295-7Hg55JG.jpg",
    "gif": "videos/0295-7Hg55JG.gif"
  },
  "ex_front_lever_hold": {
    "img": "images/3296-PkCN2lv.jpg",
    "gif": "videos/3296-PkCN2lv.gif"
  },
  "ex_front_lever_raise": {
    "img": "images/3296-PkCN2lv.jpg",
    "gif": "videos/3296-PkCN2lv.gif"
  },
  "ex_front_raise_band": {
    "img": "images/0978-TFA88iB.jpg",
    "gif": "videos/0978-TFA88iB.gif"
  },
  "ex_front_raise_barbell": {
    "img": "images/0041-b2Uoz54.jpg",
    "gif": "videos/0041-b2Uoz54.gif"
  },
  "ex_front_raise_cable": {
    "img": "images/0162-u2X71Np.jpg",
    "gif": "videos/0162-u2X71Np.gif"
  },
  "ex_front_raise_dumbbell": {
    "img": "images/0310-3eGE2JC.jpg",
    "gif": "videos/0310-3eGE2JC.gif"
  },
  "ex_front_raise_suspension": {
    "img": "images/0834-e4aFmFY.jpg",
    "gif": "videos/0834-e4aFmFY.gif"
  },
  "ex_front_squat": {
    "img": "images/0042-zG0zs85.jpg",
    "gif": "videos/0042-zG0zs85.gif"
  },
  "ex_full_squat": {
    "img": "images/0043-qXTaZnJ.jpg",
    "gif": "videos/0043-qXTaZnJ.gif"
  },
  "ex_glute_bridge": {
    "img": "images/3561-GibBPPg.jpg",
    "gif": "videos/3561-GibBPPg.gif"
  },
  "glute_bridge_barbell": {
    "img": "images/1409-qKBpF7I.jpg",
    "gif": "videos/1409-qKBpF7I.gif"
  },
  "ex_glute_ham_raise": {
    "img": "images/3193-Vvwjz6N.jpg",
    "gif": "videos/3193-Vvwjz6N.gif"
  },
  "ex_glute_kickback_on_floor": {
    "img": "images/3561-GibBPPg.jpg",
    "gif": "videos/3561-GibBPPg.gif"
  },
  "goblet_squat": {
    "img": "images/0534-ZA8b5hc.jpg",
    "gif": "videos/0534-ZA8b5hc.gif"
  },
  "ex_good_morning_barbell": {
    "img": "images/0044-XlZ4lAC.jpg",
    "gif": "videos/0044-XlZ4lAC.gif"
  },
  "ex_gorilla_row_kettlebell": {
    "img": "images/0522-Ca76jUE.jpg",
    "gif": "videos/0522-Ca76jUE.gif"
  },
  "ex_hack_squat": {
    "img": "images/0743-Qa55kX1.jpg",
    "gif": "videos/0743-Qa55kX1.gif"
  },
  "ex_hack_squat_machine": {
    "img": "images/0743-Qa55kX1.jpg",
    "gif": "videos/0743-Qa55kX1.gif"
  },
  "ex_hammer_curl_band": {
    "img": "images/0976-kmVVAfu.jpg",
    "gif": "videos/0976-kmVVAfu.gif"
  },
  "ex_hammer_curl_cable": {
    "img": "images/0165-HPlPoQA.jpg",
    "gif": "videos/0165-HPlPoQA.gif"
  },
  "hammer_curl_dumbbell": {
    "img": "images/0313-slDvUAU.jpg",
    "gif": "videos/0313-slDvUAU.gif"
  },
  "ex_handstand_hold": {
    "img": "images/3302-XooAdhl.jpg",
    "gif": "videos/3302-XooAdhl.gif"
  },
  "ex_handstand_push_up": {
    "img": "images/0471-rQxwMxO.jpg",
    "gif": "videos/0471-rQxwMxO.gif"
  },
  "ex_hang_clean": {
    "img": "images/0648-SiWCcTN.jpg",
    "gif": "videos/0648-SiWCcTN.gif"
  },
  "ex_hang_snatch": {
    "img": "images/0776-dG5Smob.jpg",
    "gif": "videos/0776-dG5Smob.gif"
  },
  "ex_hanging_knee_raise": {
    "img": "images/0011-03lzqwk.jpg",
    "gif": "videos/0011-03lzqwk.gif"
  },
  "ex_hanging_leg_raise": {
    "img": "images/0472-I3tsCnC.jpg",
    "gif": "videos/0472-I3tsCnC.gif"
  },
  "ex_heel_taps": {
    "img": "images/0006-qaZVsGk.jpg",
    "gif": "videos/0006-qaZVsGk.gif"
  },
  "ex_hex_press_dumbbell": {
    "img": "images/0289-SpYC0Kp.jpg",
    "gif": "videos/0289-SpYC0Kp.gif"
  },
  "ex_high_knee_skips": {
    "img": "images/3636-ealLwvX.jpg",
    "gif": "videos/3636-ealLwvX.gif"
  },
  "ex_high_knees": {
    "img": "images/3655-J9zIWig.jpg",
    "gif": "videos/3655-J9zIWig.gif"
  },
  "ex_hip_abduction_cable": {
    "img": "images/0168-hBGWILP.jpg",
    "gif": "videos/0168-hBGWILP.gif"
  },
  "hip_abduction_machine": {
    "img": "images/0597-CHpahtl.jpg",
    "gif": "videos/0597-CHpahtl.gif"
  },
  "ex_hip_adduction_cable": {
    "img": "images/0168-hBGWILP.jpg",
    "gif": "videos/0168-hBGWILP.gif"
  },
  "hip_adduction_machine": {
    "img": "images/0598-oHsrypV.jpg",
    "gif": "videos/0598-oHsrypV.gif"
  },
  "ex_hip_thrust": {
    "img": "images/0130-u27Kcdz.jpg",
    "gif": "videos/0130-u27Kcdz.gif"
  },
  "hip_thrust_barbell": {
    "img": "images/1409-qKBpF7I.jpg",
    "gif": "videos/1409-qKBpF7I.gif"
  },
  "ex_hip_thrust_dumbbell": {
    "img": "images/0295-7Hg55JG.jpg",
    "gif": "videos/0295-7Hg55JG.gif"
  },
  "ex_hip_thrust_machine": {
    "img": "images/2286-OPqShYN.jpg",
    "gif": "videos/2286-OPqShYN.gif"
  },
  "ex_hip_thrust_smith_machine": {
    "img": "images/0756-CqhoytW.jpg",
    "gif": "videos/0756-CqhoytW.gif"
  },
  "incline_bench_barbell": {
    "img": "images/0047-3TZduzM.jpg",
    "gif": "videos/0047-3TZduzM.gif"
  },
  "incline_bench_dumbbell": {
    "img": "images/0314-ns0SIbU.jpg",
    "gif": "videos/0314-ns0SIbU.gif"
  },
  "ex_incline_bench_press_smith_machine": {
    "img": "images/0757-5v7KYld.jpg",
    "gif": "videos/0757-5v7KYld.gif"
  },
  "ex_incline_chest_fly_dumbbell": {
    "img": "images/0319-ESOd5Pl.jpg",
    "gif": "videos/0319-ESOd5Pl.gif"
  },
  "ex_incline_chest_press_machine": {
    "img": "images/1299-jHAnWmT.jpg",
    "gif": "videos/1299-jHAnWmT.gif"
  },
  "ex_incline_push_ups": {
    "img": "images/0493-B1EVP9F.jpg",
    "gif": "videos/0493-B1EVP9F.gif"
  },
  "ex_inverted_row": {
    "img": "images/0499-bZGHsAZ.jpg",
    "gif": "videos/0499-bZGHsAZ.gif"
  },
  "ex_iso_lateral_chest_press_machine": {
    "img": "images/0577-T0yTjgW.jpg",
    "gif": "videos/0577-T0yTjgW.gif"
  },
  "ex_iso_lateral_high_row_machine": {
    "img": "images/1356-OIFMAp1.jpg",
    "gif": "videos/1356-OIFMAp1.gif"
  },
  "ex_iso_lateral_low_row": {
    "img": "images/1356-OIFMAp1.jpg",
    "gif": "videos/1356-OIFMAp1.gif"
  },
  "ex_iso_lateral_row_machine": {
    "img": "images/1356-OIFMAp1.jpg",
    "gif": "videos/1356-OIFMAp1.gif"
  },
  "ex_jack_knife_suspension": {
    "img": "images/0981-KCBKjma.jpg",
    "gif": "videos/0981-KCBKjma.gif"
  },
  "ex_jackknife_sit_up": {
    "img": "images/0507-mbkgB44.jpg",
    "gif": "videos/0507-mbkgB44.gif"
  },
  "ex_jm_press_barbell": {
    "img": "images/0052-ZsiqXYa.jpg",
    "gif": "videos/0052-ZsiqXYa.gif"
  },
  "jump_rope": {
    "img": "images/2612-e1e76I2.jpg",
    "gif": "videos/2612-e1e76I2.gif"
  },
  "ex_jump_shrug": {
    "img": "images/0095-dG7tG5y.jpg",
    "gif": "videos/0095-dG7tG5y.gif"
  },
  "ex_jump_squat": {
    "img": "images/0514-LIlE5Tn.jpg",
    "gif": "videos/0514-LIlE5Tn.gif"
  },
  "ex_jumping_jack": {
    "img": "images/3224-1g5bPpA.jpg",
    "gif": "videos/3224-1g5bPpA.gif"
  },
  "ex_jumping_lunge": {
    "img": "images/3582-PM1PZjg.jpg",
    "gif": "videos/3582-PM1PZjg.gif"
  },
  "ex_kettlebell_around_the_world": {
    "img": "images/0550-yWxMvB5.jpg",
    "gif": "videos/0550-yWxMvB5.gif"
  },
  "ex_kettlebell_clean": {
    "img": "images/0535-LHWF7us.jpg",
    "gif": "videos/0535-LHWF7us.gif"
  },
  "ex_kettlebell_curl": {
    "img": "images/0549-UHJlbu3.jpg",
    "gif": "videos/0549-UHJlbu3.gif"
  },
  "ex_kettlebell_goblet_squat": {
    "img": "images/0534-ZA8b5hc.jpg",
    "gif": "videos/0534-ZA8b5hc.gif"
  },
  "ex_kettlebell_halo": {
    "img": "images/0550-yWxMvB5.jpg",
    "gif": "videos/0550-yWxMvB5.gif"
  },
  "ex_kettlebell_high_pull": {
    "img": "images/0548-8ARQ9Hw.jpg",
    "gif": "videos/0548-8ARQ9Hw.gif"
  },
  "ex_kettlebell_shoulder_press": {
    "img": "images/0520-5KLbZWx.jpg",
    "gif": "videos/0520-5KLbZWx.gif"
  },
  "ex_kettlebell_snatch": {
    "img": "images/0529-M74kdvm.jpg",
    "gif": "videos/0529-M74kdvm.gif"
  },
  "kettlebell_swing": {
    "img": "images/0549-UHJlbu3.jpg",
    "gif": "videos/0549-UHJlbu3.gif"
  },
  "ex_kettlebell_turkish_get_up": {
    "img": "images/0551-Ha7SZ3y.jpg",
    "gif": "videos/0551-Ha7SZ3y.gif"
  },
  "ex_kipping_pull_up": {
    "img": "images/0652-lBDjFxJ.jpg",
    "gif": "videos/0652-lBDjFxJ.gif"
  },
  "ex_knee_raise_parallel_bars": {
    "img": "images/0826-ZNgOYQU.jpg",
    "gif": "videos/0826-ZNgOYQU.gif"
  },
  "ex_kneeling_pulldown_band": {
    "img": "images/0983-pmnrOp0.jpg",
    "gif": "videos/0983-pmnrOp0.gif"
  },
  "ex_kneeling_push_up": {
    "img": "images/3211-ZOuKWir.jpg",
    "gif": "videos/3211-ZOuKWir.gif"
  },
  "ex_l_sit_hold": {
    "img": "images/3419-UpWmA5E.jpg",
    "gif": "videos/3419-UpWmA5E.gif"
  },
  "ex_landmine_180": {
    "img": "images/0562-QYysSLV.jpg",
    "gif": "videos/0562-QYysSLV.gif"
  },
  "ex_landmine_row": {
    "img": "images/0562-QYysSLV.jpg",
    "gif": "videos/0562-QYysSLV.gif"
  },
  "ex_landmine_squat_and_press": {
    "img": "images/3194-bdWcbaU.jpg",
    "gif": "videos/3194-bdWcbaU.gif"
  },
  "ex_lat_pulldown_close_grip_cable": {
    "img": "images/0198-RVwzP10.jpg",
    "gif": "videos/0198-RVwzP10.gif"
  },
  "ex_lat_pulldown_band": {
    "img": "images/0974-DptumMx.jpg",
    "gif": "videos/0974-DptumMx.gif"
  },
  "lat_pulldown_cable": {
    "img": "images/0198-RVwzP10.jpg",
    "gif": "videos/0198-RVwzP10.gif"
  },
  "ex_lat_pulldown_machine": {
    "img": "images/0673-ecpY0rH.jpg",
    "gif": "videos/0673-ecpY0rH.gif"
  },
  "ex_lateral_band_walks": {
    "img": "images/0977-sTg7iys.jpg",
    "gif": "videos/0977-sTg7iys.gif"
  },
  "ex_lateral_box_jump": {
    "img": "images/1374-iPm26QU.jpg",
    "gif": "videos/1374-iPm26QU.gif"
  },
  "ex_lateral_leg_raises": {
    "img": "images/0472-I3tsCnC.jpg",
    "gif": "videos/0472-I3tsCnC.gif"
  },
  "ex_lateral_lunge": {
    "img": "images/1410-py1HSzx.jpg",
    "gif": "videos/1410-py1HSzx.gif"
  },
  "ex_lateral_raise_band": {
    "img": "images/0977-sTg7iys.jpg",
    "gif": "videos/0977-sTg7iys.gif"
  },
  "lateral_raise_cable": {
    "img": "images/0192-wEulIzp.jpg",
    "gif": "videos/0192-wEulIzp.gif"
  },
  "lateral_raise_dumbbell": {
    "img": "images/0334-DsgkuIt.jpg",
    "gif": "videos/0334-DsgkuIt.gif"
  },
  "ex_lateral_raise_machine": {
    "img": "images/0584-dRTfGZT.jpg",
    "gif": "videos/0584-dRTfGZT.gif"
  },
  "ex_lateral_squat": {
    "img": "images/3769-gUjqdei.jpg",
    "gif": "videos/3769-gUjqdei.gif"
  },
  "leg_extension_machine": {
    "img": "images/0585-my33uHU.jpg",
    "gif": "videos/0585-my33uHU.gif"
  },
  "leg_press_machine": {
    "img": "images/0760-7zdxRTl.jpg",
    "gif": "videos/0760-7zdxRTl.gif"
  },
  "ex_leg_press_horizontal_machine": {
    "img": "images/2611-9KU9TYF.jpg",
    "gif": "videos/2611-9KU9TYF.gif"
  },
  "hanging_leg_raise": {
    "img": "images/0472-I3tsCnC.jpg",
    "gif": "videos/0472-I3tsCnC.gif"
  },
  "ex_low_cable_fly_crossovers": {
    "img": "images/0179-FVmZVhk.jpg",
    "gif": "videos/0179-FVmZVhk.gif"
  },
  "suspension_row": {
    "img": "images/0499-bZGHsAZ.jpg",
    "gif": "videos/0499-bZGHsAZ.gif"
  },
  "ex_lunge": {
    "img": "images/3582-PM1PZjg.jpg",
    "gif": "videos/3582-PM1PZjg.gif"
  },
  "ex_lunge_barbell": {
    "img": "images/0054-t8iSghb.jpg",
    "gif": "videos/0054-t8iSghb.gif"
  },
  "ex_lunge_dumbbell": {
    "img": "images/0336-RRWFUcw.jpg",
    "gif": "videos/0336-RRWFUcw.gif"
  },
  "ex_lying_knee_raise": {
    "img": "images/2312-AQIhRjM.jpg",
    "gif": "videos/2312-AQIhRjM.gif"
  },
  "lying_leg_curl_machine": {
    "img": "images/0586-17lJ1kr.jpg",
    "gif": "videos/0586-17lJ1kr.gif"
  },
  "ex_lying_leg_raise": {
    "img": "images/0620-WhuFnR7.jpg",
    "gif": "videos/0620-WhuFnR7.gif"
  },
  "ex_lying_neck_curls": {
    "img": "images/1769-gscGLOU.jpg",
    "gif": "videos/1769-gscGLOU.gif"
  },
  "neck_curl_weighted": {
    "img": "images/1403-x2chWLO.jpg",
    "gif": "videos/1403-x2chWLO.gif"
  },
  "ex_lying_neck_extension": {
    "img": "images/1403-x2chWLO.jpg",
    "gif": "videos/1403-x2chWLO.gif"
  },
  "ex_lying_neck_extension_weighted": {
    "img": "images/0835-8urJS9b.jpg",
    "gif": "videos/0835-8urJS9b.gif"
  },
  "ex_meadows_rows_barbell": {
    "img": "images/0027-eZyBC3j.jpg",
    "gif": "videos/0027-eZyBC3j.gif"
  },
  "ex_mountain_climber": {
    "img": "images/0630-RJgzwny.jpg",
    "gif": "videos/0630-RJgzwny.gif"
  },
  "ex_muscle_up": {
    "img": "images/0631-yJUHKTn.jpg",
    "gif": "videos/0631-yJUHKTn.gif"
  },
  "ex_negative_pull_up": {
    "img": "images/0652-lBDjFxJ.jpg",
    "gif": "videos/0652-lBDjFxJ.gif"
  },
  "ex_nordic_hamstrings_curls": {
    "img": "images/1511-99rWm7w.jpg",
    "gif": "videos/1511-99rWm7w.gif"
  },
  "ex_oblique_crunch": {
    "img": "images/0635-QUDd8WS.jpg",
    "gif": "videos/0635-QUDd8WS.gif"
  },
  "ex_one_arm_push_up": {
    "img": "images/0725-MUic5zN.jpg",
    "gif": "videos/0725-MUic5zN.gif"
  },
  "ex_overhead_curl_cable": {
    "img": "images/1636-wDUqY2u.jpg",
    "gif": "videos/1636-wDUqY2u.gif"
  },
  "ex_overhead_dumbbell_lunge": {
    "img": "images/0336-RRWFUcw.jpg",
    "gif": "videos/0336-RRWFUcw.gif"
  },
  "ex_overhead_plate_raise": {
    "img": "images/0834-e4aFmFY.jpg",
    "gif": "videos/0834-e4aFmFY.gif"
  },
  "overhead_press_barbell": {
    "img": "images/0091-kTbSH9h.jpg",
    "gif": "videos/0091-kTbSH9h.gif"
  },
  "ex_overhead_press_dumbbell": {
    "img": "images/0426-A6wtbuL.jpg",
    "gif": "videos/0426-A6wtbuL.gif"
  },
  "ex_overhead_press_smith_machine": {
    "img": "images/0774-jjUPrze.jpg",
    "gif": "videos/0774-jjUPrze.gif"
  },
  "ex_overhead_squat": {
    "img": "images/0069-gfk9kD4.jpg",
    "gif": "videos/0069-gfk9kD4.gif"
  },
  "overhead_triceps_cable": {
    "img": "images/1724-NN8nSNT.jpg",
    "gif": "videos/1724-NN8nSNT.gif"
  },
  "ex_partial_glute_bridge_barbell": {
    "img": "images/1409-qKBpF7I.jpg",
    "gif": "videos/1409-qKBpF7I.gif"
  },
  "ex_pause_squat_barbell": {
    "img": "images/0026-W9pFVv1.jpg",
    "gif": "videos/0026-W9pFVv1.gif"
  },
  "ex_pendlay_row_barbell": {
    "img": "images/3017-r0z6xzQ.jpg",
    "gif": "videos/3017-r0z6xzQ.gif"
  },
  "ex_pendulum_squat_machine": {
    "img": "images/0770-jFtipLl.jpg",
    "gif": "videos/0770-jFtipLl.gif"
  },
  "ex_pike_pushup": {
    "img": "images/3662-XPUDTt7.jpg",
    "gif": "videos/3662-XPUDTt7.gif"
  },
  "ex_pinwheel_curl_dumbbell": {
    "img": "images/0294-NbVPDMW.jpg",
    "gif": "videos/0294-NbVPDMW.gif"
  },
  "ex_pistol_squat": {
    "img": "images/0544-5bpPTHv.jpg",
    "gif": "videos/0544-5bpPTHv.gif"
  },
  "plank": {
    "img": "images/0464-CosupLu.jpg",
    "gif": "videos/0464-CosupLu.gif"
  },
  "ex_plank_pushup": {
    "img": "images/0664-KhHJ338.jpg",
    "gif": "videos/0664-KhHJ338.gif"
  },
  "ex_plate_curl": {
    "img": "images/0853-M5Y7GPg.jpg",
    "gif": "videos/0853-M5Y7GPg.gif"
  },
  "ex_plate_front_raise": {
    "img": "images/0834-e4aFmFY.jpg",
    "gif": "videos/0834-e4aFmFY.gif"
  },
  "ex_plate_press": {
    "img": "images/0856-I1OBLnn.jpg",
    "gif": "videos/0856-I1OBLnn.gif"
  },
  "ex_plate_squeeze_svend_press": {
    "img": "images/0856-I1OBLnn.jpg",
    "gif": "videos/0856-I1OBLnn.gif"
  },
  "ex_power_clean": {
    "img": "images/0648-SiWCcTN.jpg",
    "gif": "videos/0648-SiWCcTN.gif"
  },
  "ex_power_snatch": {
    "img": "images/0648-SiWCcTN.jpg",
    "gif": "videos/0648-SiWCcTN.gif"
  },
  "preacher_curl_barbell": {
    "img": "images/0070-qOgPVf6.jpg",
    "gif": "videos/0070-qOgPVf6.gif"
  },
  "ex_preacher_curl_dumbbell": {
    "img": "images/0372-jivWf8n.jpg",
    "gif": "videos/0372-jivWf8n.gif"
  },
  "ex_preacher_curl_machine": {
    "img": "images/0592-b6hQYMb.jpg",
    "gif": "videos/0592-b6hQYMb.gif"
  },
  "ex_press_under": {
    "img": "images/0025-EIeI8Vf.jpg",
    "gif": "videos/0025-EIeI8Vf.gif"
  },
  "pull_up": {
    "img": "images/0652-lBDjFxJ.jpg",
    "gif": "videos/0652-lBDjFxJ.gif"
  },
  "ex_pull_up_assisted": {
    "img": "images/0017-kiJ4Z2K.jpg",
    "gif": "videos/0017-kiJ4Z2K.gif"
  },
  "ex_pull_up_band": {
    "img": "images/0970-r1XNRYB.jpg",
    "gif": "videos/0970-r1XNRYB.gif"
  },
  "ex_pull_up_weighted": {
    "img": "images/0841-HMzLjXx.jpg",
    "gif": "videos/0841-HMzLjXx.gif"
  },
  "ex_pullover_dumbbell": {
    "img": "images/0375-9XjtHvS.jpg",
    "gif": "videos/0375-9XjtHvS.gif"
  },
  "ex_pullover_machine": {
    "img": "images/2285-4U7iLb5.jpg",
    "gif": "videos/2285-4U7iLb5.gif"
  },
  "ex_push_press": {
    "img": "images/1700-FS63wTN.jpg",
    "gif": "videos/1700-FS63wTN.gif"
  },
  "push_up": {
    "img": "images/0662-I4hDWkc.jpg",
    "gif": "videos/0662-I4hDWkc.gif"
  },
  "ex_push_up_close_grip": {
    "img": "images/0259-x6KpKpq.jpg",
    "gif": "videos/0259-x6KpKpq.gif"
  },
  "ex_push_up_weighted": {
    "img": "images/1310-PSlvNMs.jpg",
    "gif": "videos/1310-PSlvNMs.gif"
  },
  "ex_rack_pull": {
    "img": "images/0074-za9Ni4z.jpg",
    "gif": "videos/0074-za9Ni4z.gif"
  },
  "ex_rear_delt_reverse_fly_cable": {
    "img": "images/0240-PQcUlDi.jpg",
    "gif": "videos/0240-PQcUlDi.gif"
  },
  "rear_delt_fly_dumbbell": {
    "img": "images/0378-8DiFDVA.jpg",
    "gif": "videos/0378-8DiFDVA.gif"
  },
  "ex_rear_delt_reverse_fly_machine": {
    "img": "images/0602-myfUsKf.jpg",
    "gif": "videos/0602-myfUsKf.gif"
  },
  "ex_recumbent_bike": {
    "img": "images/0798-a8VDgLw.jpg",
    "gif": "videos/0798-a8VDgLw.gif"
  },
  "ex_renegade_row_dumbbell": {
    "img": "images/0293-BJ0Hz5L.jpg",
    "gif": "videos/0293-BJ0Hz5L.gif"
  },
  "ex_reverse_crunch": {
    "img": "images/0872-nCU1Ekp.jpg",
    "gif": "videos/0872-nCU1Ekp.gif"
  },
  "ex_reverse_curl_barbell": {
    "img": "images/0080-xNrS20v.jpg",
    "gif": "videos/0080-xNrS20v.gif"
  },
  "ex_reverse_curl_cable": {
    "img": "images/0206-eOG0r6v.jpg",
    "gif": "videos/0206-eOG0r6v.gif"
  },
  "ex_reverse_curl_dumbbell": {
    "img": "images/0429-0IgNjSM.jpg",
    "gif": "videos/0429-0IgNjSM.gif"
  },
  "ex_reverse_fly_single_arm_cable": {
    "img": "images/1413-gVlnLIJ.jpg",
    "gif": "videos/1413-gVlnLIJ.gif"
  },
  "ex_reverse_grip_concentration_curl": {
    "img": "images/0297-gvsWLQw.jpg",
    "gif": "videos/0297-gvsWLQw.gif"
  },
  "ex_reverse_grip_lat_pulldown_cable": {
    "img": "images/0245-xBYcQHj.jpg",
    "gif": "videos/0245-xBYcQHj.gif"
  },
  "ex_reverse_grip_triceps_pushdown": {
    "img": "images/0207-VjYliFZ.jpg",
    "gif": "videos/0207-VjYliFZ.gif"
  },
  "ex_reverse_hyperextension": {
    "img": "images/0593-Krmb3cB.jpg",
    "gif": "videos/0593-Krmb3cB.gif"
  },
  "ex_reverse_lunge": {
    "img": "images/3582-PM1PZjg.jpg",
    "gif": "videos/3582-PM1PZjg.gif"
  },
  "ex_reverse_lunge_barbell": {
    "img": "images/0054-t8iSghb.jpg",
    "gif": "videos/0054-t8iSghb.gif"
  },
  "ex_reverse_lunge_dumbbell": {
    "img": "images/0336-RRWFUcw.jpg",
    "gif": "videos/0336-RRWFUcw.gif"
  },
  "ex_reverse_plank": {
    "img": "images/3663-tFToB7l.jpg",
    "gif": "videos/3663-tFToB7l.gif"
  },
  "ex_reverse_wrist_curl_dumbbell": {
    "img": "images/0385-BLCvwr2.jpg",
    "gif": "videos/0385-BLCvwr2.gif"
  },
  "ex_ring_dips": {
    "img": "images/0677-ezTvXcr.jpg",
    "gif": "videos/0677-ezTvXcr.gif"
  },
  "ex_ring_pull_up": {
    "img": "images/0652-lBDjFxJ.jpg",
    "gif": "videos/0652-lBDjFxJ.gif"
  },
  "ex_ring_push_up": {
    "img": "images/0662-I4hDWkc.jpg",
    "gif": "videos/0662-I4hDWkc.gif"
  },
  "romanian_deadlift_barbell": {
    "img": "images/0085-wQ2c4XD.jpg",
    "gif": "videos/0085-wQ2c4XD.gif"
  },
  "romanian_deadlift_dumbbell": {
    "img": "images/1459-rR0LJzx.jpg",
    "gif": "videos/1459-rR0LJzx.gif"
  },
  "ex_romanian_deadlift_smith_machine": {
    "img": "images/0752-UfePqpx.jpg",
    "gif": "videos/0752-UfePqpx.gif"
  },
  "ex_rope_cable_curl": {
    "img": "images/0165-HPlPoQA.jpg",
    "gif": "videos/0165-HPlPoQA.gif"
  },
  "ex_rope_straight_arm_pulldown": {
    "img": "images/0237-DT14T9T.jpg",
    "gif": "videos/0237-DT14T9T.gif"
  },
  "rowing_machine": {
    "img": "images/0581-nZZZy9m.jpg",
    "gif": "videos/0581-nZZZy9m.gif"
  },
  "ex_running": {
    "img": "images/0685-oLrKqDH.jpg",
    "gif": "videos/0685-oLrKqDH.gif"
  },
  "ex_russian_twist_bodyweight": {
    "img": "images/0687-XVDdcoj.jpg",
    "gif": "videos/0687-XVDdcoj.gif"
  },
  "russian_twist": {
    "img": "images/0687-XVDdcoj.jpg",
    "gif": "videos/0687-XVDdcoj.gif"
  },
  "ex_scapular_pull_ups": {
    "img": "images/0688-uTBt1HV.jpg",
    "gif": "videos/0688-uTBt1HV.gif"
  },
  "ex_seal_row_barbell": {
    "img": "images/0027-eZyBC3j.jpg",
    "gif": "videos/0027-eZyBC3j.gif"
  },
  "ex_seal_row_dumbbell": {
    "img": "images/0293-BJ0Hz5L.jpg",
    "gif": "videos/0293-BJ0Hz5L.gif"
  },
  "ex_seated_cable_row_bar_grip": {
    "img": "images/0213-pwt0pnM.jpg",
    "gif": "videos/0213-pwt0pnM.gif"
  },
  "ex_seated_cable_row_bar_wide_grip": {
    "img": "images/0160-veXwo0D.jpg",
    "gif": "videos/0160-veXwo0D.gif"
  },
  "seated_cable_row": {
    "img": "images/0861-fUBheHs.jpg",
    "gif": "videos/0861-fUBheHs.gif"
  },
  "ex_seated_calf_raise": {
    "img": "images/0594-bOOdeyc.jpg",
    "gif": "videos/0594-bOOdeyc.gif"
  },
  "ex_seated_chest_flys_cable": {
    "img": "images/2144-nIR4Rwl.jpg",
    "gif": "videos/2144-nIR4Rwl.gif"
  },
  "ex_seated_dip_machine": {
    "img": "images/1451-BRImeP8.jpg",
    "gif": "videos/1451-BRImeP8.gif"
  },
  "ex_seated_incline_curl_dumbbell": {
    "img": "images/0318-ae9UoXQ.jpg",
    "gif": "videos/0318-ae9UoXQ.gif"
  },
  "ex_seated_incline_hammer_curl_dumbbell": {
    "img": "images/0320-ByX0WxV.jpg",
    "gif": "videos/0320-ByX0WxV.gif"
  },
  "ex_seated_lateral_raise_dumbbell": {
    "img": "images/0396-hxyTtWj.jpg",
    "gif": "videos/0396-hxyTtWj.gif"
  },
  "ex_seated_leg_curl_machine": {
    "img": "images/0599-Zg3XY7P.jpg",
    "gif": "videos/0599-Zg3XY7P.gif"
  },
  "ex_seated_overhead_press_barbell": {
    "img": "images/0091-kTbSH9h.jpg",
    "gif": "videos/0091-kTbSH9h.gif"
  },
  "ex_seated_overhead_press_dumbbell": {
    "img": "images/0290-3d7wHyd.jpg",
    "gif": "videos/0290-3d7wHyd.gif"
  },
  "ex_seated_palms_up_wrist_curl": {
    "img": "images/1412-SJAA2IQ.jpg",
    "gif": "videos/1412-SJAA2IQ.gif"
  },
  "ex_seated_row_machine": {
    "img": "images/1350-7I6LNUG.jpg",
    "gif": "videos/1350-7I6LNUG.gif"
  },
  "ex_seated_shoulder_press_machine": {
    "img": "images/0765-xUwnBMT.jpg",
    "gif": "videos/0765-xUwnBMT.gif"
  },
  "ex_seated_triceps_press": {
    "img": "images/2188-kont8Ut.jpg",
    "gif": "videos/2188-kont8Ut.gif"
  },
  "wrist_curl_barbell": {
    "img": "images/1412-SJAA2IQ.jpg",
    "gif": "videos/1412-SJAA2IQ.gif"
  },
  "ex_seated_wrist_extension_barbell": {
    "img": "images/0126-82LxxkW.jpg",
    "gif": "videos/0126-82LxxkW.gif"
  },
  "shoulder_press_dumbbell": {
    "img": "images/0405-znQUdHY.jpg",
    "gif": "videos/0405-znQUdHY.gif"
  },
  "ex_shoulder_press_machine_plates": {
    "img": "images/0603-67n3r98.jpg",
    "gif": "videos/0603-67n3r98.gif"
  },
  "ex_shoulder_taps": {
    "img": "images/1763-YtgD7Xq.jpg",
    "gif": "videos/1763-YtgD7Xq.gif"
  },
  "shrug_barbell": {
    "img": "images/0095-dG7tG5y.jpg",
    "gif": "videos/0095-dG7tG5y.gif"
  },
  "ex_shrug_cable": {
    "img": "images/0220-Eg98Ft9.jpg",
    "gif": "videos/0220-Eg98Ft9.gif"
  },
  "ex_shrug_dumbbell": {
    "img": "images/0406-NJzBsGJ.jpg",
    "gif": "videos/0406-NJzBsGJ.gif"
  },
  "ex_shrug_machine": {
    "img": "images/0604-ZZKbeMw.jpg",
    "gif": "videos/0604-ZZKbeMw.gif"
  },
  "ex_shrug_smith_machine": {
    "img": "images/0767-OUQ0ZyW.jpg",
    "gif": "videos/0767-OUQ0ZyW.gif"
  },
  "ex_side_bend": {
    "img": "images/0002-Hy9D21L.jpg",
    "gif": "videos/0002-Hy9D21L.gif"
  },
  "ex_side_bend_dumbbell": {
    "img": "images/0407-IpONWYv.jpg",
    "gif": "videos/0407-IpONWYv.gif"
  },
  "ex_side_plank": {
    "img": "images/0664-KhHJ338.jpg",
    "gif": "videos/0664-KhHJ338.gif"
  },
  "ex_single_arm_cable_crossover": {
    "img": "images/1260-KHGNa16.jpg",
    "gif": "videos/1260-KHGNa16.gif"
  },
  "ex_single_arm_cable_row": {
    "img": "images/0189-EIsE3u8.jpg",
    "gif": "videos/0189-EIsE3u8.gif"
  },
  "ex_single_arm_curl_cable": {
    "img": "images/0190-YTur5nR.jpg",
    "gif": "videos/0190-YTur5nR.gif"
  },
  "ex_single_arm_landmine_press_barbell": {
    "img": "images/0065-vtusOWT.jpg",
    "gif": "videos/0065-vtusOWT.gif"
  },
  "ex_single_arm_lat_pulldown": {
    "img": "images/3563-U5INZY6.jpg",
    "gif": "videos/3563-U5INZY6.gif"
  },
  "ex_single_arm_lateral_raise_cable": {
    "img": "images/0192-wEulIzp.jpg",
    "gif": "videos/0192-wEulIzp.gif"
  },
  "ex_single_arm_tricep_extension_dumbbell": {
    "img": "images/0362-nAuHPcD.jpg",
    "gif": "videos/0362-nAuHPcD.gif"
  },
  "ex_single_arm_triceps_pushdown_cable": {
    "img": "images/1723-qRZ5S1N.jpg",
    "gif": "videos/1723-qRZ5S1N.gif"
  },
  "ex_single_leg_extensions": {
    "img": "images/0585-my33uHU.jpg",
    "gif": "videos/0585-my33uHU.gif"
  },
  "ex_single_leg_glute_bridge": {
    "img": "images/3645-rmEukuS.jpg",
    "gif": "videos/3645-rmEukuS.gif"
  },
  "ex_single_leg_hip_thrust": {
    "img": "images/1476-C31LMnP.jpg",
    "gif": "videos/1476-C31LMnP.gif"
  },
  "ex_single_leg_hip_thrust_dumbbell": {
    "img": "images/1757-gKozT8X.jpg",
    "gif": "videos/1757-gKozT8X.gif"
  },
  "ex_single_leg_press_machine": {
    "img": "images/2611-9KU9TYF.jpg",
    "gif": "videos/2611-9KU9TYF.gif"
  },
  "ex_single_leg_romanian_deadlift_barbell": {
    "img": "images/1756-gEyURal.jpg",
    "gif": "videos/1756-gEyURal.gif"
  },
  "ex_single_leg_romanian_deadlift_dumbbell": {
    "img": "images/1757-gKozT8X.jpg",
    "gif": "videos/1757-gKozT8X.gif"
  },
  "ex_single_leg_standing_calf_raise": {
    "img": "images/1387-0jp9Rlz.jpg",
    "gif": "videos/1387-0jp9Rlz.gif"
  },
  "ex_single_leg_standing_calf_raise_barbell": {
    "img": "images/0108-rGwhJ5o.jpg",
    "gif": "videos/0108-rGwhJ5o.gif"
  },
  "ex_single_leg_standing_calf_raise_dumbbell": {
    "img": "images/0409-1kB3Wmk.jpg",
    "gif": "videos/0409-1kB3Wmk.gif"
  },
  "ex_single_leg_standing_calf_raise_machine": {
    "img": "images/1384-AxFoqAD.jpg",
    "gif": "videos/1384-AxFoqAD.gif"
  },
  "ex_sissy_squat_weighted": {
    "img": "images/0851-0lQnxMZ.jpg",
    "gif": "videos/0851-0lQnxMZ.gif"
  },
  "ex_sit_up": {
    "img": "images/1758-aumB2IV.jpg",
    "gif": "videos/1758-aumB2IV.gif"
  },
  "ex_sit_up_weighted": {
    "img": "images/3670-EZeDVzO.jpg",
    "gif": "videos/3670-EZeDVzO.gif"
  },
  "ex_ski_erg": {
    "img": "images/2142-vpQaQkH.jpg",
    "gif": "videos/2142-vpQaQkH.gif"
  },
  "skullcrusher_barbell": {
    "img": "images/0060-h8LFzo9.jpg",
    "gif": "videos/0060-h8LFzo9.gif"
  },
  "ex_skullcrusher_dumbbell": {
    "img": "images/0333-W6PxUkg.jpg",
    "gif": "videos/0333-W6PxUkg.gif"
  },
  "ex_sled_pull": {
    "img": "images/0650-UQr48Oi.jpg",
    "gif": "videos/0650-UQr48Oi.gif"
  },
  "ex_snatch": {
    "img": "images/0776-dG5Smob.jpg",
    "gif": "videos/0776-dG5Smob.gif"
  },
  "ex_spider_curl_barbell": {
    "img": "images/0454-Ye5Qxb0.jpg",
    "gif": "videos/0454-Ye5Qxb0.gif"
  },
  "spider_curl_dumbbell": {
    "img": "images/1675-6sMAmNv.jpg",
    "gif": "videos/1675-6sMAmNv.gif"
  },
  "spinning_bike": {
    "img": "images/0798-a8VDgLw.jpg",
    "gif": "videos/0798-a8VDgLw.gif"
  },
  "ex_split_jerk": {
    "img": "images/0786-IMRsOCn.jpg",
    "gif": "videos/0786-IMRsOCn.gif"
  },
  "ex_split_squat_dumbbell": {
    "img": "images/0410-qx4fgX7.jpg",
    "gif": "videos/0410-qx4fgX7.gif"
  },
  "ex_sprints": {
    "img": "images/0858-Qoujh3Q.jpg",
    "gif": "videos/0858-Qoujh3Q.gif"
  },
  "ex_squat_band": {
    "img": "images/1004-TUZLh71.jpg",
    "gif": "videos/1004-TUZLh71.gif"
  },
  "squat_barbell": {
    "img": "images/0043-qXTaZnJ.jpg",
    "gif": "videos/0043-qXTaZnJ.gif"
  },
  "bodyweight_squat": {
    "img": "images/3543-wfotm7S.jpg",
    "gif": "videos/3543-wfotm7S.gif"
  },
  "ex_squat_dumbbell": {
    "img": "images/0413-HsvHqgf.jpg",
    "gif": "videos/0413-HsvHqgf.gif"
  },
  "ex_squat_machine": {
    "img": "images/0770-jFtipLl.jpg",
    "gif": "videos/0770-jFtipLl.gif"
  },
  "ex_squat_smith_machine": {
    "img": "images/0770-jFtipLl.jpg",
    "gif": "videos/0770-jFtipLl.gif"
  },
  "ex_squat_suspension": {
    "img": "images/0809-QpXqiq8.jpg",
    "gif": "videos/0809-QpXqiq8.gif"
  },
  "ex_squat_row": {
    "img": "images/1003-w1NOByi.jpg",
    "gif": "videos/1003-w1NOByi.gif"
  },
  "ex_standing_cable_glute_kickbacks": {
    "img": "images/0860-HEJ6DIX.jpg",
    "gif": "videos/0860-HEJ6DIX.gif"
  },
  "standing_calf_raise": {
    "img": "images/0605-ykUOVze.jpg",
    "gif": "videos/0605-ykUOVze.gif"
  },
  "ex_standing_calf_raise_barbell": {
    "img": "images/1372-8ozhUIZ.jpg",
    "gif": "videos/1372-8ozhUIZ.gif"
  },
  "ex_standing_calf_raise_dumbbell": {
    "img": "images/0417-dPmaUaU.jpg",
    "gif": "videos/0417-dPmaUaU.gif"
  },
  "ex_standing_calf_raise_machine": {
    "img": "images/0605-ykUOVze.jpg",
    "gif": "videos/0605-ykUOVze.gif"
  },
  "ex_standing_calf_raise_smith": {
    "img": "images/0605-ykUOVze.jpg",
    "gif": "videos/0605-ykUOVze.gif"
  },
  "ex_standing_leg_curls": {
    "img": "images/0795-C5jncD2.jpg",
    "gif": "videos/0795-C5jncD2.gif"
  },
  "ex_standing_military_press_barbell": {
    "img": "images/1456-wdRZISl.jpg",
    "gif": "videos/1456-wdRZISl.gif"
  },
  "ex_standing_y_raise_cable": {
    "img": "images/1375-yl2IYyy.jpg",
    "gif": "videos/1375-yl2IYyy.gif"
  },
  "ex_step_up": {
    "img": "images/1008-d5bTEPV.jpg",
    "gif": "videos/1008-d5bTEPV.gif"
  },
  "ex_sternum_pull_up_gironda": {
    "img": "images/0466-IL0JUxR.jpg",
    "gif": "videos/0466-IL0JUxR.gif"
  },
  "straight_arm_pulldown": {
    "img": "images/0238-x69MAlq.jpg",
    "gif": "videos/0238-x69MAlq.gif"
  },
  "ex_straight_leg_deadlift": {
    "img": "images/0116-hrVQWvE.jpg",
    "gif": "videos/0116-hrVQWvE.gif"
  },
  "ex_suitcase_carry_dumbbell": {
    "img": "images/3548-mWBtgmb.jpg",
    "gif": "videos/3548-mWBtgmb.gif"
  },
  "ex_sumo_deadlift": {
    "img": "images/0117-KgI0tqW.jpg",
    "gif": "videos/0117-KgI0tqW.gif"
  },
  "ex_sumo_squat": {
    "img": "images/3142-dzz6BiV.jpg",
    "gif": "videos/3142-dzz6BiV.gif"
  },
  "ex_sumo_squat_barbell": {
    "img": "images/0026-W9pFVv1.jpg",
    "gif": "videos/0026-W9pFVv1.gif"
  },
  "ex_sumo_squat_dumbbell": {
    "img": "images/0413-HsvHqgf.jpg",
    "gif": "videos/0413-HsvHqgf.gif"
  },
  "sumo_squat_kettlebell": {
    "img": "images/0533-DB0n8AG.jpg",
    "gif": "videos/0533-DB0n8AG.gif"
  },
  "ex_superman": {
    "img": "images/0803-4GqRrAk.jpg",
    "gif": "videos/0803-4GqRrAk.gif"
  },
  "ex_t_bar_row": {
    "img": "images/0248-R5swFnc.jpg",
    "gif": "videos/0248-R5swFnc.gif"
  },
  "ex_thruster_barbell": {
    "img": "images/3305-f7Y9eDZ.jpg",
    "gif": "videos/3305-f7Y9eDZ.gif"
  },
  "ex_thruster_kettlebell": {
    "img": "images/0550-yWxMvB5.jpg",
    "gif": "videos/0550-yWxMvB5.gif"
  },
  "ex_toe_touch": {
    "img": "images/3212-BbfB8Gb.jpg",
    "gif": "videos/3212-BbfB8Gb.gif"
  },
  "treadmill_run": {
    "img": "images/0685-oLrKqDH.jpg",
    "gif": "videos/0685-oLrKqDH.gif"
  },
  "triceps_dip": {
    "img": "images/0814-X6C6i5Y.jpg",
    "gif": "videos/0814-X6C6i5Y.gif"
  },
  "ex_triceps_dip_assisted": {
    "img": "images/0019-J60bN17.jpg",
    "gif": "videos/0019-J60bN17.gif"
  },
  "ex_triceps_dip_weighted": {
    "img": "images/0814-X6C6i5Y.jpg",
    "gif": "videos/0814-X6C6i5Y.gif"
  },
  "ex_triceps_extension_barbell": {
    "img": "images/0061-iZop9xO.jpg",
    "gif": "videos/0061-iZop9xO.gif"
  },
  "ex_triceps_extension_cable": {
    "img": "images/0149-Gchi5Tr.jpg",
    "gif": "videos/0149-Gchi5Tr.gif"
  },
  "ex_triceps_extension_dumbbell": {
    "img": "images/0306-OTgkHwR.jpg",
    "gif": "videos/0306-OTgkHwR.gif"
  },
  "ex_triceps_extension_machine": {
    "img": "images/0607-Ser9eQp.jpg",
    "gif": "videos/0607-Ser9eQp.gif"
  },
  "ex_triceps_extension_suspension": {
    "img": "images/1771-s0HKO2I.jpg",
    "gif": "videos/1771-s0HKO2I.gif"
  },
  "ex_triceps_kickback_cable": {
    "img": "images/0860-HEJ6DIX.jpg",
    "gif": "videos/0860-HEJ6DIX.gif"
  },
  "triceps_kickback_dumbbell": {
    "img": "images/0333-W6PxUkg.jpg",
    "gif": "videos/0333-W6PxUkg.gif"
  },
  "ex_triceps_pressdown": {
    "img": "images/0241-gAwDzB3.jpg",
    "gif": "videos/0241-gAwDzB3.gif"
  },
  "triceps_pushdown_bar": {
    "img": "images/0201-3ZflifB.jpg",
    "gif": "videos/0201-3ZflifB.gif"
  },
  "triceps_rope_pushdown": {
    "img": "images/0200-dU605di.jpg",
    "gif": "videos/0200-dU605di.gif"
  },
  "upright_row_barbell": {
    "img": "images/0120-UDlhcO8.jpg",
    "gif": "videos/0120-UDlhcO8.gif"
  },
  "ex_upright_row_cable": {
    "img": "images/0246-cALKspW.jpg",
    "gif": "videos/0246-cALKspW.gif"
  },
  "ex_upright_row_dumbbell": {
    "img": "images/0437-ainizkb.jpg",
    "gif": "videos/0437-ainizkb.gif"
  },
  "ex_v_up": {
    "img": "images/0137-U6G2gk9.jpg",
    "gif": "videos/0137-U6G2gk9.gif"
  },
  "ex_waiter_curl_dumbbell": {
    "img": "images/5201-KOpzGBL.jpg",
    "gif": "videos/5201-KOpzGBL.gif"
  },
  "ex_walking": {
    "img": "images/1460-IZVHb27.jpg",
    "gif": "videos/1460-IZVHb27.gif"
  },
  "ex_walking_lunge": {
    "img": "images/1460-IZVHb27.jpg",
    "gif": "videos/1460-IZVHb27.gif"
  },
  "walking_lunge_dumbbell": {
    "img": "images/0336-RRWFUcw.jpg",
    "gif": "videos/0336-RRWFUcw.gif"
  },
  "ex_walking_lunge_sandbag": {
    "img": "images/1460-IZVHb27.jpg",
    "gif": "videos/1460-IZVHb27.gif"
  },
  "ex_wall_ball": {
    "img": "images/0271-MCUhf1F.jpg",
    "gif": "videos/0271-MCUhf1F.gif"
  },
  "ex_wall_sit": {
    "img": "images/0624-sVQCCeG.jpg",
    "gif": "videos/0624-sVQCCeG.gif"
  },
  "ex_warm_up": {
    "img": "images/0137-U6G2gk9.jpg",
    "gif": "videos/0137-U6G2gk9.gif"
  },
  "ex_wide_pull_up": {
    "img": "images/1429-Qqi7bko.jpg",
    "gif": "videos/1429-Qqi7bko.gif"
  },
  "ex_wide_elbow_triceps_press_dumbbell": {
    "img": "images/0338-eOCOwIR.jpg",
    "gif": "videos/0338-eOCOwIR.gif"
  },
  "ex_wrist_roller": {
    "img": "images/0859-bd5b860.jpg",
    "gif": "videos/0859-bd5b860.gif"
  },
  "ex_yoga": {
    "img": "images/1494-bWlZvXh.jpg",
    "gif": "videos/1494-bWlZvXh.gif"
  },
  "ex_zercher_squat": {
    "img": "images/0127-LSTChY9.jpg",
    "gif": "videos/0127-LSTChY9.gif"
  },
  "ex_zottman_curl_dumbbell": {
    "img": "images/0439-kXaIn5A.jpg",
    "gif": "videos/0439-kXaIn5A.gif"
  },
  "ex_stair_machine_floors": {
    "img": "images/2311-j9Q5crt.jpg",
    "gif": "videos/2311-j9Q5crt.gif"
  },
  "ex_stair_machine_steps": {
    "img": "images/2311-j9Q5crt.jpg",
    "gif": "videos/2311-j9Q5crt.gif"
  },
  "ex_glute_kickback_machine": {
    "img": "images/0860-HEJ6DIX.jpg",
    "gif": "videos/0860-HEJ6DIX.gif"
  },
  "ex_rear_kick_machine": {
    "img": "images/0860-HEJ6DIX.jpg",
    "gif": "videos/0860-HEJ6DIX.gif"
  },
  "ex_sled_push": {
    "img": "images/1425-WWD6FzI.jpg",
    "gif": "videos/1425-WWD6FzI.gif"
  },
  "ex_torso_rotation": {
    "img": "images/0014-r7cT9YD.jpg",
    "gif": "videos/0014-r7cT9YD.gif"
  },
  "ex_toes_to_bar": {
    "img": "images/0472-I3tsCnC.jpg",
    "gif": "videos/0472-I3tsCnC.gif"
  },
  "ex_fire_hydrants": {
    "img": "images/0597-CHpahtl.jpg",
    "gif": "videos/0597-CHpahtl.gif"
  },
  "ex_clamshell": {
    "img": "images/3667-c8f5cSY.jpg",
    "gif": "videos/3667-c8f5cSY.gif"
  },
  "ex_stretching": {
    "img": "images/1512-qBcKorM.jpg",
    "gif": "videos/1512-qBcKorM.gif"
  }
}

/**
 * Public-domain start/end photo pairs used only for exercises without a video or GIF match.
 */
export const EXERCISE_PHOTO_FALLBACK_MAP: Record<string, string> = {
  ex_skating: "Skating",
}

const failedUrls = new Set<string>()
const preloadedUrls = new Set<string>()

export type ExerciseMediaSet =
  | {
      kind: 'video'
      video: string
      poster: string
      surface: 'dark' | 'slate' | 'light'
      bgHex: string
      showCreditPill: boolean
      attribution: string
      attributionUrl: string
      thumb: string
      thumbFallback: string
      gifFallback?: string
    }
  | {
      kind: 'gif'
      thumb: string
      thumbFallback: string
      gif: string
      gifFallback: string
      isHighFps?: boolean
      attribution: string
      attributionUrl: string
    }
  | {
      kind: 'frames'
      frames: [string, string]
      fallbackFrames: [string, string]
    }

function resolveVideoMeta(entry: ExerciseVideoEntry) {
  if (entry.src === 'mf') {
    return {
      video: `${MF_CDN}/${entry.slug}/${entry.slug}.mp4`,
      poster: `${MF_CDN}/${entry.slug}/${entry.slug}-poster.webp`,
      surface: 'dark' as const,
      bgHex: '#0c0f10',
      showCreditPill: true,
      attribution: 'MuscleFrames · CC BY 4.0',
      attributionUrl: 'https://github.com/JakhongirIzzatullaev/muscleframes',
    }
  }
  if (entry.src === 'sr') {
    return {
      video: `${SR_CDN}/videos/${entry.slug}.mp4`,
      poster: `${SR_CDN}/posters/${entry.slug}.jpg`,
      surface: 'slate' as const,
      bgHex: '#0e141d',
      showCreditPill: false,
      attribution: 'SportsReflector · CC BY 4.0',
      attributionUrl: 'https://sportsreflector.com/animations',
    }
  }
  return {
    video: `${OEA_CDN}/${entry.slug}.mp4`,
    poster: `${OEA_CDN}/${entry.slug}.jpg`,
    surface: 'light' as const,
    bgHex: '#e9eae6',
    showCreditPill: false,
    attribution: 'Open Exercise Animations',
    attributionUrl: 'https://github.com/alejacre/open-exercise-animations',
  }
}

export function getExerciseMedia(exercise: Pick<ExerciseDef, 'id' | 'custom'>): ExerciseMediaSet | null {
  if (exercise.custom) return null
  const anim = EXERCISE_ANIM_MAP[exercise.id]
  const vidEntry = EXERCISE_VIDEO_MAP[exercise.id]
  if (vidEntry) {
    const meta = resolveVideoMeta(vidEntry)
    return {
      kind: 'video',
      ...meta,
      thumb: anim ? `${GV_PRIMARY_CDN}/${anim.img}` : meta.poster,
      thumbFallback: anim ? `${GV_FALLBACK_CDN}/${anim.img}` : meta.poster,
      gifFallback: anim ? `${GV_PRIMARY_CDN}/${anim.gif}` : undefined,
    }
  }
  const hqGif = EXERCISE_HQ_GIF_MAP[exercise.id]
  if (hqGif && anim) {
    return {
      kind: 'gif',
      thumb: `${GV_PRIMARY_CDN}/${anim.img}`,
      thumbFallback: `${GV_FALLBACK_CDN}/${anim.img}`,
      gif: `${ROMASHKA_CDN}/${hqGif}`,
      gifFallback: `${GV_PRIMARY_CDN}/${anim.gif}`,
      isHighFps: true,
      attribution: 'Écorché · CC BY-SA 4.0',
      attributionUrl: 'https://github.com/Charleeh/ecorche',
    }
  }
  if (anim) {
    return {
      kind: 'gif',
      thumb: `${GV_PRIMARY_CDN}/${anim.img}`,
      thumbFallback: `${GV_FALLBACK_CDN}/${anim.img}`,
      gif: `${GV_PRIMARY_CDN}/${anim.gif}`,
      gifFallback: `${GV_FALLBACK_CDN}/${anim.gif}`,
      attribution: '© Gym visual',
      attributionUrl: 'https://gymvisual.com/',
    }
  }
  const folder = EXERCISE_PHOTO_FALLBACK_MAP[exercise.id]
  if (folder) {
    const encoded = encodeURIComponent(folder)
    return {
      kind: 'frames',
      frames: [`${FEDB_PRIMARY_CDN}/${encoded}/0.jpg`, `${FEDB_PRIMARY_CDN}/${encoded}/1.jpg`],
      fallbackFrames: [`${FEDB_FALLBACK_CDN}/${encoded}/0.jpg`, `${FEDB_FALLBACK_CDN}/${encoded}/1.jpg`],
    }
  }
  return null
}

export function markMediaFailed(url: string) {
  failedUrls.add(url)
}

export function isMediaFailed(url: string): boolean {
  return failedUrls.has(url)
}

export function preloadExerciseFrames(urls: string[]) {
  if (typeof Image === 'undefined') return
  for (const url of urls) {
    if (!url || preloadedUrls.has(url) || failedUrls.has(url)) continue
    preloadedUrls.add(url)
    const img = new Image()
    img.decoding = 'async'
    img.src = url
  }
}

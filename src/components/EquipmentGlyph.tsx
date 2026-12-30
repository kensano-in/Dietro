import type { EquipmentId } from '../lib/workoutData.ts'

export type EquipmentGlyphId =
  | 'dumbbell'
  | 'barbell'
  | 'plate'
  | 'kettlebell'
  | 'ez_bar'
  | 'landmine'
  | 'trap_bar'
  | 'pullup_bar'
  | 'squat_rack'
  | 'flat_bench'
  | 'adjustable_bench'
  | 'dip_bar'
  | 'single_cable'
  | 'dual_cable'
  | 'lat_pulldown'
  | 'leg_press'
  | 'smith_machine'
  | 'stack_machines'
  | 'plate_machines'
  | 'treadmill'
  | 'rowing_machine'
  | 'spinning'
  | 'elliptical'
  | 'stair_machine'
  | 'suspension'
  | 'resistance_band'
  | 'battle_rope'
  | 'jump_rope'
  | 'bodyweight'

const EQUIPMENT_ID_TO_GLYPH: Record<EquipmentId, EquipmentGlyphId> = {
  none: 'bodyweight',
  barbell: 'barbell',
  dumbbell: 'dumbbell',
  kettlebell: 'kettlebell',
  machine: 'stack_machines',
  cable: 'dual_cable',
  plate: 'plate',
  resistance_band: 'resistance_band',
  suspension: 'suspension',
  other: 'jump_rope',
}

function resolveGlyph(id: string): EquipmentGlyphId {
  if (id in EQUIPMENT_ID_TO_GLYPH) {
    return EQUIPMENT_ID_TO_GLYPH[id as EquipmentId]
  }
  return id as EquipmentGlyphId
}

export function EquipmentGlyph({
  id,
  size = 20,
  className = '',
  strokeWidth = 1.75,
}: {
  id: EquipmentGlyphId | EquipmentId | string
  size?: number
  className?: string
  strokeWidth?: number
}) {
  const glyph = resolveGlyph(id)

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {glyph === 'dumbbell' && (
        <g transform="rotate(-40 12 12)">
          <line x1="2.5" y1="12" x2="21.5" y2="12" />
          <line x1="4" y1="9" x2="4" y2="15" />
          <line x1="6.8" y1="7" x2="6.8" y2="17" />
          <line x1="17.2" y1="7" x2="17.2" y2="17" />
          <line x1="20" y1="9" x2="20" y2="15" />
        </g>
      )}

      {glyph === 'barbell' && (
        <>
          <line x1="2" y1="12" x2="22" y2="12" />
          <line x1="3.6" y1="8.6" x2="3.6" y2="15.4" />
          <line x1="6.4" y1="5.6" x2="6.4" y2="18.4" />
          <line x1="17.6" y1="5.6" x2="17.6" y2="18.4" />
          <line x1="20.4" y1="8.6" x2="20.4" y2="15.4" />
        </>
      )}

      {glyph === 'plate' && (
        <>
          <circle cx="12" cy="12" r="9.2" />
          <circle cx="12" cy="12" r="2.2" />
          <path d="M9.4 5.9a6.6 6.6 0 0 1 5.2 0" />
          <path d="M5.6 13.7a6.6 6.6 0 0 0 2.6 4" />
          <path d="M18.4 13.7a6.6 6.6 0 0 1-2.6 4" />
        </>
      )}

      {glyph === 'kettlebell' && (
        <>
          <path d="M8.5 9.2V6.9a3.5 3.5 0 0 1 7 0v2.3" />
          <path d="M6.4 12.2a5.8 5.8 0 0 1 11.2 0l1.1 5.3a2.6 2.6 0 0 1-2.5 3.1H7.8a2.6 2.6 0 0 1-2.5-3.1Z" />
        </>
      )}

      {glyph === 'ez_bar' && (
        <>
          <path d="M2 12h2.8l2-2.6 2.6 3.8 2.6-2.8 2.6 2.8 2.6-3.8 2 2.6H22" />
          <line x1="3.8" y1="8.5" x2="3.8" y2="15.5" />
          <line x1="20.2" y1="8.5" x2="20.2" y2="15.5" />
        </>
      )}

      {glyph === 'landmine' && (
        <>
          <line x1="2.8" y1="19.5" x2="9.2" y2="19.5" />
          <circle cx="5.5" cy="18.1" r="1.4" />
          <line x1="6.6" y1="17.1" x2="19.8" y2="5.8" />
          <line x1="15.1" y1="5.3" x2="18.6" y2="9.4" />
          <line x1="17.6" y1="3.8" x2="20.4" y2="7.1" />
        </>
      )}

      {glyph === 'trap_bar' && (
        <>
          <line x1="2" y1="12" x2="5.5" y2="12" />
          <line x1="18.5" y1="12" x2="22" y2="12" />
          <line x1="3.6" y1="9" x2="3.6" y2="15" />
          <line x1="20.4" y1="9" x2="20.4" y2="15" />
          <polygon points="5.5,12 8.7,6.5 15.3,6.5 18.5,12 15.3,17.5 8.7,17.5" />
          <line x1="9.4" y1="9.6" x2="9.4" y2="14.4" />
          <line x1="14.6" y1="9.6" x2="14.6" y2="14.4" />
        </>
      )}

      {glyph === 'pullup_bar' && (
        <>
          <path d="M2.5 8.6 5 7h14l2.5 1.6" />
          <line x1="6.5" y1="7" x2="6.5" y2="19.5" />
          <line x1="17.5" y1="7" x2="17.5" y2="19.5" />
          <line x1="4.5" y1="19.5" x2="8.5" y2="19.5" />
          <line x1="15.5" y1="19.5" x2="19.5" y2="19.5" />
          <line x1="10.2" y1="7" x2="10.2" y2="10.4" />
          <line x1="13.8" y1="7" x2="13.8" y2="10.4" />
        </>
      )}

      {glyph === 'squat_rack' && (
        <>
          <line x1="6" y1="3.8" x2="6" y2="20.2" />
          <line x1="18" y1="3.8" x2="18" y2="20.2" />
          <line x1="6" y1="4.8" x2="18" y2="4.8" />
          <line x1="3.8" y1="20.2" x2="20.2" y2="20.2" />
          <line x1="2.4" y1="10.2" x2="21.6" y2="10.2" />
          <line x1="3.6" y1="7.8" x2="3.6" y2="12.6" />
          <line x1="20.4" y1="7.8" x2="20.4" y2="12.6" />
          <line x1="6" y1="15.5" x2="18" y2="15.5" />
        </>
      )}

      {glyph === 'flat_bench' && (
        <>
          <rect x="3" y="9.8" width="18" height="2.8" rx="1.1" />
          <line x1="6.8" y1="12.6" x2="5.6" y2="18.6" />
          <line x1="17.2" y1="12.6" x2="18.4" y2="18.6" />
          <line x1="6.2" y1="15.8" x2="17.8" y2="15.8" />
          <line x1="3.6" y1="18.6" x2="7.8" y2="18.6" />
          <line x1="16.2" y1="18.6" x2="20.4" y2="18.6" />
        </>
      )}

      {glyph === 'adjustable_bench' && (
        <>
          <path d="M4.2 8.2 5.9 6.5l7 7-1.7 1.7Z" />
          <rect x="13" y="13.2" width="6.6" height="2.4" rx="1" />
          <line x1="6.4" y1="19" x2="19.5" y2="19" />
          <line x1="7.8" y1="19" x2="9.4" y2="13.6" />
          <line x1="16.6" y1="19" x2="16.6" y2="15.6" />
          <circle cx="5" cy="18.6" r="1.2" />
        </>
      )}

      {glyph === 'dip_bar' && (
        <>
          <line x1="4" y1="19.5" x2="20" y2="19.5" />
          <path d="M6.2 19.5V10.6l3.2-3.2v12.1" />
          <path d="M14.6 19.5V10.6l3.2-3.2v12.1" />
          <line x1="6.2" y1="10.6" x2="9.4" y2="7.4" />
          <line x1="14.6" y1="10.6" x2="17.8" y2="7.4" />
          <line x1="9.4" y1="15.2" x2="14.6" y2="15.2" />
        </>
      )}

      {glyph === 'single_cable' && (
        <>
          <rect x="6.6" y="3.2" width="6.2" height="17" rx="0.9" />
          <path d="M8.3 11.8h2.8M8.3 14.3h2.8M8.3 16.8h2.8" />
          <line x1="12.8" y1="5" x2="17.6" y2="5" />
          <circle cx="17.8" cy="6" r="1.1" />
          <line x1="17.8" y1="7.1" x2="17.8" y2="12.4" />
          <path d="M16 15.2h3.6l-1.8-2.8Z" />
          <line x1="4.4" y1="20.2" x2="15.8" y2="20.2" />
        </>
      )}

      {glyph === 'dual_cable' && (
        <>
          <rect x="3" y="3.6" width="3.8" height="16.6" rx="0.8" />
          <rect x="17.2" y="3.6" width="3.8" height="16.6" rx="0.8" />
          <path d="M4.2 13.6h1.4M4.2 16.2h1.4M18.4 13.6h1.4M18.4 16.2h1.4" />
          <line x1="6.8" y1="4.9" x2="17.2" y2="4.9" />
          <line x1="6.8" y1="8.6" x2="9.8" y2="13.2" />
          <circle cx="10.2" cy="14" r="1" />
          <line x1="17.2" y1="8.6" x2="14.2" y2="13.2" />
          <circle cx="13.8" cy="14" r="1" />
          <line x1="2.2" y1="20.2" x2="21.8" y2="20.2" />
        </>
      )}

      {glyph === 'lat_pulldown' && (
        <>
          <rect x="3.5" y="3.2" width="4.4" height="17" rx="0.8" />
          <path d="M4.8 11.8h1.8M4.8 14.3h1.8M4.8 16.8h1.8" />
          <line x1="7.9" y1="4.2" x2="16.5" y2="4.2" />
          <line x1="16.5" y1="4.2" x2="16.5" y2="7.8" />
          <path d="M12.2 9.2l2.3-1.4h4l2.3 1.4" />
          <line x1="12.2" y1="13.4" x2="14.8" y2="13.4" />
          <line x1="13.5" y1="13.4" x2="13.5" y2="20.2" />
          <rect x="13.8" y="16" width="5.4" height="2" rx="0.8" />
          <line x1="16.5" y1="18" x2="16.5" y2="20.2" />
          <line x1="2.5" y1="20.2" x2="20.8" y2="20.2" />
        </>
      )}

      {glyph === 'leg_press' && (
        <>
          <line x1="3" y1="19.8" x2="20.8" y2="19.8" />
          <line x1="5.2" y1="19.8" x2="18.6" y2="6.4" />
          <line x1="17.6" y1="7.6" x2="17.6" y2="19.8" />
          <path d="M12.8 5.4 14.6 3.6l5.6 5.6-1.8 1.8Z" />
          <path d="M4.2 12.6l3.4 3.4h3.6" />
          <circle cx="13.6" cy="11.4" r="2.2" />
        </>
      )}

      {glyph === 'smith_machine' && (
        <>
          <line x1="5.5" y1="3.6" x2="5.5" y2="20.2" />
          <line x1="18.5" y1="3.6" x2="18.5" y2="20.2" />
          <line x1="8.2" y1="3.6" x2="8.2" y2="20.2" />
          <line x1="15.8" y1="3.6" x2="15.8" y2="20.2" />
          <line x1="5.5" y1="4.2" x2="18.5" y2="4.2" />
          <line x1="3.5" y1="20.2" x2="20.5" y2="20.2" />
          <line x1="2.2" y1="11.6" x2="21.8" y2="11.6" />
          <line x1="3.4" y1="8.8" x2="3.4" y2="14.4" />
          <line x1="20.6" y1="8.8" x2="20.6" y2="14.4" />
          <circle cx="8.2" cy="11.6" r="1.3" />
          <circle cx="15.8" cy="11.6" r="1.3" />
        </>
      )}

      {glyph === 'stack_machines' && (
        <>
          <rect x="3.5" y="4" width="6.8" height="16.2" rx="0.9" />
          <path d="M4.9 7.5h4M4.9 10h4M4.9 12.5h4M4.9 15h4M4.9 17.5h4" />
          <line x1="8.9" y1="12.5" x2="11.8" y2="12.5" />
          <path d="M10.3 6.2h4.9l1.6 5.4" />
          <path d="M14.2 15.8h5.4v-5.6" />
          <line x1="16.8" y1="15.8" x2="16.8" y2="20.2" />
          <line x1="2.5" y1="20.2" x2="21.2" y2="20.2" />
        </>
      )}

      {glyph === 'plate_machines' && (
        <>
          <line x1="2.8" y1="20.2" x2="21" y2="20.2" />
          <line x1="12.2" y1="20.2" x2="12.2" y2="6.2" />
          <path d="M12.2 7.2 6.8 11.4" />
          <circle cx="7.4" cy="10.8" r="3.4" />
          <circle cx="7.4" cy="10.8" r="0.9" />
          <path d="M14.6 16.4h4.6" />
          <line x1="19" y1="16.4" x2="18.1" y2="9.8" />
          <line x1="16.8" y1="16.4" x2="16.8" y2="20.2" />
        </>
      )}

      {glyph === 'treadmill' && (
        <>
          <path d="M3 18.4c0-.9.7-1.6 1.6-1.6h13.6a1.6 1.6 0 1 1 0 3.2H4.6A1.6 1.6 0 0 1 3 18.4Z" />
          <line x1="16.8" y1="16.8" x2="19.8" y2="5.4" />
          <path d="M15.8 4.6 20.6 5.9" />
          <path d="M18.1 10.6h-5.6" />
          <line x1="5.2" y1="20" x2="5.2" y2="21" />
          <line x1="17.8" y1="20" x2="17.8" y2="21" />
        </>
      )}

      {glyph === 'rowing_machine' && (
        <>
          <circle cx="6.2" cy="10.8" r="3.4" />
          <circle cx="6.2" cy="10.8" r="0.8" />
          <line x1="5.2" y1="14.1" x2="3.5" y2="19.2" />
          <line x1="7.2" y1="14.1" x2="8.8" y2="19.2" />
          <line x1="7.4" y1="16.8" x2="21.2" y2="16.8" />
          <line x1="20" y1="16.8" x2="20.6" y2="19.2" />
          <line x1="13" y1="14.5" x2="16.6" y2="14.5" />
          <line x1="14.8" y1="14.5" x2="14.8" y2="16.8" />
          <line x1="9.6" y1="10.1" x2="14.2" y2="11" />
          <line x1="14.2" y1="9.6" x2="14.2" y2="12.4" />
        </>
      )}

      {glyph === 'spinning' && (
        <>
          <line x1="3.2" y1="19.6" x2="20.8" y2="19.6" />
          <circle cx="17" cy="15.4" r="3.5" />
          <circle cx="17" cy="15.4" r="0.8" />
          <circle cx="9.8" cy="15.8" r="1.4" />
          <line x1="9.4" y1="14.4" x2="7.2" y2="7.6" />
          <line x1="5.2" y1="7.4" x2="9.2" y2="7.4" />
          <line x1="10.8" y1="14.8" x2="15.8" y2="8.6" />
          <line x1="17" y1="15.4" x2="15.8" y2="8.6" />
          <path d="M15.8 8.6 16.9 5.6h2.6" />
          <line x1="9" y1="17" x2="5.8" y2="19.6" />
        </>
      )}

      {glyph === 'elliptical' && (
        <>
          <line x1="2.8" y1="19.6" x2="21.2" y2="19.6" />
          <circle cx="6.2" cy="15.6" r="2.9" />
          <line x1="8.8" y1="16.4" x2="14.8" y2="17.8" />
          <line x1="11.2" y1="14.8" x2="14.4" y2="14.8" />
          <line x1="17.6" y1="19.6" x2="15.6" y2="5.2" />
          <path d="M13.2 4.8 17.6 5.6" />
          <path d="M15.8 9.2l-3.8 1.4-1.2 6" />
          <path d="M18.8 9.2l-1.4 8.2" />
        </>
      )}

      {glyph === 'stair_machine' && (
        <>
          <path d="M4.5 20.2h15v-5.2" />
          <path d="M5.5 19.2v-2.6h3v-2.6h3v-2.6h3V8.8h3" />
          <path d="M19.5 15V4.4l-3.2 1.3" />
          <path d="M5.2 12.2 16.3 5.7" />
          <line x1="5.2" y1="12.2" x2="5.2" y2="20.2" />
        </>
      )}

      {glyph === 'suspension' && (
        <>
          <line x1="7.5" y1="3.4" x2="16.5" y2="3.4" />
          <circle cx="12" cy="5.7" r="1.4" />
          <line x1="12" y1="7.1" x2="12" y2="10.2" />
          <line x1="12" y1="10.2" x2="6.2" y2="16" />
          <line x1="12" y1="10.2" x2="17.8" y2="16" />
          <path d="M6.2 16l-2.2 3.8h4.4Z" />
          <path d="M17.8 16l-2.2 3.8h4.4Z" />
        </>
      )}

      {glyph === 'resistance_band' && (
        <g transform="rotate(-30 12 12)">
          <rect x="2.8" y="7.4" width="18.4" height="9.2" rx="4.6" />
          <rect x="5.9" y="10" width="12.2" height="4" rx="2" />
        </g>
      )}

      {glyph === 'battle_rope' && (
        <>
          <line x1="2.8" y1="8.8" x2="2.8" y2="15.2" />
          <path d="M2.8 10.6c2.2-4.4 4.4-4.4 6.6 0s4.4 4.4 6.6 0h2.6" />
          <path d="M2.8 13.4c2.2 4.4 4.4 4.4 6.6 0s4.4-4.4 6.6 0h2.6" />
          <line x1="18.6" y1="9.3" x2="18.6" y2="11.9" />
          <line x1="18.6" y1="12.1" x2="18.6" y2="14.7" />
          <line x1="18.6" y1="10.6" x2="21.4" y2="10.6" />
          <line x1="18.6" y1="13.4" x2="21.4" y2="13.4" />
        </>
      )}

      {glyph === 'jump_rope' && (
        <>
          <path d="M4.1 19.2 5.9 14.7l1.9.8L6 20a1 1 0 0 1-1.9-.8Z" />
          <path d="M19.9 19.2 18.1 14.7l-1.9.8 1.8 4.5a1 1 0 0 0 1.9-.8Z" />
          <path d="M6.8 14.9C3.4 9.5 6.8 3.6 12 3.6s8.6 5.9 5.2 11.3" />
        </>
      )}

      {glyph === 'bodyweight' && (
        <>
          <line x1="4.5" y1="3.6" x2="19.5" y2="3.6" />
          <line x1="8" y1="3.6" x2="8" y2="11.4" />
          <line x1="16" y1="3.6" x2="16" y2="11.4" />
          <circle cx="8" cy="15.3" r="3.9" />
          <circle cx="16" cy="15.3" r="3.9" />
        </>
      )}
    </svg>
  )
}

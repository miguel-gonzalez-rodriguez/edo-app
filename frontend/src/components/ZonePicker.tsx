import type { ShotZone, ShotType } from '../api/matches'
import { ZONE_PATH, ZONE_LABEL } from '../constants/zoneGeometry'

interface Props {
  shotType: ShotType
  selected: ShotZone | null
  onSelect: (zone: ShotZone) => void
}

const ZONES_FOR_SHOT_TYPE: Record<ShotType, ShotZone[]> = {
  two_point: [
    'paint_left', 'paint_center', 'paint_right',
    'mid_left', 'mid_center', 'mid_right',
  ],
  three_point: [
    'three_left', 'three_center', 'three_right',
    'corner_left', 'corner_right',
  ],
  free_throw: [],
}

const ZONE_FILL: Record<ShotZone, string> = {
  paint_left: '#ec4899', paint_center: '#be185d', paint_right: '#ec4899',
  mid_left: '#f59e0b', mid_center: '#d97706', mid_right: '#f59e0b',
  three_left: '#3b82f6', three_center: '#2563eb', three_right: '#3b82f6',
  corner_left: '#7c3aed', corner_right: '#7c3aed',
}

export function ZonePicker({ shotType, selected, onSelect }: Props) {
  const activeZones = ZONES_FOR_SHOT_TYPE[shotType]

  if (activeZones.length === 0) return null

  return (
    <div className="relative w-full max-w-sm mx-auto">
      <img
        src="/media_pista.jpg"
        alt="Media pista"
        className="w-full block rounded-lg border border-slate-300"
      />
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 775 665"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {activeZones.map((zone) => {
          const isSelected = zone === selected
          return (
            <g key={zone}>
              <path
                data-testid={`zone-${zone}`}
                d={ZONE_PATH[zone]}
                fill={ZONE_FILL[zone]}
                opacity={isSelected ? 0.8 : 0.35}
                stroke="white"
                strokeWidth={isSelected ? 3 : 1.5}
                className="cursor-pointer transition-opacity hover:opacity-70"
                onClick={() => onSelect(zone)}
              />
              <text
                x={ZONE_LABEL[zone].x}
                y={ZONE_LABEL[zone].y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="11"
                fontWeight="700"
                fill="white"
                stroke="rgba(0,0,0,0.6)"
                strokeWidth="3"
                paintOrder="stroke"
                style={{ pointerEvents: 'none' }}
              >
                {ZONE_LABEL[zone].text}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

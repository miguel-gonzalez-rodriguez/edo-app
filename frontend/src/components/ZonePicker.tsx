import type { ShotZone, ShotType } from '../api/matches'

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

// viewBox="0 0 775 665" · canasta (390,60) · arco radio=319
const ZONE_PATH: Record<ShotZone, string> = {
  paint_left:   'M 275,15 L 352,15 L 352,295 L 275,295 Z',
  paint_center: 'M 352,15 L 428,15 L 428,295 L 352,295 Z',
  paint_right:  'M 428,15 L 505,15 L 505,295 L 428,295 Z',
  mid_left:     'M 78,15 L 275,15 L 275,358 A 319,319 0 0,1 78,126 Z',
  mid_center:   'M 275,295 L 505,295 L 505,358 A 319,319 0 0,1 275,358 Z',
  mid_right:    'M 697,15 L 505,15 L 505,358 A 319,319 0 0,0 697,126 Z',
  three_left:   'M 15,126 L 78,126 A 319,319 0 0,0 275,358 L 275,640 L 15,640 Z',
  three_center: 'M 275,358 A 319,319 0 0,1 505,358 L 505,640 L 275,640 Z',
  three_right:  'M 762,126 L 697,126 A 319,319 0 0,1 505,358 L 505,640 L 762,640 Z',
  corner_left:  'M 15,15 L 78,15 L 78,126 L 15,126 Z',
  corner_right: 'M 697,15 L 762,15 L 762,126 L 697,126 Z',
}

const ZONE_LABEL: Record<ShotZone, { text: string; x: number; y: number }> = {
  paint_left:   { text: 'Pin Izq', x: 313, y: 155 },
  paint_center: { text: 'Pin Cen', x: 390, y: 155 },
  paint_right:  { text: 'Pin Der', x: 467, y: 155 },
  mid_left:     { text: 'Mid Izq', x: 165, y: 200 },
  mid_center:   { text: 'Mid Cen', x: 390, y: 335 },
  mid_right:    { text: 'Mid Der', x: 610, y: 200 },
  three_left:   { text: '3 Ala Izq', x: 55,  y: 430 },
  three_center: { text: 'T. Centro', x: 390, y: 500 },
  three_right:  { text: '3 Ala Der', x: 720, y: 430 },
  corner_left:  { text: 'Esq Izq', x: 46,  y: 70 },
  corner_right: { text: 'Esq Der', x: 729, y: 70 },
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

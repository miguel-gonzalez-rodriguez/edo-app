import type { ShotZone } from '../api/matches'

export const ZONE_PATH: Record<ShotZone, string> = {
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

export const ZONE_LABEL: Record<ShotZone, { text: string; x: number; y: number }> = {
  paint_left:   { text: 'Pin Izq',   x: 313, y: 155 },
  paint_center: { text: 'Pin Cen',   x: 390, y: 155 },
  paint_right:  { text: 'Pin Der',   x: 467, y: 155 },
  mid_left:     { text: 'Mid Izq',   x: 165, y: 200 },
  mid_center:   { text: 'Mid Cen',   x: 390, y: 335 },
  mid_right:    { text: 'Mid Der',   x: 610, y: 200 },
  three_left:   { text: '3 Ala Izq', x: 55,  y: 430 },
  three_center: { text: 'T. Centro', x: 390, y: 500 },
  three_right:  { text: '3 Ala Der', x: 720, y: 430 },
  corner_left:  { text: 'Esq Izq',   x: 46,  y: 70  },
  corner_right: { text: 'Esq Der',   x: 729, y: 70  },
}

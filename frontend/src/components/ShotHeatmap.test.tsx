import { render } from '@testing-library/react'
import { vi, describe, it, expect } from 'vitest'
import { ShotHeatmap } from './ShotHeatmap'
import type { ShotAttempt } from '../api/matches'

describe('ShotHeatmap', () => {
  it('zona sin intentos → fill gris neutro', () => {
    const { getByTestId } = render(<ShotHeatmap shots={[]} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#e2e8f0')
  })

  it('100% en zona → fill verde oscuro', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
      { id: 2, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
      { id: 3, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#16a34a')
  })

  it('25% en zona → fill naranja', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
      { id: 2, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: false, quarter: 1 },
      { id: 3, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: false, quarter: 1 },
      { id: 4, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: false, quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#f97316')
  })

  it('60% en zona → fill verde claro', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: true,  quarter: 1 },
      { id: 2, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: true,  quarter: 1 },
      { id: 3, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: true,  quarter: 1 },
      { id: 4, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: false, quarter: 1 },
      { id: 5, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: false, quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-three_left')).toHaveAttribute('fill', '#86efac')
  })

  it('shots con zone null son ignorados (tiros libres)', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'free_throw', zone: null, made: true, quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#e2e8f0')
  })
})

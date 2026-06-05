import { render, screen, fireEvent } from '@testing-library/react'
import { ZonePicker } from './ZonePicker'
import type { ShotZone } from '../api/matches'

describe('ZonePicker', () => {
  it('renders 6 zones for two_point', () => {
    render(<ZonePicker shotType="two_point" selected={null} onSelect={() => {}} />)
    expect(screen.getByTestId('zone-paint_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-paint_center')).toBeInTheDocument()
    expect(screen.getByTestId('zone-paint_right')).toBeInTheDocument()
    expect(screen.getByTestId('zone-mid_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-mid_center')).toBeInTheDocument()
    expect(screen.getByTestId('zone-mid_right')).toBeInTheDocument()
    expect(screen.queryByTestId('zone-three_center')).not.toBeInTheDocument()
    expect(screen.queryByTestId('zone-corner_left')).not.toBeInTheDocument()
  })

  it('renders 5 zones for three_point', () => {
    render(<ZonePicker shotType="three_point" selected={null} onSelect={() => {}} />)
    expect(screen.getByTestId('zone-three_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-three_center')).toBeInTheDocument()
    expect(screen.getByTestId('zone-three_right')).toBeInTheDocument()
    expect(screen.getByTestId('zone-corner_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-corner_right')).toBeInTheDocument()
    expect(screen.queryByTestId('zone-paint_center')).not.toBeInTheDocument()
  })

  it('renders nothing for free_throw', () => {
    const { container } = render(
      <ZonePicker shotType="free_throw" selected={null} onSelect={() => {}} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('calls onSelect with correct zone when clicked', () => {
    const onSelect = vi.fn()
    render(<ZonePicker shotType="two_point" selected={null} onSelect={onSelect} />)
    fireEvent.click(screen.getByTestId('zone-paint_center'))
    expect(onSelect).toHaveBeenCalledWith('paint_center' as ShotZone)
  })

  it('applies higher opacity to selected zone', () => {
    render(
      <ZonePicker shotType="two_point" selected="paint_left" onSelect={() => {}} />
    )
    const selectedPath = screen.getByTestId('zone-paint_left')
    expect(selectedPath).toHaveAttribute('opacity', '0.8')
    const unselectedPath = screen.getByTestId('zone-paint_center')
    expect(unselectedPath).toHaveAttribute('opacity', '0.35')
  })
})

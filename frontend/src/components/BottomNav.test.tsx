import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, beforeEach } from 'vitest'
import { BottomNav } from './BottomNav'
import { useAuthStore } from '../store/auth'

function renderNav() {
  return render(
    <MemoryRouter>
      <BottomNav />
    </MemoryRouter>
  )
}

describe('BottomNav', () => {
  beforeEach(() => {
    useAuthStore.setState({ token: 'x', user: { id: 1, name: 'Coach', email: 'c@c.com', role: 'coach' } })
  })

  it('muestra el enlace a Jugadores para cualquier usuario', () => {
    renderNav()
    const link = screen.getByText('Jugadores').closest('a')
    expect(link).toHaveAttribute('href', '/players')
  })

  it('no muestra Config para un coach', () => {
    renderNav()
    expect(screen.queryByText('Config')).not.toBeInTheDocument()
  })
})

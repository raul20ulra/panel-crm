import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CLAVE_TEMA } from '../../lib/tema'
import { Ajustes } from './Ajustes'

describe('Ajustes · tono y apariencia', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-tono')
    document.documentElement.removeAttribute('data-apariencia')
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('arranca en Cielo + Automático', () => {
    render(<Ajustes salir={async () => {}} />)
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Cielo' })).toBeChecked()
    expect(screen.getAllByRole('radio')).toHaveLength(8)
  })

  it('elegir tono y apariencia los aplica en <html> y los guarda', async () => {
    const u = userEvent.setup()
    render(<Ajustes salir={async () => {}} />)
    await u.click(screen.getByRole('radio', { name: 'Lavanda' }))
    await u.click(screen.getByRole('radio', { name: 'Oscuro' }))
    expect(document.documentElement.dataset.tono).toBe('lavanda')
    expect(document.documentElement.dataset.apariencia).toBe('oscuro')
    expect(JSON.parse(localStorage.getItem(CLAVE_TEMA)!)).toEqual({ tono: 'lavanda', apariencia: 'oscuro' })
    expect(screen.getByRole('radio', { name: 'Lavanda' })).toBeChecked()
  })

  it('recuerda la preferencia guardada', () => {
    localStorage.setItem(CLAVE_TEMA, JSON.stringify({ tono: 'menta', apariencia: 'claro' }))
    render(<Ajustes salir={async () => {}} />)
    expect(screen.getByRole('radio', { name: 'Menta' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Claro' })).toBeChecked()
  })

  it('las flechas del teclado cambian de tono', async () => {
    const u = userEvent.setup()
    render(<Ajustes salir={async () => {}} />)
    screen.getByRole('radio', { name: 'Cielo' }).focus()
    await u.keyboard('{ArrowDown}')
    expect(screen.getByRole('radio', { name: 'Lavanda' })).toBeChecked()
    expect(document.documentElement.dataset.tono).toBe('lavanda')
  })

  it('Cerrar sesión llama a salir', async () => {
    const salir = vi.fn(async () => {})
    render(<Ajustes salir={salir} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(salir).toHaveBeenCalledOnce()
  })
})

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const tablas = vi.hoisted(() => ({ datos: {} as Record<string, unknown[]> }))
vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn(), auth: {} } }))
vi.mock('../../lib/useTabla', () => ({
  useTabla: (t: string) => ({ filas: tablas.datos[t] ?? [], cargando: false, error: false }),
}))

import type { Oportunidad } from '../../lib/tipos-bd'
import { vencidos } from '../crm/datos'
import { nuevasSemana, porEtapa, resumenInicio } from './datos'
import { Inicio } from './Inicio'

const hoy = new Date(2026, 10, 10, 12, 0, 0) // 10-nov-2026, hora local
const hace = (dias: number) => new Date(hoy.getTime() - dias * 86_400_000).toISOString()

const op = (id: string, p: Partial<Oportunidad>): Oportunidad => ({
  id, owner_id: 'o', cliente_id: 'c', titulo: `Op ${id}`, servicios: ['web'], etapa: 'nuevo', valor_estimado: null,
  proximo_paso: null, proximo_paso_fecha: null, notas: null, created_at: hace(30), updated_at: hace(30), ...p,
})

const OPS = [
  op('1', { proximo_paso_fecha: '2026-11-01', created_at: hace(2) }), // vencida y nueva
  op('2', { proximo_paso_fecha: '2026-11-09', etapa: 'diagnostico' }), // vencida
  op('3', { proximo_paso_fecha: '2026-11-10' }), // hoy: no vence
  op('4', { proximo_paso_fecha: '2026-10-01', etapa: 'ganada', created_at: hace(1) }), // cerrada y nueva
  op('5', { etapa: 'propuesta', created_at: hace(8) }),
]

describe('resumen de Inicio con datos de ejemplo', () => {
  it('coincide con vencidos()', () => {
    const r = resumenInicio(OPS, hoy)
    expect(r.vencidos).toEqual(vencidos(OPS, hoy))
    expect(r.vencidos.map((o) => o.id)).toEqual(['1', '2'])
  })

  it('nuevas de la semana y etapas', () => {
    expect(nuevasSemana(OPS, hoy).map((o) => o.id)).toEqual(['1', '4'])
    expect(porEtapa(OPS).map((e) => [e.etapa, e.cantidad])).toEqual([
      ['nuevo', 2], ['diagnostico', 1], ['propuesta', 1], ['ganada', 1], ['perdida', 0],
    ])
  })
})

describe('pantalla Inicio', () => {
  it('los contadores muestran las mismas cifras que el resumen', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(hoy)
    tablas.datos = { oportunidades: OPS }
    render(<Inicio />)
    vi.useRealTimers()
    const resumen = screen.getByRole('region', { name: 'Resumen' })
    const valor = (t: string) => within(resumen).getByText(t).nextElementSibling?.textContent
    expect(valor('Próximos pasos vencidos')).toBe(String(vencidos(OPS, hoy).length))
    expect(valor('Oportunidades nuevas (7 días)')).toBe('2')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

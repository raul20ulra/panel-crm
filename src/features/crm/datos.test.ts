import { beforeEach, describe, expect, it, vi } from 'vitest'

const from = vi.fn()
vi.mock('../../lib/supabase', () => ({ supabase: { from: (t: string) => from(t) } }))

import { borrarCliente, limpiarBusqueda, validarCliente, validarOportunidad, vencidos } from './datos'

describe('limpiarBusqueda (Camila 4.5)', () => {
  it('quita la sintaxis de PostgREST y deja buscar correos con punto', () => {
    expect(limpiarBusqueda('ana@gmail.com')).toBe('ana@gmail_com')
    expect(limpiarBusqueda('a,b)or(x%_*"\'\\')).not.toMatch(/[,()%*"'\\.]/)
    expect(limpiarBusqueda('a_b')).toBe('a b')
  })
})
import type { Oportunidad } from '../../lib/tipos-bd'

const ID = '11111111-1111-4111-8111-111111111111'

function op(p: Partial<Oportunidad>): Oportunidad {
  return {
    id: ID, owner_id: ID, cliente_id: ID, titulo: 'x', servicios: [], etapa: 'nuevo',
    valor_estimado: null, proximo_paso: null, proximo_paso_fecha: null, notas: null,
    created_at: '', updated_at: '', ...p,
  }
}

describe('vencidos', () => {
  const hoy = new Date(2026, 10, 9, 15, 30) // 9-nov-2026, hora local
  it('incluye ayer + propuesta y excluye ganada', () => {
    const a = op({ id: 'a', etapa: 'propuesta', proximo_paso_fecha: '2026-11-08' })
    const b = op({ id: 'b', etapa: 'ganada', proximo_paso_fecha: '2026-11-08' })
    expect(vencidos([a, b], hoy)).toEqual([a])
  })
  it('excluye perdida, hoy, futuro y sin fecha', () => {
    const lista = [
      op({ etapa: 'perdida', proximo_paso_fecha: '2026-11-01' }),
      op({ etapa: 'nuevo', proximo_paso_fecha: '2026-11-09' }),
      op({ etapa: 'nuevo', proximo_paso_fecha: '2026-12-01' }),
      op({ etapa: 'nuevo', proximo_paso_fecha: null }),
    ]
    expect(vencidos(lista, hoy)).toEqual([])
  })
})

describe('validarCliente', () => {
  it('rechaza un nombre de 121 caracteres', () => {
    expect(validarCliente({ nombre: 'a'.repeat(121) }).ok).toBe(false)
  })
  it('acepta 120 caracteres con acentos y emojis (cuenta caracteres, no bytes)', () => {
    expect(validarCliente({ nombre: 'á'.repeat(120) }).ok).toBe(true)
    expect(validarCliente({ nombre: '😀'.repeat(120) }).ok).toBe(true)
    expect(validarCliente({ nombre: '😀'.repeat(121) }).ok).toBe(false)
  })
  it('exige nombre y email con el formato de la base; vacío pasa a null', () => {
    expect(validarCliente({ nombre: '' }).ok).toBe(false)
    expect(validarCliente({ nombre: 'Ana', email: 'no-es-correo' }).ok).toBe(false)
    const r = validarCliente({ nombre: ' Ana ', email: '', notas: 'n' })
    expect(r.ok && r.datos).toMatchObject({ nombre: 'Ana', email: null, notas: 'n' })
  })
})

describe('validarOportunidad', () => {
  const base = { cliente_id: ID, titulo: 'Web nueva' }
  it('acepta lo mínimo y aplica valores por defecto', () => {
    const r = validarOportunidad(base)
    expect(r.ok && r.datos).toMatchObject({ etapa: 'nuevo', servicios: [] })
  })
  it('rechaza etapa o servicio fuera del enumerado, valor negativo y fecha imposible', () => {
    expect(validarOportunidad({ ...base, etapa: 'x' }).ok).toBe(false)
    expect(validarOportunidad({ ...base, servicios: ['fotos'] }).ok).toBe(false)
    expect(validarOportunidad({ ...base, valor_estimado: -1 }).ok).toBe(false)
    expect(validarOportunidad({ ...base, proximo_paso_fecha: '2026-02-30' }).ok).toBe(false)
    expect(validarOportunidad({ ...base, titulo: 'a'.repeat(161) }).ok).toBe(false)
    expect(validarOportunidad({ ...base, proximo_paso: 'a'.repeat(501) }).ok).toBe(false)
  })
})


describe('borrarCliente', () => {
  const montar = (r: { data: unknown; error: unknown }) => {
    const eq = vi.fn(() => ({ select: vi.fn(async () => r) }))
    const del = vi.fn(() => ({ eq }))
    from.mockImplementation(() => ({ delete: del }))
    return { del, eq }
  }
  beforeEach(() => from.mockReset())

  it('borra por id en clientes', async () => {
    const { eq } = montar({ data: [{ id: ID }], error: null })
    await borrarCliente(ID)
    expect(from).toHaveBeenCalledWith('clientes')
    expect(eq).toHaveBeenCalledWith('id', ID)
  })
  it('falla con un id no válido sin llamar a la base', async () => {
    await expect(borrarCliente('x')).rejects.toThrow('Datos no válidos')
    expect(from).not.toHaveBeenCalled()
  })
  it('falla si la base no borró nada (otro dueño o ya borrado)', async () => {
    montar({ data: [], error: null })
    await expect(borrarCliente(ID)).rejects.toThrow('No se pudo borrar el cliente')
  })
  it('error genérico si la base devuelve error', async () => {
    montar({ data: null, error: { message: 'detalle interno' } })
    await expect(borrarCliente(ID)).rejects.toThrow('No se pudo borrar el cliente')
  })
})

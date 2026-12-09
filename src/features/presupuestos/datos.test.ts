import { beforeEach, describe, expect, it, vi } from 'vitest'

// Cadena falsa de supabase-js: guarda cada llamada y devuelve `resultado` al hacer await.
type Llamada = { tabla: string; metodo: string; args: unknown[] }
const llamadas: Llamada[] = []
let resultados: { data: unknown; error: unknown }[] = []
function cadena(tabla: string) {
  const c: Record<string, unknown> = {}
  for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'neq', 'order', 'single', 'maybeSingle']) {
    c[m] = (...args: unknown[]) => (llamadas.push({ tabla, metodo: m, args }), c)
  }
  c.then = (ok: (v: unknown) => void) => ok(resultados.shift() ?? { data: null, error: { message: 'sin datos' } })
  return c
}
vi.mock('../../lib/supabase', () => ({ supabase: { from: (t: string) => cadena(t), rpc: (fn: string, args: unknown) => (llamadas.push({ tabla: fn, metodo: 'rpc', args: [args] }), cadena(fn)) } }))

import { estaCaducado, guardarBorrador, importarFuente, motivosNoEnviar, efectosDeEnvio, oportunidadValida, type Borrador } from './datos'
import { FUENTE_PRUEBA_JSON } from './motor/prueba'
import type { Oportunidad, Presupuesto } from '../../lib/tipos-bd'

const ID = '11111111-1111-4111-8111-111111111111'
const cond = { moneda: 'EUR', impuesto_pct: 2100, incluye_impuestos: false, mostrar_impuestos: true, anticipo_pct: null, validez_dias: 30, aparte_siempre: [] }
const linea = { ref: 'A', nombre: 'Partida A', tipo: 'unico' as const, cantidad: 1, precio_cent: 10000, manual: false, estado: 'CONFIRMADO' }
const borrador = (p: Partial<Borrador> = {}): Borrador => ({
  cliente_id: ID, oportunidad_id: null, plantilla_id: null, respuestas: {}, lineas: [linea], condiciones: cond,
  descuento: null, fecha: '2026-11-21', valido_hasta: '2026-12-21', notas: null, ...p,
})

beforeEach(() => {
  llamadas.length = 0
  resultados = []
})

describe('importarFuente', () => {
  it('rechaza unas tarifas mal formadas sin tocar la base', async () => {
    const malo = structuredClone(FUENTE_PRUEBA_JSON)
    malo.extras[0].id = 'A'
    await expect(importarFuente(malo, 'Tarifas')).rejects.toThrow(/ID repetido/)
    expect(llamadas).toEqual([])
  })
})

describe('guardarBorrador', () => {
  it('envía los totales recalculados (ignora uno falso) y nunca owner_id ni numero', async () => {
    resultados = [{ data: { id: ID }, error: null }]
    await guardarBorrador({ ...borrador(), total_unico_cent: 1 } as Borrador)
    const fila = llamadas.find((l) => l.metodo === 'insert')!.args[0] as Record<string, unknown>
    expect(fila).toMatchObject({ total_unico_cent: 12100, total_mensual_cent: 0, descuento_tipo: null, descuento_valor: 0 })
    expect(fila).not.toHaveProperty('owner_id')
    expect(fila).not.toHaveProperty('numero')
  })
  it('cantidad 0, negativa, decimal o enorme → Datos no válidos, sin llamar a la base', async () => {
    for (const cantidad of [0, -1, 1.5, 10000]) {
      await expect(guardarBorrador(borrador({ lineas: [{ ...linea, cantidad }] }))).rejects.toThrow('Datos no válidos')
    }
    expect(llamadas).toEqual([])
  })
  it('descuento mayor que el subtotal → error claro', async () => {
    await expect(guardarBorrador(borrador({ descuento: { tipo: 'importe', valor: 20000 } }))).rejects.toThrow(/mayor que el subtotal/)
  })
  it('vigencia anterior a la fecha → no válida', async () => {
    await expect(guardarBorrador(borrador({ valido_hasta: '2026-11-01' }))).rejects.toThrow('Datos no válidos')
  })
  it('un error de la base llega como mensaje genérico', async () => {
    resultados = [{ data: null, error: { message: 'violates check constraint secreto' } }]
    await expect(guardarBorrador(borrador())).rejects.toThrow('No se pudo guardar el presupuesto')
  })
})

describe('motivosNoEnviar', () => {
  const p = (x: Partial<Presupuesto> = {}) => ({ lineas: [linea], condiciones: cond, descuento_tipo: null, descuento_valor: 0, valido_hasta: '2026-12-21', ...x })
  it('vacío si todo está', () => expect(motivosNoEnviar(p())).toEqual([]))
  it('dice qué falta', () => {
    expect(motivosNoEnviar(p({ lineas: [{ ...linea, precio_cent: null, estado: 'PROPUESTA' }] }))).toEqual(['Falta precio o dato: Partida A'])
    expect(motivosNoEnviar(p({ valido_hasta: null }))).toEqual(['Falta la fecha de validez'])
    expect(motivosNoEnviar(p({ lineas: [] }))).toEqual(['No hay líneas'])
  })
})

describe('efectosDeEnvio', () => {
  const pres = { id: ID, numero: 'P-2026-001', cliente_id: ID, oportunidad_id: ID } as Presupuesto
  const op = (etapa: Oportunidad['etapa']) => ({ id: ID, etapa }) as Oportunidad
  it('mueve de diagnóstico a propuesta y registra la actividad', async () => {
    resultados = [{ data: op('propuesta'), error: null }, { data: null, error: null }]
    await efectosDeEnvio(pres, op('diagnostico'))
    expect(llamadas.find((l) => l.tabla === 'oportunidades' && l.metodo === 'update')?.args[0]).toEqual({ etapa: 'propuesta' })
    expect(llamadas.find((l) => l.tabla === 'actividades')?.args[0]).toMatchObject({ texto: 'Presupuesto P-2026-001 enviado' })
  })
  it('no toca una oportunidad ya ganada', async () => {
    resultados = [{ data: null, error: null }]
    await efectosDeEnvio(pres, op('ganada'))
    expect(llamadas.some((l) => l.tabla === 'oportunidades')).toBe(false)
  })
})

describe('estaCaducado', () => {
  const hoy = new Date(2026, 11, 21, 12)
  it('enviado y vencido → sí; el mismo día o en borrador → no', () => {
    expect(estaCaducado({ estado: 'enviado', valido_hasta: '2026-12-20' }, hoy)).toBe(true)
    expect(estaCaducado({ estado: 'enviado', valido_hasta: '2026-12-21' }, hoy)).toBe(false)
    expect(estaCaducado({ estado: 'borrador', valido_hasta: '2026-12-01' }, hoy)).toBe(false)
  })
})

describe('revisión final (datos)', () => {
  it('importarFuente activa con una sola llamada atómica (rpc activar_fuente)', async () => {
    resultados = [{ data: { id: ID }, error: null }, { data: null, error: null }]
    await importarFuente(structuredClone(FUENTE_PRUEBA_JSON), 'Tarifas')
    expect(llamadas.filter((l) => l.metodo === 'update')).toEqual([])
    expect(llamadas.find((l) => l.metodo === 'rpc')).toMatchObject({ tabla: 'activar_fuente', args: [{ p_id: ID }] })
  })
  it('oportunidadValida: solo una oportunidad del mismo cliente', () => {
    const ops = [{ id: 'o1', cliente_id: 'c1' }, { id: 'o2', cliente_id: 'c2' }] as Oportunidad[]
    expect(oportunidadValida(ops, 'c1', 'o1')).toBe('o1')
    expect(oportunidadValida(ops, 'c1', 'o2')).toBeNull()
    expect(oportunidadValida(ops, 'c1', '')).toBeNull()
  })
})

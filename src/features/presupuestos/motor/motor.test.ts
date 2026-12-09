import { describe, expect, it } from 'vitest'
import { calcular, formatear } from './calcular'
import { condicionesDe, expandirPack, resolver, validarFuente, type Fuente } from './fuente'
import { aplicarReglas, validarPlantilla } from './plantilla'
import type { Condiciones, Linea } from './tipos'
import { FUENTE_PRUEBA_JSON } from './prueba'

const fuente = (): Fuente => {
  const r = validarFuente(structuredClone(FUENTE_PRUEBA_JSON))
  if (!r.ok) throw new Error(r.errores.join('; '))
  return r.fuente
}

const linea = (p: Partial<Linea>): Linea => ({ ref: null, nombre: 'x', tipo: 'unico', cantidad: 1, precio_cent: 0, manual: false, estado: 'CONFIRMADO', ...p })

const cond = (p: Partial<Condiciones> = {}): Condiciones => ({
  moneda: 'EUR', impuesto_pct: 2100, incluye_impuestos: false, mostrar_impuestos: true,
  anticipo_pct: null, validez_dias: null, aparte_siempre: [], ...p,
})

const BASE = [linea({ precio_cent: 10000 }), linea({ precio_cent: 5000, cantidad: 2 })]

describe('resolver', () => {
  const f = fuente()
  it('confirmada → precio en céntimos', () => {
    expect(resolver('A', f)).toMatchObject({ nombre: 'Partida A', tipo: 'unico', precio_cent: 10000, estado: 'CONFIRMADO' })
  })
  it('pendiente o propuesta → sin precio usable (la propuesta queda como sugerencia)', () => {
    expect(resolver('P', f).precio_cent).toBeNull()
    expect(resolver('Q', f)).toMatchObject({ precio_cent: null, sugerido_cent: 7000, estado: 'PROPUESTA' })
  })
  it('desconocida → NO_ENCONTRADA', () => {
    expect(resolver('NADA', f)).toMatchObject({ estado: 'NO_ENCONTRADA', precio_cent: null })
  })
  it('recurrente → mensual; porcentaje → centésimas de %', () => {
    expect(resolver('R', f)).toMatchObject({ tipo: 'mensual', precio_cent: 3000 })
    expect(resolver('X-URG', f)).toMatchObject({ tipo: 'porcentaje', precio_cent: 1000 })
  })
  it('precio mínimo → marcado para revisar', () => {
    expect(resolver('M', f).minimo).toBe(true)
  })
})

describe('expandirPack', () => {
  const f = fuente()
  it('con precio cerrado confirmado: 1 línea + sus cuotas', () => {
    expect(expandirPack('PK1', f).map((l) => [l.ref, l.precio_cent])).toEqual([['PK1', 12000], ['R', 3000]])
  })
  it('sin precio cerrado confirmado: sus partidas', () => {
    expect(expandirPack('PK2', f).map((l) => l.ref)).toEqual(['A', 'B'])
  })
})

describe('calcular', () => {
  it('suma, urgencia, descuento e impuesto sin incluir', () => {
    expect(calcular(BASE, cond(), null)).toMatchObject({ subtotal_unico: 20000, base: 20000, impuesto: 4200, total_unico: 24200 })
    const urg = [...BASE, linea({ tipo: 'porcentaje', precio_cent: 1000 })]
    const r = calcular(urg, cond(), { tipo: 'pct', valor: 500 })
    expect(r).toMatchObject({ subtotal_unico: 20000, recargos: 2000, descuento: 1100, base: 20900, impuesto: 4389, total_unico: 25289, pendientes: [] })
  })
  it('impuesto incluido: se desglosa y el total no cambia', () => {
    const r = calcular(BASE, cond({ incluye_impuestos: true }), { tipo: 'importe', valor: 1100 })
    expect(r).toMatchObject({ base: 18900, total_unico: 18900, impuesto: 3280 })
  })
  it('incluido y sin mostrar (tarifas de RSA): no hace falta el tipo ni es pendiente', () => {
    const r = calcular(BASE, cond({ incluye_impuestos: true, impuesto_pct: null, mostrar_impuestos: false }), null)
    expect(r).toMatchObject({ total_unico: 20000, impuesto: null, pendientes: [] })
  })
  it('las cuotas mensuales van aparte y sin descuento', () => {
    const r = calcular([...BASE, linea({ tipo: 'mensual', precio_cent: 3000 })], cond(), { tipo: 'pct', valor: 5000 })
    expect(r).toMatchObject({ total_unico: 12100, total_mensual: 3630 })
  })
  it('una línea pendiente deja el total en null y dice cuál falta', () => {
    const r = calcular([...BASE, linea({ nombre: 'Falta', precio_cent: null, estado: 'PENDIENTE' })], cond(), null)
    expect(r.total_unico).toBeNull()
    expect(r.pendientes).toEqual(['Falta'])
  })
  it('una propuesta o un «desde» no valen hasta que se pone el precio a mano', () => {
    const desde = linea({ nombre: 'Desde', precio_cent: 9000, minimo: true })
    expect(calcular([desde], cond(), null).pendientes).toEqual(['Desde (precio mínimo: revisar)'])
    expect(calcular([{ ...desde, manual: true }], cond(), null).pendientes).toEqual([])
    expect(calcular([linea({ precio_cent: 7000, estado: 'PROPUESTA', manual: true })], cond(), null).total_unico).toBe(8470)
  })
  it('sin moneda o sin impuesto → pendientes', () => {
    expect(calcular(BASE, cond({ moneda: null }), null).pendientes).toEqual(['Moneda'])
    const r = calcular(BASE, cond({ impuesto_pct: null }), null)
    expect(r.pendientes).toEqual(['Impuestos'])
    expect(r.total_unico).toBeNull()
  })
  it('descuento imposible → RangeError (nunca un total negativo)', () => {
    expect(() => calcular(BASE, cond(), { tipo: 'pct', valor: 10001 })).toThrow(RangeError)
    expect(() => calcular(BASE, cond(), { tipo: 'importe', valor: 20001 })).toThrow(RangeError)
  })
  it('importe enorme → RangeError', () => {
    expect(() => calcular([linea({ precio_cent: 1e11, cantidad: 9999 })], cond(), null)).toThrow(RangeError)
  })
  it('redondea a la mitad hacia arriba', () => {
    expect(calcular([linea({ precio_cent: 1 })], cond({ impuesto_pct: 5000 }), null).impuesto).toBe(1)
  })
})

describe('formatear', () => {
  it('euros en español y PENDIENTE', () => {
    expect(formatear(25289, 'EUR').replace(/\s/g, ' ')).toBe('252,89 €')
    expect(formatear(null, 'EUR')).toBe('PENDIENTE')
  })
})

describe('validarFuente', () => {
  const mal = (cambio: (j: typeof FUENTE_PRUEBA_JSON) => unknown) => validarFuente(cambio(structuredClone(FUENTE_PRUEBA_JSON)))
  it('rechaza precio en texto, id repetido y más de 256 KB', () => {
    expect(mal((j) => ((j.partidas[0] as { precio: unknown }).precio = '100', j)).ok).toBe(false)
    const rep = mal((j) => (j.extras[0].id = 'A', j))
    expect(rep).toEqual({ ok: false, errores: ['ID repetido: A'] })
    expect(mal((j) => ({ ...j, relleno: 'x'.repeat(300 * 1024) })).ok).toBe(false)
  })
  it('condicionesDe pasa los % a centésimas', () => {
    expect(condicionesDe(fuente())).toMatchObject({ moneda: 'EUR', impuesto_pct: 2100, anticipo_pct: 3000, validez_dias: 15 })
  })
})

describe('plantillas', () => {
  const f = fuente()
  const def = {
    pasos: [{ id: 'p', titulo: 'Paso', preguntas: [
      { id: 'si', texto: '¿A?', tipo: 'si_no' as const },
      { id: 'op', texto: 'Opción', tipo: 'opcion' as const, opciones: [{ valor: 'B', etiqueta: 'B' }] },
      { id: 'va', texto: 'Varias', tipo: 'varias' as const, opciones: [{ valor: 'A', etiqueta: 'A' }] },
      { id: 'n', texto: 'Secciones', tipo: 'numero' as const },
    ] }],
    reglas: [
      { si: { pregunta: 'si', es: true }, anadir: { ref: 'A' } },
      { si: { pregunta: 'op', es: 'B' }, anadir: { ref: 'B' } },
      { si: { pregunta: 'va', incluye: 'A' }, anadir: { ref: 'A' } },
      { si: { pregunta: 'n', mayor_que: 0 }, anadir: { ref: 'X-SEC', cantidad: { pregunta: 'n' } } },
    ],
  }
  it('aplica si_no, opcion, varias y numero; la misma ref suma', () => {
    const l = aplicarReglas(def, { si: true, op: 'B', va: ['A'], n: 3 }, f)
    expect(l.map((x) => [x.ref, x.cantidad])).toEqual([['A', 2], ['B', 1], ['X-SEC', 3]])
  })
  it('número 0, negativo o decimal no añade nada', () => {
    for (const n of [0, -2, 1.5]) expect(aplicarReglas(def, { n }, f)).toEqual([])
  })
  it('rechaza reglas a preguntas inexistentes y preguntas repetidas', () => {
    const r = validarPlantilla({ ...def, reglas: [{ si: { pregunta: 'zz', es: true }, anadir: { ref: 'A' } }] })
    expect(r.ok).toBe(false)
    const p = def.pasos[0]
    expect(validarPlantilla({ ...def, pasos: [{ ...p, preguntas: [p.preguntas[0], p.preguntas[0]] }] }).ok).toBe(false)
  })
})

describe('revisión final', () => {
  it('cuotas y recargos repetidos no se suman (el pack ya trae la cuota)', () => {
    const f = fuente()
    const def = {
      pasos: [{ id: 'p', titulo: 'P', preguntas: [{ id: 'pk', texto: 'Pack', tipo: 'si_no' as const }, { id: 'm', texto: 'Cuota', tipo: 'si_no' as const }, { id: 'u', texto: 'Urgente', tipo: 'si_no' as const }] }],
      reglas: [
        { si: { pregunta: 'pk', es: true }, anadir: { ref: 'PK1' } },
        { si: { pregunta: 'm', es: true }, anadir: { ref: 'R' } },
        { si: { pregunta: 'u', es: true }, anadir: { ref: 'X-URG' } },
        { si: { pregunta: 'u', es: true }, anadir: { ref: 'X-URG' } },
      ],
    }
    const l = aplicarReglas(def, { pk: true, m: true, u: true }, f)
    expect(l.map((x) => [x.ref, x.cantidad])).toEqual([['PK1', 1], ['R', 1], ['X-URG', 1]])
  })
})

describe('descuento o promoción', () => {
  it('da el total antes del descuento y el precio final', () => {
    const r = calcular(BASE, cond({ incluye_impuestos: true, impuesto_pct: null, mostrar_impuestos: false }), { tipo: 'importe', valor: 2000 })
    expect(r).toMatchObject({ total_sin_descuento: 20000, descuento: 2000, total_unico: 18000 })
    const s = calcular(BASE, cond(), { tipo: 'pct', valor: 1000 })
    expect(s).toMatchObject({ total_sin_descuento: 24200, total_unico: 21780 })
  })
})

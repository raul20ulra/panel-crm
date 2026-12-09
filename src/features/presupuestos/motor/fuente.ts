// Fuente de precios: archivo JSON de tarifas que se sube desde el panel (se valida con Zod).
import { z } from 'zod'
import { ESTADO_OK, type Condiciones, type Linea, type Ref } from './tipos'

export const MAX_FUENTE_BYTES = 256 * 1024

const precio = z.number().min(0).lt(1e10).nullable()

const item = z.looseObject({
  id: z.string().trim().min(1).max(40),
  nombre: z.string().trim().min(1).max(160),
  unidad: z.string().max(40),
  precio,
  estado: z.string().min(1).max(40),
  precio_minimo: z.boolean().nullish(),
  incluye: z.array(z.string().max(300)).max(50).optional(),
})

const pack = z.looseObject({
  id: z.string().trim().min(1).max(40),
  nombre: z.string().trim().min(1).max(160),
  partidas: z.array(z.string()).max(40),
  recurrentes: z.array(z.string()).max(40).default([]),
  precio_cerrado: precio,
  estado: z.string().min(1).max(40),
})

const pct = z.number().min(0).max(100).nullable()

const esquemaFuente = z.looseObject({
  version: z.string().max(60).optional(),
  moneda: z.string().regex(/^[A-Z]{3}$/).nullable(),
  impuestos: z.looseObject({
    precios_incluyen_impuestos: z.boolean().nullable(),
    tipo_pct: pct.optional(),
    mostrar_al_cliente: z.boolean().optional(),
  }),
  condiciones: z.looseObject({
    anticipo_pct: pct,
    validez_presupuesto_dias: z.number().int().min(1).max(365).nullable(),
    aparte_siempre: z.array(z.string().max(200)).max(30).default([]),
  }),
  partidas: z.array(item).max(500),
  extras: z.array(item).max(500).default([]),
  recurrentes: z.array(item).max(500).default([]),
  packs: z.array(pack).max(200).default([]),
})

export type Fuente = z.output<typeof esquemaFuente>
type Item = z.output<typeof item>

export function validarFuente(json: unknown): { ok: true; fuente: Fuente } | { ok: false; errores: string[] } {
  let tam = 0
  try {
    tam = new TextEncoder().encode(JSON.stringify(json) ?? '').length
  } catch {
    return { ok: false, errores: ['No es un JSON válido'] }
  }
  if (tam > MAX_FUENTE_BYTES) return { ok: false, errores: ['El archivo pasa de 256 KB'] }
  const r = esquemaFuente.safeParse(json)
  if (!r.success) {
    return { ok: false, errores: r.error.issues.slice(0, 10).map((i) => `${i.path.join('.') || 'raíz'}: ${i.message}`) }
  }
  const f = r.data
  const ids = [...f.partidas, ...f.extras, ...f.recurrentes, ...f.packs].map((x) => x.id)
  const repetidos = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
  if (repetidos.length) return { ok: false, errores: [`ID repetido: ${repetidos.join(', ')}`] }
  return { ok: true, fuente: f }
}

const cent = (euros: number) => Math.round(euros * 100)

function buscar(ref: Ref, f: Fuente): { it: Item; grupo: 'partida' | 'extra' | 'recurrente' } | null {
  const p = f.partidas.find((x) => x.id === ref)
  if (p) return { it: p, grupo: 'partida' }
  const e = f.extras.find((x) => x.id === ref)
  if (e) return { it: e, grupo: 'extra' }
  const r = f.recurrentes.find((x) => x.id === ref)
  if (r) return { it: r, grupo: 'recurrente' }
  return null
}

/** Una referencia de la fuente → línea (cantidad 1). Sin estado CONFIRMADO, precio_cent = null. */
export function resolver(ref: Ref, f: Fuente): Linea {
  const pk = f.packs.find((x) => x.id === ref)
  if (pk) {
    const ok = pk.estado === ESTADO_OK && pk.precio_cerrado !== null
    const sug = pk.precio_cerrado === null ? null : cent(pk.precio_cerrado)
    return { ref, nombre: pk.nombre, tipo: 'unico', cantidad: 1, precio_cent: ok ? sug : null, sugerido_cent: sug, manual: false, estado: pk.estado }
  }
  const b = buscar(ref, f)
  if (!b) return { ref, nombre: ref, tipo: 'unico', cantidad: 1, precio_cent: null, manual: false, estado: 'NO_ENCONTRADA' }
  const { it, grupo } = b
  const porcentaje = it.unidad === 'porcentaje' || it.unidad === '%'
  const tipo = porcentaje ? 'porcentaje' : grupo === 'recurrente' || it.unidad === 'mes' ? 'mensual' : 'unico'
  const sug = it.precio === null ? null : porcentaje ? Math.round(it.precio * 100) : cent(it.precio)
  const ok = it.estado === ESTADO_OK
  return {
    ref, nombre: it.nombre, tipo, cantidad: 1,
    precio_cent: ok ? sug : null, sugerido_cent: sug, manual: false, estado: it.estado,
    ...(it.precio_minimo ? { minimo: true } : {}),
  }
}

/** Pack con precio cerrado confirmado → 1 línea; si no, sus partidas y cuotas por separado. */
export function expandirPack(id: Ref, f: Fuente): Linea[] {
  const pk = f.packs.find((x) => x.id === id)
  if (!pk) return [resolver(id, f)]
  if (pk.estado === ESTADO_OK && pk.precio_cerrado !== null) {
    return [resolver(id, f), ...pk.recurrentes.map((r) => resolver(r, f))]
  }
  return [...pk.partidas, ...pk.recurrentes].map((r) => resolver(r, f))
}

export function condicionesDe(f: Fuente): Condiciones {
  const p = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v * 100))
  return {
    moneda: f.moneda,
    impuesto_pct: p(f.impuestos.tipo_pct),
    incluye_impuestos: f.impuestos.precios_incluyen_impuestos,
    mostrar_impuestos: f.impuestos.mostrar_al_cliente ?? true,
    anticipo_pct: p(f.condiciones.anticipo_pct),
    validez_dias: f.condiciones.validez_presupuesto_dias,
    aparte_siempre: f.condiciones.aparte_siempre,
  }
}

/** Todo lo que se puede añadir a mano (para el buscador de la revisión). */
export function catalogo(f: Fuente): { ref: Ref; nombre: string; grupo: string }[] {
  return [
    ...f.packs.map((x) => ({ ref: x.id, nombre: x.nombre, grupo: 'Pack' })),
    ...f.partidas.map((x) => ({ ref: x.id, nombre: x.nombre, grupo: 'Partida' })),
    ...f.extras.map((x) => ({ ref: x.id, nombre: x.nombre, grupo: 'Extra' })),
    ...f.recurrentes.map((x) => ({ ref: x.id, nombre: x.nombre, grupo: 'Cuota mensual' })),
  ]
}

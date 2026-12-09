import type { EstadoPresupuesto } from '../../lib/tipos-bd'

export const NOMBRE_ESTADO: Record<EstadoPresupuesto, string> = {
  borrador: 'Borrador',
  enviado: 'Enviado',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
}

/** Texto de un importe («1.234,56», «1234.5», «80») → céntimos, o null si no es válido. */
export function leerEuros(s: string): number | null {
  let t = s.replace(/\s|€/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const n = Math.round(Number(t) * 100)
  return n < 1e12 ? n : null
}

/** Texto de un porcentaje («21», «7,5») → centésimas de punto, o null. */
export function leerPct(s: string): number | null {
  const t = s.replace(/\s|%/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const n = Math.round(Number(t) * 100)
  return n <= 10000 ? n : null
}

export const centAEuros = (c: number | null | undefined) => (c === null || c === undefined ? '' : (c / 100).toFixed(2).replace('.', ','))
export const centAPct = (c: number | null | undefined) => (c === null || c === undefined ? '' : String(c / 100).replace('.', ','))

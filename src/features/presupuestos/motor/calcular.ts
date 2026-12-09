// Cálculo del presupuesto. Única vía de cálculo (la base de datos guarda lo que sale de aquí).
// Orden: suma de lo único → recargos en % → descuento → impuestos. Las cuotas mensuales van aparte, sin descuento.
import { lineaUsable, MAX_CENT, type Condiciones, type Descuento, type Linea, type Resultado } from './tipos'

/** Redondeo al céntimo, mitad hacia arriba (para importes ≥ 0). */
const red = (x: number) => Math.floor(x + 0.5)

function comprobar(n: number) {
  if (!Number.isFinite(n) || n >= MAX_CENT) throw new RangeError('Importe demasiado grande')
  return n
}

const nombreDe = (l: Linea) => (l.minimo && !l.manual ? `${l.nombre} (precio mínimo: revisar)` : l.nombre)

export function calcular(lineas: Linea[], cond: Condiciones, descuento: Descuento): Resultado {
  const pendientes: string[] = []
  for (const l of lineas) if (!lineaUsable(l)) pendientes.push(nombreDe(l))

  const unicas = lineas.filter((l) => l.tipo === 'unico')
  const mensuales = lineas.filter((l) => l.tipo === 'mensual')
  const pcts = lineas.filter((l) => l.tipo === 'porcentaje')

  const suma = (ls: Linea[]) => (ls.every(lineaUsable) ? comprobar(ls.reduce((s, l) => s + red(l.precio_cent! * l.cantidad), 0)) : null)
  const subtotal = suma(unicas)
  const pctsOk = pcts.every(lineaUsable)
  const recargos = subtotal === null || !pctsOk ? null : comprobar(pcts.reduce((s, l) => s + red((subtotal * l.precio_cent! * l.cantidad) / 10000), 0))
  const antes = subtotal === null || recargos === null ? null : subtotal + recargos

  let dto = 0
  if (descuento && descuento.valor > 0) {
    if (descuento.tipo === 'pct') {
      if (descuento.valor > 10000) throw new RangeError('El descuento no puede pasar del 100 %')
      dto = antes === null ? 0 : red((antes * descuento.valor) / 10000)
    } else {
      if (antes !== null && descuento.valor > antes) throw new RangeError('El descuento no puede ser mayor que el subtotal')
      dto = descuento.valor
    }
  }
  const base = antes === null ? null : antes - dto

  let impuestoOk = true
  const impuesto = (b: number | null): number | null => {
    if (b === null) return null
    if (cond.incluye_impuestos === null) return (impuestoOk = false), null
    if (cond.impuesto_pct === null) {
      // Incluidos y sin mostrar: no hace falta el tipo. Si se suman, sí.
      if (cond.incluye_impuestos && !cond.mostrar_impuestos) return null
      return (impuestoOk = false), null
    }
    return cond.incluye_impuestos ? b - red((b * 10000) / (10000 + cond.impuesto_pct)) : red((b * cond.impuesto_pct) / 10000)
  }
  const total = (b: number | null, imp: number | null) => (b === null || !impuestoOk ? null : comprobar(cond.incluye_impuestos ? b : b + (imp ?? 0)))

  const sinDto = total(antes, impuesto(antes))
  const imp = impuesto(base)
  const mens = suma(mensuales)
  const impM = impuesto(mens)
  if (!impuestoOk) pendientes.push('Impuestos')
  if (!cond.moneda) pendientes.push('Moneda')

  return {
    subtotal_unico: subtotal,
    recargos,
    descuento: dto,
    base,
    impuesto: imp,
    total_sin_descuento: sinDto,
    total_unico: total(base, imp),
    total_mensual: mensuales.length ? total(mens, impM) : 0,
    impuesto_mensual: impM,
    pendientes,
  }
}

export function formatear(cent: number | null, moneda: string | null): string {
  if (cent === null) return 'PENDIENTE'
  const n = cent / 100
  if (!moneda) return new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda, minimumFractionDigits: 2 }).format(n)
}

export const formatearPct = (centesimas: number) =>
  `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(centesimas / 100)} %`

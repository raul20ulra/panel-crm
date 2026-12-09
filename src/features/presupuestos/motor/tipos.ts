// Motor de presupuestos: tipos comunes. TypeScript puro (sin React ni Supabase) para poder llevarlo a otras microapps.
// Todo el dinero va en céntimos enteros. Los porcentajes, en centésimas de punto (25 % = 2500).

export type Ref = string

export type TipoLinea = 'unico' | 'mensual' | 'porcentaje'

/** Estado de la cifra según la fuente. Solo 'CONFIRMADO' (o un precio manual) es usable. */
export type EstadoLinea = string

export interface Linea {
  /** Id estable de la fila en la interfaz (no afecta al cálculo). */
  uid?: string
  ref: Ref | null
  nombre: string
  tipo: TipoLinea
  cantidad: number
  /** Céntimos (o centésimas de % si tipo = 'porcentaje'). null = sin cifra usable. */
  precio_cent: number | null
  /** Precio que sugiere la fuente aunque no esté confirmado (solo informativo). */
  sugerido_cent?: number | null
  manual: boolean
  estado: EstadoLinea
  /** La fuente marca el precio como mínimo («desde»): hay que revisarlo a mano. */
  minimo?: boolean
}

export interface Condiciones {
  moneda: string | null
  impuesto_pct: number | null // centésimas de punto (21 % = 2100)
  incluye_impuestos: boolean | null
  mostrar_impuestos: boolean
  anticipo_pct: number | null // centésimas de punto
  validez_dias: number | null
  aparte_siempre: string[]
  /** Concepto del descuento o promoción («Promoción de apertura»). */
  descuento_concepto?: string | null
}

export type Descuento = { tipo: 'pct' | 'importe'; valor: number } | null

export interface Resultado {
  subtotal_unico: number | null
  recargos: number | null
  descuento: number
  base: number | null
  impuesto: number | null
  /** Total antes del descuento o promoción (para enseñar la rebaja al cliente). */
  total_sin_descuento: number | null
  total_unico: number | null
  total_mensual: number | null
  impuesto_mensual: number | null
  pendientes: string[]
}

export const MAX_CENT = 1e12

export const conUid = (l: Linea): Linea => (l.uid ? l : { ...l, uid: globalThis.crypto.randomUUID() })
export const ESTADO_OK = 'CONFIRMADO'

/** Una línea vale para enviar si tiene cifra y o es manual o está confirmada sin ser «desde». */
export const lineaUsable = (l: Linea) =>
  l.precio_cent !== null && (l.manual || (l.estado === ESTADO_OK && !l.minimo))

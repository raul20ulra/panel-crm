// Solo para tests: cifras FICTICIAS. No se importa desde la interfaz.
export const FUENTE_PRUEBA_JSON = {
  version: 'prueba',
  moneda: 'EUR',
  impuestos: { precios_incluyen_impuestos: false, tipo_pct: 21 },
  condiciones: { anticipo_pct: 30, validez_presupuesto_dias: 15, aparte_siempre: ['Dominio y hosting'] },
  partidas: [
    { id: 'A', nombre: 'Partida A', unidad: 'proyecto', precio: 100, estado: 'CONFIRMADO' },
    { id: 'B', nombre: 'Partida B', unidad: 'proyecto', precio: 50, estado: 'CONFIRMADO' },
    { id: 'P', nombre: 'Partida pendiente', unidad: 'proyecto', precio: null, estado: 'PENDIENTE' },
    { id: 'Q', nombre: 'Partida propuesta', unidad: 'proyecto', precio: 70, estado: 'PROPUESTA' },
    { id: 'M', nombre: 'Partida desde', unidad: 'proyecto', precio: 90, estado: 'CONFIRMADO', precio_minimo: true },
  ],
  extras: [
    { id: 'X-URG', nombre: 'Urgencia', unidad: 'porcentaje', precio: 10, estado: 'CONFIRMADO' },
    { id: 'X-SEC', nombre: 'Sección', unidad: 'seccion', precio: 20, estado: 'CONFIRMADO' },
  ],
  recurrentes: [{ id: 'R', nombre: 'Cuota', unidad: 'mes', precio: 30, estado: 'CONFIRMADO' }],
  packs: [
    { id: 'PK1', nombre: 'Pack cerrado', partidas: ['A', 'B'], recurrentes: ['R'], precio_cerrado: 120, estado: 'CONFIRMADO' },
    { id: 'PK2', nombre: 'Pack abierto', partidas: ['A', 'B'], recurrentes: [], precio_cerrado: 140, estado: 'PROPUESTA' },
  ],
}


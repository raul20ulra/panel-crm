import { ETAPAS, type Etapa, type Oportunidad } from '../../lib/tipos-bd'
import { vencidos } from '../crm/datos'

const SEMANA_MS = 7 * 24 * 3600 * 1000

/** Oportunidades creadas en los últimos 7 días (hasta `hoy`). */
export function nuevasSemana(ops: Oportunidad[], hoy: Date): Oportunidad[] {
  const fin = hoy.getTime()
  return ops.filter((o) => {
    const t = Date.parse(o.created_at)
    return !Number.isNaN(t) && t <= fin && fin - t < SEMANA_MS
  })
}

/** Oportunidades por etapa, siempre las 5 etapas en orden (aunque estén a 0). */
export function porEtapa(ops: Oportunidad[]): { etapa: Etapa; cantidad: number }[] {
  return ETAPAS.map((etapa) => ({ etapa, cantidad: ops.filter((o) => o.etapa === etapa).length }))
}

export type ResumenInicio = {
  vencidos: Oportunidad[]
  nuevas: Oportunidad[]
  etapas: { etapa: Etapa; cantidad: number }[]
}

export function resumenInicio(ops: Oportunidad[], hoy: Date): ResumenInicio {
  return {
    vencidos: vencidos(ops, hoy),
    nuevas: nuevasSemana(ops, hoy),
    etapas: porEtapa(ops),
  }
}

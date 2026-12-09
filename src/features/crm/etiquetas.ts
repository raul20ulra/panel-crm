import type { Etapa, Servicio, TipoActividad } from '../../lib/tipos-bd'

export const NOMBRE_ETAPA: Record<Etapa, string> = {
  nuevo: 'Nuevo',
  diagnostico: 'Diagnóstico',
  propuesta: 'Propuesta',
  ganada: 'Ganada',
  perdida: 'Perdida',
}

export const NOMBRE_SERVICIO: Record<Servicio, string> = {
  web: 'Web',
  redes: 'Redes',
  automatizacion: 'Automatización',
  microapp: 'Microapp',
  video: 'Vídeo',
  domotica: 'Domótica',
}

export const NOMBRE_ACTIVIDAD: Record<TipoActividad, string> = {
  nota: 'Nota',
  llamada: 'Llamada',
  correo: 'Correo',
  cambio_etapa: 'Cambio de etapa',
  oficina: 'Oficina',
}

export const euros = (v: number | null) =>
  v === null ? '—' : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(v)

/** 'AAAA-MM-DD' → '9 nov 2026' (sin pasar por Date para evitar desfases de zona). */
export function fechaCorta(ymd: string | null): string {
  const m = ymd ? /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd) : null
  if (!m) return '—'
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  return `${+m[3]} ${meses[+m[2] - 1]} ${m[1]}`
}

export function fechaHora(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })
}

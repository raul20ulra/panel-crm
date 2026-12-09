// Tipos de las tablas, sacados de supabase/migrations/*.sql (crm, puente y endurecer_permisos).

export const ETAPAS = ['nuevo', 'diagnostico', 'propuesta', 'ganada', 'perdida'] as const
export type Etapa = (typeof ETAPAS)[number]

export const SERVICIOS = ['web', 'redes', 'automatizacion', 'microapp', 'video', 'domotica'] as const
export type Servicio = (typeof SERVICIOS)[number]

export const TIPOS_ACTIVIDAD = ['nota', 'llamada', 'correo', 'cambio_etapa', 'oficina'] as const
export type TipoActividad = (typeof TIPOS_ACTIVIDAD)[number]

export const TIPOS_ORDEN = ['crear', 'aprobar', 'rechazar', 'cancelar', 'responder'] as const
export type TipoOrden = (typeof TIPOS_ORDEN)[number]

export type EstadoOrden = 'pendiente' | 'procesando' | 'procesada' | 'error'

interface Fechas {
  created_at: string
  updated_at: string
}

export interface Cliente extends Fechas {
  id: string
  owner_id: string
  nombre: string
  empresa: string | null
  email: string | null
  telefono: string | null
  sector: string | null
  origen: string | null
  notas: string | null
}

export interface Oportunidad extends Fechas {
  id: string
  owner_id: string
  cliente_id: string
  titulo: string
  servicios: Servicio[]
  etapa: Etapa
  valor_estimado: number | null
  proximo_paso: string | null
  proximo_paso_fecha: string | null // 'AAAA-MM-DD'
  notas: string | null
}

export interface Actividad extends Fechas {
  id: string
  owner_id: string
  cliente_id: string
  oportunidad_id: string | null
  tipo: TipoActividad
  texto: string
  fecha: string
}

export interface OficinaOrden extends Fechas {
  id: string
  owner_id: string
  tipo: TipoOrden
  tarea_id: string | null
  rol: string | null
  orden: string | null
  proyecto: string | null
  oportunidad_id: string | null
  estado: EstadoOrden
  resultado: string | null
}

export interface OficinaTarea extends Fechas {
  id: string
  owner_id: string
  rol: string
  nombre: string | null
  orden: string | null
  proyecto: string | null
  estado: string
  progreso: unknown
  resultado: string | null
  aprobacion: string | null
  origen: string | null
  oportunidad_id: string | null
}

// --- Presupuestador (20261121120000_presupuestos.sql) ---
export const ESTADOS_PRESUPUESTO = ['borrador', 'enviado', 'aceptado', 'rechazado'] as const
export type EstadoPresupuesto = (typeof ESTADOS_PRESUPUESTO)[number]

export interface TarifasFuente extends Fechas {
  id: string
  owner_id: string
  nombre: string
  version: string | null
  datos: unknown
  activa: boolean
}

export interface PlantillaPresupuesto extends Fechas {
  id: string
  owner_id: string
  clave: string
  nombre: string
  definicion: unknown
  fuente_id: string | null
}

export interface Presupuesto extends Fechas {
  id: string
  owner_id: string
  numero: string
  cliente_id: string
  oportunidad_id: string | null
  plantilla_id: string | null
  estado: EstadoPresupuesto
  respuestas: Record<string, unknown>
  lineas: unknown[]
  condiciones: Record<string, unknown>
  descuento_tipo: 'pct' | 'importe' | null
  descuento_valor: number
  fecha: string // 'AAAA-MM-DD'
  valido_hasta: string | null
  notas: string | null
  total_unico_cent: number | null
  total_mensual_cent: number | null
  enviado_at: string | null
}

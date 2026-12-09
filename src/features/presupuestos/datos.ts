// Datos del presupuestador. Límites = supabase/migrations/20261121120000_presupuestos.sql.
// owner_id y numero nunca se envían (los pone la base). Los totales se recalculan siempre aquí con el motor.
import { z } from 'zod'
import { supabase } from '../../lib/supabase'
import {
  ETAPAS, ESTADOS_PRESUPUESTO,
  type EstadoPresupuesto, type Oportunidad, type PlantillaPresupuesto, type Presupuesto, type TarifasFuente,
} from '../../lib/tipos-bd'
import { moverEtapa } from '../crm/datos'
import { calcular } from './motor/calcular'
import { validarFuente, type Fuente } from './motor/fuente'
import { PLANTILLA_RSA, validarPlantilla } from './motor/plantilla'
import { MAX_CENT, type Condiciones, type Descuento, type Linea, type Resultado } from './motor/tipos'

function fallo(que: string): never {
  throw new Error(`No se pudo ${que}`)
}
function datosOFallo<T>(r: { data: T | null; error: unknown }, que: string): T {
  if (r.error || r.data === null) fallo(que)
  return r.data
}
const uuid = (id: unknown) => {
  if (!z.uuid().safeParse(id).success) throw new Error('Datos no válidos')
  return id as string
}

// --- Validación ---
const cent = z.number().int().min(0).lt(MAX_CENT)
const esquemaLinea = z.object({
  uid: z.string().max(40).optional(),
  ref: z.string().max(40).nullable(),
  nombre: z.string().trim().min(1).max(160),
  tipo: z.enum(['unico', 'mensual', 'porcentaje']),
  cantidad: z.number().int().min(1).max(9999),
  precio_cent: cent.nullable(),
  sugerido_cent: cent.nullish(),
  manual: z.boolean(),
  estado: z.string().min(1).max(40),
  minimo: z.boolean().optional(),
})
const pct = z.number().int().min(0).max(10000).nullable()
const esquemaCondiciones = z.object({
  moneda: z.string().regex(/^[A-Z]{3}$/).nullable(),
  impuesto_pct: pct,
  incluye_impuestos: z.boolean().nullable(),
  mostrar_impuestos: z.boolean(),
  anticipo_pct: pct,
  validez_dias: z.number().int().min(1).max(365).nullable(),
  aparte_siempre: z.array(z.string().max(200)).max(30),
  descuento_concepto: z.string().trim().max(120).nullish().transform((s) => (s ? s : null)),
})
const esFecha = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}
const fecha = z.string().refine(esFecha, 'Fecha no válida')
const respuesta = z.union([z.string().max(200), z.array(z.string().max(60)).max(60), z.boolean(), z.number().finite()])

const esquemaBorrador = z.object({
  id: z.uuid().optional(),
  cliente_id: z.uuid(),
  oportunidad_id: z.uuid().nullable(),
  plantilla_id: z.uuid().nullable(),
  respuestas: z.record(z.string().max(40), respuesta),
  lineas: z.array(esquemaLinea).max(200),
  condiciones: esquemaCondiciones,
  descuento: z.object({ tipo: z.enum(['pct', 'importe']), valor: cent }).nullable(),
  fecha,
  valido_hasta: fecha.nullable(),
  notas: z.string().trim().max(4000).nullable().transform((s) => (s ? s : null)),
}).refine((b) => !b.valido_hasta || b.valido_hasta >= b.fecha, { message: 'La vigencia no puede ser anterior a la fecha', path: ['valido_hasta'] })

export type Borrador = z.input<typeof esquemaBorrador>

export function validarBorrador(b: unknown): { ok: true; datos: z.output<typeof esquemaBorrador> } | { ok: false; errores: Record<string, string> } {
  const r = esquemaBorrador.safeParse(b)
  if (r.success) return { ok: true, datos: r.data }
  const errores: Record<string, string> = {}
  for (const i of r.error.issues) errores[String(i.path[0] ?? '_')] ??= i.message
  return { ok: false, errores }
}

/** Calcula sin lanzar: un descuento imposible se devuelve como error para la interfaz. */
export function calcularSeguro(lineas: Linea[], cond: Condiciones, d: Descuento): { ok: true; r: Resultado } | { ok: false; error: string } {
  try {
    return { ok: true, r: calcular(lineas, cond, d) }
  } catch (e) {
    return { ok: false, error: e instanceof RangeError ? e.message : 'No se pudo calcular' }
  }
}

// --- Tarifas ---
export async function importarFuente(json: unknown, nombre: string): Promise<TarifasFuente> {
  const v = validarFuente(json)
  if (!v.ok) throw new Error(`Tarifas no válidas: ${v.errores.join('; ')}`)
  const n = z.string().trim().min(1).max(120).safeParse(nombre)
  if (!n.success) throw new Error('Datos no válidos')
  const t = supabase.from('tarifas_fuentes')
  // Se guarda inactiva; si la activación falla, la versión anterior sigue activa.
  const nueva: TarifasFuente = datosOFallo(await t.insert({ nombre: n.data, version: v.fuente.version ?? null, datos: json, activa: false }).select().single(), 'guardar las tarifas')
  // Activar = una sola transacción en la base (activar_fuente): nunca queda el usuario sin tarifas activas.
  const r = await supabase.rpc('activar_fuente', { p_id: nueva.id })
  if (r.error) fallo('activar las tarifas')
  return { ...nueva, activa: true }
}

export async function listarFuentes(): Promise<TarifasFuente[]> {
  return datosOFallo(await supabase.from('tarifas_fuentes').select('id, nombre, version, activa, created_at, updated_at, owner_id, datos').order('created_at', { ascending: false }), 'cargar las tarifas')
}

/** La fuente activa ya validada, o null si no hay ninguna (o la guardada no es válida). */
export async function fuenteActiva(): Promise<{ fila: TarifasFuente; fuente: Fuente } | null> {
  const r = await supabase.from('tarifas_fuentes').select('*').eq('activa', true).maybeSingle()
  if (r.error) fallo('cargar las tarifas')
  if (!r.data) return null
  const v = validarFuente(r.data.datos)
  return v.ok ? { fila: r.data, fuente: v.fuente } : null
}

// --- Plantillas ---
export async function listarPlantillas(): Promise<PlantillaPresupuesto[]> {
  return datosOFallo(await supabase.from('presupuesto_plantillas').select('*').order('nombre'), 'cargar las plantillas')
}

export async function asegurarPlantillaRsa(): Promise<PlantillaPresupuesto> {
  const r = await supabase.from('presupuesto_plantillas').select('*').eq('clave', 'rsa').maybeSingle()
  if (r.error) fallo('cargar las plantillas')
  if (r.data) return r.data
  return datosOFallo(
    await supabase.from('presupuesto_plantillas').insert({ clave: 'rsa', nombre: 'RSA Design', definicion: PLANTILLA_RSA }).select().single(),
    'crear la plantilla',
  )
}

export async function guardarPlantilla(p: { id?: string; clave: string; nombre: string; definicion: unknown }): Promise<PlantillaPresupuesto> {
  const v = validarPlantilla(p.definicion)
  if (!v.ok) throw new Error(`Plantilla no válida: ${v.errores.join('; ')}`)
  const d = z.object({ clave: z.string().regex(/^[a-z0-9-]{1,60}$/), nombre: z.string().trim().min(1).max(120) }).safeParse(p)
  if (!d.success) throw new Error('Datos no válidos')
  const fila = { clave: d.data.clave, nombre: d.data.nombre, definicion: p.definicion }
  const t = supabase.from('presupuesto_plantillas')
  const r = p.id ? await t.update(fila).eq('id', uuid(p.id)).select().single() : await t.insert(fila).select().single()
  return datosOFallo(r, 'guardar la plantilla')
}

// --- Presupuestos ---
export async function listarPresupuestos(filtro: { estado?: EstadoPresupuesto; cliente_id?: string; oportunidad_id?: string } = {}): Promise<Presupuesto[]> {
  let q = supabase.from('presupuestos').select('*').order('created_at', { ascending: false })
  if (filtro.estado) q = q.eq('estado', z.enum(ESTADOS_PRESUPUESTO).parse(filtro.estado))
  if (filtro.cliente_id) q = q.eq('cliente_id', uuid(filtro.cliente_id))
  if (filtro.oportunidad_id) q = q.eq('oportunidad_id', uuid(filtro.oportunidad_id))
  return datosOFallo(await q, 'cargar los presupuestos')
}

export async function leerPresupuesto(id: string): Promise<Presupuesto | null> {
  if (!z.uuid().safeParse(id).success) return null
  const r = await supabase.from('presupuestos').select('*').eq('id', id).maybeSingle()
  if (r.error) fallo('cargar el presupuesto')
  return r.data
}

/** Guarda un borrador con los totales recalculados aquí (nunca los que vengan de fuera). */
export async function guardarBorrador(b: Borrador): Promise<Presupuesto> {
  const v = validarBorrador(b)
  if (!v.ok) throw new Error(`Datos no válidos: ${Object.keys(v.errores).join(', ')}`)
  const { id, descuento, ...d } = v.datos
  const c = calcularSeguro(d.lineas, d.condiciones, descuento)
  if (!c.ok) throw new Error(c.error)
  const fila = {
    ...d,
    descuento_tipo: descuento?.tipo ?? null,
    descuento_valor: descuento?.valor ?? 0,
    total_unico_cent: c.r.total_unico,
    total_mensual_cent: c.r.total_mensual,
  }
  const t = supabase.from('presupuestos')
  const r = id ? await t.update(fila).eq('id', id).select().single() : await t.insert(fila).select().single()
  return datosOFallo(r, 'guardar el presupuesto')
}

export const descuentoDe = (p: Pick<Presupuesto, 'descuento_tipo' | 'descuento_valor'>): Descuento =>
  p.descuento_tipo ? { tipo: p.descuento_tipo, valor: p.descuento_valor } : null

/** Qué impide enviar (vacío = se puede). */
export function motivosNoEnviar(p: { lineas: unknown; condiciones: unknown } & Pick<Presupuesto, 'descuento_tipo' | 'descuento_valor' | 'valido_hasta'>): string[] {
  const lineas = z.array(esquemaLinea).safeParse(p.lineas)
  const cond = esquemaCondiciones.safeParse(p.condiciones)
  if (!lineas.success || !cond.success) return ['Datos del presupuesto no válidos']
  const motivos: string[] = []
  if (lineas.data.length === 0) motivos.push('No hay líneas')
  const c = calcularSeguro(lineas.data, cond.data, descuentoDe(p))
  if (!c.ok) motivos.push(c.error)
  else motivos.push(...c.r.pendientes.map((x) => `Falta precio o dato: ${x}`))
  if (!p.valido_hasta) motivos.push('Falta la fecha de validez')
  return motivos
}

export async function cambiarEstado(id: string, estado: EstadoPresupuesto): Promise<Presupuesto> {
  const e = z.enum(ESTADOS_PRESUPUESTO).safeParse(estado)
  if (!e.success) throw new Error('Datos no válidos')
  return datosOFallo(await supabase.from('presupuestos').update({ estado: e.data }).eq('id', uuid(id)).select().single(), 'cambiar el estado')
}

export async function registrarActividad(a: { cliente_id: string; oportunidad_id: string | null; texto: string }): Promise<void> {
  const texto = a.texto.trim().slice(0, 4000)
  const { error } = await supabase.from('actividades').insert({ cliente_id: uuid(a.cliente_id), oportunidad_id: a.oportunidad_id ? uuid(a.oportunidad_id) : null, tipo: 'correo', texto })
  if (error) fallo('registrar la actividad')
}

/** La oportunidad solo vale si es de ese cliente (un enlace viejo o manipulado no la cruza con otro). */
export const oportunidadValida = (ops: Pick<Oportunidad, 'id' | 'cliente_id'>[], clienteId: string, opId: string) =>
  ops.some((o) => o.id === opId && o.cliente_id === clienteId) ? opId : null

/** Tras enviar: oportunidad a «propuesta» si estaba antes, y actividad en el historial. */
export async function efectosDeEnvio(p: Presupuesto, op: Oportunidad | null): Promise<void> {
  if (op && ETAPAS.indexOf(op.etapa) < ETAPAS.indexOf('propuesta')) await moverEtapa(op.id, 'propuesta')
  await registrarActividad({ cliente_id: p.cliente_id, oportunidad_id: p.oportunidad_id, texto: `Presupuesto ${p.numero} enviado` })
}

export async function enviar(id: string): Promise<Presupuesto> {
  const p = await leerPresupuesto(id)
  if (!p) fallo('encontrar el presupuesto')
  const motivos = motivosNoEnviar(p)
  if (motivos.length) throw new Error(motivos.join(' · '))
  return cambiarEstado(id, 'enviado')
}

export const sumarDias = (ymd: string, dias: number) => {
  const [a, m, d] = ymd.split('-').map(Number)
  const f = new Date(Date.UTC(a, m - 1, d + dias))
  return f.toISOString().slice(0, 10)
}

export const hoyYmd = (hoy: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}`
}

export async function duplicar(id: string, hoy: Date): Promise<Presupuesto> {
  const p = await leerPresupuesto(id)
  if (!p) fallo('encontrar el presupuesto')
  const cond = esquemaCondiciones.parse(p.condiciones)
  const f = hoyYmd(hoy)
  return guardarBorrador({
    cliente_id: p.cliente_id, oportunidad_id: p.oportunidad_id, plantilla_id: p.plantilla_id,
    respuestas: p.respuestas as Borrador['respuestas'], lineas: p.lineas as Linea[], condiciones: cond,
    descuento: descuentoDe(p), fecha: f, valido_hasta: cond.validez_dias ? sumarDias(f, cond.validez_dias) : null, notas: p.notas,
  })
}

export async function borrarBorrador(id: string): Promise<void> {
  const r = await supabase.from('presupuestos').delete().eq('id', uuid(id)).eq('estado', 'borrador').select('id')
  const b = datosOFallo(r, 'borrar el presupuesto')
  if (b.length !== 1) fallo('borrar el presupuesto')
}

/** Caducado = enviado y la vigencia ya pasó (el mismo día aún vale). */
export const estaCaducado = (p: Pick<Presupuesto, 'estado' | 'valido_hasta'>, hoy: Date) =>
  p.estado === 'enviado' && p.valido_hasta !== null && p.valido_hasta < hoyYmd(hoy)

export const leerLineas = (p: Pick<Presupuesto, 'lineas'>): Linea[] => {
  const r = z.array(esquemaLinea).safeParse(p.lineas)
  return r.success ? r.data : []
}
export const leerCondiciones = (p: Pick<Presupuesto, 'condiciones'>): Condiciones | null => {
  const r = esquemaCondiciones.safeParse(p.condiciones)
  return r.success ? r.data : null
}

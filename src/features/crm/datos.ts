// Datos del CRM. Sin interfaz. Límites y enumerados = supabase/migrations/20261108200000_crm.sql.
// owner_id nunca se envía: la base lo pone (default auth.uid()) y la RLS lo exige.
import { z } from 'zod'
import { supabase } from '../../lib/supabase'
import {
  ETAPAS, SERVICIOS,
  type Actividad, type Cliente, type Etapa, type Oportunidad,
} from '../../lib/tipos-bd'

// --- Validación (char_length cuenta caracteres Unicode, no unidades UTF-16 ni bytes) ---
const largo = (s: string) => [...s].length

const obligatorio = (max: number) =>
  z.string().trim().refine((s) => largo(s) >= 1, 'Obligatorio').refine((s) => largo(s) <= max, `Máximo ${max} caracteres`)

// Opcional: vacío o ausente → null (la columna admite null)
const opcional = (max: number) =>
  z.string().trim().refine((s) => largo(s) <= max, `Máximo ${max} caracteres`)
    .nullish().transform((s) => (s ? s : null))

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/i // mismo patrón que la base

const esFecha = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

const esquemaCliente = z.object({
  id: z.uuid().optional(),
  nombre: obligatorio(120),
  empresa: opcional(120),
  email: z.string().trim().refine((s) => largo(s) <= 254 && EMAIL.test(s), 'Correo no válido')
    .nullish().or(z.literal('')).transform((s) => (s ? s : null)),
  telefono: opcional(40),
  sector: opcional(120),
  origen: opcional(120),
  notas: opcional(4000),
})

const esquemaOportunidad = z.object({
  id: z.uuid().optional(),
  cliente_id: z.uuid(),
  titulo: obligatorio(160),
  servicios: z.array(z.enum(SERVICIOS)).max(SERVICIOS.length).default([]),
  etapa: z.enum(ETAPAS).default('nuevo'),
  // numeric(12,2) >= 0: hasta 10 cifras enteras y 2 decimales
  valor_estimado: z.number().min(0).lt(1e10).multipleOf(0.01).nullish().transform((v) => v ?? null),
  proximo_paso: opcional(500),
  proximo_paso_fecha: z.string().refine(esFecha, 'Fecha no válida').nullish().transform((v) => v ?? null),
  notas: opcional(4000),
})

export type EntradaCliente = z.input<typeof esquemaCliente>
export type DatosCliente = z.output<typeof esquemaCliente>
export type EntradaOportunidad = z.input<typeof esquemaOportunidad>
export type DatosOportunidad = z.output<typeof esquemaOportunidad>

export type Validacion<T> = { ok: true; datos: T } | { ok: false; errores: Record<string, string> }

function validar<T extends z.ZodType>(esquema: T, entrada: unknown): Validacion<z.output<T>> {
  const r = esquema.safeParse(entrada)
  if (r.success) return { ok: true, datos: r.data }
  const errores: Record<string, string> = {}
  for (const i of r.error.issues) errores[String(i.path[0] ?? '_')] ??= i.message
  return { ok: false, errores }
}

export const validarCliente = (c: unknown) => validar(esquemaCliente, c)
export const validarOportunidad = (o: unknown) => validar(esquemaOportunidad, o)


// --- Acceso a datos (errores genéricos hacia la interfaz) ---
function fallo(que: string): never {
  throw new Error(`No se pudo ${que}`)
}

function datosOFallo<T>(r: { data: T | null; error: unknown }, que: string): T {
  if (r.error || r.data === null) fallo(que)
  return r.data
}

function exigir<T>(v: Validacion<T>): T {
  if (!v.ok) throw new Error(`Datos no válidos: ${Object.keys(v.errores).join(', ')}`)
  return v.datos
}

// Quita lo que tiene significado en filtros PostgREST (coma, paréntesis, comodines).
// El punto pasa a `_` (comodín de un carácter en ilike): así «gmail.com» sigue encontrando el correo
// sin meter un punto en el filtro `or`.
export const limpiarBusqueda = (b: string) =>
  b.replace(/[%_*\\,()"']/g, ' ').trim().slice(0, 120).replace(/\./g, '_')

export async function listarClientes(busqueda?: string): Promise<Cliente[]> {
  let q = supabase.from('clientes').select('*').order('nombre')
  const t = busqueda ? limpiarBusqueda(busqueda) : ''
  if (t) q = q.or(`nombre.ilike.%${t}%,empresa.ilike.%${t}%,email.ilike.%${t}%`)
  return datosOFallo(await q, 'cargar los clientes')
}

export async function guardarCliente(c: EntradaCliente): Promise<Cliente> {
  const { id, ...campos } = exigir(validarCliente(c))
  const t = supabase.from('clientes')
  const r = id
    ? await t.update(campos).eq('id', id).select().single()
    : await t.insert(campos).select().single()
  return datosOFallo(r, 'guardar el cliente')
}

// Borrado definitivo: la base borra en cascada sus oportunidades y su historial (RLS: solo los propios).
export async function borrarCliente(id: string): Promise<void> {
  if (!z.uuid().safeParse(id).success) throw new Error('Datos no válidos')
  const r = await supabase.from('clientes').delete().eq('id', id).select('id')
  const borrados = datosOFallo(r, 'borrar el cliente')
  if (borrados.length !== 1) fallo('borrar el cliente')
}

export async function listarOportunidades(): Promise<Oportunidad[]> {
  const r = await supabase.from('oportunidades').select('*').order('created_at', { ascending: false })
  return datosOFallo(r, 'cargar las oportunidades')
}

export async function guardarOportunidad(o: EntradaOportunidad): Promise<Oportunidad> {
  const { id, ...campos } = exigir(validarOportunidad(o))
  const t = supabase.from('oportunidades')
  const r = id
    ? await t.update(campos).eq('id', id).select().single()
    : await t.insert(campos).select().single()
  return datosOFallo(r, 'guardar la oportunidad')
}

// El historial («nuevo → propuesta») lo escribe el trigger de la base.
export async function moverEtapa(id: string, etapa: Etapa): Promise<Oportunidad> {
  const v = z.object({ id: z.uuid(), etapa: z.enum(ETAPAS) }).safeParse({ id, etapa })
  if (!v.success) throw new Error('Datos no válidos')
  const r = await supabase.from('oportunidades').update({ etapa: v.data.etapa }).eq('id', v.data.id).select().single()
  return datosOFallo(r, 'mover la oportunidad')
}

export async function actividadesDe(clienteId: string): Promise<Actividad[]> {
  if (!z.uuid().safeParse(clienteId).success) throw new Error('Datos no válidos')
  const r = await supabase.from('actividades').select('*').eq('cliente_id', clienteId).order('fecha', { ascending: false })
  return datosOFallo(r, 'cargar el historial')
}

// Próximo paso con fecha anterior a hoy (día local) y oportunidad aún abierta.
export function vencidos(ops: Oportunidad[], hoy: Date): Oportunidad[] {
  const p = (n: number) => String(n).padStart(2, '0')
  const hoyYmd = `${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}`
  return ops.filter((o) => o.proximo_paso_fecha !== null && o.proximo_paso_fecha < hoyYmd && o.etapa !== 'ganada' && o.etapa !== 'perdida')
}

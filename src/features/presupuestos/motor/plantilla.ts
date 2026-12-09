// Plantilla = flujo (pasos y preguntas) + reglas que convierten respuestas en líneas.
// Otro tipo de negocio = otra plantilla + otra fuente; el motor no cambia.
import { z } from 'zod'
import { expandirPack, resolver, type Fuente } from './fuente'
import type { Linea } from './tipos'

export const MAX_PLANTILLA_BYTES = 64 * 1024

const id = z.string().trim().regex(/^[a-z0-9_-]{1,40}$/i, 'ID: letras, números, _ o -')

const pregunta = z.object({
  id,
  texto: z.string().trim().min(1).max(200),
  ayuda: z.string().max(400).optional(),
  tipo: z.enum(['si_no', 'opcion', 'varias', 'numero']),
  opciones: z.array(z.object({ valor: z.string().min(1).max(60), etiqueta: z.string().min(1).max(160) })).max(40).optional(),
  min: z.number().int().min(0).max(9999).optional(),
  max: z.number().int().min(0).max(9999).optional(),
})

const regla = z.object({
  si: z.object({
    pregunta: id,
    es: z.union([z.string(), z.boolean()]).optional(),
    incluye: z.string().optional(),
    mayor_que: z.number().optional(),
  }),
  anadir: z.object({
    ref: z.string().min(1).max(40),
    cantidad: z.union([z.number().int().min(1).max(9999), z.object({ pregunta: id })]).default(1),
  }),
})

const esquema = z.object({
  pasos: z.array(z.object({ id, titulo: z.string().trim().min(1).max(120), preguntas: z.array(pregunta).min(1).max(30) })).min(1).max(30),
  reglas: z.array(regla).max(500),
})

export type DefinicionPlantilla = z.input<typeof esquema>
export type Pregunta = z.output<typeof pregunta>
export type Respuestas = Record<string, string | string[] | boolean | number>

export function validarPlantilla(json: unknown): { ok: true; def: z.output<typeof esquema> } | { ok: false; errores: string[] } {
  let tam = 0
  try {
    tam = new TextEncoder().encode(JSON.stringify(json) ?? '').length
  } catch {
    return { ok: false, errores: ['No es un JSON válido'] }
  }
  if (tam > MAX_PLANTILLA_BYTES) return { ok: false, errores: ['La plantilla pasa de 64 KB'] }
  const r = esquema.safeParse(json)
  if (!r.success) return { ok: false, errores: r.error.issues.slice(0, 10).map((i) => `${i.path.join('.') || 'raíz'}: ${i.message}`) }
  const errores: string[] = []
  const pasos = r.data.pasos.map((p) => p.id)
  const preguntas = r.data.pasos.flatMap((p) => p.preguntas)
  const ids = preguntas.map((p) => p.id)
  const rep = (xs: string[]) => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))]
  if (rep(pasos).length) errores.push(`Paso repetido: ${rep(pasos).join(', ')}`)
  if (rep(ids).length) errores.push(`Pregunta repetida: ${rep(ids).join(', ')}`)
  for (const p of preguntas) {
    if ((p.tipo === 'opcion' || p.tipo === 'varias') && !p.opciones?.length) errores.push(`La pregunta ${p.id} necesita opciones`)
  }
  for (const g of r.data.reglas) {
    if (!ids.includes(g.si.pregunta)) errores.push(`Regla con pregunta inexistente: ${g.si.pregunta}`)
    const c = g.anadir.cantidad
    if (typeof c === 'object' && !ids.includes(c.pregunta)) errores.push(`Cantidad de pregunta inexistente: ${c.pregunta}`)
  }
  return errores.length ? { ok: false, errores } : { ok: true, def: r.data }
}

function cumple(si: z.output<typeof regla>['si'], v: Respuestas[string] | undefined): boolean {
  if (v === undefined) return false
  if (si.es !== undefined) return v === si.es
  if (si.incluye !== undefined) return Array.isArray(v) && v.includes(si.incluye)
  if (si.mayor_que !== undefined) return typeof v === 'number' && v > si.mayor_que
  return v === true
}

const cantidadValida = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 9999 ? n : 0)

/** Respuestas → líneas propuestas (Raúl las revisa después). La misma referencia dos veces suma cantidades. */
export function aplicarReglas(def: DefinicionPlantilla, respuestas: Respuestas, fuente: Fuente): Linea[] {
  const v = validarPlantilla(def)
  if (!v.ok) throw new Error('Plantilla no válida')
  const salida: Linea[] = []
  const anadir = (l: Linea) => {
    const ya = l.ref ? salida.find((x) => x.ref === l.ref) : undefined
    if (ya && (l.tipo === 'mensual' || l.tipo === 'porcentaje')) return // una cuota o un recargo no se cobran dos veces
    if (ya) ya.cantidad = Math.min(9999, ya.cantidad + l.cantidad)
    else salida.push(l)
  }
  for (const g of v.def.reglas) {
    if (!cumple(g.si, respuestas[g.si.pregunta])) continue
    const c = g.anadir.cantidad
    const n = typeof c === 'number' ? c : cantidadValida(respuestas[c.pregunta])
    if (n < 1) continue
    const esPack = fuente.packs.some((p) => p.id === g.anadir.ref)
    const lineas = esPack ? expandirPack(g.anadir.ref, fuente) : [resolver(g.anadir.ref, fuente)]
    for (const l of lineas) anadir({ ...l, cantidad: l.tipo === 'porcentaje' ? 1 : n })
  }
  return salida
}

// --- Plantilla inicial «RSA» (BORRADOR de Claude, la revisa Raúl). Sin precios: solo preguntas e IDs de tarifas.json. ---
type Op = [valor: string, etiqueta: string]
const ninguno: Op = ['ninguno', 'Nada de esto']
const opcion = (pid: string, texto: string, ops: Op[], ayuda?: string) =>
  ({ id: pid, texto, tipo: 'opcion' as const, opciones: [ninguno, ...ops].map(([valor, etiqueta]) => ({ valor, etiqueta })), ...(ayuda ? { ayuda } : {}) })
const siNo = (pid: string, texto: string, ayuda?: string) => ({ id: pid, texto, tipo: 'si_no' as const, ...(ayuda ? { ayuda } : {}) })
const numero = (pid: string, texto: string) => ({ id: pid, texto, tipo: 'numero' as const, min: 0, max: 99 })
const porOpcion = (pid: string, ops: Op[]) => ops.map(([ref]) => ({ si: { pregunta: pid, es: ref }, anadir: { ref } }))
const porSi = (pid: string, ref: string) => ({ si: { pregunta: pid, es: true }, anadir: { ref } })
const porNumero = (pid: string, ref: string) => ({ si: { pregunta: pid, mayor_que: 0 }, anadir: { ref, cantidad: { pregunta: pid } } })

const PACKS: Op[] = [
  ['PK-REST-E', 'Restaurante Esencial'], ['PK-REST-M', 'Restaurante Mejorado'], ['PK-REST-C', 'Restaurante Completo'],
  ['PK-HOTEL-E', 'Hotel Esencial'], ['PK-HOTEL-M', 'Hotel Mejorado'], ['PK-HOTEL-C', 'Hotel Completo'],
  ['PK-CONS-E', 'Constructora Esencial'], ['PK-CONS-M', 'Constructora Mejorado'], ['PK-CONS-C', 'Constructora Completo'],
]
const WEB: Op[] = [['WEB-E', 'Landing (1 página)'], ['WEB-S', 'Web que conecta'], ['WEB-P', 'Web a medida']]
const PLAN_REDES: Op[] = [['T3-1', 'Plan de redes nivel 1'], ['T3-2', 'Plan de redes nivel 2'], ['T3-3', 'Plan de redes nivel 3']]
const AUT: Op[] = [['AUT-E', '1 receta adaptada'], ['AUT-S', 'Procesos en automático'], ['AUT-P', 'Proceso completo']]
const APP: Op[] = [['APP-E', '1 módulo'], ['APP-S', 'Varios módulos'], ['APP-P', 'Multiusuario']]
const DOM: Op[] = [['DOM-E', '1 estancia o escena'], ['DOM-S', 'Vivienda u oficina'], ['DOM-P', 'Edificio, hotel o zonas comunes']]
const MANT: Op[] = [['T2-B', 'Mantenimiento web básico'], ['T2-P', 'Mantenimiento web plus']]
const SECTOR: Op[] = [
  ['R1', 'Carta digital con QR'], ['R2', 'Reservas por web'], ['R3', 'Petición de reseñas'], ['R5', 'Inventario y pedidos'],
  ['H1', 'Web de hotel'], ['H2', 'Guía digital del huésped'], ['H3', 'Comunicación con el huésped'],
  ['C1', 'Web portafolio de obras'], ['C2', 'Captación de solicitudes'], ['C3', 'Microapp de presupuestos y obras'], ['C4', 'Portal de avance de obra'],
  ['T6', 'Landing de campaña'], ['T7', 'Vídeo corto'], ['T9', 'Ficha en buscadores y mapas'],
]

export const PLANTILLA_RSA: DefinicionPlantilla = {
  pasos: [
    { id: 'inicio', titulo: 'Punto de partida', preguntas: [
      opcion('pack', '¿Encaja en un pack por sector?', PACKS, 'Si no encaja, elige «Nada de esto» y arma el trabajo pieza a pieza.'),
      siNo('diagnostico', '¿Incluye el diagnóstico digital?'),
    ] },
    { id: 'web', titulo: 'Web', preguntas: [
      opcion('web', '¿Qué web necesita?', WEB),
      numero('secciones_extra', 'Secciones extra'),
      numero('idiomas_extra', 'Idiomas extra'),
    ] },
    { id: 'redes', titulo: 'Redes', preguntas: [
      siNo('redes_puesta', '¿Puesta a punto de perfiles?'),
      opcion('redes_plan', '¿Plan mensual de redes?', PLAN_REDES),
      numero('piezas_extra', 'Piezas de redes extra'),
    ] },
    { id: 'automatizacion', titulo: 'Automatizaciones', preguntas: [
      opcion('auto', '¿Qué automatización?', AUT),
      numero('flujos_extra', 'Flujos extra'),
      numero('herramientas_extra', 'Herramientas extra'),
      siNo('soporte_auto', '¿Soporte mensual de automatizaciones?'),
    ] },
    { id: 'microapp', titulo: 'Microapp', preguntas: [
      opcion('app', '¿Qué microapp?', APP),
      numero('modulos_extra', 'Módulos extra'),
      siNo('alojamiento', '¿Alojamiento y soporte mensual?'),
    ] },
    { id: 'domotica', titulo: 'Domótica', preguntas: [opcion('domotica', '¿Qué alcance?', DOM, 'Los dispositivos van siempre aparte.')] },
    { id: 'sector', titulo: 'Servicios del sector', preguntas: [
      { id: 'servicios_sector', texto: '¿Algún servicio suelto más?', tipo: 'varias', opciones: SECTOR.map(([valor, etiqueta]) => ({ valor, etiqueta })) },
    ] },
    { id: 'cierre', titulo: 'Cuotas y extras', preguntas: [
      opcion('mantenimiento', '¿Mantenimiento web mensual?', MANT),
      siNo('anuncios', '¿Gestión de publicidad pagada?', 'El presupuesto de anuncios lo paga el cliente aparte.'),
      numero('rondas_extra', 'Rondas de revisión extra'),
      siNo('urgencia', '¿Es urgente?', 'Aplica el recargo por urgencia.'),
    ] },
  ],
  reglas: [
    ...porOpcion('pack', PACKS),
    porSi('diagnostico', 'T1'),
    ...porOpcion('web', WEB),
    porNumero('secciones_extra', 'X-SECCION'),
    porNumero('idiomas_extra', 'X-IDIOMA'),
    porSi('redes_puesta', 'RED-E'),
    ...porOpcion('redes_plan', PLAN_REDES),
    porNumero('piezas_extra', 'X-PIEZA'),
    ...porOpcion('auto', AUT),
    porNumero('flujos_extra', 'X-FLUJO'),
    porNumero('herramientas_extra', 'X-HERRAMIENTA'),
    porSi('soporte_auto', 'T4'),
    ...porOpcion('app', APP),
    porNumero('modulos_extra', 'X-MODULO'),
    porSi('alojamiento', 'T5'),
    ...porOpcion('domotica', DOM),
    ...SECTOR.map(([ref]) => ({ si: { pregunta: 'servicios_sector', incluye: ref }, anadir: { ref } })),
    ...porOpcion('mantenimiento', MANT),
    porSi('anuncios', 'T8'),
    porNumero('rondas_extra', 'X-RONDA'),
    porSi('urgencia', 'X-URGENCIA'),
  ],
}

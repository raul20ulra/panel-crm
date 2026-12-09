import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { Cliente, Oportunidad, PlantillaPresupuesto, TarifasFuente } from '../../lib/tipos-bd'
import { boton, botonSecundario, campo, MensajeError } from '../acceso/ui'
import { listarClientes, listarOportunidades } from '../crm/datos'
import { asegurarPlantillaRsa, guardarBorrador, hoyYmd, listarFuentes, listarPlantillas, oportunidadValida, sumarDias } from './datos'
import { condicionesDe, validarFuente, type Fuente } from './motor/fuente'
import { aplicarReglas, validarPlantilla, type DefinicionPlantilla, type Pregunta, type Respuestas } from './motor/plantilla'

/** Nuevo presupuesto: cliente → plantilla → un paso por pantalla → se crea el borrador y se abre para revisar. */
export function Asistente() {
  const [params] = useSearchParams()
  const navegar = useNavigate()
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [ops, setOps] = useState<Oportunidad[]>([])
  const [plantillas, setPlantillas] = useState<PlantillaPresupuesto[]>([])
  const [fuentes, setFuentes] = useState<TarifasFuente[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [clienteId, setClienteId] = useState(params.get('cliente') ?? '')
  const [opId, setOpId] = useState(params.get('oportunidad') ?? '')
  const [plantillaId, setPlantillaId] = useState('')
  const [paso, setPaso] = useState(-1) // -1 = elegir cliente y plantilla
  const [respuestas, setRespuestas] = useState<Respuestas>({})
  const [creando, setCreando] = useState(false)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        await asegurarPlantillaRsa()
        const [c, o, p, f] = await Promise.all([listarClientes(), listarOportunidades(), listarPlantillas(), listarFuentes()])
        if (!vivo) return
        setClientes(c); setOps(o); setPlantillas(p); setFuentes(f)
        setPlantillaId((x) => x || (p.find((y) => y.clave === 'rsa') ?? p[0])?.id || '')
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : 'No se pudo cargar')
      } finally {
        if (vivo) setCargando(false)
      }
    })()
    return () => { vivo = false }
  }, [])

  const plantilla = plantillas.find((p) => p.id === plantillaId)
  const def = plantilla ? validarPlantilla(plantilla.definicion) : null
  const filaFuente = fuentes.find((f) => (plantilla?.fuente_id ? f.id === plantilla.fuente_id : f.activa))
  const vf = filaFuente ? validarFuente(filaFuente.datos) : null
  const fuente: Fuente | null = vf?.ok ? vf.fuente : null
  const opsCliente = ops.filter((o) => o.cliente_id === clienteId)

  async function crear() {
    if (!def?.ok || !fuente || creando) return
    setCreando(true)
    setError('')
    try {
      const cond = condicionesDe(fuente)
      const fecha = hoyYmd(new Date())
      const p = await guardarBorrador({
        cliente_id: clienteId, oportunidad_id: oportunidadValida(ops, clienteId, opId), plantilla_id: plantillaId || null, respuestas,
        lineas: aplicarReglas(def.def as DefinicionPlantilla, respuestas, fuente), condiciones: cond, descuento: null,
        fecha, valido_hasta: cond.validez_dias ? sumarDias(fecha, cond.validez_dias) : null, notas: null,
      })
      navegar(`/presupuestos/${p.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear el presupuesto')
      setCreando(false)
    }
  }

  if (cargando) return <p className="text-tinta-2">Cargando…</p>

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <h1 className="titulo-grande">Nuevo presupuesto</h1>
      <MensajeError texto={error} />
      {!fuente && (
        <p role="alert" className="rounded-m border border-aviso p-3 text-sm text-aviso">
          No hay tarifas activas válidas. <Link className="underline" to="/presupuestos/tarifas">Sube las tarifas</Link> antes de crear un presupuesto.
        </p>
      )}
      {paso === -1 || !def?.ok ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (clienteId && def?.ok && fuente) setPaso(0) }}>
          <label className="block text-sm">
            Cliente
            <select required className={campo} value={clienteId} onChange={(e) => { setClienteId(e.target.value); setOpId('') }}>
              <option value="">Elige un cliente…</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.empresa ? ` · ${c.empresa}` : ''}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            Oportunidad (opcional)
            <select className={campo} value={oportunidadValida(ops, clienteId, opId) ?? ''} onChange={(e) => setOpId(e.target.value)} disabled={!clienteId}>
              <option value="">Sin oportunidad</option>
              {opsCliente.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            Plantilla
            <select className={campo} value={plantillaId} onChange={(e) => { setPlantillaId(e.target.value); setRespuestas({}) }}>
              {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          {def && !def.ok && <MensajeError texto={`La plantilla no es válida: ${def.errores.join('; ')}`} />}
          <button className={`${boton} sm:w-auto`} disabled={!clienteId || !def?.ok || !fuente}>Empezar</button>
        </form>
      ) : (
        <Pasos def={def.def} paso={paso} respuestas={respuestas} creando={creando}
          alCambiar={(id, v) => setRespuestas((r) => ({ ...r, [id]: v }))}
          alIr={setPaso} alTerminar={() => void crear()} />
      )}
    </section>
  )
}

export function Pasos({ def, paso, respuestas, creando, alCambiar, alIr, alTerminar }: {
  def: { pasos: { id: string; titulo: string; preguntas: Pregunta[] }[] }
  paso: number
  respuestas: Respuestas
  creando: boolean
  alCambiar: (id: string, v: Respuestas[string]) => void
  alIr: (n: number) => void
  alTerminar: () => void
}) {
  const p = def.pasos[paso]
  const ultimo = paso === def.pasos.length - 1
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [paso])
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (ultimo) alTerminar(); else alIr(paso + 1) }}>
      <p className="text-sm text-tinta-2">Paso {paso + 1} de {def.pasos.length}</p>
      <h2 ref={titulo} tabIndex={-1} className="font-display text-xl font-semibold focus:outline-none">{p.titulo}</h2>
      {p.preguntas.map((q) => <CampoPregunta key={q.id} q={q} v={respuestas[q.id]} alCambiar={(v) => alCambiar(q.id, v)} />)}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={`${botonSecundario} min-h-11 w-auto! border border-linea`} onClick={() => alIr(paso - 1)}>Anterior</button>
        <button className={`${boton} w-auto!`} disabled={creando}>{ultimo ? (creando ? 'Creando…' : 'Crear borrador') : 'Siguiente'}</button>
      </div>
    </form>
  )
}

function CampoPregunta({ q, v, alCambiar }: { q: Pregunta; v: Respuestas[string] | undefined; alCambiar: (v: Respuestas[string]) => void }) {
  const ayuda = q.ayuda ? <p id={`${q.id}-ayuda`} className="text-sm text-tinta-2">{q.ayuda}</p> : null
  const desc = q.ayuda ? `${q.id}-ayuda` : undefined
  if (q.tipo === 'si_no') {
    return (
      <div>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-acento" checked={v === true} aria-describedby={desc} onChange={(e) => alCambiar(e.target.checked)} />
          {q.texto}
        </label>
        {ayuda}
      </div>
    )
  }
  if (q.tipo === 'numero') {
    return (
      <label className="block text-sm">
        {q.texto}
        <input type="number" inputMode="numeric" min={q.min ?? 0} max={q.max ?? 9999} step={1} className={`${campo} max-w-32`} aria-describedby={desc}
          value={typeof v === 'number' ? v : ''} onChange={(e) => alCambiar(e.target.value === '' ? 0 : Math.trunc(Number(e.target.value)))} />
        {ayuda}
      </label>
    )
  }
  const varias = q.tipo === 'varias'
  const lista = Array.isArray(v) ? v : []
  return (
    <fieldset aria-describedby={desc}>
      <legend className="mb-1 font-semibold">{q.texto}</legend>
      {ayuda}
      <div className="grid gap-1 sm:grid-cols-2">
        {q.opciones?.map((o) => (
          <label key={o.valor} className="flex min-h-11 items-center gap-3">
            <input
              type={varias ? 'checkbox' : 'radio'} name={q.id} className="size-5 accent-acento"
              checked={varias ? lista.includes(o.valor) : v === o.valor}
              onChange={(e) => alCambiar(varias ? (e.target.checked ? [...lista, o.valor] : lista.filter((x) => x !== o.valor)) : o.valor)}
            />
            {o.etiqueta}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

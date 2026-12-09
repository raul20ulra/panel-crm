import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Cliente, Oportunidad } from '../../lib/tipos-bd'
import { boton, campo, MensajeError } from '../acceso/ui'
import { Ficha } from './Ficha'
import { FormCliente } from './FormCliente'
import { FormOportunidad } from './FormOportunidad'
import { listarClientes, listarOportunidades, vencidos } from './datos'
import { Pipeline } from './Pipeline'

const MAX_AVISO = 3
type Vista = 'pipeline' | 'clientes'
type Panel =
  | { t: 'ninguno' }
  | { t: 'ficha'; id: string }
  | { t: 'cliente'; cliente?: Cliente }
  | { t: 'oportunidad'; clienteId: string; oportunidad?: Oportunidad }

const sustituir = <T extends { id: string }>(l: T[], x: T) =>
  l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : [x, ...l]

export function Crm() {
  const [vista, setVista] = useState<Vista>('pipeline')
  const [panel, setPanel] = useState<Panel>({ t: 'ninguno' })
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [oportunidades, setOportunidades] = useState<Oportunidad[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)

  // Los desplegables y nombres necesitan todos los clientes; la búsqueda filtra solo la lista.
  const [todos, setTodos] = useState<Cliente[]>([])

  const cargar = useCallback(async () => {
    try {
      const [c, o] = await Promise.all([listarClientes(), listarOportunidades()])
      setTodos(c)
      setClientes(c)
      setOportunidades(o)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el CRM')
    } finally {
      setCargando(false)
    }
  }, [])
  useEffect(() => void cargar(), [cargar])

  // Búsqueda con pausa de 300 ms
  useEffect(() => {
    if (cargando) return
    let vivo = true
    const id = setTimeout(() => {
      listarClientes(busqueda)
        .then((c) => vivo && (setClientes(c), setError('')))
        .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : 'No se pudo buscar'))
    }, 300)
    return () => {
      vivo = false
      clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda])

  const atrasadas = vencidos(oportunidades, new Date())
  const fichaDe = panel.t === 'ficha' ? todos.find((c) => c.id === panel.id) : undefined

  function clienteGuardado(c: Cliente) {
    setTodos((l) => sustituir(l, c).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')))
    setClientes((l) => (busqueda ? l.map((x) => (x.id === c.id ? c : x)) : sustituir(l, c).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))))
    setPanel({ t: 'ficha', id: c.id })
  }
  const oportunidadCambiada = (o: Oportunidad) => setOportunidades((l) => sustituir(l, o))
  // La base ya borró en cascada sus oportunidades; se quitan también de la vista.
  function clienteBorrado(id: string) {
    setTodos((l) => l.filter((c) => c.id !== id))
    setClientes((l) => l.filter((c) => c.id !== id))
    setOportunidades((l) => l.filter((o) => o.cliente_id !== id))
    setPanel({ t: 'ninguno' })
  }

  // Foco: al abrir o cambiar el panel, al título del panel (en móvil queda debajo de la lista y no se vería);
  // al cerrarlo, vuelve al botón que lo abrió.
  const lateral = useRef<HTMLElement>(null)
  const origen = useRef<HTMLElement | null>(null)
  const clavePanel = panel.t === 'ninguno' ? '' : `${panel.t}:${panel.t === 'ficha' ? panel.id : panel.t === 'cliente' ? (panel.cliente?.id ?? '') : (panel.oportunidad?.id ?? panel.clienteId)}`
  const abrir = (p: Panel) => {
    if (panel.t === 'ninguno' && document.activeElement instanceof HTMLElement) origen.current = document.activeElement
    setPanel(p)
  }
  useEffect(() => {
    if (!clavePanel) {
      // Si el botón de origen ya no existe (p. ej. la lista cambió), el foco va a la pestaña activa y no se pierde
      if (origen.current?.isConnected) origen.current.focus()
      else if (origen.current) document.getElementById(`pestana-${vista}`)?.focus()
      origen.current = null
      return
    }
    const h = lateral.current?.querySelector<HTMLElement>('h2')
    if (h) {
      h.tabIndex = -1
      h.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clavePanel])

  const VISTAS: Vista[] = ['pipeline', 'clientes']
  function teclasPestanas(e: KeyboardEvent<HTMLDivElement>) {
    const i = VISTAS.indexOf(vista)
    const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? VISTAS.length - 1 : null
    if (n === null) return
    e.preventDefault()
    const v = VISTAS[(n + VISTAS.length) % VISTAS.length]
    setVista(v)
    document.getElementById(`pestana-${v}`)?.focus()
  }

  const pestana = (v: Vista, t: string) => (
    <button
      role="tab"
      id={`pestana-${v}`}
      aria-selected={vista === v}
      aria-controls="crm-vista"
      tabIndex={vista === v ? 0 : -1}
      onClick={() => setVista(v)}
      className={`min-h-11 flex-1 rounded-[8px] px-5 py-1.5 text-sm transition-colors focus:outline-none sm:flex-none focus-visible:ring-2 focus-visible:ring-acento ${
        vista === v ? 'bg-segmento text-tinta font-semibold shadow-[0_1px_3px_rgba(11,15,20,0.12)]' : 'text-tinta-2 hover:text-tinta'
      }`}
    >
      {t}
    </button>
  )

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titulo-grande">CRM</h1>
        <div className="flex gap-2">
          <button className={`${boton} min-h-11 w-auto!`} onClick={() => abrir({ t: 'cliente' })}>
            Nuevo cliente
          </button>
        </div>
      </div>

      <MensajeError texto={error} />

      {/* La región en vivo existe siempre: una insertada ya con texto no la anuncian los lectores de pantalla */}
      <div role="status">
        {atrasadas.length > 0 && (
          <p className="break-words rounded-m border border-aviso bg-superficie px-4 py-3 text-aviso">
            {atrasadas.length === 1 ? '1 próximo paso vencido' : `${atrasadas.length} próximos pasos vencidos`}:{' '}
            {atrasadas.slice(0, MAX_AVISO).map((o) => o.titulo).join(', ')}
            {atrasadas.length > MAX_AVISO && ` y ${atrasadas.length - MAX_AVISO} más`}
          </p>
        )}
      </div>

      <div role="tablist" aria-label="Vista del CRM" className="segmentado w-full sm:w-auto" onKeyDown={teclasPestanas}>
        {pestana('pipeline', 'Pipeline')}
        {pestana('clientes', 'Clientes')}
      </div>

      {/* La columna lateral solo existe con un panel abierto; minmax(0,1fr) evita que un texto largo ensanche la página */}
      <div className={`grid gap-6 ${panel.t === 'ninguno' ? '' : 'lg:grid-cols-[minmax(0,1fr)_26rem]'}`}>
        <div id="crm-vista" role="tabpanel" aria-labelledby={`pestana-${vista}`} className="min-w-0">
          {cargando ? (
            <p className="text-tinta-2">Cargando…</p>
          ) : vista === 'pipeline' ? (
            <Pipeline
              oportunidades={oportunidades}
              clientes={todos}
              alCambiar={oportunidadCambiada}
              alAbrir={(o) => abrir({ t: 'oportunidad', clienteId: o.cliente_id, oportunidad: o })}
            />
          ) : (
            <div className="space-y-3">
              <label className="block text-sm text-tinta-2">
                Buscar por nombre, empresa o correo
                <input type="search" className={campo} value={busqueda} maxLength={120} onChange={(e) => setBusqueda(e.target.value)} />
              </label>
              <ul className="space-y-2">
                {clientes.length === 0 && <li className="text-tinta-2">{busqueda ? 'Sin resultados.' : 'Aún no hay clientes.'}</li>}
                {clientes.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => abrir({ t: 'ficha', id: c.id })}
                      className="w-full break-words rounded-m border border-linea bg-superficie px-4 py-3 text-left hover:border-acento focus:outline-none focus-visible:ring-2 focus-visible:ring-acento"
                    >
                      <span className="block font-semibold">{c.nombre}</span>
                      <span className="block text-sm text-tinta-2">{[c.empresa, c.email].filter(Boolean).join(' · ') || '—'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Fija en escritorio, con su propio scroll si es más alta que la ventana (si no, el final quedaba inalcanzable) */}
        <aside
          ref={lateral}
          aria-label="Detalle"
          className={`min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto ${panel.t === 'ninguno' ? 'hidden' : ''}`}
        >
          {panel.t === 'cliente' && (
            <div className="tarjeta rounded-l p-5">
              <h2 className="mb-4 font-display text-xl font-semibold">{panel.cliente ? 'Editar cliente' : 'Nuevo cliente'}</h2>
              <FormCliente
                cliente={panel.cliente}
                alGuardar={clienteGuardado}
                alCancelar={() => setPanel(panel.cliente ? { t: 'ficha', id: panel.cliente.id } : { t: 'ninguno' })}
              />
            </div>
          )}
          {panel.t === 'oportunidad' && (
            <div className="tarjeta rounded-l p-5">
              <h2 className="mb-4 font-display text-xl font-semibold">{panel.oportunidad ? 'Editar oportunidad' : 'Nueva oportunidad'}</h2>
              <FormOportunidad
                clientes={todos}
                clienteId={panel.clienteId}
                oportunidad={panel.oportunidad}
                alGuardar={(o) => {
                  oportunidadCambiada(o)
                  setPanel({ t: 'ficha', id: o.cliente_id })
                }}
                alCancelar={() => setPanel({ t: 'ficha', id: panel.clienteId })}
              />
            </div>
          )}
          {panel.t === 'ficha' && fichaDe && (
            <Ficha
              cliente={fichaDe}
              oportunidades={oportunidades}
              alEditar={() => setPanel({ t: 'cliente', cliente: fichaDe })}
              alNuevaOportunidad={() => setPanel({ t: 'oportunidad', clienteId: fichaDe.id })}
              alAbrirOportunidad={(o) => setPanel({ t: 'oportunidad', clienteId: fichaDe.id, oportunidad: o })}
              alCerrar={() => setPanel({ t: 'ninguno' })}
              alBorrado={clienteBorrado}
            />
          )}
        </aside>
      </div>
    </div>
  )
}

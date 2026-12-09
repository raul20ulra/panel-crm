import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ESTADOS_PRESUPUESTO, type Cliente, type EstadoPresupuesto, type Presupuesto } from '../../lib/tipos-bd'
import { boton, botonSecundario, campo, MensajeError } from '../acceso/ui'
import { listarClientes } from '../crm/datos'
import { fechaCorta } from '../crm/etiquetas'
import { estaCaducado, leerCondiciones, listarPresupuestos } from './datos'
import { NOMBRE_ESTADO } from './etiquetas'
import { formatear } from './motor/calcular'

/** Lista de presupuestos con filtro por estado. */
export function Presupuestos() {
  const [lista, setLista] = useState<Presupuesto[] | null>(null)
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [estado, setEstado] = useState<EstadoPresupuesto | ''>('')
  const [error, setError] = useState('')

  useEffect(() => {
    let vivo = true
    Promise.all([listarPresupuestos(estado ? { estado } : {}), listarClientes()])
      .then(([p, c]) => vivo && (setLista(p), setClientes(c), setError('')))
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : 'No se pudieron cargar los presupuestos'))
    return () => { vivo = false }
  }, [estado])

  const nombre = (id: string) => clientes.find((c) => c.id === id)?.nombre ?? '—'
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titulo-grande">Presupuestos</h1>
        <div className="flex flex-wrap gap-2">
          <Link className={`${botonSecundario} inline-flex min-h-11 w-auto! items-center border border-linea`} to="/presupuestos/tarifas">Tarifas</Link>
          <Link className={`${boton} inline-flex min-h-11 w-auto! items-center`} to="/presupuestos/nuevo">Nuevo presupuesto</Link>
        </div>
      </div>
      <label className="block max-w-xs text-sm">
        Estado
        <select className={campo} value={estado} onChange={(e) => setEstado(e.target.value as EstadoPresupuesto | '')}>
          <option value="">Todos</option>
          {ESTADOS_PRESUPUESTO.map((e) => <option key={e} value={e}>{NOMBRE_ESTADO[e]}</option>)}
        </select>
      </label>
      <MensajeError texto={error} />
      {lista === null && !error && <p className="text-tinta-2">Cargando…</p>}
      <ListaPresupuestos lista={lista ?? []} nombre={nombre} />
    </section>
  )
}

export function ListaPresupuestos({ lista, nombre }: { lista: Presupuesto[]; nombre?: (clienteId: string) => string }) {
  const hoy = new Date()
  if (lista.length === 0) return <p className="text-sm text-tinta-2">Aún no hay presupuestos.</p>
  return (
    <ul className="space-y-2">
      {lista.map((p) => {
        const moneda = leerCondiciones(p)?.moneda ?? null
        return (
          <li key={p.id}>
            <Link to={`/presupuestos/${p.id}`} className="block min-h-11 rounded-m border border-linea bg-superficie px-3 py-2 hover:border-acento focus:outline-none focus-visible:ring-2 focus-visible:ring-acento">
              <span className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold">{p.numero}{nombre ? ` · ${nombre(p.cliente_id)}` : ''}</span>
                <span className="tabular-nums">{formatear(p.total_unico_cent, moneda)}{p.total_mensual_cent ? ` + ${formatear(p.total_mensual_cent, moneda)}/mes` : ''}</span>
              </span>
              <span className="block text-sm text-tinta-2">
                {NOMBRE_ESTADO[p.estado]}{estaCaducado(p, hoy) ? ' · Caducado' : ''} · {fechaCorta(p.fecha)}
                {p.valido_hasta ? ` · válido hasta ${fechaCorta(p.valido_hasta)}` : ''}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

/** Para la ficha del cliente en el CRM. */
export function SeccionPresupuestos({ clienteId }: { clienteId: string }) {
  const [lista, setLista] = useState<Presupuesto[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let vivo = true
    listarPresupuestos({ cliente_id: clienteId })
      .then((l) => vivo && (setLista(l), setError('')))
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : 'No se pudieron cargar los presupuestos'))
    return () => { vivo = false }
  }, [clienteId])
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold">Presupuestos</h3>
        <Link className={`${botonSecundario} inline-flex min-h-11 w-auto! items-center`} to={`/presupuestos/nuevo?cliente=${encodeURIComponent(clienteId)}`}>Nuevo presupuesto</Link>
      </div>
      <MensajeError texto={error} />
      {lista === null && !error ? <p className="mt-2 text-sm text-tinta-2">Cargando…</p> : <div className="mt-2"><ListaPresupuestos lista={lista ?? []} /></div>}
    </div>
  )
}

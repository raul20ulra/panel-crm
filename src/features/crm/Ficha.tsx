import { useEffect, useRef, useState } from 'react'
import type { Actividad, Cliente, Oportunidad } from '../../lib/tipos-bd'
import { botonSecundario, MensajeError } from '../acceso/ui'
import { Link } from 'react-router'
import { SeccionPresupuestos } from '../presupuestos/Presupuestos'
import { actividadesDe, borrarCliente } from './datos'
import { euros, fechaCorta, fechaHora, NOMBRE_ACTIVIDAD, NOMBRE_ETAPA } from './etiquetas'

function Dato({ t, v }: { t: string; v: string | null }) {
  return (
    <div>
      <dt className="text-xs text-tinta-2">{t}</dt>
      <dd className="break-words">{v || '—'}</dd>
    </div>
  )
}

/** Borrar el cliente con confirmación: avisa de lo que se borra con él y de que no se puede deshacer. */
function BorrarCliente({ cliente, oportunidades, alBorrado }: { cliente: Cliente; oportunidades: number; alBorrado: (id: string) => void }) {
  const [confirmando, setConfirmando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState('')
  const cancelar = useRef<HTMLButtonElement>(null)
  const abrir = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (confirmando) cancelar.current?.focus()
  }, [confirmando])

  async function borrar() {
    if (borrando) return
    setBorrando(true)
    setError('')
    try {
      await borrarCliente(cliente.id)
      alBorrado(cliente.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo borrar el cliente')
      setBorrando(false)
    }
  }

  if (!confirmando)
    return (
      <button ref={abrir} type="button" className={`${botonSecundario} w-auto! px-0! text-error underline underline-offset-4 hover:text-error`} onClick={() => setConfirmando(true)}>
        Borrar cliente
      </button>
    )

  const arrastra =
    oportunidades === 0 ? 'y su historial' : `, ${oportunidades === 1 ? 'su oportunidad' : `sus ${oportunidades} oportunidades`} y su historial`
  return (
    <div role="alertdialog" aria-labelledby="borrar-t" aria-describedby="borrar-d" className="space-y-3 rounded-m border border-error p-3">
      <p id="borrar-t" className="font-semibold">¿Borrar a {cliente.nombre}?</p>
      <p id="borrar-d" className="text-sm text-tinta-2">
        Se borrarán el cliente{arrastra}, y también todos sus presupuestos (incluidos los enviados y aceptados). No se puede deshacer.
      </p>
      <MensajeError texto={error} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-11 rounded-[12px] border border-error px-4 py-2.5 font-semibold text-error hover:bg-error hover:text-sobre-acento disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-acento" onClick={() => void borrar()} disabled={borrando}>
          {borrando ? 'Borrando…' : 'Sí, borrar definitivamente'}
        </button>
        <button
          ref={cancelar}
          type="button"
          className={`${botonSecundario} min-h-11 w-auto!`}
          onClick={() => {
            setConfirmando(false)
            setError('')
            setTimeout(() => abrir.current?.focus())
          }}
        >
          Cancelar
        </button>
      </div>
    </div>
  )
}

export function Ficha({
  cliente,
  oportunidades,
  alEditar,
  alNuevaOportunidad,
  alAbrirOportunidad,
  alCerrar,
  alBorrado,
}: {
  cliente: Cliente
  oportunidades: Oportunidad[]
  alEditar: () => void
  alNuevaOportunidad: () => void
  alAbrirOportunidad: (o: Oportunidad) => void
  alCerrar: () => void
  alBorrado: (id: string) => void
}) {
  const [historial, setHistorial] = useState<Actividad[] | null>(null)
  const [errorHistorial, setErrorHistorial] = useState('')
  const suyas = oportunidades.filter((o) => o.cliente_id === cliente.id)
  // Se recarga cuando cambia alguna oportunidad del cliente (el trigger escribe los cambios de etapa).
  const huella = suyas.map((o) => `${o.id}:${o.etapa}`).join('|')

  useEffect(() => {
    let vivo = true
    actividadesDe(cliente.id)
      .then((a) => vivo && (setHistorial(a), setErrorHistorial('')))
      .catch((e: unknown) => vivo && setErrorHistorial(e instanceof Error ? e.message : 'No se pudo cargar el historial'))
    return () => {
      vivo = false
    }
  }, [cliente.id, huella])

  return (
    <section aria-labelledby="ficha-t" className="tarjeta entra space-y-6 rounded-l p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="ficha-t" className="break-words font-display text-2xl font-semibold tracking-tight">
            {cliente.nombre}
          </h2>
          {cliente.empresa && <p className="text-tinta-2">{cliente.empresa}</p>}
        </div>
        <div className="flex gap-2">
          <button className={`${botonSecundario} min-h-11 w-auto!`} onClick={alEditar}>
            Editar
          </button>
          <button className={`${botonSecundario} min-h-11 w-auto!`} onClick={alCerrar}>
            Cerrar
          </button>
        </div>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <Dato t="Correo" v={cliente.email} />
        <Dato t="Teléfono" v={cliente.telefono} />
        <Dato t="Sector" v={cliente.sector} />
        <Dato t="Origen" v={cliente.origen} />
        <div className="sm:col-span-2">
          <Dato t="Notas" v={cliente.notas} />
        </div>
      </dl>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">Oportunidades</h3>
          <button className={`${botonSecundario} min-h-11 w-auto!`} onClick={alNuevaOportunidad}>
            Nueva oportunidad
          </button>
        </div>
        <ul className="mt-2 space-y-3">
          {suyas.length === 0 && <li className="text-sm text-tinta-2">Aún no hay oportunidades.</li>}
          {suyas.map((o) => (
            <li key={o.id} className="min-w-0 break-words rounded-m border border-linea p-3">
              <button
                className="rounded-s text-left font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-acento"
                onClick={() => alAbrirOportunidad(o)}
              >
                {o.titulo}
              </button>
              <p className="text-sm text-tinta-2">
                {NOMBRE_ETAPA[o.etapa]} · {euros(o.valor_estimado)}
                {o.proximo_paso_fecha ? ` · ${fechaCorta(o.proximo_paso_fecha)}` : ''}
              </p>
              <Link className="mt-1 inline-block rounded-s text-sm text-acento underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-acento" to={`/presupuestos/nuevo?cliente=${encodeURIComponent(cliente.id)}&oportunidad=${encodeURIComponent(o.id)}`}>
                Presupuesto para esta oportunidad
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <SeccionPresupuestos clienteId={cliente.id} />

      <div>
        <h3 className="font-display text-lg font-semibold">Historial</h3>
        <MensajeError texto={errorHistorial} />
        {historial === null && !errorHistorial && <p className="text-sm text-tinta-2">Cargando…</p>}
        {historial?.length === 0 && <p className="text-sm text-tinta-2">Sin actividad todavía.</p>}
        <ol className="mt-2 space-y-2">
          {historial?.map((a) => (
            <li key={a.id} className="text-sm">
              <span className="text-xs text-tinta-2">
                {fechaHora(a.fecha)} · {NOMBRE_ACTIVIDAD[a.tipo]}
              </span>
              <p className="whitespace-pre-wrap break-words">{a.texto}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="border-t border-linea pt-4">
        <BorrarCliente key={cliente.id} cliente={cliente} oportunidades={suyas.length} alBorrado={alBorrado} />
      </div>
    </section>
  )
}

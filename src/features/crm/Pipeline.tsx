import { useState } from 'react'
import { ETAPAS, type Cliente, type Etapa, type Oportunidad } from '../../lib/tipos-bd'
import { campo } from '../acceso/ui'
import { moverEtapa, vencidos } from './datos'
import { euros, fechaCorta, NOMBRE_ETAPA, NOMBRE_SERVICIO } from './etiquetas'

/** Tablero por etapas. Mover = desplegable «Mover a» (teclado y móvil sin arrastrar). */
export function Pipeline({
  oportunidades,
  clientes,
  alCambiar,
  alAbrir,
}: {
  oportunidades: Oportunidad[]
  clientes: Cliente[]
  alCambiar: (o: Oportunidad) => void
  alAbrir: (o: Oportunidad) => void
}) {
  const [error, setError] = useState('')
  const [moviendo, setMoviendo] = useState<string | null>(null)
  const atrasadas = new Set(vencidos(oportunidades, new Date()).map((o) => o.id))
  const nombre = (id: string) => clientes.find((c) => c.id === id)?.nombre ?? '—'

  async function mover(o: Oportunidad, etapa: Etapa) {
    if (etapa === o.etapa || moviendo) return
    setError('')
    setMoviendo(o.id)
    try {
      alCambiar(await moverEtapa(o.id, etapa))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo mover la oportunidad')
    } finally {
      setMoviendo(null)
    }
  }

  return (
    <div>
      <p role="alert" className="mb-3 text-sm text-error">
        {error}
      </p>
      {/* Columnas según el ancho real (cambia con el panel lateral abierto): 1 a 375 px, hasta 5 en escritorio */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-4">
        {ETAPAS.map((etapa) => {
          const lista = oportunidades.filter((o) => o.etapa === etapa)
          const total = lista.reduce((s, o) => s + (o.valor_estimado ?? 0), 0)
          return (
            <section key={etapa} aria-labelledby={`et-${etapa}`} className="min-w-0 rounded-l bg-superficie-2/70 p-3">
              <h2 id={`et-${etapa}`} className="flex flex-wrap items-baseline justify-between gap-x-2 px-1 pb-2 font-display text-base font-semibold">
                <span>
                  {NOMBRE_ETAPA[etapa]} <span className="text-sm font-normal text-tinta-2">({lista.length})</span>
                </span>
                <span className="text-xs font-normal text-tinta-2">{euros(total)}</span>
              </h2>
              <ul className="space-y-2">
                {lista.length === 0 && <li className="px-1 text-sm text-tinta-2">Sin oportunidades</li>}
                {lista.map((o) => (
                  <li key={o.id} className="tarjeta entra min-w-0 break-words rounded-m p-3">
                    <button
                      className="block w-full rounded-s text-left font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-acento"
                      onClick={() => alAbrir(o)}
                    >
                      {o.titulo}
                    </button>
                    <p className="text-sm text-tinta-2">{nombre(o.cliente_id)}</p>
                    <p className="mt-1 text-sm">{euros(o.valor_estimado)}</p>
                    {o.servicios.length > 0 && (
                      <p className="mt-1 text-xs text-tinta-2">{o.servicios.map((s) => NOMBRE_SERVICIO[s]).join(' · ')}</p>
                    )}
                    {o.proximo_paso_fecha && (
                      <p className={`mt-1 text-xs ${atrasadas.has(o.id) ? 'font-semibold text-aviso' : 'text-tinta-2'}`}>
                        {atrasadas.has(o.id) && 'Vencido · '}
                        {fechaCorta(o.proximo_paso_fecha)}
                        {o.proximo_paso ? ` · ${o.proximo_paso}` : ''}
                      </p>
                    )}
                    <label className="mt-2 block text-xs text-tinta-2">
                      Mover a
                      <select
                        aria-label={`Mover «${o.titulo}» a`}
                        className={`${campo} mt-1 min-h-11 py-1 text-sm`}
                        value={o.etapa}
                        disabled={moviendo === o.id}
                        onChange={(e) => void mover(o, e.target.value as Etapa)}
                      >
                        {ETAPAS.map((x) => (
                          <option key={x} value={x}>
                            {NOMBRE_ETAPA[x]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}

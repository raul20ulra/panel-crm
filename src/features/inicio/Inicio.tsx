import { useEffect, useState } from 'react'
import type { Oportunidad } from '../../lib/tipos-bd'
import { NOMBRE_ETAPA, fechaCorta } from '../crm/etiquetas'
import { useTabla } from '../../lib/useTabla'
import { resumenInicio } from './datos'

/** Hoy, refrescado cada minuto (los vencidos cambian pasada la medianoche). */
function useHoy() {
  const [hoy, setHoy] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setHoy(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  return hoy
}

function Contador({ titulo, valor }: { titulo: string; valor: number | string }) {
  return (
    <div className="tarjeta entra rounded-m p-4">
      <p className="text-sm text-tinta-2">
        {titulo}
      </p>
      <p className="mt-1 font-display text-4xl font-semibold tracking-tight">
        {valor}
      </p>
    </div>
  )
}

export function Inicio() {
  const { filas: ops, error: errorOps, cargando: cargaOps } = useTabla<Oportunidad>('oportunidades')
  const hoy = useHoy()
  const r = resumenInicio(ops, hoy)
  // Mientras carga no se enseñan ceros (parecerían «todo en orden»).
  const cargando = cargaOps
  const n = (v: number) => (cargando ? '–' : v)
  const max = Math.max(1, ...r.etapas.map((e) => e.cantidad))

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <h1 className="titulo-grande">Inicio</h1>

      {errorOps && (
        <p role="alert" className="text-error">
          No se pudo cargar
        </p>
      )}

      <section aria-label="Resumen" aria-busy={cargando} className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Contador titulo="Próximos pasos vencidos" valor={n(r.vencidos.length)} />
        <Contador titulo="Oportunidades nuevas (7 días)" valor={n(r.nuevas.length)} />
      </section>

          <section aria-labelledby="i-vencidos">
            <h2 id="i-vencidos" className="font-display text-[1.375rem] font-bold tracking-tight">
              Próximos pasos vencidos
            </h2>
            {r.vencidos.length === 0 ? (
              <p className="mt-3 text-tinta-2">Ninguno vencido.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {r.vencidos.map((o) => (
                  <li key={o.id} className="tarjeta rounded-m px-4 py-3">
                    <p className="break-words font-semibold">{o.titulo}</p>
                    <p className="break-words text-sm text-tinta-2">
                      {o.proximo_paso || 'Sin descripción'} · {fechaCorta(o.proximo_paso_fecha)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

      <section aria-labelledby="i-etapas">
        <h2 id="i-etapas" className="font-display text-[1.375rem] font-bold tracking-tight">
          Oportunidades por etapa
        </h2>
        {/* Barras en HTML/CSS; el número escrito hace legible el gráfico sin verlo. */}
        <ul className="tarjeta mt-3 space-y-3 rounded-m p-4">
          {r.etapas.map((e) => (
            <li key={e.etapa} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
              <span>{NOMBRE_ETAPA[e.etapa]}</span>
              <span className="h-3 rounded-full bg-superficie-2" aria-hidden="true">
                <span
                  className="block h-3 rounded-full bg-acento transition-[width] duration-500 motion-reduce:transition-none"
                  style={{ width: `${(e.cantidad / max) * 100}%` }}
                />
              </span>
              <span className="text-right font-semibold">{e.cantidad}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

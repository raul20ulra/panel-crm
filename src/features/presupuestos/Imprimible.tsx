import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { Cliente, Presupuesto } from '../../lib/tipos-bd'
import { listarClientes } from '../crm/datos'
import { fechaCorta } from '../crm/etiquetas'
import { calcularSeguro, descuentoDe, leerCondiciones, leerLineas, leerPresupuesto } from './datos'
import { NoEncontrado } from './Editor'
import { formatear, formatearPct } from './motor/calcular'
import type { Linea } from './motor/tipos'
import { Totales } from './Totales'

// Datos de contacto de RSA según 1-RSA/docs/BRIEF.md. Sin datos fiscales hasta que Raúl los dé.
const CORREO = 'info@rsadesign.net'
const WHATSAPP = '+34 612 221 846'

/** Vista para imprimir o guardar como PDF (ruta /presupuestos/:id/imprimir). */
export function Imprimible() {
  const { id = '' } = useParams()
  const [p, setP] = useState<Presupuesto | null | undefined>(undefined)
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const x = await leerPresupuesto(id)
        if (!vivo) return
        setP(x)
        if (x) {
          const cs = await listarClientes()
          if (vivo) setCliente(cs.find((c) => c.id === x.cliente_id) ?? null)
        }
      } catch (e) {
        if (vivo) { setError(e instanceof Error ? e.message : 'No se pudo cargar'); setP(null) }
      }
    })()
    return () => { vivo = false }
  }, [id])
  if (p === undefined) return <p className="text-tinta-2">Cargando…</p>
  if (p === null) return <NoEncontrado error={error} />
  return <Hoja p={p} cliente={cliente} />
}

export function Hoja({ p, cliente }: { p: Presupuesto; cliente: Cliente | null }) {
  const lineas = leerLineas(p)
  const cond = leerCondiciones(p)
  const calc = cond ? calcularSeguro(lineas, cond, descuentoDe(p)) : null
  const moneda = cond?.moneda ?? null
  const unicas = lineas.filter((l) => l.tipo === 'unico')
  const mensuales = lineas.filter((l) => l.tipo === 'mensual')
  const recargos = lineas.filter((l) => l.tipo === 'porcentaje')
  const precio = (c: number | null) => formatear(c, moneda)

  const tabla = (titulo: string, ls: Linea[], sufijo = '') => (
    <div className="mt-6">
      <h2 className="mb-2 text-base font-semibold">{titulo}</h2>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-neutral-400 text-left">
            <th scope="col" className="py-1 pr-2 font-semibold">Concepto</th>
            <th scope="col" className="py-1 pr-2 text-right font-semibold">Cant.</th>
            <th scope="col" className="py-1 pr-2 text-right font-semibold">Precio</th>
            <th scope="col" className="py-1 text-right font-semibold">Importe</th>
          </tr>
        </thead>
        <tbody>
          {ls.map((l, i) => (
            <tr key={i} className="fila-impresion border-b border-neutral-200 align-top">
              <td className="py-1 pr-2">{l.nombre}</td>
              <td className="py-1 pr-2 text-right tabular-nums">{l.cantidad}</td>
              <td className="py-1 pr-2 text-right tabular-nums">{precio(l.precio_cent)}{sufijo}</td>
              <td className="py-1 text-right tabular-nums">{l.precio_cent === null ? 'PENDIENTE' : precio(Math.floor(l.precio_cent * l.cantidad + 0.5))}{sufijo}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <div>
      <div className="no-imprimir mb-4 flex flex-wrap gap-3">
        <button className="min-h-11 rounded-m bg-acento px-4 py-2 font-semibold text-sobre-acento focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta" onClick={() => window.print()}>
          Imprimir / Guardar PDF
        </button>
        <Link className="inline-flex min-h-11 items-center px-2 text-tinta-2 underline" to={`/presupuestos/${p.id}`}>Volver</Link>
      </div>
      <article className="hoja-impresion mx-auto max-w-[210mm] rounded-m bg-white p-8 text-neutral-900 shadow-flotante">
        {p.estado === 'borrador' && <p className="mb-4 border-2 border-neutral-800 px-3 py-1 text-center font-semibold tracking-widest">BORRADOR</p>}
        <header className="flex flex-wrap justify-between gap-4 border-b border-neutral-300 pb-4">
          <div>
            <p className="font-display text-xl font-semibold">RSA Design</p>
            <p className="text-sm">{CORREO}</p>
            <p className="text-sm">WhatsApp {WHATSAPP}</p>
          </div>
          <div className="text-right text-sm">
            <h1 className="font-display text-xl font-semibold">Presupuesto {p.numero}</h1>
            <p>Fecha: {fechaCorta(p.fecha)}</p>
            <p>Válido hasta: {p.valido_hasta ? fechaCorta(p.valido_hasta) : 'PENDIENTE'}</p>
          </div>
        </header>
        <div className="mt-4 text-sm">
          <p className="font-semibold">Para</p>
          <p>{cliente?.nombre ?? '—'}{cliente?.empresa ? ` · ${cliente.empresa}` : ''}</p>
        </div>
        {unicas.length > 0 && tabla('Trabajo', unicas)}
        {recargos.length > 0 && (
          <ul className="mt-2 text-sm">
            {recargos.map((l, i) => <li key={i}>{l.nombre}: {l.precio_cent === null ? 'PENDIENTE' : formatearPct(l.precio_cent)}</li>)}
          </ul>
        )}
        {mensuales.length > 0 && tabla('Cuotas mensuales', mensuales, ' / mes')}
        <div className="mt-6 ml-auto max-w-sm">
          {calc?.ok && cond ? <Totales r={calc.r} cond={cond} hayMensual={mensuales.length > 0} claro /> : <p>Totales: PENDIENTE</p>}
        </div>
        {cond && cond.aparte_siempre.length > 0 && (
          <div className="mt-6 text-sm">
            <p className="font-semibold">Siempre aparte</p>
            <p>{cond.aparte_siempre.join(' · ')}</p>
          </div>
        )}
        {p.notas && <p className="mt-6 whitespace-pre-line text-sm">{p.notas}</p>}
      </article>
    </div>
  )
}

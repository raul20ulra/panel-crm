import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { TarifasFuente } from '../../lib/tipos-bd'
import { boton, campo, MensajeError } from '../acceso/ui'
import { fechaHora } from '../crm/etiquetas'
import { importarFuente, listarFuentes } from './datos'
import { MAX_FUENTE_BYTES, validarFuente, type Fuente } from './motor/fuente'

type Revisado = { ok: true; fuente: Fuente; json: unknown } | { ok: false; errores: string[] }

export function resumenFuente(f: Fuente) {
  const todas = [...f.partidas, ...f.extras, ...f.recurrentes, ...f.packs]
  const cuenta = (e: string) => todas.filter((x) => x.estado === e).length
  return { total: todas.length, confirmadas: cuenta('CONFIRMADO'), propuestas: cuenta('PROPUESTA'), pendientes: cuenta('PENDIENTE') }
}

/** Subir tarifas.json (proyecto 1) como fuente activa. Las anteriores quedan como historial. */
export function Tarifas() {
  const [versiones, setVersiones] = useState<TarifasFuente[]>([])
  const [rev, setRev] = useState<Revisado | null>(null)
  const [nombre, setNombre] = useState('Tarifas RSA')
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cargar = () => listarFuentes().then(setVersiones).catch((e: unknown) => setError(e instanceof Error ? e.message : 'No se pudieron cargar las tarifas'))
  useEffect(() => void cargar(), [])

  async function leer(f: File | undefined) {
    setHecho('')
    setError('')
    if (!f) return setRev(null)
    if (f.size > MAX_FUENTE_BYTES) return setRev({ ok: false, errores: ['El archivo pasa de 256 KB'] })
    let json: unknown
    try {
      json = JSON.parse(await f.text())
    } catch {
      return setRev({ ok: false, errores: ['No es un JSON válido'] })
    }
    const v = validarFuente(json)
    setRev(v.ok ? { ok: true, fuente: v.fuente, json } : v)
  }

  async function guardar() {
    if (!rev?.ok || guardando) return
    setGuardando(true)
    try {
      await importarFuente(rev.json, nombre)
      setHecho('Tarifas guardadas como activas.')
      setRev(null)
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron guardar las tarifas')
    } finally {
      setGuardando(false)
    }
  }

  const r = rev?.ok ? resumenFuente(rev.fuente) : null
  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <h1 className="titulo-grande">Tarifas</h1>
      <p className="text-sm text-tinta-2">
        Sube <code>tarifas.json</code> (proyecto de oferta y precios). Solo las cifras en estado CONFIRMADO cuentan como precio; el resto sale como PENDIENTE en el presupuesto. <Link className="underline" to="/presupuestos">Volver</Link>
      </p>
      <label className="block text-sm">
        Archivo de tarifas
        <input type="file" accept="application/json,.json" className={campo} onChange={(e) => void leer(e.target.files?.[0])} />
      </label>
      {rev && !rev.ok && (
        <div role="alert" className="rounded-m border border-error p-3 text-sm text-error">
          <p className="font-semibold">No se puede importar</p>
          <ul className="list-disc pl-5">{rev.errores.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      {r && rev?.ok && (
        <div className="space-y-3 rounded-m bg-superficie p-3 text-sm">
          <p>
            {r.total} conceptos: <strong>{r.confirmadas} confirmados</strong>, {r.propuestas} propuestos, {r.pendientes} pendientes.
            Moneda: {rev.fuente.moneda ?? 'PENDIENTE'} · Impuestos: {rev.fuente.impuestos.precios_incluyen_impuestos === null ? 'PENDIENTE' : rev.fuente.impuestos.precios_incluyen_impuestos ? 'incluidos' : 'aparte'}
          </p>
          <label className="block">Nombre<input className={campo} maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
        </div>
      )}
      <button className={`${boton} sm:w-auto`} disabled={!rev?.ok || !nombre.trim() || guardando} onClick={() => void guardar()}>
        {guardando ? 'Guardando…' : 'Guardar como activas'}
      </button>
      <MensajeError texto={error} />
      {hecho && <p role="status" className="text-sm text-ok">{hecho}</p>}
      <div>
        <h2 className="font-display text-lg font-semibold">Versiones</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {versiones.length === 0 && <li className="text-tinta-2">Aún no hay tarifas subidas.</li>}
          {versiones.map((v) => (
            <li key={v.id}>{v.nombre}{v.version ? ` (${v.version})` : ''} · {fechaHora(v.created_at)}{v.activa ? ' · activa' : ''}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}

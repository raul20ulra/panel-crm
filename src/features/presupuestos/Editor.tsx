import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Cliente, Oportunidad, Presupuesto } from '../../lib/tipos-bd'
import { boton, botonSecundario, campo, MensajeError } from '../acceso/ui'
import { listarClientes, listarOportunidades, moverEtapa } from '../crm/datos'
import {
  borrarBorrador, calcularSeguro, cambiarEstado, descuentoDe, duplicar, efectosDeEnvio, enviar, estaCaducado,
  fuenteActiva, guardarBorrador, leerCondiciones, leerLineas, leerPresupuesto, motivosNoEnviar,
} from './datos'
import { centAEuros, centAPct, leerEuros, leerPct, NOMBRE_ESTADO } from './etiquetas'
import { Lineas } from './Lineas'
import type { Fuente } from './motor/fuente'
import { conUid, type Condiciones, type Descuento, type Linea } from './motor/tipos'
import { Totales } from './Totales'

const fila = 'flex flex-wrap gap-3'
const secundario = `${botonSecundario} min-h-11 w-auto! border border-linea`

/** Revisión y estados de un presupuesto (ruta /presupuestos/:id). */
export function Editor() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const [p, setP] = useState<Presupuesto | null | undefined>(undefined)
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [op, setOp] = useState<Oportunidad | null>(null)
  const [fuente, setFuente] = useState<Fuente | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const x = await leerPresupuesto(id)
      setP(x)
      if (!x) return
      const [cs, os, fa] = await Promise.all([listarClientes(), listarOportunidades(), fuenteActiva()])
      setCliente(cs.find((c) => c.id === x.cliente_id) ?? null)
      setOp(os.find((o) => o.id === x.oportunidad_id) ?? null)
      setFuente(fa?.fuente ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar')
      setP((v) => (v === undefined ? null : v))
    }
  }, [id])
  useEffect(() => void cargar(), [cargar])

  if (p === undefined) return <p className="text-tinta-2">Cargando…</p>
  if (p === null) return <NoEncontrado error={error} />

  async function accion(f: () => Promise<void>) {
    if (ocupado) return
    setOcupado(true)
    setError('')
    setAviso('')
    try {
      await f()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <EditorVista
      key={`${p.id}-${p.updated_at}`}
      p={p} cliente={cliente} op={op} fuente={fuente} error={error} aviso={aviso} ocupado={ocupado}
      alGuardar={(b) => accion(async () => { setP(await guardarBorrador(b)); setAviso('Borrador guardado') })}
      alEnviar={(b) => accion(async () => {
        const guardado = await guardarBorrador(b)
        const e = await enviar(guardado.id)
        setP(e)
        try {
          await efectosDeEnvio(e, op)
          setAviso(op ? 'Enviado. La oportunidad está en «Propuesta».' : 'Marcado como enviado.')
        } catch {
          setError('Presupuesto enviado, pero no se pudo actualizar el CRM. Pulsa «Reintentar CRM».')
          setAviso('reintentar')
        }
      })}
      alReintentarCrm={() => accion(async () => { await efectosDeEnvio(p, op); setAviso('CRM actualizado.') })}
      alEstado={(e) => accion(async () => setP(await cambiarEstado(p.id, e)))}
      alOportunidad={(etapa) => accion(async () => { if (op) { setOp(await moverEtapa(op.id, etapa)); setAviso(etapa === 'ganada' ? 'Oportunidad ganada.' : 'Oportunidad perdida.') } })}
      alDuplicar={() => accion(async () => { const d = await duplicar(p.id, new Date()); navegar(`/presupuestos/${d.id}`) })}
      alBorrar={() => accion(async () => { await borrarBorrador(p.id); navegar('/presupuestos') })}
    />
  )
}

export function NoEncontrado({ error }: { error?: string }) {
  return (
    <section className="space-y-3">
      <h1 className="titulo-grande">Presupuesto no encontrado</h1>
      <MensajeError texto={error ?? ''} />
      <Link className="text-acento underline" to="/presupuestos">Volver a presupuestos</Link>
    </section>
  )
}

type Borrador = Parameters<typeof guardarBorrador>[0]

export function EditorVista({ p, cliente, op, fuente, error, aviso, ocupado, alGuardar, alEnviar, alReintentarCrm, alEstado, alOportunidad, alDuplicar, alBorrar }: {
  p: Presupuesto; cliente: Cliente | null; op: Oportunidad | null; fuente: Fuente | null
  error: string; aviso: string; ocupado: boolean
  alGuardar: (b: Borrador) => void; alEnviar: (b: Borrador) => void; alReintentarCrm: () => void
  alEstado: (e: Presupuesto['estado']) => void; alOportunidad: (e: 'ganada' | 'perdida') => void
  alDuplicar: () => void; alBorrar: () => void
}) {
  const editable = p.estado === 'borrador'
  const [lineas, setLineas] = useState<Linea[]>(() => leerLineas(p).map(conUid))
  const [cond, setCond] = useState<Condiciones>(leerCondiciones(p) ?? {
    moneda: null, impuesto_pct: null, incluye_impuestos: null, mostrar_impuestos: true, anticipo_pct: null, validez_dias: null, aparte_siempre: [],
  })
  const [dto, setDto] = useState<Descuento>(descuentoDe(p))
  const [dtoMal, setDtoMal] = useState(false)
  const [monedaTexto, setMonedaTexto] = useState(leerCondiciones(p)?.moneda ?? '')
  const [dtoTexto, setDtoTexto] = useState(dto ? (dto.tipo === 'pct' ? centAPct(dto.valor) : centAEuros(dto.valor)) : '')
  const [fecha, setFecha] = useState(p.fecha)
  const [vigencia, setVigencia] = useState(p.valido_hasta ?? '')
  const [notas, setNotas] = useState(p.notas ?? '')
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  const [confirmarPerdida, setConfirmarPerdida] = useState(false)

  const borrador: Borrador = {
    id: p.id, cliente_id: p.cliente_id, oportunidad_id: p.oportunidad_id, plantilla_id: p.plantilla_id,
    respuestas: p.respuestas as Borrador['respuestas'], lineas, condiciones: cond, descuento: dto,
    fecha, valido_hasta: vigencia || null, notas: notas || null,
  }
  const calc = calcularSeguro(lineas, cond, dto)
  // Cambios sin guardar: se compara con lo que hay en la base (sin los uid de la interfaz).
  const sinUid = (ls: Linea[]) => ls.map(({ uid: _u, ...l }) => l)
  const [inicial] = useState(() => JSON.stringify({ ...borrador, lineas: sinUid(borrador.lineas) }))
  const sucio = editable && JSON.stringify({ ...borrador, lineas: sinUid(lineas) }) !== inicial
  useEffect(() => {
    if (!sucio) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [sucio])
  const motivos = motivosNoEnviar({ lineas, condiciones: cond, descuento_tipo: dto?.tipo ?? null, descuento_valor: dto?.valor ?? 0, valido_hasta: vigencia || null })
  const caducado = estaCaducado(p, new Date())

  function fijarDescuento(tipo: 'ninguno' | 'pct' | 'importe', texto: string) {
    setDtoTexto(texto)
    if (tipo === 'ninguno') return setDtoMal(false), setDto(null)
    const v = tipo === 'pct' ? leerPct(texto) : leerEuros(texto)
    setDtoMal(texto.trim() !== '' && v === null)
    setDto({ tipo, valor: v ?? 0 })
  }

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="titulo-grande">Presupuesto {p.numero}</h1>
        <p className="text-sm">
          <span className="rounded-s bg-superficie-2 px-2 py-1">{NOMBRE_ESTADO[p.estado]}</span>
          {caducado && <span className="ml-2 rounded-s bg-aviso px-2 py-1 font-semibold text-sobre-acento">Caducado</span>}
        </p>
      </div>
      <p className="text-tinta-2">
        {cliente ? `${cliente.nombre}${cliente.empresa ? ` · ${cliente.empresa}` : ''}` : 'Cliente'}
        {op ? ` · ${op.titulo}` : ''}
      </p>
      <MensajeError texto={error} />
      {aviso && aviso !== 'reintentar' && <p role="status" className="text-sm text-ok">{aviso}</p>}

      <div className="space-y-2">
        <h2 className="font-display text-lg font-semibold">Líneas</h2>
        <fieldset disabled={ocupado}>
          <Lineas lineas={lineas} moneda={cond.moneda} fuente={fuente} editable={editable} alCambiar={setLineas} />
        </fieldset>
      </div>

      {editable && (
        <fieldset disabled={ocupado} className="grid gap-4 sm:grid-cols-2">
          <fieldset className="space-y-2">
            <legend className="font-semibold">Fechas</legend>
            <label className="block text-sm">Fecha<input type="date" className={campo} value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
            <label className="block text-sm">Válido hasta<input type="date" className={campo} value={vigencia} min={fecha} onChange={(e) => setVigencia(e.target.value)} /></label>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="font-semibold">Moneda e impuestos</legend>
            <label className="block text-sm">Moneda (código, p. ej. EUR)
              <input className={campo} maxLength={3} value={monedaTexto} onChange={(e) => {
                const t = e.target.value.toUpperCase()
                setMonedaTexto(t)
                setCond({ ...cond, moneda: /^[A-Z]{3}$/.test(t) ? t : null })
              }} />
            </label>
            <label className="block text-sm">Impuestos
              <select className={campo} value={cond.incluye_impuestos === null ? '' : cond.incluye_impuestos ? 'si' : 'no'} onChange={(e) => setCond({ ...cond, incluye_impuestos: e.target.value === '' ? null : e.target.value === 'si' })}>
                <option value="">PENDIENTE</option>
                <option value="si">Incluidos en los precios</option>
                <option value="no">Se suman a los precios</option>
              </select>
            </label>
            <label className="block text-sm">Tipo de impuesto (%)
              <input className={campo} inputMode="decimal" defaultValue={centAPct(cond.impuesto_pct)} placeholder={cond.incluye_impuestos && !cond.mostrar_impuestos ? 'No se muestra' : 'PENDIENTE'} onChange={(e) => setCond({ ...cond, impuesto_pct: leerPct(e.target.value) })} />
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 accent-acento" checked={cond.mostrar_impuestos} onChange={(e) => setCond({ ...cond, mostrar_impuestos: e.target.checked })} />
              Mostrar los impuestos al cliente
            </label>
          </fieldset>
          <label className="block text-sm">Notas para el cliente
            <textarea className={`${campo} min-h-28`} maxLength={4000} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </label>
        </fieldset>
      )}

      <div className="rounded-l bg-superficie p-4">
        {calc.ok ? <Totales r={calc.r} cond={cond} hayMensual={lineas.some((l) => l.tipo === 'mensual')} /> : <MensajeError texto={calc.error} />}
      </div>

      {editable && (
          <fieldset disabled={ocupado} className="max-w-md space-y-2">
        <legend className="font-semibold">Descuento o promoción</legend>
        <p className="text-sm text-tinta-2">Para negociar el precio: baja el precio final y el anticipo se calcula sobre él. Las cuotas mensuales no cambian.</p>
        <select aria-label="Tipo de descuento" className={campo} value={dto?.tipo ?? 'ninguno'} onChange={(e) => fijarDescuento(e.target.value as 'ninguno', e.target.value === 'ninguno' ? '' : dtoTexto)}>
          <option value="ninguno">Sin descuento</option>
          <option value="pct">Porcentaje</option>
          <option value="importe">Importe fijo</option>
        </select>
        {dto && <input aria-label={dto.tipo === 'pct' ? 'Descuento en %' : 'Descuento en importe'} aria-invalid={dtoMal} inputMode="decimal" className={campo} value={dtoTexto} onChange={(e) => fijarDescuento(dto.tipo, e.target.value)} />}
        {dtoMal && <p role="alert" className="text-sm text-error">Descuento no válido</p>}
        {dto && (
          <label className="block text-sm">Concepto (opcional)
            <input className={campo} maxLength={120} placeholder="Promoción de apertura" value={cond.descuento_concepto ?? ''} onChange={(e) => setCond({ ...cond, descuento_concepto: e.target.value || null })} />
          </label>
        )}
      </fieldset>
      )}

      <div className={fila}>
        {editable && (
          <>
            <button className={`${boton} w-auto!`} disabled={ocupado || !calc.ok || dtoMal} onClick={() => alGuardar(borrador)}>Guardar borrador</button>
            <button className={`${boton} w-auto!`} disabled={ocupado || motivos.length > 0 || dtoMal} aria-describedby="motivos-enviar" onClick={() => alEnviar(borrador)}>Marcar enviado</button>
          </>
        )}
        {p.estado === 'enviado' && (
          <>
            <button className={`${boton} w-auto!`} disabled={ocupado} onClick={() => alEstado('aceptado')}>Aceptado</button>
            <button className={secundario} disabled={ocupado} onClick={() => alEstado('rechazado')}>Rechazado</button>
            <button className={secundario} disabled={ocupado} onClick={() => alEstado('borrador')}>Volver a borrador</button>
          </>
        )}
        {(p.estado === 'aceptado' || p.estado === 'rechazado') && (
          <button className={secundario} disabled={ocupado} onClick={() => alEstado('enviado')}>Deshacer ({NOMBRE_ESTADO[p.estado].toLowerCase()})</button>
        )}
        {p.estado === 'aceptado' && op && op.etapa !== 'ganada' && (
          <button className={`${boton} w-auto!`} disabled={ocupado} onClick={() => alOportunidad('ganada')}>Marcar oportunidad ganada</button>
        )}
        {p.estado === 'rechazado' && op && op.etapa !== 'perdida' && (
          confirmarPerdida ? (
            <span className="flex flex-wrap items-center gap-2">
              ¿Pasar «{op.titulo}» a perdida?
              <button className={secundario} onClick={() => { setConfirmarPerdida(false); alOportunidad('perdida') }}>Sí, perdida</button>
              <button className={secundario} onClick={() => setConfirmarPerdida(false)}>No</button>
            </span>
          ) : (
            <button className={secundario} onClick={() => setConfirmarPerdida(true)}>Marcar oportunidad perdida</button>
          )
        )}
        {aviso === 'reintentar' && <button className={secundario} disabled={ocupado} onClick={alReintentarCrm}>Reintentar CRM</button>}
        {sucio ? (
          <button className={secundario} disabled>Vista para imprimir / PDF</button>
        ) : (
          <Link className={`${secundario} inline-flex items-center`} to={`/presupuestos/${p.id}/imprimir`}>Vista para imprimir / PDF</Link>
        )}
        <button className={secundario} disabled={ocupado || sucio} onClick={alDuplicar}>Duplicar como nuevo</button>
        {editable && (confirmarBorrar ? (
          <span className="flex flex-wrap items-center gap-2">
            ¿Borrar este borrador? No se puede deshacer.
            <button className={`${secundario} text-error`} onClick={alBorrar}>Sí, borrar</button>
            <button className={secundario} onClick={() => setConfirmarBorrar(false)}>No</button>
          </span>
        ) : (
          <button className={`${secundario} text-error`} onClick={() => setConfirmarBorrar(true)}>Borrar</button>
        ))}
      </div>
      {sucio && <p role="status" className="text-sm text-aviso">Cambios sin guardar: guarda el borrador antes de imprimir o duplicar.</p>}
      {editable && motivos.length > 0 && (
        <div id="motivos-enviar" className="text-sm text-tinta-2">
          <p>Para marcarlo como enviado falta:</p>
          <ul className="list-disc pl-5">{motivos.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
    </section>
  )
}

import { useState } from 'react'
import { botonSecundario, campo } from '../acceso/ui'
import { formatear, formatearPct } from './motor/calcular'
import { catalogo, expandirPack, resolver, type Fuente } from './motor/fuente'
import { conUid, lineaUsable, type Linea } from './motor/tipos'
import { centAEuros, centAPct, leerEuros, leerPct } from './etiquetas'

const NOMBRE_TIPO = { unico: 'Pago único', mensual: 'Mensual', porcentaje: 'Recargo %' } as const

/** Líneas del presupuesto. Editables solo en borrador. */
export function Lineas({
  lineas,
  moneda,
  fuente,
  editable,
  alCambiar,
}: {
  lineas: Linea[]
  moneda: string | null
  fuente: Fuente | null
  editable: boolean
  alCambiar: (l: Linea[]) => void
}) {
  const cambiar = (i: number, p: Partial<Linea>) => alCambiar(lineas.map((l, j) => (j === i ? { ...l, ...p } : l)))
  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {lineas.length === 0 && <li className="text-sm text-tinta-2">Sin líneas.</li>}
        {lineas.map((l, i) => (
          <FilaLinea key={l.uid ?? `${l.ref ?? 'libre'}-${i}`} l={l} i={i} moneda={moneda} editable={editable} cambiar={cambiar} quitar={() => alCambiar(lineas.filter((_, j) => j !== i))} />
        ))}
      </ul>
      {editable && <Anadir fuente={fuente} alAnadir={(nuevas) => alCambiar([...lineas, ...nuevas.map(conUid)])} />}
    </div>
  )
}

function FilaLinea({ l, i, moneda, editable, cambiar, quitar }: {
  l: Linea; i: number; moneda: string | null; editable: boolean
  cambiar: (i: number, p: Partial<Linea>) => void; quitar: () => void
}) {
  const pct = l.tipo === 'porcentaje'
  const [texto, setTexto] = useState(pct ? centAPct(l.precio_cent) : centAEuros(l.precio_cent))
  const [error, setError] = useState('')
  const ok = lineaUsable(l)
  const id = `linea-${i}`

  function fijarPrecio(s: string) {
    setTexto(s)
    if (!s.trim()) {
      // Vacío = sin precio manual: vuelve al de la fuente si estaba confirmado, si no queda PENDIENTE.
      setError('')
      const fuenteOk = l.estado === 'CONFIRMADO' && !l.minimo && l.sugerido_cent != null
      return cambiar(i, { precio_cent: fuenteOk ? l.sugerido_cent! : null, manual: false })
    }
    const v = pct ? leerPct(s) : leerEuros(s)
    if (v === null) return setError(pct ? 'Porcentaje no válido' : 'Importe no válido')
    setError('')
    cambiar(i, { precio_cent: v, manual: true })
  }

  const estado = l.manual ? 'Precio manual' : l.minimo ? `${l.estado} · precio mínimo` : l.estado
  return (
    <li className="rounded-m border border-linea p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="min-w-0 break-words font-semibold">
          {l.nombre} {l.ref && <span className="text-sm font-normal text-tinta-2">({l.ref})</span>}
        </p>
        <p className={`text-xs ${ok ? 'text-tinta-2' : 'text-aviso'}`}>
          {NOMBRE_TIPO[l.tipo]} · {ok ? estado : `PENDIENTE · ${estado}`}
        </p>
      </div>
      {editable ? (
        <div className="mt-2 flex flex-wrap items-end gap-3">
          {!pct && (
            <label className="w-24 text-sm">
              Cantidad
              <input
                type="number" min={1} max={9999} step={1} inputMode="numeric" className={campo} value={l.cantidad}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  if (Number.isInteger(n) && n >= 1 && n <= 9999) cambiar(i, { cantidad: n })
                }}
              />
            </label>
          )}
          <label className="w-36 text-sm" htmlFor={id}>
            {pct ? 'Porcentaje' : 'Precio unidad'}
            <input id={id} className={campo} inputMode="decimal" value={texto} placeholder="PENDIENTE" aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} onChange={(e) => fijarPrecio(e.target.value)} />
          </label>
          {!ok && l.sugerido_cent != null && (
            <button type="button" className={`${botonSecundario} min-h-11 w-auto! border border-linea`} onClick={() => { cambiar(i, { precio_cent: l.sugerido_cent!, manual: true }); setTexto(pct ? centAPct(l.sugerido_cent) : centAEuros(l.sugerido_cent)) }}>
              Usar {pct ? formatearPct(l.sugerido_cent) : formatear(l.sugerido_cent, moneda)} ({l.estado.toLowerCase()})
            </button>
          )}
          <button type="button" aria-label={`Quitar ${l.nombre}`} className={`${botonSecundario} min-h-11 w-auto! text-error`} onClick={quitar}>
            Quitar
          </button>
          {error && <p id={`${id}-e`} role="alert" className="w-full text-sm text-error">{error}</p>}
        </div>
      ) : (
        <p className="mt-1 text-sm text-tinta-2">
          {pct ? (l.precio_cent === null ? 'PENDIENTE' : formatearPct(l.precio_cent)) : `${l.cantidad} × ${formatear(l.precio_cent, moneda)}`}
        </p>
      )}
    </li>
  )
}

function Anadir({ fuente, alAnadir }: { fuente: Fuente | null; alAnadir: (l: Linea[]) => void }) {
  const [ref, setRef] = useState('')
  const [nombre, setNombre] = useState('')
  const items = fuente ? catalogo(fuente) : []
  const grupos = [...new Set(items.map((x) => x.grupo))]
  return (
    <div className="grid gap-3 rounded-m bg-superficie p-3 sm:grid-cols-2">
      {fuente && (
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-sm">
            Añadir de las tarifas
            <select className={campo} value={ref} onChange={(e) => setRef(e.target.value)}>
              <option value="">Elige…</option>
              {grupos.map((g) => (
                <optgroup key={g} label={g}>
                  {items.filter((x) => x.grupo === g).map((x) => (
                    <option key={x.ref} value={x.ref}>{x.nombre} ({x.ref})</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button type="button" className={`${botonSecundario} min-h-11 w-auto! border border-linea`} disabled={!ref} onClick={() => {
            alAnadir(fuente.packs.some((p) => p.id === ref) ? expandirPack(ref, fuente) : [resolver(ref, fuente)])
            setRef('')
          }}>
            Añadir
          </button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-sm">
          Línea libre (precio a mano)
          <input className={campo} maxLength={160} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <button type="button" className={`${botonSecundario} min-h-11 w-auto! border border-linea`} disabled={!nombre.trim()} onClick={() => {
          alAnadir([{ ref: null, nombre: nombre.trim(), tipo: 'unico', cantidad: 1, precio_cent: null, manual: true, estado: 'MANUAL' }])
          setNombre('')
        }}>
          Añadir
        </button>
      </div>
    </div>
  )
}

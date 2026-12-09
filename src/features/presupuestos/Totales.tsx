import { formatear, formatearPct } from './motor/calcular'
import type { Condiciones, Resultado } from './motor/tipos'

/** Desglose del total. `claro` = versión para imprimir (fondo blanco). */
export function Totales({ r, cond, hayMensual, claro = false }: { r: Resultado; cond: Condiciones; hayMensual: boolean; claro?: boolean }) {
  const m = (c: number | null) => formatear(c, cond.moneda)
  const tenue = claro ? 'text-neutral-600' : 'text-tinta-2'
  const verImpuesto = cond.mostrar_impuestos && cond.impuesto_pct !== null
  const hayDto = r.descuento > 0
  // Lo que baja el precio final (con impuestos que se suman, incluye su parte de impuesto)
  const rebaja = r.total_sin_descuento !== null && r.total_unico !== null ? r.total_sin_descuento - r.total_unico : r.descuento
  const fila = (t: string, v: string, fuerte = false) => (
    <div className={`flex justify-between gap-4 ${fuerte ? 'border-t pt-2 text-lg font-semibold' : ''} ${claro ? 'border-neutral-300' : 'border-linea'}`}>
      <dt>{t}</dt>
      <dd className="text-right tabular-nums">{v}</dd>
    </div>
  )
  return (
    <div aria-live="polite">
      <dl className="space-y-1">
        {fila('Subtotal', m(r.subtotal_unico))}
        {r.recargos !== 0 && fila('Recargos', m(r.recargos))}
        {verImpuesto && !cond.incluye_impuestos && !hayDto && fila(`Impuestos (${formatearPct(cond.impuesto_pct!)})`, m(r.impuesto))}
        {fila('Total', m(hayDto ? r.total_sin_descuento : r.total_unico), true)}
        {/* Petición de Raúl (2026-11-21): Total → Anticipo (sobre el precio final) → Descuento o promoción → Precio final */}
        {cond.anticipo_pct !== null && r.total_unico !== null && (
          <p className={`text-sm ${tenue}`}>
            Anticipo ({formatearPct(cond.anticipo_pct)}{hayDto ? ' del precio final' : ''}): {m(Math.floor((r.total_unico * cond.anticipo_pct) / 10000 + 0.5))}
          </p>
        )}
        {hayDto && fila(cond.descuento_concepto ? `Descuento o promoción: ${cond.descuento_concepto}` : 'Descuento o promoción', `− ${m(rebaja)}`)}
        {hayDto && fila('Precio final', m(r.total_unico), true)}
        {verImpuesto && (cond.incluye_impuestos || hayDto) && (
          <p className={`text-sm ${tenue}`}>{cond.incluye_impuestos ? 'Incluye' : 'Lleva'} {m(r.impuesto)} de impuestos ({formatearPct(cond.impuesto_pct!)}).</p>
        )}
        {hayMensual && fila('Cuotas mensuales', `${m(r.total_mensual)} / mes`, true)}
      </dl>
      {r.pendientes.length > 0 && (
        <div className={`mt-3 rounded-m border p-3 text-sm ${claro ? 'border-neutral-400' : 'border-aviso text-aviso'}`}>
          <p className="font-semibold">PENDIENTE ({r.pendientes.length})</p>
          <ul className="list-disc pl-5">
            {r.pendientes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

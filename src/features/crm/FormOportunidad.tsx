import { useState, type FormEvent } from 'react'
import { borrarBorrador, guardarBorrador, leerBorrador } from '../../lib/sesion'
import { ETAPAS, SERVICIOS, type Cliente, type Oportunidad, type Servicio } from '../../lib/tipos-bd'
import { boton, botonSecundario, campo, MensajeError } from '../acceso/ui'
import { guardarOportunidad, validarOportunidad } from './datos'
import { enfocarError } from './FormCliente'
import { NOMBRE_ETAPA, NOMBRE_SERVICIO } from './etiquetas'

type F = {
  cliente_id: string
  titulo: string
  servicios: Servicio[]
  etapa: string
  valor: string
  proximo_paso: string
  proximo_paso_fecha: string
  notas: string
}

const desde = (clienteId: string, o?: Oportunidad): F => ({
  cliente_id: o?.cliente_id ?? clienteId,
  titulo: o?.titulo ?? '',
  servicios: o?.servicios ?? [],
  etapa: o?.etapa ?? 'nuevo',
  valor: o?.valor_estimado == null ? '' : String(o.valor_estimado),
  proximo_paso: o?.proximo_paso ?? '',
  proximo_paso_fecha: o?.proximo_paso_fecha ?? '',
  notas: o?.notas ?? '',
})

/** Texto → número (admite coma decimal). Vacío → null; no numérico → NaN (lo rechaza la validación). */
function aNumero(s: string): number | null {
  const t = s.trim().replace(',', '.')
  return t === '' ? null : Number(t)
}

export function FormOportunidad({
  clientes,
  clienteId,
  oportunidad,
  alGuardar,
  alCancelar,
}: {
  clientes: Cliente[]
  clienteId: string
  oportunidad?: Oportunidad
  alGuardar: (o: Oportunidad) => void
  alCancelar: () => void
}) {
  const clave = `crm:oportunidad:${oportunidad?.id ?? 'nueva:' + clienteId}`
  const [f, setF] = useState<F>(() => leerBorrador<F>(clave) ?? desde(clienteId, oportunidad))
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  function cambiar(parte: Partial<F>) {
    const n = { ...f, ...parte }
    setF(n)
    guardarBorrador(clave, n)
  }
  const alternar = (s: Servicio) =>
    cambiar({ servicios: f.servicios.includes(s) ? f.servicios.filter((x) => x !== s) : [...f.servicios, s] })

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (enviando) return
    const entrada = {
      id: oportunidad?.id,
      cliente_id: f.cliente_id,
      titulo: f.titulo,
      servicios: f.servicios,
      etapa: f.etapa,
      valor_estimado: aNumero(f.valor),
      proximo_paso: f.proximo_paso,
      proximo_paso_fecha: f.proximo_paso_fecha || null,
      notas: f.notas,
    }
    const v = validarOportunidad(entrada)
    if (!v.ok) {
      setErrores(
        v.errores.valor_estimado ? { ...v.errores, valor_estimado: 'Importe no válido (0 o más, hasta 2 decimales)' } : v.errores,
      )
      enfocarError(e.currentTarget as HTMLFormElement)
      return
    }
    setErrores({})
    setError('')
    setEnviando(true)
    try {
      const g = await guardarOportunidad(v.datos)
      borrarBorrador(clave)
      alGuardar(g)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la oportunidad')
    } finally {
      setEnviando(false)
    }
  }

  const err = (k: string) =>
    errores[k] ? (
      <span role="alert" className="mt-1 block text-xs text-error">
        {errores[k]}
      </span>
    ) : null

  return (
    <form
      className="space-y-4"
      onSubmit={enviar}
      noValidate
      aria-label={oportunidad ? 'Editar oportunidad' : 'Nueva oportunidad'}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm text-tinta-2 sm:col-span-2">
          Título *
          <input
            className={campo}
            value={f.titulo}
            onChange={(e) => cambiar({ titulo: e.target.value })}
            required
            aria-invalid={!!errores.titulo}
          />
          {err('titulo')}
        </label>
        <label className="block text-sm text-tinta-2">
          Cliente
          <select
            className={campo}
            value={f.cliente_id}
            onChange={(e) => cambiar({ cliente_id: e.target.value })}
            disabled={!!oportunidad}
            aria-invalid={!!errores.cliente_id}
          >
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          {err('cliente_id')}
        </label>
        <label className="block text-sm text-tinta-2">
          Etapa
          <select className={campo} value={f.etapa} onChange={(e) => cambiar({ etapa: e.target.value })}>
            {ETAPAS.map((x) => (
              <option key={x} value={x}>
                {NOMBRE_ETAPA[x]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-tinta-2">
          Valor estimado (€)
          <input
            className={campo}
            inputMode="decimal"
            value={f.valor}
            onChange={(e) => cambiar({ valor: e.target.value })}
            aria-invalid={!!errores.valor_estimado}
          />
          {err('valor_estimado')}
        </label>
        <label className="block text-sm text-tinta-2">
          Fecha del próximo paso
          <input
            className={campo}
            type="date"
            value={f.proximo_paso_fecha}
            onChange={(e) => cambiar({ proximo_paso_fecha: e.target.value })}
            aria-invalid={!!errores.proximo_paso_fecha}
          />
          {err('proximo_paso_fecha')}
        </label>
        <label className="block text-sm text-tinta-2 sm:col-span-2">
          Próximo paso
          <input
            className={campo}
            value={f.proximo_paso}
            onChange={(e) => cambiar({ proximo_paso: e.target.value })}
            aria-invalid={!!errores.proximo_paso}
          />
          {err('proximo_paso')}
        </label>
      </div>
      <fieldset>
        <legend className="text-sm text-tinta-2">Servicios</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {SERVICIOS.map((s) => (
            <label
              key={s}
              className="flex cursor-pointer items-center gap-2 min-h-11 rounded-full border border-linea px-3.5 py-1.5 text-sm has-[:checked]:border-acento has-[:checked]:bg-suave has-[:checked]:text-tinta has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento"
            >
              <input type="checkbox" className="accent-acento" checked={f.servicios.includes(s)} onChange={() => alternar(s)} />
              {NOMBRE_SERVICIO[s]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm text-tinta-2">
        Notas
        <textarea
          className={`${campo} min-h-20 resize-y`}
          value={f.notas}
          onChange={(e) => cambiar({ notas: e.target.value })}
          aria-invalid={!!errores.notas}
        />
        <span className="mt-1 block text-right text-xs">{[...f.notas].length} / 4000</span>
        {err('notas')}
      </label>
      <MensajeError texto={error} />
      <div className="flex gap-2">
        <button className={`${boton} sm:w-auto`} disabled={enviando}>
          {enviando ? 'Guardando…' : 'Guardar'}
        </button>
        <button
          type="button"
          className={`${botonSecundario} sm:w-auto`}
          onClick={() => {
            borrarBorrador(clave) // cancelar descarta los cambios (el borrador es solo para el cierre por inactividad)
            alCancelar()
          }}
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}

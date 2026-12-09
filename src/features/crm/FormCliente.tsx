import { useState, type FormEvent } from 'react'
import { borrarBorrador, guardarBorrador, leerBorrador } from '../../lib/sesion'
import type { Cliente } from '../../lib/tipos-bd'
import { boton, botonSecundario, campo, MensajeError } from '../acceso/ui'
import { guardarCliente, validarCliente } from './datos'

type F = { nombre: string; empresa: string; email: string; telefono: string; sector: string; origen: string; notas: string }
const VACIO: F = { nombre: '', empresa: '', email: '', telefono: '', sector: '', origen: '', notas: '' }
const desde = (c?: Cliente): F =>
  c
    ? {
        nombre: c.nombre,
        empresa: c.empresa ?? '',
        email: c.email ?? '',
        telefono: c.telefono ?? '',
        sector: c.sector ?? '',
        origen: c.origen ?? '',
        notas: c.notas ?? '',
      }
    : VACIO

const CAMPOS: { k: keyof F; t: string; tipo?: string }[] = [
  { k: 'nombre', t: 'Nombre *' },
  { k: 'empresa', t: 'Empresa' },
  { k: 'email', t: 'Correo', tipo: 'email' },
  { k: 'telefono', t: 'Teléfono', tipo: 'tel' },
  { k: 'sector', t: 'Sector' },
  { k: 'origen', t: 'Origen' },
]

/** Tras validar: lleva el foco al primer campo marcado como no válido (cuando React ya ha pintado los errores). */
export function enfocarError(form: HTMLFormElement) {
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}

/** Alta y edición de un cliente. El borrador vive solo en memoria (se recupera tras un cierre por inactividad). */
export function FormCliente({
  cliente,
  alGuardar,
  alCancelar,
}: {
  cliente?: Cliente
  alGuardar: (c: Cliente) => void
  alCancelar: () => void
}) {
  const clave = `crm:cliente:${cliente?.id ?? 'nuevo'}`
  const [f, setF] = useState<F>(() => leerBorrador<F>(clave) ?? desde(cliente))
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  function cambiar(k: keyof F, v: string) {
    const n = { ...f, [k]: v }
    setF(n)
    guardarBorrador(clave, n)
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (enviando) return
    const entrada = { ...f, id: cliente?.id }
    const v = validarCliente(entrada)
    if (!v.ok) {
      setErrores(v.errores)
      enfocarError(e.currentTarget as HTMLFormElement)
      return
    }
    setErrores({})
    setError('')
    setEnviando(true)
    try {
      const guardado = await guardarCliente(entrada)
      borrarBorrador(clave)
      alGuardar(guardado)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cliente')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={enviar} noValidate aria-label={cliente ? 'Editar cliente' : 'Nuevo cliente'}>
      <div className="grid gap-4 sm:grid-cols-2">
        {CAMPOS.map((c) => (
          <label key={c.k} className="block text-sm text-tinta-2">
            {c.t}
            <input
              className={campo}
              type={c.tipo ?? 'text'}
              value={f[c.k]}
              onChange={(e) => cambiar(c.k, e.target.value)}
              aria-invalid={!!errores[c.k]}
              required={c.k === 'nombre'}
            />
            {errores[c.k] && (
              <span role="alert" className="mt-1 block text-xs text-error">
                {errores[c.k]}
              </span>
            )}
          </label>
        ))}
      </div>
      <label className="block text-sm text-tinta-2">
        Notas
        <textarea
          className={`${campo} min-h-24 resize-y`}
          value={f.notas}
          onChange={(e) => cambiar('notas', e.target.value)}
          aria-invalid={!!errores.notas}
        />
        <span className="mt-1 block text-right text-xs">{[...f.notas].length} / 4000</span>
        {errores.notas && (
          <span role="alert" className="block text-xs text-error">
            {errores.notas}
          </span>
        )}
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

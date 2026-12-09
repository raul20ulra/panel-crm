import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { boton, campo, MensajeError, Tarjeta } from './ui'

/** Paso 1: correo y contraseña (AAL1). Error siempre genérico. */
export function Entrar() {
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  return (
    <Tarjeta titulo="Panel RSA">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const datos = new FormData(e.currentTarget)
          setEnviando(true)
          setError('')
          let fallo = true
          try {
            const { error } = await supabase.auth.signInWithPassword({
              email: String(datos.get('email')).trim(),
              password: String(datos.get('password')),
            })
            fallo = Boolean(error)
          } catch {
            // Error inesperado (no AuthError): mismo mensaje genérico.
          } finally {
            setEnviando(false)
          }
          if (fallo) setError('No se pudo entrar. Revisa el correo y la contraseña.')
        }}
      >
        <label className="block text-sm text-tinta-2">
          Correo
          <input name="email" type="email" autoComplete="username" maxLength={254} required className={campo} />
        </label>
        <label className="block text-sm text-tinta-2">
          Contraseña
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
            className={campo}
          />
        </label>
        <MensajeError texto={error} />
        <button className={boton} disabled={enviando}>
          Entrar
        </button>
      </form>
    </Tarjeta>
  )
}

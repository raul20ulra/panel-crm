import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { botonSecundario, FormCodigo, MensajeError, Tarjeta } from './ui'

/** Paso 2: código TOTP de la app de autenticación (sube la sesión a AAL2). */
export function Totp({ factorId, salir }: { factorId: string; salir: () => Promise<void> }) {
  const [error, setError] = useState('')

  return (
    <Tarjeta titulo="Segundo factor">
      <p className="mb-4 text-sm text-tinta-2">Escribe el código de tu app de autenticación.</p>
      <div className="space-y-4">
        <FormCodigo
          alEnviar={async (code) => {
            setError('')
            try {
              const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
              if (error) setError('Código no válido. Prueba con el siguiente.')
              return !error
            } catch {
              setError('No se pudo comprobar el código. Inténtalo de nuevo.')
              return false
            }
          }}
        />
        <MensajeError texto={error} />
        <button type="button" className={botonSecundario} onClick={() => void salir()}>
          Salir
        </button>
      </div>
    </Tarjeta>
  )
}

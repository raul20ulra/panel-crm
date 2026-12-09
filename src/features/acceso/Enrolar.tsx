import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { boton, botonSecundario, FormCodigo, MensajeError, Tarjeta } from './ui'

type Nuevo = { id: string; qr: string; secreto: string }

/** Alta del TOTP (solo la primera vez). Borra antes los factores a medias. */
export function Enrolar({ salir }: { salir: () => Promise<void> }) {
  const [nuevo, setNuevo] = useState<Nuevo | null>(null)
  const [error, setError] = useState('')
  const [preparando, setPreparando] = useState(false)

  async function preparar() {
    setPreparando(true)
    setError('')
    try {
      const { data: lista, error: e1 } = await supabase.auth.mfa.listFactors()
      if (e1) throw e1
      for (const f of lista.all.filter((f) => f.factor_type === 'totp' && f.status === 'unverified')) {
        await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error: e2 } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Panel RSA' })
      if (e2) throw e2
      setNuevo({ id: data.id, qr: data.totp.qr_code, secreto: data.totp.secret })
    } catch {
      setError('No se pudo preparar el segundo factor. Inténtalo de nuevo.')
    }
    setPreparando(false)
  }

  return (
    <Tarjeta titulo="Activa el segundo factor">
      <div className="space-y-4">
        {!nuevo ? (
          <>
            <p className="text-sm text-tinta-2">
              El panel exige un código de una app de autenticación además de la contraseña.
            </p>
            <button className={boton} onClick={preparar} disabled={preparando}>
              Configurar el segundo factor
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-tinta-2">Escanea el código con tu app y escribe el código que te muestre.</p>
            <img
              src={nuevo.qr}
              alt="Código QR para la app de autenticación"
              className="mx-auto size-48 rounded-m bg-white p-2"
            />
            <p className="text-xs text-tinta-2">
              Si no puedes escanearlo, introduce esta clave en la app:
              <code className="mt-1 block break-all font-mono text-tinta select-all">{nuevo.secreto}</code>
            </p>
            <FormCodigo
              alEnviar={async (code) => {
                setError('')
                try {
                  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: nuevo.id, code })
                  if (error) setError('Código no válido. Prueba con el siguiente.')
                  return !error
                } catch {
                  setError('No se pudo comprobar el código. Inténtalo de nuevo.')
                  return false
                }
              }}
            />
          </>
        )}
        <MensajeError texto={error} />
        <button type="button" className={botonSecundario} onClick={() => void salir()}>
          Salir
        </button>
      </div>
    </Tarjeta>
  )
}

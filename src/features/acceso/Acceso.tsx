import { useEffect, useState } from 'react'
import { useInactividad } from '../../lib/sesion'
import { supabase } from '../../lib/supabase'
import { Enrolar } from './Enrolar'
import { Entrar } from './Entrar'
import { Totp } from './Totp'
import { boton, MensajeError, Tarjeta } from './ui'

type Props = { estado: 'fuera' | 'mfa'; salir: () => Promise<void> }

/** Decide la pantalla de acceso: entrar → (enrolar la primera vez) → TOTP. */
export function Acceso({ estado, salir }: Props) {
  return estado === 'fuera' ? <Entrar /> : <SegundoFactor salir={salir} />
}

function SegundoFactor({ salir }: { salir: () => Promise<void> }) {
  // La sesión AAL1 (solo contraseña) también caduca a los 30 min sin actividad.
  useInactividad(30, 28, salir)
  const [factor, setFactor] = useState<string | null | undefined>(undefined) // undefined = cargando
  const [fallo, setFallo] = useState(false)

  useEffect(() => {
    let vivo = true
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!vivo) return
      if (error) return setFallo(true)
      setFactor(data.totp[0]?.id ?? null) // `totp` solo trae los verificados
    })
    return () => {
      vivo = false
    }
  }, [])

  if (fallo)
    return (
      <Tarjeta titulo="Segundo factor">
        <MensajeError texto="No se pudo comprobar el segundo factor." />
        <button className={`${boton} mt-4`} onClick={() => void salir()}>
          Volver a entrar
        </button>
      </Tarjeta>
    )
  if (factor === undefined) return <Cargando />
  return factor ? <Totp factorId={factor} salir={salir} /> : <Enrolar salir={salir} />
}

export function Cargando() {
  return (
    <main className="grid min-h-dvh place-items-center bg-fondo text-tinta-2" aria-busy="true">
      <p>Cargando…</p>
    </main>
  )
}

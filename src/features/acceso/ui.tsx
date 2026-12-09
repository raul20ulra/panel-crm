import type { ReactNode } from 'react'

// Piezas comunes de las pantallas de acceso (tokens de sistema-visual).
export function Tarjeta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-fondo p-6 text-tinta">
      <section className="hoja w-full max-w-sm rounded-xl p-8">
        <img src="/icono.svg" alt="" width="64" height="64" className="mb-5 size-16 rounded-[18px]" />
        {titulo !== 'Panel RSA' && <p className="text-sm font-semibold uppercase tracking-wider text-tinta-2">Panel RSA</p>}
        <h1 className="mb-6 mt-1 font-display text-[1.75rem] font-bold tracking-tight">{titulo}</h1>
        {children}
      </section>
    </main>
  )
}

export const campo =
  'mt-1 block min-h-11 w-full rounded-[12px] border border-campo bg-superficie px-3.5 py-2.5 text-base text-tinta ' +
  'placeholder:text-tinta-2 focus:border-acento focus:outline-none focus-visible:ring-2 focus-visible:ring-acento/50'

export const boton =
  'min-h-11 w-full rounded-[12px] bg-acento px-4 py-2.5 font-semibold text-sobre-acento transition-[opacity,transform] duration-200 ' +
  'ease-salida hover:opacity-90 active:scale-[0.98] disabled:opacity-50 focus:outline-none focus-visible:ring-2 ' +
  'focus-visible:ring-acento focus-visible:ring-offset-2 focus-visible:ring-offset-fondo motion-reduce:transition-none motion-reduce:active:scale-100'

export const botonSecundario =
  'min-h-11 w-full rounded-[12px] px-4 py-2 font-medium text-acento hover:bg-superficie-2 focus:outline-none ' +
  'focus-visible:ring-2 focus-visible:ring-acento'

export function MensajeError({ texto }: { texto: string }) {
  return texto ? (
    <p role="alert" className="text-sm text-error">
      {texto}
    </p>
  ) : null
}

/** Formulario de código TOTP de 6 cifras. */
export function FormCodigo({ alEnviar }: { alEnviar: (codigo: string) => Promise<boolean> }) {
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const input = form.elements.namedItem('codigo') as HTMLInputElement
        const btn = form.querySelector('button')!
        btn.disabled = true
        try {
          if (!(await alEnviar(input.value.trim()))) input.select()
        } finally {
          btn.disabled = false // si alEnviar lanza (red), el botón no se queda bloqueado
        }
      }}
    >
      <label className="block text-sm text-tinta-2">
        Código de 6 cifras
        <input
          name="codigo"
          className={`${campo} text-center font-mono text-lg tracking-[0.4em]`}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
        />
      </label>
      <button className={boton}>Verificar</button>
    </form>
  )
}

import { IconoCheck, IconoSalir } from '../../app/Iconos'
import { APARIENCIAS, TONOS, useTema } from '../../lib/tema'

// Ajustes del panel: apariencia (control segmentado), tono pastel (muestras) y cerrar sesión.
// Los dos selectores son grupos de radio nativos: teclado (flechas) y lectores de pantalla sin trabajo extra.
export function Ajustes({ salir }: { salir: () => Promise<void> }) {
  const { tema, cambiar } = useTema()

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="titulo-grande">Ajustes</h1>

      <section aria-labelledby="a-apariencia" className="space-y-2">
        <h2 id="a-apariencia" className="px-4 text-[13px] font-medium uppercase tracking-wide text-tinta-2">
          Apariencia
        </h2>
        <div className="tarjeta rounded-[18px] p-4">
          <fieldset>
            <legend className="sr-only">Apariencia</legend>
            <div className="segmentado grid w-full grid-cols-3">
              {APARIENCIAS.map((a) => (
                <label
                  key={a.id}
                  className="flex min-h-11 cursor-pointer items-center justify-center rounded-[8px] px-2 text-sm text-tinta-2 transition-colors hover:text-tinta has-[:checked]:bg-segmento has-[:checked]:font-semibold has-[:checked]:text-tinta has-[:checked]:shadow-[0_1px_3px_rgba(11,15,20,0.12)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento motion-reduce:transition-none"
                >
                  <input
                    type="radio"
                    name="apariencia"
                    value={a.id}
                    checked={tema.apariencia === a.id}
                    onChange={() => cambiar({ apariencia: a.id })}
                    className="sr-only"
                  />
                  {a.nombre}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 px-1 text-sm text-tinta-2">«Automático» sigue el modo claro u oscuro de tu dispositivo.</p>
        </div>
      </section>

      <section aria-labelledby="a-tono" className="space-y-2">
        <h2 id="a-tono" className="px-4 text-[13px] font-medium uppercase tracking-wide text-tinta-2">
          Tono
        </h2>
        <fieldset className="tarjeta overflow-hidden rounded-[18px]">
          <legend className="sr-only">Tono</legend>
          <ul className="divide-y divide-linea/80">
            {TONOS.map((t) => (
              <li key={t.id}>
                <label className="flex min-h-[3.25rem] cursor-pointer items-center gap-3.5 px-4 py-2 hover:bg-superficie-2/60 has-[:focus-visible]:bg-superficie-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-acento">
                  <input
                    type="radio"
                    name="tono"
                    value={t.id}
                    checked={tema.tono === t.id}
                    onChange={() => cambiar({ tono: t.id })}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-black/10 ring-inset"
                    style={{ background: `linear-gradient(135deg, ${t.suave} 0 50%, ${t.acento} 50% 100%)` }}
                  />
                  <span className="flex-1 text-[17px]">{t.nombre}</span>
                  {tema.tono === t.id && <IconoCheck className="size-5 text-acento" />}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <p className="px-4 text-sm text-tinta-2">Cambia el color de fondo, los botones y los enlaces. Se guarda en este navegador.</p>
      </section>

      <section aria-labelledby="a-sesion" className="space-y-2">
        <h2 id="a-sesion" className="px-4 text-[13px] font-medium uppercase tracking-wide text-tinta-2">
          Sesión
        </h2>
        <div className="tarjeta overflow-hidden rounded-[18px]">
          <button
            type="button"
            onClick={() => void salir()}
            className="flex min-h-[3.25rem] w-full items-center gap-3.5 px-4 text-left text-[17px] text-error hover:bg-superficie-2/60 focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-acento"
          >
            <IconoSalir className="size-5" />
            Cerrar sesión
          </button>
        </div>
      </section>
    </div>
  )
}

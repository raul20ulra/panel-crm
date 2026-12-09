import { useEffect, useRef, type ComponentType, type KeyboardEvent, type SVGProps } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { Acceso, Cargando } from '../features/acceso/Acceso'
import { Ajustes } from '../features/ajustes/Ajustes'
import { Crm } from '../features/crm/Crm'
import { Inicio } from '../features/inicio/Inicio'
import { Asistente } from '../features/presupuestos/Asistente'
import { Editor } from '../features/presupuestos/Editor'
import { Imprimible } from '../features/presupuestos/Imprimible'
import { Presupuestos } from '../features/presupuestos/Presupuestos'
import { Tarifas } from '../features/presupuestos/Tarifas'
import { useInactividad, useSesion } from '../lib/sesion'
import { IconoAjustes, IconoCrm, IconoInicio, IconoPresupuestos, IconoSalir } from './Iconos'

// Puerta única: nada del panel se monta sin AAL2.
export function Rutas() {
  const { estado, salir } = useSesion()
  if (estado === 'cargando') return <Cargando />
  if (estado !== 'dentro') return <Acceso estado={estado} salir={salir} />
  return (
    <HashRouter>
      <Panel salir={salir} />
    </HashRouter>
  )
}

type Seccion = { ruta: string; nombre: string; corto?: string; Icono: ComponentType<SVGProps<SVGSVGElement>> }
const SECCIONES: Seccion[] = [
  { ruta: '/', nombre: 'Inicio', Icono: IconoInicio },
  { ruta: '/crm', nombre: 'CRM', Icono: IconoCrm },
  { ruta: '/presupuestos', nombre: 'Presupuestos', corto: 'Presup.', Icono: IconoPresupuestos },
]
const AJUSTES: Seccion = { ruta: '/ajustes', nombre: 'Ajustes', Icono: IconoAjustes }
const foco = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-acento'

function Panel({ salir }: { salir: () => Promise<void> }) {
  const { aviso, seguir } = useInactividad(30, 28)
  const principal = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const primera = useRef(true)

  // Título de la pestaña y foco al cambiar de sección (HashRouter no mueve el foco ni avisa a los lectores).
  useEffect(() => {
    const nombre = [...SECCIONES, AJUSTES].find((x) => x.ruta === pathname)?.nombre
    document.title = nombre ? `${nombre} · Panel RSA` : 'Panel RSA'
    if (primera.current) {
      primera.current = false
      return
    }
    const h1 = principal.current?.querySelector('h1')
    if (h1) {
      h1.setAttribute('tabindex', '-1')
      h1.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [pathname])

  return (
    <div className="min-h-dvh bg-fondo font-sans text-tinta lg:pl-64">
      <a
        href="#contenido"
        onClick={(e) => {
          e.preventDefault() // con HashRouter, un ancla real cambiaría la ruta
          principal.current?.focus()
        }}
        className="sr-only z-[60] rounded-[12px] bg-acento px-4 py-2 font-semibold text-sobre-acento focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:outline-none focus:ring-2 focus:ring-tinta"
      >
        Saltar al contenido
      </a>
      {/* Escritorio: barra lateral translúcida. Móvil: barra superior + barra de pestañas (más abajo). */}
      <aside aria-label="Panel RSA" className="no-imprimir barra fixed inset-y-0 left-0 z-40 hidden w-64 flex-col gap-6 border-r border-linea/70 p-4 lg:flex">
        <Marca />
        <Navegacion clase="flex flex-1 flex-col gap-1" />
        <div className="flex flex-col gap-1 border-t border-linea/70 pt-3">
          <EnlaceSeccion s={AJUSTES} />
          <button className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] text-error hover:bg-superficie-2 ${foco}`} onClick={() => void salir()}>
            <IconoSalir className="size-5" />
            Salir
          </button>
        </div>
      </aside>
      <header className="no-imprimir barra sticky top-0 z-30 flex items-center justify-between border-b border-linea/70 px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] lg:hidden">
        <Marca />
        <NavLink
          to="/ajustes"
          aria-label="Ajustes"
          className={({ isActive }) => `grid size-11 place-items-center rounded-full ${isActive ? 'bg-suave text-tinta' : 'text-acento hover:bg-superficie-2'} ${foco}`}
        >
          <IconoAjustes className="size-[22px]" />
        </NavLink>
      </header>
      <div className="no-imprimir barra fixed inset-x-0 bottom-0 z-40 border-t border-linea/70 pb-[env(safe-area-inset-bottom)] lg:hidden">
        <Navegacion clase="mx-auto grid max-w-lg grid-cols-5" movil />
      </div>

      {aviso && <AvisoInactividad seguir={seguir} />}

      <main
        id="contenido"
        ref={principal}
        tabIndex={-1}
        className="px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 focus:outline-none sm:px-6 sm:pb-[calc(6rem+env(safe-area-inset-bottom))] lg:px-10 lg:pb-10 lg:pt-10"
      >
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/ajustes" element={<Ajustes salir={salir} />} />
          <Route path="/crm" element={<Crm />} />
          <Route path="/presupuestos" element={<Presupuestos />} />
          <Route path="/presupuestos/nuevo" element={<Asistente />} />
          <Route path="/presupuestos/tarifas" element={<Tarifas />} />
          <Route path="/presupuestos/:id" element={<Editor />} />
          <Route path="/presupuestos/:id/imprimir" element={<Imprimible />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

const FOCALIZABLES = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Diálogo modal: foco dentro (Tab/Shift+Tab ciclan), Escape = seguir, y el foco vuelve a donde estaba. */
function AvisoInactividad({ seguir }: { seguir: () => void }) {
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    caja.current?.querySelector<HTMLElement>('button')?.focus()
    // Lo de detrás no es operable ni se lee mientras el diálogo está abierto.
    const fondo = caja.current?.parentElement?.querySelectorAll<HTMLElement>(':scope > :not([data-aviso])') ?? []
    fondo.forEach((el) => el.setAttribute('inert', ''))
    return () => {
      fondo.forEach((el) => el.removeAttribute('inert'))
      if (previo && document.contains(previo)) previo.focus({ preventScroll: true })
    }
  }, [])

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      seguir()
      return
    }
    if (e.key !== 'Tab') return
    const items = Array.from(caja.current?.querySelectorAll<HTMLElement>(FOCALIZABLES) ?? [])
    if (items.length === 0) return
    const primero = items[0]
    const ultimo = items[items.length - 1]
    const activo = document.activeElement
    if (e.shiftKey && (activo === primero || !caja.current?.contains(activo))) {
      e.preventDefault()
      ultimo.focus()
    } else if (!e.shiftKey && (activo === ultimo || !caja.current?.contains(activo))) {
      e.preventDefault()
      primero.focus()
    }
  }

  return (
    <div
      ref={caja}
      data-aviso
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="aviso-inactividad"
      onKeyDown={teclas}
      className="hoja fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 max-h-[calc(100dvh-8rem)] overflow-y-auto lg:bottom-4 mx-auto max-w-md rounded-[22px] p-5"
    >
      <p id="aviso-inactividad" className="mb-3">
        Por inactividad, la sesión se cerrará en 2 minutos. Lo que estés escribiendo se guarda hasta que vuelvas a entrar.
      </p>
      <button
        onClick={seguir}
        className="min-h-11 rounded-[12px] bg-acento px-4 py-2 font-semibold text-sobre-acento focus:outline-none focus-visible:ring-2 focus-visible:ring-acento focus-visible:ring-offset-2 focus-visible:ring-offset-superficie"
      >
        Seguir conectado
      </button>
    </div>
  )
}

function Marca() {
  return (
    <p className="flex items-center gap-2.5 px-1 font-display text-[17px] font-semibold tracking-tight">
      <img src="/icono.svg" alt="" width="30" height="30" className="size-[30px] rounded-[8px]" />
      Panel RSA
    </p>
  )
}

function EnlaceSeccion({ s }: { s: Seccion }) {
  return (
    <NavLink
      to={s.ruta}
      end={s.ruta === '/'}
      className={({ isActive }) =>
        `flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] transition-colors ${foco} ${
          isActive ? 'bg-suave font-semibold text-tinta' : 'text-tinta hover:bg-superficie-2'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <s.Icono className={`size-5 ${isActive ? 'text-tinta' : 'text-acento'}`} />
          {s.nombre}
        </>
      )}
    </NavLink>
  )
}

function Navegacion({ clase, movil = false }: { clase: string; movil?: boolean }) {
  return (
    <nav aria-label="Secciones" className={clase}>
      {SECCIONES.map((s) =>
        movil ? (
          <NavLink
            key={s.ruta}
            to={s.ruta}
            end={s.ruta === '/'}
            className={({ isActive }) =>
              `flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 pt-1.5 text-[11px] font-medium ${foco} ${
                isActive ? 'text-acento' : 'text-tinta-2 hover:text-tinta'
              }`
            }
          >
            <s.Icono className="size-6" />
            <span aria-hidden={s.corto ? true : undefined}>{s.corto ?? s.nombre}</span>
            {s.corto && <span className="sr-only">{s.nombre}</span>}
          </NavLink>
        ) : (
          <EnlaceSeccion key={s.ruta} s={s} />
        ),
      )}
    </nav>
  )
}

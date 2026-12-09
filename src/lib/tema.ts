import { useCallback, useEffect, useState } from 'react'

// Tono y apariencia del panel. Se guardan en localStorage (con try/catch: en privado o bloqueado,
// el panel sigue con los valores por defecto). public/tema.js aplica lo mismo antes del primer pintado.

export const TONOS = [
  { id: 'cielo', nombre: 'Cielo', fondo: '#eef7fb', acento: '#356782', suave: '#b0deee' },
  { id: 'lavanda', nombre: 'Lavanda', fondo: '#f4f2fb', acento: '#5b4b9e', suave: '#ddd5f5' },
  { id: 'menta', nombre: 'Menta', fondo: '#eef8f3', acento: '#2c6e55', suave: '#c4ead6' },
  { id: 'melocoton', nombre: 'Melocotón', fondo: '#fcf3ee', acento: '#9a4a2e', suave: '#f7d5c4' },
  { id: 'rosa', nombre: 'Rosa', fondo: '#fcf1f5', acento: '#94405f', suave: '#f5cddd' },
] as const

export const APARIENCIAS = [
  { id: 'auto', nombre: 'Automático' },
  { id: 'claro', nombre: 'Claro' },
  { id: 'oscuro', nombre: 'Oscuro' },
] as const

export type Tono = (typeof TONOS)[number]['id']
export type Apariencia = (typeof APARIENCIAS)[number]['id']
export interface Tema {
  tono: Tono
  apariencia: Apariencia
}

export const CLAVE_TEMA = 'panel-rsa:tema'
export const TEMA_POR_DEFECTO: Tema = { tono: 'cielo', apariencia: 'auto' }
export const FONDO_OSCURO = '#0b0f14'

const esTono = (v: unknown): v is Tono => TONOS.some((t) => t.id === v)
const esApariencia = (v: unknown): v is Apariencia => APARIENCIAS.some((a) => a.id === v)

/** Lee la preferencia guardada; cualquier valor raro o un fallo de almacenamiento → por defecto. */
export function leerTema(): Tema {
  try {
    const crudo = JSON.parse(localStorage.getItem(CLAVE_TEMA) ?? 'null') as Partial<Tema> | null
    return {
      tono: esTono(crudo?.tono) ? crudo.tono : TEMA_POR_DEFECTO.tono,
      apariencia: esApariencia(crudo?.apariencia) ? crudo.apariencia : TEMA_POR_DEFECTO.apariencia,
    }
  } catch {
    return { ...TEMA_POR_DEFECTO }
  }
}

export function guardarTema(tema: Tema): void {
  try {
    localStorage.setItem(CLAVE_TEMA, JSON.stringify(tema))
  } catch {
    // sin almacenamiento: el cambio vale para esta visita
  }
}

function sistemaOscuro(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

export function esOscuro(tema: Tema, oscuroSistema = sistemaOscuro()): boolean {
  return tema.apariencia === 'oscuro' || (tema.apariencia === 'auto' && oscuroSistema)
}

/** Color de la barra del navegador / estado para el tema. */
export function colorBarra(tema: Tema, oscuroSistema = sistemaOscuro()): string {
  return esOscuro(tema, oscuroSistema) ? FONDO_OSCURO : (TONOS.find((t) => t.id === tema.tono) ?? TONOS[0]).fondo
}

/** Pone data-tono y data-apariencia en <html> y actualiza meta theme-color. */
export function aplicarTema(tema: Tema, doc: Document = document): void {
  const raiz = doc.documentElement
  raiz.dataset.tono = tema.tono
  if (tema.apariencia === 'auto') delete raiz.dataset.apariencia
  else raiz.dataset.apariencia = tema.apariencia
  let meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = doc.createElement('meta')
    meta.name = 'theme-color'
    doc.head.appendChild(meta)
  }
  meta.content = colorBarra(tema)
}

/** Hook para Ajustes: estado + cambiar (aplica y guarda). En «Automático» sigue al sistema en vivo. */
export function useTema() {
  const [tema, setTema] = useState<Tema>(leerTema)

  const cambiar = useCallback((parcial: Partial<Tema>) => {
    setTema((previo) => {
      const nuevo = { ...previo, ...parcial }
      aplicarTema(nuevo)
      guardarTema(nuevo)
      return nuevo
    })
  }, [])

  useEffect(() => {
    if (tema.apariencia !== 'auto') return
    let mq: MediaQueryList
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)')
    } catch {
      return
    }
    const alCambiar = () => aplicarTema(tema)
    mq.addEventListener?.('change', alCambiar)
    return () => mq.removeEventListener?.('change', alCambiar)
  }, [tema])

  return { tema, cambiar }
}

import { useEffect, useId, useState } from 'react'
import { supabase } from './supabase'

// Clave primaria de cada tabla (para aplicar los eventos en vivo). Por defecto, id.
const CLAVE: Record<string, string> = {}
const clavePrimaria = (tabla: string) => CLAVE[tabla] ?? 'id'

/** `filtro` con la sintaxis de Realtime: «columna=eq.valor». */
function partirFiltro(filtro?: string): [string, string] | null {
  const m = filtro?.match(/^([a-z_][a-z0-9_]*)=eq\.(.*)$/i)
  return m ? [m[1], m[2]] : null
}

/**
 * Carga inicial + Realtime de una tabla (RLS decide qué se ve). Devuelve las filas en vivo.
 * Se vuelve a cargar al (re)conectar el canal, para no perder cambios entre la carga y la suscripción.
 */
export function useTabla<T>(tabla: string, filtro?: string): { filas: T[]; cargando: boolean; error: boolean } {
  const sufijo = useId()
  const [filas, setFilas] = useState<T[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    const pk = clavePrimaria(tabla)
    const f = partirFiltro(filtro)
    let vivo = true

    async function cargar() {
      let q = supabase.from(tabla).select('*')
      if (f) q = q.eq(f[0], f[1])
      let data: unknown
      let fallo = false
      try {
        const r = await q
        data = r.data
        fallo = !!r.error || !r.data
      } catch {
        fallo = true
      }
      if (!vivo) return
      if (!fallo) setFilas(data as T[])
      setError(fallo)
      setCargando(false)
    }
    void cargar()

    const canal = supabase
      .channel(`${tabla}:${filtro ?? '*'}:${sufijo}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tabla, ...(filtro ? { filter: filtro } : {}) },
        (p: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => {
          if (!vivo) return
          if (p.eventType === 'DELETE') {
            setFilas((prev) => prev.filter((x) => (x as Record<string, unknown>)[pk] !== p.old[pk]))
          } else {
            setFilas((prev) => {
              const i = prev.findIndex((x) => (x as Record<string, unknown>)[pk] === p.new[pk])
              const nueva = p.new as T
              return i < 0 ? [...prev, nueva] : prev.map((x, j) => (j === i ? nueva : x))
            })
          }
        },
      )
      .subscribe((estado) => {
        if (estado === 'SUBSCRIBED') void cargar()
      })

    return () => {
      vivo = false
      void supabase.removeChannel(canal)
    }
  }, [tabla, filtro, sufijo])

  return { filas, cargando, error }
}

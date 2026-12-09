import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aplicarTema, CLAVE_TEMA, colorBarra, guardarTema, leerTema, TEMA_POR_DEFECTO } from './tema'

function simularSistema(oscuro: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: oscuro && q.includes('dark'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

describe('tema', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-tono')
    document.documentElement.removeAttribute('data-apariencia')
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove())
    simularSistema(false)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('por defecto: Cielo y Automático', () => {
    expect(leerTema()).toEqual({ tono: 'cielo', apariencia: 'auto' })
    expect(TEMA_POR_DEFECTO).toEqual({ tono: 'cielo', apariencia: 'auto' })
  })

  it('guarda y vuelve a leer la preferencia', () => {
    guardarTema({ tono: 'lavanda', apariencia: 'oscuro' })
    expect(JSON.parse(localStorage.getItem(CLAVE_TEMA)!)).toEqual({ tono: 'lavanda', apariencia: 'oscuro' })
    expect(leerTema()).toEqual({ tono: 'lavanda', apariencia: 'oscuro' })
  })

  it('valores raros o JSON roto → por defecto, campo a campo', () => {
    localStorage.setItem(CLAVE_TEMA, '{roto')
    expect(leerTema()).toEqual(TEMA_POR_DEFECTO)
    localStorage.setItem(CLAVE_TEMA, JSON.stringify({ tono: 'verde', apariencia: 'claro' }))
    expect(leerTema()).toEqual({ tono: 'cielo', apariencia: 'claro' })
  })

  it('si localStorage falla, no rompe (lee por defecto y guardar no lanza)', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    expect(leerTema()).toEqual(TEMA_POR_DEFECTO)
    expect(() => guardarTema({ tono: 'menta', apariencia: 'claro' })).not.toThrow()
    get.mockRestore()
    set.mockRestore()
  })

  it('aplica data-tono, data-apariencia y meta theme-color', () => {
    aplicarTema({ tono: 'melocoton', apariencia: 'claro' })
    const raiz = document.documentElement
    expect(raiz.dataset.tono).toBe('melocoton')
    expect(raiz.dataset.apariencia).toBe('claro')
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#fcf3ee')

    aplicarTema({ tono: 'rosa', apariencia: 'oscuro' })
    expect(raiz.dataset.apariencia).toBe('oscuro')
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1)
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#0b0f14')

    aplicarTema({ tono: 'rosa', apariencia: 'auto' })
    expect(raiz.hasAttribute('data-apariencia')).toBe(false)
  })

  it('Automático sigue al sistema para el color de la barra', () => {
    expect(colorBarra({ tono: 'menta', apariencia: 'auto' }, false)).toBe('#eef8f3')
    expect(colorBarra({ tono: 'menta', apariencia: 'auto' }, true)).toBe('#0b0f14')
    expect(colorBarra({ tono: 'menta', apariencia: 'claro' }, true)).toBe('#eef8f3')
  })
})

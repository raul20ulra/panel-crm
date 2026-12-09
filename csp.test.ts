import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { comprobarBuildPublicable, cspPara, origenSupabase } from './csp'

describe('CSP del panel', () => {
  it('connect-src solo permite la URL de Supabase y su websocket', () => {
    const csp = cspPara('https://abcdefghijklmnop.supabase.co/')
    const connect = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('connect-src'))
    expect(connect).toBe('connect-src https://abcdefghijklmnop.supabase.co wss://abcdefghijklmnop.supabase.co')
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/)
  })

  it('rechaza URLs que no son https o traen ruta o credenciales', () => {
    expect(() => origenSupabase('')).toThrow()
    expect(() => origenSupabase('http://x.supabase.co')).toThrow()
    expect(() => origenSupabase('https://x.supabase.co/rest')).toThrow()
    expect(() => origenSupabase('https://a:b@x.supabase.co')).toThrow()
  })

  it('freno de publicación: el build normal exige URL real y clave publishable', () => {
    const real = 'https://abcdefghijklmnop.supabase.co'
    expect(() => comprobarBuildPublicable('production', 'https://ejemplo-ficticio.supabase.co', 'sb_publishable_x')).toThrow()
    expect(() => comprobarBuildPublicable('production', 'https://ficticio-solo-build.supabase.co', 'sb_publishable_x')).toThrow()
    expect(() => comprobarBuildPublicable('production', real, undefined)).toThrow()
    expect(() => comprobarBuildPublicable('production', real, 'sb_secret_x')).toThrow()
    expect(() => comprobarBuildPublicable('production', real, 'sb_publishable_x')).not.toThrow()
    expect(() => comprobarBuildPublicable('verificacion', 'https://ficticio-solo-build.supabase.co', undefined)).not.toThrow()
  })

  it('index.html trae la CSP con el marcador y robots noindex', () => {
    const html = readFileSync(join(import.meta.dirname, 'index.html'), 'utf8')
    expect(html).toContain('http-equiv="Content-Security-Policy"')
    expect(html).toContain('%CSP%')
    expect(html).toContain('noindex')
    const robots = readFileSync(join(import.meta.dirname, 'public/robots.txt'), 'utf8')
    expect(robots).toMatch(/User-agent: \*\s+Disallow: \//)
  })
})

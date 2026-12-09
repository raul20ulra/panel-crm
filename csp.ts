// CSP del panel (ESPECIFICACION §5.5): sin terceros; connect-src solo Supabase (https + wss).

export function origenSupabase(url: string): string {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new Error('VITE_SUPABASE_URL falta o no es una URL')
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') {
    throw new Error('VITE_SUPABASE_URL debe ser https://<ref>.supabase.co, sin ruta ni credenciales')
  }
  return u.host
}

/**
 * Freno de publicación: un build normal (no `--mode verificacion`) necesita la URL real y la clave publishable.
 * Así `dist/` nunca sale con una dirección ficticia ni sin clave.
 */
export function comprobarBuildPublicable(mode: string, url: string | undefined, clave: string | undefined): void {
  if (mode === 'verificacion') return
  const host = origenSupabase(url ?? '')
  if (/ficticio|ejemplo|example|localhost/i.test(host)) {
    throw new Error(`VITE_SUPABASE_URL (${host}) es ficticia: usa la de .env.local o "npm run build:verificar"`)
  }
  if (!clave || clave.startsWith('sb_secret_')) {
    throw new Error('Falta VITE_SUPABASE_PUBLISHABLE_KEY (publishable) en .env.local: el build no sirve para publicar')
  }
}

export function cspPara(url: string): string {
  const host = origenSupabase(url)
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src https://${host} wss://${host}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "manifest-src 'self'",
    "worker-src 'none'",
  ].join('; ')
}

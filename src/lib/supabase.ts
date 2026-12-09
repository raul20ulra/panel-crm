import { createClient } from '@supabase/supabase-js'

// Cliente único del panel. Solo valores públicos (URL + clave publishable) leídos de .env.local.
const url = import.meta.env.VITE_SUPABASE_URL
const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !clave) throw new Error('Falta VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en .env.local')
// Freno: si alguien pone la clave secreta por error, el panel no arranca.
if (clave.startsWith('sb_secret_') || esServiceRole(clave)) throw new Error('Clave no permitida en el panel')

function esServiceRole(jwt: string): boolean {
  try {
    return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'
  } catch {
    return false
  }
}

export const supabase = createClient(url, clave, {
  auth: {
    // La sesión vive solo en esta pestaña (sessionStorage) y se renueva sola (refresh rotativo).
    storage: window.sessionStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
})

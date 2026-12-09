/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { comprobarBuildPublicable, cspPara } from './csp.ts'

// Sustituye %CSP% en index.html. En build exige VITE_SUPABASE_URL válida (si no, falla).
// En desarrollo quita la meta: Vite inyecta estilos en línea y usa su propio websocket.
function csp(url: string | undefined, clave: string | undefined): Plugin {
  let build = false
  return {
    name: 'panel-csp',
    configResolved: (c) => {
      build = c.command === 'build'
      if (build) comprobarBuildPublicable(c.mode, url, clave)
    },
    transformIndexHtml: (html) =>
      build
        ? html.replace('%CSP%', cspPara(url ?? ''))
        : html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_')
  return {
  plugins: [react(), tailwindcss(), csp(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)],
  build: { sourcemap: false },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
  }
})

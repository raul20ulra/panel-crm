import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Rutas } from './app/Rutas'
import { aplicarTema, leerTema } from './lib/tema'
import './estilos.css'

// public/tema.js ya lo aplicó antes del primer pintado; aquí se repite por si ese archivo no cargó.
aplicarTema(leerTema())

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Rutas />
  </StrictMode>,
)

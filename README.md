# Panel CRM y presupuestos

Panel interno que uso en mi proyecto RSA Design para llevar clientes, oportunidades y presupuestos. Versión pública: **sin datos** y sin las integraciones privadas.

## Qué hace
- **CRM:** clientes, oportunidades en un tablero por etapas (se mueven con un desplegable, usable con teclado y en el móvil), próximos pasos con aviso de vencidos, historial de actividad y búsqueda.
- **Presupuestos:** asistente por preguntas, editor de líneas, cálculo de totales (descuentos, urgencia, impuestos, cuotas mensuales), versión imprimible y tarifas cargadas desde un JSON validado.
- **Inicio:** resumen en vivo (Supabase Realtime) de vencidos, oportunidades nuevas y embudo por etapas.

## Stack
React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router · Zod · Supabase (PostgreSQL, Auth, Realtime) · Vitest + Testing Library.

## Seguridad
- **RLS** en todas las tablas (`owner_id = auth.uid()`) y política restrictiva **AAL2**: sin segundo factor no se ve nada.
- Acceso con contraseña + **TOTP**; registro cerrado; sesión solo en la pestaña, cierre por inactividad (aviso a los 28 min, salida a los 30).
- **CSP** generada en el build desde la URL de Supabase; el cliente se niega a arrancar con una clave secreta.
- Validación con Zod antes de llamar a la base y errores genéricos hacia la interfaz.
- Migraciones en `supabase/migrations/` y pruebas SQL de las políticas en `supabase/tests/`.

## Probarlo
```bash
npm ci
npm test               # 105 tests
npm run build:verificar  # build con URL ficticia (.env.verificacion)
```
Para usarlo con tu propio Supabase: aplica las migraciones, copia `.env.example` a `.env.local` y pon la URL y la clave *publishable* (nunca la `service_role`).

© Raúl Sánchez · RSA Design.

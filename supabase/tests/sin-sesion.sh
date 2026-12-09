#!/bin/sh
# Comprobación sin sesión: con la clave publishable y sin JWT de usuario,
# cada tabla debe devolver [] en GET y rechazar POST/PATCH/DELETE (401/403, o 0 filas tocadas).
# Tras aplicar 20261108213806_endurecer_permisos.sql (anon sin permisos): GET, POST, PATCH y DELETE → 401 (42501).
# Uso: sh supabase/tests/sin-sesion.sh <ruta a .env.local>
# No imprime ninguna clave.
set -u
ENV_FILE="${1:-.env.local}"
URL=$(grep '^VITE_SUPABASE_URL=' "$ENV_FILE" | cut -d= -f2- | tr -d '"' | tr -d "'")
KEY=$(grep '^VITE_SUPABASE_PUBLISHABLE_KEY=' "$ENV_FILE" | cut -d= -f2- | tr -d '"' | tr -d "'")
[ -n "$URL" ] || { echo "Falta la URL"; exit 1; }
[ -n "$KEY" ] || { echo "Falta la clave publishable"; exit 1; }

for T in clientes oportunidades actividades tarifas_fuentes presupuesto_plantillas presupuestos; do
  G=$(curl -s -o /tmp/sin_sesion_body -w '%{http_code}' "$URL/rest/v1/$T?select=*&limit=5" -H "apikey: $KEY")
  GB=$(head -c 120 /tmp/sin_sesion_body)
  P=$(curl -s -o /tmp/sin_sesion_post -w '%{http_code}' -X POST "$URL/rest/v1/$T" -H "apikey: $KEY" \
      -H 'Content-Type: application/json' -H 'Prefer: return=minimal' -d '{}')
  PB=$(head -c 120 /tmp/sin_sesion_post)
  U=$(curl -s -o /tmp/sin_sesion_patch -w '%{http_code}' -X PATCH "$URL/rest/v1/$T?created_at=lt.1900-01-01" -H "apikey: $KEY" \
      -H 'Content-Type: application/json' -H 'Prefer: return=representation' -d '{"updated_at":"2000-01-01"}')
  UB=$(head -c 80 /tmp/sin_sesion_patch)
  D=$(curl -s -o /tmp/sin_sesion_del -w '%{http_code}' -X DELETE "$URL/rest/v1/$T?created_at=lt.1900-01-01" -H "apikey: $KEY" \
      -H 'Prefer: return=representation')
  DB=$(head -c 80 /tmp/sin_sesion_del)
  echo "$T | GET $G $GB | POST $P $PB | PATCH $U $UB | DELETE $D $DB"
done
rm -f /tmp/sin_sesion_*

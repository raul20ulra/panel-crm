-- Endurecer permisos del CRM (defensa en profundidad). Depende de 20261108200000_crm.sql.
-- No cambia ninguna política RLS: quita permisos de tabla que nadie usa.

-- anon no usa ninguna tabla: sin sesión, todo devuelve 401 (42501) en vez de 200 [].
revoke all on public.clientes, public.oportunidades, public.actividades from anon;

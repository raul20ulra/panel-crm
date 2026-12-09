-- Comprobaciones del CRM. Se ejecuta DESPUÉS de aplicar las migraciones,
-- con el conector de Supabase, entero y de una vez. No deja datos: termina en rollback.
-- Si algo falla, se detiene con «FALLO n: …». Si todo va bien, la última consulta devuelve «crm.sql: OK».
-- Los usuarios son simulados (uuid fijos de prueba) con sesión de segundo factor (aal2), como exige la RLS.

begin;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

-- 1. Cliente + oportunidad como usuario; cambiar la etapa → 1 actividad 'cambio_etapa'
do $$
declare
  c uuid;
  o uuid;
  n int;
begin
  insert into public.clientes (nombre) values ('Cliente de prueba') returning id into c;
  insert into public.oportunidades (cliente_id, titulo, servicios)
    values (c, 'Oportunidad de prueba', '{web,microapp}') returning id into o;
  update public.oportunidades set etapa = 'diagnostico' where id = o;

  select count(*) into n from public.actividades
    where oportunidad_id = o and tipo = 'cambio_etapa' and texto = 'nuevo → diagnostico';
  if n <> 1 then
    raise exception 'FALLO 1: % actividades cambio_etapa (se esperaba 1)', n;
  end if;
  raise notice 'OK 1: el cambio de etapa crea 1 actividad';
  perform set_config('prueba.cliente', c::text, true);
end $$;

-- 2. Con otro sub → 0 filas visibles
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal2"}';
do $$
declare
  n int;
begin
  select (select count(*) from public.clientes)
       + (select count(*) from public.oportunidades)
       + (select count(*) from public.actividades)
    into n;
  if n <> 0 then
    raise exception 'FALLO 2: otro usuario ve % filas (se esperaban 0)', n;
  end if;
  raise notice 'OK 2: otro usuario no ve nada';
end $$;

set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

-- 3. nombre de 121 caracteres → error de check
do $$
begin
  begin
    insert into public.clientes (nombre) values (repeat('é', 121));
    raise exception 'FALLO 3: se aceptó un nombre de 121 caracteres';
  exception when check_violation then
    raise notice 'OK 3: nombre de 121 caracteres rechazado por check';
  end;
end $$;

-- 4. Nota de 4000 caracteres con acentos y emojis → aceptada (char_length cuenta caracteres, no bytes)
do $$
declare
  t text := repeat('áé😀ñ', 1000);
begin
  if char_length(t) <> 4000 then
    raise exception 'FALLO 4: el texto de prueba mide % caracteres', char_length(t);
  end if;
  insert into public.actividades (cliente_id, tipo, texto)
    values (current_setting('prueba.cliente')::uuid, 'nota', t);
  raise notice 'OK 4: nota de 4000 caracteres (% bytes) aceptada', octet_length(t);
end $$;

select 'crm.sql: OK (4 comprobaciones)' as resultado;

rollback;

-- Panel RSA · comprobaciones del presupuestador. Se ejecuta DESPUÉS de aplicar 20261121120000_presupuestos.sql,
-- entero y de una vez. No deja datos: termina en rollback. Si algo falla: «FALLO n: …». Si no: «presupuestos.sql: OK».

begin;

insert into auth.users (id, aud, role, email) values
  ('77777777-7777-4777-8777-777777777777', 'authenticated', 'authenticated', 'prueba-presupuestos-a@example.invalid'),
  ('88888888-8888-4888-8888-888888888888', 'authenticated', 'authenticated', 'prueba-presupuestos-b@example.invalid');

set local role authenticated;
set local request.jwt.claims = '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated","aal":"aal2"}';

-- 1. Numeración por año de la fecha
do $$
declare
  c uuid; o uuid; n1 text; n2 text; n3 text;
begin
  insert into public.clientes (nombre) values ('Cliente de prueba') returning id into c;
  insert into public.oportunidades (cliente_id, titulo, etapa) values (c, 'Oportunidad de prueba', 'diagnostico') returning id into o;
  perform set_config('prueba.cliente', c::text, true);
  perform set_config('prueba.op', o::text, true);
  insert into public.presupuestos (cliente_id, oportunidad_id, fecha, numero) values (c, o, '2026-11-21', 'P-9999-999') returning numero into n1;
  insert into public.presupuestos (cliente_id, fecha, numero) values (c, '2026-11-22', 'x') returning numero into n2;
  insert into public.presupuestos (cliente_id, fecha, numero) values (c, '2027-01-05', 'x') returning numero into n3;
  if (n1, n2, n3) is distinct from ('P-2026-001', 'P-2026-002', 'P-2027-001') then
    raise exception 'FALLO 1: numeración %, %, %', n1, n2, n3;
  end if;
  begin
    insert into public.presupuestos (cliente_id, fecha, numero, estado, total_unico_cent, total_mensual_cent, condiciones, valido_hasta)
      values (c, '2026-11-23', 'x', 'aceptado', 1, 0, '{"moneda":"EUR"}', '2026-12-23') returning numero into n3;
  end;
  if (select estado from public.presupuestos where numero = n3) <> 'borrador' then
    raise exception 'FALLO 1b: se insertó un presupuesto que no es borrador';
  end if;
  delete from public.presupuestos where numero = n3;
  raise notice 'OK 1: numeración P-AAAA-NNN (el número del cliente se ignora) y todo nace en borrador';
end $$;

-- 2. Enviar exige total, moneda y vigencia
do $$
declare
  p uuid;
begin
  select id into p from public.presupuestos where numero = 'P-2026-001';
  perform set_config('prueba.p', p::text, true);
  begin
    update public.presupuestos set estado = 'enviado', condiciones = '{"moneda":"EUR"}', valido_hasta = '2026-12-21' where id = p;
    raise exception 'FALLO 2a: se envió sin total';
  exception when check_violation then null;
  end;
  begin
    update public.presupuestos set estado = 'enviado', total_unico_cent = 100, total_mensual_cent = 0, valido_hasta = '2026-12-21' where id = p;
    raise exception 'FALLO 2b: se envió sin moneda';
  exception when check_violation then null;
  end;
  begin
    update public.presupuestos set estado = 'enviado', total_unico_cent = 100, total_mensual_cent = 0, condiciones = '{"moneda":"EUR"}' where id = p;
    raise exception 'FALLO 2c: se envió sin vigencia';
  exception when check_violation then null;
  end;
  raise notice 'OK 2: no se envía con pendientes, sin moneda ni sin vigencia';
end $$;

-- 3. Enviar bien, contenido fijo después, transiciones
do $$
declare
  p uuid := current_setting('prueba.p')::uuid;
  t timestamptz;
begin
  update public.presupuestos set estado = 'enviado', total_unico_cent = 100, total_mensual_cent = 0,
    condiciones = '{"moneda":"EUR"}', valido_hasta = '2026-12-21', lineas = '[{"nombre":"x"}]' where id = p;
  select enviado_at into t from public.presupuestos where id = p;
  if t is null then raise exception 'FALLO 3a: sin enviado_at'; end if;
  begin
    update public.presupuestos set lineas = '[]' where id = p;
    raise exception 'FALLO 3b: se cambiaron las líneas de un enviado';
  exception when check_violation then null;
  end;
  begin
    update public.presupuestos set numero = 'P-2026-050' where id = p;
    raise exception 'FALLO 3c: se cambió el número';
  exception when check_violation then null;
  end;
  update public.presupuestos set estado = 'borrador' where id = p;
  if (select enviado_at from public.presupuestos where id = p) is not null then raise exception 'FALLO 3d: borrador con enviado_at'; end if;
  update public.presupuestos set estado = 'enviado' where id = p;
  update public.presupuestos set estado = 'aceptado' where id = p;
  update public.presupuestos set estado = 'enviado' where id = p;
  begin
    update public.presupuestos set estado = 'aceptado' where numero = 'P-2026-002';
    raise exception 'FALLO 3e: borrador → aceptado';
  exception when check_violation then null;
  end;
  raise notice 'OK 3: contenido fijo tras enviar y transiciones correctas';
end $$;

-- 4. Lo enviado no se borra; el borrador sí
do $$
declare
  n int;
begin
  with b as (delete from public.presupuestos where id = current_setting('prueba.p')::uuid returning 1) select count(*) into n from b;
  if n <> 0 then raise exception 'FALLO 4a: se borró un enviado'; end if;
  with b as (delete from public.presupuestos where numero = 'P-2027-001' returning 1) select count(*) into n from b;
  if n <> 1 then raise exception 'FALLO 4b: no se borró el borrador'; end if;
  raise notice 'OK 4: solo se borran borradores';
end $$;

-- 5. Una sola fuente activa; plantilla enlazada
do $$
declare
  f uuid;
begin
  insert into public.tarifas_fuentes (nombre, datos, activa) values ('Prueba', '{}', true) returning id into f;
  insert into public.presupuesto_plantillas (clave, nombre, definicion, fuente_id) values ('rsa', 'RSA', '{}', f);
  begin
    insert into public.tarifas_fuentes (nombre, datos, activa) values ('Prueba 2', '{}', true);
    raise exception 'FALLO 5: dos fuentes activas';
  exception when unique_violation then null;
  end;
  declare
    g uuid;
  begin
    insert into public.tarifas_fuentes (nombre, datos) values ('Prueba 3', '{}') returning id into g;
    perform public.activar_fuente(g);
    if (select count(*) from public.tarifas_fuentes where activa) <> 1 or not (select activa from public.tarifas_fuentes where id = g) then
      raise exception 'FALLO 5b: activar_fuente no dejó una sola activa';
    end if;
  end;
  raise notice 'OK 5: una fuente activa por propietario y activar_fuente atómica';
end $$;

-- 6. Borrar la oportunidad deja el presupuesto con el cliente
do $$
begin
  delete from public.oportunidades where id = current_setting('prueba.op')::uuid;
  if (select oportunidad_id from public.presupuestos where id = current_setting('prueba.p')::uuid) is not null then
    raise exception 'FALLO 6: el presupuesto conserva la oportunidad borrada';
  end if;
  raise notice 'OK 6: oportunidad borrada → presupuesto sin oportunidad';
end $$;

-- 7. Otro usuario no ve ni toca nada, ni enlaza con el cliente ajeno
set local request.jwt.claims = '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated","aal":"aal2"}';
do $$
declare
  n int;
begin
  select (select count(*) from public.presupuestos) + (select count(*) from public.tarifas_fuentes)
       + (select count(*) from public.presupuesto_plantillas) into n;
  if n <> 0 then raise exception 'FALLO 7a: B ve % filas de A', n; end if;
  with u as (update public.presupuestos set notas = 'x' returning 1) select count(*) into n from u;
  if n <> 0 then raise exception 'FALLO 7b: B modificó'; end if;
  with u as (update public.tarifas_fuentes set nombre = 'x' returning 1) select count(*) into n from u;
  if n <> 0 then raise exception 'FALLO 7c: B modificó tarifas'; end if;
  with d as (delete from public.presupuesto_plantillas returning 1) select count(*) into n from d;
  if n <> 0 then raise exception 'FALLO 7d: B borró plantillas'; end if;
  begin
    insert into public.presupuestos (cliente_id, numero) values (current_setting('prueba.cliente')::uuid, 'x');
    raise exception 'FALLO 7e: B enlazó con un cliente de A';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.tarifas_fuentes (owner_id, nombre, datos) values ('77777777-7777-4777-8777-777777777777', 'x', '{}');
    raise exception 'FALLO 7f: B insertó a nombre de A';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 7: aislamiento entre usuarios';
end $$;

-- 8. Sin segundo factor (AAL1) no se ve nada
set local request.jwt.claims = '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated","aal":"aal1"}';
do $$
declare
  n int;
begin
  select (select count(*) from public.presupuestos) + (select count(*) from public.tarifas_fuentes) into n;
  if n <> 0 then raise exception 'FALLO 8: con AAL1 se ven % filas', n; end if;
  raise notice 'OK 8: AAL1 no ve nada';
end $$;

-- 9. anon sin permisos; funciones de trigger sin execute
reset role;
do $$
begin
  if has_table_privilege('anon', 'public.presupuestos', 'select')
     or has_table_privilege('anon', 'public.tarifas_fuentes', 'select')
     or has_table_privilege('anon', 'public.presupuesto_plantillas', 'insert')
     or has_function_privilege('authenticated', 'public.numerar_presupuesto()', 'execute')
     or has_function_privilege('authenticated', 'public.proteger_presupuesto()', 'execute')
     or has_function_privilege('anon', 'public.activar_fuente(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.activar_fuente(uuid)', 'execute') then
    raise exception 'FALLO 9: permisos de más';
  end if;
  raise notice 'OK 9: anon sin permisos y triggers sin execute';
end $$;

select 'presupuestos.sql: OK (9 comprobaciones)' as resultado;

rollback;

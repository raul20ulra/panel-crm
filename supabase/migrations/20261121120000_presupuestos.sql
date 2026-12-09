-- Panel RSA · RSA 3.0 proyecto 2 · Presupuestador (fuentes de tarifas, plantillas y presupuestos).
-- Mismo patrón que crm.sql y encargos.sql: owner_id = auth.uid(), 4 políticas por tabla + restrictiva AAL2,
-- nada para anon, claves foráneas compuestas (id, owner_id) para no enlazar filas de otro propietario.
-- Las tarifas viven aquí (no en el JS del panel, que es público). Los totales los calcula el motor del panel.

create type public.estado_presupuesto as enum ('borrador', 'enviado', 'aceptado', 'rechazado');

-- tarifas_fuentes -----------------------------------------------------------
create table public.tarifas_fuentes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre     text not null check (char_length(nombre) between 1 and 120),
  version    text check (char_length(version) <= 60),
  datos      jsonb not null check (jsonb_typeof(datos) = 'object' and char_length(datos::text) <= 262144),
  activa     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index tarifas_fuentes_owner_id_idx on public.tarifas_fuentes (owner_id);
create unique index tarifas_fuentes_una_activa on public.tarifas_fuentes (owner_id) where activa;

-- presupuesto_plantillas ----------------------------------------------------
create table public.presupuesto_plantillas (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  clave      text not null check (clave ~ '^[a-z0-9-]{1,60}$'),
  nombre     text not null check (char_length(nombre) between 1 and 120),
  definicion jsonb not null check (jsonb_typeof(definicion) = 'object' and char_length(definicion::text) <= 65536),
  fuente_id  uuid, -- null = usa la fuente activa
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, clave), -- su índice sirve también como índice por owner_id
  unique (id, owner_id),
  foreign key (fuente_id, owner_id) references public.tarifas_fuentes (id, owner_id) on delete set null (fuente_id)
);
create index presupuesto_plantillas_fuente_idx on public.presupuesto_plantillas (fuente_id, owner_id);

-- presupuestos --------------------------------------------------------------
create table public.presupuestos (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero             text not null check (numero ~ '^P-[0-9]{4}-[0-9]{3,6}$'), -- lo pone el trigger
  cliente_id         uuid not null,
  oportunidad_id     uuid,
  plantilla_id       uuid,
  estado             public.estado_presupuesto not null default 'borrador',
  respuestas         jsonb not null default '{}' check (jsonb_typeof(respuestas) = 'object' and char_length(respuestas::text) <= 20000),
  lineas             jsonb not null default '[]' check (jsonb_typeof(lineas) = 'array' and char_length(lineas::text) <= 65536),
  condiciones        jsonb not null default '{}' check (jsonb_typeof(condiciones) = 'object' and char_length(condiciones::text) <= 8000),
  descuento_tipo     text check (descuento_tipo in ('pct', 'importe')),
  descuento_valor    bigint not null default 0 check (descuento_valor >= 0 and descuento_valor < 1000000000000),
  fecha              date not null default current_date,
  valido_hasta       date check (valido_hasta >= fecha),
  notas              text check (char_length(notas) <= 4000),
  total_unico_cent   bigint check (total_unico_cent >= 0 and total_unico_cent < 1000000000000),
  total_mensual_cent bigint check (total_mensual_cent >= 0 and total_mensual_cent < 1000000000000),
  enviado_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (owner_id, numero), -- su índice sirve también como índice por owner_id
  unique (id, owner_id),
  check (descuento_tipo is distinct from 'pct' or descuento_valor <= 10000),
  -- No se envía nada con cifras pendientes, sin moneda o sin vigencia
  constraint presupuestos_enviable check (
    estado = 'borrador'
    or (total_unico_cent is not null and total_mensual_cent is not null
        and (condiciones ->> 'moneda') is not null and valido_hasta is not null)
  ),
  foreign key (cliente_id, owner_id) references public.clientes (id, owner_id) on delete cascade,
  foreign key (oportunidad_id, owner_id) references public.oportunidades (id, owner_id) on delete set null (oportunidad_id),
  foreign key (plantilla_id, owner_id) references public.presupuesto_plantillas (id, owner_id) on delete set null (plantilla_id)
);
create index presupuestos_cliente_idx on public.presupuestos (cliente_id, owner_id);
create index presupuestos_oportunidad_idx on public.presupuestos (oportunidad_id, owner_id);
create index presupuestos_plantilla_idx on public.presupuestos (plantilla_id, owner_id);

-- Triggers ------------------------------------------------------------------
create trigger tarifas_fuentes_updated_at before update on public.tarifas_fuentes
  for each row execute function public.tocar_updated_at();
create trigger presupuesto_plantillas_updated_at before update on public.presupuesto_plantillas
  for each row execute function public.tocar_updated_at();
create trigger presupuestos_updated_at before update on public.presupuestos
  for each row execute function public.tocar_updated_at();

-- Número P-AAAA-NNN por propietario y año de la fecha del presupuesto (el cliente no lo elige).
create function public.numerar_presupuesto()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  anio text := to_char(new.fecha, 'YYYY');
  n int;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('presupuestos:' || new.owner_id::text || ':' || anio));
  select coalesce(max(split_part(p.numero, '-', 3)::int), 0) + 1 into n
    from public.presupuestos p
    where p.owner_id = new.owner_id and p.numero like 'P-' || anio || '-%';
  new.numero := 'P-' || anio || '-' || case when n < 1000 then lpad(n::text, 3, '0') else n::text end; -- lpad recortaría el 1000
  -- Todo presupuesto nace en borrador: el control de transiciones no se salta insertando ya «aceptado».
  new.estado := 'borrador';
  new.enviado_at := null;
  return new;
end;
$$;

create trigger presupuestos_numerar before insert on public.presupuestos
  for each row execute function public.numerar_presupuesto();

-- Tras enviar, el contenido queda fijo. Transiciones: borrador → enviado; enviado → borrador | aceptado | rechazado;
-- aceptado | rechazado → enviado. Número y propietario nunca cambian.
create function public.proteger_presupuesto()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.numero is distinct from old.numero or new.owner_id is distinct from old.owner_id
     or (new.fecha is distinct from old.fecha and old.estado <> 'borrador') then
    raise exception 'presupuesto: número, propietario y fecha no se cambian' using errcode = 'check_violation';
  end if;
  if new.estado is distinct from old.estado and not (
       (old.estado = 'borrador' and new.estado = 'enviado')
    or (old.estado = 'enviado' and new.estado in ('borrador', 'aceptado', 'rechazado'))
    or (old.estado in ('aceptado', 'rechazado') and new.estado = 'enviado')
  ) then
    raise exception 'presupuesto: cambio de estado no permitido' using errcode = 'check_violation';
  end if;
  if old.estado <> 'borrador' and (
       new.lineas is distinct from old.lineas or new.condiciones is distinct from old.condiciones
    or new.descuento_tipo is distinct from old.descuento_tipo or new.descuento_valor is distinct from old.descuento_valor
    or new.total_unico_cent is distinct from old.total_unico_cent or new.total_mensual_cent is distinct from old.total_mensual_cent
    or new.cliente_id is distinct from old.cliente_id or new.respuestas is distinct from old.respuestas
    or new.valido_hasta is distinct from old.valido_hasta
  ) then
    raise exception 'presupuesto: ya enviado, vuelve a borrador o duplícalo para cambiarlo' using errcode = 'check_violation';
  end if;
  if old.estado = 'borrador' and new.estado = 'enviado' then
    new.enviado_at := now();
  elsif new.estado = 'borrador' then
    new.enviado_at := null;
  else
    new.enviado_at := old.enviado_at;
  end if;
  return new;
end;
$$;

create trigger presupuestos_proteger before update on public.presupuestos
  for each row execute function public.proteger_presupuesto();

-- Activar una versión de tarifas en una sola transacción (nunca queda el usuario sin tarifas activas).
-- security invoker: la RLS se aplica igual; solo toca filas del usuario que llama.
create function public.activar_fuente(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.tarifas_fuentes where id = p_id and owner_id = (select auth.uid())) then
    raise exception 'tarifas no encontradas' using errcode = 'no_data_found';
  end if;
  update public.tarifas_fuentes set activa = false where owner_id = (select auth.uid()) and activa and id <> p_id;
  update public.tarifas_fuentes set activa = true where id = p_id and owner_id = (select auth.uid());
end;
$$;

-- RLS -----------------------------------------------------------------------
alter table public.tarifas_fuentes        enable row level security;
alter table public.presupuesto_plantillas enable row level security;
alter table public.presupuestos           enable row level security;

revoke all on public.tarifas_fuentes, public.presupuesto_plantillas, public.presupuestos from anon;
revoke truncate, references, trigger on public.tarifas_fuentes, public.presupuesto_plantillas, public.presupuestos from authenticated;

create policy tarifas_fuentes_select on public.tarifas_fuentes for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy tarifas_fuentes_insert on public.tarifas_fuentes for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy tarifas_fuentes_update on public.tarifas_fuentes for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy tarifas_fuentes_delete on public.tarifas_fuentes for delete to authenticated
  using ((select auth.uid()) = owner_id);
create policy tarifas_fuentes_aal2 on public.tarifas_fuentes as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy presupuesto_plantillas_select on public.presupuesto_plantillas for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy presupuesto_plantillas_insert on public.presupuesto_plantillas for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy presupuesto_plantillas_update on public.presupuesto_plantillas for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy presupuesto_plantillas_delete on public.presupuesto_plantillas for delete to authenticated
  using ((select auth.uid()) = owner_id);
create policy presupuesto_plantillas_aal2 on public.presupuesto_plantillas as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy presupuestos_select on public.presupuestos for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy presupuestos_insert on public.presupuestos for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy presupuestos_update on public.presupuestos for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
-- Solo se borran borradores (lo enviado queda como registro)
create policy presupuestos_delete on public.presupuestos for delete to authenticated
  using ((select auth.uid()) = owner_id and estado = 'borrador');
create policy presupuestos_aal2 on public.presupuestos as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

revoke execute on function public.numerar_presupuesto(), public.proteger_presupuesto() from public, anon, authenticated;
revoke execute on function public.activar_fuente(uuid) from public, anon;
grant execute on function public.activar_fuente(uuid) to authenticated;

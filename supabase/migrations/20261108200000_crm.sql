-- CRM (clientes, oportunidades, actividades)
-- RLS en todas las tablas, owner_id = auth.uid(), 4 políticas por tabla y AAL2 (segundo factor) obligatorio.

-- Enumerados ---------------------------------------------------------------
create type public.etapa_oportunidad as enum ('nuevo', 'diagnostico', 'propuesta', 'ganada', 'perdida');
create type public.servicio as enum ('web', 'redes', 'automatizacion', 'microapp', 'video', 'domotica');
create type public.tipo_actividad as enum ('nota', 'llamada', 'correo', 'cambio_etapa', 'oficina');

-- updated_at mantenido por trigger (se reutiliza en la migración del puente)
create function public.tocar_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- clientes ------------------------------------------------------------------
create table public.clientes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid(),
  nombre     text not null check (char_length(nombre) between 1 and 120),
  empresa    text check (char_length(empresa) <= 120),
  email      text check (char_length(email) <= 254 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  telefono   text check (char_length(telefono) <= 40),
  sector     text check (char_length(sector) <= 120),
  origen     text check (char_length(origen) <= 120),
  notas      text check (char_length(notas) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id) -- permite claves foráneas que obligan al mismo propietario
);
create index clientes_owner_id_idx on public.clientes (owner_id);

-- oportunidades -------------------------------------------------------------
create table public.oportunidades (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null default auth.uid(),
  cliente_id         uuid not null,
  titulo             text not null check (char_length(titulo) between 1 and 160),
  servicios          public.servicio[] not null default '{}',
  etapa              public.etapa_oportunidad not null default 'nuevo',
  valor_estimado     numeric(12, 2) check (valor_estimado >= 0),
  proximo_paso       text check (char_length(proximo_paso) <= 500),
  proximo_paso_fecha date,
  notas              text check (char_length(notas) <= 4000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (cliente_id, owner_id) references public.clientes (id, owner_id) on delete cascade
);
create index oportunidades_owner_id_idx on public.oportunidades (owner_id);
create index oportunidades_cliente_id_idx on public.oportunidades (cliente_id, owner_id);

-- actividades ---------------------------------------------------------------
create table public.actividades (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid(),
  cliente_id     uuid not null,
  oportunidad_id uuid,
  tipo           public.tipo_actividad not null default 'nota',
  texto          text not null check (char_length(texto) between 1 and 4000),
  fecha          timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (cliente_id, owner_id) references public.clientes (id, owner_id) on delete cascade,
  foreign key (oportunidad_id, owner_id) references public.oportunidades (id, owner_id) on delete cascade
);
create index actividades_owner_id_idx on public.actividades (owner_id);
create index actividades_cliente_id_idx on public.actividades (cliente_id, owner_id);
create index actividades_oportunidad_id_idx on public.actividades (oportunidad_id, owner_id);

-- Triggers ------------------------------------------------------------------
create trigger clientes_updated_at before update on public.clientes
  for each row execute function public.tocar_updated_at();
create trigger oportunidades_updated_at before update on public.oportunidades
  for each row execute function public.tocar_updated_at();
create trigger actividades_updated_at before update on public.actividades
  for each row execute function public.tocar_updated_at();

-- El cambio de etapa se registra solo en actividades («<anterior> → <nueva>»)
create function public.registrar_cambio_etapa()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.actividades (owner_id, cliente_id, oportunidad_id, tipo, texto)
  values (new.owner_id, new.cliente_id, new.id, 'cambio_etapa', old.etapa::text || ' → ' || new.etapa::text);
  return null;
end;
$$;

create trigger oportunidades_cambio_etapa
  after update of etapa on public.oportunidades
  for each row
  when (old.etapa is distinct from new.etapa)
  execute function public.registrar_cambio_etapa();

-- RLS -----------------------------------------------------------------------
alter table public.clientes      enable row level security;
alter table public.oportunidades enable row level security;
alter table public.actividades   enable row level security;

-- TRUNCATE se salta RLS: fuera para los roles de la API
revoke truncate, references, trigger on public.clientes, public.oportunidades, public.actividades from anon, authenticated;

-- clientes
create policy clientes_select on public.clientes for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy clientes_insert on public.clientes for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy clientes_update on public.clientes for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy clientes_delete on public.clientes for delete to authenticated
  using ((select auth.uid()) = owner_id);
create policy clientes_aal2 on public.clientes as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- oportunidades
create policy oportunidades_select on public.oportunidades for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy oportunidades_insert on public.oportunidades for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy oportunidades_update on public.oportunidades for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy oportunidades_delete on public.oportunidades for delete to authenticated
  using ((select auth.uid()) = owner_id);
create policy oportunidades_aal2 on public.oportunidades as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- actividades
create policy actividades_select on public.actividades for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy actividades_insert on public.actividades for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy actividades_update on public.actividades for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy actividades_delete on public.actividades for delete to authenticated
  using ((select auth.uid()) = owner_id);
create policy actividades_aal2 on public.actividades as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- Las funciones de trigger no se llaman por /rpc (el trigger se dispara igual sin EXECUTE)
revoke execute on function public.tocar_updated_at(), public.registrar_cambio_etapa() from public, anon, authenticated;

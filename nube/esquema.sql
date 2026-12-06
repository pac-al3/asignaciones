-- Atril · espacio compartido por congregación
-- Se pega una vez en Supabase › SQL Editor › Run.
-- Los datos van CIFRADOS desde el móvil: aquí solo se guarda texto ilegible.
-- Cada congregación solo ve lo suyo (Row Level Security).

create table if not exists public.congregaciones (
  id          uuid primary key default gen_random_uuid(),
  codigo_hash text not null unique,          -- huella del código de invitación (no el código)
  nombre      text not null default '',      -- cifrado
  creada_por  uuid not null default auth.uid(),
  creada      timestamptz not null default now()
);

create table if not exists public.miembros (
  cong    uuid not null references public.congregaciones(id) on delete cascade,
  usuario uuid not null default auth.uid(),
  nombre  text not null default '',          -- cifrado
  perfil  text not null default 'pendiente',   -- lo que puede hacer (lo decide el responsable): «pendiente», «todo» o «reunion+hojitas»…
  admin   boolean not null default false,
  desde   timestamptz not null default now(),
  visto   timestamptz not null default now(),
  primary key (cong, usuario)
);

create table if not exists public.docs (
  cong        uuid not null references public.congregaciones(id) on delete cascade,
  clave       text not null,                 -- «hermanos», «prog:2027-01», «serv:2027-01»…
  datos       text not null,                 -- cifrado
  version     bigint not null default 1,
  por         uuid not null default auth.uid(),
  actualizado timestamptz not null default now(),
  primary key (cong, clave),
  constraint docs_tamano check (length(datos) < 4000000),
  constraint docs_clave check (clave ~ '^[a-z0-9:_-]{1,40}$')
);

-- Las imágenes de los mapas de los territorios (cifradas). Solo las ve el responsable y quien lleva los territorios.
create table if not exists public.mapas (
  cong        uuid not null references public.congregaciones(id) on delete cascade,
  id          text not null,                 -- huella del nombre de la imagen (no el nombre)
  meta        text not null default '',      -- cifrado: nombre y tipo
  datos       text not null,                 -- cifrado: la imagen
  por         uuid not null default auth.uid(),
  actualizado timestamptz not null default now(),
  primary key (cong, id),
  constraint mapas_tamano check (length(datos) < 16000000),
  constraint mapas_id check (id ~ '^[a-f0-9]{64}$')
);

-- Ajustes privados del servidor (nadie los puede leer desde la app). Aquí va la huella del código de acceso de Atril,
-- que hace falta para crear el espacio de una congregación nueva. La huella NO va en este archivo: se pega aparte.
create table if not exists public.ajustes (clave text primary key, valor text not null);
alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon, authenticated;

-- versión de la clave: sube cada vez que el responsable cambia el código (los dispositivos con el antiguo lo notan)
alter table public.congregaciones add column if not exists clave_ver int not null default 1;

-- (si las tablas ya existían: quien entre a partir de ahora, esperando permiso)
alter table public.miembros alter column perfil set default 'pendiente';

alter table public.congregaciones enable row level security;
alter table public.miembros       enable row level security;
alter table public.docs           enable row level security;
alter table public.mapas          enable row level security;

-- ¿Soy de esa congregación? (security definer para que la regla no se llame a sí misma)
create or replace function public.soy_miembro(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid());
$$;
create or replace function public.soy_admin(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid() and m.admin);
$$;
-- ¿Ya me han dado permiso? (quien entra con el código espera a que el responsable le acepte)
create or replace function public.soy_activo(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid() and (m.admin or m.perfil <> 'pendiente'));
$$;
-- ¿Puedo guardar este documento? Según lo que el responsable me ha dejado hacer.
create or replace function public.puedo_guardar(c uuid, p_clave text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid() and (
    m.admin or m.perfil = 'todo' or (m.perfil <> 'pendiente' and (
      p_clave in ('hermanos', 'cfg')
      or ((p_clave = 'historial' or p_clave like 'prog:%') and m.perfil ~ '(reunion|hojitas)')
      or (p_clave like 'serv:%' and m.perfil ~ 'servicios')
      or (p_clave = 'terr' and m.perfil ~ 'territorios')))));
$$;
-- ¿Llevo los territorios? (responsable, «todo» o con permiso de territorios)
create or replace function public.puedo_territorios(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid()
    and (m.admin or m.perfil = 'todo' or m.perfil ~ 'territorios'));
$$;

drop policy if exists cong_ver on public.congregaciones;
create policy cong_ver on public.congregaciones for select to authenticated using (public.soy_miembro(id));
drop policy if exists cong_cambiar on public.congregaciones;
create policy cong_cambiar on public.congregaciones for update to authenticated using (public.soy_admin(id));

drop policy if exists cong_borrar on public.congregaciones;
create policy cong_borrar on public.congregaciones for delete to authenticated using (public.soy_admin(id));

drop policy if exists mi_ver on public.miembros;
create policy mi_ver on public.miembros for select to authenticated using (public.soy_activo(cong) or usuario = auth.uid());
drop policy if exists mi_cambiar on public.miembros;
create policy mi_cambiar on public.miembros for update to authenticated using (usuario = auth.uid());
drop policy if exists mi_quitar on public.miembros;
create policy mi_quitar on public.miembros for delete to authenticated using (usuario = auth.uid() or public.soy_admin(cong));

drop policy if exists docs_ver on public.docs;
create policy docs_ver on public.docs for select to authenticated using (public.soy_activo(cong));
drop policy if exists docs_borrar on public.docs;
create policy docs_borrar on public.docs for delete to authenticated using (public.soy_admin(cong));
drop policy if exists mapas_ver on public.mapas;
create policy mapas_ver on public.mapas for select to authenticated using (public.puedo_territorios(cong));
drop policy if exists mapas_borrar on public.mapas;
create policy mapas_borrar on public.mapas for delete to authenticated using (public.puedo_territorios(cong));

-- Permisos: nadie sin sesión; con sesión, solo lo justo. Escribir documentos, solo con guardar_doc.
revoke all on public.congregaciones, public.miembros, public.docs, public.mapas from anon, authenticated;
grant select on public.congregaciones, public.miembros, public.docs, public.mapas to authenticated;
grant delete on public.mapas to authenticated;
grant update (nombre) on public.congregaciones to authenticated;
grant delete on public.congregaciones to authenticated;
grant update (nombre, visto) on public.miembros to authenticated;   -- lo que puede hacer cada uno, solo con poner_permisos
grant delete on public.miembros, public.docs to authenticated;

-- Crear el espacio de una congregación (quien lo crea queda como responsable)
-- (la de antes, sin código de acceso, ya no vale)
drop function if exists public.crear_congregacion(text, text, text, text);
create or replace function public.crear_congregacion(p_hash text, p_nombre text, p_yo text, p_perfil text, p_acceso text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'sin sesión'; end if;
  -- el código de acceso de Atril (lo comprueba el servidor, no solo la app)
  if not exists (select 1 from public.ajustes a where a.clave = 'acceso'
      and a.valor = encode(sha256(convert_to(upper(regexp_replace(coalesce(p_acceso, ''), '\s', '', 'g')), 'UTF8')), 'hex')) then
    raise exception 'código de acceso no válido';
  end if;
  if length(p_hash) <> 64 then raise exception 'código no válido'; end if;
  if (select count(*) from public.congregaciones where creada_por = auth.uid()) >= 5 then
    raise exception 'demasiadas congregaciones';
  end if;
  insert into public.congregaciones (codigo_hash, nombre) values (p_hash, coalesce(p_nombre, '')) returning id into c;
  insert into public.miembros (cong, usuario, nombre, perfil, admin) values (c, auth.uid(), coalesce(p_yo, ''), coalesce(p_perfil, 'todo'), true);
  return c;
end $$;

-- Unirse con el código de invitación
create or replace function public.unirse(p_hash text, p_yo text, p_perfil text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'sin sesión'; end if;
  select id into c from public.congregaciones where codigo_hash = p_hash;
  if c is null then raise exception 'código no encontrado'; end if;
  -- entra esperando permiso: el responsable decide qué puede hacer (p_perfil ya no se usa)
  insert into public.miembros (cong, usuario, nombre, perfil) values (c, auth.uid(), coalesce(p_yo, ''), 'pendiente')
    on conflict (cong, usuario) do update set nombre = excluded.nombre, visto = now();
  return c;
end $$;

-- Guardar un documento sin pisar lo que otro haya guardado entre medias.
-- p_version = la versión que tenía este dispositivo (0 si es nuevo). Devuelve la nueva versión, o -1 si otro lo cambió antes.
create or replace function public.guardar_doc(p_cong uuid, p_clave text, p_datos text, p_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if not public.soy_miembro(p_cong) then raise exception 'no eres de esta congregación'; end if;
  if not public.puedo_guardar(p_cong, p_clave) then raise exception 'sin permiso'; end if;
  update public.docs set datos = p_datos, version = version + 1, por = auth.uid(), actualizado = now()
    where cong = p_cong and clave = p_clave and version = p_version
    returning version into v;
  if found then return v; end if;
  if p_version = 0 then
    insert into public.docs (cong, clave, datos) values (p_cong, p_clave, p_datos)
      on conflict (cong, clave) do nothing returning version into v;
    if found then return v; end if;
  end if;
  return -1;
end $$;

-- Dar o quitar el papel de responsable a otro miembro
create or replace function public.hacer_admin(p_cong uuid, p_usuario uuid, p_si boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if not p_si and not exists (select 1 from public.miembros where cong = p_cong and admin and usuario <> p_usuario) then
    raise exception 'tiene que quedar un responsable';
  end if;
  update public.miembros set admin = p_si where cong = p_cong and usuario = p_usuario;
end $$;

-- Subir (o cambiar) la imagen de un mapa. Devuelve cuándo quedó guardada.
create or replace function public.guardar_mapa(p_cong uuid, p_id text, p_meta text, p_datos text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare cu timestamptz;
begin
  if not public.puedo_territorios(p_cong) then raise exception 'sin permiso'; end if;
  insert into public.mapas (cong, id, meta, datos) values (p_cong, p_id, p_meta, p_datos)
    on conflict (cong, id) do update set meta = excluded.meta, datos = excluded.datos, por = auth.uid(), actualizado = now()
    returning actualizado into cu;
  return cu;
end $$;

-- Solo el responsable: cambiar el código de invitación. Todo llega ya cifrado con el código nuevo (desde su dispositivo).
-- Los documentos tienen que venir todos y en su última versión (si otro guardó entre medias, se reintenta).
-- Los mapas se borran: cada dispositivo los vuelve a subir cifrados con el código nuevo.
create or replace function public.cambiar_codigo(p_cong uuid, p_hash text, p_nombre text, p_miembros jsonb, p_docs jsonb, p_quitar boolean)
returns int language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if length(p_hash) <> 64 then raise exception 'código no válido'; end if;
  if exists (select 1 from public.docs d where d.cong = p_cong and not exists (
      select 1 from jsonb_array_elements(p_docs) e where e->>'clave' = d.clave and (e->>'version')::bigint = d.version)) then
    raise exception 'cambiado entre medias';
  end if;
  update public.docs d set datos = e->>'datos' from jsonb_array_elements(p_docs) e where d.cong = p_cong and d.clave = e->>'clave';
  update public.miembros m set nombre = e->>'nombre' from jsonb_array_elements(p_miembros) e
    where m.cong = p_cong and m.usuario = (e->>'usuario')::uuid;
  if p_quitar then delete from public.miembros where cong = p_cong and usuario <> auth.uid(); end if;
  delete from public.mapas where cong = p_cong;
  update public.congregaciones set codigo_hash = p_hash, nombre = coalesce(p_nombre, nombre), clave_ver = clave_ver + 1
    where id = p_cong returning clave_ver into v;
  return v;
end $$;

-- Solo el responsable: qué puede hacer cada uno (y si también es responsable)
create or replace function public.poner_permisos(p_cong uuid, p_usuario uuid, p_perfil text, p_admin boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if p_perfil !~ '^(todo|pendiente|(reunion|hojitas|servicios|territorios)(\+(reunion|hojitas|servicios|territorios))*)$' then
    raise exception 'permisos no válidos';
  end if;
  if not p_admin and not exists (select 1 from public.miembros where cong = p_cong and admin and usuario <> p_usuario) then
    raise exception 'tiene que quedar un responsable';
  end if;
  update public.miembros set perfil = p_perfil, admin = p_admin where cong = p_cong and usuario = p_usuario;
end $$;

revoke all on function public.crear_congregacion(text, text, text, text, text), public.unirse(text, text, text),
  public.guardar_doc(uuid, text, text, bigint), public.hacer_admin(uuid, uuid, boolean),
  public.poner_permisos(uuid, uuid, text, boolean), public.soy_activo(uuid), public.puedo_guardar(uuid, text),
  public.puedo_territorios(uuid), public.guardar_mapa(uuid, text, text, text),
  public.cambiar_codigo(uuid, text, text, jsonb, jsonb, boolean),
  public.soy_miembro(uuid), public.soy_admin(uuid) from public, anon;
grant execute on function public.crear_congregacion(text, text, text, text, text), public.unirse(text, text, text),
  public.guardar_doc(uuid, text, text, bigint), public.hacer_admin(uuid, uuid, boolean),
  public.poner_permisos(uuid, uuid, text, boolean), public.soy_activo(uuid), public.puedo_guardar(uuid, text),
  public.puedo_territorios(uuid), public.guardar_mapa(uuid, text, text, text),
  public.cambiar_codigo(uuid, text, text, jsonb, jsonb, boolean),
  public.soy_miembro(uuid), public.soy_admin(uuid) to authenticated;

-- Avisos en directo cuando otro guarda algo
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.miembros;
exception when duplicate_object then null; end $$;

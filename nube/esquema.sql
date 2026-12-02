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
  perfil  text not null default 'todo',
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

alter table public.congregaciones enable row level security;
alter table public.miembros       enable row level security;
alter table public.docs           enable row level security;

-- ¿Soy de esa congregación? (security definer para que la regla no se llame a sí misma)
create or replace function public.soy_miembro(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid());
$$;
create or replace function public.soy_admin(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid() and m.admin);
$$;

drop policy if exists cong_ver on public.congregaciones;
create policy cong_ver on public.congregaciones for select to authenticated using (public.soy_miembro(id));
drop policy if exists cong_cambiar on public.congregaciones;
create policy cong_cambiar on public.congregaciones for update to authenticated using (public.soy_admin(id));

drop policy if exists cong_borrar on public.congregaciones;
create policy cong_borrar on public.congregaciones for delete to authenticated using (public.soy_admin(id));

drop policy if exists mi_ver on public.miembros;
create policy mi_ver on public.miembros for select to authenticated using (public.soy_miembro(cong));
drop policy if exists mi_cambiar on public.miembros;
create policy mi_cambiar on public.miembros for update to authenticated using (usuario = auth.uid());
drop policy if exists mi_quitar on public.miembros;
create policy mi_quitar on public.miembros for delete to authenticated using (usuario = auth.uid() or public.soy_admin(cong));

drop policy if exists docs_ver on public.docs;
create policy docs_ver on public.docs for select to authenticated using (public.soy_miembro(cong));
drop policy if exists docs_borrar on public.docs;
create policy docs_borrar on public.docs for delete to authenticated using (public.soy_admin(cong));

-- Permisos: nadie sin sesión; con sesión, solo lo justo. Escribir documentos, solo con guardar_doc.
revoke all on public.congregaciones, public.miembros, public.docs from anon, authenticated;
grant select on public.congregaciones, public.miembros, public.docs to authenticated;
grant update (nombre) on public.congregaciones to authenticated;
grant delete on public.congregaciones to authenticated;
grant update (nombre, perfil, visto) on public.miembros to authenticated;
grant delete on public.miembros, public.docs to authenticated;

-- Crear el espacio de una congregación (quien lo crea queda como responsable)
create or replace function public.crear_congregacion(p_hash text, p_nombre text, p_yo text, p_perfil text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'sin sesión'; end if;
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
  insert into public.miembros (cong, usuario, nombre, perfil) values (c, auth.uid(), coalesce(p_yo, ''), coalesce(p_perfil, 'todo'))
    on conflict (cong, usuario) do update set nombre = excluded.nombre, perfil = excluded.perfil, visto = now();
  return c;
end $$;

-- Guardar un documento sin pisar lo que otro haya guardado entre medias.
-- p_version = la versión que tenía este dispositivo (0 si es nuevo). Devuelve la nueva versión, o -1 si otro lo cambió antes.
create or replace function public.guardar_doc(p_cong uuid, p_clave text, p_datos text, p_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if not public.soy_miembro(p_cong) then raise exception 'no eres de esta congregación'; end if;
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
  update public.miembros set admin = p_si where cong = p_cong and usuario = p_usuario;
end $$;

revoke all on function public.crear_congregacion(text, text, text, text), public.unirse(text, text, text),
  public.guardar_doc(uuid, text, text, bigint), public.hacer_admin(uuid, uuid, boolean),
  public.soy_miembro(uuid), public.soy_admin(uuid) from public, anon;
grant execute on function public.crear_congregacion(text, text, text, text), public.unirse(text, text, text),
  public.guardar_doc(uuid, text, text, bigint), public.hacer_admin(uuid, uuid, boolean),
  public.soy_miembro(uuid), public.soy_admin(uuid) to authenticated;

-- Avisos en directo cuando otro guarda algo
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.miembros;
exception when duplicate_object then null; end $$;

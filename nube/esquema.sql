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
  constraint mapas_tamano check (length(datos) < 3000000),
  constraint mapas_id check (id ~ '^[a-f0-9]{64}$')
);
-- 1.0.95: los mapas se suben ligeros (unos cientos de KB). Tope más bajo para que nadie llene la base de datos con una imagen enorme
-- («not valid»: no se queja de los que ya están; los cambia por ligeros el primer dispositivo con la versión nueva).
alter table public.mapas drop constraint if exists mapas_tamano;
alter table public.mapas add constraint mapas_tamano check (length(datos) < 3000000) not valid;

-- Ajustes privados del servidor (nadie los puede leer desde la app). Aquí va la huella del código de acceso de Atril,
-- que hace falta para crear el espacio de una congregación nueva. La huella NO va en este archivo: se pega aparte.
create table if not exists public.ajustes (clave text primary key, valor text not null);
alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon, authenticated;

-- versión de la clave: sube cada vez que el responsable cambia el código (los dispositivos con el antiguo lo notan)
alter table public.congregaciones add column if not exists clave_ver int not null default 1;

-- (si las tablas ya existían: quien entre a partir de ahora, esperando permiso)
alter table public.miembros alter column perfil set default 'pendiente';
-- 1.0.171 Lo que cada uno pide hacer. Es solo una petición: no da acceso a nada (lo que vale es «perfil», que solo cambia el responsable).
alter table public.miembros add column if not exists pide text not null default '';

-- 1.0.173 Los hermanos y los ajustes van en trozos cifrados aparte, para que a cada dispositivo le lleguen solo los de su
-- tarea. Van en su propia tabla: una versión antigua de Atril borraría de «docs» lo que no conoce.
create table if not exists public.trozos (
  cong        uuid not null references public.congregaciones(id) on delete cascade,
  clave       text not null,                 -- «her:base», «her:tel», «cfg:serv»… (las mismas que en puedo_leer)
  datos       text not null,                 -- cifrado
  version     bigint not null default 1,
  por         uuid not null default auth.uid(),
  actualizado timestamptz not null default now(),
  primary key (cong, clave),
  constraint trozos_tamano check (length(datos) < 4000000),
  constraint trozos_clave check (clave in ('her:base', 'her:priv', 'her:cuando', 'her:tel', 'her:partes', 'her:serv', 'her:est',
    'cfg:gen', 'cfg:serv', 'cfg:ppoc', 'cfg:disc', 'cfg:orad', 'cfg:terr'))
);
-- 1 = «hermanos» y «cfg» enteros en docs (como siempre); 2 = en trozos. Lo cambia separar_datos.
alter table public.congregaciones add column if not exists datos_ver int not null default 1;

alter table public.trozos         enable row level security;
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
      p_clave in ('hermanos', 'cfg', 'her:cuando')
      or (p_clave = 'her:tel' and m.perfil ~ '(hojitas|territorios)')
      or (p_clave = 'her:partes' and m.perfil ~ '(reunion|hojitas|servicios)')
      or (p_clave = 'her:serv' and m.perfil ~ '(reunion|servicios|discursos)')
      or (p_clave = 'her:est' and m.perfil ~ '(reunion|hojitas)')
      or (p_clave = 'cfg:gen' and m.perfil ~ '(reunion|hojitas|servicios|discursos)')
      or (p_clave = 'cfg:serv' and m.perfil ~ 'servicios')
      or (p_clave = 'cfg:ppoc' and m.perfil ~ 'ppoc')
      or (p_clave in ('cfg:disc', 'cfg:orad') and m.perfil ~ '(reunion|discursos)')
      or (p_clave = 'cfg:terr' and m.perfil ~ 'territorios')
      or ((p_clave = 'historial' or p_clave like 'prog:%') and m.perfil ~ '(reunion|hojitas)')
      or (p_clave like 'serv:%' and m.perfil ~ 'servicios')
      or (p_clave = 'terr' and m.perfil ~ 'territorios')))));
$$;
-- 1.0.173 ¿Me llega este documento o este trozo? El programa y los servicios, a todos: ahí ve cada uno lo que le toca.
create or replace function public.puedo_leer(c uuid, p_clave text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid() and (
    m.admin or m.perfil = 'todo' or (m.perfil <> 'pendiente' and (
      p_clave in ('hermanos', 'cfg', 'her:base', 'her:cuando', 'cfg:gen', 'cfg:serv', 'cfg:ppoc', 'cfg:disc')
      or p_clave like 'prog:%' or p_clave like 'serv:%'
      or (p_clave = 'historial' and m.perfil ~ '(reunion|hojitas|servicios|discursos)')
      or (p_clave = 'her:tel' and m.perfil ~ '(hojitas|territorios)')
      or (p_clave = 'her:partes' and m.perfil ~ '(reunion|hojitas|servicios)')
      or (p_clave = 'her:serv' and m.perfil ~ '(reunion|hojitas|servicios|discursos)')
      or (p_clave = 'her:est' and m.perfil ~ '(reunion|hojitas)')
      or (p_clave = 'cfg:orad' and m.perfil ~ '(reunion|hojitas|discursos)')
      or (p_clave in ('terr', 'cfg:terr') and m.perfil ~ 'territorios')))));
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
create policy docs_ver on public.docs for select to authenticated using (public.puedo_leer(cong, clave));
drop policy if exists trozos_ver on public.trozos;
create policy trozos_ver on public.trozos for select to authenticated using (public.puedo_leer(cong, clave));
drop policy if exists docs_borrar on public.docs;
create policy docs_borrar on public.docs for delete to authenticated using (public.soy_admin(cong));
drop policy if exists mapas_ver on public.mapas;
create policy mapas_ver on public.mapas for select to authenticated using (public.puedo_territorios(cong));
drop policy if exists mapas_borrar on public.mapas;
create policy mapas_borrar on public.mapas for delete to authenticated using (public.puedo_territorios(cong));

-- Permisos: nadie sin sesión; con sesión, solo lo justo. Escribir documentos, solo con guardar_doc.
revoke all on public.congregaciones, public.miembros, public.docs, public.trozos, public.mapas from anon, authenticated;
grant select on public.congregaciones, public.miembros, public.docs, public.trozos, public.mapas to authenticated;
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
  -- 1.0.93: cualquiera con cuenta (correo y contraseña) crea su congregación al momento, sin código ni aprobación.
  -- Sin cuenta, solo con el código de acceso antiguo (compatibilidad).
  if public.mi_correo() = '' and not exists (select 1 from public.ajustes a where a.clave = 'acceso'
      and a.valor = encode(sha256(convert_to(upper(regexp_replace(coalesce(p_acceso, ''), '\s', '', 'g')), 'UTF8')), 'hex')) then
    raise exception 'sin cuenta';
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
    on conflict (cong, usuario) do update set visto = now();   -- si ya estaba (entra con su cuenta), su nombre no se toca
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
  if p_clave in ('hermanos', 'cfg') and (select datos_ver from public.congregaciones where id = p_cong) = 2 then   -- una versión anterior a la 1.0.173
    raise exception 'Esta versión de Atril es antigua. Cierra Atril y vuelve a abrirlo en mi-atril.github.io.';
  end if;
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

-- 1.0.173 Lo mismo, para un trozo de los hermanos o de los ajustes.
create or replace function public.guardar_trozo(p_cong uuid, p_clave text, p_datos text, p_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if not public.soy_miembro(p_cong) then raise exception 'no eres de esta congregación'; end if;
  if not public.puedo_guardar(p_cong, p_clave) then raise exception 'sin permiso'; end if;
  if (select datos_ver from public.congregaciones where id = p_cong) <> 2 then return -1; end if;
  update public.trozos set datos = p_datos, version = version + 1, por = auth.uid(), actualizado = now()
    where cong = p_cong and clave = p_clave and version = p_version
    returning version into v;
  if found then return v; end if;
  if p_version = 0 then
    insert into public.trozos (cong, clave, datos) values (p_cong, p_clave, p_datos)
      on conflict (cong, clave) do nothing returning version into v;
    if found then return v; end if;
  end if;
  return -1;
end $$;
-- Solo el responsable: pasar los hermanos y los ajustes a trozos, todo o nada. Tienen que salir de la última versión de
-- los dos (si otro guardó entre medias, no se cambia nada y se devuelve false; su dispositivo lo vuelve a probar).
create or replace function public.separar_datos(p_cong uuid, p_trozos jsonb, p_hermanos bigint, p_cfg bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  perform 1 from public.congregaciones where id = p_cong and datos_ver = 1 for update;
  if not found then return false; end if;
  perform 1 from public.docs where cong = p_cong and clave in ('hermanos', 'cfg') for update;
  select count(*) into n from public.docs where cong = p_cong
    and ((clave = 'hermanos' and version = p_hermanos) or (clave = 'cfg' and version = p_cfg));
  if n <> 2 then return false; end if;
  if (select count(distinct e->>'clave') from jsonb_array_elements(p_trozos) e) <> 13 then raise exception 'faltan trozos'; end if;
  delete from public.trozos where cong = p_cong;
  insert into public.trozos (cong, clave, datos) select p_cong, e->>'clave', e->>'datos' from jsonb_array_elements(p_trozos) e;
  delete from public.docs where cong = p_cong and clave in ('hermanos', 'cfg');
  update public.congregaciones set datos_ver = 2 where id = p_cong;
  return true;
end $$;
revoke all on function public.puedo_leer(uuid, text), public.guardar_trozo(uuid, text, text, bigint),
  public.separar_datos(uuid, jsonb, bigint, bigint) from public, anon;
grant execute on function public.puedo_leer(uuid, text), public.guardar_trozo(uuid, text, text, bigint),
  public.separar_datos(uuid, jsonb, bigint, bigint) to authenticated;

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
  -- 1.0.173: y los trozos (una versión anterior no los manda: no puede cambiar el código)
  if exists (select 1 from public.trozos d where d.cong = p_cong) and not exists (select 1 from jsonb_array_elements(p_docs) e where e->>'clave' = 'her:base') then
    raise exception 'Esta versión de Atril es antigua. Cierra Atril y vuelve a abrirlo en mi-atril.github.io.';
  end if;
  if exists (select 1 from public.trozos d where d.cong = p_cong and not exists (
      select 1 from jsonb_array_elements(p_docs) e where e->>'clave' = d.clave and (e->>'version')::bigint = d.version)) then
    raise exception 'cambiado entre medias';
  end if;
  update public.docs d set datos = e->>'datos' from jsonb_array_elements(p_docs) e where d.cong = p_cong and d.clave = e->>'clave';
  update public.trozos d set datos = e->>'datos' from jsonb_array_elements(p_docs) e where d.cong = p_cong and d.clave = e->>'clave';
  update public.miembros m set nombre = e->>'nombre' from jsonb_array_elements(p_miembros) e
    where m.cong = p_cong and m.usuario = (e->>'usuario')::uuid;
  if p_quitar then delete from public.miembros where cong = p_cong and usuario <> auth.uid(); end if;
  delete from public.mapas where cong = p_cong;
  delete from public.reservados where cong = p_cong;      -- 1.0.156: cada dispositivo vuelve a subir lo suyo con el código nuevo
  update public.congregaciones set codigo_hash = p_hash, nombre = coalesce(p_nombre, nombre), clave_ver = clave_ver + 1
    where id = p_cong returning clave_ver into v;
  return v;
end $$;

-- Solo el responsable: qué puede hacer cada uno (y si también es responsable)
create or replace function public.poner_permisos(p_cong uuid, p_usuario uuid, p_perfil text, p_admin boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if p_perfil !~ '^(todo|pendiente|(reunion|hojitas|servicios|territorios|discursos|ppoc|horas)(\+(reunion|hojitas|servicios|territorios|discursos|ppoc|horas))*)$' then
    raise exception 'permisos no válidos';
  end if;
  if not p_admin and not exists (select 1 from public.miembros where cong = p_cong and admin and usuario <> p_usuario) then
    raise exception 'tiene que quedar un responsable';
  end if;
  update public.miembros set perfil = p_perfil, admin = p_admin, pide = '' where cong = p_cong and usuario = p_usuario;   -- con esto, su petición queda contestada
end $$;

-- 1.0.171 Pedir al responsable lo que quiero hacer ('' = retirar la petición). Solo cambia mi petición, nunca mis permisos.
create or replace function public.pedir_tareas(p_cong uuid, p_pide text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_miembro(p_cong) then raise exception 'no eres de esta congregación'; end if;
  if p_pide is null or length(p_pide) > 200
      or p_pide !~ '^(|todo|(reunion|hojitas|servicios|territorios|discursos|ppoc|horas)(\+(reunion|hojitas|servicios|territorios|discursos|ppoc|horas))*)$' then
    raise exception 'permisos no válidos';
  end if;
  update public.miembros set pide = p_pide where cong = p_cong and usuario = auth.uid() and not admin;
end $$;
revoke all on function public.pedir_tareas(uuid, text) from public, anon;
grant execute on function public.pedir_tareas(uuid, text) to authenticated;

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
  alter publication supabase_realtime add table public.trozos;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.miembros;
exception when duplicate_object then null; end $$;

-- Cuentas (correo y contraseña): cada uno guarda aquí su «llavero», el código de su congregación CIFRADO en su
-- dispositivo con una clave que sale de su contraseña. Supabase no puede leerlo; solo quien sabe la contraseña.
-- Así, al iniciar sesión en otro dispositivo, entra directamente en su congregación.
create table if not exists public.llaveros (
  usuario     uuid primary key default auth.uid(),
  datos       text not null,                 -- cifrado con la contraseña
  actualizado timestamptz not null default now(),
  constraint llaveros_tamano check (length(datos) < 20000)
);
alter table public.llaveros enable row level security;
drop policy if exists llavero_mio on public.llaveros;
create policy llavero_mio on public.llaveros for select to authenticated using (usuario = auth.uid());
revoke all on public.llaveros from anon, authenticated;
grant select on public.llaveros to authenticated;

create or replace function public.guardar_llavero(p_datos text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sin sesión'; end if;
  insert into public.llaveros (usuario, datos) values (auth.uid(), p_datos)
    on conflict (usuario) do update set datos = excluded.datos, actualizado = now();
end $$;
create or replace function public.leer_llavero()
returns text language sql stable security definer set search_path = '' as $$
  select datos from public.llaveros where usuario = auth.uid();
$$;
revoke all on function public.guardar_llavero(text), public.leer_llavero() from public, anon;
grant execute on function public.guardar_llavero(text), public.leer_llavero() to authenticated;

-- Entrar con el correo, sin código: el responsable añade el correo de la persona («la acepta») y el dispositivo del
-- responsable le manda el código de la congregación CERRADO con la llave pública de esa persona (solo ella puede abrirlo
-- con su llave privada, que va en su llavero, cifrada con su contraseña). Supabase nunca ve el código.
create table if not exists public.buzones (
  usuario       uuid primary key default auth.uid(),
  correo        text not null,
  clave_publica text not null,               -- llave pública (RSA), no es secreta
  actualizado   timestamptz not null default now(),
  constraint buzones_tamano check (length(clave_publica) < 2000)
);
create index if not exists buzones_correo on public.buzones (correo);
create table if not exists public.invitaciones (
  cong   uuid not null references public.congregaciones(id) on delete cascade,
  correo text not null,
  perfil text not null default 'todo',
  creada timestamptz not null default now(),
  primary key (cong, correo)
);
create table if not exists public.entregas (
  cong    uuid not null,
  usuario uuid not null,
  datos   text not null,                     -- el código, cerrado con la llave pública de esa persona
  ver     int not null default 1,            -- clave_ver de la congregación cuando se le mandó
  primary key (cong, usuario),
  foreign key (cong, usuario) references public.miembros(cong, usuario) on delete cascade,
  constraint entregas_tamano check (length(datos) < 2000)
);
alter table public.buzones enable row level security;
alter table public.invitaciones enable row level security;
alter table public.entregas enable row level security;
revoke all on public.buzones, public.invitaciones, public.entregas from anon, authenticated;

create or replace function public.mi_correo() returns text language sql stable security definer set search_path = '' as $$
  select lower(coalesce((select u.email from auth.users u where u.id = auth.uid()), ''));
$$;
-- Cada cuenta deja su llave pública (para que el responsable le pueda mandar el código)
create or replace function public.poner_buzon(p_clave text)
returns void language plpgsql security definer set search_path = '' as $$
declare cor text := public.mi_correo();
begin
  if auth.uid() is null or cor = '' then raise exception 'sin cuenta'; end if;
  -- 1.0.196: con otra llave (recuperó su contraseña), lo que tenía mandado ya no lo puede abrir: se le vuelve a mandar
  if exists (select 1 from public.buzones where usuario = auth.uid() and clave_publica <> p_clave) then
    delete from public.entregas where usuario = auth.uid();
  end if;
  insert into public.buzones (usuario, correo, clave_publica) values (auth.uid(), cor, p_clave)
    on conflict (usuario) do update set correo = excluded.correo, clave_publica = excluded.clave_publica, actualizado = now();
end $$;
-- Solo el responsable: aceptar a alguien por su correo (y lo que podrá hacer)
create or replace function public.invitar(p_cong uuid, p_correo text, p_perfil text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if p_correo !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'correo no válido'; end if;
  if p_perfil !~ '^(todo|(reunion|hojitas|servicios|territorios|discursos|ppoc|horas)(\+(reunion|hojitas|servicios|territorios|discursos|ppoc|horas))*)$' then
    raise exception 'permisos no válidos';
  end if;
  if (select count(*) from public.invitaciones where cong = p_cong) >= 100 then raise exception 'demasiadas invitaciones'; end if;
  insert into public.invitaciones (cong, correo, perfil) values (p_cong, lower(trim(p_correo)), p_perfil)
    on conflict (cong, correo) do update set perfil = excluded.perfil, creada = now();
end $$;
create or replace function public.quitar_invitacion(p_cong uuid, p_correo text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  delete from public.invitaciones where cong = p_cong and correo = lower(trim(p_correo));
end $$;
-- Solo el responsable: a quién hay que mandarle el código (aceptados que ya tienen cuenta, y los que lo tienen antiguo)
create or replace function public.por_entregar(p_cong uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v int;
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  select clave_ver into v from public.congregaciones where id = p_cong;
  return jsonb_build_object(
    'invitados', coalesce((select jsonb_agg(jsonb_build_object('correo', i.correo, 'perfil', i.perfil, 'creada', i.creada,
        'usuario', b.usuario, 'clave', b.clave_publica) order by i.creada)
      from public.invitaciones i left join public.buzones b on b.correo = i.correo where i.cong = p_cong), '[]'::jsonb),
    'miembros', coalesce((select jsonb_agg(jsonb_build_object('usuario', b.usuario, 'clave', b.clave_publica))
      from public.miembros m join public.buzones b on b.usuario = m.usuario
      left join public.entregas e on e.cong = m.cong and e.usuario = m.usuario
      where m.cong = p_cong and (e.usuario is null or e.ver <> v)), '[]'::jsonb));
end $$;
-- Solo el responsable: mandar el código (ya cerrado) a alguien. Si estaba aceptado por correo, entra en la congregación.
create or replace function public.entregar(p_cong uuid, p_usuario uuid, p_datos text, p_nombre text)
returns void language plpgsql security definer set search_path = '' as $$
declare cor text; per text; v int;
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  select correo into cor from public.buzones where usuario = p_usuario;
  if cor is null then raise exception 'sin cuenta'; end if;
  if not exists (select 1 from public.miembros where cong = p_cong and usuario = p_usuario) then
    select perfil into per from public.invitaciones where cong = p_cong and correo = cor;
    if per is null then raise exception 'sin invitación'; end if;
    insert into public.miembros (cong, usuario, nombre, perfil) values (p_cong, p_usuario, coalesce(p_nombre, ''), per);
  end if;
  delete from public.invitaciones where cong = p_cong and correo = cor;
  select clave_ver into v from public.congregaciones where id = p_cong;
  insert into public.entregas (cong, usuario, datos, ver) values (p_cong, p_usuario, p_datos, v)
    on conflict (cong, usuario) do update set datos = excluded.datos, ver = excluded.ver;
end $$;
-- Lo que me han mandado (el código cerrado, por congregación)
create or replace function public.mis_entregas()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('cong', e.cong, 'datos', e.datos, 'ver', e.ver)), '[]'::jsonb)
  from public.entregas e where e.usuario = auth.uid();
$$;
revoke all on function public.mi_correo(), public.poner_buzon(text), public.invitar(uuid, text, text),
  public.quitar_invitacion(uuid, text), public.por_entregar(uuid), public.entregar(uuid, uuid, text, text),
  public.mis_entregas() from public, anon;
grant execute on function public.poner_buzon(text), public.invitar(uuid, text, text),
  public.quitar_invitacion(uuid, text), public.por_entregar(uuid), public.entregar(uuid, uuid, text, text),
  public.mis_entregas() to authenticated;

-- 1.0.93: ya no hacen falta las peticiones de congregación (se crean al momento con la cuenta). Si se pegó la 1.0.91, se quita.
drop function if exists public.soy_admin_app(), public.clave_admin_app(), public.pedir_congregacion(text), public.mi_solicitud(),
  public.solicitudes_pendientes(), public.resolver_solicitud(uuid, boolean);
drop table if exists public.solicitudes;
delete from public.ajustes where clave = 'admin_app';

-- 1.0.94 Eliminar mi cuenta: las congregaciones donde solo estoy yo se borran enteras; de las demás, salgo
-- (si soy el único responsable y hay más hermanos, antes tengo que hacer responsable a otro). Luego se borra la cuenta.
create or replace function public.borrar_mi_cuenta()
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); cor text := public.mi_correo();
begin
  if u is null then raise exception 'sin sesión'; end if;
  if exists (select 1 from public.miembros m where m.usuario = u and m.admin
      and exists (select 1 from public.miembros o where o.cong = m.cong and o.usuario <> u)
      and not exists (select 1 from public.miembros o where o.cong = m.cong and o.usuario <> u and o.admin)) then
    raise exception 'queda solo el responsable';
  end if;
  delete from public.congregaciones c where exists (select 1 from public.miembros m where m.cong = c.id and m.usuario = u)
    and not exists (select 1 from public.miembros o where o.cong = c.id and o.usuario <> u);
  delete from public.miembros where usuario = u;
  delete from public.llaveros where usuario = u;
  delete from public.personales where usuario = u;
  delete from public.reservados where clave = 'inf:' || u::text;
  delete from public.buzones where usuario = u;
  if cor <> '' then delete from public.invitaciones where correo = cor; end if;
  delete from auth.users where id = u;
end $$;
revoke all on function public.borrar_mi_cuenta() from public, anon;
grant execute on function public.borrar_mi_cuenta() to authenticated;

-- 1.0.96 Administración de Atril: solo el creador de Atril y quien él autorice. Ven todas las congregaciones, quién
-- está en cada una (por su correo), y pueden quitar, cambiar permisos, borrar congregaciones y eliminar cuentas.
-- El primero (el creador) se pone a mano UNA vez en el SQL Editor:
--   insert into public.admins_app (correo, creador) values ('su-correo', true) on conflict (correo) do update set creador = true;
create table if not exists public.admins_app (
  correo  text primary key,
  creador boolean not null default false,
  desde   timestamptz not null default now()
);
alter table public.admins_app enable row level security;
revoke all on public.admins_app from anon, authenticated;
-- el nombre de la congregación CERRADO con la llave pública del creador de Atril (solo él lo puede leer)
alter table public.congregaciones add column if not exists etiqueta text not null default '';

create or replace function public.soy_admin_app() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins_app a where a.correo = public.mi_correo() and public.mi_correo() <> '');
$$;
create or replace function public.soy_creador_app() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins_app a where a.correo = public.mi_correo() and a.creador and public.mi_correo() <> '');
$$;
-- la llave pública del creador de Atril (para cerrarle el nombre de cada congregación nueva). Null si aún no hay.
create or replace function public.clave_creador_app() returns text
language sql stable security definer set search_path = '' as $$
  select b.clave_publica from public.admins_app a join public.buzones b on b.correo = a.correo where a.creador order by a.desde limit 1;
$$;
-- quien crea la congregación deja su nombre cerrado para el creador de Atril
create or replace function public.poner_etiqueta(p_cong uuid, p_etiqueta text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if length(p_etiqueta) > 2000 then raise exception 'demasiado largo'; end if;
  update public.congregaciones set etiqueta = p_etiqueta where id = p_cong;
end $$;
create or replace function public.admin_resumen() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.soy_admin_app() then raise exception 'solo el administrador de Atril'; end if;
  return jsonb_build_object(
    'soy_creador', public.soy_creador_app(),
    'congregaciones', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'etiqueta', c.etiqueta, 'creada', c.creada,
        'actualizado', greatest((select max(d.actualizado) from public.docs d where d.cong = c.id), (select max(d.actualizado) from public.trozos d where d.cong = c.id)),
        'miembros', coalesce((select jsonb_agg(jsonb_build_object('usuario', m.usuario, 'correo', coalesce(u.email, ''), 'admin', m.admin,
            'perfil', m.perfil, 'visto', m.visto) order by m.admin desc, m.desde)
          from public.miembros m left join auth.users u on u.id = m.usuario where m.cong = c.id), '[]'::jsonb)) order by c.creada desc)
      from public.congregaciones c), '[]'::jsonb),
    'sueltas', coalesce((select jsonb_agg(jsonb_build_object('usuario', u.id, 'correo', u.email) order by u.email)
      from auth.users u where coalesce(u.email, '') <> '' and not exists (select 1 from public.miembros m where m.usuario = u.id)), '[]'::jsonb),
    'admins', coalesce((select jsonb_agg(jsonb_build_object('correo', a.correo, 'creador', a.creador) order by a.desde) from public.admins_app a), '[]'::jsonb));
end $$;
create or replace function public.admin_borrar_congregacion(p_cong uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin_app() then raise exception 'solo el administrador de Atril'; end if;
  delete from public.congregaciones where id = p_cong;
end $$;
create or replace function public.admin_quitar(p_cong uuid, p_usuario uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin_app() then raise exception 'solo el administrador de Atril'; end if;
  delete from public.miembros where cong = p_cong and usuario = p_usuario;
end $$;
create or replace function public.admin_permisos(p_cong uuid, p_usuario uuid, p_perfil text, p_admin boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin_app() then raise exception 'solo el administrador de Atril'; end if;
  if p_perfil !~ '^(todo|pendiente|(reunion|hojitas|servicios|territorios|discursos|ppoc|horas)(\+(reunion|hojitas|servicios|territorios|discursos|ppoc|horas))*)$' then
    raise exception 'permisos no válidos';
  end if;
  update public.miembros set perfil = p_perfil, admin = p_admin, pide = '' where cong = p_cong and usuario = p_usuario;
end $$;
-- eliminar la cuenta de otro (y las congregaciones donde solo estaba él)
create or replace function public.admin_borrar_cuenta(p_usuario uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare cor text;
begin
  if not public.soy_admin_app() then raise exception 'solo el administrador de Atril'; end if;
  if p_usuario = auth.uid() then raise exception 'no a ti mismo'; end if;
  select lower(email) into cor from auth.users where id = p_usuario;
  delete from public.congregaciones c where exists (select 1 from public.miembros m where m.cong = c.id and m.usuario = p_usuario)
    and not exists (select 1 from public.miembros o where o.cong = c.id and o.usuario <> p_usuario);
  delete from public.miembros where usuario = p_usuario;
  delete from public.llaveros where usuario = p_usuario;
  delete from public.personales where usuario = p_usuario;
  delete from public.reservados where clave = 'inf:' || p_usuario::text;
  delete from public.buzones where usuario = p_usuario;
  if coalesce(cor, '') <> '' then delete from public.invitaciones where correo = cor; delete from public.admins_app where correo = cor and not creador; end if;
  delete from auth.users where id = p_usuario;
end $$;
-- solo el creador: autorizar (o dejar de autorizar) a otros administradores de Atril
create or replace function public.admin_autorizar(p_correo text, p_si boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_creador_app() then raise exception 'solo el creador de Atril'; end if;
  if p_correo !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'correo no válido'; end if;
  if p_si then insert into public.admins_app (correo) values (lower(trim(p_correo))) on conflict (correo) do nothing;
  else delete from public.admins_app where correo = lower(trim(p_correo)) and not creador; end if;
end $$;
revoke all on function public.soy_admin_app(), public.soy_creador_app(), public.clave_creador_app(), public.poner_etiqueta(uuid, text),
  public.admin_resumen(), public.admin_borrar_congregacion(uuid), public.admin_quitar(uuid, uuid),
  public.admin_permisos(uuid, uuid, text, boolean), public.admin_borrar_cuenta(uuid), public.admin_autorizar(text, boolean) from public, anon;
grant execute on function public.soy_admin_app(), public.soy_creador_app(), public.clave_creador_app(), public.poner_etiqueta(uuid, text),
  public.admin_resumen(), public.admin_borrar_congregacion(uuid), public.admin_quitar(uuid, uuid),
  public.admin_permisos(uuid, uuid, text, boolean), public.admin_borrar_cuenta(uuid), public.admin_autorizar(text, boolean) to authenticated;

-- 1.0.97 Número de la congregación (el oficial): para que no se cree dos veces la misma. Solo se guarda su huella.
alter table public.congregaciones add column if not exists numero_hash text;
create unique index if not exists congregaciones_numero on public.congregaciones (numero_hash) where numero_hash is not null;
-- ¿Está libre ese número? (antes de crear)
create or replace function public.numero_libre(p_hash text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.congregaciones where numero_hash = p_hash);
$$;
-- ¿Tiene ya número mi congregación?
create or replace function public.tiene_numero(p_cong uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.congregaciones c where c.id = p_cong and c.numero_hash is not null and public.soy_miembro(p_cong));
$$;
-- Solo el responsable: poner el número de su congregación
create or replace function public.poner_numero(p_cong uuid, p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if length(p_hash) <> 64 then raise exception 'número no válido'; end if;
  if exists (select 1 from public.congregaciones where numero_hash = p_hash and id <> p_cong) then raise exception 'congregación ya en Atril'; end if;
  update public.congregaciones set numero_hash = p_hash where id = p_cong;
end $$;
revoke all on function public.numero_libre(text), public.tiene_numero(uuid), public.poner_numero(uuid, text) from public, anon;
grant execute on function public.numero_libre(text), public.tiene_numero(uuid), public.poner_numero(uuid, text) to authenticated;

-- 1.0.156 Horas de predicación, en tablas aparte de «docs» (allí las vería cualquiera de la congregación y un Atril antiguo las borraría).
-- ¿Llevo las horas de la congregación? (responsable, «todo» o con permiso de horas)
create or replace function public.puedo_horas(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.cong = c and m.usuario = auth.uid()
    and (m.admin or m.perfil = 'todo' or m.perfil ~ 'horas'));
$$;
-- «horas» = las de la congregación; «inf:<usuario>» = el informe que manda cada uno. Cifrado con el código de la congregación.
create table if not exists public.reservados (
  cong        uuid not null references public.congregaciones(id) on delete cascade,
  clave       text not null,
  datos       text not null,                 -- cifrado
  version     bigint not null default 1,
  por         uuid not null default auth.uid(),
  actualizado timestamptz not null default now(),
  primary key (cong, clave),
  constraint reservados_tamano check (length(datos) < 2000000),
  constraint reservados_clave check (clave ~ '^(horas|inf:[0-9a-f-]{36})$')
);
-- «Mis horas» de cada cuenta, cifrado en su dispositivo con su llave privada: no lo puede leer nadie más.
create table if not exists public.personales (
  usuario     uuid primary key default auth.uid(),
  datos       text not null,                 -- cifrado
  version     bigint not null default 1,
  actualizado timestamptz not null default now(),
  constraint personales_tamano check (length(datos) < 1000000)
);
alter table public.reservados enable row level security;
alter table public.personales enable row level security;
drop policy if exists res_ver on public.reservados;
create policy res_ver on public.reservados for select to authenticated
  using (public.puedo_horas(cong) or (clave = 'inf:' || auth.uid()::text and public.soy_activo(cong)));
drop policy if exists per_ver on public.personales;
create policy per_ver on public.personales for select to authenticated using (usuario = auth.uid());
revoke all on public.reservados, public.personales from anon, authenticated;
grant select on public.reservados, public.personales to authenticated;   -- escribir, solo con las funciones de abajo

-- como guardar_doc: devuelve la versión nueva, o -1 si otro guardó antes
create or replace function public.guardar_reservado(p_cong uuid, p_clave text, p_datos text, p_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if not public.soy_activo(p_cong) then raise exception 'sin permiso'; end if;
  if not (p_clave = 'inf:' || auth.uid()::text or (p_clave = 'horas' and public.puedo_horas(p_cong))) then raise exception 'sin permiso'; end if;
  update public.reservados set datos = p_datos, version = version + 1, por = auth.uid(), actualizado = now()
    where cong = p_cong and clave = p_clave and version = p_version returning version into v;
  if found then return v; end if;
  if p_version = 0 then
    insert into public.reservados (cong, clave, datos) values (p_cong, p_clave, p_datos)
      on conflict (cong, clave) do nothing returning version into v;
    if found then return v; end if;
  end if;
  return -1;
end $$;
create or replace function public.guardar_personal(p_datos text, p_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if auth.uid() is null then raise exception 'sin sesión'; end if;
  update public.personales set datos = p_datos, version = version + 1, actualizado = now()
    where usuario = auth.uid() and version = p_version returning version into v;
  if found then return v; end if;
  if p_version = 0 then
    insert into public.personales (usuario, datos) values (auth.uid(), p_datos) on conflict (usuario) do nothing returning version into v;
    if found then return v; end if;
  end if;
  return -1;
end $$;
revoke all on function public.puedo_horas(uuid), public.guardar_reservado(uuid, text, text, bigint), public.guardar_personal(text, bigint) from public, anon;
grant execute on function public.puedo_horas(uuid), public.guardar_reservado(uuid, text, text, bigint), public.guardar_personal(text, bigint) to authenticated;

-- Lista de congregaciones de Atril, para buscarlas por país, población, idioma o nombre. Es lo único que va sin cifrar, y solo
-- si el responsable quiere: nada de hermanos ni el número. La tabla no se lee directamente; se busca con la función.
create table if not exists public.directorio (
  cong uuid primary key references public.congregaciones on delete cascade,
  nombre text not null check (length(nombre) between 1 and 80),
  pais text not null check (pais ~ '^[A-Z]{2}$'),
  lugar text not null default '' check (length(lugar) <= 80),
  idioma text not null default 'es' check (length(idioma) between 1 and 20)
);
alter table public.directorio enable row level security;
revoke all on public.directorio from public, anon, authenticated;
create or replace function public.sin_tildes(x text) returns text language sql immutable set search_path = '' as $$
  select translate(lower(x), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc');
$$;
-- También sin cuenta: se busca antes de crear la congregación
create or replace function public.buscar_congregaciones(p_texto text, p_pais text, p_idioma text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nombre', x.nombre, 'pais', x.pais, 'lugar', x.lugar, 'idioma', x.idioma)), '[]'::jsonb) from (
    select d.nombre, d.pais, d.lugar, d.idioma from public.directorio d
     where (coalesce(p_pais, '') = '' or d.pais = p_pais) and (coalesce(p_idioma, '') = '' or d.idioma = p_idioma)
       and (position(public.sin_tildes(trim(coalesce(p_texto, ''))) in public.sin_tildes(d.nombre)) > 0
         or position(public.sin_tildes(trim(coalesce(p_texto, ''))) in public.sin_tildes(d.lugar)) > 0)
     order by d.nombre limit 300) x;
$$;
-- ¿Sale mi congregación en la lista?
create or replace function public.en_directorio(p_cong uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.soy_miembro(p_cong) and exists (select 1 from public.directorio where cong = p_cong);
$$;
-- Solo el responsable: poner su congregación en la lista (o quitarla, con el nombre vacío)
create or replace function public.poner_en_directorio(p_cong uuid, p_nombre text, p_pais text, p_lugar text, p_idioma text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.soy_admin(p_cong) then raise exception 'solo el responsable'; end if;
  if coalesce(trim(p_nombre), '') = '' then delete from public.directorio where cong = p_cong; return; end if;
  insert into public.directorio (cong, nombre, pais, lugar, idioma) values (p_cong, trim(p_nombre), p_pais, trim(coalesce(p_lugar, '')), p_idioma)
    on conflict (cong) do update set nombre = excluded.nombre, pais = excluded.pais, lugar = excluded.lugar, idioma = excluded.idioma;
end $$;
revoke all on function public.sin_tildes(text), public.buscar_congregaciones(text, text, text), public.en_directorio(uuid),
  public.poner_en_directorio(uuid, text, text, text, text) from public, anon;
grant execute on function public.buscar_congregaciones(text, text, text) to anon, authenticated;
grant execute on function public.en_directorio(uuid), public.poner_en_directorio(uuid, text, text, text, text) to authenticated;

-- 1.0.193 Notificación de versión nueva. De cada dispositivo que la pide se guarda solo la dirección de avisos que da su
-- navegador: ni nombre, ni cuenta, ni congregación. Solo la usa la función «version-nueva» (nube/version-nueva.ts).
create table if not exists public.avisos_version (
  direccion text primary key check (length(direccion) between 20 and 1000),
  desde timestamptz not null default now()
);
alter table public.avisos_version enable row level security;
revoke all on public.avisos_version from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.avisos_version, public.ajustes to service_role;
  end if;
end $$;
-- Cada hora mira si hay versión nueva (solo en Supabase; la base de datos de las pruebas no tiene tareas programadas)
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    perform cron.schedule('atril-version-nueva', '7 * * * *',
      $t$ select net.http_get('https://lgzifyeeexnqrwlcrjzz.supabase.co/functions/v1/version-nueva?revisar=1', timeout_milliseconds := 60000) $t$);
  end if;
end $$;

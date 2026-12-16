#!/usr/bin/env bash
# Arranca un PostgreSQL de pruebas con el esquema de Atril y la imitación de Supabase (puerto 8125).
# Uso: bash pruebas/nube/preparar.sh   (necesita postgresql instalado: sudo apt-get install -y postgresql)
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$AQUI/../.." && pwd)"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
D=/tmp/atril-pg
id postgres >/dev/null 2>&1 || useradd -m postgres
if [ ! -d "$D/datos" ]; then mkdir -p $D && chown postgres $D; su postgres -c "$PGBIN/initdb -D $D/datos -A trust >/dev/null"; fi
# si ya está en marcha, no tocarlo (borrar su postmaster.pid lo apaga al rato)
if ! su postgres -c "$PGBIN/pg_ctl -D $D/datos status" >/dev/null 2>&1; then
  rm -f $D/datos/postmaster.pid
  su postgres -c "$PGBIN/pg_ctl -D $D/datos -o '-k $D -p 5499' -l $D/log start" >/dev/null 2>&1 || true
fi
sleep 2
P="psql -h $D -p 5499 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$;
do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as \$f\$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid \$f\$;
grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
do \$\$ begin create publication supabase_realtime; exception when duplicate_object then null; end \$\$;" 2>&1 | grep -v NOTICE || true
$P -f "$RAIZ/nube/esquema.sql" 2>&1 | grep -v NOTICE || true
# código de acceso de pruebas (o el de verdad, si se pasa ATRIL_ACCESO): solo su huella, como en Supabase
ACC="${ATRIL_ACCESO:-PRUEBA-ACCESO}"
$P -c "insert into public.ajustes values ('acceso', encode(sha256(convert_to(upper(regexp_replace('$ACC', '\s', '', 'g')), 'UTF8')), 'hex')) on conflict (clave) do update set valor = excluded.valor" >/dev/null
# administrador (creador) de Atril de pruebas: el de verdad se pone en Supabase con su correo
$P -c "truncate public.admins_app" >/dev/null
$P -c "insert into public.admins_app (correo, creador) values ('admin@atril.prueba', true) on conflict (correo) do update set creador = true" >/dev/null
$P -c "truncate public.congregaciones, public.buzones, public.llaveros, auth.users cascade" 2>&1 | grep -v NOTICE || true
cd "$AQUI" && [ -d node_modules/pg ] || npm install --silent >/dev/null 2>&1
pkill -f "pruebas/nube/mock.mjs" 2>/dev/null || true
(node "$AQUI/mock.mjs" > $D/mock.log 2>&1 &)
sleep 1
curl -s -m 3 -X POST localhost:8125/auth/v1/signup | grep -q access_token && echo "Supabase de imitación listo en :8125"

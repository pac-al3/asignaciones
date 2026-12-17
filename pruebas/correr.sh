#!/usr/bin/env bash
# Pasa todas las pruebas de Atril. Uso: bash pruebas/correr.sh
# (En línea: crear congregación ya no necesita código de acceso: basta con la cuenta)
set -e
cd "$(dirname "$0")/.."
echo "== Tipos, lógica, caché y traducciones"; pnpm check
echo "== Supabase de imitación"; bash pruebas/nube/preparar.sh || echo "(sin PostgreSQL: se salta En línea)"
echo "== Navegador"; python3 pruebas/web_test.py

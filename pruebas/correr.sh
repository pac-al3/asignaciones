#!/usr/bin/env bash
# Pasa todas las pruebas de Atril. Uso: bash pruebas/correr.sh
# (En línea: el administrador de Atril de pruebas es admin@atril.prueba; ya no hace falta el código de acceso)
set -e
cd "$(dirname "$0")/.."
echo "== Lógica"; node --test pruebas/*.test.mjs 2>&1 | grep -E "^(not )?ok|# (pass|fail)"
echo "== Traducciones al valenciano"; node pruebas/faltan.mjs
echo "== Supabase de imitación"; bash pruebas/nube/preparar.sh || echo "(sin PostgreSQL: se salta En línea)"
echo "== Navegador"; python3 pruebas/web_test.py

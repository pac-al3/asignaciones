---
name: probar-atril
description: Pasa todas las pruebas de Atril (lógica, valenciano, navegador y En línea) y dice si algo se ha roto. Úsala antes de publicar y cuando el dueño del proyecto diga que algo no funciona.
---

# Probar Atril

Todo usa datos **inventados** (`pruebas/datos.mjs`). Nunca pruebes con datos reales de la congregación.

1. **Preparar** (solo la primera vez en una máquina):
   - `pip install playwright && playwright install chromium` (o `--with-deps` si faltan librerías)
   - `sudo apt-get install -y postgresql` (para En línea)
2. **Todo de una vez**: `bash pruebas/correr.sh`
   - Lógica (`node --test pruebas/*.test.mjs`): servicios sin choques, La Atalaya con siervos y ancianos cada mes,
     rueda entre puestos, Equilibrio, fusión de cambios de En línea.
   - Valenciano (`node pruebas/faltan.mjs`).
   - Supabase de imitación (`pruebas/nube/preparar.sh`: PostgreSQL local con `nube/esquema.sql` y reglas de verdad).
   - Navegador (`python3 pruebas/web_test.py`): tutorial completo en ordenador y móvil, Equilibrio, elegir varias
     tareas, entrada con código y dos personas en En línea.
3. La parte de «crear espacio» necesita el código de acceso: `ATRIL_ACCESO=<código> bash pruebas/correr.sh`.
   **No lo escribas en ningún archivo**; si no lo tienes, esa parte se salta (no es un fallo).
4. **Si algo falla**: lee el mensaje (✗ …), reprodúcelo con la parte concreta
   (`python3 pruebas/web_test.py equilibrio`), arréglalo en el código de la app (no en la prueba, salvo que la prueba
   esté mal de verdad) y vuelve a pasar todo.
5. **Algo nuevo en la app → su prueba**: añade un `test(...)` en `pruebas/logica.test.mjs` si es lógica, o una parte en
   `pruebas/web_test.py` si es de pantallas (ponla en `PRUEBAS` y en un grupo de
   `pruebas/grupos.json`: al publicar, GitHub pasa los grupos a la vez).
6. Para mirar cómo se ve una pantalla: haz una captura con Playwright y ábrela (ordenador 1300px y móvil 390px).

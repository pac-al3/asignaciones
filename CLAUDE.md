# Atril · web

App web (PWA) para preparar la reunión Vida y Ministerio: programa, hojitas S-89, recordatorios, servicios, Equilibrio
y En línea. Se publica con GitHub Pages en **https://pac-al3.github.io/asignaciones/** (esta URL no se cambia nunca:
instalaciones, PWAs y el programa de Windows dependen de ella). El programa de Windows está en el repositorio privado
`pac-al3/atril-escritorio`.

Quien lo lleva es el dueño del proyecto (pac-al3). No programa. Háblale en **español**, claro, sin jerga ni nombres de
archivos salvo que haga falta. En su congregación la usan varios: uno prepara la reunión, otro las hojitas, otro los servicios.

## Reglas que no se rompen

1. **Privacidad.** Este repositorio es **público**. Nunca subas datos de hermanos (nombres reales, teléfonos,
   `hermanos.json`, `historial.json`, `visitas.json`, copias de seguridad). Las pruebas usan solo `pruebas/datos.mjs`
   (inventados). No pongas nombres de personas reales en el código.
2. **El código de acceso** de la app no va en ningún archivo (en `js/config.js` solo está su huella SHA-256). El servidor también lo comprueba: la misma huella está en la tabla privada `ajustes` de Supabase (clave `acceso`); si se cambia el código, hay que cambiarla en los dos sitios. Si una
   prueba lo necesita, se pasa con `ATRIL_ACCESO=…` y se lo pides al dueño.
3. **En línea**: los datos van cifrados en el dispositivo (AES-GCM, clave del código de invitación con PBKDF2). Nunca
   subas nada sin cifrar a Supabase. El código de invitación solo sale del dispositivo cerrado (aprobado por Félix, 1.0.64):
   en el «llavero» de cada cuenta (AES-GCM con clave PBKDF2 de su contraseña) y en «entregas» (RSA-OAEP con la llave
   pública de esa cuenta, lo manda el dispositivo del responsable al aceptarla por correo). Nunca en claro. La clave `sb_publishable_…`
   de `js/config.js` es pública y está bien ahí; la `secret`/`service_role` **jamás**.
4. **Cada cambio visible lleva**: su traducción al valenciano (`js/va.js`), su nota en `novedades.json` (es y va) y su
   paso en el tutorial (`js/tutorial.js`, con `desde: "<versión>"`). lo pidió el dueño: «tutorial de todo».
5. No mandes WhatsApp ni nada a otras personas sin que el dueño lo pida en ese momento.
6. Rellenar solo rellena huecos; «Repartir todo de nuevo» borra lo que falta por venir (siempre con Deshacer).

## Cómo está hecho

- JavaScript sin frameworks (módulos ES), sin paso de compilación. `index.html` + `js/*.js` + `css/app.css`.
- `js/store.js`: datos en `localStorage` (prefijo `asig.`), Deshacer, copias. `js/logica.js`: reglas y repartos
  (sin DOM). `js/nube.js`: En línea (cifrado, fusión a tres bandas, Supabase). `js/app.js`: páginas, perfiles, entrada.
- `sw.js`: lista de archivos en caché (`ARCHIVOS`): **añade ahí cada archivo nuevo**.
- `vendor/`: pdf.js, pdf-lib, tesseract (OCR), `supabase.mjs` (bundle de @supabase/supabase-js con esbuild).
- `nube/esquema.sql`: tablas y reglas (RLS) de Supabase. Si lo cambias, pruébalo con `pruebas/nube/preparar.sh` y
  dile al dueño que lo pegue en Supabase › SQL Editor.

## Pruebas

```bash
bash pruebas/correr.sh            # todo
node --test pruebas/*.test.mjs    # solo la lógica
python3 pruebas/web_test.py tutorial   # una parte del navegador
```

Necesitan Node, Python con Playwright (`pip install playwright && playwright install chromium`) y, para En línea,
PostgreSQL (`sudo apt-get install -y postgresql`). Pásalas siempre antes de publicar (skill **probar-atril**).

## Publicar

Usa la skill **publicar-version**. En corto: `python3 version.py 1.0.44`, novedades, valenciano, tutorial, pruebas,
commit y push a `main` (GitHub Pages publica en uno o dos minutos; comprueba con `gh run list -L 1`).

```
git -c user.name="pac-al3" -c user.email="pac-al3@users.noreply.github.com" commit -m "1.0.44: …"
```

## Diseño

Sobrio, que no «parezca hecho por IA» (lo pidió el dueño): azul `#2b4f9e`, fondo `#f6f5f2`, sin degradados ni emojis
decorativos. Pantallas de inicio con un botón claro («Preparar»), pocas opciones a la vista y el resto en «⋯».
Para revisar o pulir pantallas, la skill **impeccable** (comandos como /audit o /polish).

## Skills del proyecto (`.claude/skills/`)

- Nuestras: **publicar-version**, **probar-atril**.
- **Superpowers** (de terceros): úsalas para trabajar con orden — *brainstorming* antes de algo grande,
  *writing-plans* para planificar, *systematic-debugging* para fallos, *verification-before-completion* antes de decir
  que algo está hecho. **Pero aquí manda este archivo**: se trabaja directamente en `main` (GitHub Pages publica desde
  ahí), sin ramas, worktrees ni pull requests salvo que el dueño lo pida; y las preguntas al dueño, pocas y en español
  sencillo (él no programa).
- **Impeccable** (de terceros): revisar y pulir pantallas. Respeta el estilo sobrio de arriba; nada de rediseños
  llamativos sin preguntar.
- Versiones y licencias de las de terceros: `.claude/skills/VERSIONES-TERCEROS.txt`.

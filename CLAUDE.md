# Atril · web

App web (PWA) para preparar la reunión Vida y Ministerio: programa, hojitas S-89, recordatorios, servicios, Equilibrio
y En línea. La dirección principal es **https://mi-atril.github.io/** (repositorio `mi-atril/mi-atril.github.io`, que copia
la rama `main` de este). El código fuente sigue en `pac-al3/asignaciones`; sus cambios se publican en Mi-Atril únicamente
al iniciar a mano su flujo de GitHub Actions. La dirección antigua, **https://pac-al3.github.io/asignaciones/**, sale de la
rama `web-antigua`: está congelada para las instalaciones y PWAs existentes, con un aviso de mudanza, y no se actualiza ni
se apaga (hay datos guardados en ella y el programa de Windows aún la abre). No la borres, no la uses para instalaciones
nuevas y no unas `web-antigua` con `main`. El programa de Windows está en el repositorio privado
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
   subas nada sin cifrar a Supabase, con una sola excepción pedida por Félix (1.0.191): la lista de congregaciones
   (tabla `directorio`: nombre, municipio, país e idioma, si el responsable deja la casilla marcada). La tabla `avisos_version` (1.0.193) guarda solo la dirección de avisos del
   navegador de quien activa las notificaciones, sin nada que diga de quién es. El código de invitación solo sale del dispositivo cerrado (aprobado por Félix, 1.0.64):
   en el «llavero» de cada cuenta (AES-GCM con clave PBKDF2 de su contraseña) y en «entregas» (RSA-OAEP con la llave
   pública de esa cuenta, lo manda el dispositivo del responsable al aceptarla por correo). Nunca en claro. La clave `sb_publishable_…`
   de `js/config.js` es pública y está bien ahí; la `secret`/`service_role` **jamás**.
4. **Cada cambio visible lleva**: su traducción al valenciano (`src/idiomas/va.ts`), su nota en `novedades.json` (es y va) y su
   paso en el tutorial (`src/aplicacion/tutorial.ts`, con `desde: "<versión>"`). lo pidió el dueño: «tutorial de todo».
5. No mandes WhatsApp ni nada a otras personas sin que el dueño lo pida en ese momento.
6. Rellenar solo rellena huecos; «Repartir todo de nuevo» borra lo que falta por venir (siempre con Deshacer).
7. **Situación de un hermano**: solo «En la congregación» o «Se ha ido» (1.0.192, protección de datos). No vuelvas a añadir «Censurado», «Sacado» ni el motivo.
8. **Privacidad y condiciones** (`src/aplicacion/textos-legales.ts`, 1.0.195): si cambia qué datos guarda Atril o se añade un
   servicio de fuera, cambia los dos textos (es y va) y `FECHA_TEXTOS`. No pongas quién lleva Atril sin permiso del dueño.

## Cómo está hecho

- TypeScript sin frameworks: el código fuente está en `src/` y `pnpm build` genera `js/`. Se guardan ambos para que GitHub Pages y la PWA funcionen directamente. La interfaz usa `index.html` y `css/app.css`.
- `src/` agrupa los módulos por función: `servicios`, `reunion`, `hermanos`, `territorios`, `discursos`, `datos`, `aplicacion`, `idiomas` y `comun`. Los archivos de la raíz que reexportan esos módulos conservan las rutas anteriores.
- `js/store.js`: datos en `localStorage` (prefijo `asig.`), Deshacer, copias. `js/logica.js`: reglas y repartos
  (sin DOM). `js/nube.js`: En línea (cifrado, fusión a tres bandas, Supabase). `js/app.js`: páginas, perfiles, entrada.
- `sw.js`: lista de archivos en caché (`ARCHIVOS`): **añade ahí cada archivo nuevo**.
- `vendor/`: pdf.js, pdf-lib, tesseract (OCR), `supabase.mjs` (bundle de @supabase/supabase-js con esbuild).
- `src/datos/nube-trozos.ts` (1.0.173): en línea, los hermanos y los ajustes van en trozos y cada dispositivo recibe solo los
  de su tarea. **Un campo nuevo de la ficha se apunta en `CAMPOS_TROZO`** (si no, solo lo recibe quien lo lleva todo) y una
  tarea nueva en `REGLAS` y en `puedo_leer`/`puedo_guardar` del esquema (los compara `pruebas/trozos.test.mjs`). Un ajuste
  nuevo va a «cfg:gen», que lo reciben todos y lo cambian reunión, hojitas, servicios y discursos.
- `src/comun/canciones-lista.ts` (1.0.179): nombre y texto bíblico de cada canción; lo hace `herramientas/canciones.py` con lo de
  jw.org. De las más nuevas, la app busca sola el nombre (`src/reunion/canciones-jw.ts`).
- `nube/version-nueva.ts` (1.0.193): notificación de versión nueva. Una tarea de Supabase la llama cada hora; avisa una vez por
  versión, a cualquier hora (Félix no quiere horario). Tras publicar, llámala con `?revisar=1` y sale al momento. Publicar la web no actualiza esta función: si cambia, el dueño la pega en Supabase.
- `nube/esquema.sql`: tablas y reglas (RLS) de Supabase. Si lo cambias, pruébalo con `pruebas/nube/preparar.sh` y
  dile al dueño que lo pegue en Supabase › SQL Editor.

## Pruebas

```bash
pnpm install                      # instala las herramientas de desarrollo
pnpm test                         # lógica y caché
pnpm check                        # tipos, lógica, caché y traducciones
bash pruebas/correr.sh            # añade navegador y En línea
python3 pruebas/web_test.py flujos_servicios pwa   # los flujos de navegador que comprueba GitHub Actions
python3 pruebas/web_test.py tutorial   # una parte del navegador
```

Necesitan Node, Python con Playwright (`pip install playwright && playwright install chromium`) y, para En línea,
PostgreSQL (`sudo apt-get install -y postgresql`). Pásalas siempre antes de publicar (skill **probar-atril**).

La prueba `pwa` arranca con la revisión de `pruebas/revision-pwa-anterior.txt`. Si tu copia de Git tiene un
historial superficial, tráela con `git fetch --no-tags --depth=1 origin "$(cat pruebas/revision-pwa-anterior.txt)"`.

## Publicar

Usa la skill **publicar-version**. En corto: `python3 version.py 1.0.44`, novedades, valenciano, tutorial, pruebas,
commit (solo con los archivos de esa versión) y push a `main` en `pac-al3/asignaciones`. El push no publica ninguna web:
después hay que iniciar a mano **Publicar Atril** en `mi-atril/mi-atril.github.io` (Actions → Publicar Atril → Run
workflow), que pasa las pruebas y sube la web (unos 15 minutos). Comprueba que ese flujo acaba en `success` y que
`https://mi-atril.github.io/js/config.js` muestra la versión esperada. La web antigua sigue accesible, pero no recibe
versiones nuevas.

```
git -c user.name="pac-al3" -c user.email="pac-al3@users.noreply.github.com" commit -m "1.0.44: …"
```

## Diseño

Sobrio, que no «parezca hecho por IA» (lo pidió el dueño): azul `#2b4f9e`, fondo `#f6f5f2`, sin degradados ni emojis
decorativos. Pantallas de inicio con un botón claro («Preparar»), pocas opciones a la vista y el resto en «⋯».
En el menú, **Coordinación y Estadísticas van siempre las últimas, justo encima de «Más»**: un apartado nuevo se pone
encima de ellas (en `PAGINAS` de `js/app.js` y en «Todos los apartados» de `js/mas.js`). Lo pidió el dueño.
Para revisar o pulir pantallas, la skill **impeccable** (comandos como /audit o /polish).

## Skills del proyecto (`.claude/skills/`)

Las entradas de `.agents/skills/` permiten que Codex use las mismas instrucciones. Después de añadir una skill o cambiar su descripción, ejecuta `node herramientas/sincronizar-skills.mjs`.

- Nuestras: **publicar-version**, **probar-atril**, **typescript-atril**, **buenas-practicas-atril**.
- **Superpowers** (de terceros): úsalas para trabajar con orden — *brainstorming* antes de algo grande,
  *writing-plans* para planificar, *systematic-debugging* para fallos, *verification-before-completion* antes de decir
  que algo está hecho. **Pero aquí manda este archivo**: se trabaja directamente en `main` (la web se publica a mano
  desde ahí), sin ramas, worktrees ni pull requests salvo que el dueño lo pida; y las preguntas al dueño, pocas y en español
  sencillo (él no programa).
- **Impeccable** (de terceros): revisar y pulir pantallas. Respeta el estilo sobrio de arriba; nada de rediseños
  llamativos sin preguntar.
- Versiones y licencias de las de terceros: `.claude/skills/VERSIONES-TERCEROS.txt`.

## Forma de trabajar (lo pidió el dueño)

- Respuestas breves y claras (el dueño está aprendiendo).
- Cambios concretos y pequeños; no reescribas archivos enteros si no hace falta.
- Antes de terminar, comprueba que la web carga sin errores en el servidor local.
- Con cada cambio: sube el número de versión, actualiza las novedades y los tutoriales (y tutorial de todo lo nuevo).
- Haz commit cuando algo funcione, con un mensaje en español que diga qué cambió.
- La Guía de actividades se descarga siempre desde jw.org; no guardar copias propias. No conectar con Google Drive.

## Reglas de la congregación (valores por defecto, configurables)

La app la pueden usar varias congregaciones. Se entra con código de acceso / invitación; el responsable (admin) es el
único que da permisos y elimina usuarios, y puede cambiar el código de invitación.

### Idiomas
- Castellano y valenciano, con cambio de idioma en la app. Plantillas S-89 en los dos idiomas.
- En valenciano, el programa usa el diseño de la Guía.

### Partes de la reunión: quién puede hacer qué
- Presidente y consejero de sala auxiliar: solo ancianos.
- Necesidades de la congregación: solo ancianos.
- Oración: ancianos, siervos o hermanos bautizados.
- Estudio bíblico: lo dirigen ancianos (siervos solo si hace falta). Lector: solo bautizados.
- Estudiantes: ancianos solo «¿Qué dirías?»; siervos discurso y «¿Qué dirías?»;
  el resto de hermanos, discurso (no «¿Qué dirías?»).
- Lectura de La Atalaya: siervos y ancianos (que salgan más siervos que ancianos).
  El lector no debe tener otra parte ni servicio esa semana.

### Reparto equilibrado
- Prioridad: 1.º quien lleva más tiempo sin ninguna parte (incluido de ayudante),
  2.º quien lleva más tiempo sin esa misma asignación.
- Espaciar asignaciones de estudiantes (si tuvo en enero, mejor a finales de febrero o marzo).
- Quien hizo de más un mes no repite el siguiente; los ancianos pueden repetir más.
- Avisos de repetición solo si es dentro del mismo mes.
- Evitar a quien participó la semana anterior (salvo que no haya nadie más).
- La siguiente asignación de cada uno no debe ser la misma ni con la misma pareja.
- Apartado junto a Hermanos para ajustar cuánto sale cada uno.

### Servicios
- Cubren las reuniones de entre semana y fin de semana, con los mismos servicios en las dos.
- Acomodadores: 2 por reunión (ancianos, siervos o varones bautizados).
- Micros: 2 por reunión. Vídeo/audio: 2 (uno al sonido y otro al vídeo).
- Rueda entre puestos: vídeo/sonido → plataforma → micros → vídeo/sonido.
- Quien está en sonido/vídeo no tiene asignación ese día. Los de micros sí pueden hacer
  Tesoros, Perlas y Lectura (los micros solo se usan en Perlas, «¿Qué dirías?»,
  algún apartado de Vida cristiana y el Estudio).
- Limpieza: 2 grupos por semana, por turnos.
- Usar los nombres de los hermanos tal como están guardados.

### Semanas especiales
- Visita del superintendente de circuito: la reunión de entre semana cambia al martes;
  reservar 2 territorios para él y su esposa (de los que menos se hacen, lejanos y grandes).
- Semanas de asamblea (circuito o regional): no hay asignaciones.

### Territorios
- Estados: Entregado, Devuelto, Renovado. Registro S-13 editable en Atril y descargable.
- Aviso para WhatsApp: nombre del hermano, número de territorio, fecha (dd-mm-aa) y estado.
- Entregar primero los que llevan más tiempo sin hacerse; poder ordenar por tamaño.
- Editar, renumerar y añadir territorios; ocultar los de otra congregación (salen en el S-13).
- Mapas visibles solo para el responsable y quien lleve territorios.
- Las etiquetas las define la app, no los usuarios. Poder deshacer cambios.

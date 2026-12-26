// Guarda la app en el dispositivo para que abra al momento (y sin conexión) y avisa cuando hay versión nueva.
const VERSION = "1.0.201";
const CACHE = "asignaciones-" + VERSION;
const ARCHIVOS = [
  "js/servicios/servicios-base.js", "js/servicios/servicios-ajustes.js", "js/servicios/servicios-pdf.js",
  "js/territorios/territorios-base.js", "js/territorios/territorios-mapas.js", "js/territorios/territorios-s13.js",
  "js/comun/texto-fechas.js", "js/comun/modelo.js", "js/comun/hermanos-reglas.js", "js/comun/nombres.js",
  "js/comun/guia.js", "js/comun/guia-info.js", "js/comun/iconos-reunion.js", "js/comun/horario.js", "js/comun/en-hora.js", "js/comun/canciones.js", "js/comun/canciones-lista.js", "js/reunion/canciones-jw.js", "js/reunion/horas-partes.js", "js/reunion/ventana-pdf.js", "js/reunion/trata.js", "js/comun/reparto.js", "js/comun/asignaciones.js", "js/comun/planificacion.js", "js/comun/avisos-logica.js",
  "js/comun/reglas-servicios.js", "js/comun/reparto-reunion.js",
  "js/datos/nube-cripto.js", "js/datos/contrasena.js", "js/predicacion/modelo.js", "js/predicacion/ppoc.js", "js/predicacion/ppoc-logica.js", "js/predicacion/territorio-salida.js", "js/territorios/salidas-terr.js", "js/ppoc.js", "js/datos/nube-horas.js", "js/horas/horas-logica.js", "js/horas/piezas.js", "js/horas/mis-datos.js", "js/horas/mis-horas.js", "js/horas/horas-congregacion.js", "js/ppoc-logica.js",
  // Módulos organizados por función; las rutas antiguas siguen disponibles.
  "js/aplicacion/atajos.js", "js/aplicacion/buscar.js", "js/aplicacion/calendario.js", "js/aplicacion/ejemplo.js", "js/aplicacion/eventos.js",
  "js/aplicacion/agenda.js", "js/aplicacion/inicio.js", "js/aplicacion/lo-mio.js", "js/aplicacion/mas.js", "js/aplicacion/perfil.js", "js/aplicacion/preparar.js", "js/aplicacion/tema.js",
  "js/aplicacion/bienvenida.js", "js/aplicacion/textos-legales.js", "js/aplicacion/muestra.js", "js/aplicacion/tutorial.js", "js/aplicacion/yo.js", "js/comun/comprobar.js", "js/comun/editor-plantilla.js", "js/comun/leer-archivo.js",
  "js/comun/logica.js", "js/comun/ocr.js", "js/comun/pdfs.js", "js/comun/plantillas.js", "js/comun/plantillas-columnas.js", "js/comun/tablas.js", "js/comun/elegir-cong.js", "js/comun/congregaciones-lista.js", "js/comun/catalogo-cong.js",
  "js/comun/lateral.js", "js/comun/ui.js", "js/datos/admin.js", "js/datos/avisos.js", "js/datos/enlinea.js", "js/datos/nube-fusion.js", "js/datos/nube-trozos.js",
  "js/datos/nube.js", "js/datos/papelera.js", "js/datos/pin-hash.js", "js/datos/pin.js", "js/datos/store.js",
  "js/discursos/discursos-datos.js", "js/discursos/jw-hub.js", "js/discursos/mapa-congregaciones.js", "js/discursos/discursos.js", "js/discursos/congregaciones.js", "js/discursos/invitar.js", "js/discursos/salidas.js", "js/hermanos/equilibrio.js", "js/hermanos/estadisticas.js", "js/hermanos/hermanos.js", "js/hermanos/permisos-hermanos.js", "js/hermanos/grupos.js", "js/comun/grupos-logica.js",
  "js/hermanos/revisar-datos.js", "js/hermanos/cambiar-nombre.js", "js/idiomas/i18n.js", "js/idiomas/va.js", "js/reunion/asistencia.js", "js/reunion/coordinacion.js", "js/reunion/superintendente.js",
  "js/reunion/coordinar.js", "js/reunion/hecho.js", "js/reunion/hojitas.js", "js/reunion/modo-reunion.js", "js/reunion/semana-movil.js", "js/reunion/ver-reunion.js", "js/reunion/pagina-modo.js", "js/reunion/recordatorios.js",
  "js/reunion/reparto.js", "js/reunion/reunion.js", "js/reunion/finde.js", "js/comun/finde.js", "js/reunion/reunion-lateral.js", "js/reunion/semanas.js", "js/reunion/sustituciones.js", "js/servicios/reparto-servicios.js",
  "js/servicios/servicios.js", "js/servicios/turnos-servicios.js", "js/territorios/editor-mapa.js", "js/territorios/mapas.js", "js/territorios/s13-cambios.js", "js/territorios/s13word.js",
  "js/territorios/terr-deshacer.js", "js/territorios/terr-plano.js", "js/territorios/terr-zona.js", "js/territorios/terr.js", "js/territorios/territorios.js",
  "js/territorios/zona-imagen.js",
  "./", "index.html", "manifest.webmanifest", "css/app.css", "css/movil.css", "css/tableta.css",
  "js/app.js", "js/config.js", "js/i18n.js", "js/va.js", "js/ui.js", "js/store.js", "js/logica.js", "js/pdfs.js",
  "js/reunion.js", "js/tutorial.js", "js/ejemplo.js", "js/hecho.js", "js/servicios.js", "js/semanas.js", "js/eventos.js", "js/tema.js", "js/recordatorios.js", "js/hojitas.js", "js/hermanos.js", "js/mas.js", "js/ocr.js", "js/inicio.js", "js/buscar.js", "js/modo-reunion.js", "js/coordinacion.js", "js/estadisticas.js", "js/discursos.js", "js/discursos-datos.js", "js/tablas.js", "js/leer-archivo.js", "js/asistencia.js", "js/revisar-datos.js", "js/papelera.js", "js/pin.js", "js/preparar.js", "js/calendario.js", "js/avisos.js", "js/reparto.js", "js/coordinar.js", "js/atajos.js", "js/yo.js", "js/perfil.js", "js/plantillas.js", "js/editor-plantilla.js",
  "js/terr-plano.js", "js/terr-zona.js", "js/zona-imagen.js", "js/sustituciones.js", "js/comprobar.js", "js/equilibrio.js", "js/terr.js", "js/mapas.js", "js/territorios.js", "js/editor-mapa.js", "js/s13word.js", "js/terr-deshacer.js", "js/pin-hash.js", "js/nube-fusion.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "vendor/qrcode.js", "vendor/jsQR.js", "js/nube.js", "js/enlinea.js", "js/admin.js", "vendor/supabase.mjs",
  "js/turnos-servicios.js", "js/reparto-servicios.js", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs", "vendor/pdf-lib.min.js", "vendor/fontkit.umd.min.js",
  "fuentes/AsignacionesSans-Regular.ttf", "fuentes/AsignacionesSans-Semibold.ttf", "fuentes/AsignacionesSans-Bold.ttf",
  "plantillas/S-89-S.pdf", "plantillas/S-89-VLC.pdf",
  "iconos/icono.svg", "iconos/icono-32.png", "iconos/icono-180.png", "iconos/icono-192.png", "iconos/icono-512.png", "iconos/icono-maskable-512.png",
];
const trabajador = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
trabajador.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" })))));
});
trabajador.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("asignaciones-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => trabajador.clients.claim()));
});
trabajador.addEventListener("message", (e) => { if (e.data === "actualizar") trabajador.skipWaiting();
  if (e.data === "avisar-version") e.waitUntil(avisarVersion(false).catch(() => {}));      // Atril abierta pero sin estar a la vista
});
trabajador.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
// 1.0.81 avisos: Atril deja apuntados en «atril-avisos» los de los próximos días; aquí se enseñan cuando llega su fecha.
async function avisosDeHoy() {
  const c = await caches.open("atril-avisos");
  const r = await c.match("avisos.json");
  if (!r) return;
  /** @type {{ avisos?: Array<{ fecha: string, titulo: string, texto: string }> }} */
  const d = await r.json();
  const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const toca = (d.avisos || []).filter((x) => x.fecha <= hoy);
  if (!toca.length) return;
  for (const x of toca) await trabajador.registration.showNotification(x.titulo, { body: x.texto, tag: "atril-" + x.fecha + x.titulo, icon: "iconos/icono-192.png", data: { url: "./#inicio" } });
  d.avisos = (d.avisos || []).filter((x) => x.fecha > hoy);
  await c.put("avisos.json", new Response(JSON.stringify(d), { headers: { "Content-Type": "application/json" } }));
}
// 1.0.193 versión nueva: el aviso llega vacío del servidor (nube/version-nueva.ts) y el texto se pone aquí.
const numero = (/** @type {string} */ v) => v.split(".").map(Number).reduce((a, n) => a * 1000 + n, 0);
async function versionPublicada() {
  try { return (await (await fetch("js/config.js?t=" + Date.now(), { cache: "no-store", signal: AbortSignal.timeout(4000) })).text()).match(/VERSION = "([\d.]+)"/)?.[1] || ""; } catch { return ""; }
}
/** Con «siempre» (ha llegado del servidor) el navegador obliga a enseñar algo; si no, solo si hay versión nueva y no se ha dicho ya. */
async function avisarVersion(/** @type {boolean} */ siempre) {
  const c = await caches.open("atril-avisos");
  const r = await c.match("version.json");
  const d = r ? await r.json() : {};
  const p = siempre ? await c.match("prueba.json") : undefined;
  if (p) {                                            // «Mandarme un aviso de prueba»
    const { cuando, titulo, texto } = await p.json();
    await c.delete("prueba.json");
    if (Date.now() - cuando < 120000) return trabajador.registration.showNotification(titulo, { body: texto, tag: "atril-prueba", icon: "iconos/icono-192.png", badge: "iconos/icono-192.png", data: { url: "./#inicio" } });
  }
  const v = await versionPublicada();
  const nueva = !!v && numero(v) > numero(VERSION);
  if (!siempre && (!d.activo || !nueva || d.avisada === v)) return;
  const alDia = !!v && !nueva;
  await trabajador.registration.showNotification(alDia ? d.ya || "Atril se ha actualizado" : d.hay || "Hay una versión nueva de Atril", {
    body: alDia ? (d.tienes || "Ya tienes la versión {v}.").replace("{v}", VERSION) : v ? (d.abre || "Ábrela para tener la {v}.").replace("{v}", v) : "",
    tag: "atril-version-" + (v || Date.now()), icon: "iconos/icono-192.png", badge: "iconos/icono-192.png", data: { url: "./#inicio" } });
  if (nueva) {
    if (r) await c.put("version.json", new Response(JSON.stringify({ ...d, avisada: v }), { headers: { "Content-Type": "application/json" } })).catch(() => {});
    await trabajador.registration.update().catch(() => {});       // se va descargando, y al abrir ya está
  }
}
/** 1.0.201 Llega un aviso del servidor: pase lo que pase se enseña algo (si no, el iPhone acaba quitando el permiso) y se apunta
 *  cuándo, para verlo en «Más › Avisos en este dispositivo». */
async function avisoDelServidor() {
  try { await avisarVersion(true); }
  catch { await trabajador.registration.showNotification("Hay una versión nueva de Atril", { tag: "atril-version-" + Date.now(), icon: "iconos/icono-192.png", data: { url: "./#inicio" } }); }
  const c = await caches.open("atril-avisos");
  await c.put("recibido.json", new Response(JSON.stringify({ cuando: Date.now() }), { headers: { "Content-Type": "application/json" } }));
}
trabajador.addEventListener("push", (e) => e.waitUntil(avisoDelServidor().catch(() => {})));
trabajador.addEventListener("periodicsync", (evento) => {
  const e = /** @type {ExtendableEvent & { tag: string }} */ (evento);
  if (e.tag === "atril-avisos") e.waitUntil(Promise.all([avisosDeHoy(), avisarVersion(false)]));
});
trabajador.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(trabajador.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(trabajador.registration.scope));
    return c ? c.focus() : trabajador.clients.openWindow((e.notification.data && e.notification.data.url) || "./");
  }));
});

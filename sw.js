// Guarda la app en el dispositivo para que abra al momento (y sin conexión) y avisa cuando hay versión nueva.
const VERSION = "1.0.105";
const CACHE = "asignaciones-" + VERSION;
const ARCHIVOS = [
  "./", "index.html", "manifest.webmanifest", "css/app.css",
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
trabajador.addEventListener("message", (e) => { if (e.data === "actualizar") trabajador.skipWaiting(); });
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
trabajador.addEventListener("periodicsync", (evento) => {
  const e = /** @type {ExtendableEvent & { tag: string }} */ (evento);
  if (e.tag === "atril-avisos") e.waitUntil(avisosDeHoy());
});
trabajador.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(trabajador.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(trabajador.registration.scope));
    return c ? c.focus() : trabajador.clients.openWindow((e.notification.data && e.notification.data.url) || "./");
  }));
});

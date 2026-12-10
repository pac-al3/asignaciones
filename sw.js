// Guarda la app en el dispositivo para que abra al momento (y sin conexión) y avisa cuando hay versión nueva.
const VERSION = "1.0.78";
const CACHE = "asignaciones-" + VERSION;
const ARCHIVOS = [
  "./", "index.html", "manifest.webmanifest", "css/app.css",
  "js/app.js", "js/config.js", "js/i18n.js", "js/va.js", "js/ui.js", "js/store.js", "js/logica.js", "js/pdfs.js",
  "js/reunion.js", "js/tutorial.js", "js/ejemplo.js", "js/hecho.js", "js/servicios.js", "js/semanas.js", "js/eventos.js", "js/tema.js", "js/recordatorios.js", "js/hojitas.js", "js/hermanos.js", "js/mas.js", "js/ocr.js", "js/inicio.js", "js/buscar.js", "js/modo-reunion.js", "js/coordinacion.js", "js/asistencia.js", "js/yo.js", "js/perfil.js", "js/plantillas.js", "js/editor-plantilla.js",
  "js/terr-plano.js", "js/terr-zona.js", "js/zona-imagen.js", "js/sustituciones.js", "js/comprobar.js", "js/equilibrio.js", "js/terr.js", "js/mapas.js", "js/territorios.js", "js/editor-mapa.js", "js/s13word.js", "js/terr-deshacer.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "vendor/qrcode.js", "vendor/jsQR.js", "js/nube.js", "js/enlinea.js", "vendor/supabase.mjs",
  "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs", "vendor/pdf-lib.min.js", "vendor/fontkit.umd.min.js",
  "fuentes/AsignacionesSans-Regular.ttf", "fuentes/AsignacionesSans-Semibold.ttf", "fuentes/AsignacionesSans-Bold.ttf",
  "plantillas/S-89-S.pdf", "plantillas/S-89-VLC.pdf",
  "iconos/icono.svg", "iconos/icono-32.png", "iconos/icono-180.png", "iconos/icono-192.png", "iconos/icono-512.png", "iconos/icono-maskable-512.png",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("asignaciones-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "actualizar") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});

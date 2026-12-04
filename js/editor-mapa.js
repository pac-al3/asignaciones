// Hacer el mapa de un territorio en la propia app (en lugar de My Maps + captura + plantilla + coordenadas + QR):
// se dibuja la zona sobre el mapa, se pone el punto, y sale la tarjeta con el diseño de siempre (mapa, QR que abre
// Google Maps en ese punto, número y franja azul). Lo dibujado se guarda para poder rehacerla cuando haga falta.
import * as S from "./store.js";
import * as T from "./terr.js";
import * as Mapas from "./mapas.js";
import { t } from "./i18n.js";
import { el, esc, ico, $, $$, dialogo, toast, descargar, compartir, cargando, esMovil } from "./ui.js";

const base = new URL("../", import.meta.url).href;
const D = () => S.datos.territorios;

// la tarjeta: las mismas proporciones que la plantilla de siempre
export const TARJETA = { w: 735, h: 1160, mapa: 1062, azul: "rgb(76,110,169)", rosa: "rgba(229,94,86,0.52)", borde: "rgba(200,60,55,0.9)" };
const CAPAS = {
  calles: { url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", sub: "abcd", max: 20, atrib: "© OpenStreetMap · © CARTO" },
  satelite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", sub: "", max: 19, atrib: "© Esri" },
};

function cargarScript(src) {
  return new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => mal(new Error("no se ha podido cargar " + src));
    document.head.appendChild(s);
  });
}
async function leaflet() {
  if (!document.querySelector("link[data-leaflet]")) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = base + "vendor/leaflet/leaflet.css"; l.dataset.leaflet = "1";
    document.head.appendChild(l);
  }
  if (!window.L || !window.L.map) await cargarScript(base + "vendor/leaflet/leaflet.js");
  return window.L;
}
async function libQr() {
  if (!window.qrcode) await cargarScript(base + "vendor/qrcode.js");
  return window.qrcode;
}
const urlTesela = (capa, z, x, y) => CAPAS[capa].url.replace("{s}", CAPAS[capa].sub ? CAPAS[capa].sub[(x + y) % CAPAS[capa].sub.length] : "")
  .replace("{z}", z).replace("{x}", x).replace("{y}", y).replace("{r}", "@2x");
function cargarImg(url) {
  return new Promise((ok) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = url;
  });
}

// ---------------------------------------------------------------- dibujar la tarjeta
/** Dibuja la tarjeta de un territorio. vista: {centro:[lat,lng], zoom, ancho, alto} (lo que se ve en el editor). */
export async function dibujarTarjeta({ numero, zona = [], punto = null, conPunto = false, nombre = "", capa = "calles", vista }) {
  const Lf = await leaflet();
  const qr = await libQr();
  const c = document.createElement("canvas");
  c.width = TARJETA.w; c.height = TARJETA.h;
  const g = c.getContext("2d");
  g.fillStyle = "#efe9e1"; g.fillRect(0, 0, c.width, c.height);
  // 1. el mapa: lo mismo que se ve en el editor, a más resolución
  const escala = TARJETA.w / vista.ancho;
  const dz = Math.max(0, Math.min(2, Math.round(Math.log2(escala))));
  const z = Math.min(CAPAS[capa].max, vista.zoom + dz);
  const k = escala / Math.pow(2, z - vista.zoom);                  // píxeles de la tarjeta por píxel del zoom z
  const centro = Lf.CRS.EPSG3857.latLngToPoint(Lf.latLng(vista.centro), z);
  const ox = centro.x - TARJETA.w / k / 2, oy = centro.y - TARJETA.mapa / k / 2;
  const tx0 = Math.floor(ox / 256), ty0 = Math.floor(oy / 256), tx1 = Math.floor((ox + TARJETA.w / k) / 256), ty1 = Math.floor((oy + TARJETA.mapa / k) / 256);
  const n = Math.pow(2, z);
  const teselas = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (ty < 0 || ty >= n) continue;
    teselas.push(cargarImg(urlTesela(capa, z, ((tx % n) + n) % n, ty)).then((img) => ({ img, tx, ty })));
  }
  g.save();
  g.beginPath(); g.rect(0, 0, TARJETA.w, TARJETA.mapa); g.clip();
  let faltan = 0;
  for (const { img, tx, ty } of await Promise.all(teselas)) {
    if (!img) { faltan++; continue; }
    g.drawImage(img, (tx * 256 - ox) * k, (ty * 256 - oy) * k, 256 * k + 0.5, 256 * k + 0.5);
  }
  const aPx = (p) => { const q = Lf.CRS.EPSG3857.latLngToPoint(Lf.latLng(p), z); return [(q.x - ox) * k, (q.y - oy) * k]; };
  // 2. la zona
  if (zona.length >= 3) {
    g.beginPath();
    zona.forEach((p, i) => { const [x, y] = aPx(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.closePath();
    g.fillStyle = TARJETA.rosa; g.fill();
    g.lineWidth = 2.5; g.strokeStyle = TARJETA.borde; g.stroke();
  }
  // 3. el punto (si se quiere ver)
  if (conPunto && punto) {
    const [x, y] = aPx(punto);
    g.fillStyle = "#1a73e8"; g.strokeStyle = "#fff"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 6, y - 14, x - 18, y - 22, x - 18, y - 36); g.arc(x, y - 36, 18, Math.PI, 0); g.bezierCurveTo(x + 18, y - 22, x + 6, y - 14, x, y); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y - 36, 6.5, 0, 2 * Math.PI); g.fill();
  }
  // créditos del mapa (los pide quien lo da)
  g.font = "11px sans-serif"; g.fillStyle = "rgba(60,60,60,.85)";
  g.fillText(CAPAS[capa].atrib, 8, TARJETA.mapa - 6);
  g.restore();
  // 4. el QR (abre Google Maps en el punto)
  const enlace = T.enlaceMaps(punto || T.centroDe(zona));
  if (enlace) {
    const q = qr(0, "M"); q.addData(enlace); q.make();
    const m = q.getModuleCount(), lado = 112, celda = lado / m, bx = 92, by = 888, margen = 8;
    g.fillStyle = "#fff"; g.fillRect(bx - margen, by - margen, lado + 2 * margen, lado + 2 * margen);
    g.fillStyle = "#000";
    for (let r = 0; r < m; r++) for (let cc = 0; cc < m; cc++) if (q.isDark(r, cc)) g.fillRect(bx + cc * celda, by + r * celda, Math.ceil(celda), Math.ceil(celda));
  }
  // 5. el número
  g.fillStyle = "#fff"; g.fillRect(560, 900, 115, 96);
  g.lineWidth = 2; g.strokeStyle = "#111"; g.strokeRect(560, 900, 115, 96);
  g.fillStyle = "#111"; g.font = "bold 38px Arial, Helvetica, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(T.numTxt(numero), 617.5, 949);
  // 6. la franja azul (con el nombre de la zona, si tiene)
  g.fillStyle = TARJETA.azul; g.fillRect(0, TARJETA.mapa, TARJETA.w, TARJETA.h - TARJETA.mapa);
  if (nombre) { g.fillStyle = "#fff"; g.font = "600 30px Arial, Helvetica, sans-serif"; g.fillText(nombre.slice(0, 40), TARJETA.w / 2, (TARJETA.mapa + TARJETA.h) / 2); }
  g.textAlign = "start"; g.textBaseline = "alphabetic";
  const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
  return { blob, faltan };
}

// ---------------------------------------------------------------- el editor
/** Abre el editor del mapa de un territorio. Al guardar, la tarjeta pasa a ser su mapa. */
export async function editorMapa(numero, { alGuardar = () => {} } = {}) {
  const fin = cargando(t("Preparando el mapa…"));
  let Lf;
  try { Lf = await leaflet(); await libQr(); } catch (e) { fin(); toast(t("Sin conexión: el editor de mapas necesita internet."), { error: true }); return; }
  fin();
  const x = T.territorio(D(), numero);
  let zona = (x.zona || []).map((p) => [...p]);
  let punto = x.punto ? [...x.punto] : null;
  let modo = zona.length ? "" : "zona";
  let capa = S.datos.cfg.terr_capa || "calles";
  const cuerpo = el(`<div class="editor-mapa">
    <div class="em-herr">
      <form class="em-buscar"><input type="search" placeholder="${esc(t("Buscar una calle o un sitio"))}"><button class="btn peq">${ico("buscar")}<span>${esc(t("Buscar"))}</span></button></form>
      <div class="em-botones">
        <button class="btn peq" data-m="zona">${ico("mapa")}<span>${esc(t("Dibujar la zona"))}</span></button>
        <button class="btn peq" data-m="punto">${ico("persona")}<span>${esc(t("Poner el punto"))}</span></button>
        <button class="btn peq" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Quitar el último"))}</span></button>
        <button class="btn peq enlace peligro" data-a="borrar">${ico("papelera")}<span>${esc(t("Borrar la zona"))}</span></button>
        <button class="btn peq" data-a="capa">${ico("ojo")}<span></span></button>
      </div>
      <p class="em-ayuda suave peq"></p>
    </div>
    <div class="em-marco"><div class="em-mapa"></div><div class="em-numero">${T.numTxt(numero)}</div><div class="em-azul"></div></div>
    <div class="em-pie">
      <label class="campo"><span>${esc(t("O pega aquí las coordenadas o el enlace de Google Maps del punto"))}</span><input data-c="coord" placeholder="39.4699, -0.3763"></label>
      <label class="check"><input type="checkbox" data-c="conpunto" ${x.con_punto ? "checked" : ""}> ${esc(t("Que se vea el punto en el mapa"))}</label>
    </div></div>`);
  const ayuda = $(".em-ayuda", cuerpo);
  const centroIni = zona.length ? T.centroDe(zona) : punto || S.datos.cfg.terr_centro || [39.4699, -0.3763];
  let mapa, capaTeselas, poli, marcas = [], pin = null;
  const icono = (clase) => Lf.divIcon({ className: clase, iconSize: clase === "em-pin" ? [26, 34] : [16, 16], iconAnchor: clase === "em-pin" ? [13, 34] : [8, 8] });
  function ponerCapa() {
    if (capaTeselas) mapa.removeLayer(capaTeselas);
    const cfg = CAPAS[capa];
    capaTeselas = Lf.tileLayer(cfg.url, { subdomains: cfg.sub || "abc", maxZoom: cfg.max, r: "@2x", crossOrigin: true, attribution: cfg.atrib }).addTo(mapa);
    $("[data-a=capa] span", cuerpo).textContent = capa === "calles" ? t("Ver satélite") : t("Ver calles");
  }
  function pintar() {
    if (poli) mapa.removeLayer(poli);
    marcas.forEach((m) => mapa.removeLayer(m)); marcas = [];
    if (zona.length >= 2) poli = Lf.polygon(zona, { color: TARJETA.borde, weight: 2, fillColor: "#e55e56", fillOpacity: 0.45 }).addTo(mapa);
    zona.forEach((p, i) => {
      const m = Lf.marker(p, { draggable: true, icon: icono("em-vertice") }).addTo(mapa);
      m.on("drag", (e) => { zona[i] = [e.latlng.lat, e.latlng.lng]; if (poli) poli.setLatLngs(zona); });
      m.on("dragend", pintar);
      marcas.push(m);
    });
    const p = punto || T.centroDe(zona);
    if (pin) { mapa.removeLayer(pin); pin = null; }
    if (p) {
      pin = Lf.marker(p, { draggable: true, icon: icono("em-pin") }).addTo(mapa);
      pin.on("dragend", (e) => { punto = [e.latlng.lat, e.latlng.lng]; pintar(); });
    }
    $$("[data-m]", cuerpo).forEach((b) => b.classList.toggle("activa", b.dataset.m === modo));
    ayuda.textContent = modo === "zona" ? t("Toca en el mapa cada esquina de la zona, en orden. Puedes arrastrar los puntos para ajustarla.")
      : modo === "punto" ? t("Toca en el mapa donde quieras el punto: el QR abrirá Google Maps justo ahí.")
      : t("Mueve y acerca el mapa: la tarjeta sale tal cual se ve en el recuadro.");
  }
  $$("[data-m]", cuerpo).forEach((b) => (b.onclick = () => { modo = modo === b.dataset.m ? "" : b.dataset.m; pintar(); }));
  $("[data-a=deshacer]", cuerpo).onclick = () => { if (zona.length) { zona.pop(); pintar(); } };
  $("[data-a=borrar]", cuerpo).onclick = () => { zona = []; modo = "zona"; pintar(); };
  $("[data-a=capa]", cuerpo).onclick = () => { capa = capa === "calles" ? "satelite" : "calles"; S.datos.cfg.terr_capa = capa; S.guardar("cfg"); ponerCapa(); };
  $("[data-c=coord]", cuerpo).onchange = (e) => {
    const p = T.puntoDeTexto(e.target.value);
    if (!p) { toast(t("No entiendo esas coordenadas.")); return; }
    punto = p; mapa.setView(p, Math.max(mapa.getZoom(), 17)); pintar();
  };
  $(".em-buscar", cuerpo).onsubmit = async (e) => {
    e.preventDefault();
    const q = $(".em-buscar input", cuerpo).value.trim();
    if (!q) return;
    const p = T.puntoDeTexto(q);
    if (p) { mapa.setView(p, 18); return; }
    try {
      const c = mapa.getCenter();
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=es&q=${encodeURIComponent(q)}&viewbox=${c.lng - 0.3},${c.lat + 0.3},${c.lng + 0.3},${c.lat - 0.3}`);
      const [hit] = await r.json();
      if (!hit) { toast(t("No lo encuentro. Prueba con la calle y el pueblo.")); return; }
      mapa.setView([Number(hit.lat), Number(hit.lon)], 18);
    } catch { toast(t("Sin conexión: el editor de mapas necesita internet."), { error: true }); }
  };
  const guardarDibujo = () => {
    x.zona = zona.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6));
    const p = punto || T.centroDe(zona);
    if (p) x.punto = p.map((v) => Math.round(v * 1e6) / 1e6); else delete x.punto;
    x.con_punto = $("[data-c=conpunto]", cuerpo).checked;
    const c = mapa.getCenter();
    x.vista = { centro: [Math.round(c.lat * 1e6) / 1e6, Math.round(c.lng * 1e6) / 1e6], zoom: mapa.getZoom() };
    S.datos.cfg.terr_centro = x.vista.centro; S.guardar("cfg");
  };
  const d = dialogo({ titulo: t("Mapa del territorio {n}", { n: T.numTxt(numero) }), cuerpo, ancho: true, clase: "dlg-editor-mapa", pie: [
    { texto: t("Cancelar") },
    { texto: t("Crear la tarjeta"), clase: "acento", icono: "check", accion: async () => {
      if (zona.length < 3) { toast(t("Dibuja primero la zona (al menos 3 puntos).")); return; }
      guardarDibujo();
      const marco = $(".em-mapa", cuerpo).getBoundingClientRect();
      const espera = cargando(t("Creando la tarjeta…"));
      let res;
      try {
        res = await dibujarTarjeta({ numero, zona, punto: punto || T.centroDe(zona), conPunto: x.con_punto, nombre: x.nombre || "", capa,
          vista: { centro: x.vista.centro, zoom: x.vista.zoom, ancho: marco.width, alto: marco.height } });
      } finally { espera(); }
      d.cerrar();
      vistaPrevia(numero, res.blob, res.faltan, alGuardar);
    } },
  ] });
  // el mapa, cuando ya está en pantalla
  setTimeout(() => {
    mapa = Lf.map($(".em-mapa", cuerpo), { zoomControl: true, attributionControl: true, zoomSnap: 1 });
    if (x.vista) mapa.setView(x.vista.centro, x.vista.zoom);
    else if (zona.length >= 3) mapa.fitBounds(zona, { padding: [30, 30] });
    else mapa.setView(centroIni, zona.length || punto ? 18 : 16);
    ponerCapa();
    mapa.on("click", (e) => {
      const p = [e.latlng.lat, e.latlng.lng];
      if (modo === "zona") zona.push(p);
      else if (modo === "punto") { punto = p; modo = zona.length >= 3 ? "" : "zona"; }
      else return;
      pintar();
    });
    pintar();
  }, 60);
}

function vistaPrevia(numero, blob, faltan, alGuardar) {
  const cuerpo = el(`<div class="em-previa"><img alt="">${faltan ? `<p class="suave peq">${esc(t("Algunos trozos del mapa no se han podido cargar. Comprueba la conexión y vuelve a crearla."))}</p>` : ""}</div>`);
  $("img", cuerpo).src = URL.createObjectURL(blob);
  const nombre = `Territorio ${T.numTxt(numero)}.png`;
  dialogo({ titulo: t("Tarjeta del territorio {n}", { n: T.numTxt(numero) }), cuerpo, pie: [
    { texto: t("Volver al mapa"), accion: (d) => { d.cerrar(); editorMapa(numero, { alGuardar }); } },
    { texto: esMovil() ? t("Compartir") : t("Descargar"), icono: esMovil() ? "compartir" : "descargar", accion: () => (esMovil() ? compartir(blob, nombre, "image/png") : descargar(blob, nombre, "image/png")) },
    { texto: t("Usar como su mapa"), clase: "acento", icono: "check", accion: async (d) => {
      await guardarComoMapa(numero, blob);
      d.cerrar(); toast(t("Mapa del territorio {n} guardado.", { n: T.numTxt(numero) })); alGuardar();
    } },
  ] });
}
/** Guarda una imagen como el mapa propio de un territorio (borra el anterior propio, si lo había). */
export async function guardarComoMapa(numero, blob) {
  const antes = T.mapaDe(D(), numero);
  const nombre = `territorio-${numero}-${Date.now().toString(36)}.png`;
  await Mapas.guardar(nombre, blob);
  T.ponerMapaPropio(D(), numero, nombre);
  if (antes && antes.startsWith("territorio-") && antes !== nombre) { delete D().mapas[antes]; Mapas.borrar(antes).catch(() => {}); }
  S.guardar("territorios");
}

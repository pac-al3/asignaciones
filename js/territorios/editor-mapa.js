// Hacer el mapa de un territorio en la propia app (en lugar de My Maps + captura + plantilla + coordenadas + QR):
// se dibuja la zona sobre el mapa, se pone el punto, y sale la tarjeta con el diseño de siempre (mapa, QR que abre
// Google Maps en ese punto, número y franja azul). Lo dibujado se guarda para poder rehacerla cuando haga falta.
import * as S from "../datos/store.js";
import * as T from "./terr.js";
import * as Mapas from "./mapas.js";
import * as Atras from "./terr-deshacer.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, toast, descargar, compartir, cargando, esTactil } from "../comun/ui.js";
const base = new URL("../../", import.meta.url).href;
const D = () => S.datos.territorios;
// la tarjeta: las mismas proporciones que la plantilla de siempre
export const TARJETA = { w: 735, h: 1160, mapa: 1062, azul: "rgb(76,110,169)", rosa: "rgba(229,94,86,0.52)", borde: "rgba(200,60,55,0.9)" };
// Mapas oficiales y al día de España (Instituto Geográfico Nacional): el callejero (con el mismo aire que My Maps) y la
// foto aérea (PNOA). Encima, si se quiere, las fincas del Catastro. Los tres dejan usarse desde la app (CORS).
const IGN = (capa, fmt) => `https://www.ign.es/wmts/${capa}?service=WMTS&request=GetTile&version=1.0.0&layer=${fmt}&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}`;
const ESRI = (s) => `https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/{z}/{y}/{x}`;
const MT = (estilo, ext) => `https://api.maptiler.com/maps/${estilo}/256/{z}/{x}/{y}@2x.${ext}?key={k}`;
const MB = (estilo) => `https://api.mapbox.com/styles/v1/mapbox/${estilo}/tiles/256/{z}/{x}/{y}@2x?access_token={k}`;
// Los proveedores de mapas (los mismos que en Hourglass). Los que tienen «clave» necesitan una cuenta propia, gratuita.
export const CAPAS = {
    osm: { nombre: "OpenStreetMap", urls: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], max: 19, atrib: "© OpenStreetMap" },
    esri_calles: { nombre: "Esri Calles", urls: [ESRI("World_Street_Map")], max: 19, atrib: "© Esri" },
    esri_sat: { nombre: "Esri Imaging (satélite)", urls: [ESRI("World_Imagery")], max: 19, atrib: "© Esri" },
    esri_hibrido: { nombre: "Esri satélite con calles", urls: [ESRI("World_Imagery"), ESRI("Reference/World_Transportation"), ESRI("Reference/World_Boundaries_and_Places")], max: 19, atrib: "© Esri" },
    calles: { nombre: "IGN callejero", urls: [IGN("ign-base", "IGNBaseTodo&format=image/png")], max: 20, atrib: "© IGN España" },
    satelite: { nombre: "IGN foto aérea (PNOA)", urls: [IGN("pnoa-ma", "OI.OrthoimageCoverage&format=image/jpeg")], max: 20, atrib: "PNOA © IGN España" },
    mt_basic: { nombre: "MapTiler Basic", urls: [MT("basic-v2", "png")], max: 20, atrib: "© MapTiler © OpenStreetMap", clave: "maptiler" },
    mt_streets: { nombre: "MapTiler Streets", urls: [MT("streets-v2", "png")], max: 20, atrib: "© MapTiler © OpenStreetMap", clave: "maptiler" },
    mt_osm: { nombre: "MapTiler OpenStreetMap", urls: [MT("openstreetmap", "jpg")], max: 20, atrib: "© MapTiler © OpenStreetMap", clave: "maptiler" },
    mt_sat: { nombre: "MapTiler Satellite", urls: [MT("satellite", "jpg")], max: 20, atrib: "© MapTiler", clave: "maptiler" },
    mt_hibrido: { nombre: "MapTiler Hybrid Satellite", urls: [MT("hybrid", "jpg")], max: 20, atrib: "© MapTiler © OpenStreetMap", clave: "maptiler" },
    mb_calles: { nombre: "MapBox Streets", urls: [MB("streets-v12")], max: 20, atrib: "© Mapbox © OpenStreetMap", clave: "mapbox" },
    mb_hibrido: { nombre: "MapBox Satellite Streets", urls: [MB("satellite-streets-v12")], max: 20, atrib: "© Mapbox © OpenStreetMap", clave: "mapbox" },
    tf_transporte: { nombre: "Thunderforest Transport", urls: ["https://tile.thunderforest.com/transport/{z}/{x}/{y}@2x.png?apikey={k}"], max: 20, atrib: "© Thunderforest © OpenStreetMap", clave: "thunderforest" },
    propio: { nombre: "Personalizado", urls: [], max: 20, atrib: "", propio: true },
};
export const CLAVES = {
    maptiler: { nombre: "MapTiler", donde: "https://cloud.maptiler.com/account/keys/" },
    mapbox: { nombre: "Mapbox", donde: "https://account.mapbox.com/access-tokens/" },
    thunderforest: { nombre: "Thunderforest", donde: "https://manage.thunderforest.com/dashboard" },
};
/** Las direcciones de las teselas de un proveedor, con la clave puesta (o null si le falta). */
export function urlsDe(capa) {
    const c = CAPAS[capa] || CAPAS.osm, cfg = S.datos.cfg;
    if (c.propio) {
        const u = (cfg.terr_mapa_url || "").trim();
        return u ? [u] : null;
    }
    if (c.clave) {
        const k = ((cfg.terr_claves || {})[c.clave] || "").trim();
        return k ? c.urls.map((u) => u.replace("{k}", encodeURIComponent(k))) : null;
    }
    return c.urls;
}
const CATASTRO = "https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx";
/** La imagen de las fincas del Catastro para una tesela (z, x, y). */
function urlCatastro(z, x, y) {
    const o = 20037508.342789244, n = Math.pow(2, z), t = (2 * o) / n;
    const bbox = [x * t - o, o - (y + 1) * t, (x + 1) * t - o, o - y * t].join(",");
    return `${CATASTRO}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=Catastro&STYLES=&SRS=EPSG:3857&BBOX=${bbox}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true`;
}
function cargarScript(src) {
    return new Promise((ok, mal) => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = ok;
        s.onerror = () => mal(new Error("no se ha podido cargar " + src));
        document.head.appendChild(s);
    });
}
export async function leaflet() {
    if (!document.querySelector("link[data-leaflet]")) {
        const l = document.createElement("link");
        l.rel = "stylesheet";
        l.href = base + "vendor/leaflet/leaflet.css";
        l.dataset.leaflet = "1";
        const lista = new Promise((ok) => { l.onload = l.onerror = ok; setTimeout(ok, 4000); });
        document.head.appendChild(l);
        await lista; // sin su estilo, el mapa se descoloca
    }
    if (!window.L || !window.L.map)
        await cargarScript(base + "vendor/leaflet/leaflet.js");
    return window.L;
}
async function libQr() {
    if (!window.qrcode)
        await cargarScript(base + "vendor/qrcode.js");
    return window.qrcode;
}
const urlTesela = (plantilla, z, x, y) => plantilla.replace("{s}", "abc"[(x + y) % 3]).replace("{z}", z).replace("{x}", x).replace("{y}", y).replace("{r}", "@2x");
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
export async function dibujarTarjeta({ numero, zona = [], punto = null, conPunto = false, nombre = "", capa = "osm", fincas = false, vista }) {
    if (!CAPAS[capa])
        capa = "osm";
    const urls = urlsDe(capa) || CAPAS.osm.urls;
    const Lf = await leaflet();
    const qr = await libQr();
    const c = document.createElement("canvas");
    c.width = TARJETA.w;
    c.height = TARJETA.h;
    const g = c.getContext("2d");
    g.fillStyle = "#efe9e1";
    g.fillRect(0, 0, c.width, c.height);
    // 1. el mapa: lo mismo que se ve en el editor, a más resolución
    const escala = TARJETA.w / vista.ancho;
    const dz = Math.max(0, Math.min(2, Math.round(Math.log2(escala))));
    const z = Math.min(CAPAS[capa].max, vista.zoom + dz);
    const k = escala / Math.pow(2, z - vista.zoom); // píxeles de la tarjeta por píxel del zoom z
    const centro = Lf.CRS.EPSG3857.latLngToPoint(Lf.latLng(vista.centro), z);
    const ox = centro.x - TARJETA.w / k / 2, oy = centro.y - TARJETA.mapa / k / 2;
    const tx0 = Math.floor(ox / 256), ty0 = Math.floor(oy / 256), tx1 = Math.floor((ox + TARJETA.w / k) / 256), ty1 = Math.floor((oy + TARJETA.mapa / k) / 256);
    const n = Math.pow(2, z);
    /** @type {Promise<{ img: HTMLImageElement | null, tx: number, ty: number, orden?: number, encima?: boolean }>[]} */
    const teselas = [];
    for (let ty = ty0; ty <= ty1; ty++)
        for (let tx = tx0; tx <= tx1; tx++) {
            if (ty < 0 || ty >= n)
                continue;
            const xx = ((tx % n) + n) % n;
            urls.forEach((u, capaN) => teselas.push(cargarImg(urlTesela(u, z, xx, ty)).then((img) => ({ img, tx, ty, orden: capaN }))));
            if (fincas)
                teselas.push(cargarImg(urlCatastro(z, xx, ty)).then((img) => ({ img, tx, ty, encima: true })));
        }
    g.save();
    g.beginPath();
    g.rect(0, 0, TARJETA.w, TARJETA.mapa);
    g.clip();
    let faltan = 0;
    const todas = await Promise.all(teselas);
    for (const { img, tx, ty } of [...todas.filter((x) => !x.encima).sort((a, b) => a.orden - b.orden), ...todas.filter((x) => x.encima)]) {
        if (!img) {
            faltan++;
            continue;
        }
        g.drawImage(img, (tx * 256 - ox) * k, (ty * 256 - oy) * k, 256 * k + 0.5, 256 * k + 0.5);
    }
    const aPx = (p) => { const q = Lf.CRS.EPSG3857.latLngToPoint(Lf.latLng(p), z); return [(q.x - ox) * k, (q.y - oy) * k]; };
    // 2. la zona
    if (zona.length >= 3) {
        g.beginPath();
        zona.forEach((p, i) => { const [x, y] = aPx(p); if (i)
            g.lineTo(x, y);
        else
            g.moveTo(x, y); });
        g.closePath();
        g.fillStyle = TARJETA.rosa;
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = TARJETA.borde;
        g.stroke();
    }
    // 3. el punto (si se quiere ver)
    if (conPunto && punto) {
        const [x, y] = aPx(punto);
        g.fillStyle = "#1a73e8";
        g.strokeStyle = "#fff";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x - 6, y - 14, x - 18, y - 22, x - 18, y - 36);
        g.arc(x, y - 36, 18, Math.PI, 0);
        g.bezierCurveTo(x + 18, y - 22, x + 6, y - 14, x, y);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(x, y - 36, 6.5, 0, 2 * Math.PI);
        g.fill();
    }
    // créditos del mapa (los pide quien lo da)
    g.font = "11px sans-serif";
    g.fillStyle = "rgba(60,60,60,.85)";
    g.fillText(CAPAS[capa].atrib + (fincas ? " · Catastro" : ""), 8, TARJETA.mapa - 6);
    g.restore();
    // 4. el QR (abre Google Maps en el punto)
    const enlace = T.enlaceMaps(punto || T.centroDe(zona));
    if (enlace) {
        const q = qr(0, "M");
        q.addData(enlace);
        q.make();
        const m = q.getModuleCount(), celda = Math.max(3, Math.floor(130 / m)), lado = celda * m, bx = 70, by = 996 - lado, margen = 8;
        g.fillStyle = "#fff";
        g.fillRect(bx - margen, by - margen, lado + 2 * margen, lado + 2 * margen);
        g.fillStyle = "#000";
        for (let r = 0; r < m; r++)
            for (let cc = 0; cc < m; cc++)
                if (q.isDark(r, cc))
                    g.fillRect(bx + cc * celda, by + r * celda, Math.ceil(celda), Math.ceil(celda));
    }
    // 5. el número
    g.fillStyle = "#fff";
    g.fillRect(560, 900, 115, 96);
    g.lineWidth = 2;
    g.strokeStyle = "#111";
    g.strokeRect(560, 900, 115, 96);
    g.fillStyle = "#111";
    g.font = "bold 38px Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(T.numTxt(numero), 617.5, 949);
    // 6. la franja azul (con el nombre de la zona, si tiene)
    g.fillStyle = TARJETA.azul;
    g.fillRect(0, TARJETA.mapa, TARJETA.w, TARJETA.h - TARJETA.mapa);
    if (nombre) {
        g.fillStyle = "#fff";
        g.font = "600 30px Arial, Helvetica, sans-serif";
        g.fillText(nombre.slice(0, 40), TARJETA.w / 2, (TARJETA.mapa + TARJETA.h) / 2);
    }
    g.textAlign = "start";
    g.textBaseline = "alphabetic";
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    return { blob, faltan };
}
// ---------------------------------------------------------------- el editor
/** Abre el editor del mapa de un territorio. Al guardar, la tarjeta pasa a ser su mapa. */
export async function editorMapa(numero, { alGuardar = () => { } } = {}) {
    const fin = cargando(t("Preparando el mapa…"));
    let Lf;
    try {
        Lf = await leaflet();
        await libQr();
    }
    catch (e) {
        fin();
        toast(t("Sin conexión: el editor de mapas necesita internet."), { error: true });
        return;
    }
    fin();
    const x = T.territorio(D(), numero);
    let zona = (x.zona || []).map((p) => [...p]);
    let punto = x.punto ? [...x.punto] : null;
    let modo = zona.length ? "" : "zona";
    let capa = CAPAS[S.datos.cfg.terr_capa] ? S.datos.cfg.terr_capa : "osm";
    const cuerpo = el(`<div class="editor-mapa">
    <div class="em-herr">
      <form class="em-buscar"><input type="search" placeholder="${esc(t("Buscar una calle o un sitio"))}"><button class="btn peq">${ico("buscar")}<span>${esc(t("Buscar"))}</span></button></form>
      <div class="em-botones">
        <button class="btn peq" data-m="zona">${ico("mapa")}<span>${esc(t("Dibujar la zona"))}</span></button>
        <button class="btn peq" data-m="punto">${ico("persona")}<span>${esc(t("Poner el punto"))}</span></button>
        <button class="btn peq" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Quitar el último"))}</span></button>
        <button class="btn peq enlace peligro" data-a="borrar">${ico("papelera")}<span>${esc(t("Borrar la zona"))}</span></button>
        <label class="campo"><span>${esc(t("Mapa"))}</span><select data-a="capa">${Object.entries(CAPAS).map(([k, c]) => `<option value="${k}">${esc(c.propio ? t("Personalizado") : c.nombre)}${c.clave ? " · " + esc(t("con clave")) : ""}</option>`).join("")}</select></label>
        <button class="btn peq" data-a="fincas">${ico("tabla")}<span>${esc(t("Ver las fincas (Catastro)"))}</span></button>
      </div>
      <p class="em-ayuda suave peq"></p>
    </div>
    <div class="em-marco"><div class="em-mapa"></div><div class="em-qr" title="${esc(t("El QR abre Google Maps en el punto"))}"></div><div class="em-numero">${T.numTxt(numero)}</div><div class="em-azul"></div></div>
    <div class="em-pie">
      <label class="campo"><span>${esc(t("O pega aquí las coordenadas o el enlace de Google Maps del punto"))}</span><input data-c="coord" placeholder="39.4699, -0.3763"></label>
      <label class="check"><input type="checkbox" data-c="conpunto" ${x.con_punto ? "checked" : ""}> ${esc(t("Que se vea el punto en el mapa"))}</label>
      <label class="check"><input type="checkbox" data-c="confincas" ${x.con_fincas ? "checked" : ""}> ${esc(t("Que se vean las fincas en la tarjeta"))}</label>
      <p class="peq em-enlace"></p>
    </div></div>`);
    const ayuda = $(".em-ayuda", cuerpo);
    const centroIni = zona.length ? T.centroDe(zona) : punto || S.datos.cfg.terr_centro || [39.4699, -0.3763];
    let mapa, capaTeselas, capaFincas = null, poli, marcas = [], pin = null;
    const qrLib = await libQr();
    function pintarQr() {
        const p = punto || T.centroDe(zona), caja = $(".em-qr", cuerpo), enl = $(".em-enlace", cuerpo);
        caja.innerHTML = "";
        enl.innerHTML = "";
        if (!p) {
            caja.classList.add("oculto");
            return;
        }
        caja.classList.remove("oculto");
        const url = T.enlaceMaps(p), q = qrLib(0, "M");
        q.addData(url);
        q.make();
        const m = q.getModuleCount(), c = document.createElement("canvas");
        c.width = c.height = m * 4;
        const g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = "#000";
        for (let r = 0; r < m; r++)
            for (let k = 0; k < m; k++)
                if (q.isDark(r, k))
                    g.fillRect(k * 4, r * 4, 4, 4);
        caja.appendChild(c);
        enl.innerHTML = `${esc(t("El QR lleva a:"))} <a href="${url}" target="_blank" rel="noopener">${esc(t("ver en Google Maps"))}</a>`;
    }
    function ponerFincas(si) {
        if (capaFincas) {
            mapa.removeLayer(capaFincas);
            capaFincas = null;
        }
        if (si)
            capaFincas = Lf.tileLayer.wms(CATASTRO, { layers: "Catastro", format: "image/png", transparent: true, crossOrigin: true, maxZoom: 20, attribution: "Catastro" }).addTo(mapa);
        $("[data-a=fincas]", cuerpo).classList.toggle("activa", !!si);
    }
    const icono = (clase) => Lf.divIcon({ className: clase, iconSize: clase === "em-pin" ? [26, 34] : [16, 16], iconAnchor: clase === "em-pin" ? [13, 34] : [8, 8] });
    function ponerCapa() {
        if (capaTeselas)
            capaTeselas.forEach((c) => mapa.removeLayer(c));
        const cfg = CAPAS[capa], urls = urlsDe(capa) || CAPAS.osm.urls;
        capaTeselas = urls.map((u) => Lf.tileLayer(u, { subdomains: "abc", maxZoom: 21, maxNativeZoom: cfg.max, r: "@2x", crossOrigin: true, attribution: cfg.atrib }).addTo(mapa));
        /** @type {ControlFormulario} */ $("[data-a=capa]", cuerpo).value = capa;
    }
    function pintar() {
        if (poli)
            mapa.removeLayer(poli);
        marcas.forEach((m) => mapa.removeLayer(m));
        marcas = [];
        if (zona.length >= 2)
            poli = Lf.polygon(zona, { color: TARJETA.borde, weight: 2, fillColor: "#e55e56", fillOpacity: 0.45 }).addTo(mapa);
        zona.forEach((p, i) => {
            const m = Lf.marker(p, { draggable: true, icon: icono("em-vertice") }).addTo(mapa);
            m.on("drag", (e) => { zona[i] = [e.latlng.lat, e.latlng.lng]; if (poli)
                poli.setLatLngs(zona); });
            m.on("dragend", pintar);
            marcas.push(m);
        });
        const p = punto || T.centroDe(zona);
        if (pin) {
            mapa.removeLayer(pin);
            pin = null;
        }
        if (p) {
            pin = Lf.marker(p, { draggable: true, icon: icono("em-pin") }).addTo(mapa);
            pin.on("dragend", (e) => { punto = [e.latlng.lat, e.latlng.lng]; pintar(); });
        }
        $$("[data-m]", cuerpo).forEach((b) => b.classList.toggle("activa", b.dataset.m === modo));
        pintarQr();
        ayuda.textContent = modo === "zona" ? t("Toca en el mapa cada esquina de la zona, en orden. Puedes arrastrar los puntos para ajustarla.")
            : modo === "punto" ? t("Toca en el mapa donde quieras el punto: el QR abrirá Google Maps justo ahí.")
                : t("Mueve y acerca el mapa: la tarjeta sale tal cual se ve en el recuadro.");
    }
    $$("[data-m]", cuerpo).forEach((b) => (b.onclick = () => { modo = modo === b.dataset.m ? "" : b.dataset.m; pintar(); }));
    $("[data-a=deshacer]", cuerpo).onclick = () => { if (zona.length) {
        zona.pop();
        pintar();
    } };
    $("[data-a=borrar]", cuerpo).onclick = () => { zona = []; modo = "zona"; pintar(); };
    $("[data-a=fincas]", cuerpo).onclick = () => ponerFincas(!capaFincas);
    $("[data-c=confincas]", cuerpo).onchange = (e) => { if ( /** @type {HTMLInputElement} */e.target.checked && !capaFincas)
        ponerFincas(true); };
    $("[data-a=capa]", cuerpo).onchange = async (e) => {
        const nueva = /** @type {ControlFormulario} */ e.target.value;
        if (!urlsDe(nueva) && !(await pedirClave(nueva))) { /** @type {ControlFormulario} */
            e.target.value = capa;
            return;
        }
        capa = nueva;
        S.datos.cfg.terr_capa = capa;
        S.guardar("cfg");
        ponerCapa();
    };
    $("[data-c=coord]", cuerpo).onchange = (e) => {
        const p = T.puntoDeTexto(/** @type {ControlFormulario} */ e.target.value);
        if (!p) {
            toast(t("No entiendo esas coordenadas."));
            return;
        }
        punto = p;
        mapa.setView(p, Math.max(mapa.getZoom(), 17));
        pintar();
    };
    $(".em-buscar", cuerpo).onsubmit = async (e) => {
        e.preventDefault();
        const q = $(".em-buscar input", cuerpo).value.trim();
        if (!q)
            return;
        const p = T.puntoDeTexto(q);
        if (p) {
            mapa.setView(p, 18);
            return;
        }
        try {
            const c = mapa.getCenter();
            const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=es&q=${encodeURIComponent(q)}&viewbox=${c.lng - 0.3},${c.lat + 0.3},${c.lng + 0.3},${c.lat - 0.3}`);
            const [hit] = await r.json();
            if (!hit) {
                toast(t("No lo encuentro. Prueba con la calle y el pueblo."));
                return;
            }
            mapa.setView([Number(hit.lat), Number(hit.lon)], 18);
        }
        catch {
            toast(t("Sin conexión: el editor de mapas necesita internet."), { error: true });
        }
    };
    const guardarDibujo = () => {
        x.zona = zona.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6));
        const p = punto || T.centroDe(zona);
        if (p)
            x.punto = p.map((v) => Math.round(v * 1e6) / 1e6);
        else
            delete x.punto;
        x.con_punto = /** @type {HTMLInputElement} */ $("[data-c=conpunto]", cuerpo).checked;
        x.con_fincas = /** @type {HTMLInputElement} */ $("[data-c=confincas]", cuerpo).checked;
        const c = mapa.getCenter();
        x.vista = { centro: [Math.round(c.lat * 1e6) / 1e6, Math.round(c.lng * 1e6) / 1e6], zoom: mapa.getZoom() };
        S.datos.cfg.terr_centro = x.vista.centro;
        S.guardar("cfg");
    };
    const d = dialogo({ titulo: t("Mapa del territorio {n}", { n: T.numTxt(numero) }), cuerpo, ancho: true, clase: "dlg-editor-mapa", pie: [
            { texto: t("Cancelar") },
            { texto: t("Crear la tarjeta"), clase: "acento", icono: "check", accion: async () => {
                    if (zona.length < 3) {
                        toast(t("Dibuja primero la zona (al menos 3 puntos)."));
                        return;
                    }
                    guardarDibujo();
                    const marco = $(".em-mapa", cuerpo).getBoundingClientRect();
                    const espera = cargando(t("Creando la tarjeta…"));
                    let res;
                    try {
                        res = await dibujarTarjeta({ numero, zona, punto: punto || T.centroDe(zona), conPunto: x.con_punto, fincas: x.con_fincas, nombre: x.nombre || "", capa,
                            vista: { centro: x.vista.centro, zoom: x.vista.zoom, ancho: marco.width, alto: marco.height } });
                    }
                    finally {
                        espera();
                    }
                    d.cerrar();
                    vistaPrevia(numero, res.blob, res.faltan, alGuardar);
                } },
        ] });
    // el mapa, cuando ya está en pantalla
    setTimeout(() => {
        mapa = Lf.map($(".em-mapa", cuerpo), { zoomControl: true, attributionControl: true, zoomSnap: 1 });
        if (x.vista)
            mapa.setView(x.vista.centro, x.vista.zoom);
        else if (zona.length >= 3)
            mapa.fitBounds(zona, { padding: [30, 30] });
        else
            mapa.setView(centroIni, zona.length || punto ? 18 : 16);
        ponerCapa();
        if (x.con_fincas)
            ponerFincas(true);
        mapa.on("click", (e) => {
            const p = [e.latlng.lat, e.latlng.lng];
            if (modo === "zona")
                zona.push(p);
            else if (modo === "punto") {
                punto = p;
                modo = zona.length >= 3 ? "" : "zona";
            }
            else
                return;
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
            { texto: esTactil() ? t("Compartir") : t("Descargar"), icono: esTactil() ? "compartir" : "descargar", accion: () => (esTactil() ? compartir(blob, nombre, "image/png") : descargar(blob, nombre, "image/png")) },
            { texto: t("Usar como su mapa"), clase: "acento", icono: "check", accion: async (d) => {
                    await guardarComoMapa(numero, blob);
                    d.cerrar();
                    toast(t("Mapa del territorio {n} guardado.", { n: T.numTxt(numero) }));
                    alGuardar();
                } },
        ] });
}
/** Guarda una imagen como el mapa propio de un territorio (borra el anterior propio, si lo había). */
export async function guardarComoMapa(numero, blob) {
    Atras.antes(t("cambiar el mapa del {n}", { n: T.numTxt(numero) }));
    const antes = T.mapaDe(D(), numero);
    const nombre = `territorio-${numero}-${Date.now().toString(36)}.png`;
    await Mapas.guardar(nombre, blob);
    T.ponerMapaPropio(D(), numero, nombre);
    if (antes && antes.startsWith("territorio-") && antes !== nombre)
        delete D().mapas[antes]; // la imagen se queda guardada, por si se deshace
    S.guardar("territorios");
}
/** Pide la clave de un proveedor (o la dirección del mapa personalizado). Devuelve true si se ha puesto. */
export function pedirClave(capa) {
    const c = CAPAS[capa];
    return new Promise((ok) => {
        const cfg = S.datos.cfg;
        const cuerpo = c.propio
            ? el(`<div><p class="suave" style="margin-top:0">${esc(t("Pega la dirección de las teselas del mapa, con {z}, {x} e {y}. Por ejemplo: https://servidor/{z}/{x}/{y}.png"))}</p>
          <label class="campo"><span>${esc(t("Dirección"))}</span><input value="${esc(cfg.terr_mapa_url || "")}" placeholder="https://…/{z}/{x}/{y}.png"></label></div>`)
            : el(`<div><p class="suave" style="margin-top:0">${esc(t("{p} necesita una clave propia. Es gratis: crea una cuenta, copia tu clave y pégala aquí. Se guarda en Atril para la próxima vez.", { p: CLAVES[c.clave].nombre }))}</p>
          <p class="peq"><a href="${CLAVES[c.clave].donde}" target="_blank" rel="noopener">${esc(t("Conseguir la clave de {p}", { p: CLAVES[c.clave].nombre }))}</a></p>
          <label class="campo"><span>${esc(t("Clave"))}</span><input value="${esc((cfg.terr_claves || {})[c.clave] || "")}" autocomplete="off"></label></div>`);
        let si = false;
        dialogo({ titulo: c.propio ? t("Mapa personalizado") : CLAVES[c.clave].nombre, cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                        const v = $("input", cuerpo).value.trim();
                        if (!v) {
                            toast(c.propio ? t("Pega la dirección.") : t("Pega la clave."));
                            return;
                        }
                        if (c.propio) {
                            if (!/\{z\}/.test(v) || !/\{x\}/.test(v) || !/\{y\}/.test(v)) {
                                toast(t("La dirección tiene que llevar {z}, {x} e {y}."));
                                return;
                            }
                            cfg.terr_mapa_url = v;
                        }
                        else
                            cfg.terr_claves = { ...(cfg.terr_claves || {}), [c.clave]: v };
                        S.guardar("cfg");
                        si = true;
                        d.cerrar();
                    } }], alCerrar: () => ok(si) });
    });
}

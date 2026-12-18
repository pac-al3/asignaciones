// 1.0.73: la zona de un territorio, sacada del dibujo de su mapa (la imagen de la tarjeta, como las de Hourglass).
// 1. En la imagen se busca el contorno rojo del territorio (y su relleno rosa): sale la forma exacta, en píxeles.
// 2. Se pone sobre el plano en el sitio de su QR, al tamaño de los que ya se han encajado.
// 3. Se mueve y se acerca el plano hasta que las calles coinciden con las del dibujo, y se guarda: queda la zona
//    con su forma de verdad (la misma que en la tarjeta), y desde ahí el plano la pinta entera, con su número.
import * as S from "../datos/store.js";
import * as T from "./terr.js";
import * as Atras from "./terr-deshacer.js";
import * as Mapas from "./mapas.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, $, $$, dialogo, toast, cargando } from "../comun/ui.js";
import { CAPAS, urlsDe, leaflet } from "./editor-mapa.js";
import { refrescar } from "../app.js";
const D = () => S.datos.territorios;
const cfg = () => S.datos.cfg;
const R = 6378137; // radio de la Tierra en la proyección del mapa (metros)
import { zonasDeImagen, centroPx } from "./zona-imagen.js";
// ---------------------------------------------------------------- 2. el tamaño (lo aprende de los que ya se han encajado)
/** Metros (de la proyección del mapa) por píxel de la imagen: la mediana de los últimos encajados. */
function escalaAprendida() {
    const l = (cfg().terr_zona_escala || []).filter((v) => v > 0).sort((a, b) => a - b);
    return l.length ? l[Math.floor(l.length / 2)] : 0;
}
function aprenderEscala(s) {
    cfg().terr_zona_escala = [...(cfg().terr_zona_escala || []), Math.round(s * 1e4) / 1e4].slice(-12);
    S.guardar("cfg");
}
const proyectar = ([lat, lng]) => [R * lng * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
/** @returns {[number, number]} */
const desproyectar = ([x, y]) => [(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI, x / R * 180 / Math.PI];
/** Dónde empezar si no hay QR: en medio de lo que ya está en el plano. */
function centroConocido() {
    const pts = D().lista.flatMap((x) => (x.zona && x.zona.length >= 3 ? [T.centroDe(x.zona)] : x.punto ? [x.punto] : []));
    if (!pts.length && D().limite && D().limite.length >= 3)
        pts.push(T.centroDe(D().limite));
    if (!pts.length)
        return null;
    return [pts.reduce((k, p) => k + p[0], 0) / pts.length, pts.reduce((k, p) => k + p[1], 0) / pts.length];
}
// ---------------------------------------------------------------- 3. encajarla en el plano
/** Lee la imagen del mapa de un territorio y busca sus zonas. → { url, ancho, alto, zonas } o null. */
async function leerZonas(numero) {
    const x = T.territorio(D(), numero), archivo = T.mapaDe(D(), numero);
    if (!archivo)
        return null;
    const b = await Mapas.leer(archivo).catch(() => null);
    if (!b)
        return null;
    const blob = await Mapas.recortar(b, x.recorte);
    const img = await Mapas.imagen(blob);
    const k = Math.min(1, 900 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const w = Math.round((img.naturalWidth || img.width) * k), h = Math.round((img.naturalHeight || img.height) * k);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    const zonas = zonasDeImagen(g.getImageData(0, 0, w, h));
    return { url: URL.createObjectURL(blob), ancho: w, alto: h, zonas };
}
/** Saca la zona del mapa de uno o varios territorios (uno detrás de otro). */
/** @param {number[]} numeros @param {{ alAcabar?: (hechos: number) => void }} [opciones] */
export async function sacarZonas(numeros, { alAcabar = () => { } } = {}) {
    let hechos = 0;
    for (let i = 0; i < numeros.length; i++) {
        const r = await sacarZona(numeros[i], { quedan: numeros.length - i - 1 });
        if (r === "parar")
            break;
        if (r === "hecho")
            hechos++;
    }
    if (hechos) {
        refrescar();
        toast(hechos === 1 ? t("Zona guardada: ya se ve entera en el plano.") : t("{n} zonas guardadas: ya se ven enteras en el plano.", { n: hechos }));
    }
    alAcabar(hechos);
    return hechos;
}
/** El encaje de un territorio. → "hecho" | "saltar" | "parar" */
export function sacarZona(numero, { quedan = 0 } = {}) {
    return new Promise(async (fin) => {
        const x = T.territorio(D(), numero);
        const hecho = cargando(t("Buscando el dibujo del territorio en su mapa…"));
        let info, Lf;
        try {
            [info, Lf] = await Promise.all([leerZonas(numero), leaflet()]);
        }
        catch (e) {
            S.registrarError(e, "zona del mapa");
        }
        finally {
            hecho();
        }
        if (!Lf) {
            toast(t("Sin conexión: el plano necesita internet."), { error: true });
            fin("parar");
            return;
        }
        if (!info) {
            toast(t("El {n} no tiene su mapa en este aparato.", { n: T.numTxt(numero) }), { error: true });
            fin(quedan ? "saltar" : "parar");
            return;
        }
        if (!info.zonas.length) {
            URL.revokeObjectURL(info.url);
            toast(t("En el mapa del {n} no veo ninguna zona dibujada (el contorno rojo).", { n: T.numTxt(numero) }), { error: true });
            fin(quedan ? "saltar" : "parar");
            return;
        }
        let elegida = 0;
        const cuerpo = el(`<div class="zi">
      <p class="suave peq zi-ayuda">${esc(t("Mueve y acerca el plano (con el dedo o la rueda del ratón) hasta que las calles de abajo coincidan con las del dibujo. El contorno rojo es lo que se guarda."))}</p>
      <div class="zi-mapa"><div class="zi-plano"></div><div class="zi-capa"><img alt=""><svg></svg></div></div>
      <div class="zi-controles">
        <label class="zi-op peq">${esc(t("Ver el dibujo"))} <input type="range" min="0" max="100" value="55" data-c="op"></label>
        <div class="segmento peq"><button data-fondo="calles">${esc(t("Calles"))}</button><button data-fondo="sat">${esc(t("Satélite"))}</button></div>
        <div class="zi-zonas"></div>
      </div></div>`);
        const caja = $(".zi-mapa", cuerpo), capa = $(".zi-capa", cuerpo), img = $("img", capa), svg = $("svg", capa);
        img.src = info.url;
        let d = null, resuelto = false;
        let alCambiarTam = null;
        const terminar = (v) => { if (resuelto)
            return; resuelto = true; URL.revokeObjectURL(info.url); if (alCambiarTam)
            window.removeEventListener("resize", alCambiarTam); if (d)
            d.cerrar(); fin(v); };
        const guardarZona = () => {
            const z = info.zonas[elegida];
            const pts = z.puntos.map(([u, v]) => { const p = aPantalla(u, v); return mapa.containerPointToLatLng([p[0], p[1]]); }).map((ll) => [ll.lat, ll.lng]);
            // el tamaño, para los siguientes
            const p0 = mapa.containerPointToLatLng(aPantalla(0, info.alto / 2)), p1 = mapa.containerPointToLatLng(aPantalla(info.ancho, info.alto / 2));
            aprenderEscala((proyectar([p1.lat, p1.lng])[0] - proyectar([p0.lat, p0.lng])[0]) / info.ancho);
            Atras.antes(t("guardar la zona del {n}", { n: T.numTxt(numero) }));
            x.zona = T.simplificarZona(pts, 400);
            x.punto ||= T.centroDe(x.zona);
            S.guardar("territorios");
            terminar("hecho");
        };
        const pie = [{ texto: quedan ? t("Parar") : t("Cancelar"), accion: () => terminar("parar") }];
        if (quedan)
            pie.push({ texto: t("Saltar este"), accion: () => terminar("saltar") });
        pie.push({ texto: quedan ? t("Guardar y seguir ({n})", { n: quedan }) : t("Guardar la zona"), clase: "acento", icono: "check", accion: guardarZona });
        d = dialogo({ titulo: `${t("Zona del territorio")} ${T.numTxt(numero)}${x.nombre ? " · " + x.nombre : ""}`, cuerpo, ancho: true, clase: "zi-dialogo", pie,
            alCerrar: () => terminar("parar") });
        // el dibujo, quieto en medio; lo que se mueve es el plano
        await new Promise((ok) => (img.complete ? ok() : (img.onload = ok)));
        const medidas = () => { const r = caja.getBoundingClientRect(); return [r.width, r.height]; };
        let sd = 1;
        const colocar = () => {
            const [cw, ch] = medidas();
            sd = Math.min((cw * 0.92) / info.ancho, (ch * 0.92) / info.alto);
            Object.assign(capa.style, { width: info.ancho * sd + "px", height: info.alto * sd + "px", left: (cw - info.ancho * sd) / 2 + "px", top: (ch - info.alto * sd) / 2 + "px" });
            svg.setAttribute("viewBox", `0 0 ${info.ancho} ${info.alto}`);
        };
        /** @returns {[number, number]} */
        const aPantalla = (u, v) => { const [cw, ch] = medidas(); return [cw / 2 + (u - info.ancho / 2) * sd, ch / 2 + (v - info.alto / 2) * sd]; };
        const pintarZonas = () => {
            svg.innerHTML = info.zonas.map((z, i) => `<polygon points="${z.puntos.map((p) => p.join(",")).join(" ")}" class="${i === elegida ? "si" : "no"}" vector-effect="non-scaling-stroke"></polygon>`).join("");
            const cz = $(".zi-zonas", cuerpo);
            cz.innerHTML = "";
            if (info.zonas.length > 1) {
                cz.appendChild(el(`<span class="suave peq">${esc(t("En este mapa hay varias zonas. ¿Cuál es el {n}?", { n: T.numTxt(numero) }))}</span>`));
                info.zonas.forEach((z, i) => {
                    const b = el(`<button class="btn peq ${i === elegida ? "acento" : ""}">${esc(t("Zona {n}", { n: i + 1 }))}</button>`);
                    b.onclick = () => { elegida = i; pintarZonas(); };
                    cz.appendChild(b);
                });
            }
        };
        colocar();
        pintarZonas();
        const op = /** @type {ControlFormulario} */ $("[data-c=op]", cuerpo);
        const ponerOpacidad = () => { img.style.opacity = String(Number(op.value) / 100); };
        op.oninput = ponerOpacidad;
        ponerOpacidad();
        // el plano: con zoom fino para encajar bien
        const mapa = Lf.map($(".zi-plano", cuerpo), { zoomSnap: 0, zoomDelta: 0.25, wheelPxPerZoomLevel: 200, attributionControl: true });
        const z0 = info.zonas[elegida], [u0, v0] = centroPx(z0.puntos);
        const ancho0 = Math.max(...z0.puntos.map((p) => p[0])) - Math.min(...z0.puntos.map((p) => p[0]));
        const s = escalaAprendida() || 350 / Math.max(20, ancho0); // sin nada aprendido: un territorio de unos 350 m
        const sitio = x.punto || centroConocido() || [40.4168, -3.7038];
        const [px, py] = proyectar(sitio);
        // el centro del plano, para que el centro de la zona quede sobre su QR
        const centro = desproyectar([px - (u0 - info.ancho / 2) * s, py + (v0 - info.alto / 2) * s]);
        const zoom = Math.log2((2 * Math.PI * R * sd) / (256 * s));
        mapa.setView(centro, Math.min(20, Math.max(3, zoom)));
        let fondo = [];
        const fondoElegido = () => (cfg().plano_fondo === "sat" ? "sat" : "calles");
        const ponerFondo = () => {
            for (const f of fondo)
                mapa.removeLayer(f);
            const c = fondoElegido() === "sat" ? "esri_hibrido" : "osm";
            fondo = (urlsDe(c) || CAPAS.osm.urls).map((u) => Lf.tileLayer(u, { maxZoom: 21, maxNativeZoom: 19, attribution: CAPAS[c].atrib }).addTo(mapa));
            $$("[data-fondo]", cuerpo).forEach((b) => b.classList.toggle("activa", b.dataset.fondo === fondoElegido()));
        };
        ponerFondo();
        $$("[data-fondo]", cuerpo).forEach((b) => b.onclick = () => { cfg().plano_fondo = b.dataset.fondo; S.guardar("cfg"); ponerFondo(); });
        // lo que ya está en el plano (los vecinos), en fino: ayuda a encajar
        for (const o of D().lista)
            if (o.numero !== Number(numero) && o.zona && o.zona.length >= 3)
                Lf.polygon(o.zona, { color: "#2f80ed", weight: 1.5, fillOpacity: 0.05, interactive: false }).addTo(mapa);
        if (D().limite && D().limite.length >= 3)
            Lf.polygon(D().limite, { color: "#2f80ed", weight: 2, fill: false, dashArray: "6 6", interactive: false }).addTo(mapa);
        if (x.punto)
            Lf.circleMarker(x.punto, { radius: 5, color: "#fff", weight: 2, fillColor: "#1a73e8", fillOpacity: 1, interactive: false }).addTo(mapa);
        alCambiarTam = colocar;
        window.addEventListener("resize", colocar);
        setTimeout(() => { mapa.invalidateSize(); colocar(); }, 60);
    });
}

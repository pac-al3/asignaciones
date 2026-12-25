// 1.0.190 Las congregaciones de alrededor en un mapa: un punto por salón, con las que se reúnen en él.
import * as L from "../comun/logica.js";
import { calleDe } from "./jw-hub.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, $, dialogo } from "../comun/ui.js";
import { CAPAS, leaflet } from "../territorios/editor-mapa.js";
import { datos, guardar } from "./discursos.js";
const COLORES = { es: "#2b4f9e", va: "#c2410c" };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
/** Dónde está una dirección, según OpenStreetMap (sin conexión, lanza un error). */
async function buscar(campos) {
    const r = await fetch("https://nominatim.openstreetmap.org/search?" + new URLSearchParams({ format: "json", limit: "1", ...campos }));
    if (!r.ok)
        throw new Error("mapa " + r.status);
    const [x] = await r.json();
    return x ? [Math.round(Number(x.lat) * 1e5) / 1e5, Math.round(Number(x.lon) * 1e5) / 1e5] : null;
}
const salon = (c) => L.clave(`${calleDe(c.dir || "")} ${c.cp || ""} ${c.lugar}`);
/** Busca una sola vez cada salón que aún no tiene punto, y lo guarda. OpenStreetMap pide no pasar de una búsqueda por segundo. */
async function situar(sigue, avance) {
    const faltan = new Map();
    for (const c of datos().congs)
        if (c.lat === undefined && (c.dir || c.lugar))
            faltan.set(salon(c), c);
    let n = 0;
    for (const [k, c] of faltan) {
        if (!sigue())
            return;
        avance(n++, faltan.size);
        const pais = c.pais ? { countrycodes: c.pais.toLowerCase() } : {}, zona = { ...pais, ...(c.lugar ? { city: c.lugar } : {}) };
        let p = null, aprox = false;
        if (c.dir) {
            p = await buscar({ street: calleDe(c.dir), ...zona, ...(c.cp ? { postalcode: c.cp } : {}) });
            await esperar(1100);
        }
        if (!p && c.dir) {
            p = await buscar({ street: calleDe(c.dir), ...zona });
            await esperar(1100);
        } // a veces el código postal no coincide
        if (!p) {
            p = await buscar(c.lugar ? zona : { ...pais, postalcode: c.cp || "" });
            aprox = true;
            await esperar(1100);
        }
        if (!p)
            continue;
        const D = datos(); // puede haber cambiado mientras se buscaba
        for (const x of D.congs)
            if (x.lat === undefined && salon(x) === k) {
                x.lat = p[0];
                x.lon = p[1];
                if (aprox)
                    x.aprox = true;
            }
        guardar(D);
    }
}
export async function abrirMapa() {
    const cuerpo = el(`<div class="cong-mapa"><div class="cong-leyenda"><span style="--c:${COLORES.es}">${esc(t("Castellano"))}</span><span style="--c:${COLORES.va}">${esc(t("Valenciano"))}</span></div>
    <div class="cong-lienzo"></div><p class="suave peq" role="status"></p></div>`);
    const d = dialogo({ titulo: t("Mapa de congregaciones"), cuerpo, ancho: true, clase: "sin-foco cong-mapa-dlg" });
    const caja = $(".cong-lienzo", cuerpo), aviso = $("[role=status]", cuerpo), abierto = () => d.velo.isConnected;
    let Lf;
    try {
        Lf = await leaflet();
    }
    catch {
        aviso.textContent = t("Sin conexión: el mapa necesita internet.");
        return;
    }
    if (!abierto())
        return;
    const mapa = Lf.map(caja).setView([39.47, -0.38], 9), grupo = Lf.featureGroup().addTo(mapa);
    Lf.tileLayer(CAPAS.osm.urls[0], { maxZoom: 19, attribution: CAPAS.osm.atrib }).addTo(mapa);
    let tocado = false; // si ya lo está mirando, no se le mueve ni se le cierra lo abierto
    mapa.on("mousedown touchstart zoomstart popupopen", () => { if (!solo)
        tocado = true; });
    let solo = false;
    const pintar = () => {
        if (caja.querySelector(".leaflet-popup"))
            return;
        const sitios = new Map();
        for (const c of datos().congs)
            if (c.lat !== undefined && c.lon !== undefined) {
                const k = `${c.lat},${c.lon}`;
                sitios.set(k, [...(sitios.get(k) || []), c]);
            }
        grupo.clearLayers();
        for (const l of sitios.values()) {
            l.sort((a, b) => a.nombre.localeCompare(b.nombre, idiomaActual() === "va" ? "ca" : "es"));
            const c = l[0], color = l.every((x) => x.idioma === "va") ? COLORES.va : COLORES.es;
            const mixto = l.some((x) => x.idioma === "va") && l.some((x) => x.idioma !== "va");
            Lf.circleMarker([c.lat, c.lon], { radius: 9, weight: 3, color: mixto ? COLORES.va : "#fff", fillColor: color, fillOpacity: 1 })
                .bindPopup(`<div class="cong-globo">${l.map((x) => `<p><b>${esc(x.nombre)}</b>${x.horario ? `<br>${esc(x.horario)}` : ""}</p>`).join("")}
          <p class="suave">${esc([c.dir, [c.cp, c.lugar].filter(Boolean).join(" ")].filter(Boolean).join(", "))}${c.aprox ? "<br>" + esc(t("Punto aproximado: no he encontrado la calle.")) : ""}</p></div>`, { maxHeight: 260 })
                .addTo(grupo);
        }
        if (!tocado && sitios.size) {
            solo = true;
            mapa.fitBounds(grupo.getBounds(), { padding: [30, 30], maxZoom: 14, animate: false });
            solo = false;
        }
    };
    setTimeout(() => { if (abierto()) {
        mapa.invalidateSize();
        pintar();
    } }, 60);
    try {
        await situar(abierto, (n, total) => { aviso.textContent = t("Buscando los salones en el mapa: {n} de {m}. Solo la primera vez.", { n: n + 1, m: total }); pintar(); });
    }
    catch {
        if (abierto()) {
            aviso.textContent = t("No he podido buscar todos los salones. Vuelve a abrir el mapa con conexión y sigo.");
            pintar();
        }
        return;
    }
    if (!abierto())
        return;
    pintar();
    const sin = datos().congs.filter((c) => c.lat === undefined).map((c) => c.nombre);
    aviso.textContent = !sin.length ? t("Toca un punto para ver qué congregaciones se reúnen ahí.") : t("No sé dónde están: {l}.", { l: sin.join(", ") });
}

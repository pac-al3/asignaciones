// 1.0.190 Las congregaciones de alrededor en un mapa: un punto por salón, con las que se reúnen en él.
// 1.0.191 También la propia y las que Atril ya conoce; se ven por idioma y por municipio.
import * as L from "../comun/logica.js";
import { calleDe } from "./jw-hub.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo } from "../comun/ui.js";
import { CAPAS, leaflet } from "../territorios/editor-mapa.js";
import { catalogo, partes, porMunicipio, puntoDe } from "../comun/catalogo-cong.js";
import { esPropia, idiomaPropio, nombrePropio, todasLasCong } from "./congregaciones.js";
import { datos, guardar } from "./discursos.js";
const COLORES = { es: "#2b4f9e", va: "#c2410c", propia: "#0f766e" };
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
/** Todas, con la propia la primera. Mientras no se sabe la dirección, en el centro de su municipio. */
function paraElMapa() {
    const D = datos(), mia = D.propia?.dir ? D.propia : D.congs.find((c) => esPropia(c)) || D.propia || {};
    const l = [{ lugar: "", pais: "ES", ...mia, nombre: nombrePropio(), idioma: idiomaPropio(), propia: true }, ...todasLasCong(D)];
    return l.map((c) => {
        if (c.lat !== undefined)
            return c;
        const p = puntoDe(c.lugar) || puntoDe(partes(c).municipio) || (c.propia ? puntoDe(partes(enLaLista() || c).municipio) : null);
        return p ? { ...c, lat: p[0], lon: p[1], aprox: true } : c;
    });
}
/** La propia, con el nombre completo de la lista (la nuestra puede estar escrita más corta). */
const enLaLista = () => catalogo().find((c) => esPropia(c));
/** Busca una sola vez cada salón que aún no tiene punto, y lo guarda. OpenStreetMap pide no pasar de una búsqueda por segundo. */
async function situar(sigue, avance) {
    const faltan = new Map(), D0 = datos();
    const conSalon = (D) => [...(D.propia ? [D.propia] : []), ...D.congs];
    for (const c of conSalon(D0))
        if (c.lat === undefined && (c.dir || (c.lugar && !puntoDe(c.lugar))))
            faltan.set(salon({ ...VACIA, ...c }), c);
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
            p = puntoDe(c.lugar || "");
            aprox = true;
        }
        if (!p) {
            p = await buscar(c.lugar ? zona : { ...pais, postalcode: c.cp || "" });
            await esperar(1100);
        }
        if (!p)
            continue;
        const D = datos(); // puede haber cambiado mientras se buscaba
        for (const x of conSalon(D))
            if (x.lat === undefined && salon({ ...VACIA, ...x }) === k) {
                x.lat = p[0];
                x.lon = p[1];
                if (aprox)
                    x.aprox = true;
            }
        guardar(D);
    }
}
const VACIA = { nombre: "", idioma: "", lugar: "", pais: "" };
export async function abrirMapa() {
    const cuerpo = el(`<div class="cong-mapa"><div class="cong-filtros"><div class="segmento">${[["", t("Todas")], ["es", t("Castellano")], ["va", t("Valenciano")]].map(([v, x]) => `<button type="button" data-i="${v}">${v ? `<i style="--c:${COLORES[v]}"></i>` : ""}${esc(x)}</button>`).join("")}</div>
      <select aria-label="${esc(t("Municipio"))}"></select></div>
    <div class="cong-lienzo"></div><p class="cong-fondo" hidden>${esc(t("El fondo del mapa no carga. Mira si tienes internet o si algo lo bloquea; los puntos están en su sitio."))}</p><p class="suave peq" role="status"></p></div>`);
    const d = dialogo({ titulo: t("Mapa de congregaciones"), cuerpo, ancho: true, clase: "sin-foco cong-mapa-dlg" });
    const caja = $(".cong-lienzo", cuerpo), aviso = $("[role=status]", cuerpo), fondo = $(".cong-fondo", cuerpo), municipio = $("select", cuerpo), abierto = () => d.velo.isConnected;
    let idioma = "";
    const delIdioma = () => paraElMapa().filter((c) => !idioma || c.idioma === idioma);
    const pintarFiltros = () => {
        const antes = municipio.value, g = porMunicipio(delIdioma());
        municipio.innerHTML = `<option value="">${esc(t("Todos los municipios"))}</option>` + g.map((x) => `<option value="${esc(x.municipio)}">${esc(x.municipio)}${x.l.length > 1 ? ` (${x.l.length})` : ""}</option>`).join("");
        municipio.value = g.some((x) => x.municipio === antes) ? antes : "";
        $$("[data-i]", cuerpo).forEach((b) => { b.classList.toggle("activa", b.dataset.i === idioma); b.setAttribute("aria-pressed", String(b.dataset.i === idioma)); });
    };
    pintarFiltros();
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
    // si OpenStreetMap no responde, se prueba con otro mapa; los puntos salen igual
    const poner = ([k, ...resto]) => {
        const c = CAPAS[k], capa = Lf.tileLayer(c.urls[0], { maxZoom: 19, attribution: c.atrib + " · GeoNames" }).addTo(mapa);
        let bien = false, mal = 0;
        capa.on("tileload", () => { bien = true; });
        capa.on("tileerror", () => {
            if (bien || ++mal !== 3)
                return;
            if (resto.length) {
                capa.remove();
                poner(resto);
            }
            else
                fondo.hidden = false;
        });
    };
    poner(["osm", "calles", "esri_calles"]);
    let tocado = false, solo = false; // si ya lo está mirando, no se le mueve ni se le cierra lo abierto
    mapa.on("mousedown touchstart zoomstart popupopen", () => { if (!solo)
        tocado = true; });
    const pintar = () => {
        if (caja.querySelector(".leaflet-popup"))
            return;
        const sitios = new Map();
        for (const c of delIdioma())
            if (c.lat !== undefined && c.lon !== undefined && (!municipio.value || partes(c).municipio === municipio.value)) {
                const k = `${c.lat},${c.lon}`;
                sitios.set(k, [...(sitios.get(k) || []), c]);
            }
        grupo.clearLayers();
        for (const l of sitios.values()) {
            l.sort((a, b) => Number(!!b.propia) - Number(!!a.propia) || a.nombre.localeCompare(b.nombre, idiomaActual() === "va" ? "ca" : "es"));
            const c = l[0], mia = !!c.propia, color = mia ? COLORES.propia : l.every((x) => x.idioma === "va") ? COLORES.va : COLORES.es;
            const mixto = l.some((x) => x.idioma === "va") && l.some((x) => x.idioma !== "va"), lado = mia ? 38 : l.length > 1 ? 32 : 24;
            const dir = [c.dir, [c.cp, c.lugar || partes(c).municipio].filter(Boolean).join(" ")].filter(Boolean).join(", ");
            Lf.marker([c.lat, c.lon], { keyboard: true, title: l.map((x) => x.nombre).join(", "), zIndexOffset: mia ? 1000 : 0,
                icon: Lf.divIcon({ className: "", iconSize: [lado, lado], html: `<span class="cong-pin ${mia ? "mia" : ""} ${mixto ? "mixto" : ""}" style="--c:${color};--v:${COLORES.va}">${mia ? ico("inicio") + (l.length > 1 ? `<i>${l.length}</i>` : "") : l.length > 1 ? l.length : ""}</span>` }) })
                .bindPopup(`<div class="cong-globo"><p class="cg-dir">${esc(dir)}</p>${l.map((x) => `<p><b>${esc(x.nombre)}</b>${x.propia ? ` <em>${esc(t("La tuya"))}</em>` : ""}<i style="--c:${x.idioma === "va" ? COLORES.va : COLORES.es}">${esc(x.idioma === "va" ? t("Valenciano") : t("Castellano"))}</i>${x.horario ? `<br>${esc(x.horario)}` : ""}</p>`).join("")}
          ${c.aprox ? `<p class="suave">${esc(c.dir ? t("Punto aproximado: no he encontrado la calle.") : t("Punto aproximado: el centro del municipio. Con el PDF de JW Hub sale el salón exacto."))}</p>` : ""}</div>`, { maxHeight: 260, minWidth: 200 })
                .addTo(grupo);
        }
        if (!tocado && sitios.size) {
            solo = true;
            mapa.fitBounds(grupo.getBounds(), { padding: [34, 34], maxZoom: 14, animate: false });
            solo = false;
        }
    };
    const filtrar = () => { mapa.closePopup(); caja.querySelectorAll(".leaflet-popup").forEach((x) => x.remove()); tocado = false; pintarFiltros(); pintar(); };
    $$("[data-i]", cuerpo).forEach((b) => b.onclick = () => { idioma = b.dataset.i; filtrar(); });
    municipio.onchange = filtrar;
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
    const sin = paraElMapa().filter((c) => c.lat === undefined).map((c) => c.nombre);
    aviso.textContent = !sin.length ? t("Toca un punto para ver qué congregaciones se reúnen ahí.") : t("No sé dónde están: {l}.", { l: sin.join(", ") });
}

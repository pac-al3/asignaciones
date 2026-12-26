// 1.0.200 «Territorio para cada salida»: qué territorio hacer en cada salida de la congregación. Sale en Territorios y en el
// mes de Predicación pública, solo a quien lleva las dos cosas (los territorios no los recibe nadie más).
import { cambio, ir, refrescar } from "../app.js";
import * as L from "../comun/logica.js";
import { $, dialogo, el, esc, ico, toast } from "../comun/ui.js";
import { idiomaActual, t } from "../idiomas/i18n.js";
import * as S from "../datos/store.js";
import * as X from "../predicacion/ppoc-logica.js";
import { claveLugar, destinos, proponer, puntoDeLugar } from "../predicacion/territorio-salida.js";
import { D, cfg } from "./territorios-base.js";
import * as T from "./terr.js";
import { entregar, ficha } from "./territorios.js";
const COLOR = "#1f7a45";
/** ¿Lleva los territorios y también la predicación pública? */
export const puedeVer = () => cambio("territorios") && cambio("ppoc") && D().lista.some((x) => !x.oculto);
const puestos = () => cfg().terr_lugares || {};
const salon = () => cfg().terr_salon || null;
const ppoc = () => X.normalizar(cfg().ppoc);
/** Lo que toca en cada salida, de hoy hasta ese día. */
export function propuestas(hasta) {
    const hoy = L.hoyIso();
    return hasta < hoy ? [] : proponer(D(), destinos(ppoc(), hoy, hasta), hoy, { lugares: puestos(), salon: salon() });
}
/** El territorio ya entregado para las salidas de un día (para la tarjeta del mes): «Territorio 14». */
export function dadosDe(s) {
    if (!puedeVer())
        return [];
    const clave = `${s.f}|${s.turno || s.id}`;
    return D().registros.filter((r) => r.salida === clave || String(r.salida || "").startsWith(clave + "|")).map((r) => r.numero);
}
function tiempoTxt(d) {
    if (d < 45)
        return d === 1 ? t("1 día") : t("{n} días", { n: Math.max(0, d) });
    const m = Math.round(d / 30.4);
    return m < 12 ? t("{n} meses", { n: m }) : d < 730 ? t("más de un año") : t("más de {n} años", { n: Math.floor(d / 365) });
}
const kmTxt = (km) => km < 0.95 ? `${Math.max(50, Math.round(km * 20) * 50)} m` : `${km.toFixed(1).replace(".", ",")} km`;
/** «Está cerca (600 m) y lleva 9 meses sin hacerse.» */
function motivo(o) {
    const sin = o.dias == null ? t("aún no se ha hecho nunca") : t("lleva {t} sin hacerse", { t: tiempoTxt(o.dias) });
    if (o.km == null)
        return L.may(sin) + ".";
    return o.cerca ? t("Está cerca ({d}) y {s}.", { d: kmTxt(o.km), s: sin }) : t("Está a {d} y {s}.", { d: kmTxt(o.km), s: sin });
}
/** «Sábado 2 de enero». */
const diaTxt = (f) => { const va = idiomaActual() === "va"; return `${L.may((va ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)])} ${Number(f.slice(8))} ${L.deMes(Number(f.slice(5, 7)), idiomaActual())}`; };
const quienes = (g) => !g ? "" : !g.length ? t("Toda la congregación") : g.length === 1 ? t("Grupo {n}", { n: g[0] })
    : t("Grupos {l}", { l: `${g.slice(0, -1).join(", ")} ${t("y")} ${g.at(-1)}` });
function fila(p) {
    const mejor = p.opciones[0], n = p.dado?.n ?? mejor?.n;
    const li = el(`<li class="ts-fila ${p.dado ? "dado" : ""}" data-salida="${esc(p.clave)}">
    ${n == null ? `<span class="terr-num">–</span>` : `<button type="button" class="terr-num" title="${esc(t("Ver su ficha y su mapa"))}" aria-label="${esc(t("Territorio {n}", { n: T.numTxt(n) }))}">${T.numTxt(n)}</button>`}
    <div class="ts-txt"><b>${esc([diaTxt(p.f), p.hora, quienes(p.grupos)].filter(Boolean).join(" · "))}</b>
      <span class="suave peq">${esc([p.lugar || t("Lugar por decidir"), p.enc].filter(Boolean).join(" · "))}</span>
      <span class="ts-por">${esc(p.dado ? (p.dado.hecho ? t("Hecho. Lo llevó {h}.", { h: p.dado.hermano }) : t("Entregado a {h}.", { h: p.dado.hermano })) : mejor ? motivo(mejor) : t("No queda ningún territorio libre para esta salida."))}</span>
      ${p.opciones.length > 1 ? `<span class="ts-otros peq"><span class="suave">${esc(t("También:"))}</span></span>` : ""}</div>
    ${mejor ? `<button type="button" class="btn acento peq ts-dar">${ico("mas1")}<span>${esc(t("Entregar el {n}", { n: T.numTxt(mejor.n) }))}</span></button>` : ""}</li>`);
    const dar = (num) => entregar(num, { quien: p.enc, fecha: p.f, salida: p.clave });
    if (n != null)
        $("button.terr-num", li).onclick = () => ficha(n);
    if (mejor)
        $(".ts-dar", li).onclick = () => dar(mejor.n);
    for (const o of p.opciones.slice(1)) {
        const b = el(`<button type="button" class="pildora" title="${esc(motivo(o))}">${esc(`${T.numTxt(o.n)} · ${o.dias == null ? t("nunca") : tiempoTxt(o.dias)}${o.km == null ? "" : ` · ${kmTxt(o.km)}`}`)}</button>`);
        b.onclick = () => dar(o.n);
        $(".ts-otros", li).appendChild(b);
    }
    return li;
}
let todas = false;
const A_LA_VISTA = 4;
/** El bloque con las salidas entre dos fechas. null: no le toca verlo o no hay ninguna. */
export function bloqueSalidas(desde, hasta) {
    if (!puedeVer())
        return null;
    const l = propuestas(hasta).filter((p) => p.f >= desde);
    if (!l.length)
        return null;
    const b = el(`<section class="terr-bloque tb-salidas"><div class="tb-cab"><span class="tb-ico" style="--c:${COLOR}">${ico("plano")}</span>
    <div class="esp"><h2>${esc(t("Territorio para cada salida"))}</h2><span class="suave peq">${esc(t("Uno libre, cerca de donde os reunís y que lleve tiempo sin hacerse."))}</span></div></div>
    <ul class="ts-lista"></ul></section>`);
    for (const p of todas ? l : l.slice(0, A_LA_VISTA))
        $("ul", b).appendChild(fila(p));
    if (l.length > A_LA_VISTA) {
        const mas = el(`<button type="button" class="btn peq ts-mas">${esc(todas ? t("Ver menos") : t("Ver las {n} salidas", { n: l.length }))}</button>`);
        mas.onclick = () => { todas = !todas; refrescar(); };
        b.appendChild(mas);
    }
    // sin saber dónde está algo, solo cuenta el tiempo: se dice, y cómo arreglarlo
    const enPlano = D().lista.some((x) => !x.oculto && (x.punto || x.zona?.length));
    const sin = [...new Set(l.filter((p) => !p.dado && p.lugar && !puntoDeLugar(p.lugar, puestos(), salon())).map((p) => p.lugar))];
    const pie = el(`<div class="tb-pie"><button type="button" class="btn peq" data-a="${enPlano ? "lugares" : "plano"}">${ico("plano")}<span>${esc(enPlano ? t("Dónde os reunís") : t("Abrir el plano"))}</span></button>
    <span class="suave peq">${esc(!enPlano ? t("Los territorios aún no están en el plano: por ahora solo cuenta el tiempo que llevan sin hacerse.")
        : sin.length ? t("Falta decir dónde está: {l}. Mientras, ahí solo cuenta el tiempo.", { l: sin.join(", ") }) : t("Las distancias se miden en línea recta desde el lugar de salida."))}</span></div>`);
    $("button", pie).onclick = enPlano ? ponerLugares : () => ir("territorios", "plano");
    b.appendChild(pie);
    return b;
}
/** Dónde está cada lugar de salida: junto a un territorio, en el Salón o con el enlace de Google Maps. */
function ponerLugares() {
    const P = ppoc(), hoy = L.hoyIso(), nombres = new Map();
    for (const x of [...X.lugaresSalida(cfg().ppoc_lugares, P), ...destinos(P, hoy, "9999").map((d) => d.lugar)])
        if (x?.trim() && !nombres.has(claveLugar(x)))
            nombres.set(claveLugar(x), x.trim());
    const cuerpo = el(`<div class="ts-lugares"><p class="suave" style="margin-top:0">${esc(t("Di al lado de qué territorio está cada lugar, o pega su enlace de Google Maps. Así Atril propone los que están cerca."))}</p></div>`);
    const cerca = D().lista.flatMap((x) => { const p = x.punto || T.centroDe(x.zona); return p ? [{ n: x.numero, nombre: x.nombre || "", p }] : []; });
    const igual = (a, b) => a[0] === b[0] && a[1] === b[1];
    const nuevo = { ...puestos() };
    for (const [k, nombre] of nombres) {
        const suyo = nuevo[k], enTerr = suyo && cerca.find((x) => igual(x.p, suyo)), auto = puntoDeLugar(nombre, {}, salon());
        const f = el(`<div class="ts-lugar"><label class="campo"><span>${esc(nombre)}</span><select>
      <option value="">${esc(auto ? t("La del Salón del Reino") : t("Sin poner"))}</option><option value="*" ${suyo && !enTerr ? "selected" : ""}>${esc(t("Con su enlace o coordenadas"))}</option>
      ${cerca.map((x) => `<option value="${x.n}" ${enTerr === x ? "selected" : ""}>${esc(t("Junto al territorio {n}", { n: T.numTxt(x.n) }) + (x.nombre ? ` · ${x.nombre}` : ""))}</option>`).join("")}</select></label>
      <input type="text" aria-label="${esc(t("Ubicación de {l}", { l: nombre }))}" placeholder="39.4699, -0.3763" value="${suyo && !enTerr ? suyo.map((v) => v.toFixed(6)).join(", ") : ""}" ${suyo && !enTerr ? "" : "hidden"}></div>`);
        const sel = $("select", f), inp = $("input", f);
        sel.onchange = () => {
            inp.hidden = sel.value !== "*";
            if (sel.value === "*") {
                inp.focus();
                return;
            }
            const x = cerca.find((y) => String(y.n) === sel.value);
            if (x)
                nuevo[k] = [x.p[0], x.p[1]];
            else
                delete nuevo[k];
        };
        f.dataset.k = k;
        cuerpo.appendChild(f);
    }
    dialogo({ titulo: t("Dónde os reunís"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    for (const f of cuerpo.querySelectorAll(".ts-lugar")) {
                        if ($("select", f).value !== "*")
                            continue;
                        const inp = $("input", f), p = T.puntoDeTexto(inp.value);
                        if (!p) {
                            toast(t("No entiendo esa ubicación. Pega el enlace de Google Maps o las coordenadas."));
                            inp.focus();
                            return;
                        }
                        nuevo[f.dataset.k] = p;
                    }
                    cfg().terr_lugares = nuevo;
                    S.guardar("cfg");
                    d.cerrar();
                    refrescar();
                    toast(t("Lugares guardados."));
                } }] });
}

// Quién soy yo entre los hermanos: así Inicio te dice lo que te toca (partes de la reunión y servicios).
// En línea, tu nombre en la congregación ES el del hermano (te sigue a cualquier dispositivo con tu cuenta);
// sin estar en línea, se guarda solo en este dispositivo (cfg.soy).
import * as L from "../comun/logica.js";
import { conductorAtalaya, discursoFinde } from "../comun/finde.js";
import { turnosPpoc } from "../horas/horas-logica.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";
import * as N from "../datos/nube.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, $, dialogo, toast } from "../comun/ui.js";
const igual = (a, b) => !!a && !!b && (L.clave(a) === L.clave(b) || L.mismoNombre(a, b));
const lista = () => S.datos.hermanos.lista || [];
const PEQ = new Set(["de", "del", "la", "las", "los", "y", "i"]);
const trozos = (n) => L.sinAcentos(String(n || "")).toLowerCase().split(/[\s.,]+/).filter((x) => x.length > 1 && !PEQ.has(x));
/** El hermano con ese nombre: igual, o el único cuyo nombre lleva todas las palabras escritas
 *  («Felix Carretero» → «Félix A. Carretero García»). */
export function hermanoDe(nombre) {
    if (!nombre)
        return null;
    const h = lista().find((x) => igual(x.nombre, nombre));
    if (h)
        return h;
    const ts = trozos(nombre);
    if (ts.length < 2)
        return null;
    const c = lista().filter((x) => { const hs = trozos(x.nombre); return L.deCasada(x.nombre) === L.deCasada(nombre) && ts.every((t) => hs.includes(t)); });
    return c.length === 1 ? c[0] : null;
}
/** El hermano que soy yo (su nombre tal cual está en la lista), o "". */
export function quienSoy() {
    const yo = N.activo() ? (N.info().conf || {}).yo : "";
    for (const n of [yo, S.datos.cfg.soy]) {
        const h = hermanoDe(n);
        if (h)
            return h.nombre;
    }
    return "";
}
/** Los hermanos que más se parecen a un nombre (para proponer). */
function parecidos(nombre) {
    const k = L.clave(nombre || "");
    const xs = lista().map((h) => ({ h, r: k ? L.ratio(k, L.clave(h.nombre)) : 0 }));
    const alfa = (a, b) => a.h.nombre.localeCompare(b.h.nombre, "es");
    const buenos = xs.filter((x) => x.r >= 0.6).sort((a, b) => b.r - a.r).slice(0, 3); // los que más se parecen, arriba
    return [...buenos, ...xs.filter((x) => !buenos.includes(x)).sort(alfa)];
}
export async function ponerQuienSoy(nombre) {
    S.datos.cfg.soy = nombre;
    S.guardar("cfg");
    window.dispatchEvent(new CustomEvent("atril-yo"));
    if (N.activo())
        await N.cambiarMiNombre(nombre);
    window.dispatchEvent(new CustomEvent("atril-yo"));
}
/** Lo que me toca desde hoy en las próximas semanas: [{fecha, que, detalle}] */
export function loQueMeToca(nombre = quienSoy(), semanas = 8) {
    if (!nombre)
        return [];
    const hoy = L.hoyIso(), va = idiomaActual() === "va";
    const res = [];
    const cfg = S.datos.cfg, diaE = Number(cfg.dia_reunion ?? 2), diaF = Number(cfg.dia_finde ?? 5);
    for (let i = 0; i < semanas; i++) {
        const mier = L.masDias(Sem.miercolesDe(hoy), 7 * i);
        if (Sem.asamblea(mier))
            continue;
        const fE = Sem.visita(mier) ? L.masDias(mier, -1) : L.masDias(mier, diaE - 2), fF = L.diaFinde(mier, diaF);
        const s = Sem.semanaDe(mier);
        // 1.0.165: lo de una reunión que no hay (cancelada, Conmemoración) no le toca a nadie
        const hayE = fE >= hoy && !Sem.sinReunion(mier, "entre"), hayF = fF >= hoy && !Sem.sinReunion(mier, "finde");
        if (s && hayE) {
            for (const [dic, k, rol, sala] of L.huecos(s, true)) {
                if (!igual(dic[k], nombre))
                    continue;
                let que = L.rolTxt(rol, va ? "va" : "es");
                if (k === "oracion_inicial")
                    que = t("Oración de inicio");
                if (k === "oracion_final")
                    que = t("Oración de conclusión");
                const tit = ["tesoros", "perlas", "vida", "necesidades", "demostracion", "discurso", "diria", "ayudante"].includes(rol) && dic.titulo && L.clave(dic.titulo) !== L.clave(que) ? dic.titulo : "";
                const pareja = { p: "p2", p2: "p", a: "a2", a2: "a" }[k];
                const con = (rol === "demostracion" || rol === "ayudante") && pareja ? dic[pareja] || "" : "";
                res.push({ fecha: fE, que, con, detalle: [tit, sala === "A" ? t("Sala auxiliar") : ""].filter(Boolean).join(" · ") });
            }
        }
        if (hayF) {
            const dis = discursoFinde(cfg, mier);
            if (dis && dis.f >= hoy && igual(dis.o, nombre))
                res.push({ fecha: dis.f, que: t("Discurso público"), detalle: t("Bosquejo {n}", { n: dis.n }) });
            if (igual(conductorAtalaya(cfg, mier), nombre))
                res.push({ fecha: fF, que: t("Conductor de La Atalaya"), detalle: "" });
        }
        const sv = S.datos.servicios[mier];
        if (!sv || (!hayE && !hayF))
            continue;
        const ora = [[sv.oracion || [], fE, hayE], [(sv.finde || {}).oracion || [], fF, hayF]];
        for (const [os, f, hay] of ora) {
            if (!hay)
                continue;
            if (igual(os[0], nombre))
                res.push({ fecha: f, que: t("Oración de inicio"), detalle: "" });
            if (igual(os[1], nombre))
                res.push({ fecha: f, que: t("Oración de conclusión"), detalle: "" });
        }
        const PUESTO = { acomodador: t("Acomodador"), micros: t("Micros"), plataforma: t("Plataforma"), atalaya: t("Lector de La Atalaya") };
        // 1.0.100: con «Cada reunión, otros hermanos», el sábado va aparte (sv.finde)
        const aparte = (pu) => L.PUESTOS_DIVIDIBLES.includes(pu) && Array.isArray((sv.finde || {})[pu]);
        for (const pu of L.PUESTOS_SEMANA) {
            if (pu === "atalaya" && (sv.sin_atalaya || !hayF))
                continue;
            const que = (j) => (pu === "audio" ? (j === 1 ? t("Vídeo") : t("Sonido")) : PUESTO[pu]);
            (sv[pu] || []).forEach((n, j) => {
                if (!igual(n, nombre))
                    return;
                if (aparte(pu)) {
                    if (hayE)
                        res.push({ fecha: fE, que: que(j), detalle: "" });
                    return;
                }
                res.push({ fecha: pu === "atalaya" ? fF : (hayE ? fE : fF), que: que(j), detalle: pu === "atalaya" ? "" : (hayE && hayF ? t("Las dos reuniones de esa semana") : "") });
            });
            if (aparte(pu) && hayF)
                sv.finde[pu].forEach((n, j) => { if (igual(n, nombre))
                    res.push({ fecha: fF, que: que(j), detalle: "" }); });
        }
    }
    // 1.0.181: y sus turnos y salidas de la predicación pública
    const hasta = L.masDias(hoy, 7 * semanas);
    for (let m = hoy.slice(0, 7); m <= hasta.slice(0, 7); m = L.masDias(m + "-28", 7).slice(0, 7))
        for (const x of turnosPpoc(cfg.ppoc, nombre, m))
            if (x.f >= hoy && x.f <= hasta)
                res.push({ fecha: x.f, que: x.dirige ? t("Dirigir la salida de predicación") : t("Predicación pública"), hora: x.ini,
                    detalle: [x.dirige ? x.ini : `${x.ini}-${x.fin}`, x.zona].filter(Boolean).join(" · ") });
    // 1.0.196: y los discursos que da en otra congregación
    for (const x of (cfg.discursos?.salidas || []))
        if (x.f >= hoy && x.f <= hasta && igual(x.o, nombre))
            res.push({ fecha: x.f, que: t("Discurso en {c}", { c: x.cong }), detalle: x.n ? t("Bosquejo {n}", { n: x.n }) : "", salida: true });
    const vistos = new Set();
    return res.filter((x) => { const k = x.fecha + "|" + x.que + (x.hora || ""); if (vistos.has(k))
        return false; vistos.add(k); return true; })
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || "").localeCompare(b.hora || ""));
}
/** Elegir quién soy entre los hermanos. */
export function elegirQuienSoy(alHacer = () => { }) {
    const pista = quienSoy() || (N.activo() ? (N.info().conf || {}).yo : "") || "";
    const ps = parecidos(pista);
    const cuerpo = el(`<div><p style="margin-top:0">${esc(t("Elige tu nombre en la lista de hermanos. Así Atril sabe quién eres y te dice lo que te toca."))}</p>
    <input data-c="buscar" type="search" placeholder="${esc(t("Buscar"))}" class="normal" style="width:100%" autocomplete="off">
    <div class="soy-lista"></div></div>`);
    const pintar = () => {
        const q = L.clave(/** @type {ControlFormulario} */ $("[data-c=buscar]", cuerpo).value || "");
        const caja = $(".soy-lista", cuerpo);
        caja.innerHTML = "";
        const xs = (q ? ps.filter((x) => L.clave(x.h.nombre).includes(q)) : ps).slice(0, 60);
        for (const { h } of xs) {
            const b = el(`<button type="button" class="soy-op">${esc(h.nombre)}</button>`);
            b.onclick = async () => {
                d.cerrar();
                try {
                    await ponerQuienSoy(h.nombre);
                    toast(t("Listo: eres {n}.", { n: h.nombre }));
                }
                catch (e) {
                    toast(t(e.message || String(e)), { error: true });
                }
                alHacer();
            };
            caja.appendChild(b);
        }
        if (!xs.length)
            caja.appendChild(el(`<p class="suave peq">${esc(t("No hay nadie con ese nombre."))}</p>`));
    };
    const d = dialogo({ titulo: t("¿Quién eres?"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }] });
    $("[data-c=buscar]", cuerpo).oninput = pintar;
    pintar();
    return d;
}

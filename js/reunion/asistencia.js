// 1.0.78 Asistencia: cuántos vinieron a cada reunión y la tabla del año de servicio para el S-88.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, toast } from "../comun/ui.js";
import { refrescar } from "../app.js";
const cfg = () => S.datos.cfg;
const dia = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 5);
export const asistencia = () => (cfg().asistencia ||= {});
const estado = { mes: null };
const iso2 = (a, m) => `${a}-${String(m).padStart(2, "0")}`;
/** Fecha real de cada reunión de esa semana. */
function fechas(mier) {
    const s = Sem.semanaDe(mier);
    return { entre: L.diaReunion(mier, s ? s.visita : (S.datos.servicios[mier] || {}).visita, dia()), finde: L.diaFinde(mier, diaF()) };
}
/** Las reuniones de un mes: [mier, cual, fecha]. */
function reunionesMes(a, m) {
    const res = [], mm = iso2(a, m);
    let w = Sem.miercolesDe(`${mm}-01`);
    for (let i = 0; i < 6; i++, w = L.masDias(w, 7)) {
        const f = fechas(w);
        for (const cual of ["entre", "finde"])
            if (f[cual].slice(0, 7) === mm && !Sem.asamblea(w) && !Sem.sinReunion(w, cual))
                res.push([w, cual, f[cual]]);
    }
    return res;
}
/** Para el S-88: número de reuniones con dato, total y promedio. */
export function resumenMes(a, m, cual) {
    const ns = reunionesMes(a, m).filter(([, c]) => c === cual).map(([w]) => Number((asistencia()[w] || {})[cual])).filter((n) => n > 0);
    const total = ns.reduce((x, y) => x + y, 0);
    return { reuniones: ns.length, total, promedio: ns.length ? Math.round(total / ns.length) : 0 };
}
/** Los 12 meses de un año de servicio (de septiembre de «inicio» a agosto del siguiente). */
export function filasAnio(inicio) {
    return Array.from({ length: 12 }, (_, i) => {
        const m = ((8 + i) % 12) + 1, a = m >= 9 ? inicio : inicio + 1;
        return { a, m, entre: resumenMes(a, m, "entre"), finde: resumenMes(a, m, "finde") };
    });
}
/** El promedio de los promedios de cada mes con datos (la última casilla del S-88). */
export function promedioAnio(filas, cual) {
    const ps = filas.filter((f) => f[cual].reuniones).map((f) => f[cual].promedio);
    return ps.length ? Math.round(ps.reduce((x, y) => x + y, 0) / ps.length) : 0;
}
function anioServicio(a, m) { return m >= 9 ? a + 1 : a; } // el año de servicio 2027 va de sept. 2026 a agosto 2027
export function vistaAsistencia(cont) {
    const id = idiomaActual();
    if (!estado.mes) {
        const { a, m } = L.partes(L.hoyIso());
        estado.mes = [a, m];
    }
    const [a, m] = estado.mes;
    const nav = el(`<div class="coord-mes asis-nav"><button class="btn" data-a="ant" aria-label="${esc(t("Mes anterior"))}">${ico("izq")}</button>
    <b class="asis-mes">${esc(L.mesTxt(m, id))} ${a}</b><button class="btn" data-a="sig" aria-label="${esc(t("Mes siguiente"))}">${ico("der")}</button></div>`);
    const mover = (d) => { if (!estado.mes)
        return; let [x, y] = estado.mes; y += d; if (y < 1) {
        y = 12;
        x--;
    } if (y > 12) {
        y = 1;
        x++;
    } estado.mes = [x, y]; refrescar(); };
    $("[data-a=ant]", nav).onclick = () => mover(-1);
    $("[data-a=sig]", nav).onclick = () => mover(1);
    cont.appendChild(nav);
    const c1 = el(`<section class="carta pad asis"><div class="ini-cab"><h2>${ico("hermanos")} ${esc(t("Asistencia de {m}", { m: L.mesTxt(m, id) }))}</h2></div>
    <p class="suave peq" style="margin-top:0">${esc(t("Apunta cuántos vinieron (en el Salón y por videoconferencia, todo junto)."))}</p><div class="asis-lista"></div><div class="asis-prom"></div></section>`);
    const hoy = L.hoyIso();
    const pintarProm = () => {
        const e = resumenMes(a, m, "entre"), f = resumenMes(a, m, "finde");
        $(".asis-prom", c1).innerHTML = `<div class="coord-kpis"><div><b>${e.promedio || "—"}</b><span>${esc(t("promedio entre semana"))}</span></div><div><b>${f.promedio || "—"}</b><span>${esc(t("promedio fin de semana"))}</span></div></div>`;
    };
    for (const [w, cual, f] of reunionesMes(a, m)) {
        const v = (asistencia()[w] || {})[cual] || "";
        const fila = el(`<label class="asis-fila ${cual}"><span class="esp"><b>${esc(L.fechaCorta(f, id))}</b> <span class="suave peq">${esc(cual === "entre" ? t("Entre semana") : t("Fin de semana"))}</span></span>
      <input type="number" min="0" inputmode="numeric" value="${esc(v)}" ${f > hoy ? "disabled" : ""} aria-label="${esc(t("Asistencia"))}"></label>`);
        $("input", fila).onchange = (e) => {
            const n = Math.max(0, Math.round(Number(/** @type {ControlFormulario} */ e.target.value) || 0));
            const d = (asistencia()[w] ||= {});
            if (n)
                d[cual] = n;
            else
                delete d[cual];
            if (!Object.keys(d).length)
                delete asistencia()[w];
            S.guardar("cfg");
            pintarProm();
        };
        $(".asis-lista", c1).appendChild(fila);
    }
    pintarProm();
    cont.appendChild(c1);
    // ---- tabla del año de servicio (S-88)
    const as = anioServicio(a, m);
    const c2 = el(`<section class="carta pad asis"><div class="ini-cab"><h2>${ico("grafica")} ${esc(t("Año de servicio {a} (S-88)", { a: as }))}</h2>
    <button class="btn peq" data-a="copiar">${ico("copia")}<span>${esc(t("Copiar"))}</span></button></div>
    <div class="tabla-scroll"><table class="asis-tabla"><thead><tr><th rowspan="2">${esc(t("Mes"))}</th><th colspan="3">${esc(t("Entre semana"))}</th><th colspan="3">${esc(t("Fin de semana"))}</th></tr>
    <tr><th>${esc(t("Reuniones"))}</th><th>${esc(t("Total"))}</th><th>${esc(t("Promedio"))}</th><th>${esc(t("Reuniones"))}</th><th>${esc(t("Total"))}</th><th>${esc(t("Promedio"))}</th></tr></thead><tbody></tbody></table></div></section>`);
    const lineas = [];
    for (const { a: aa, m: mm, entre: e, finde: f } of filasAnio(as - 1)) {
        const c = (x) => (x.reuniones ? `<td>${x.reuniones}</td><td>${x.total}</td><td><b>${x.promedio}</b></td>` : `<td class="suave">—</td><td class="suave">—</td><td class="suave">—</td>`);
        $("tbody", c2).appendChild(el(`<tr class="${aa === a && mm === m ? "act" : ""}"><td>${esc(L.mesTxt(mm, id))}</td>${c(e)}${c(f)}</tr>`));
        if (e.reuniones || f.reuniones)
            lineas.push(`${L.mesTxt(mm, id)} ${aa}: ${t("entre semana")} ${e.reuniones}/${e.total}/${e.promedio} · ${t("fin de semana")} ${f.reuniones}/${f.total}/${f.promedio}`);
    }
    $("[data-a=copiar]", c2).onclick = async () => {
        const txt = [t("Asistencia, año de servicio {a}", { a: as }), t("(reuniones / total / promedio)"), ...lineas].join("\n");
        try {
            await navigator.clipboard.writeText(txt);
            toast(t("Copiado."));
        }
        catch {
            toast(t("No se ha podido copiar."), { error: true });
        }
    };
    cont.appendChild(c2);
}

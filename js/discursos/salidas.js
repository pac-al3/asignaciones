// 1.0.196 Discursos fuera: qué día va un orador de la congregación a otra. Ese día queda como que estará fuera, así que
// ningún apartado le propone para nada, y al apuntarlo se avisa de lo que ya tuviera puesto aquí.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as X from "./discursos-datos.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, toast, dialogo } from "../comun/ui.js";
import { refrescar } from "../app.js";
import { loQueMeToca } from "../aplicacion/yo.js";
import { datos, guardar, haceTxt } from "./discursos.js";
import { todasLasCong } from "./congregaciones.js";
const fecha = (f) => L.fechaCorta(f, idiomaActual());
const hermano = (n) => L.buscarHermano(S.datos.hermanos, n);
/** Lo que ese hermano ya tiene puesto aquí ese día. */
export function choquesSalida(nombre, f) {
    const hoy = L.hoyIso();
    if (!nombre || !f || f < hoy)
        return [];
    const mier = L.masDias(f, 2 - L.diaSemana(f)), delFinde = L.diaFinde(mier, Number(S.datos.cfg.dia_finde ?? 5)) === f, dos = t("Las dos reuniones de esa semana");
    const semanas = Math.ceil(L.diasEntre(hoy, f) / 7) + 1;
    return [...new Set(loQueMeToca(nombre, semanas).filter((x) => !x.salida && (x.fecha === f
            || (delFinde && x.detalle === dos && L.masDias(x.fecha, 2 - L.diaSemana(x.fecha)) === mier))).map((x) => x.que))];
}
/** Pone o quita ese día en «Cuándo estará fuera» de su ficha. */
export function marcarFuera(nombre, f, si) {
    const h = hermano(nombre);
    if (!h)
        return;
    const resto = (h.fuera || []).filter(([a, b]) => a !== f || b !== f);
    h.fuera = si ? [...resto, [f, f]] : resto;
    S.guardar("hermanos");
}
/** Los próximos discursos fuera, debajo de los de aquí. */
export function vistaSalidas(cont, D) {
    const hoy = L.hoyIso(), l = (D.salidas || []).filter((x) => x.f >= hoy).sort((a, b) => a.f.localeCompare(b.f));
    if (!l.length)
        return;
    const c = el(`<section class="carta pad disc-prox disc-salidas"><div class="ini-cab"><h2>${esc(t("Discursos en otras congregaciones"))}</h2></div><div class="disc-lista"></div></section>`);
    for (const x of l) {
        const choques = choquesSalida(x.o, x.f);
        const f = el(`<button type="button" data-id="${esc(x.id)}" class="disc-fila"><span class="disc-fecha"><b>${esc(fecha(x.f))}</b><i>${esc(x.f === hoy ? t("hoy") : haceTxt(x.f, hoy))}</i></span>
      <span class="disc-num">${x.n || "–"}</span><span class="disc-tit"><b>${esc(x.o)}</b><span class="suave">${esc([x.cong, x.n ? X.tituloDe(D, x.n) : ""].filter(Boolean).join(" · "))}</span>
      ${choques.length ? `<span class="disc-aviso rojo">${ico("error")}${esc(t("Ese día aquí tiene: {l}.", { l: choques.join(", ") }))}</span>` : ""}</span></button>`);
        f.onclick = () => apuntarSalida(x);
        $(".disc-lista", c).appendChild(f);
    }
    cont.appendChild(c);
}
/** Apuntar un discurso fuera, o cambiarlo. */
export function apuntarSalida(x) {
    const D = datos(), hoy = L.hoyIso();
    const domingo = L.masDias(hoy, 6 - L.diaSemana(hoy));
    // primero los que dan discursos fuera; luego los demás ancianos y siervos
    const posibles = S.datos.hermanos.lista.filter((h) => !h.situacion && h.activo !== false && (h.discursos || ["anciano", "siervo"].includes(h.privilegio || "")));
    const orden = (h) => (h.discursos === "fuera" ? 0 : h.discursos ? 1 : 2);
    posibles.sort((a, b) => orden(a) - orden(b) || a.nombre.localeCompare(b.nombre));
    const nombres = posibles.map((h) => h.nombre);
    if (x && !nombres.some((n) => L.clave(n) === L.clave(x.o)))
        nombres.unshift(x.o);
    const cuerpo = el(`<div class="disc-ver disc-salida"><label>${esc(t("Quién va"))}<select data-c="o"><option value="">${esc(t("Elige al orador…"))}</option>
      ${nombres.map((n) => `<option value="${esc(n)}" ${x && L.clave(x.o) === L.clave(n) ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <label>${esc(t("Fecha"))}<input type="date" data-c="f" value="${esc(x?.f || domingo)}"></label>
    <label>${esc(t("A qué congregación"))}<input type="text" data-c="cong" list="disc-congs" autocomplete="off" value="${esc(x?.cong || "")}"></label>
    <datalist id="disc-congs">${todasLasCong(D).map((c) => `<option value="${esc(c.nombre)}"></option>`).join("")}</datalist>
    <label>${esc(t("Bosquejo (si lo sabes)"))}<input type="number" min="1" max="999" data-c="n" inputmode="numeric" value="${x?.n || ""}"></label>
    <div class="disc-avisos"></div></div>`);
    const v = (k) => $(`[data-c=${k}]`, cuerpo).value.trim();
    const pinta = () => {
        const z = $(".disc-avisos", cuerpo), o = v("o"), f = v("f");
        z.replaceChildren();
        if (!o || !f)
            return;
        const l = choquesSalida(o, f), otra = (D.salidas || []).find((y) => y.id !== x?.id && y.f === f && L.clave(y.o) === L.clave(o));
        if (otra)
            z.appendChild(el(`<div class="disc-aviso rojo">${ico("error")}<span>${esc(t("Ese día ya da un discurso en {c}.", { c: otra.cong }))}</span></div>`));
        if (l.length)
            z.appendChild(el(`<div class="disc-aviso rojo">${ico("error")}<span>${esc(t("Ese día aquí tiene: {l}. Si va, habrá que poner a otro.", { l: l.join(", ") }))}</span></div>`));
        else if (!otra && f >= hoy)
            z.appendChild(el(`<div class="disc-aviso bien">${ico("hecho")}<span>${esc(t("Bien: ese día no tiene nada puesto aquí."))}</span></div>`));
    };
    for (const k of ["o", "f"])
        $(`[data-c=${k}]`, cuerpo).onchange = pinta;
    const pie = [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                const o = v("o"), f = v("f"), cong = v("cong");
                if (!o) {
                    toast(t("Elige al orador."));
                    return;
                }
                if (!f) {
                    toast(t("Elige la fecha."));
                    return;
                }
                if (!cong) {
                    toast(t("Di a qué congregación va."));
                    return;
                }
                const h = hermano(o);
                if (h && h.discursos !== "fuera")
                    h.discursos = "fuera";
                if (x)
                    marcarFuera(x.o, x.f, false);
                marcarFuera(o, f, true);
                const E = datos(), nueva = { id: x?.id || X.nuevoId(), f, o, cong, n: Number(v("n")) || 0 };
                E.salidas = [...(E.salidas || []).filter((y) => y.id !== nueva.id), nueva];
                guardar(E);
                d.cerrar();
                refrescar();
                toast(t("Apuntado. Ese día Atril no le pondrá nada aquí."));
            } }];
    if (x)
        pie.unshift({ texto: t("Borrar"), clase: "peligro", accion: (d) => {
                marcarFuera(x.o, x.f, false);
                const E = datos();
                E.salidas = (E.salidas || []).filter((y) => y.id !== x.id);
                guardar(E);
                d.cerrar();
                refrescar();
            } });
    dialogo({ titulo: x ? t("Discurso fuera") : t("Apuntar discurso fuera"), cuerpo, pie, clase: "disc-dlg", lateral: x ? `.disc-fila[data-id="${x.id}"]` : true });
    pinta();
}

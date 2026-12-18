// 1.0.82 Reparto justo (Coordinación › Reparto): ausencias en un calendario, turnos de lectura, consejero y oraciones,
// y el seguimiento de los nuevos y los estudiantes que aún no están bautizados.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, toast } from "../comun/ui.js";
import { refrescar } from "../app.js";
const dia = () => Number(S.datos.cfg.dia_reunion ?? 2);
const activos = () => S.datos.hermanos.lista.filter((h) => h.activo !== false && !h.situacion);
export function vistaReparto(cont) {
    const hoy = L.hoyIso();
    cont.appendChild(cajaAusencias(hoy));
    cont.appendChild(cajaTurnos(hoy));
    cont.appendChild(cajaNuevos(hoy));
}
// ---------------------------------------------------------------- 5 ausencias
function cajaAusencias(hoy) {
    const id = idiomaActual();
    const c = el(`<section class="carta pad rep-aus"><div class="ini-cab"><h2>${ico("calendario")} ${esc(t("Quién no está"))}</h2>
    <button class="btn peq" data-a="nueva">${ico("mas1")}<span>${esc(t("Apuntar ausencia"))}</span></button></div>
    <p class="suave peq" style="margin:0 0 8px">${esc(t("Las próximas 10 semanas. Quien está fuera no recibe partes ni servicios esa semana."))}
    <span class="chip-aus">${esc(t("Fuera"))}</span> <span class="chip-aus suave">${esc(t("Solo puede algunas semanas"))}</span></p>
    <div class="rep-semanas"></div></section>`);
    const z = $(".rep-semanas", c);
    const lunes = Sem.miercolesDe(hoy);
    for (let i = 0; i < 10; i++) {
        const mier = L.masDias(lunes, 7 * i);
        const fuera = [], algunas = [];
        for (const h of activos()) {
            if (L.fueraEntre(h, L.masDias(mier, -2), L.masDias(mier, 4)))
                fuera.push(h.nombre);
            else if (!L.semanaDisponible(h, mier))
                algunas.push(h.nombre);
        }
        const f = el(`<div class="rep-sem ${fuera.length || algunas.length ? "" : "vacia"}"><span class="rep-f">${esc(L.rangoSemana(mier, id))}</span>
      <span class="rep-n">${fuera.map((n) => `<span class="chip-aus">${esc(n)}</span>`).join("")}${algunas.map((n) => `<span class="chip-aus suave" title="${esc(t("Solo puede algunas semanas"))}">${esc(n)}</span>`).join("")}
      ${fuera.length || algunas.length ? "" : `<span class="suave peq">${esc(t("Están todos"))}</span>`}</span></div>`);
        z.appendChild(f);
    }
    $("[data-a=nueva]", c).onclick = () => nuevaAusencia();
    return c;
}
function nuevaAusencia() {
    const lista = activos().sort((a, b) => a.nombre.localeCompare(b.nombre));
    const cuerpo = el(`<div style="display:grid;gap:10px">
    <label class="campo"><span>${esc(t("Quién"))}</span><select class="quien"><option value="">${esc(t("Elige…"))}</option>${lista.map((h) => `<option>${esc(h.nombre)}</option>`).join("")}</select></label>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><label class="campo"><span>${esc(t("Desde"))}</span><input type="date" class="desde" value="${L.hoyIso()}"></label>
    <label class="campo"><span>${esc(t("Hasta"))}</span><input type="date" class="hasta" value="${L.hoyIso()}"></label></div>
    <p class="suave peq" style="margin:0">${esc(t("Si ya tiene partes o servicios esos días, te aviso en «Esta semana» para cambiarlos."))}</p></div>`);
    $(".desde", cuerpo).onchange = (e) => { const h = /** @type {ControlFormulario} */ $(".hasta", cuerpo); if (h.value < /** @type {ControlFormulario} */ e.target.value)
        h.value = /** @type {ControlFormulario} */ e.target.value; };
    dialogo({ titulo: t("Apuntar ausencia"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const h = L.buscarHermano(S.datos.hermanos, /** @type {ControlFormulario} */ $(".quien", cuerpo).value);
                    let a = /** @type {ControlFormulario} */ $(".desde", cuerpo).value, b = /** @type {ControlFormulario} */ $(".hasta", cuerpo).value || a;
                    if (!h || !a)
                        return toast(t("Elige quién y desde qué día."));
                    if (b < a)
                        [a, b] = [b, a];
                    h.fuera = [...(h.fuera || []).filter(([, q]) => q >= L.masDias(L.hoyIso(), -60)), [a, b]];
                    S.guardar("hermanos");
                    d.cerrar();
                    toast(t("Apuntado: {n} estará fuera.", { n: h.nombre }));
                    refrescar();
                } }] });
}
// ---------------------------------------------------------------- 13, 14, 21 turnos
/** Cuándo hizo cada uno ese rol: {clave: [fechas…]} (programas + historial; la oración también de Servicios). */
function fechasDe(rol) {
    const roles = L.rolesPorPersona(S.todosLosProgramas(), S.datos.historial);
    const r = {};
    for (const [k, l] of Object.entries(roles))
        for (const [f, rr] of l)
            if (rr === rol)
                (r[k] ||= new Set()).add(f);
    if (rol === "oracion")
        for (const [mier, sv] of Object.entries(S.datos.servicios || {})) {
            for (const n of (sv && sv.oracion) || [])
                if (n)
                    (r[L.clave(n)] ||= new Set()).add(mier);
            for (const n of (sv && sv.finde && sv.finde.oracion) || [])
                if (n)
                    (r[L.clave(n)] ||= new Set()).add(L.masDias(mier, 3));
        }
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [...v].sort()]));
}
export function turnos(rol, hoy = L.hoyIso()) {
    const fs = fechasDe(rol);
    const hace = L.masDias(hoy, -365);
    return activos().filter((h) => rol === "oracion" ? L.puedePuesto(h, "oracion") : L.puede(h, rol, "P"))
        .map((h) => {
        const l = fs[L.clave(h.nombre)] || [];
        const antes = l.filter((f) => f <= hoy);
        return { h, ultima: antes.at(-1) || "", proxima: l.find((f) => f > hoy) || "", veces: antes.filter((f) => f >= hace).length };
    })
        .sort((a, b) => (a.proxima ? 1 : 0) - (b.proxima ? 1 : 0) || (a.ultima || "").localeCompare(b.ultima || "") || a.veces - b.veces || a.h.nombre.localeCompare(b.h.nombre));
}
function cajaTurnos(hoy) {
    const id = idiomaActual();
    const c = el(`<section class="carta pad rep-turnos"><div class="ini-cab"><h2>${ico("balanza")} ${esc(t("Turnos"))}</h2></div>
    <p class="suave peq" style="margin:0 0 8px">${esc(t("Primero, quien hace más tiempo que no lo tiene. Al rellenar, Atril sigue este orden."))}</p>
    <div class="segmento rep-seg"><button data-r="lectura">${esc(t("Lectura"))}</button><button data-r="consejero">${esc(t("Consejero"))}</button><button data-r="oracion">${esc(t("Oraciones"))}</button></div>
    <div class="rep-lista"></div></section>`);
    let rol = "lectura", todos = false;
    const pinta = () => {
        $$("[data-r]", c).forEach((b) => b.classList.toggle("activa", b.dataset.r === rol));
        const l = turnos(rol, hoy);
        const z = $(".rep-lista", c);
        z.innerHTML = "";
        if (!l.length) {
            z.appendChild(el(`<p class="suave">${esc(t("Nadie tiene marcado esto en su ficha."))}</p>`));
            return;
        }
        const meses = (f) => Math.floor(L.diasEntre(f, hoy) / 30);
        for (const x of todos ? l : l.slice(0, 8)) {
            const txt = x.proxima ? t("Ya tiene el {f}", { f: L.fechaCorta(x.proxima, id) })
                : !x.ultima ? t("Nunca (o hace más de un año)") : t("Hace {n} meses · {v} en el último año", { n: meses(x.ultima), v: x.veces });
            z.appendChild(el(`<div class="rep-fila ${x.proxima ? "tiene" : !x.ultima || meses(x.ultima) >= 6 ? "toca" : ""}"><b>${esc(x.h.nombre)}</b><span class="suave peq">${esc(txt)}</span></div>`));
        }
        if (!todos && l.length > 8) {
            const b = el(`<button class="btn enlace peq">${esc(t("Ver a todos ({n})", { n: l.length }))}</button>`);
            b.onclick = () => { todos = true; pinta(); };
            z.appendChild(b);
        }
    };
    $$("[data-r]", c).forEach((b) => b.onclick = () => { rol = b.dataset.r; todos = false; pinta(); });
    pinta();
    return c;
}
// ---------------------------------------------------------------- 7, 38 nuevos y estudiantes
export function nuevos(hoy = L.hoyIso()) {
    const roles = L.rolesPorPersona(S.todosLosProgramas(), S.datos.historial);
    const hace = L.masDias(hoy, -183);
    return activos().filter((h) => h.nuevo_desde || ["no_bautizado", "estudiante"].includes(h.privilegio))
        .map((h) => {
        const l = (roles[L.clave(h.nombre)] || []).filter(([, r]) => L.GRUPO_ROL[r] === "estudiante" || r === "ayudante");
        const antes = l.filter(([f]) => f <= hoy);
        return { h, ult: antes.at(-1) || null, prox: l.find(([f]) => f > hoy) || null, n: antes.filter(([f]) => f >= hace).length, tipos: [...new Set(antes.slice(-4).map(([, r]) => r))] };
    })
        .sort((a, b) => (a.prox ? 1 : 0) - (b.prox ? 1 : 0) || ((a.ult || [""])[0]).localeCompare((b.ult || [""])[0]));
}
function cajaNuevos(hoy) {
    const id = idiomaActual();
    const l = nuevos(hoy);
    const c = el(`<section class="carta pad rep-nuevos"><div class="ini-cab"><h2>${ico("estrella")} ${esc(t("Nuevos y estudiantes"))}</h2></div>
    <p class="suave peq" style="margin:0 0 8px">${esc(t("Los no bautizados y los marcados como nuevos o que vuelven: sus partes de los últimos 6 meses y la siguiente."))}</p><div class="rep-lista"></div></section>`);
    const z = $(".rep-lista", c);
    if (!l.length)
        z.appendChild(el(`<p class="suave">${esc(t("No hay nadie nuevo ni sin bautizar."))}</p>`));
    for (const x of l) {
        const et = x.h.nuevo_desde ? `<span class="chip-rev">${esc(x.h.sexo === "M" ? t("Nueva") : t("Nuevo"))}</span>` : "";
        const txt = [x.prox ? t("Próxima: {f} ({r})", { f: L.fechaCorta(x.prox[0], id), r: L.rolTxt(x.prox[1], id) }) : t("Sin parte próxima"),
            x.ult ? t("Última: {f} ({r})", { f: L.fechaCorta(x.ult[0], id), r: L.rolTxt(x.ult[1], id) }) : t("Aún no ha tenido ninguna"),
            t("{n} en 6 meses", { n: x.n })].join(" · ");
        z.appendChild(el(`<div class="rep-fila ${x.prox ? "tiene" : "toca"}"><b>${esc(x.h.nombre)} ${et}</b><span class="suave peq">${esc(txt)}</span></div>`));
    }
    return c;
}

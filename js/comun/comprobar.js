// Comprobación antes de imprimir: al lado del PDF, qué está bien y qué hay que mirar (huecos, nombres, choques…).
import * as L from "./logica.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $ } from "./ui.js";
const dia = () => Number(S.datos.cfg.dia_reunion ?? 2);
const NIVEL = { error: 0, aviso: 1 };
/** Lo que hay que mirar en el programa de un mes. Devuelve [{nivel, semana, quien, texto}]. */
export function comprobarPrograma(p) {
    const id = idiomaActual();
    const res = [];
    const progs = S.todosLosProgramas();
    const uso = L.usoPorPersona(progs, S.datos.historial);
    const roles = L.rolesPorPersona(progs, S.datos.historial);
    const conAux = S.datos.cfg.sala_auxiliar !== false;
    for (const s of p.semanas) {
        if (s.asamblea || Sem.asamblea(s.fecha))
            continue;
        const semana = L.textoDia(s.fecha, s.visita, { idioma: id, mayuscula: true, diaNormal: dia() });
        // huecos sin nadie (las oraciones van en Servicios)
        const vacios = L.huecos(s, conAux).filter(([dic, k, rol]) => rol !== "oracion" && !(dic[k] || "").trim());
        for (const [dic, , rol, sala] of vacios) {
            let que = dic.titulo ? dic.titulo.replace(/^\d+\.\s*/, "").replace(/\s*\(.*$/, "") : L.rolTxt(rol, id);
            if (rol === "ayudante")
                que = t("Ayudante de «{p}»", { p: que });
            res.push({ f: s.fecha, nivel: "error", semana, quien: t("Sin nadie"), texto: que + (sala === "A" ? ` · ${t("Sala auxiliar")}` : "") });
        }
        for (const [dic, k, rol] of L.huecos(s, conAux)) {
            const n = (dic[k] || "").trim();
            if (!n || rol === "oracion" || /circuit/i.test(n))
                continue;
            if (!L.buscarHermano(S.datos.hermanos, n))
                res.push({ f: s.fecha, nivel: "aviso", semana, quien: n, texto: t("no está en Hermanos: ¿está bien escrito?") });
            // el ayudante, del mismo sexo que el estudiante
            if (rol === "ayudante") {
                const est = L.buscarHermano(S.datos.hermanos, dic[k === "p2" ? "p" : "a"] || "");
                const ayu = L.buscarHermano(S.datos.hermanos, n);
                if (est && ayu && est.sexo && ayu.sexo && est.sexo !== ayu.sexo)
                    res.push({ f: s.fecha, nivel: "aviso", semana, quien: n, texto: t("es ayudante de {e} (hermano y hermana): ¿son familia?", { e: est.nombre }) });
            }
        }
        for (const [tipo, n, texto] of L.avisosSemana(s, uso, S.datos.hermanos, { serv: S.datos.servicios[s.fecha] || {}, roles, idioma: id,
            oracion_final_en_reunion: !!S.datos.cfg.oracion_final_en_reunion })) {
            res.push({ f: s.fecha, nivel: ["doble", "servicio"].includes(tipo) ? "error" : "aviso", semana, quien: n, texto });
        }
    }
    return res.sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : NIVEL[a.nivel] - NIVEL[b.nivel]));
}
/** El panel de la izquierda: «Todo bien» o la lista de lo que hay que mirar. */
export function panelComprobacion(items, { titulo = t("Comprobación") } = {}) {
    const errores = items.filter((x) => x.nivel === "error").length;
    const avisos = items.length - errores;
    const caja = el(`<aside class="comprobacion">
    <div class="cp-cab ${items.length ? (errores ? "mal" : "regular") : "bien"}">${ico(items.length ? "error" : "hecho")}
      <div><b>${esc(items.length ? (errores ? t("Hay cosas que corregir") : t("Revisa estos detalles")) : t("Todo bien"))}</b>
      <span class="peq">${esc(items.length ? [errores ? t("{n} errores", { n: errores }) : "", avisos ? t("{n} avisos", { n: avisos }) : ""].filter(Boolean).join(" · ") : t("Nombres, huecos y choques comprobados."))}</span></div></div>
    <div class="cp-lista"></div>
    <p class="suave peq cp-nota">${esc(t("Compáralo con el PDF. Si algo está mal, cámbialo y vuelve a abrir el PDF."))}</p></aside>`);
    const lista = $(".cp-lista", caja);
    let semana = null;
    for (const x of items) {
        if (x.semana !== semana) {
            semana = x.semana;
            lista.appendChild(el(`<div class="cp-semana">${esc(semana)}</div>`));
        }
        lista.appendChild(el(`<div class="cp-item ${x.nivel}"><span class="cp-punto"></span><div><b>${esc(x.quien)}</b> <span>${esc(x.texto)}</span></div></div>`));
    }
    if (!items.length)
        $(".cp-nota", caja).textContent = t("Aun así, échale un vistazo al PDF antes de imprimir.");
    return caja;
}
/** Junta el panel y la vista del PDF: el PDF a la derecha (debajo en el móvil). */
export function conComprobacion(vista, items) {
    const caja = el(`<div class="pdf-comprobar"></div>`);
    caja.appendChild(panelComprobacion(items));
    const der = el(`<div class="pc-pdf"></div>`);
    der.appendChild(vista);
    caja.appendChild(der);
    return caja;
}

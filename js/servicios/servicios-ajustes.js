// Configuración de la tabla y capacidades de los hermanos.
import { refrescar } from "../app.js";
import * as L from "../comun/logica.js";
import { $, $$, confirmar, dialogo, el, esc, ico, toast } from "../comun/ui.js";
import * as S from "../datos/store.js";
import { idiomaActual, t } from "../idiomas/i18n.js";
import { COLORES, PT, SITIOS, cada, cfg, diaF, guardar } from "./servicios-base.js";
import { datosServicios } from "./servicios-pdf.js";
// ---------------------------------------------------------------- 1.0.99 diseño de la tabla
// Cuántos hay de cada puesto (cfg.puestos2), en qué orden van las columnas (cfg.serv_orden) y cómo se llaman
// (cfg.serv_nombres). Se ve igual en la tabla, en el móvil, al rellenar y en el PDF.
// 1.0.136: qué columnas se quitan de la vista (cfg.serv_ocultas), sin tocar los nombres ni el reparto.
export function disenoTabla() {
    const cuerpo = el(`<div class="serv-diseno">
    <p class="suave" style="margin-top:0">${esc(t("Elige cuántos hacen falta de cada cosa, en qué orden van las columnas y cómo se llaman. Se ve igual en la tabla, al rellenar y en el PDF."))} ${esc(t("Si quitas una columna, solo se esconde: sus nombres se guardan y se sigue repartiendo."))}</p>
    <label class="sd-cada carta pad"><input type="checkbox" ${cada() ? "checked" : ""}>
      <span><b>${esc(t("Cada reunión, otros hermanos"))}</b><span class="suave peq">${esc(t("Acomodadores, micros, vídeo y plataforma: el miércoles unos y el sábado otros. Quien sirve en una reunión (también la oración o la lectura) no repite en la siguiente."))}</span></span></label>
    <div class="sd-lista"></div><div class="sd-aviso"></div></div>`);
    const lista = $(".sd-lista", cuerpo);
    $(".sd-cada input", cuerpo).onchange = async (e) => { if (!(await cambiarCadaReunion(/** @type {HTMLInputElement} */ e.target.checked))) /** @type {HTMLInputElement} */
        e.target.checked = cada(); };
    const orden = () => { const e = (cfg().serv_orden || []).filter((x) => L.ORDEN_PUESTOS.includes(x)); return [...new Set([...e, ...L.ORDEN_PUESTOS])]; };
    const ponerN = (pu, v) => { cfg().puestos2 = { ...(cfg().puestos2 || {}), [pu]: Math.max(0, Math.min(L.MAX_PUESTOS[pu], v)) }; };
    /** Quita una columna de la vista o la vuelve a poner. */
    const ponerQuitada = (pu, si) => {
        const otras = L.columnasQuitadas(cfg()).filter((x) => x !== pu);
        if (si)
            otras.push(pu);
        if (otras.length)
            cfg().serv_ocultas = otras;
        else
            delete cfg().serv_ocultas;
        S.guardar("cfg");
        pinta();
        $(`.sd-fila[data-pu=${pu}] [data-a=${si ? "poner" : "quitar"}]`, lista)?.focus();
    };
    const pinta = () => {
        lista.innerHTML = "";
        const n = L.cuantos(cfg()), o = orden(), quitadas = L.columnasQuitadas(cfg()), aLaVista = L.ordenPuestos(cfg());
        o.forEach((pu, k) => {
            const fijo = pu === "oracion";
            const quitada = quitadas.includes(pu), ultima = aLaVista.length === 1 && aLaVista[0] === pu;
            const nota = quitada ? t("Quitada de la tabla. Se sigue repartiendo.") : fijo ? t("2 en cada reunión (inicio y conclusión)") : pu === "audio" ? (n.audio === 2 ? t("Uno al vídeo y otro al sonido") : n.audio === 1 ? t("Solo sonido") : t("No sale en la tabla"))
                : n[pu] ? "" : t("No sale en la tabla");
            const f = el(`<div class="sd-fila ${quitada || (!fijo && !n[pu]) ? "oculta" : ""}" style="--c:${COLORES[pu]}" data-pu="${pu}">
        <span class="sd-color"></span>
        <div class="sd-nombre"><input type="text" maxlength="24" value="${esc((cfg().serv_nombres || {})[pu] || "")}" placeholder="${esc(L.puestoTxt(pu, idiomaActual()))}" aria-label="${esc(t("Nombre de la columna"))}">
          <span class="suave peq">${esc(nota)}</span>
          ${quitada ? `<button type="button" class="btn enlace peq" data-a="poner">${esc(t("Volver a poner"))}</button>`
                : aLaVista.includes(pu) ? `<button type="button" class="btn enlace peq" data-a="quitar" ${ultima ? `disabled title="${esc(t("Tiene que quedar al menos una columna."))}"` : ""}>${esc(t("Quitar columna"))}</button>` : ""}</div>
        <div class="sd-n">${fijo ? `<b>2</b>` : `<button class="btn peq icono-solo" data-a="menos" aria-label="${esc(t("Uno menos"))}">−</button><b>${n[pu]}</b><button class="btn peq icono-solo" data-a="mas" aria-label="${esc(t("Uno más"))}">+</button>`}</div>
        <div class="sd-mover"><button class="btn peq icono-solo" data-a="sube" ${k === 0 ? "disabled" : ""} aria-label="${esc(t("Subir"))}">${ico("arriba")}</button><button class="btn peq icono-solo" data-a="baja" ${k === o.length - 1 ? "disabled" : ""} aria-label="${esc(t("Bajar"))}">${ico("abajo")}</button></div></div>`);
            $("input", f).onchange = (e) => {
                const v = /** @type {ControlFormulario} */ e.target.value.trim();
                const nn = { ...(cfg().serv_nombres || {}) };
                if (v && v !== L.puestoTxt(pu, idiomaActual()))
                    nn[pu] = v;
                else
                    delete nn[pu];
                cfg().serv_nombres = nn;
                S.guardar("cfg");
            };
            const bq = $("[data-a=quitar], [data-a=poner]", f);
            if (bq)
                bq.onclick = () => ponerQuitada(pu, !quitada);
            if (!fijo) {
                $("[data-a=menos]", f).onclick = () => { ponerN(pu, n[pu] - 1); S.guardar("cfg"); pinta(); };
                $("[data-a=mas]", f).onclick = () => { ponerN(pu, n[pu] + 1); S.guardar("cfg"); pinta(); };
                /** @type {HTMLButtonElement | ControlFormulario} */ $("[data-a=menos]", f).disabled = n[pu] <= 0 || (ultima && n[pu] === 1);
                /** @type {HTMLButtonElement | ControlFormulario} */ $("[data-a=mas]", f).disabled = n[pu] >= L.MAX_PUESTOS[pu];
            }
            const mover = (d) => { const oo = orden(); [oo[k], oo[k + d]] = [oo[k + d], oo[k]]; cfg().serv_orden = oo; S.guardar("cfg"); pinta(); };
            $("[data-a=sube]", f).onclick = () => mover(-1);
            $("[data-a=baja]", f).onclick = () => mover(1);
            // 1.0.100: dónde va cada acomodador (en pequeño: Entrada / Auditorio); se adapta a cuántos haya
            if (pu === "acomodador" && n.acomodador > 0) {
                const sit = L.sitiosAcomodador(cfg());
                const caja = el(`<div class="sd-sitios"><label class="check peq"><input type="checkbox" ${sit ? "checked" : ""}> ${esc(t("Poner dónde va cada uno (Entrada / Auditorio)"))}</label>
          ${sit ? `<div class="sd-chips">${sit.map((x, i) => `<button class="btn peq" data-i="${i}" title="${esc(t("Toca para cambiarlo"))}">${i + 1}. ${esc(t(SITIOS[x]))}</button>`).join("")}</div>` : ""}</div>`);
                $("input", caja).onchange = (e) => { if ( /** @type {HTMLInputElement} */e.target.checked)
                    cfg().acom_sitios = true;
                else
                    delete cfg().acom_sitios; S.guardar("cfg"); pinta(); };
                $$("[data-i]", caja).forEach((b) => {
                    b.onclick = () => {
                        const v = [...(sit || [])];
                        const i = Number(b.dataset.i);
                        v[i] = v[i] === "entrada" ? "auditorio" : "entrada";
                        cfg().acom_sitios = v;
                        S.guardar("cfg");
                        pinta();
                    };
                });
                $(".sd-nombre", f).appendChild(caja);
            }
            lista.appendChild(f);
        });
    };
    pinta();
    // con plantilla propia del PDF: que sepa que tiene que poner las casillas nuevas
    import("../comun/plantillas.js").then((P) => {
        if (!P.propia("servicios"))
            return;
        const av = el(`<div class="carta pad sd-propia"><p class="peq" style="margin:0 0 8px">${esc(t("Usáis vuestra propia plantilla del PDF. Si añades más acomodadores o micros, pon también sus casillas en la plantilla (Acomodador 4, Micros 3…)."))} ${esc(P.propia("servicios").fondo ? t("Si quitas una columna, sus nombres tampoco salen en vuestro PDF, pero el título impreso en vuestra hoja se queda.") : t("Si quitas una columna, tampoco sale en vuestro PDF."))}</p>
      <button class="btn peq">${ico("pdf")}<span>${esc(t("Abrir la plantilla"))}</span></button></div>`);
        $("button", av).onclick = () => { d.cerrar(true); import("../comun/editor-plantilla.js").then((E) => E.elegirPlantilla("servicios", { datos: datosServicios })); };
        $(".sd-aviso", cuerpo).appendChild(av);
    });
    const d = dialogo({ titulo: t("Diseño de la tabla"), cuerpo, clase: "dlg-serv-diseno", pie: [
            { texto: t("Como venía"), accion: () => { delete cfg().puestos2; delete cfg().serv_orden; delete cfg().serv_ocultas; delete cfg().serv_nombres; delete cfg().acom_sitios; S.guardar("cfg"); pinta(); toast(t("Vuelve a estar como venía.")); } },
            { texto: t("Listo"), clase: "acento", valor: true }
        ], alCerrar: () => refrescar() });
}
// ---------------------------------------------------------------- 1.0.100 cada reunión, otros hermanos
/** Activa o quita «Cada reunión, otros hermanos». Devuelve si se ha cambiado. */
export async function cambiarCadaReunion(si) {
    if (si === cada())
        return true;
    if (si) {
        // lo ya pasado: el sábado fueron los mismos que el miércoles (así se ve igual que fue)
        const hoy = L.hoyIso();
        for (const [mier, sv] of Object.entries(S.datos.servicios)) {
            if (!sv || L.diaFinde(mier, diaF()) >= hoy)
                continue;
            for (const pu of L.PUESTOS_DIVIDIBLES)
                if ((sv[pu] || []).some(Boolean) && !(sv.finde || {})[pu])
                    (sv.finde ||= {})[pu] = [...(sv[pu] || [])];
        }
        cfg().serv_cada_reunion = true;
        S.guardar("cfg");
        guardar();
        refrescar();
        toast(t("Hecho. Pulsa «Rellenar» para poner a los del sábado."));
        return true;
    }
    if (!(await confirmar(t("Cada reunión, otros hermanos"), t("¿Volver a poner los mismos hermanos el miércoles y el sábado? Se quedan los del miércoles; los del sábado solo se usan donde el miércoles no hay nadie."), { si: t("Volver a los mismos") })))
        return false;
    cfg().serv_cada_reunion = false;
    L.migrarServicios(S.datos.servicios, cfg());
    S.guardar("cfg");
    guardar();
    refrescar();
    return true;
}
// ---------------------------------------------------------------- quién puede
export function quienPuede() {
    const cuerpo = el(`<div>
    <p class="suave peq" style="margin:0 0 4px">${esc(t("Cuántos hacen falta de cada cosa se elige en «Diseño de la tabla»."))} <button class="btn enlace peq" data-a="diseno">${esc(t("Abrir"))}</button></p>
    <p class="suave peq" style="margin:0 0 8px">${esc(t("Toca una casilla para marcarla o quitarla. Acomodador: solo varones bautizados, siervos ministeriales y ancianos."))}</p>
    <div class="carta tabla-resp"><table><thead><tr><th>${esc(t("Nombre"))}</th>${L.CAPACIDADES.map((pu) => `<th>${esc(PT(pu, true))}</th>`).join("")}</tr></thead><tbody></tbody></table></div></div>`);
    $("[data-a=diseno]", cuerpo).onclick = () => { dq.cerrar(); disenoTabla(); };
    const tb = $("tbody", cuerpo);
    const hs = S.datos.hermanos.lista.filter((h) => !h.situacion && (h.sexo === "H" || Object.values(h.servicios || {}).some(Boolean)))
        .sort((x, y) => x.nombre.localeCompare(y.nombre));
    for (const h of hs) {
        const tr = el(`<tr><td>${esc(h.nombre)}</td></tr>`);
        for (const pu of L.CAPACIDADES) {
            const td = el(`<td class="c"></td>`);
            if (!L.puedeSerPuesto(h, pu)) {
                td.className = "c no";
                td.textContent = "—";
                td.title = t("Solo varones bautizados, siervos ministeriales y ancianos");
                tr.appendChild(td);
                continue;
            }
            const pintar = () => { const si = L.puedePuesto(h, pu); td.className = "c " + (si ? "si" : "no"); td.textContent = si ? "✓" : "○"; };
            pintar();
            td.onclick = () => { L.ponerPuesto(h, pu, !L.puedePuesto(h, pu)); S.guardar("hermanos"); pintar(); };
            tr.appendChild(td);
        }
        tb.appendChild(tr);
    }
    if (!hs.length)
        tb.appendChild(el(`<tr><td colspan="8" class="suave">${esc(t("Aún no hay hermanos en la lista."))}</td></tr>`));
    const dq = dialogo({ titulo: t("Quién puede"), cuerpo, ancho: true, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}

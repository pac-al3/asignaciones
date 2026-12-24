// 1.0.96 Administración de Atril: solo el creador de Atril y quien él autorice (lo comprueba el servidor).
// Todas las congregaciones, quién está en cada una (por su correo), permisos, quitar, borrar y cuentas sin congregación.
import * as N from "./nube.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, confirmar, toast } from "../comun/ui.js";
import { textoTareas, PERFILES, botonVolver } from "../app.js";
const TAREAS = N.TAREAS;
const fecha = (x) => (x ? new Date(x).toLocaleDateString(idiomaActual() === "va" ? "ca-ES-valencia" : "es-ES", { day: "numeric", month: "short", year: "numeric" }) : "—");
export function paginaAdmin(cont) {
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Administración de Atril"))}</h1>
    <span class="suave peq">${esc(t("Todas las congregaciones y cuentas de Atril"))}</span></div></div>`));
    $(".barra", cont).prepend(botonVolver());
    const caja = el(`<div class="admin-app"><p class="suave">${esc(t("Cargando…"))}</p></div>`);
    cont.appendChild(caja);
    pintar(caja);
}
async function pintar(caja) {
    let r;
    try {
        if (!(await N.soyAdminApp()))
            throw new Error("Eso solo lo puede hacer el administrador de Atril.");
        r = await N.adminResumen();
    }
    catch (e) {
        caja.innerHTML = "";
        caja.appendChild(el(`<div class="carta pad"><p style="margin:0">${esc(t(e.message || String(e)))}</p></div>`));
        return;
    }
    const otra = () => pintar(caja);
    const l = r.congregaciones || [], sueltas = r.sueltas || [];
    const cuentas = new Set([...l.flatMap((c) => c.miembros.map((m) => m.usuario)), ...sueltas.map((x) => x.usuario)]).size;
    caja.innerHTML = "";
    caja.appendChild(el(`<div class="admin-cifras">
    <div class="carta pad"><b>${l.length}</b><span>${esc(t("Congregaciones"))}</span></div>
    <div class="carta pad"><b>${cuentas}</b><span>${esc(t("Cuentas"))}</span></div>
    <div class="carta pad"><b>${sueltas.length}</b><span>${esc(t("Sin congregación"))}</span></div></div>`));
    const cg = el(`<div class="carta pad"><h2>${esc(t("Congregaciones"))}</h2>
    <p class="suave peq">${esc(t("El nombre solo lo ves tú si la congregación se creó después de la versión 1.0.96; de las anteriores ves quién es el responsable."))}</p></div>`);
    if (!l.length)
        cg.appendChild(el(`<p class="suave">${esc(t("Aún no hay ninguna."))}</p>`));
    for (const c of l) {
        const resp = c.miembros.filter((m) => m.admin).map((m) => m.correo || "?").join(", ");
        const d = el(`<details class="admin-cong"><summary><div style="flex:1;min-width:0"><b>${esc(c.nombre || t("Congregación sin nombre"))}</b>${c.numero ? ` <span class="suave peq">nº ${esc(c.numero)}</span>` : ""}
      <div class="suave peq">${esc(t("{n} con cuenta", { n: c.miembros.length }))} · ${esc(t("creada el {f}", { f: fecha(c.creada) }))}${c.actualizado ? " · " + esc(t("último cambio el {f}", { f: fecha(c.actualizado) })) : ""}</div>
      <div class="suave peq">${esc(t("Responsable: {r}", { r: resp || "—" }))}</div></div></summary>
      <div class="admin-miembros"></div>
      <div class="botones"><button class="btn peq peligro" data-a="borrar">${ico("papelera")}<span>${esc(t("Borrar congregación"))}</span></button></div></details>`);
        const lm = $(".admin-miembros", d);
        for (const m of c.miembros) {
            const f = el(`<div class="miembro"><div style="flex:1;min-width:0"><b>${esc(m.correo || t("Sin correo (entró con el código)"))}</b>
        ${m.admin ? `<span class="chip-resp">${esc(t("Responsable"))}</span>` : ""}
        <div class="suave peq">${esc(m.perfil === "pendiente" && !m.admin ? t("esperando permiso") : textoTareas(m.perfil))} · ${esc(t("visto el {f}", { f: fecha(m.visto) }))}</div></div>
        <div class="botones"><button class="btn peq" data-a="perm">${esc(t("Permisos"))}</button>
        <button class="btn peq peligro" data-a="quitar">${esc(t("Quitar"))}</button></div></div>`);
            $("[data-a=perm]", f).onclick = () => permisos(c, m, otra);
            $("[data-a=quitar]", f).onclick = async () => {
                if (!(await confirmar(t("¿Quitar a {n}?", { n: m.correo || "?" }), t("Sale de esta congregación. Su cuenta sigue existiendo."), { si: t("Quitar"), peligro: true })))
                    return;
                try {
                    await N.adminQuitar(c.id, m.usuario);
                    toast(t("Quitado."));
                    otra();
                }
                catch (e) {
                    toast(t(e.message), { error: true });
                }
            };
            lm.appendChild(f);
        }
        $("[data-a=borrar]", d).onclick = () => conBorrar(t("¿Borrar {c}?", { c: c.nombre || t("esta congregación") }), t("Se borra todo lo que tiene en línea y nadie podrá volver a entrar en ella. Las cuentas siguen existiendo."), async () => { await N.adminBorrarCongregacion(c.id); toast(t("Congregación borrada.")); otra(); });
        cg.appendChild(d);
    }
    caja.appendChild(cg);
    const su = el(`<div class="carta pad"><h2>${esc(t("Cuentas sin congregación"))}</h2></div>`);
    if (!sueltas.length)
        su.appendChild(el(`<p class="suave peq" style="margin:0">${esc(t("Ninguna."))}</p>`));
    for (const x of sueltas) {
        const f = el(`<div class="miembro"><div style="flex:1;min-width:0"><b>${esc(x.correo)}</b></div>
      <div class="botones"><button class="btn peq peligro" data-a="borrar">${esc(t("Eliminar cuenta"))}</button></div></div>`);
        $("[data-a=borrar]", f).onclick = () => conBorrar(t("¿Eliminar la cuenta {c}?", { c: x.correo }), t("Ya no podrá entrar con ese correo (podrá crear otra cuenta)."), async () => { await N.adminBorrarCuenta(x.usuario); toast(t("Cuenta eliminada.")); otra(); });
        su.appendChild(f);
    }
    caja.appendChild(su);
    const ad = el(`<div class="carta pad"><h2>${esc(t("Administradores de Atril"))}</h2>
    <p class="suave peq">${esc(r.soy_creador ? t("Solo tú, como creador, puedes autorizar a otros.") : t("Solo el creador de Atril puede autorizar a otros."))}</p>
    <div class="admin-lista"></div></div>`);
    for (const a of r.admins || []) {
        const f = el(`<div class="miembro"><div style="flex:1;min-width:0"><b>${esc(a.correo)}</b>
      ${a.creador ? `<span class="chip-resp">${esc(t("Creador"))}</span>` : ""}</div></div>`);
        if (r.soy_creador && !a.creador) {
            const b = el(`<div class="botones"><button class="btn peq peligro">${esc(t("Quitar"))}</button></div>`);
            $("button", b).onclick = async () => { try {
                await N.adminAutorizar(a.correo, false);
                otra();
            }
            catch (e) {
                toast(t(e.message), { error: true });
            } };
            f.appendChild(b);
        }
        $(".admin-lista", ad).appendChild(f);
    }
    if (r.soy_creador) {
        const fm = el(`<form class="admin-nuevo"><input type="email" data-c="correo" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t("Correo de su cuenta de Atril"))}">
      <button class="btn acento" type="submit">${esc(t("Autorizar"))}</button></form>`);
        fm.onsubmit = async (e) => {
            e.preventDefault();
            const correo = /** @type {ControlFormulario} */ $("[data-c=correo]", fm).value.trim();
            if (!N.correoValido(correo)) {
                toast(t("Ese correo no está bien escrito."));
                return;
            }
            try {
                await N.adminAutorizar(correo, true);
                toast(t("Autorizado."));
                otra();
            }
            catch (x) {
                toast(t(x.message), { error: true });
            }
        };
        ad.appendChild(fm);
    }
    caja.appendChild(ad);
}
function conBorrar(titulo, texto, fn) {
    const cuerpo = el(`<div><p style="margin-top:0">${esc(texto)}</p><p class="suave">${esc(t("Esto no se puede deshacer."))}</p>
    <label>${esc(t("Para confirmar, escribe BORRAR"))}<input data-c="ok" autocomplete="off" autocapitalize="characters"></label></div>`);
    dialogo({ titulo, cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Borrar"), clase: "acento peligro", accion: async (d) => {
                    if ( /** @type {ControlFormulario} */$("[data-c=ok]", cuerpo).value.trim().toUpperCase() !== t("BORRAR")) {
                        toast(t("Escribe BORRAR para confirmar."));
                        return;
                    }
                    d.cerrar();
                    try {
                        await fn();
                    }
                    catch (e) {
                        toast(t(e.message || String(e)), { error: true });
                    }
                } }] });
}
function permisos(c, m, otra) {
    const actuales = new Set(m.perfil === "todo" ? TAREAS : String(m.perfil || "").split("+").filter((k) => TAREAS.includes(k)));
    const cuerpo = el(`<div class="permisos"><p class="suave" style="margin-top:0">${esc(t("Lo que puede hacer {n} en su congregación.", { n: m.correo || "?" }))}</p></div>`);
    for (const k of TAREAS) {
        cuerpo.appendChild(el(`<label class="check"><input type="checkbox" data-t="${k}" ${actuales.has(k) ? "checked" : ""}> <span><b>${esc(t(PERFILES[k].titulo))}</b></span></label>`));
    }
    cuerpo.appendChild(el(`<label class="check" style="margin-top:8px"><input type="checkbox" data-t="admin" ${m.admin ? "checked" : ""}> <span><b>${esc(t("Responsable"))}</b></span></label>`));
    dialogo({ titulo: t("Permisos"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", valor: "ok" }],
        alCerrar: async (v) => {
            if (v !== "ok")
                return;
            const l = TAREAS.filter((k) => /** @type {HTMLInputElement} */ $(`[data-t=${k}]`, cuerpo).checked);
            const admin = /** @type {HTMLInputElement} */ $("[data-t=admin]", cuerpo).checked;
            const perfil = admin || l.length === TAREAS.length ? "todo" : l.length ? l.join("+") : "pendiente";
            try {
                await N.adminPermisos(c.id, m.usuario, perfil, admin);
                toast(t("Permisos guardados."));
                otra();
            }
            catch (e) {
                toast(t(e.message), { error: true });
            }
        } });
}

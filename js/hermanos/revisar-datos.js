// 1.0.80 Revisar los datos: partes que ya no le corresponden a alguien, nombres repetidos y avisar de los cambios.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, toast, confirmar } from "../comun/ui.js";
import { ir, refrescar, veo } from "../app.js";
import { renombrarPreferencias } from "../predicacion/ppoc-logica.js";
const cfg = () => S.datos.cfg;
const dia = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 5);
// ---------------------------------------------------------------- 35 partes que ya no le corresponden
/** Partes y servicios de las próximas 8 semanas que la persona ya no puede hacer (privilegio, situación, «estará fuera»). */
export function noCorresponden(hoy = L.hoyIso()) {
    const res = [], lim = L.masDias(hoy, 56), id = idiomaActual();
    const hs = S.datos.hermanos;
    for (const p of S.todosLosProgramas())
        for (const s of p.semanas) {
            const f = L.diaReunion(s.fecha, s.visita, dia());
            if (f < hoy || f > lim || s.asamblea || Sem.asamblea(s.fecha) || Sem.sinReunion(s.fecha, "entre"))
                continue;
            for (const [dic, k, rol, sala] of L.huecos(s, cfg().sala_auxiliar !== false)) {
                const n = (dic[k] || "").trim();
                if (!n)
                    continue;
                const h = L.buscarHermano(hs, n);
                if (!h)
                    continue;
                const que = ["tesoros", "perlas", "vida", "necesidades", "lectura", "demostracion", "discurso", "diria"].includes(rol) && dic.titulo
                    ? dic.titulo.replace(/^\d+\.\s*/, "").replace(/\s*\(.*$/, "") : L.rolTxt(rol, id);
                const motivo = h.activo === false || h.situacion ? t("ya no está activo")
                    : !L.permitido(h, rol) ? t("con su privilegio ya no le corresponde")
                        : !L.puede(h, rol, sala) ? t("en su ficha no está marcado para esto")
                            : L.fueraReunion(h, f) ? t("estará fuera esos días") : "";
                if (motivo)
                    res.push({ fecha: f, nombre: h.nombre, que, motivo, donde: "reunion" });
            }
        }
    for (const u of L.usoServicios(S.datos.servicios, diaF(), dia())) {
        const [f, cap, k] = u;
        if (f < hoy || f > lim)
            continue;
        const h = hs.lista.find((x) => L.clave(x.nombre) === k);
        if (!h)
            continue;
        const motivo = h.activo === false || h.situacion ? t("ya no está activo")
            : !L.puedePuesto(h, cap) ? t("con su privilegio ya no le corresponde")
                : L.fueraEntre(h, f) ? t("estará fuera esos días") : "";
        if (motivo)
            res.push({ fecha: f, nombre: h.nombre, que: L.puestoTxt(cap.replace(/_entre|_finde/, ""), id), motivo, donde: "servicios" });
    }
    return res.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
}
export function verNoCorresponden(l) {
    const id = idiomaActual();
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Han cambiado sus datos (privilegio, situación o ausencias) después de ponerles la parte. Cámbialas por otro hermano."))}</p><div class="anp-lista"></div></div>`);
    let d;
    for (const x of l) {
        const b = el(`<button class="es-boton"><span class="esp"><b>${esc(x.nombre)}</b><span class="suave peq">${esc(L.fechaCorta(x.fecha, id))} · ${esc(x.que)} · ${esc(x.motivo)}</span></span>${ico("der")}</button>`);
        b.onclick = () => { d.cerrar(); ir(x.donde === "servicios" || !veo("reunion") ? (veo("servicios") ? "servicios" : "hojitas") : "reunion"); };
        $(".anp-lista", cuerpo).appendChild(b);
    }
    d = dialogo({ titulo: t("Partes que ya no le corresponden"), cuerpo });
}
// ---------------------------------------------------------------- 31 nombres repetidos o escritos de dos formas
const parKey = (a, b) => [L.clave(a), L.clave(b)].sort().join("|");
export function nombresParecidos() {
    const ok = new Set(cfg().nombres_ok || []);
    const l = S.datos.hermanos.lista, res = [];
    for (let i = 0; i < l.length; i++)
        for (let j = i + 1; j < l.length; j++) {
            const a = l[i], b = l[j];
            const ka = L.clave(a.nombre), kb = L.clave(b.nombre);
            if (ok.has(parKey(a.nombre, b.nombre)))
                continue;
            const igual = ka === kb;
            const parecido = !igual && (!a.sexo || !b.sexo || a.sexo === b.sexo) && ka.length >= 6 && kb.length >= 6 && Math.abs(ka.length - kb.length) <= 2 && L.ratio(ka, kb) >= 0.9;
            if (igual || parecido)
                res.push([a, b, igual]);
        }
    return res;
}
export function verParecidos(l) {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Si son la misma persona, únelos: sus partes, servicios e historial pasan al nombre que elijas. Si son personas distintas, toca «Son distintos» y no te lo vuelvo a decir."))}</p><div class="np-lista"></div></div>`);
    let d;
    for (const [a, b, igual] of l) {
        const f = el(`<div class="np-par carta pad"><div><b>${esc(a.nombre)}</b> · <b>${esc(b.nombre)}</b>${igual ? ` <span class="chip-rev revisar">${esc(t("Iguales"))}</span>` : ""}</div>
      <div class="botones"><button class="btn peq" data-a="a">${esc(t("Dejar «{n}»", { n: a.nombre }))}</button><button class="btn peq" data-a="b">${esc(t("Dejar «{n}»", { n: b.nombre }))}</button>
      <button class="btn peq enlace" data-a="no">${esc(t("Son distintos"))}</button></div></div>`);
        $("[data-a=a]", f).onclick = async () => { if (await unir(a, b)) {
            d.cerrar();
            refrescar();
        } };
        $("[data-a=b]", f).onclick = async () => { if (await unir(b, a)) {
            d.cerrar();
            refrescar();
        } };
        $("[data-a=no]", f).onclick = () => { (cfg().nombres_ok ||= []).push(parKey(a.nombre, b.nombre)); S.guardar("cfg"); f.remove(); refrescar(); };
        $(".np-lista", cuerpo).appendChild(f);
    }
    d = dialogo({ titulo: t("Nombres repetidos"), cuerpo });
}
function cambiarEn(o, viejo, nuevo) {
    if (Array.isArray(o)) {
        o.forEach((x, i) => { if (x === viejo)
            o[i] = nuevo;
        else if (x && typeof x === "object")
            cambiarEn(x, viejo, nuevo); });
        return;
    }
    for (const [k, v] of Object.entries(o || {})) {
        if (v === viejo)
            o[k] = nuevo;
        else if (v && typeof v === "object")
            cambiarEn(v, viejo, nuevo);
    }
}
/** Une dos fichas: se queda `queda` y `sobra` pasa a la papelera. */
export async function unir(queda, sobra) {
    if (!(await confirmar(t("Unir"), t("Todo lo de «{b}» pasa a «{a}», y la ficha de «{b}» va a la papelera.", { a: queda.nombre, b: sobra.nombre }), { si: t("Unir") })))
        return false;
    const viejo = sobra.nombre, nuevo = queda.nombre;
    for (const p of S.todosLosProgramas())
        for (const s of p.semanas)
            for (const [dic, k] of L.huecos(s, true))
                if (dic[k] === viejo)
                    dic[k] = nuevo;
    cambiarEn(S.datos.servicios, viejo, nuevo);
    for (const x of S.datos.historial)
        for (const k of ["estudiante", "ayudante"])
            if (x[k] === viejo)
                x[k] = nuevo;
    if (L.clave(viejo) !== L.clave(nuevo))
        S.datos.hermanos.correcciones[viejo] = nuevo;
    if (!queda.telefono && sobra.telefono)
        queda.telefono = sobra.telefono;
    S.aPapelera("hermano", sobra.nombre, sobra);
    const lista = S.datos.hermanos.lista, casado = L.conyuge(lista, sobra), suelto = casado ? casado.juntos_ppoc === false : false;
    L.casar(lista, sobra, null);
    if (casado && casado !== queda && !L.conyuge(lista, queda)) {
        L.casar(lista, queda, casado);
        if (suelto)
            L.ponerJuntos(lista, queda, false);
    }
    S.datos.hermanos.lista = S.datos.hermanos.lista.filter((h) => h !== sobra);
    if (!queda.ppoc_con && sobra.ppoc_con)
        queda.ppoc_con = sobra.ppoc_con;
    renombrarPreferencias(S.datos.hermanos.lista, viejo, nuevo);
    if (queda.ppoc_con && L.clave(queda.ppoc_con) === L.clave(nuevo))
        delete queda.ppoc_con;
    S.guardar("programas", "servicios", "historial", "hermanos");
    toast(t("Unidos en «{n}».", { n: nuevo }));
    return true;
}
// ---------------------------------------------------------------- 27 avisar a quien ya tenía la hojita
export function avisosPendientes(hoy = L.hoyIso()) {
    return (cfg().avisar_cambio || []).filter((x) => !x.hecho && x.fecha >= L.masDias(hoy, -6));
}
export function avisarCambio(x) {
    const id = idiomaActual();
    const h = L.buscarHermano(S.datos.hermanos, x.antes);
    const tel = h && h.telefono ? String(h.telefono).replace(/[^\d+]/g, "").replace(/^\+/, "") : "";
    const pila = x.antes.split(" ")[0];
    const fecha = L.textoDia(x.fecha, false, { idioma: id, diaNormal: dia() });
    const texto = id === "va"
        ? `Bones, ${pila}. T'avise d'un canvi: ja no tens «${x.que}» el ${fecha}.${x.despues ? ` Ho farà ${x.despues}.` : ""} Gràcies!`
        : `Buenas, ${pila}. Te aviso de un cambio: ya no tienes «${x.que}» el ${fecha}.${x.despues ? ` Lo hará ${x.despues}.` : ""} ¡Gracias!`;
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("{a} ya tenía su hojita o su recordatorio. Avísale del cambio para que no se presente a una parte que ya no es suya.", { a: x.antes }))}${x.despues ? " " + esc(t("Y manda la hojita a {b}.", { b: x.despues })) : ""}</p>
    <textarea rows="4" style="width:100%">${esc(texto)}</textarea>
    <div class="botones" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
      <a class="btn acento" target="_blank" rel="noopener" data-a="wa">${ico("whatsapp")}<span>${esc(tel ? t("Abrir su chat") : t("Abrir WhatsApp"))}</span></a>
      ${x.despues && veo("hojitas") ? `<button class="btn" data-a="hoj">${ico("hojitas")}<span>${esc(t("Hojita de {b}", { b: x.despues }))}</span></button>` : ""}</div></div>`);
    const wa = /** @type {HTMLAnchorElement} */ $("[data-a=wa]", cuerpo);
    const ponerEnlace = () => { wa.href = `https://wa.me/${tel}?text=${encodeURIComponent($("textarea", cuerpo).value)}`; };
    ponerEnlace();
    $("textarea", cuerpo).oninput = ponerEnlace;
    let d;
    const hoj = $("[data-a=hoj]", cuerpo);
    if (hoj)
        hoj.onclick = () => { d.cerrar(); ir("hojitas"); };
    d = dialogo({ titulo: t("Avisar del cambio"), cuerpo, pie: [{ texto: t("Más tarde"), valor: null },
            { texto: t("Ya está avisado"), clase: "acento", accion: (dd) => { x.hecho = true; S.guardar("cfg"); dd.cerrar(); refrescar(); } }] });
}

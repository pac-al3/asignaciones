// Recordatorios de la semana que viene por WhatsApp: cada uno con su mensaje ya escrito, en un toque.
// La app avisa el día elegido si quedan recordatorios por mandar.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, toast } from "../comun/ui.js";
import { refrescar } from "../app.js";
import { alguienNoPuede } from "./sustituciones.js";
const cfg = () => S.datos.cfg;
const diaE = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 5);
const diaAviso = () => Number(cfg().dia_aviso ?? 3); // 0 lunes … 6 domingo (por defecto, jueves)
export function normalizarTelefono(tel) {
    let c = String(tel || "").replace(/\D/g, "");
    if (String(tel || "").trim().startsWith("00"))
        c = c.slice(2);
    if (c.length === 9)
        c = "34" + c;
    return c;
}
/** El miércoles de la semana que viene. */
export function semanaQueViene(hoy = L.hoyIso()) {
    const lunes = L.masDias(hoy, -L.diaSemana(hoy) + 7);
    return L.masDias(lunes, 2);
}
function programaDe(mier) {
    const [a, m] = L.mesDeSemana(mier);
    return S.programa(a, m);
}
function fechaTxt(iso, idioma) {
    const d = L.partes(iso);
    const dia = (idioma === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(iso)];
    return idioma === "va" ? `el ${dia} ${d.d} ${L.deMes(d.m, "va")}` : `el ${dia} ${d.d} de ${L.MESES[d.m - 1]}`;
}
/** Todas las personas a recordar esa semana, con su mensaje. */
// Solo se recuerdan las asignaciones de la reunión (no la oración, el sonido ni otros servicios).
export function personasSemana(mier, { ayudantes = !!cfg().rec_ayudantes, servicios = false } = {}) {
    const idioma = idiomaActual();
    const va = idioma === "va";
    const res = [];
    const p = programaDe(mier);
    if (p) {
        const idiomaP = p.idioma || "es";
        const s = p.semanas.find((x) => x.fecha === mier);
        const fecha = L.diaReunion(mier, Boolean(s && s.visita), diaE());
        // 1.0.165 con las flechas se puede mirar otra semana: ahí no es «la semana que viene»
        const cuando = mier !== semanaQueViene() ? "" : idiomaP === "va" ? "la setmana que ve, " : "la semana que viene, ";
        for (const a of L.aAsignaciones(p, idiomaP).filter((x) => x.fecha === mier)) {
            const largo = L.tipoTxt(a.tipo, 1, idiomaP);
            const sala = a.sala === "P" ? "principal" : "auxiliar";
            const pila = a.estudiante.split(" ")[0];
            const con = L.TIPOS[a.tipo][2] && a.ayudante;
            const texto = idiomaP === "va"
                ? `Bones, ${pila}, et recorde que ${cuando}${fechaTxt(fecha, "va")}, tens ${largo} (n.º ${a.parte})${con ? ` amb ${a.ayudante}` : ""} a la sala ${sala}. Una salutació!`
                : `Buenas, ${pila}, te recuerdo que ${cuando}${fechaTxt(fecha, "es")}, tienes ${largo} (n.º ${a.parte})${con ? ` con ${a.ayudante}` : ""} en la sala ${sala}. ¡Un saludo!`;
            res.push({ id: `e|${a.parte}|${a.sala}`, nombre: a.estudiante, que: `${a.intervencion} · ${t(a.sala === "P" ? "Sala principal" : "Sala auxiliar")}`, texto });
            if (ayudantes && con) {
                const pa = a.ayudante.split(" ")[0];
                const txt = idiomaP === "va"
                    ? `Bones, ${pa}, et recorde que ${cuando}${fechaTxt(fecha, "va")}, eres ajudant de ${a.estudiante} en ${largo} (n.º ${a.parte}) a la sala ${sala}. Una salutació!`
                    : `Buenas, ${pa}, te recuerdo que ${cuando}${fechaTxt(fecha, "es")}, eres ayudante de ${a.estudiante} en ${largo} (n.º ${a.parte}) en la sala ${sala}. ¡Un saludo!`;
                res.push({ id: `a|${a.parte}|${a.sala}`, nombre: a.ayudante, que: `${t("Ayudante")} · ${a.intervencion}`, texto: txt });
            }
        }
    }
    if (servicios) {
        const sv = S.datos.servicios[mier] || {};
        const s = p ? p.semanas.find((x) => x.fecha === mier) : null;
        const porPersona = new Map();
        const anotar = (n, pu, fechas) => {
            const k = L.clave(n);
            if (!porPersona.has(k))
                porPersona.set(k, { nombre: n, cosas: [] });
            porPersona.get(k).cosas.push([L.puestoTxt(pu, idioma, true), fechas]);
        };
        if (!sv.asamblea) {
            const fE = L.diaReunion(mier, Boolean(s && s.visita), diaE()), fF = L.diaFinde(mier, diaF());
            for (const cual of ["entre", "finde"]) {
                const r = L.reunionServicio(sv, cual);
                const fecha = cual === "entre" ? fE : fF;
                for (const pu of L.PUESTOS_REUNION[cual]) {
                    let ns = r[pu] || [];
                    if (cual === "entre" && pu === "oracion" && s)
                        ns = [s.oracion_inicial || ns[0] || "", s.oracion_final || ns[1] || ""];
                    ns.forEach((n, i) => { if (n)
                        anotar(n, L.esPresidente(cual, pu, i) ? "presidente" : L.capacidad(pu, i), [fecha]); });
                }
            }
            // 1.0.100: con «Cada reunión, otros hermanos», la plataforma del sábado va aparte
            const plaFinde = (sv.finde || {}).plataforma;
            if (Array.isArray(plaFinde)) {
                for (const n of (sv.plataforma || []).filter(Boolean))
                    anotar(n, "plataforma", [fE]);
                for (const n of plaFinde.filter(Boolean))
                    anotar(n, "plataforma", [fF]);
            }
            else
                for (const n of (sv.plataforma || []).filter(Boolean))
                    anotar(n, "plataforma", [fE, fF]);
        }
        const y = va ? " i " : " y ";
        for (const [k, x] of porPersona) {
            if (!L.buscarHermano(S.datos.hermanos, x.nombre))
                continue; // «S. Circuito» y similares
            const pila = x.nombre.split(" ")[0];
            const lista = x.cosas.map(([pu, fs]) => `${pu} ${fs.map((f) => fechaTxt(f, idioma)).join(y)}`);
            const junta = lista.length > 1 ? lista.slice(0, -1).join(", ") + y + lista.at(-1) : lista[0];
            const texto = va ? `Bones, ${pila}, et recorde que la setmana que ve et toca ${junta}. Una salutació!`
                : `Buenas, ${pila}, te recuerdo que la semana que viene te toca ${junta}. ¡Un saludo!`;
            res.push({ id: `s|${k}`, nombre: x.nombre, que: x.cosas.map(([pu]) => pu).join(", "), texto, servicio: true });
        }
    }
    return res;
}
const enviados = (mier) => new Set(((cfg().recordados || {})[mier]) || []);
/** 1.0.165 La marca lleva el nombre: si la parte pasa a otro hermano, a él aún hay que recordárselo. (Las de antes no lo llevaban.) */
const marca = (x) => `${x.id}|${L.clave(x.nombre)}`;
const enviado = (hechos, x) => hechos.has(marca(x)) || hechos.has(x.id);
function marcar(mier, x, si = true) {
    const r = cfg().recordados || {};
    const limite = L.masDias(L.hoyIso(), -60);
    for (const k of Object.keys(r))
        if (k < limite)
            delete r[k];
    const id = marca(x);
    r[mier] = si ? [...new Set([...(r[mier] || []), id])] : (r[mier] || []).filter((y) => y !== id && y !== x.id);
    cfg().recordados = r;
    if (!si)
        quitarSi(mier, id);
    S.guardar("cfg");
}
/** 1.0.196 Quién ha contestado que sí. La marca lleva el nombre: si se pone a otro, él aún no ha contestado. */
const dichoSi = (mier) => new Set(cfg().rec_si?.[mier] || []);
function quitarSi(mier, id) {
    const l = cfg().rec_si?.[mier];
    if (l)
        cfg().rec_si[mier] = l.filter((y) => y !== id);
}
function marcarSi(mier, x, si) {
    const r = (cfg().rec_si ||= {}), limite = L.masDias(L.hoyIso(), -60), id = marca(x);
    for (const k of Object.keys(r))
        if (k < limite)
            delete r[k];
    if (si)
        r[mier] = [...new Set([...(r[mier] || []), id])];
    else
        quitarSi(mier, id);
    S.guardar("cfg");
}
export function pendientes(mier = semanaQueViene()) {
    const hechos = enviados(mier);
    return personasSemana(mier).filter((x) => !enviado(hechos, x)).length;
}
// ---------------------------------------------------------------- ventana
export function abrirRecordatorios(mierInicial = semanaQueViene()) {
    let mier = mierInicial;
    const cuerpo = el(`<div class="recordatorios">
    <div class="rec-semana"><button class="btn peq" data-a="ant" aria-label="${esc(t("Semana anterior"))}">${ico("izq")}</button>
      <div class="rec-tit"></div><button class="btn peq" data-a="sig" aria-label="${esc(t("Semana siguiente"))}">${ico("der")}</button></div>
    <div class="rec-progreso"></div><div class="rec-lista"></div>
    <details class="rec-ajustes"><summary>${esc(t("Opciones"))}</summary>
      <label class="check"><input type="checkbox" data-o="ayu" ${cfg().rec_ayudantes ? "checked" : ""}> ${esc(t("Recordar también a los ayudantes"))}</label>
      <label class="campo" style="max-width:260px;margin-top:8px"><span>${esc(t("Avisarme para mandarlos el"))}</span><select data-o="dia"></select></label>
    </details></div>`);
    const dias = idiomaActual() === "va" ? L.DIAS_VA : L.DIAS;
    const sd = /** @type {ControlFormulario} */ $("[data-o=dia]", cuerpo);
    sd.appendChild(el(`<option value="-1">${esc(t("No avisarme"))}</option>`));
    dias.forEach((d, i) => sd.appendChild(el(`<option value="${i}" ${i === diaAviso() && !cfg().sin_aviso ? "selected" : ""}>${esc(L.may(d))}</option>`)));
    if (cfg().sin_aviso)
        sd.value = "-1";
    sd.onchange = () => {
        if (sd.value === "-1")
            cfg().sin_aviso = true;
        else {
            cfg().sin_aviso = false;
            cfg().dia_aviso = Number(sd.value);
        }
        S.guardar("cfg");
    };
    $("[data-o=ayu]", cuerpo).onchange = (e) => { cfg().rec_ayudantes = /** @type {HTMLInputElement} */ e.target.checked; S.guardar("cfg"); pintar(); };
    $("[data-a=ant]", cuerpo).onclick = () => { mier = L.masDias(mier, -7); pintar(); };
    $("[data-a=sig]", cuerpo).onclick = () => { mier = L.masDias(mier, 7); pintar(); };
    const lista = $(".rec-lista", cuerpo);
    function pintar() {
        $(".rec-tit", cuerpo).innerHTML = `<b>${esc(L.rangoSemana(mier, idiomaActual()))}</b><div class="suave peq">${esc(mier === semanaQueViene() ? t("La semana que viene") : "")}</div>`;
        const personas = personasSemana(mier);
        const hechos = enviados(mier);
        const n = personas.filter((x) => enviado(hechos, x)).length;
        const siDicho = dichoSi(mier), esperan = personas.filter((x) => enviado(hechos, x) && !siDicho.has(marca(x))).length;
        $(".rec-progreso", cuerpo).innerHTML = personas.length
            ? `<div class="barra-prog"><i style="width:${Math.round((100 * n) / personas.length)}%"></i></div><div class="peq suave">${esc(t("{n} de {t} enviados", { n, t: personas.length }))}${n ? ` · ${esc(esperan ? t("{n} sin contestar", { n: esperan }) : t("todos han dicho que sí"))}` : ""}</div>` : "";
        lista.innerHTML = "";
        if (!personas.length) {
            lista.appendChild(el(`<p class="suave">${esc(t("No hay nadie a quien recordar esa semana. Pon los nombres en «Reunión»."))}</p>`));
            return;
        }
        // primero los que faltan; luego los enviados que aún no han contestado; abajo, los que han dicho que sí
        const paso = (x) => (!enviado(hechos, x) ? 0 : siDicho.has(marca(x)) ? 2 : 1);
        const orden = [0, 1, 2].flatMap((k) => personas.filter((x) => paso(x) === k));
        for (const x of orden) {
            const h = L.buscarHermano(S.datos.hermanos, x.nombre);
            const tel = h && h.telefono ? normalizarTelefono(h.telefono) : "";
            const hecho = enviado(hechos, x);
            const fila = el(`<div class="rec-fila ${hecho ? "hecho" : ""}">
        <button class="check-hoj" title="${esc(hecho ? t("Enviado. Toca para quitar la marca") : t("Marcar como enviado"))}">${ico("check")}</button>
        <div class="rec-txt"><div><b>${esc(x.nombre)}</b> <span class="suave peq">· ${esc(x.que)}</span></div>
        ${hecho ? "" : `<div class="rec-msg">${esc(x.texto)}</div>`}
        <div class="rec-acc"></div></div></div>`);
            $(".check-hoj", fila).onclick = () => { marcar(mier, x, !hecho); pintar(); };
            const acc = $(".rec-acc", fila);
            if (hecho) {
                const si = siDicho.has(marca(x));
                const b = el(`<button class="btn peq rec-si ${si ? "puesto" : ""}" aria-pressed="${si}">${ico("check")}<span>${esc(t("Ha dicho que sí"))}</span></button>`);
                b.onclick = () => { marcarSi(mier, x, !si); pintar(); };
                acc.appendChild(b);
                if (!si && !("servicio" in x)) {
                    const no = el(`<button class="btn peq rec-no">${esc(t("No puede"))}</button>`);
                    no.onclick = () => { d.cerrar(); alguienNoPuede(mier, x.nombre); };
                    acc.appendChild(no);
                }
            }
            if (!hecho) {
                const copiar = el(`<button class="btn peq acento">${ico("copia")}<span>${esc(t("Copiar mensaje"))}</span></button>`);
                copiar.onclick = async () => {
                    try {
                        await navigator.clipboard.writeText(x.texto);
                    }
                    catch {
                        const ta = el(`<textarea>${esc(x.texto)}</textarea>`);
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand("copy");
                        ta.remove();
                    }
                    copiar.innerHTML = `${ico("check")}<span>${esc(t("Copiado"))}</span>`;
                    toast(t("Mensaje copiado. Pégalo en su chat y luego marca el ✓."));
                };
                acc.appendChild(copiar);
                // con su teléfono se abre su chat; sin él, WhatsApp deja elegir a quién
                const wa = el(`<a class="btn peq" target="_blank" rel="noopener" href="https://wa.me/${tel}?text=${encodeURIComponent(x.texto)}">${ico("whatsapp")}<span>${esc(tel ? t("Abrir su chat") : t("Abrir WhatsApp"))}</span></a>`);
                acc.appendChild(wa);
                if (!tel && h) {
                    const ponTel = el(`<button class="btn peq enlace">${esc(t("Guardar su teléfono"))}</button>`);
                    ponTel.onclick = () => {
                        const f = el(`<div class="rec-tel"><input type="tel" placeholder="${esc(t("Su teléfono (opcional)"))}"><button class="btn peq">${esc(t("Guardar"))}</button></div>`);
                        $("button", f).onclick = () => {
                            const v = $("input", f).value.trim();
                            if (normalizarTelefono(v).length < 9) {
                                toast(t("Escribe un teléfono válido."));
                                return;
                            }
                            h.telefono = v;
                            S.guardar("hermanos");
                            pintar();
                        };
                        ponTel.replaceWith(f);
                        $("input", f).focus();
                    };
                    acc.appendChild(ponTel);
                }
            }
            lista.appendChild(fila);
        }
    }
    pintar();
    const d = dialogo({ titulo: t("Recordatorios"), cuerpo, pie: [{ texto: t("Cerrar"), clase: "acento" }], alCerrar: () => refrescar() });
}
// ---------------------------------------------------------------- aviso el día elegido
/** Cuántos recordatorios faltan por mandar para la semana que viene. */
export const recordatoriosPendientes = () => pendientes(semanaQueViene(L.hoyIso()));
export function bandaRecordatorios(cont) {
    if (cfg().sin_aviso || S.enEjemplo())
        return;
    const hoy = L.hoyIso();
    if (L.diaSemana(hoy) < diaAviso())
        return;
    const mier = semanaQueViene(hoy);
    if (cfg().rec_oculto === mier)
        return;
    const n = pendientes(mier);
    if (!n)
        return;
    const b = el(`<div class="banda banda-rec">${ico("campana")}<div class="esp"><b>${esc(t("Toca mandar los recordatorios"))}</b>
    <div class="peq">${esc(t("{n} pendientes para la semana que viene", { n }))}</div></div>
    <button class="btn peq">${esc(t("Mandar"))}</button><button class="btn peq enlace" aria-label="${esc(t("Ocultar"))}">✕</button></div>`);
    $$("button", b)[0].onclick = () => abrirRecordatorios(mier);
    $$("button", b)[1].onclick = () => { cfg().rec_oculto = mier; S.guardar("cfg"); b.remove(); };
    cont.appendChild(b);
}

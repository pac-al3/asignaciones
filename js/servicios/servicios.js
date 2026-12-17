// Servicios: oración, acomodador, micros, vídeo/sonido, plataforma y lector de La Atalaya.
// Una tabla por mes como la de siempre (miércoles y sábado, la plataforma para toda la semana).
// Se planifican sin chocar con el programa de la reunión y sin repetir siempre los mismos.
import * as L from "../comun/logica.js";
import { huecosServiciosSemana } from "./turnos-servicios.js";
import { aplicarRepartoServicios, mesesInicialesServicios, semanasPendientesServicios, vaciarTurnos } from "./reparto-servicios.js";
import * as S from "../datos/store.js";
import * as PDF from "../comun/pdfs.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { pantallaInicio } from "../comun/ui.js";
import { avisoPlantilla } from "../comun/editor-plantilla.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast, menuOpciones, esMovil, elegirArchivo, cargando, mensaje } from "../comun/ui.js";
import { refrescar } from "../app.js";
import { verPdf } from "../reunion/hojitas.js";
import { pdfPrograma, nombrePdf } from "../reunion/reunion.js";
import * as Sem from "../reunion/semanas.js";
import { chipsEventos } from "../aplicacion/eventos.js";
const estado = { a: null, m: null, comparar: false };
let deshacer = null;
const cfg = () => S.datos.cfg;
const diaE = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 5);
const va = () => idiomaActual() === "va";
// 1.0.99: cada congregación puede llamar a las columnas a su manera (cfg.serv_nombres)
const PT = (k, largo = false) => ((cfg().serv_nombres || {})[k] || "").trim() || L.puestoTxt(k, idiomaActual(), largo);
export const COLORES = { oracion: "#e39a9a", acomodador: "#93b6e0", micros: "#b9d9a6", audio: "#b7a9d8", plataforma: "#f6bb8c", atalaya: "#d9d9d9", limpieza: "#a9dede" };
const conLimpieza = () => false; // la limpieza va en la Reunión, no en Servicios
// 1.0.100: «Cada reunión, otros hermanos» (el miércoles y el sábado, por separado) y acomodadores con su sitio
const cada = () => L.cadaReunion(cfg());
const dividido = (pu) => L.cualesPuesto(pu, cfg())[0] === "entre";
const SITIOS = { entrada: "Entrada", auditorio: "Auditorio" };
/** La etiqueta pequeña de un hueco: Vídeo/Sonido, o Entrada/Auditorio en los acomodadores. */
function etiquetaHueco(pu, i) {
    if (pu === "audio")
        return PT(L.capacidad(pu, i));
    if (pu === "acomodador") {
        const s = (L.sitiosAcomodador(cfg()) || [])[i];
        return s ? t(SITIOS[s]) : "";
    }
    return "";
}
/** Con «Cada reunión, otros hermanos»: ¿está en la reunión de antes o de después? → [miércoles, reunión] | null */
function vecina(nombre, mier, cual, pu, soloAntes = false) {
    if (!cada() || !nombre)
        return null;
    const c = cual === "semana" ? (pu === "atalaya" ? "finde" : null) : cual;
    return c ? L.enReunionVecina(usoTodos(), L.clave(nombre), mier, c, soloAntes) : null;
}
const programaDe = Sem.programaDe, semanaDe = Sem.semanaDe;
/** Los meses de Servicios: los que elige el usuario (al principio, los que ya tienen datos, este y el siguiente). */
function mesesPosibles() {
    if (!Array.isArray(cfg().serv_lista)) {
        cfg().serv_lista = mesesInicialesServicios(S.datos);
        S.guardar("cfg");
    }
    return cfg().serv_lista.map((k) => k.split("-").map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}
function gestionarMeses() {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Elige con qué meses trabajas en Servicios. Al borrar un mes se quitan sus servicios."))}</p>
    <div class="ev-nuevo carta pad"><div class="rejilla">
      <label class="campo"><span>${esc(t("Mes"))}</span><select data-m="m"></select></label>
      <label class="campo"><span>${esc(t("Año"))}</span><input type="number" data-m="a" value="${L.partes(L.hoyIso()).a}"></label></div>
      <button class="btn acento" data-m="anadir" style="margin-top:10px">${ico("mas1")}<span>${esc(t("Añadir mes"))}</span></button></div>
    <div class="ev-lista"></div></div>`);
    const sm = /** @type {ControlFormulario} */ $("[data-m=m]", cuerpo), sa = /** @type {ControlFormulario} */ $("[data-m=a]", cuerpo);
    const hoy = L.partes(L.hoyIso());
    for (let m = 1; m <= 12; m++)
        sm.appendChild(el(`<option value="${m}" ${m === (hoy.m % 12) + 1 ? "selected" : ""}>${esc(L.may(L.mesTxt(m, idiomaActual())))}</option>`));
    $("[data-m=anadir]", cuerpo).onclick = () => {
        const k = `${Number(sa.value)}-${Number(sm.value)}`;
        if (!cfg().serv_lista.includes(k))
            cfg().serv_lista.push(k);
        S.guardar("cfg");
        [estado.a, estado.m] = k.split("-").map(Number);
        pintar();
    };
    const lista = $(".ev-lista", cuerpo);
    function pintar() {
        lista.innerHTML = "";
        for (const [a, m] of mesesPosibles()) {
            const llenos = L.miercolesServicios(a, m).filter((f) => { const sv = S.datos.servicios[f]; return sv && L.ORDEN_PUESTOS.some((pu) => (sv[pu] || []).some(Boolean)); }).length;
            const f = el(`<div class="ev-fila"><span class="ev-punto" style="background:${COLORES.micros}"></span>
        <div class="ev-txt"><b>${esc(L.may(L.mesTxt(m, idiomaActual())))} ${a}</b><div class="suave peq">${esc(llenos ? t("{n} semanas con servicios", { n: llenos }) : t("Vacío"))}</div></div>
        <button class="btn peq enlace peligro" aria-label="${esc(t("Borrar"))}">${ico("papelera")}</button></div>`);
            $("button", f).onclick = async () => {
                if (llenos && !(await confirmar(t("Borrar mes"), t("¿Borrar {m} y sus servicios?", { m: `${L.mesTxt(m, idiomaActual())} ${a}` }), { si: t("Borrar") })))
                    return;
                for (const mier of L.miercolesServicios(a, m)) {
                    vaciarSemana(mier);
                }
                guardar();
                cfg().serv_lista = cfg().serv_lista.filter((k) => k !== `${a}-${m}`);
                S.guardar("cfg");
                if (estado.a === a && estado.m === m)
                    estado.a = null;
                pintar();
            };
            lista.appendChild(f);
        }
        if (!lista.children.length)
            lista.appendChild(el(`<p class="suave">${esc(t("No hay meses. Añade uno."))}</p>`));
    }
    pintar();
    dialogo({ titulo: t("Meses"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}
/** Un mes ya pasado: todas sus reuniones son de antes de hoy. */
function esPasado([a, m]) {
    const ult = L.miercolesServicios(a, m).at(-1);
    return !!ult && L.diaFinde(ult, diaF()) < L.hoyIso();
}
/** ☰ Meses anteriores: para tener el seguimiento de quién hizo qué y repartir mejor. */
function mesesAnteriores() {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Añade los meses que ya pasaron (a mano o con «Añadir tabla hecha»). La app los tiene en cuenta para repartir mejor y que no repitan siempre los mismos."))}</p>
    <button class="btn acento" data-m="anadir">${ico("mas1")}<span></span></button>
    <div class="ev-lista" style="margin-top:10px"></div></div>`);
    const lista = $(".ev-lista", cuerpo);
    let d;
    const anterior = () => {
        const todos = mesesPosibles();
        let [a, m] = todos.length ? todos[0] : [L.partes(L.hoyIso()).a, L.partes(L.hoyIso()).m];
        return m === 1 ? [a - 1, 12] : [a, m - 1];
    };
    function pintar() {
        const [pa, pm] = anterior();
        $("[data-m=anadir] span", cuerpo).textContent = t("Añadir {m}", { m: `${L.mesTxt(pm, idiomaActual())} ${pa}` });
        lista.innerHTML = "";
        const ps = mesesPosibles().filter(esPasado).reverse();
        for (const [a, m] of ps) {
            const llenos = L.miercolesServicios(a, m).filter((f) => { const sv = S.datos.servicios[f]; return sv && L.ORDEN_PUESTOS.some((pu) => (sv[pu] || []).some(Boolean)); }).length;
            const f = el(`<div class="ev-fila"><span class="ev-punto" style="background:${COLORES.audio}"></span>
        <div class="ev-txt"><b>${esc(L.may(L.mesTxt(m, idiomaActual())))} ${a}</b><div class="suave peq">${esc(llenos ? t("{n} semanas con servicios", { n: llenos }) : t("Vacío"))}</div></div>
        <button class="btn peq" data-v>${esc(t("Abrir"))}</button></div>`);
            $("[data-v]", f).onclick = () => { [estado.a, estado.m] = [a, m]; deshacer = null; d.cerrar(); refrescar(); };
            lista.appendChild(f);
        }
        if (!ps.length)
            lista.appendChild(el(`<p class="suave">${esc(t("Aún no hay meses anteriores."))}</p>`));
    }
    $("[data-m=anadir]", cuerpo).onclick = () => {
        const [a, m] = anterior();
        cfg().serv_lista.push(`${a}-${m}`);
        S.guardar("cfg");
        pintar();
    };
    pintar();
    d = dialogo({ titulo: t("Meses anteriores"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}
/** El mes que toca (el actual si aún le quedan reuniones, si no el siguiente) y el siguiente. */
function mesesQueTocan(despuesDe = null) {
    const sig = ([a, m]) => (m === 12 ? [a + 1, 1] : [a, m + 1]);
    let [a, m] = despuesDe ? sig(despuesDe) : [L.partes(L.hoyIso()).a, L.partes(L.hoyIso()).m];
    if (!despuesDe && esPasado([a, m]))
        [a, m] = sig([a, m]);
    return [[a, m], sig([a, m])];
}
function anadirMeses(lista) {
    ponerMeses(lista);
    deshacer = null;
    refrescar();
}
/** Elegir con libertad los meses que se ven, se rellenan y se imprimen. */
function elegirMesesServ() {
    const id = idiomaActual();
    const hoy = L.partes(L.hoyIso());
    const sel = new Set(mesesVisibles().map(([a, m]) => `${a}-${m}`));
    const todos = [];
    for (let i = -6; i <= 12; i++) {
        const n = hoy.a * 12 + (hoy.m - 1) + i;
        todos.push([Math.floor(n / 12), (n % 12) + 1]);
    }
    const cuerpo = el(`<div class="meses-serv"><p class="suave" style="margin-top:0">${esc(t("Toca los meses que quieras: uno, dos o los que necesites. Se ven, se rellenan y se imprimen juntos."))}</p>
    <div class="ms-atajos"></div><div class="ms-rejilla"></div></div>`);
    const rej = $(".ms-rejilla", cuerpo);
    const pintar = () => {
        rej.innerHTML = "";
        let anio = null;
        for (const [a, m] of todos) {
            if (a !== anio) {
                anio = a;
                rej.appendChild(el(`<div class="ms-anio">${a}</div>`));
            }
            const k = `${a}-${m}`;
            const conDatos = L.miercolesServicios(a, m).some((f) => { const sv = S.datos.servicios[f]; return sv && L.PUESTOS_SEMANA.some((pu) => (sv[pu] || []).some(Boolean)); });
            const b = el(`<button class="ms-mes ${sel.has(k) ? "activa" : ""} ${esPasado([a, m]) ? "pasado" : ""}">${esc(L.may(L.mesTxt(m, id)))}${conDatos ? `<i title="${esc(t("Tiene servicios puestos"))}"></i>` : ""}</button>`);
            b.onclick = () => { sel.has(k) ? sel.delete(k) : sel.add(k); pintar(); };
            rej.appendChild(b);
        }
    };
    const atajos = $(".ms-atajos", cuerpo);
    const [uno, dos] = mesesQueTocan();
    for (const [txt, lista] of [[t("Este mes"), [uno]], [t("Este y el siguiente"), [uno, dos]]]) {
        const b = el(`<button class="btn peq">${esc(txt)}</button>`);
        b.onclick = () => { sel.clear(); lista.forEach(([a, m]) => sel.add(`${a}-${m}`)); pintar(); };
        atajos.appendChild(b);
    }
    pintar();
    dialogo({ titulo: t("¿Qué meses?"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Listo"), clase: "acento", accion: (d) => {
                    if (!sel.size) {
                        toast(t("Elige al menos un mes."));
                        return;
                    }
                    anadirMeses([...sel].map((k) => k.split("-").map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]));
                    d.cerrar();
                } }] });
}
const nombreDos = (lista) => lista.map(([, m]) => L.may(L.mesTxt(m, idiomaActual()))).join(t(" y "));
/** Pantalla de inicio de Servicios (cuando no hay nada): un botón para empezar con los dos meses que tocan. */
function inicioServicios(cont) {
    const dos = mesesQueTocan();
    const av = avisoPlantilla("servicios");
    if (av)
        cont.appendChild(av);
    cont.appendChild(pantallaInicio({ icono: "servicios", color: "#b5651d", titulo: t("Prepara los servicios"),
        texto: t("Se preparan el mes que toca y el siguiente. Pulsa «Rellenar» y la app reparte a todos sin chocar con la reunión; lo que quieras cambiar, lo tocas."),
        boton: t("Preparar"), fn: () => anadirMeses(dos),
        pasos: [t("Preparar"), t("Rellenar"), t("Revisa y cambia lo que quieras"), t("PDF para imprimir")] }));
}
function elegirMes() {
    const meses = mesesPosibles();
    if (!meses.length)
        return meses;
    const esta = estado.a !== null && meses.some(([a, m]) => a === estado.a && m === estado.m);
    if (!esta) {
        const hoy = L.hoyIso();
        const util = meses.find(([a, m]) => L.miercolesServicios(a, m).some((f) => L.diaFinde(f, diaF()) >= hoy)) || meses.at(-1);
        [estado.a, estado.m] = util;
    }
    return meses;
}
const fechaReunion = (mier, cual) => {
    if (cual === "finde")
        return L.diaFinde(mier, diaF());
    return L.diaReunion(mier, Sem.visita(mier), diaE());
};
/** «Miércoles 4», «MARTES 8» (visita), «Sábado 2 enero» (si cae en otro mes). */
function textoFecha(mier, cual, mesTabla) {
    const f = fechaReunion(mier, cual), d = L.partes(f);
    const dias = va() ? L.DIAS_VA : L.DIAS;
    let txt = `${L.may(dias[L.diaSemana(f)])} ${d.d}`;
    if (cual === "entre" && Sem.visita(mier))
        txt = txt.toUpperCase();
    if (d.m !== mesTabla)
        txt += ` ${L.mesTxt(d.m, idiomaActual())}`;
    return txt;
}
function guardar() { S.guardar("servicios"); }
/** Vacía los servicios de una semana, también la oración del miércoles (que está en el programa de la reunión). */
function vaciarSemana(mier) {
    if (vaciarTurnos(S.datos.servicios[mier], semanaDe(mier)))
        S.guardarPrograma(programaDe(mier));
}
/** En pantalla, los nombres largos se acortan («S. Guillem»), sin cambiar el nombre guardado. */
function corto(nombre, max = 15) {
    const formas = L.formasCortas(nombre);
    return formas.find((f) => f.length <= max) || formas.at(-1);
}
const dosMeses = () => cfg().serv_meses !== 1;
const siguiente = ([a, m]) => (m === 12 ? [a + 1, 1] : [a, m + 1]);
/** Los meses que se ven (uno o dos seguidos). */
/** Los meses que has elegido ver (uno, dos o los que quieras). */
function mesesElegidos() {
    const v = Array.isArray(cfg().serv_ver) ? cfg().serv_ver : [];
    return v.map((k) => k.split("-").map(Number)).filter(([a, m]) => a && m).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}
function ponerMeses(lista) {
    const ks = lista.map(([a, m]) => `${a}-${m}`);
    cfg().serv_ver = ks;
    for (const k of ks)
        if (!cfg().serv_lista.includes(k))
            cfg().serv_lista.push(k);
    S.guardar("cfg");
    if (lista.length)
        [estado.a, estado.m] = lista[0];
}
function mesesVisibles() {
    const el_ = mesesElegidos();
    if (el_.length)
        return el_;
    const p = [estado.a, estado.m];
    if (!dosMeses())
        return [p];
    // el siguiente de la lista de meses (si no hay, el siguiente del calendario)
    const lista = mesesPosibles();
    const i = lista.findIndex(([a, m]) => a === p[0] && m === p[1]);
    return i >= 0 && lista[i + 1] ? [p, lista[i + 1]] : [p];
}
const nombreMeses = () => mesesVisibles().map(([a, m]) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`).join(" – ");
/** Nombres de un puesto. La oración de entre semana es la del programa de la reunión. */
function nombres(mier, cual, pu) {
    const sv = S.datos.servicios[mier] || {};
    if (cual === "entre" && pu === "oracion") {
        const s = semanaDe(mier);
        const ors = s ? [s.oracion_inicial || "", s.oracion_final || ""] : [];
        const guardadas = sv.oracion || [];
        return [0, 1].map((i) => ors[i] || guardadas[i] || "");
    }
    const r = cual === "semana" ? sv : L.reunionServicio(sv, cual);
    return r[pu] || [];
}
function poner(mier, cual, pu, i, v) {
    const sv = (S.datos.servicios[mier] ||= {});
    let r = sv;
    if (cual === "finde")
        r = (sv.finde ||= {});
    r[pu] ||= [];
    while (r[pu].length <= i)
        r[pu].push("");
    r[pu][i] = v;
    const h = v && L.buscarHermano(S.datos.hermanos, v), cap = L.capacidad(pu, i);
    if (h && (h.servicios || {})[cap] === undefined && L.puedeSerPuesto(h, cap) && !L.puedePuesto(h, cap)) {
        L.ponerPuesto(h, cap, true);
        S.guardar("hermanos");
    }
    if (cual === "entre" && pu === "oracion") {
        const p = programaDe(mier), s = semanaDe(mier);
        if (p && s) {
            s[i === 0 ? "oracion_inicial" : "oracion_final"] = v;
            S.guardarPrograma(p);
        }
    }
    guardar();
}
// ---------------------------------------------------------------- página
export function paginaServicios(cont) {
    const meses = elegirMes();
    if (!mesesElegidos().length && !meses.some((x) => !esPasado(x))) {
        const b = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Servicios"))}</h1></div><div class="esp"></div>
      ${deshacer ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}</div>`);
        if (deshacer)
            $("[data-a=deshacer]", b).onclick = deshacerServicios;
        cont.appendChild(b);
        inicioServicios(cont);
        return;
    }
    const { a, m } = estado;
    const vis = mesesVisibles();
    const corto = ([, mm]) => L.may(L.mesTxt(mm, idiomaActual())).slice(0, 3);
    const txtMeses = vis.length > 2 ? (vis.length <= 5 ? vis.map(corto).join(", ") : t("{n} meses", { n: vis.length })) : nombreDos(vis) + ` ${vis.at(-1)[0]}`;
    const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Servicios"))}</h1></div>
    <button class="btn elegir-meses" data-a="meses" title="${esc(t("Elegir los meses"))}">${ico("calendario")}<span>${esc(txtMeses)}</span>${ico("abajo")}</button><div class="esp"></div>
    ${deshacer ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}
    <button class="btn acento" data-a="rellenar">${ico("varita")}<span>${esc(t("Rellenar"))}</span></button>
    <button class="btn" data-a="pdf" title="${esc(t("Imprimir o compartir"))}">${ico("imprimir")}<span>${esc(t("PDF"))}</span></button>
    <button class="btn icono-solo" data-a="opciones" title="${esc(t("Más opciones"))}" aria-label="${esc(t("Más opciones"))}">${ico("mas")}</button></div>`);
    $("[data-a=meses]", barra).onclick = elegirMesesServ;
    $("[data-a=opciones]", barra).onclick = opcionesServicios;
    $("[data-a=pdf]", barra).onclick = verServicios;
    $("[data-a=rellenar]", barra).onclick = rellenarMes;
    if (deshacer)
        $("[data-a=deshacer]", barra).onclick = deshacerServicios;
    cont.appendChild(barra);
    if (!Object.keys(S.datos.servicios).length) {
        const av = avisoPlantilla("servicios");
        if (av)
            cont.appendChild(av);
    }
    cont.appendChild(estadoPrograma());
    cont.appendChild(tiraProgramas());
    cont.appendChild(panelRevisa());
    const img = imagenGuardada();
    const tablas = el(`<div class="${img && estado.comparar ? "comparar" : ""}"></div>`);
    if (img) {
        const c = el(`<div class="carta pad tabla-img"><div class="ti-cab"><div class="esp"><b>${esc(t("Tabla en imagen"))}</b>
      <div class="suave peq">${esc(img.nombre || "")}</div></div>
      <button class="btn peq ${estado.comparar ? "acento" : ""}" data-a="comparar">${esc(estado.comparar ? t("Ocultar") : t("Comparar"))}</button>
      <button class="btn peq enlace peligro" data-a="quitar">${ico("papelera")}</button></div>
      ${estado.comparar ? `<img src="${img.b64}" alt="${esc(t("Tabla en imagen"))}">` : ""}</div>`);
        $("[data-a=comparar]", c).onclick = () => { estado.comparar = !estado.comparar; refrescar(); };
        $("[data-a=quitar]", c).onclick = async () => {
            if (!(await confirmar(t("Quitar la imagen"), t("¿Quitar la tabla en imagen? Los servicios no se tocan."), { si: t("Quitar") })))
                return;
            delete S.datos.archivos.serv_tabla;
            S.guardar("archivos");
            refrescar();
        };
        tablas.appendChild(c);
    }
    const zona = el(`<div class="tablas-serv"></div>`);
    for (const [aa, mm] of mesesVisibles()) {
        zona.appendChild(tablaMes(aa, mm));
        zona.appendChild(semanasMovil(aa, mm));
    }
    tablas.appendChild(zona);
    cont.appendChild(tablas);
}
/** ¿Está el programa de la reunión de estos meses? Sin él no se puede saber quién tiene parte. */
function estadoPrograma() {
    const faltan = mesesVisibles().filter(([a, m]) => !S.programa(a, m) && L.miercolesServicios(a, m).some((f) => L.diaFinde(f, diaF()) >= L.hoyIso()));
    if (!faltan.length)
        return document.createDocumentFragment();
    const nom = faltan.map(([a, m]) => L.mesTxt(m, idiomaActual())).join(t(" y "));
    const c = el(`<div class="banda-prog carta pad"><span class="ini-ico" style="--c:#2c5aa0">${ico("reunion")}</span>
    <div class="esp"><b>${esc(t("Falta el programa de la reunión de {m}", { m: nom }))}</b>
    <div class="suave peq">${esc(t("Añade el PDF del programa con los nombres (el que prepara el hermano de la reunión). Así nadie tiene un servicio la semana que tiene parte."))}</div></div>
    <button class="btn acento">${ico("subir")}<span>${esc(t("Añadir el PDF"))}</span></button></div>`);
    $("button", c).onclick = async () => {
        const { importarHecho } = await import("../reunion/hecho.js");
        const meses = await importarHecho();
        if (meses && meses.length) {
            refrescar();
            toast(t("Programa añadido. Ya se tiene en cuenta en Servicios."));
        }
    };
    return c;
}
// ---------------------------------------------------------------- ver el programa de la reunión (solo verlo, sin editar)
/** Cómo está el programa de un mes: {hay, faltan} (faltan = partes sin nadie, sin contar asambleas ni oraciones). */
function comoEstaPrograma(a, m) {
    const p = S.programa(a, m);
    if (!p)
        return { hay: false, faltan: 0 };
    let faltan = 0;
    for (const s of p.semanas || []) {
        if (Sem.asamblea(s.fecha))
            continue;
        for (const [dic, k, rol] of L.huecos(s, true))
            if (rol !== "oracion" && !(dic[k] || "").trim())
                faltan++;
    }
    return { hay: true, faltan };
}
const nombreMes = (a, m) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`;
function chipEstadoProg(e) {
    if (!e.hay)
        return `<span class="prog-est no">${esc(t("Aún no está"))}</span>`;
    return e.faltan ? `<span class="prog-est medias">${esc(t("Faltan {n}", { n: e.faltan }))}</span>` : `<span class="prog-est ok">${ico("check")}${esc(t("Hecho"))}</span>`;
}
async function abrirPrograma(a, m) {
    const p = S.programa(a, m);
    if (!p) {
        mensaje(t("Programa de la reunión"), t("El programa de {m} aún no está. Lo añade quien prepara la reunión.", { m: nombreMes(a, m) }));
        return;
    }
    const fin = cargando(t("Preparando el PDF…"));
    try {
        const bytes = await pdfPrograma(p);
        fin();
        verPdf(bytes, nombrePdf(p), t("Programa de {m}", { m: nombreMes(a, m) }));
    }
    catch (e) {
        fin();
        S.registrarError(e, "ver programa");
        toast(t("No he podido preparar el PDF."), { error: true });
    }
}
/** Debajo de la barra: el programa de los meses que se ven, con su estado. */
function tiraProgramas() {
    const c = el(`<div class="serv-progs"><span class="suave peq">${esc(t("Programa de la reunión:"))}</span></div>`);
    for (const [a, m] of mesesVisibles()) {
        const b = el(`<button class="serv-prog">${ico("pdf")}<span>${esc(L.may(L.mesTxt(m, idiomaActual())))}</span>${chipEstadoProg(comoEstaPrograma(a, m))}</button>`);
        b.onclick = () => abrirPrograma(a, m);
        c.appendChild(b);
    }
    const todos = el(`<button class="btn peq enlace">${esc(t("Ver todos"))}</button>`);
    todos.onclick = listaProgramas;
    c.appendChild(todos);
    return c;
}
/** Todos los programas: los que hay y el mes que viene (aunque aún no esté). Solo para verlos. */
function listaProgramas() {
    const hoy = L.partes(L.hoyIso());
    const claves = new Set(S.meses().map(([a, m]) => `${a}-${m}`));
    for (let i = 0; i < 2; i++) {
        const mm = ((hoy.m - 1 + i) % 12) + 1, aa = hoy.a + Math.floor((hoy.m - 1 + i) / 12);
        claves.add(`${aa}-${mm}`);
    }
    const meses = [...claves].map((k) => k.split("-").map(Number)).sort((x, y) => (y[0] - x[0]) || (y[1] - x[1]));
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Toca un mes para ver su programa. Desde aquí solo se ve: lo cambia quien prepara la reunión."))}</p><ul class="lista prog-lista"></ul></div>`);
    for (const [a, m] of meses) {
        const li = el(`<li class="toca"><span class="esp"><b>${esc(nombreMes(a, m))}</b></span>${chipEstadoProg(comoEstaPrograma(a, m))}${ico("der")}</li>`);
        li.onclick = () => abrirPrograma(a, m);
        $(".prog-lista", cuerpo).appendChild(li);
    }
    dialogo({ titulo: t("Programas de la reunión"), cuerpo, pie: [{ texto: t("Cerrar"), clase: "acento" }] });
}
// ---------------------------------------------------------------- «Revisa los servicios»: quién repite o choca, y por quién cambiarlo
function revisar() {
    const res = [];
    const uso = L.usoServicios(S.datos.servicios, diaF(), diaE(), cada());
    const huecos = [];
    for (const [aa, mm] of mesesVisibles()) {
        const mesTxt = `${aa}-${String(mm).padStart(2, "0")}`;
        const vistos = new Set();
        for (const mier of L.miercolesServicios(aa, mm)) {
            if (Sem.asamblea(mier))
                continue;
            if (L.diaFinde(mier, diaF()) < L.hoyIso())
                continue; // lo pasado ya no se cambia
            const s = semanaDe(mier);
            const sv = S.datos.servicios[mier] || {};
            const slots = [];
            for (const pu of L.PUESTOS_SEMANA) {
                if (pu === "atalaya" && sv.sin_atalaya)
                    continue;
                for (const cual of L.cualesPuesto(pu, cfg())) { // 1.0.100: o cada reunión por separado
                    if (cual !== "semana" && Sem.sinReunion(mier, cual))
                        continue;
                    const ns = nombres(mier, cual, pu);
                    for (let i = 0; i < L.cuantos(cfg())[pu]; i++)
                        slots.push([cual, pu, i, (ns[i] || "").trim()]);
                }
            }
            for (const cual of ["entre", "finde"]) {
                if (Sem.sinReunion(mier, cual))
                    continue;
                const ns = nombres(mier, cual, "oracion");
                for (let i = 0; i < 2; i++)
                    slots.push([cual, "oracion", i, (ns[i] || "").trim()]);
            }
            // dos servicios a la vez: en la semana o, con «Cada reunión, otros hermanos», en la misma reunión
            const grupo = (cual, pu) => (!cada() ? "s" : cual === "semana" ? (pu === "atalaya" ? "finde" : "s") : cual);
            const semanaN = {};
            for (const [cual, pu, , n] of slots)
                if (n && pu !== "oracion") {
                    const g = grupo(cual, pu) + L.clave(n);
                    semanaN[g] = (semanaN[g] || 0) + 1;
                }
            const lee = (n) => (sv.atalaya || []).some((x) => x && L.clave(x) === L.clave(n));
            for (const [cual, pu, i, n] of slots) {
                if (!n) {
                    huecos.push([mier, cual, pu, i]);
                    continue;
                }
                const base = { mier, cual, pu, i, nombre: n };
                const h = L.buscarHermano(S.datos.hermanos, n);
                const c = (cual !== "finde" || pu === "atalaya") ? L.choqueConReunion(n, s, pu) : null;
                if (c && c.duro)
                    res.push({ ...base, tipo: "choque", texto: t("tiene «{r}» esta semana", { r: L.rolTxt(c.rol, idiomaActual()) }) });
                else if (pu === "acomodador" && h && !L.puedeSerPuesto(h, "acomodador"))
                    res.push({ ...base, tipo: "choque", texto: t("acomodador: solo varones bautizados, siervos ministeriales y ancianos") });
                else if (pu !== "oracion" && pu !== "atalaya" && lee(n))
                    res.push({ ...base, tipo: "choque", texto: t("lee La Atalaya esta semana: no puede tener otro servicio") });
                else if (pu !== "oracion" && semanaN[grupo(cual, pu) + L.clave(n)] > 1 && !lee(n))
                    res.push({ ...base, tipo: "doble", texto: cada() ? t("tiene dos servicios en esta reunión") : t("tiene dos servicios esta semana") });
                else if (!h && !/circuit/i.test(n))
                    res.push({ ...base, tipo: "ficha", texto: t("no está en Hermanos") });
                // sirve tres semanas seguidas (se avisa una vez por persona)
                if (pu !== "oracion" && !vistos.has(L.clave(n))) {
                    const semanasDe = new Set(uso.filter((u) => u[2] === L.clave(n) && !L.esOracionCap(u[1])).map((u) => u[3]));
                    const antes = semanasDe.has(L.masDias(mier, -7)), despues = semanasDe.has(L.masDias(mier, 7));
                    const tres = (antes && despues) || (antes && semanasDe.has(L.masDias(mier, -14))) || (despues && semanasDe.has(L.masDias(mier, 14)));
                    if (tres) {
                        vistos.add(L.clave(n));
                        res.push({ ...base, tipo: "repite", texto: t("sirve tres semanas seguidas") });
                    }
                }
                // 1.0.100: estaba también en la reunión de antes (se avisa una vez, en la segunda)
                if (!(c && c.duro)) {
                    const vec = vecina(n, mier, cual, pu, true);
                    if (vec)
                        res.push({ ...base, tipo: "seguido", texto: t("ya está en la reunión del {f}", { f: textoFecha(vec[0], vec[1], L.partes(vec[0]).m) }) });
                }
                // el mismo puesto la semana siguiente
                const sig = L.masDias(mier, 7);
                const ns2 = nombres(sig, cual, pu);
                if (pu !== "oracion" && ns2.some((x) => x && L.clave(x) === L.clave(n)))
                    res.push({ ...base, tipo: "seguido", texto: t("repite {p} la semana siguiente", { p: PT(L.capacidad(pu, i), true) }) });
            }
        }
    }
    return { avisos: res, huecos };
}
const TIPOS_AV = { choque: "Choca", doble: "Dos cosas", repite: "Repite", seguido: "Seguido", ficha: "Su ficha" };
function panelRevisa() {
    const { avisos, huecos } = revisar();
    const n = L.cuantos(cfg());
    const nadie = L.CAPACIDADES.filter((pu) => (n[pu] ?? 1) > 0 && !S.datos.hermanos.lista.some((h) => L.puedePuesto(h, pu)));
    // los siervos ministeriales también leen La Atalaya: si ninguno está marcado, se ofrece marcarlos de una vez
    const siervos = S.datos.hermanos.lista.filter((h) => h.privilegio === "siervo" && h.activo !== false);
    const sinSiervos = siervos.length && !siervos.some((h) => L.puedePuesto(h, "atalaya"));
    if (!avisos.length && !nadie.length && !sinSiervos)
        return document.createDocumentFragment(); // sin nada que decir, no se enseña nada
    const caja = el(`<div class="revisa revisa-serv"><h3>${esc(t("Revisa los servicios"))} ${avisos.length ? `<span class="suave peq" style="font-weight:400">${esc(t("{n} avisos", { n: avisos.length }))}</span>` : ""}</h3></div>`);
    if (sinSiervos) {
        const f = el(`<div class="aviso-fila"><span class="chip ficha">${esc(PT("atalaya", true))}</span> <span>${esc(t("Solo leen ancianos. Los siervos ministeriales también pueden leer La Atalaya."))}</span>
      <button class="btn peq acento">${esc(t("Que lean también los siervos"))}</button></div>`);
        $("button", f).onclick = () => {
            for (const h of siervos)
                L.ponerPuesto(h, "atalaya", true);
            S.guardar("hermanos");
            refrescar();
            toast(t("Listo: {n} siervos pueden leer La Atalaya. Pulsa «Rellenar» para repartir de nuevo.", { n: siervos.length }));
        };
        caja.appendChild(f);
    }
    if (nadie.length) {
        const f = el(`<div class="aviso-fila"><span class="chip ficha">${esc(t("Quién puede"))}</span> <span>${esc(t("Nadie puede hacer: {p}.", { p: nadie.map((x) => PT(x, true)).join(", ") }))}</span>
      <button class="btn peq">${esc(t("Marcar quién puede"))}</button></div>`);
        $("button", f).onclick = quienPuede;
        caja.appendChild(f);
    }
    const max = 3;
    avisos.forEach((a, k) => {
        const sem = L.rangoSemana(a.mier, idiomaActual());
        const f = el(`<div class="aviso-fila av-serv ${k >= max ? "oculto mas-av" : ""}"><div class="av-txt"><span class="chip ${a.tipo === "choque" ? "doble" : a.tipo === "repite" || a.tipo === "seguido" ? "repite" : a.tipo === "doble" ? "servicio" : "ficha"}">${esc(t(TIPOS_AV[a.tipo]))}</span>
      <b>${esc(a.nombre)}</b> <span class="suave">${esc(a.texto)} · ${esc(PT(L.capacidad(a.pu, a.i), true))}, ${esc(sem)}</span></div>
      <div class="av-cambiar"><span class="suave peq">${esc(t("Cambiar por:"))}</span></div></div>`);
        const zona = $(".av-cambiar", f);
        for (const c of candidatos(a.mier, a.cual, a.pu, a.i).filter((x) => x.est === "libre" && L.clave(x.h.nombre) !== L.clave(a.nombre)).slice(0, 3)) {
            const b = el(`<button class="btn peq sug">${esc(c.h.nombre)}</button>`);
            b.title = c.info.join(" · ");
            b.onclick = () => { poner(a.mier, a.cual, a.pu, a.i, c.h.nombre); refrescar(); toast(t("Cambiado: {a} → {b}", { a: a.nombre, b: c.h.nombre })); };
            zona.appendChild(b);
        }
        const otro = el(`<button class="btn peq enlace">${esc(t("Otro…"))}</button>`);
        otro.onclick = () => elegir(a.mier, a.cual, a.pu, a.i);
        zona.appendChild(otro);
        caja.appendChild(f);
    });
    if (avisos.length > max) {
        const b = el(`<button class="btn enlace peq">${esc(t("Ver los {n} avisos", { n: avisos.length }))}</button>`);
        b.onclick = () => { $$(".mas-av", caja).forEach((x) => x.classList.remove("oculto")); b.remove(); };
        caja.appendChild(b);
    }
    return caja;
}
// ---------------------------------------------------------------- añadir una tabla hecha (foto o captura)
function imagenGuardada() {
    const img = (S.datos.archivos || {}).serv_tabla;
    if (!img)
        return null;
    const vis = mesesVisibles().map(([x, y]) => `${x}-${y}`);
    return (img.meses || []).some((k) => vis.includes(k)) ? img : null;
}
export async function anadirTablaHecha() {
    const f = await elegirArchivo("image/*");
    if (!f)
        return;
    const fin = cargando(t("Leyendo la tabla… (puede tardar unos segundos)"));
    let r;
    try {
        const O = await import("../comun/ocr.js");
        r = await O.leerTablaServicios(f, S.datos.hermanos, { diaFinde: diaF(), alias: cfg().ocr_alias || {} });
        r.imagen = await O.imagenPequena(f);
    }
    catch (e) {
        S.registrarError(e, "leer tabla de servicios");
        fin();
        mensaje(t("Añadir tabla hecha"), t("No he podido leer esa imagen. Tiene que ser la tabla de servicios (como la que se pone en el tablón), bien recta y con buena luz."));
        return;
    }
    fin();
    const semanas = Object.keys(r.semanas).sort();
    if (!semanas.length) {
        mensaje(t("Añadir tabla hecha"), t("No he encontrado las fechas en la imagen. Tiene que ser la tabla de servicios, con «Miércoles 4», «Sábado 7»…"));
        return;
    }
    // vista previa para comprobar antes de guardar
    const id = idiomaActual();
    const filas = semanas.map((mier) => {
        const sv = r.semanas[mier];
        const pon = (ns) => (ns || []).filter(Boolean).map((n) => n.startsWith("?") ? `<span class="duda-n" data-d="${esc(n.slice(1))}">${esc(n.slice(1))} ?</span>` : esc(n)).join(", ") || `<span class="suave">—</span>`;
        const asam = r.asambleas.includes(mier);
        return `<tr><td><b>${esc(L.rangoSemana(mier, id))}</b></td>${asam ? `<td colspan="6"><b>${esc(t("ASAMBLEA DE CIRCUITO"))}</b></td>` :
            `<td>${pon(sv.oracion)}<br>${pon(sv.finde.oracion)}</td><td>${pon(sv.acomodador)}</td><td>${pon(sv.micros)}</td><td>${pon([(sv.audio || [])[1], (sv.audio || [])[0]])}</td><td>${pon(sv.plataforma)}</td><td>${pon(sv.atalaya)}</td>`}</tr>`;
    }).join("");
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Esto es lo que he leído, con los nombres de tus hermanos. Compruébalo con la imagen; lo que falte lo puedes poner luego tocando la casilla."))}</p>
    ${r.dudas.length ? `<div class="carta pad dudas-ocr"><b>${esc(t("¿Quién es…?"))}</b><p class="suave peq" style="margin:2px 0 8px">${esc(t("Estos nombres no los he encontrado en Hermanos. Dime quién es y lo recordaré para la próxima vez."))}</p></div>` : ""}
    <div class="previa-tabla"><table><thead><tr><th></th>${["oracion", "acomodador", "micros", "audio", "plataforma", "atalaya"].map((pu) => `<th>${esc(PT(pu))}</th>`).join("")}</tr></thead><tbody>${filas}</tbody></table></div>
    <details style="margin-top:10px"><summary class="suave">${esc(t("Ver la imagen"))}</summary><img src="${r.imagen}" style="width:100%;margin-top:8px;border-radius:8px"></details>
    <label class="check" style="margin-top:10px"><input type="checkbox" data-c="img" checked> ${esc(t("Guardar también la imagen para compararla"))}</label>
    ${r.asambleas.length ? `<label class="check"><input type="checkbox" data-c="asam" checked> ${esc(t("Apuntar las asambleas en Eventos"))}</label>` : ""}</div>`);
    const elegidos = {};
    if (r.dudas.length) {
        const zona = $(".dudas-ocr", cuerpo);
        const hs = S.datos.hermanos.lista.filter((h) => h.sexo === "H").sort((a, b) => a.nombre.localeCompare(b.nombre));
        for (const dd of r.dudas) {
            const fila = el(`<label class="campo dudas-fila"><span>«${esc(dd)}»</span><select><option value="">${esc(t("Dejar vacío"))}</option>
        ${hs.map((h) => `<option>${esc(h.nombre)}</option>`).join("")}</select></label>`);
            $("select", fila).onchange = (e) => {
                elegidos[dd] = /** @type {ControlFormulario} */ e.target.value;
                $$(`.duda-n[data-d="${CSS.escape(dd)}"]`, cuerpo).forEach((x) => { x.textContent = /** @type {ControlFormulario} */ e.target.value || `${dd} ?`; x.classList.toggle("ok", !!e.target.value); });
            };
            zona.appendChild(fila);
        }
    }
    const real = (n) => (n && n.startsWith("?") ? elegidos[n.slice(1)] || "" : n || "");
    dialogo({ titulo: t("Añadir tabla hecha"), cuerpo, ancho: true, pie: [{ texto: t("Cancelar") }, { texto: t("Guardar en Servicios"), clase: "acento", accion: (d) => {
                    const alias = (cfg().ocr_alias ||= {});
                    for (const [dd, n] of Object.entries(elegidos))
                        if (n)
                            alias[L.clave(dd)] = n;
                    for (const sv of Object.values(r.semanas)) {
                        for (const pu of L.PUESTOS_SEMANA)
                            if (sv[pu])
                                sv[pu] = sv[pu].map(real);
                        if (sv.oracion)
                            sv.oracion = sv.oracion.map(real);
                        if (sv.finde.oracion)
                            sv.finde.oracion = sv.finde.oracion.map(real);
                    }
                    deshacer = copiaParaDeshacer(semanas);
                    for (const mier of semanas) {
                        const sv = r.semanas[mier];
                        if (r.asambleas.includes(mier))
                            continue;
                        vaciarSemana(mier);
                        for (const pu of L.PUESTOS_SEMANA)
                            if (sv[pu] && sv[pu].length)
                                for (let i = 0; i < sv[pu].length; i++)
                                    poner(mier, "semana", pu, i, sv[pu][i]);
                        (sv.oracion || []).forEach((n, i) => poner(mier, "entre", "oracion", i, n));
                        (sv.finde.oracion || []).forEach((n, i) => poner(mier, "finde", "oracion", i, n));
                    }
                    if ($("[data-c=asam]", cuerpo) && /** @type {HTMLInputElement} */ $("[data-c=asam]", cuerpo).checked) {
                        for (const mier of r.asambleas)
                            if (!Sem.asamblea(mier))
                                Sem.ponerAsamblea(mier, "circuito");
                    }
                    if ( /** @type {HTMLInputElement} */$("[data-c=img]", cuerpo).checked) {
                        S.datos.archivos.serv_tabla = { nombre: f.name, b64: r.imagen, meses: r.meses.map(([x, y]) => `${x}-${y}`), fecha: L.hoyIso() };
                        S.guardar("archivos");
                        estado.comparar = true;
                    }
                    // los meses de la tabla, a la lista de meses
                    for (const [x, y] of r.meses)
                        if (!cfg().serv_lista.includes(`${x}-${y}`))
                            cfg().serv_lista.push(`${x}-${y}`);
                    S.guardar("cfg");
                    ponerMeses(r.meses);
                    d.cerrar();
                    refrescar();
                    toast(t("Tabla añadida. Revisa los avisos de arriba."));
                } }] });
}
/** En el móvil: cada semana en una tarjeta, de arriba abajo (como la hoja). */
function semanasMovil(a, m) {
    const caja = el(`<div class="serv-movil"><div class="sm-mes">${esc(L.may(L.mesTxt(m, idiomaActual())))} ${a}</div></div>`);
    const n = L.cuantos(cfg());
    for (const mier of L.miercolesServicios(a, m)) {
        const asam = Sem.asamblea(mier);
        const evs = Sem.eventosSemana(mier).map(Sem.nombreEvento);
        const c = el(`<div class="carta sm-semana"><div class="sm-cab"><b>${esc(textoFecha(mier, "entre", m))} · ${esc(textoFecha(mier, "finde", m))}</b>
      ${evs.length ? `<span class="chip-mini">${esc(evs.join(", "))}</span>` : ""}</div></div>`);
        if (asam) {
            c.appendChild(el(`<div class="sm-asam">${esc(asam)}</div>`));
            caja.appendChild(c);
            continue;
        }
        const s = semanaDe(mier);
        const fila = (titulo, pu, huecosDe) => {
            const f = el(`<div class="sm-fila" style="--c:${COLORES[pu]}"><div class="sm-que">${esc(titulo)}</div><div class="sm-quien"></div></div>`);
            for (const [cual, i, etq] of huecosDe) {
                const sin = cual !== "semana" && Sem.sinReunion(mier, cual);
                const nombre = sin ? "" : (nombres(mier, cual, pu)[i] || "").trim();
                const ch = nombre && (cual !== "finde" || pu === "atalaya") && pu !== "oracion" ? L.choqueConReunion(nombre, s, pu) : null;
                const vec = nombre && !sin ? vecina(nombre, mier, cual, pu) : null;
                const b = el(`<button type="button" ${sin ? "disabled" : ""}><span class="${nombre ? (ch && ch.duro ? "choca" : vec ? "vecina" : "") : "vacio-n"}">${sin || nombre ? esc(sin || nombre) : "＋"}</span>${etq ? `<span class="sm-etq">${esc(etq)}</span>` : ""}</button>`);
                if (!sin)
                    b.onclick = () => elegir(mier, cual, pu, i);
                $(".sm-quien", f).appendChild(b);
            }
            c.appendChild(f);
        };
        const dE = textoFecha(mier, "entre", m).split(" ")[0], dF = textoFecha(mier, "finde", m).split(" ")[0];
        // 1.0.99: en el orden y con los que se hayan elegido en «Diseño de la tabla»
        const huecosN = (pu, cual = "semana") => [...Array(Math.max(n[pu] ?? 1, nombres(mier, cual, pu).filter(Boolean).length)).keys()];
        // 1.0.100: con «Cada reunión, otros hermanos», primero los del miércoles y luego los del sábado
        const conSitio = (pu, cual, i, dia) => [cual, i, [dia, etiquetaHueco(pu, i)].filter(Boolean).join(" · ")];
        const porReunion = (pu) => ["entre", "finde"].flatMap((cual) => {
            const orden = huecosN(pu, cual);
            if (pu === "audio")
                orden.reverse();
            return orden.map((i) => conSitio(pu, cual, i, cual === "entre" ? dE : dF));
        });
        for (const pu of L.ordenPuestos(cfg())) {
            if (pu === "oracion")
                fila(PT("oracion"), "oracion", [["entre", 0, `${dE} · ${t("inicio")}`], ["entre", 1, `${dE} · ${t("conclusión")}`], ["finde", 0, `${dF} · ${t("presidente")}`], ["finde", 1, `${dF} · ${t("conclusión")}`]]);
            else if (dividido(pu))
                fila(PT(pu), pu, porReunion(pu));
            else if (pu === "audio")
                fila(PT("audio"), "audio", huecosN("audio").reverse().map((i) => ["semana", i, PT(L.capacidad("audio", i))]));
            else if (pu === "atalaya" && (S.datos.servicios[mier] || {}).sin_atalaya)
                c.appendChild(el(`<div class="sm-fila" style="--c:${COLORES.atalaya}"><div class="sm-que">${esc(PT("atalaya"))}</div><div class="sm-quien"><button disabled><span class="vacio-n">${esc(t("Sin lectura (visita)"))}</span></button></div></div>`));
            else
                fila(PT(pu), pu, huecosN(pu).map((i) => conSitio(pu, "semana", i, "")));
        }
        if (conLimpieza()) {
            const g = Sem.limpiezaDe(mier);
            if (g)
                c.appendChild(el(`<div class="sm-fila" style="--c:${COLORES.limpieza}"><div class="sm-que">${esc(t("Limpieza"))}</div><div class="sm-quien"><button disabled><span>${esc(t("Grupos"))} ${g[0]} ${esc(t("y"))} ${g[1]}</span></button></div></div>`));
        }
        caja.appendChild(c);
    }
    return caja;
}
function tablaMes(a, m) {
    const n = L.cuantos(cfg());
    const columnas = [...L.ordenPuestos(cfg()), ...(conLimpieza() ? ["limpieza"] : [])];
    const env = el(`<div class="tabla-serv-env"><table class="tabla-serv"><thead><tr>
    <th class="mes">${esc(L.mesTxt(m, idiomaActual()).toUpperCase())}</th>
    ${columnas.map((pu) => `<th style="--c:${COLORES[pu]}">${esc((pu === "limpieza" ? t("Limpieza") : PT(pu)).toUpperCase())}</th>`).join("")}</tr></thead><tbody></tbody></table></div>`);
    const tb = $("tbody", env);
    const hoy = L.hoyIso();
    const celda = (mier, cual, pu, extra = "") => {
        const td = el(`<td class="nombre-c" style="--c:${COLORES[pu]}" ${extra}></td>`);
        const lista = nombres(mier, cual, pu);
        const huecos = Math.max(n[pu] || 1, lista.filter(Boolean).length);
        const s = semanaDe(mier);
        if (huecos > 1 && pu !== "oracion")
            td.classList.add("con-linea");
        const orden = [...Array(Math.max(1, huecos)).keys()];
        if (pu === "audio")
            orden.reverse(); // vídeo arriba, sonido abajo
        for (const i of orden) {
            const nombre = (lista[i] || "").trim();
            let choque = nombre && (cual !== "finde" || pu === "atalaya") ? L.choqueConReunion(nombre, s, pu) : null;
            const hh = nombre && pu === "acomodador" ? L.buscarHermano(S.datos.hermanos, nombre) : null;
            const noAcomoda = hh && !L.puedeSerPuesto(hh, "acomodador");
            if (noAcomoda && !(choque && choque.duro))
                choque = { duro: true, rol: null };
            const etqTxt = etiquetaHueco(pu, i);
            const etq = etqTxt ? `<small>${esc(etqTxt)}</small>` : "";
            const vec = nombre && !(choque && choque.duro) ? vecina(nombre, mier, cual, pu) : null;
            // la oración: la primera es la de inicio y la segunda la de conclusión
            // el sábado, la de inicio la hace el presidente
            const presi = L.esPresidente(cual, pu, i);
            const tras = pu === "oracion" && !(presi && !nombre) ? `<span class="tras ${presi ? "presi" : ""}">${esc(presi ? t("presidente") : i === 0 ? t("inicio") : t("conclusión"))}</span>` : "";
            const b = el(`<button type="button" class="n ${nombre ? "" : "vacia"} ${presi ? "presi" : ""} ${choque && choque.duro ? "choque" : vec ? "vecina" : ""}">${etq}${nombre ? esc(nombre) : presi ? "+ " + esc(t("Presidente")) : "+"}${tras}</button>`);
            b.title = noAcomoda && !choque.rol ? t("Acomodador: solo varones bautizados, siervos ministeriales y ancianos")
                : choque ? t("{n} tiene «{r}» esta semana", { n: nombre, r: L.rolTxt(choque.rol, idiomaActual()) })
                    : vec ? t("{n} ya está en la reunión del {f}", { n: nombre, f: textoFecha(vec[0], vec[1], m) })
                        : `${nombre ? nombre + " · " : ""}${PT(L.capacidad(pu, i), true)} · ${textoFecha(mier, cual === "semana" ? "entre" : cual, m)}`;
            b.onclick = () => elegir(mier, cual, pu, i);
            td.appendChild(b);
        }
        return td;
    };
    // Cada semana es un bloque: arriba la reunión de entre semana y abajo la del fin de semana.
    // Lo que es de toda la semana (plataforma, lector de La Atalaya, limpieza) va en una sola casilla.
    for (const mier of L.miercolesServicios(a, m)) {
        const asam = Sem.asamblea(mier);
        const pasada = L.diaFinde(mier, diaF()) < hoy;
        const filas = [el(`<tr class="semana-ini ${pasada ? "pasada" : ""}"></tr>`), el(`<tr class="fin-semana ${pasada ? "pasada" : ""}"></tr>`)];
        ["entre", "finde"].forEach((cual, k) => {
            const f = el(`<td class="fecha ${cual}"><button type="button"><span class="dia-txt">${esc(textoFecha(mier, cual, m))}</span></button></td>`);
            $("button", f).onclick = () => menuSemana(mier);
            if (cual === "entre" && !Sem.asamblea(mier)) {
                const ch = chipsEventos(mier);
                if (ch)
                    $("button", f).appendChild(el(`<span class="chips-fecha">${ch}</span>`));
            }
            filas[k].appendChild(f);
        });
        if (asam) {
            filas[0].appendChild(el(`<td class="asamblea" colspan="${columnas.length}" rowspan="2"><b>${esc(asam)}</b><div class="peq">${esc(t("No hay reuniones esta semana"))}</div></td>`));
        }
        else {
            // la oración es de cada reunión; lo demás, los mismos hermanos los dos días (una sola casilla)
            const oracionO = (cual) => {
                const sin = Sem.sinReunion(mier, cual);
                return sin ? el(`<td class="nombre-c sin-reunion" style="--c:${COLORES.oracion}"><b>${esc(sin)}</b></td>`) : celda(mier, cual, "oracion");
            };
            const sinAt = (S.datos.servicios[mier] || {}).sin_atalaya;
            // 1.0.100: con «Cada reunión, otros hermanos», acomodadores, micros, vídeo y plataforma van en las dos filas
            const deReunion = (cual, pu) => {
                const sin = Sem.sinReunion(mier, cual);
                return sin ? el(`<td class="nombre-c sin-reunion" style="--c:${COLORES[pu]}"><b>${esc(sin)}</b></td>`) : celda(mier, cual, pu);
            };
            for (const pu of columnas) { // 1.0.99: en el orden de «Diseño de la tabla»
                if (pu === "limpieza")
                    continue;
                if (pu === "oracion") {
                    filas[0].appendChild(oracionO("entre"));
                    filas[1].appendChild(oracionO("finde"));
                }
                else if (dividido(pu)) {
                    filas[0].appendChild(deReunion("entre", pu));
                    filas[1].appendChild(deReunion("finde", pu));
                }
                else if (pu === "atalaya" && sinAt)
                    filas[0].appendChild(el(`<td class="nombre-c sin-reunion" style="--c:${COLORES.atalaya}" rowspan="2"><span class="peq">${esc(t("Sin lectura (visita)"))}</span></td>`));
                else
                    filas[0].appendChild(celda(mier, "semana", pu, 'rowspan="2"'));
            }
            if (conLimpieza()) {
                const g = Sem.limpiezaDe(mier);
                const td = el(`<td class="nombre-c limpieza-c" style="--c:${COLORES.limpieza}" rowspan="2"><button type="button" class="n">${g ? esc(t("Grupos")) + `<b>${g[0]} ${esc(t("y"))} ${g[1]}</b>` : "+"}</button></td>`);
                $("button", td).onclick = () => dialogoLimpieza(mier);
                filas[0].appendChild(td);
            }
        }
        filas.forEach((f) => tb.appendChild(f));
    }
    return env;
}
async function menuSemana(mier) {
    const opciones = [
        { valor: "eventos", icono: "estrella", color: "#5b3a99", titulo: t("Eventos especiales"), texto: t("Asamblea, Conmemoración, visita del superintendente u otro.") },
        { valor: "limpiar", icono: "escoba", color: "#5c6b73", titulo: t("Vaciar esta semana"), texto: t("Quita los nombres de las dos reuniones.") },
    ];
    const v = await menuOpciones(L.rangoSemana(mier, idiomaActual()), opciones);
    if (v === "eventos")
        location.hash = "#eventos";
    else if (v === "limpiar") {
        deshacer = copiaParaDeshacer([mier]);
        vaciarSemana(mier);
        guardar();
        refrescar();
    }
}
/** Lo que no se usa a diario, en un solo menú. */
async function opcionesServicios() {
    const v = await menuOpciones(t("Más opciones"), [
        { valor: "diseno", icono: "tabla", color: "#a8770f", titulo: t("Diseño de la tabla"), texto: t("Cuántos acomodadores, micros…, el orden y el nombre de cada columna.") },
        { valor: "quien", icono: "persona", color: "#2e6b78", titulo: t("Quién puede"), texto: t("Quién lleva el sonido, el vídeo, lee La Atalaya…") },
        { valor: "cada", icono: "persona", color: "#2c7a4b", titulo: cada() ? t("Cada reunión, otros hermanos: sí") : t("Cada reunión, otros hermanos: no"),
            texto: cada() ? t("El miércoles y el sábado van hermanos distintos. Toca para que vuelvan a ser los mismos.") : t("Toca para que el sábado vayan otros hermanos que el miércoles (y al revés).") },
        { valor: "foto", icono: "subir", color: "#2c5aa0", titulo: t("Añadir tabla hecha"), texto: t("Una foto o captura de una tabla de servicios ya hecha.") },
        { valor: "cero", icono: "papelera", color: "#b3261e", titulo: t("Borrar todo"), texto: t("Empezar de cero. Los hermanos y los programas no se tocan.") },
        { valor: "plantilla", icono: "pdf", color: "#8a5a2b", titulo: t("Plantilla del PDF"), texto: t("La de ejemplo o la vuestra.") },
    ]);
    if (v === "diseno")
        disenoTabla();
    else if (v === "quien")
        quienPuede();
    else if (v === "plantilla")
        import("../comun/editor-plantilla.js").then((E) => E.elegirPlantilla("servicios", { datos: datosServicios }));
    else if (v === "cada")
        cambiarCadaReunion(!cada());
    else if (v === "foto")
        anadirTablaHecha();
    else if (v === "cero")
        empezarDeCero();
}
async function empezarDeCero() {
    if (!(await confirmar(t("Empezar de cero"), t("¿Borrar todos los servicios de todos los meses (también las oraciones)?\nLos hermanos, las demás partes de la reunión y los eventos no se tocan."), { si: t("Borrar todo"), peligro: true })))
        return;
    const todas = Object.keys(S.datos.servicios);
    deshacer = copiaParaDeshacer(todas, { recuperarMeses: true });
    for (const mier of todas)
        vaciarSemana(mier);
    cfg().serv_lista = []; // sin meses: sale la pantalla de inicio
    cfg().serv_ver = [];
    S.guardar("cfg");
    estado.a = null;
    guardar();
    refrescar();
    toast(t("Servicios borrados. Puedes deshacerlo con «Deshacer»."));
}
// ---------------------------------------------------------------- limpieza (2 grupos por semana)
export function dialogoLimpieza(mier) {
    const c = cfg().limpieza || {};
    const actual = Sem.limpiezaDe(mier);
    const cuerpo = el(`<div>
    <p style="margin-top:0">${esc(t("Cada semana limpian 2 grupos, por turnos. Las semanas de asamblea no cuentan."))}</p>
    <div class="rejilla">
      <label class="campo"><span>${esc(t("¿Cuántos grupos hay?"))}</span><input type="number" min="2" max="20" data-c="n" value="${c.grupos || 6}"></label>
      <label class="campo"><span>${esc(t("La semana del {f} limpian los grupos", { f: L.rangoSemana(mier, idiomaActual()) }))}</span><select data-c="g"></select></label>
    </div>
    <p class="suave peq" style="margin:8px 0 0">${esc(t("Desde esa semana en adelante se ponen solos (también en el programa). Las semanas de antes no se tocan."))}</p></div>`);
    const sel = /** @type {ControlFormulario} */ $("[data-c=g]", cuerpo), num = /** @type {ControlFormulario} */ $("[data-c=n]", cuerpo);
    const pintar = () => {
        const N = Math.max(2, Number(num.value) || 2);
        const elegido = Number(sel.value) || (actual ? actual[0] : 1);
        sel.innerHTML = "";
        for (let g = 1; g <= N; g++)
            sel.appendChild(el(`<option value="${g}" ${g === elegido ? "selected" : ""}>${esc(t("{a} y {b}", { a: g, b: (g % N) + 1 }))}</option>`));
    };
    num.oninput = pintar;
    pintar();
    const pie = [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => d.cerrar(true) }];
    if (c.desde)
        pie.unshift({ texto: t("Quitar"), clase: "peligro", accion: (d) => d.cerrar("quitar") });
    dialogo({ titulo: t("Grupos de limpieza"), cuerpo, pie, alCerrar: (v) => {
            if (!v)
                return;
            if (v === "quitar") {
                delete cfg().limpieza;
                for (const [a, m] of S.meses()) {
                    const p = S.programa(a, m);
                    let cambio = false;
                    for (const s of p.semanas)
                        if (s.limpieza_auto) {
                            s.limpieza = "";
                            s.limpieza_auto = false;
                            cambio = true;
                        }
                    if (cambio)
                        S.guardarPrograma(p);
                }
            }
            else
                cfg().limpieza = { grupos: Math.max(2, Number(num.value) || 2), desde: mier, grupo: Number(sel.value) || 1 };
            S.guardar("cfg");
            Sem.sincronizar();
            refrescar();
        } });
}
// ---------------------------------------------------------------- elegir a mano
// 1.0.79: los servicios de todos los meses se calculan una vez por pantalla, no una por hueco
let usoCache = null;
function usoTodos() {
    const n = window.__nPinta || 0;
    if (!usoCache || usoCache.n !== n) {
        usoCache = { n, l: L.usoServicios(S.datos.servicios, diaF(), diaE(), cada()) };
        setTimeout(() => { usoCache = null; }, 0);
    }
    return usoCache.l;
}
/** Los que pueden hacer ese hueco, de mejor a peor: {h, est: libre|cerca|ocupado, info: [...]} */
function candidatos(mier, cual, pu, i) {
    const s = semanaDe(mier);
    const fecha = cual === "semana" ? mier : fechaReunion(mier, cual);
    const presi = L.esPresidente(cual, pu, i);
    const cap = presi ? "presidente_finde" : L.capacidad(pu, i);
    const porPersona = new Map();
    for (const u of usoTodos()) {
        if (u[3] === mier && u[1] === cap && u[4] === cual)
            continue;
        let l = porPersona.get(u[2]);
        if (!l)
            porPersona.set(u[2], (l = []));
        l.push(u);
    }
    const enEsta = new Set();
    if (pu === "oracion")
        nombres(mier, cual, "oracion").forEach((x, j) => { if (x && j !== i)
            enEsta.add(L.clave(x)); });
    else {
        // en la misma reunión (o en la semana, si van los mismos las dos reuniones)
        const mismos = cual === "semana" ? [...L.PUESTOS_SEMANA.map((x) => ["semana", x]), ...L.PUESTOS_DIVIDIBLES.map((x) => ["finde", x])]
            : [...L.PUESTOS_DIVIDIBLES.map((x) => [cual, x]), ...(cual === "finde" ? [["semana", "atalaya"]] : [])];
        for (const [c, x] of mismos)
            nombres(mier, c, x).forEach((y, j) => { if (y && !(x === pu && c === cual && j === i))
                enEsta.add(L.clave(y)); });
    }
    const mes = fecha.slice(0, 7);
    // el presidente del sábado: solo ancianos y siervos ministeriales
    const lista = S.datos.hermanos.lista.filter((h) => (presi ? L.puedePresidir(h, "finde") : L.puedePuesto(h, cap))).map((h) => {
        const kk = L.clave(h.nombre);
        const suyos = porPersona.get(kk) || [];
        const choque = cual !== "finde" || pu === "atalaya" ? L.choqueConReunion(h.nombre, s, pu) : null;
        const estaSemana = suyos.filter((u) => u[3] === mier && !L.esOracionCap(u[1]));
        const cerca = suyos.some((u) => !L.esOracionCap(u[1]) && Math.abs(L.diasEntre(fecha, u[0])) < 14);
        const enMes = suyos.filter((u) => (pu === "oracion" ? u[1] === cap : !L.esOracionCap(u[1])) && u[0].slice(0, 7) === mes).length;
        let est = "libre";
        const info = [];
        if (presi)
            info.push(h.privilegio === "anciano" ? t("Anciano") : t("Siervo ministerial"));
        if (enEsta.has(kk)) {
            est = "ocupado";
            info.push(cual === "semana" ? t("Ya tiene otro puesto esta semana") : t("Ya tiene otro puesto en esta reunión"));
        }
        // 1.0.100: quien está en la reunión de antes o de después, al final (se puede elegir igual)
        const cualR = cual === "semana" ? (pu === "atalaya" ? "finde" : null) : cual;
        const vec = cada() && cualR ? L.enReunionVecina(suyos, kk, mier, cualR) : null;
        if (vec) {
            est = "ocupado";
            info.push(t("Ya está en la reunión del {f}", { f: textoFecha(vec[0], vec[1], L.partes(mier).m) }));
        }
        if (choque) {
            if (choque.duro)
                est = "ocupado";
            else if (est === "libre")
                est = "cerca";
            info.push(t("Esta semana tiene: {r}", { r: L.rolTxt(choque.rol, idiomaActual()) }));
        }
        if (estaSemana.length && pu !== "oracion") {
            if (est === "libre")
                est = "cerca";
            info.push(t("Esta semana ya hace: {p}", { p: [...new Set(estaSemana.map((u) => PT(u[1], true)))].join(", ") }));
        }
        else if (cerca && est === "libre" && pu !== "oracion")
            est = "cerca";
        if (enMes >= 2 && est === "libre")
            est = "cerca";
        const ult = suyos.filter((u) => u[1] === cap && u[0] < fecha).sort((x, y) => (x[0] < y[0] ? 1 : -1))[0];
        if (ult) {
            const sem = Math.round(L.diasEntre(ult[0], fecha) / 7);
            info.push(sem <= 1 ? t("Lo hizo la semana pasada") : t("No lo hace desde hace {n} semanas", { n: sem }));
        }
        else
            info.push(t("Aún no lo ha hecho"));
        // «Equilibrio»: quien debe salir más pasa delante (como si llevara más tiempo sin hacerlo)
        const w = L.frecuencia(h, cap, cfg());
        return { h, est, info, enMes, w, dias: ult ? L.diasEntre(ult[0], fecha) : 9999 };
    });
    const orden = { libre: 0, cerca: 1, ocupado: 2 };
    lista.sort((x, y) => orden[x.est] - orden[y.est] || x.enMes / x.w - y.enMes / y.w || Math.min(y.dias, 400) * y.w - Math.min(x.dias, 400) * x.w || x.h.nombre.localeCompare(y.h.nombre));
    return lista;
}
function elegir(mier, cual, pu, i) {
    const actual = (nombres(mier, cual, pu)[i] || "").trim();
    const presi = L.esPresidente(cual, pu, i);
    const cap = L.capacidad(pu, i);
    const lista = candidatos(mier, cual, pu, i).filter((x) => L.clave(x.h.nombre) !== L.clave(actual));
    const recom = lista.filter((x) => x.est === "libre").slice(0, 3);
    const cuerpo = el(`<div class="elegir-serv">
    ${actual ? `<div class="es-actual"><div><span class="suave peq">${esc(t("Ahora"))}</span><b>${esc(actual)}</b></div>
      <button class="btn peligro" data-a="quitar">${ico("papelera")}<span>${esc(t("Quitar"))}</span></button></div>` : ""}
    ${recom.length ? `<div class="es-tit">${esc(actual ? t("Cambiar por") : t("Te recomiendo"))}</div><div class="es-recom"></div>` : ""}
    <details class="es-todos" ${recom.length ? "" : "open"}><summary>${esc(t("Ver a todos ({n})", { n: lista.length }))}</summary>
      <input type="search" placeholder="${esc(t("Buscar o escribir un nombre"))}" style="margin:8px 0">
      <div class="res"></div></details></div>`);
    let d;
    const res = $(".res", cuerpo), q = $("input", cuerpo);
    if (actual)
        $("[data-a=quitar]", cuerpo).onclick = () => d.cerrar("");
    for (const x of recom) {
        const b = el(`<button class="es-boton"><span class="es-ini">${esc(x.h.nombre.split(" ").filter((w) => w.length > 2 || /^[A-ZÁÉÍÓÚÑ]/.test(w)).map((w) => w[0]).slice(0, 2).join("").toUpperCase())}</span>
      <span class="esp"><b>${esc(x.h.nombre)}</b><span class="suave peq">${esc(x.info.join(" · "))}</span></span>${ico("mas1")}</button>`);
        b.onclick = () => d.cerrar(x.h.nombre);
        $(".es-recom", cuerpo).appendChild(b);
    }
    const pintar = () => {
        const txt = L.clave(q.value);
        res.innerHTML = "";
        const vis = lista.filter((x) => !txt || L.clave(x.h.nombre).includes(txt));
        for (const x of vis) {
            const b = el(`<button class="persona"><i class="punto ${x.est}"></i>
        <span><div class="t">${esc(x.h.nombre)}</div><div class="s">${esc(x.info.join(" · "))}</div></span></button>`);
            b.onclick = () => d.cerrar(x.h.nombre);
            res.appendChild(b);
        }
        const escrito = q.value.trim();
        if (escrito && !vis.some((x) => L.clave(x.h.nombre) === txt)) {
            const guardado = L.buscarHermano(S.datos.hermanos, escrito);
            const nombre = guardado ? guardado.nombre : L.capitalizar(escrito);
            const otro = el(`<button class="persona"><span style="width:10px"></span><span><div class="t">${esc(t("Usar «{n}»", { n: nombre }))}</div>
        <div class="s">${esc(guardado ? (L.puedeSerPuesto(guardado, cap) ? t("Está en Hermanos, pero no marcado para esto") : t("Acomodador: solo varones bautizados, siervos ministeriales y ancianos")) : t("No está en Hermanos (por ejemplo, «S. Circuito»)"))}</div></span></button>`);
            otro.onclick = () => d.cerrar(nombre);
            res.appendChild(otro);
        }
        if (!res.children.length)
            res.appendChild(el(`<p class="suave">${esc(presi ? t("No hay ancianos ni siervos ministeriales en «Hermanos».") : t("Nadie puede hacer este puesto. Márcalo en «Quién puede»."))}</p>`));
    };
    q.oninput = pintar;
    pintar();
    const nomPuesto = presi ? t("Presidente (hace la oración de inicio)") : pu === "oracion" ? (i === 0 ? t("Oración de inicio") : t("Oración de conclusión")) : PT(cap, true);
    const titulo = `${nomPuesto} · ${cual === "semana" ? L.rangoSemana(mier, idiomaActual()) : textoFecha(mier, cual, L.partes(mier).m)}`;
    d = dialogo({ titulo, cuerpo, alCerrar: (v) => {
            if (v === null || v === undefined)
                return;
            poner(mier, cual, pu, i, v);
            refrescar();
            if (v === "")
                toast(t("Quitado: {a}", { a: actual }));
        } });
}
// ---------------------------------------------------------------- rellenar / limpiar
function copiaParaDeshacer(mierc, { recuperarMeses = false } = {}) {
    const servicios = JSON.parse(JSON.stringify(S.datos.servicios));
    const programas = JSON.parse(JSON.stringify([...new Set(mierc.map(programaDe).filter(Boolean))]));
    const lista = [...(cfg().serv_lista || [])], ver = [...(cfg().serv_ver || [])];
    return () => {
        S.datos.servicios = servicios;
        for (const p of programas)
            S.guardarPrograma(p);
        if (recuperarMeses) {
            cfg().serv_lista = lista;
            cfg().serv_ver = ver;
            S.guardar("cfg");
        }
        guardar();
    };
}
function deshacerServicios() {
    const cambiado = deshacer();
    deshacer = null;
    refrescar();
    toast(t(cambiado === false ? "El reparto ya cambió." : "Deshecho."));
}
function intentarRepartir(mierc, opciones) {
    try {
        return aplicarRepartoServicios(mierc, opciones);
    }
    catch (e) {
        S.registrarError(e, "repartir servicios");
        toast(t("No se pudieron rellenar los servicios."), { error: true });
        return null;
    }
}
async function rellenarMes() {
    const mierc = semanasPendientesServicios(mesesVisibles());
    if (!mierc.length) {
        toast(t("Este mes ya ha pasado."));
        return;
    }
    // si ya hay nombres puestos: ¿solo los huecos, o repartir todo otra vez (más variado)?
    const puestos = mierc.reduce((k, mier) => k + L.nombresServicio(S.datos.servicios[mier]).length, 0);
    let deNuevo = false;
    if (puestos) {
        const v = await menuOpciones(t("Rellenar"), [
            { valor: "todo", icono: "varita", color: "#2b4f9e", titulo: t("Repartir todo de nuevo"), texto: t("Quita los nombres de las semanas que faltan y lo reparte otra vez en rueda: cada uno pasa por puestos distintos.") },
            { valor: "huecos", icono: "mas1", color: "#2c7a4b", titulo: t("Solo los huecos"), texto: t("Deja lo que ya está puesto y rellena lo que falta.") },
        ]);
        if (!v)
            return;
        deNuevo = v === "todo";
    }
    const fin = cargando(t("Buscando el reparto más variado…"));
    await new Promise((ok) => setTimeout(ok, 50));
    let reparto;
    try {
        reparto = intentarRepartir(mierc, { deNuevo });
    }
    finally {
        fin();
    }
    if (!reparto)
        return;
    if (reparto.deshacer)
        deshacer = reparto.deshacer;
    refrescar();
    toast(reparto.puestos ? t("He puesto {n} servicios sin chocar con la reunión.", { n: reparto.puestos }) : t("No había huecos que rellenar (o nadie puede hacerlos)."));
}
/** Preparar rellena solo los huecos del mes. */
export function rellenarServiciosDe(a, m) {
    return intentarRepartir(semanasPendientesServicios([[a, m]]), { mes: `${a}-${m}` });
}
/** Huecos de servicios que quedan en un mes (de hoy en adelante). */
export function huecosServicios(a, m) {
    const hoy = L.hoyIso();
    let k = 0;
    for (const mier of L.miercolesServicios(a, m)) {
        if (L.diaFinde(mier, diaF()) < hoy || Sem.asamblea(mier))
            continue;
        k += huecosServiciosSemana(S.datos.servicios[mier] || {}, cfg());
    }
    return k;
}
async function limpiarMes() {
    const mes = nombreMeses();
    if (!(await confirmar(t("Limpiar mes"), t("¿Quitar todos los servicios de {m}? También las oraciones.", { m: mes }), { si: t("Limpiar") })))
        return;
    const mierc = mesesVisibles().flatMap(([a, m]) => L.miercolesServicios(a, m));
    deshacer = copiaParaDeshacer(mierc);
    for (const mier of mierc)
        vaciarSemana(mier);
    guardar();
    refrescar();
}
// ---------------------------------------------------------------- 1.0.99 diseño de la tabla
// Cuántos hay de cada puesto (cfg.puestos2), en qué orden van las columnas (cfg.serv_orden) y cómo se llaman
// (cfg.serv_nombres). Se ve igual en la tabla, en el móvil, al rellenar y en el PDF.
export function disenoTabla() {
    const cuerpo = el(`<div class="serv-diseno">
    <p class="suave" style="margin-top:0">${esc(t("Elige cuántos hacen falta de cada cosa, en qué orden van las columnas y cómo se llaman. Se ve igual en la tabla, al rellenar y en el PDF."))}</p>
    <label class="sd-cada carta pad"><input type="checkbox" ${cada() ? "checked" : ""}>
      <span><b>${esc(t("Cada reunión, otros hermanos"))}</b><span class="suave peq">${esc(t("Acomodadores, micros, vídeo y plataforma: el miércoles unos y el sábado otros. Quien sirve en una reunión (también la oración o la lectura) no repite en la siguiente."))}</span></span></label>
    <div class="sd-lista"></div><div class="sd-aviso"></div></div>`);
    const lista = $(".sd-lista", cuerpo);
    $(".sd-cada input", cuerpo).onchange = async (e) => { if (!(await cambiarCadaReunion(/** @type {HTMLInputElement} */ e.target.checked))) /** @type {HTMLInputElement} */
        e.target.checked = cada(); };
    const orden = () => { const e = (cfg().serv_orden || []).filter((x) => L.ORDEN_PUESTOS.includes(x)); return [...new Set([...e, ...L.ORDEN_PUESTOS])]; };
    const ponerN = (pu, v) => { cfg().puestos2 = { ...(cfg().puestos2 || {}), [pu]: Math.max(0, Math.min(L.MAX_PUESTOS[pu], v)) }; };
    const pinta = () => {
        lista.innerHTML = "";
        const n = L.cuantos(cfg()), o = orden();
        o.forEach((pu, k) => {
            const fijo = pu === "oracion";
            const nota = fijo ? t("2 en cada reunión (inicio y conclusión)") : pu === "audio" ? (n.audio === 2 ? t("Uno al vídeo y otro al sonido") : n.audio === 1 ? t("Solo sonido") : t("No sale en la tabla"))
                : n[pu] ? "" : t("No sale en la tabla");
            const f = el(`<div class="sd-fila ${!fijo && !n[pu] ? "oculta" : ""}" style="--c:${COLORES[pu]}" data-pu="${pu}">
        <span class="sd-color"></span>
        <div class="sd-nombre"><input type="text" maxlength="24" value="${esc((cfg().serv_nombres || {})[pu] || "")}" placeholder="${esc(L.puestoTxt(pu, idiomaActual()))}" aria-label="${esc(t("Nombre de la columna"))}">
          <span class="suave peq">${esc(nota)}</span></div>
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
            if (!fijo) {
                $("[data-a=menos]", f).onclick = () => { ponerN(pu, n[pu] - 1); S.guardar("cfg"); pinta(); };
                $("[data-a=mas]", f).onclick = () => { ponerN(pu, n[pu] + 1); S.guardar("cfg"); pinta(); };
                /** @type {HTMLButtonElement | ControlFormulario} */ $("[data-a=menos]", f).disabled = n[pu] <= 0;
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
        const av = el(`<div class="carta pad sd-propia"><p class="peq" style="margin:0 0 8px">${esc(t("Usáis vuestra propia plantilla del PDF. Si añades más acomodadores o micros, pon también sus casillas en la plantilla (Acomodador 4, Micros 3…)."))}</p>
      <button class="btn peq">${ico("pdf")}<span>${esc(t("Abrir la plantilla"))}</span></button></div>`);
        $("button", av).onclick = () => { d.cerrar(true); import("../comun/editor-plantilla.js").then((E) => E.elegirPlantilla("servicios", { datos: datosServicios })); };
        $(".sd-aviso", cuerpo).appendChild(av);
    });
    const d = dialogo({ titulo: t("Diseño de la tabla"), cuerpo, clase: "dlg-serv-diseno", pie: [
            { texto: t("Como venía"), accion: () => { delete cfg().puestos2; delete cfg().serv_orden; delete cfg().serv_nombres; delete cfg().acom_sitios; S.guardar("cfg"); pinta(); toast(t("Vuelve a estar como venía.")); } },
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
function quienPuede() {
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
// ---------------------------------------------------------------- compartir (PDF como la tabla, o texto)
function textoMes() {
    const lineas = [`*${t("Servicios")} · ${nombreMeses()}*`];
    for (const [a, m] of mesesVisibles())
        for (const mier of L.miercolesServicios(a, m)) {
            const sv = S.datos.servicios[mier] || {};
            const asam = Sem.asamblea(mier);
            if (asam) {
                lineas.push(`\n*${textoFecha(mier, "entre", m)} – ${textoFecha(mier, "finde", m)}*: ${asam}`);
                continue;
            }
            const g = conLimpieza() ? Sem.limpiezaDe(mier) : null;
            lineas.push(`\n*${L.rangoSemana(mier, idiomaActual())}*`);
            for (const cual of ["entre", "finde"]) {
                const ors = nombres(mier, cual, "oracion");
                const partes = [[ors[0], cual === "finde" ? t("presidente") : t("inicio")], [ors[1], t("conclusión")]].filter(([n]) => n).map(([n, e]) => `${n} (${e})`);
                if (partes.length)
                    lineas.push(`${PT("oracion", true)} ${textoFecha(mier, cual, m)}: ${partes.join(", ")}`);
            }
            for (const pu of L.PUESTOS_SEMANA)
                for (const cual of L.cualesPuesto(pu, cfg())) {
                    const dia = cual === "semana" ? "" : ` ${textoFecha(mier, cual, m)}`; // 1.0.100: cada reunión por separado
                    if (pu === "audio") {
                        const au = nombres(mier, cual, pu);
                        for (const i of [1, 0])
                            if (au[i])
                                lineas.push(`${PT(L.capacidad(pu, i), true)}${dia}: ${au[i]}`);
                        continue;
                    }
                    const sit = pu === "acomodador" ? L.sitiosAcomodador(cfg()) : null;
                    const ns = nombres(mier, cual, pu).map((x, i) => (x && sit && sit[i] ? `${x} (${t(SITIOS[sit[i]]).toLowerCase()})` : x)).filter(Boolean);
                    if (ns.length)
                        lineas.push(`${PT(pu, true)}${dia}: ${ns.join(", ")}`);
                }
            if (g)
                lineas.push(`${t("Limpieza")}: ${L.textoLimpieza(g, idiomaActual())}`);
        }
    return lineas.join("\n");
}
/** Un solo botón: vista previa del PDF con Imprimir, Descargar, Compartir y el texto para WhatsApp. */
/** Lo que hay que mirar antes de imprimir los servicios: huecos, nombres que no están, choques y repeticiones. */
function comprobarServicios() {
    const id = idiomaActual();
    const res = [];
    const n = L.cuantos(cfg());
    const semanaTxt = (mier) => L.rangoSemana(mier, id);
    for (const [a, m] of mesesVisibles())
        for (const mier of L.miercolesServicios(a, m)) {
            if (Sem.asamblea(mier))
                continue;
            const sv = S.datos.servicios[mier] || {};
            const falta = [];
            for (const pu of L.PUESTOS_SEMANA) {
                if (pu === "atalaya" && sv.sin_atalaya)
                    continue;
                for (const cual of L.cualesPuesto(pu, cfg())) {
                    if (cual !== "semana" && Sem.sinReunion(mier, cual))
                        continue;
                    const ns = nombres(mier, cual, pu);
                    for (let i = 0; i < (n[pu] ?? 1); i++) {
                        const x = (ns[i] || "").trim();
                        if (!x)
                            falta.push(PT(L.capacidad(pu, i), true) + (cual === "semana" ? "" : ` (${textoFecha(mier, cual, m)})`));
                        else if (!/circuit/i.test(x) && !L.buscarHermano(S.datos.hermanos, x))
                            res.push({ f: mier, nivel: "aviso", semana: semanaTxt(mier), quien: x, texto: t("no está en Hermanos: ¿está bien escrito?") });
                    }
                }
            }
            for (const cual of ["entre", "finde"]) {
                if (Sem.sinReunion(mier, cual))
                    continue;
                const ns = nombres(mier, cual, "oracion");
                [0, 1].forEach((i) => { if (!(ns[i] || "").trim())
                    falta.push(`${L.esPresidente(cual, "oracion", i) ? t("Presidente") : `${PT("oracion", true)} ${i === 0 ? t("inicio") : t("conclusión")}`} (${textoFecha(mier, cual, m)})`); });
            }
            if (falta.length)
                res.push({ f: mier, nivel: "error", semana: semanaTxt(mier), quien: t("Sin nadie"), texto: falta.join(", ") });
        }
    for (const a of revisar().avisos) {
        res.push({ f: a.mier, nivel: ["choque", "doble"].includes(a.tipo) ? "error" : "aviso", semana: semanaTxt(a.mier), quien: a.nombre,
            texto: `${a.texto} · ${PT(L.capacidad(a.pu, a.i), true)}` });
    }
    const orden = (x) => (x.nivel === "error" ? 0 : 1);
    return res.sort((x, y) => (x.f < y.f ? -1 : x.f > y.f ? 1 : orden(x) - orden(y)));
}
async function verServicios() {
    const bytes = await pdfServicios();
    const textoWa = {
        texto: t("Texto para WhatsApp"), icono: "whatsapp", accion: async () => {
            const txt = textoMes();
            if (navigator.share && esMovil()) {
                try {
                    await navigator.share({ text: txt });
                    return;
                }
                catch { /* cancelado */ }
            }
            try {
                await navigator.clipboard.writeText(txt);
                toast(t("Texto copiado. Pégalo en WhatsApp."));
            }
            catch {
                window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank");
            }
        },
    };
    verPdf(bytes, `${t("Servicios")} ${nombreMeses()}.pdf`, `${t("Servicios")} · ${nombreMeses()}`, [textoWa], comprobarServicios());
}
const hex = (lib, h) => lib.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
/** El PDF: cada mes en una hoja apaisada, como la tabla de la pantalla, con los nombres completos. */
/** Los datos de los servicios para una plantilla propia (1.0.69): una reunión por bloque. */
export function datosServicios() {
    const bloques = [];
    for (const [aa, mm] of mesesVisibles()) {
        for (const mier of L.miercolesServicios(aa, mm)) {
            const asam = Sem.asamblea(mier);
            for (const cual of ["entre", "finde"]) {
                const d = { fecha: textoFecha(mier, cual, mm) };
                const evs = cual === "entre" ? Sem.eventosSemana(mier).map(Sem.nombreEvento) : [];
                const sin = asam || Sem.sinReunion(mier, cual);
                d.nota = sin || evs.join(" · ");
                if (!sin) {
                    const sem = (pu) => nombres(mier, dividido(pu) ? cual : "semana", pu); // 1.0.100: o los de esa reunión
                    const au = sem("audio");
                    Object.assign(d, { sonido: au[0] || "", video: au[1] || "", plataforma: sem("plataforma")[0] || "" });
                    // 1.0.99: tantos como se hayan elegido (acom1…acom6, micro1…micro6, plataforma2…)
                    for (let i = 0; i < 6; i++) {
                        d[`acom${i + 1}`] = sem("acomodador")[i] || "";
                        d[`micro${i + 1}`] = sem("micros")[i] || "";
                    }
                    for (let i = 1; i < 3; i++)
                        d[`plataforma${i + 1}`] = sem("plataforma")[i] || "";
                    const or = nombres(mier, cual, "oracion");
                    d.oracion1 = or[0] || "";
                    d.oracion2 = or[1] || "";
                    if (cual === "finde" && !(S.datos.servicios[mier] || {}).sin_atalaya)
                        d.atalaya = sem("atalaya")[0] || "";
                    if (cual === "entre") {
                        const g = Sem.limpiezaDe(mier);
                        if (g)
                            d.limpieza = `${g[0]} ${t("y")} ${g[1]}`;
                    }
                }
                bloques.push(d);
            }
        }
    }
    return { hoja: { meses: nombreMeses(), cong: cfg().congregacion ? t("Congregación {c}", { c: cfg().congregacion }) : "" }, bloques };
}
export async function pdfServicios() {
    const P = await import("../comun/plantillas.js");
    if (P.propia("servicios"))
        return await P.generar("servicios", datosServicios(), P.propia("servicios"), `${t("Servicios")} ${nombreMeses()}`);
    const meses = mesesVisibles();
    const { lib, doc, F } = await PDF.prepararDoc(`${t("Servicios")} ${nombreMeses()}`);
    const W = 595, H = 842, M = 22; // en vertical, como la hoja del tablón
    const cols = [...L.ordenPuestos(cfg()), ...(conLimpieza() ? ["limpieza"] : [])];
    const anchoF = 84, pesos = { oracion: 1.25, acomodador: 1, micros: 1, audio: 1.05, plataforma: 0.95, atalaya: 0.95, limpieza: 0.7 };
    const base = (W - 2 * M - anchoF) / cols.reduce((x, c) => x + pesos[c], 0);
    const ancho = Object.fromEntries(cols.map((pu) => [pu, base * pesos[pu]]));
    const xDe = {};
    let xx = M + anchoF;
    for (const pu of cols) {
        xDe[pu] = xx;
        xx += ancho[pu];
    }
    const negro = lib.rgb(0.1, 0.1, 0.1), blanco = lib.rgb(1, 1, 1), gris = lib.rgb(0.42, 0.42, 0.42);
    const anchoTxt = (txt, f, tam) => f.widthOfTextAtSize(txt, tam);
    const caja = (pg, x, y, w, h, color) => pg.drawRectangle({ x, y, width: w, height: h, color: color ? hex(lib, color) : blanco });
    const texto = (pg, txt, f, tam, x, y, w, color = negro) => pg.drawText(txt, { x: x + (w - anchoTxt(txt, f, tam)) / 2, y, size: tam, font: f, color });
    const linea = (pg, x1, y1, x2, y2, grosor = 1, color = negro, discontinua = false) => pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: grosor, color, ...(discontinua ? { dashArray: [3, 2.5] } : {}) });
    // el nombre completo si cabe; si no, se acorta («S. Guillem») sin cambiarlo
    const ajustar = (nn, tam, w) => {
        for (const f of L.formasCortas(nn))
            if (anchoTxt(f, F.N, tam) <= w)
                return [f, tam];
        const f = L.formasCortas(nn).at(-1);
        let ts = tam;
        while (ts > 8 && anchoTxt(f, F.N, ts) > w)
            ts -= 0.25;
        return [f, ts];
    };
    /** Varios nombres en una casilla, cada uno en su línea; con etiqueta pequeña encima si se da (Sonido, Vídeo). */
    const nombresEn = (pg, ns, x, y, w, h, { separar = true, etiquetas = null, detras = null } = {}) => {
        const lista = ns.length ? ns : [""];
        if (!lista.some(Boolean))
            return;
        const paso = h / lista.length;
        lista.forEach((nn, k) => {
            const yy = y + h - paso * (k + 1);
            if (separar && k > 0)
                linea(pg, x + 6, yy + paso, x + w - 6, yy + paso, 0.6, gris);
            const etq = etiquetas && etiquetas[k];
            const tam = Math.min(11.5, paso * (etq ? 0.42 : 0.5));
            if (etq)
                texto(pg, etq.toUpperCase(), F.B, Math.min(7.5, tam * 0.62), x, yy + paso / 2 + tam * 0.55, w, gris);
            if (!nn)
                return;
            if (detras && detras[k]) {
                // el nombre y, detrás, en pequeño y gris: «inicio» / «conclusión»
                const tt = Math.max(5.5, Math.min(7, tam * 0.62));
                const wd = anchoTxt(detras[k], F.N, tt) + 3;
                const [f, ts] = ajustar(nn, tam, w - 10 - wd);
                const wn = anchoTxt(f, F.N, ts);
                const x0 = x + (w - wn - wd) / 2, yb = yy + paso / 2 - ts * 0.35;
                pg.drawText(f, { x: x0, y: yb, size: ts, font: F.N, color: negro });
                pg.drawText(detras[k], { x: x0 + wn + 3, y: yb, size: tt, font: F.N, color: gris });
                return;
            }
            const [f, ts] = ajustar(nn, tam, w - 10);
            texto(pg, f, F.N, ts, x, yy + paso / 2 - ts * (etq ? 0.75 : 0.35), w);
        });
    };
    const cong = cfg().congregacion ? t("Congregación {c}", { c: cfg().congregacion }) : "";
    // dos meses por hoja (como la del tablón) o uno
    const hojas = [];
    for (let i = 0; i < meses.length; i += 2)
        hojas.push(meses.slice(i, i + 2));
    for (const grupo of hojas) {
        const pg = doc.addPage([W, H]);
        const tit = grupo.map(([a, m]) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`).join(" – ");
        pg.drawText(`${t("Servicios")} · ${tit}`, { x: M, y: H - M - 16, size: 17, font: F.B, color: negro });
        if (cong)
            pg.drawText(cong, { x: W - M - anchoTxt(cong, F.N, 10), y: H - M - 14, size: 10, font: F.N, color: gris });
        const cabH = 26, hueco = 14;
        let y = H - M - 32;
        const filasTot = grupo.reduce((n, [a, m]) => n + L.miercolesServicios(a, m).length * 2, 0);
        const filaH = Math.min(46, Math.floor((y - M - grupo.length * (cabH + hueco)) / filasTot));
        for (const [aa, mm] of grupo) {
            const mierc = L.miercolesServicios(aa, mm);
            caja(pg, M, y - cabH, anchoF, cabH, null);
            texto(pg, L.mesTxt(mm, idiomaActual()).toUpperCase(), F.B, 11, M, y - cabH / 2 - 4, anchoF);
            for (const pu of cols) {
                caja(pg, xDe[pu], y - cabH, ancho[pu], cabH, COLORES[pu]);
                const tt = (pu === "limpieza" ? t("Limpieza") : PT(pu)).toUpperCase();
                let tam = 9.5;
                while (tam > 6 && anchoTxt(tt, F.B, tam) > ancho[pu] - 6)
                    tam -= 0.5;
                texto(pg, tt, F.B, tam, xDe[pu], y - cabH / 2 - tam * 0.35, ancho[pu]);
            }
            for (const x of [M, ...cols.map((c) => xDe[c]), W - M])
                linea(pg, x, y, x, y - cabH, 1);
            linea(pg, M, y, W - M, y, 1.5);
            y -= cabH;
            linea(pg, M, y, W - M, y, 2);
            for (const mier of mierc) {
                const asam = Sem.asamblea(mier);
                const yTop = y, yBase = yTop - 2 * filaH;
                for (const pu of cols)
                    caja(pg, xDe[pu], yBase, ancho[pu], 2 * filaH, asam ? null : COLORES[pu]);
                ["entre", "finde"].forEach((cual, k) => {
                    const yy = yTop - (k + 1) * filaH;
                    const ft = textoFecha(mier, cual, mm);
                    const f = cual === "entre" ? F.B : F.N;
                    let tam = 11;
                    while (tam > 7 && anchoTxt(ft, f, tam) > anchoF - 10)
                        tam -= 0.5;
                    const evs = cual === "entre" && !asam ? Sem.eventosSemana(mier).map(Sem.nombreEvento) : [];
                    pg.drawText(ft, { x: M + 7, y: yy + filaH / 2 - tam * 0.35 + (evs.length ? 5 : 0), size: tam, font: f, color: negro });
                    if (evs.length) {
                        let te = 7.5;
                        const tx = evs.join(" · ").toUpperCase();
                        while (te > 5.5 && anchoTxt(tx, F.B, te) > anchoF - 12)
                            te -= 0.25;
                        pg.drawText(tx, { x: M + 7, y: yy + filaH / 2 - 9, size: te, font: F.B, color: lib.rgb(0.66, 0.42, 0) });
                    }
                    if (asam)
                        return;
                    const sin = Sem.sinReunion(mier, cual);
                    if (sin)
                        texto(pg, sin, F.B, 10.5, xDe.oracion, yy + filaH / 2 - 3.5, ancho.oracion);
                    else
                        nombresEn(pg, nombres(mier, cual, "oracion"), xDe.oracion, yy, ancho.oracion, filaH, { separar: false, detras: [cual === "finde" ? t("presidente") : t("inicio"), t("conclusión")] });
                });
                if (asam) {
                    const x0 = M + anchoF, wt = W - M - x0;
                    texto(pg, asam, F.B, 13, x0, yTop - filaH + 1, wt);
                    texto(pg, t("No hay reuniones esta semana"), F.N, 10.5, x0, yTop - filaH - 15, wt, gris);
                    for (const x of [M, x0, W - M])
                        linea(pg, x, yTop, x, yBase, x === M || x === W - M ? 2 : 1);
                }
                else {
                    // la raya entre las dos reuniones: en la fecha y en la oración (que es de cada reunión)
                    linea(pg, M, yTop - filaH, M + anchoF, yTop - filaH, 0.9, negro, true);
                    linea(pg, xDe.oracion, yTop - filaH, xDe.oracion + ancho.oracion, yTop - filaH, 0.9, negro, true);
                    // 1.0.100: cada puesto en su casilla (de la semana, o una por reunión); los acomodadores con su sitio
                    const sitios = L.sitiosAcomodador(cfg());
                    const enCasilla = (pu, cual, y0, h) => {
                        const ns = nombres(mier, cual, pu);
                        if (pu === "audio") {
                            if (L.cuantos(cfg()).audio === 1 && !ns[1])
                                nombresEn(pg, [ns[0] || ""], xDe.audio, y0, ancho.audio, h, { etiquetas: [PT("sonido")] });
                            else
                                nombresEn(pg, [ns[1] || "", ns[0] || ""], xDe.audio, y0, ancho.audio, h, { etiquetas: [PT("video"), PT("sonido")] });
                        }
                        else if (pu === "acomodador" && sitios) {
                            const lista = [...Array(Math.max(sitios.length, ns.filter(Boolean).length)).keys()].map((i) => ns[i] || "");
                            nombresEn(pg, lista, xDe[pu], y0, ancho[pu], h, { etiquetas: lista.map((_, i) => etiquetaHueco("acomodador", i)) });
                        }
                        else
                            nombresEn(pg, ns, xDe[pu], y0, ancho[pu], h);
                    };
                    for (const pu of ["acomodador", "micros", "audio", "plataforma", "atalaya"].filter((x) => cols.includes(x))) {
                        if (dividido(pu)) {
                            ["entre", "finde"].forEach((cual, k) => { if (!Sem.sinReunion(mier, cual))
                                enCasilla(pu, cual, yTop - (k + 1) * filaH, filaH); });
                            linea(pg, xDe[pu], yTop - filaH, xDe[pu] + ancho[pu], yTop - filaH, 0.9, negro, true);
                        }
                        else if (!(pu === "atalaya" && (S.datos.servicios[mier] || {}).sin_atalaya))
                            enCasilla(pu, "semana", yBase, 2 * filaH);
                    }
                    if (cols.includes("atalaya") && (S.datos.servicios[mier] || {}).sin_atalaya) {
                        const tx = t("Sin lectura (visita)");
                        let ts = 9;
                        while (ts > 5.5 && anchoTxt(tx, F.N, ts) > ancho.atalaya - 6)
                            ts -= 0.25;
                        texto(pg, tx, F.N, ts, xDe.atalaya, yTop - filaH - 3, ancho.atalaya, gris);
                    }
                    if (conLimpieza()) {
                        const g = Sem.limpiezaDe(mier);
                        if (g) {
                            texto(pg, t("Grupos"), F.N, 10, xDe.limpieza, yTop - filaH + 4, ancho.limpieza);
                            texto(pg, `${g[0]} ${t("y")} ${g[1]}`, F.B, 11, xDe.limpieza, yTop - filaH - 13, ancho.limpieza);
                        }
                    }
                    for (const x of [M, ...cols.map((c) => xDe[c]), W - M])
                        linea(pg, x, yTop, x, yBase, x === M || x === W - M ? 2 : 1);
                }
                linea(pg, M, yBase, W - M, yBase, 2);
                y = yBase;
            }
            y -= hueco;
        }
    }
    return await doc.save();
}

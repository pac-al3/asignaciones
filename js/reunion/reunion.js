// Reunión: el programa del mes (importar la Guía, poner nombres, rellenar solo, avisos y PDF).
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as PDF from "../comun/pdfs.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { pantallaInicio } from "../comun/ui.js";
import { comprobarPrograma } from "../comun/comprobar.js";
import { el, esc, ico, $, $$, dialogo, confirmar, mensaje, menuOpciones, toast, elegirArchivo, leerBytes, descargar, cargando, esMovil, conBarraAbajo, esTactil, b64, plegarAvisos } from "../comun/ui.js";
import { refrescar, enMenu, ir, veo } from "../app.js";
import { importarHecho } from "./hecho.js";
import { nombreCancion } from "./canciones-jw.js";
import { PROXY_JW } from "../config.js";
import * as Sem from "./semanas.js";
import { chipsEventos } from "../aplicacion/eventos.js";
import { horario, textoRango } from "../comun/horario.js";
import { dialogoHoras, horaPdf, horaReunion } from "./horas-partes.js";
import { acortador, ventanaPdf } from "./ventana-pdf.js";
import { avisoPlantilla } from "../comun/editor-plantilla.js";
import { mesAnteriorTxt } from "./coordinar.js";
import { alEscribir, contarHuecos, lateral, ponerHojaAlDia, programaSemana, soltarParte } from "./reunion-lateral.js";
import { lineaAhora, ordenarOpciones } from "../comun/lateral.js";
import { entrarEn, navReunion, pestanasReunion, ponerReunion, tituloReunion } from "./semana-movil.js";
const estado = { a: null, m: null, i: 0, deshacer: null };
function progActual() {
    const meses = S.meses();
    if (!meses.length)
        return null;
    if (estado.a === null || !S.programa(estado.a, estado.m)) {
        const hoy = L.partes(L.hoyIso());
        const sig = meses.find(([a, m]) => a > hoy.a || (a === hoy.a && m >= hoy.m)) || meses[meses.length - 1];
        [estado.a, estado.m] = sig;
        const p = S.programa(estado.a, estado.m);
        // la semana de hoy (o la primera que aún no ha pasado)
        const i = p.semanas.findIndex((s) => L.masDias(s.fecha, 4) >= L.hoyIso());
        estado.i = i >= 0 ? i : 0;
    }
    const p = S.programa(estado.a, estado.m);
    estado.i = Math.min(Math.max(0, estado.i), p.semanas.length - 1);
    return p;
}
const etiquetaMes = (a, m) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`;
const idiomaProg = (p) => p.idioma || "es";
// ---------------------------------------------------------------- página
/** 1.0.143 «Entre semana» y «Fin de semana» son dos apartados; donde no caben los dos en el menú, se cambia aquí. */
export function cambioReunion(cont, actual) {
    if (!veo("reunion") || !veo("finde") || (!conBarraAbajo() && enMenu("reunion") && enMenu("finde")))
        return;
    const seg = el(`<div class="segmento cambio-reunion" role="group" aria-label="${esc(t("Reunión"))}">
    <button type="button" data-r="reunion">${esc(t("Entre semana"))}</button><button type="button" data-r="finde">${esc(t("Fin de semana"))}</button></div>`);
    $$("[data-r]", seg).forEach((b) => {
        b.classList.toggle("activa", b.dataset.r === actual);
        b.setAttribute("aria-pressed", String(b.dataset.r === actual));
        b.onclick = () => ir(b.dataset.r);
    });
    cont.appendChild(seg);
}
/** 1.0.178 Sustituciones está en Reunión y en Hojitas: las dos pestañas, iguales en los dos sitios. */
export function pestanasSustituciones(pagina, enSustituciones) {
    const primera = pagina === "reunion" ? t("Programa") : t("Hojitas");
    const seg = el(`<div class="segmento seg-hojitas"><button data-s="" class="${enSustituciones ? "" : "activa"}" aria-pressed="${!enSustituciones}">${ico(pagina)}<span>${esc(primera)}</span></button>
    <button data-s="sustituciones" class="${enSustituciones ? "activa" : ""}" aria-pressed="${enSustituciones}">${ico("persona")}<span>${esc(t("Sustituciones"))}</span></button></div>`);
    $$("button", seg).forEach((b) => b.onclick = () => ir(pagina, b.dataset.s || ""));
    return seg;
}
/** 1.0.172 En el móvil, la semana en una línea: flechas a los lados y, al tocarla, la lista de todas. */
export function navSemana(semanas, actual, titulo, sub, elegir, anadir) {
    const i = semanas.findIndex((x) => x.valor === actual), grupos = [...new Set(semanas.map((x) => x.grupo))];
    const alFinal = i === semanas.length - 1 && anadir;
    const n = el(`<div class="nav-sem" role="group" aria-label="${esc(t("Semana"))}">
    <button type="button" class="btn" data-a="ant" aria-label="${esc(t("Semana anterior"))}" ${i > 0 ? "" : "disabled"}>${ico("izq")}</button>
    <label><b>${esc(titulo)}</b><small>${esc(sub)}</small><select aria-label="${esc(t("Elegir la semana"))}">
      ${grupos.map((g) => `<optgroup label="${esc(g)}">${semanas.filter((x) => x.grupo === g).map((x) => `<option value="${x.valor}" ${x.valor === actual ? "selected" : ""}>${esc(x.texto)}</option>`).join("")}</optgroup>`).join("")}
      ${anadir ? `<option value="mas">＋ ${esc(anadir.texto)}</option>` : ""}</select></label>
    ${alFinal ? `<button type="button" class="btn" data-a="anadir-mes" aria-label="${esc(anadir.texto)}">${ico("mas1")}</button>`
        : `<button type="button" class="btn" data-a="sig" aria-label="${esc(t("Semana siguiente"))}" ${i < semanas.length - 1 ? "" : "disabled"}>${ico("der")}</button>`}</div>`);
    $("[data-a=ant]", n).onclick = () => elegir(semanas[i - 1].valor);
    if (alFinal)
        $("[data-a=anadir-mes]", n).onclick = anadir.fn;
    else
        $("[data-a=sig]", n).onclick = () => elegir(semanas[i + 1].valor);
    const sel = $("select", n);
    sel.onchange = () => { if (sel.value !== "mas")
        return elegir(sel.value); sel.value = actual; anadir?.fn(); };
    return n;
}
/** 1.0.163 El Modo reunión, a la vista encima del programa de las dos reuniones. */
export function botonModo(mier, cual) {
    const b = el(`<button type="button" class="abre-modo" data-a="abrir-modo">${ico("modo")}<span><b>${esc(t("Modo reunión"))}</b>
    <small>${esc(t("Cada parte en grande, con su tiempo."))}</small></span>${ico("der")}</button>`);
    b.onclick = () => import("./modo-reunion.js").then((M) => M.abrirModoReunion(mier, cual));
    return b;
}
function barraVacia() {
    const b = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Reunión entre semana"))}</h1></div><div class="esp"></div>
    ${S.puedeDeshacer() ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}</div>`);
    if ($("[data-a=deshacer]", b))
        $("[data-a=deshacer]", b).onclick = deshacer;
    return b;
}
// 1.0.80: un mes con el visto bueno queda bloqueado; para cambiarlo hay que confirmarlo (y queda apuntado en la revisión)
const desbloqueados = new Set();
const claveP = (p) => `${p.anio}-${p.mes}`;
const bloqueado = (p) => (p.revision || {}).estado === "aprobado" && !desbloqueados.has(claveP(p));
async function desbloquear(p) {
    const rv = p.revision || {};
    if (!(await confirmar(t("Este mes tiene el visto bueno"), t("{n} le dio el visto bueno. Si cambias algo, quedará apuntado en Coordinación para que lo vean los demás.", { n: rv.por || t("Alguien") }), { si: t("Cambiar de todos modos") })))
        return false;
    desbloqueados.add(claveP(p));
    refrescar();
    return true;
}
/** Antes de cambiar un mes con el visto bueno, pide confirmarlo. */
export const puedoCambiarMes = async (p) => !bloqueado(p) || (await desbloquear(p));
async function paginaSustituciones(cont, semana) {
    const b = barraVacia();
    $("h1", b).textContent = esMovil() ? t("Alguien no puede") : $("h1", b).textContent;
    cont.appendChild(b);
    if (!esMovil())
        cont.appendChild(pestanasSustituciones("reunion", true));
    const caja = el(`<div></div>`);
    cont.appendChild(caja);
    (await import("./sustituciones.js")).paginaSustituciones(caja, semana);
}
let diaSustituciones = "";
/** 1.0.186 En el teléfono, la semana es la que se abrió en la agenda. Falso: esa semana aún no tiene programa. */
function semanaDelMovil() {
    const mier = entrarEn("entre"), [a, m] = L.mesDeSemana(mier), i = S.programa(a, m)?.semanas.findIndex((s) => s.fecha === mier) ?? -1;
    if (i < 0)
        return false;
    estado.a = a;
    estado.m = m;
    estado.i = i;
    return true;
}
/** El primer mes recién añadido, desde su primera semana (en el teléfono, la primera que aún no ha pasado). */
function irAMes(a, m) {
    estado.a = a;
    estado.m = m;
    estado.i = 0;
    if (!esMovil())
        return;
    const ss = S.programa(a, m)?.semanas || [];
    const s = ss.find((x) => L.masDias(x.fecha, 4) >= L.hoyIso()) || ss[0];
    if (s)
        ponerReunion(s.fecha, "entre");
}
export function paginaReunion(cont, sub = "") {
    const movil = esMovil();
    if (!movil)
        cambioReunion(cont, "reunion");
    if (sub === "sustituciones") {
        void paginaSustituciones(cont, diaSustituciones);
        diaSustituciones = "";
        return;
    }
    const conSemana = !movil || semanaDelMovil();
    const p = progActual();
    if (movil && p && !conSemana) {
        const falta = mesesQueFaltan();
        const texto = falta ? t("Añadir {m}", { m: nombreMeses(falta.meses).toLowerCase() }) : t("Añadir programa");
        cont.append(barraVacia(), navReunion({ texto, fn: elegirGuias }), pestanasReunion("reunion"), pantallaInicio({ icono: "reunion", color: "#2c5aa0", titulo: t("Aún no hay programa para esta semana."),
            texto: t("Atril busca la Guía en jw.org y pone todas las partes."), boton: texto, fn: elegirGuias }));
        return;
    }
    if (!p) {
        cont.appendChild(barraVacia());
        if (movil)
            cont.append(navReunion(), pestanasReunion("reunion"));
        const av = avisoPlantilla("reunion");
        if (av)
            cont.appendChild(av);
        cont.appendChild(pantallaInicio({ icono: "reunion", color: "#2c5aa0", titulo: t("Prepara la reunión"),
            texto: t("Añade la Guía de actividades (o el programa ya hecho). La app pone todas las partes y tú eliges quién las hace, o pulsas «Rellenar»."),
            boton: t("Preparar"), fn: abrirImportar,
            pasos: [t("Añade la Guía"), t("Rellenar"), t("Revisa y cambia lo que quieras"), t("PDF del programa")] }));
        return;
    }
    const s = p.semanas[estado.i];
    const va = idiomaProg(p);
    // ---- barra superior: mes y semanas (1.0.129: las opciones están en el lateral)
    const barra = el(`<div class="barra">
    <div class="titulo-pag"><h1>${esc(t("Reunión entre semana"))}</h1></div>
    <div class="meses-nav" role="group" aria-label="${esc(t("Mes"))}"></div>
    <div class="semana-nav" role="group" aria-label="${esc(t("Semana"))}"></div>
  </div>`);
    botonesMeses($(".meses-nav", barra));
    p.semanas.forEach((x, i) => {
        // «ant» y «sig»: las flechas del teclado
        const vecina = i === estado.i - 1 ? "ant" : i === estado.i + 1 ? "sig" : "";
        const b = el(`<button type="button" class="${i === estado.i ? "activa" : ""}" ${vecina ? `data-a="${vecina}"` : ""} ${i === estado.i ? `aria-current="true"` : ""}
      aria-label="${esc(L.rangoSemana(x.fecha, idiomaActual()))}">${L.partes(L.masDias(x.fecha, -2)).d}–${L.partes(L.masDias(x.fecha, 4)).d}</button>`);
        b.onclick = () => { estado.i = i; soltarParte(); refrescar(); };
        $(".semana-nav", barra).appendChild(b);
    });
    if (esMovil()) {
        const falta = mesesQueFaltan();
        const todas = S.meses().flatMap(([a, m]) => S.programa(a, m).semanas.map((x, i) => ({ valor: `${a}-${m}-${i}`, texto: L.rangoSemana(x.fecha, idiomaActual()), grupo: etiquetaMes(a, m) })));
        const nav = navSemana(todas, `${estado.a}-${estado.m}-${estado.i}`, ...tituloReunion(s.fecha, "entre"), (v) => { const [a, m, i] = v.split("-").map(Number); irASemana(a, m, i); }, { texto: falta ? t("Añadir {m}", { m: nombreMeses(falta.meses) }) : t("Añadir otro mes"), fn: elegirGuias });
        nav.dataset.titulo = "1";
        $(".meses-nav", barra).remove();
        $(".semana-nav", barra).remove();
        cont.append(barra, nav, pestanasReunion("reunion")); // «Alguien no puede» está en «⋯»
    }
    else {
        cont.append(barra, pestanasSustituciones("reunion", false));
        // la pestaña abre el día de la semana que se está viendo
        $("[data-s=sustituciones]", cont).onclick = () => verSustituciones(s);
    }
    const sinR = Sem.sinReunion(s.fecha, "entre");
    const contexto = { p, s, opciones: opcionesSemana(p, s), puedoCambiar: () => puedoCambiarMes(p) };
    const { aside, boton } = lateral(contexto, !sinR && !bloqueado(p));
    const izq = el(`<div class="reunion-prog"></div>`);
    const dos = el(`<div class="con-lateral reunion-dos"></div>`);
    dos.append(izq, aside);
    cont.append(dos, boton);
    // 1.0.68: la visita se apunta en Eventos (antes había también aquí una casilla); aquí solo se ve lo que hay esa semana
    const chips = chipsEventos(s.fecha);
    if (chips)
        izq.appendChild(el(`<div class="opciones-semana">${chips}</div>`));
    if (sinR) {
        izq.appendChild(el(`<div class="carta pad semana-asamblea">${ico("reunion")}<div><b>${esc(sinR)}</b>
      <div class="suave">${esc(!Sem.asamblea(s.fecha) ? t("Esta semana no hay reunión de entre semana: no se pone ninguna asignación.") : t("Esta semana no hay reuniones: no se pone ninguna asignación ni servicio, y la limpieza no cuenta."))}</div></div></div>`));
        // 1.0.83 si ya tenía nombres (por ejemplo, la reunión se cancela), se pueden pasar a otra semana
        if (L.huecos(s, true).some(([d, k, rol]) => rol !== "oracion" && (d[k] || "").trim())) {
            const b = el(`<button class="btn acento" style="margin-top:10px">${ico("calendario")}<span>${esc(t("Pasar los nombres a otra semana"))}</span></button>`);
            b.onclick = () => import("./coordinar.js").then((X) => X.moverSemana(p, s));
            izq.appendChild(b);
        }
        ponerHojaAlDia();
        return;
    }
    if (bloqueado(p)) {
        const rv = p.revision || {};
        const ban = el(`<div class="carta pad mes-bloqueado">${ico("candado")}<div class="esp"><b>${esc(t("Este mes tiene el visto bueno"))}</b>
      <div class="suave peq">${esc(t("{n} lo aprobó el {f}. Está bloqueado para que nadie lo cambie sin querer.", { n: rv.por || t("Alguien"), f: L.fechaCorta(rv.fecha || L.hoyIso(), idiomaActual()) }))}</div></div>
      <button class="btn">${esc(t("Cambiar algo"))}</button></div>`);
        $("button", ban).onclick = () => desbloquear(p);
        izq.appendChild(ban);
    }
    const pintarPrograma = () => programaSemana(contexto, L.may(L.textoDia(s.fecha, s.visita, { idioma: idiomaActual(), diaNormal: dia() })), va);
    if (!bloqueado(p))
        izq.append(lineaAhora(contexto.opciones.ahora));
    let programa = pintarPrograma();
    izq.append(...(movil ? [] : [botonModo(s.fecha, "entre")]), revisa(p, s), programa);
    alEscribir(() => { const n = pintarPrograma(); programa.replaceWith(n); programa = n; });
    ponerHojaAlDia();
}
function verSustituciones(s) {
    diaSustituciones = s.fecha;
    ir("reunion", "sustituciones");
}
function irASemana(a, m, i) {
    estado.a = a;
    estado.m = m;
    estado.i = i;
    ponerReunion(S.programa(a, m).semanas[i].fecha, "entre");
    soltarParte();
    refrescar();
}
/** 1.0.147 Desde «Esta semana»: abre la reunión de esa semana. */
export function abrirReunion(mier) {
    const [a, m] = L.mesDeSemana(mier), i = S.programa(a, m)?.semanas.findIndex((s) => s.fecha === mier) ?? -1;
    if (i >= 0) {
        estado.a = a;
        estado.m = m;
        estado.i = i;
        soltarParte();
    }
    ponerReunion(mier, "entre");
    ir("reunion");
}
// ---- los meses, como botones, y al lado el que falta por añadir (1.0.130)
/** Los meses del próximo número de la Guía (trae dos) que aún no están añadidos; null si no falta ninguno cercano. */
function mesesQueFaltan() {
    const hoy = L.partes(L.hoyIso());
    const ahora = hoy.a * 12 + hoy.m - 1;
    const numeroDeHoy = ahora - (ahora % 2);
    for (const inicio of [numeroDeHoy, numeroDeHoy + 2]) {
        const meses = [inicio, inicio + 1].filter((n) => n >= ahora).map((n) => [Math.floor(n / 12), (n % 12) + 1]).filter(([a, m]) => !S.programa(a, m));
        if (meses.length)
            return { numero: `${Math.floor(inicio / 12)}${String((inicio % 12) + 1).padStart(2, "0")}`, meses };
    }
    return null;
}
function nombreMeses(meses) {
    const id = idiomaActual();
    return L.may(meses.map(([, m]) => L.mesTxt(m, id)).join(id === "va" ? " i " : " y "));
}
function botonesMeses(caja) {
    const todos = S.meses();
    const falta = mesesQueFaltan();
    const caben = 3;
    const i = todos.findIndex(([a, m]) => a === estado.a && m === estado.m);
    const desde = Math.max(0, Math.min(i - 1, todos.length - caben));
    const hoy = L.partes(L.hoyIso());
    for (const [a, m] of todos.slice(desde, desde + caben)) {
        const activa = a === estado.a && m === estado.m;
        const nombre = L.may(L.mesTxt(m, idiomaActual()));
        const b = el(`<button type="button" class="${activa ? "activa" : ""}" ${activa ? `aria-current="true"` : ""} aria-label="${esc(etiquetaMes(a, m))}">${esc(activa ? nombre : nombre.slice(0, 3))}${a !== hoy.a ? ` <small>${a}</small>` : ""}</button>`);
        b.onclick = () => irASemana(a, m, 0);
        caja.appendChild(b);
    }
    if (todos.length > caben) {
        const sel = el(`<select class="mes" aria-label="${esc(t("Otro mes"))}" title="${esc(t("Otro mes"))}"><option value="">${esc(t("Otro mes"))}</option>
      ${todos.map(([a, m]) => `<option value="${a}-${m}">${esc(etiquetaMes(a, m))}</option>`).join("")}</select>`);
        sel.onchange = () => { if (sel.value) {
            const [a, m] = sel.value.split("-").map(Number);
            irASemana(a, m, 0);
        } };
        caja.appendChild(sel);
    }
    const mas = el(falta ? `<button type="button" class="nuevo" data-a="anadir-mes" aria-label="${esc(t("Añadir {m}", { m: nombreMeses(falta.meses) }))}">${ico("mas1")}<span>${esc(nombreMeses(falta.meses))}</span></button>`
        : `<button type="button" class="nuevo" data-a="anadir-mes" aria-label="${esc(t("Añadir otro mes"))}" title="${esc(t("Añadir otro mes"))}">${ico("mas1")}</button>`);
    mas.onclick = elegirGuias;
    caja.appendChild(mas);
}
// ---- lo que se puede hacer, en el orden que sirve ahora (sale en el lateral)
function opcionesSemana(p, s) {
    const siPuedo = (fn) => async () => { if (await puedoCambiarMes(p))
        fn(p); };
    const azul = "#2c5aa0", verde = "#2c7a4b", turquesa = "#0f766e", rojo = "#8b2824";
    const O = {
        deshacer: { a: "deshacer", icono: "deshacer", color: turquesa, titulo: t("Deshacer el último cambio"), fn: deshacer },
        rellenar: { a: "rellenar", icono: "varita", color: azul, titulo: t("Rellenar los huecos"), texto: t("Atril propone a quien lleva más tiempo sin parte."), fn: siPuedo(rellenar) },
        pdf: { a: "pdf", icono: "pdf", color: verde, titulo: t("PDF del programa"), texto: t("Para verlo, imprimirlo o mandarlo."), fn: () => menuPdf(p) },
        whatsapp: { a: "whatsapp", icono: "whatsapp", color: verde, titulo: t("Mandar la semana por WhatsApp"), texto: t("El programa de esta semana por WhatsApp."), fn: () => compartirSemana(p, s) },
        modo: { a: "modo-reunion", icono: "modo", color: verde, titulo: t("Modo reunión"), texto: t("Para el presidente: cada parte en grande, con su tiempo y los anuncios."), fn: () => import("./modo-reunion.js").then((M) => M.abrirModoReunion(s.fecha)) },
        nopuede: { a: "no-puede", icono: "error", color: rojo, titulo: t("Alguien no puede"), texto: t("Eliges quién es y te propongo a otro."), fn: () => verSustituciones(s) },
        mover: { a: "mover", icono: "calendario", color: turquesa, titulo: t("Pasar a otra semana"), texto: t("Los nombres de esta semana pasan a otra (o se cambian entre las dos)."), fn: () => import("./coordinar.js").then((X) => X.moverSemana(p, s)) },
        plantillas: { a: "plantillas", icono: "lista", color: turquesa, titulo: t("Plantillas de semana"), texto: t("Guarda una semana especial y ponla en otra con un toque."), fn: () => import("./coordinar.js").then((X) => X.plantillasSemana(p, s)) },
        importar: { a: "importar", icono: "subir", color: azul, titulo: t("Añadir programa"), texto: t("La Guía de jw.org o un programa ya hecho."), fn: menuImportar },
        horas: { a: "horas-partes", icono: "reloj", color: azul, titulo: t("Hora de la reunión"), texto: horaReunion() ? t("Empieza a las {h}.", { h: horaReunion() }) : t("Para ver a qué hora empieza y termina cada parte."), fn: () => dialogoHoras({ terminaA: (h) => horario(s, h).cancion3.fin }).then(() => refrescar()) },
        diseno: { a: "diseno-pdf", icono: "ajustes", color: turquesa, titulo: t("Diseño del PDF"), texto: t("La de ejemplo o la vuestra."), fn: () => import("../comun/editor-plantilla.js").then((E) => E.elegirPlantilla("reunion", { datos: () => datosPrograma(p) })) },
        maestros: { a: "mas-maestros", icono: "mas1", color: "#8f6510", titulo: t("Añadir una parte a «Seamos mejores maestros»"), fn: () => $("[data-a=anadir-maestros]")?.click() },
        vida: { a: "mas-vida", icono: "mas1", color: rojo, titulo: t("Añadir una parte a «Nuestra vida cristiana»"), fn: () => $("[data-a=anadir-vida]")?.click() },
        limpiar: { a: "limpiar", icono: "escoba", color: rojo, titulo: t("Quitar los nombres del mes"), texto: t("Quita los nombres del mes y deja el programa."), fn: siPuedo(limpiarMes) },
        borrar: { a: "borrar-meses", icono: "papelera", color: rojo, titulo: t("Borrar meses…"), texto: t("Borra meses enteros que ya no necesites."), fn: borrarMeses },
    };
    // 1.0.178 siempre en el mismo orden: lo de cada semana a la vista y lo demás, por grupos, en «Más opciones»
    const pasada = L.diaReunion(s.fecha, s.visita, dia()) < L.hoyIso();
    const principales = Sem.sinReunion(s.fecha, "entre") ? [O.mover, O.pdf] : pasada ? [O.pdf, O.whatsapp] : [O.rellenar, O.nopuede, O.pdf, O.whatsapp];
    const otras = (...l) => l.filter((o) => !principales.includes(o));
    return ordenarOpciones(loQueToca(p, s, O), [...principales, ...(S.puedeDeshacer() ? [O.deshacer] : [])], [
        { titulo: t("Preparar el mes"), opciones: otras(O.importar, O.rellenar, O.nopuede, O.whatsapp, O.mover, O.plantillas, ...(esMovil() ? [O.maestros, O.vida] : [])) },
        { titulo: t("Cómo sale el programa"), opciones: [O.horas, O.diseno] },
        { titulo: t("Borrar"), opciones: [O.limpiar, O.borrar] },
    ]);
}
/** «Ahora toca»: el paso que sigue según cómo está la semana. */
function loQueToca(p, s, O) {
    const hoy = L.hoyIso();
    const diaDe = (x) => L.diaReunion(x.fecha, x.visita, dia());
    const porHacer = (x) => diaDe(x) >= hoy && !Sem.sinReunion(x.fecha, "entre") && contarHuecos(x).vacios > 0;
    // la próxima semana del mes con huecos (si no hay, la primera que los tenga)
    const i = estado.i;
    const orden = [...p.semanas.keys()].filter((k) => k !== i).sort((x, y) => Number(x < i) - Number(y < i) || x - y);
    const otra = orden.find((k) => porHacer(p.semanas[k]));
    const irA = (a, m, k) => ({ a: "ir-semana", icono: "der", color: "#2c5aa0",
        titulo: t("Ir a la semana del {s}", { s: L.rangoSemana(S.programa(a, m).semanas[k].fecha, idiomaActual()) }), fn: () => irASemana(a, m, k) });
    const falta = mesesQueFaltan();
    const anadir = falta && { titulo: t("Falta añadir {m}", { m: nombreMeses(falta.meses).toLowerCase() }), texto: t("Atril busca la Guía en jw.org y pone todas las partes."),
        opcion: { a: "anadir-siguiente", icono: "mas1", color: "#2c5aa0", titulo: t("Añadir {m}", { m: nombreMeses(falta.meses).toLowerCase() }), fn: elegirGuias } };
    if (Sem.sinReunion(s.fecha, "entre"))
        return otra === undefined ? null
            : { titulo: t("Esta semana no hay reunión"), texto: t("En otra semana del mes faltan nombres."), opcion: irA(p.anio, p.mes, otra) };
    if (diaDe(s) < hoy) {
        for (const [a, m] of S.meses()) {
            const k = S.programa(a, m).semanas.findIndex((x) => diaDe(x) >= hoy);
            if (k >= 0)
                return { titulo: t("Esta semana ya ha pasado"), texto: t("La próxima reunión está en otra semana."), opcion: irA(a, m, k) };
        }
        return anadir;
    }
    const { vacios, total } = contarHuecos(s);
    const esHoy = diaDe(s) === hoy;
    if (vacios) {
        const todo = vacios === total;
        return { titulo: todo ? t("Aún no hay nombres") : vacios === 1 ? t("Falta 1 nombre") : t("Faltan {n} nombres", { n: vacios }), texto: t("Atril propone a quien lleva más tiempo sin parte."),
            opcion: { ...O.rellenar, titulo: todo ? t("Rellenar la semana") : vacios === 1 ? t("Rellenar el hueco") : t("Rellenar los {n} huecos", { n: vacios }) } };
    }
    if (esHoy)
        return { titulo: t("Hoy es la reunión"), texto: t("Cada parte en grande, con su tiempo y los anuncios."), opcion: { ...O.modo, titulo: t("Abrir el Modo reunión") } };
    if (otra !== undefined)
        return { titulo: t("Esta semana está completa"), texto: t("En otra semana del mes faltan nombres."), opcion: irA(p.anio, p.mes, otra) };
    return { titulo: t("El mes está completo"), texto: t("Ya lo puedes mandar o imprimir."), opcion: O.pdf };
}
const dia = () => Number(S.datos.cfg.dia_reunion ?? 2);
// ---------------------------------------------------------------- toda la semana en un mensaje, para el grupo
export function textoSemana(p, s) {
    const id = idiomaActual();
    const asam = Sem.sinReunion(s.fecha, "entre");
    const L1 = [`*${L.may(L.textoDia(s.fecha, s.visita, { idioma: id, diaNormal: dia() }))}*${s.visita ? ` · ${t("Visita del superintendente")}` : ""}`];
    if (asam)
        return `${L1[0]}\n${asam}`;
    const add = (etq, v) => { if (v)
        L1.push(`${etq}: ${v}`); };
    add(t("Presidente"), s.presidente);
    add(t("Oración inicial"), s.oracion_inicial);
    add(t("Consejero de la sala auxiliar"), s.consejero);
    let num = 0;
    const parte = (pt, conSala = false) => {
        num++;
        const quien = L.nombresParte(pt).join(" / ");
        const aux = conSala ? L.nombresParte(pt, "A").join(" / ") : "";
        L1.push(`${num}. ${pt.titulo}${quien ? ` — ${quien}` : ""}${aux ? ` (${t("aux.")}: ${aux})` : ""}`);
    };
    L1.push(`\n_${t("Tesoros de la Biblia")}_`);
    s.tesoros.forEach((pt) => parte(pt, L.sinAcentos(pt.titulo).toLowerCase().includes("lectura")));
    L1.push(`\n_${t("Seamos mejores maestros")}_`);
    s.maestros.forEach((pt) => parte(pt, true));
    L1.push(`\n_${t("Nuestra vida cristiana")}_`);
    s.vida.forEach((pt) => parte(pt));
    if (!s.visita)
        add(`${t("Estudio bíblico")}`, [s.estudio.conductor, s.estudio.lector].filter(Boolean).join(" / "));
    add(t("Oración final"), s.oracion_final);
    const sv = S.datos.servicios[s.fecha] || {};
    const serv = [];
    const ponS = (etq, ns) => { ns = (ns || []).filter(Boolean); if (ns.length)
        serv.push(`${etq}: ${ns.join(", ")}`); };
    ponS(L.puestoTxt("acomodador", id, true), sv.acomodador);
    ponS(L.puestoTxt("micros", id, true), sv.micros);
    ponS(L.puestoTxt("sonido", id, true), [(sv.audio || [])[0]]);
    ponS(L.puestoTxt("video", id, true), [(sv.audio || [])[1]]);
    ponS(L.puestoTxt("plataforma", id, true), sv.plataforma);
    ponS(L.puestoTxt("atalaya", id, true), sv.atalaya);
    if (serv.length)
        L1.push(`\n_${t("Servicios")}_`, ...serv);
    if (s.limpieza)
        L1.push(`\n${t("Limpieza")}: ${s.limpieza}`);
    return L1.join("\n");
}
const compartirSemana = (p, s) => compartirTexto(textoSemana(p, s));
export async function compartirTexto(txt) {
    if (navigator.share && esTactil()) {
        try {
            await navigator.share({ text: txt });
            return;
        }
        catch { /* cancelado */ }
    }
    try {
        await navigator.clipboard.writeText(txt);
        toast(t("Texto copiado. Pégalo en el grupo de WhatsApp."));
    }
    catch {
        window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank");
    }
}
function guardarProg(p) {
    S.guardarPrograma(p);
}
// ---------------------------------------------------------------- avisos («Revisa esta semana»)
const TIPOS_AVISO = { doble: "Dos cosas", ademas: "Dos tareas", servicio: "Servicios", ficha: "Su ficha", repite: "Repite parte", seguido: "Muy seguido", tiempo: "Tiempo" };
function revisa(p, s) {
    const progs = S.todosLosProgramas();
    const avisos = L.avisosSemana(s, L.usoPorPersona(progs, S.datos.historial), S.datos.hermanos, { serv: S.datos.servicios[s.fecha] || {}, roles: L.rolesPorPersona(progs, S.datos.historial), idioma: idiomaActual(),
        oracion_final_en_reunion: !!S.datos.cfg.oracion_final_en_reunion });
    if (!avisos.length) {
        if (!L.nombresSemana(s).length)
            return el("<div></div>");
        return el(`<div class="revisa ok">✓ ${esc(t("Esta semana está todo en orden"))}</div>`);
    }
    const n = {};
    for (const [tipo] of avisos)
        n[tipo] = (n[tipo] || 0) + 1;
    const caja = el(`<div class="revisa"><h3>${esc(t("Revisa esta semana"))}
    <span class="suave peq" style="font-weight:400">${Object.entries(n).map(([k, v]) => `${v} ${esc(t(TIPOS_AVISO[k]).toLowerCase())}`).join(" · ")}</span></h3></div>`);
    // 1.0.129: a la vista solo lo importante; «muy seguido», a un toque
    const menor = (tipo) => tipo === "seguido" || tipo === "ademas";
    avisos.sort((x, y) => Number(menor(x[0])) - Number(menor(y[0])));
    const max = avisos.length === 1 ? 1 : esMovil() ? avisos.length : Math.min(3, avisos.filter(([tipo]) => !menor(tipo)).length);
    avisos.forEach(([tipo, nombre, texto], i) => {
        const f = el(`<div class="aviso-fila ${i >= max ? "oculto mas-av" : ""}"><span class="chip ${tipo}">${esc(t(TIPOS_AVISO[tipo]))}</span>
      <b>${esc(nombre)}</b> <span class="suave">${esc(texto)}</span></div>`);
        caja.appendChild(f);
    });
    if (avisos.length > max) {
        const b = el(`<button class="btn enlace peq">${esc(t("Ver los {n} avisos", { n: avisos.length }))}</button>`);
        b.onclick = () => { $$(".mas-av", caja).forEach((x) => x.classList.remove("oculto")); b.remove(); };
        caja.appendChild(b);
    }
    return plegarAvisos(caja, "reunion", avisos.length);
}
// ---------------------------------------------------------------- elegir hermano (con símbolos e información)
function candidatos(rol, sala, sexo) {
    const hs = S.datos.hermanos.lista;
    let res = hs.filter((h) => L.puede(h, rol, sala || "P") && (!sexo || h.sexo === sexo));
    if (!res.length) {
        const hombre = L.ROLES_REUNION.includes(rol) || ["lectura", "discurso", "diria"].includes(rol);
        res = hs.filter((h) => h.activo !== false && !h.situacion && (!hombre || h.sexo === "H") && (!sexo || h.sexo === sexo));
    }
    return res;
}
function infoPersona(info) {
    const va = idiomaActual();
    const T = (r) => L.rolTxt(r, va);
    const fc = (iso) => { const d = L.partes(iso); return `${d.d} ${L.mesTxt(d.m, va).slice(0, 3)}`; };
    const trozos = [];
    if (info.fuera)
        trozos.push(t("Estará fuera esos días"));
    if (info.aqui.length)
        trozos.push(t("Esta semana: {r}", { r: info.aqui.map(T).join(", ") }));
    if (info.enServ.length)
        trozos.push(t("Servicio: {r}", { r: info.enServ.map((c) => t(L.COLUMNAS_SERVICIO[c])).join(", ") }));
    if (info.ultima) {
        const sem = Math.floor(L.diasEntre(info.ultima[0], estado._fecha) / 7);
        trozos.push(t("Última: {r} · {f} (hace {n} sem.)", { r: T(info.ultima[1]), f: fc(info.ultima[0]), n: sem }));
    }
    else
        trozos.push(t("Aún no ha tenido ninguna parte"));
    if (info.proxima)
        trozos.push(t("Próxima: {r} · {f}", { r: T(info.proxima[1]), f: fc(info.proxima[0]) }));
    return trozos.join(" · ");
}
// 1.0.88 «Para: padres y madres» debajo del título de la parte; tócalo para cambiarlo
export function chipPerfil(p, part) {
    const b = el(`<button type="button" class="perfil-parte ${part.perfil ? "si" : ""}"></button>`);
    b.innerHTML = part.perfil
        ? `${ico("hermanos")}<span>${esc(t("Para: {p}", { p: t(L.perfilTxt(part.perfil)) }))}${part.perfil_motivo && !part.perfil_mano ? ` <i>· ${esc(t("habla de «{m}»", { m: part.perfil_motivo }))}</i>` : ""}</span>`
        : `<span>${esc(t("Para cualquiera"))}</span>`;
    b.title = t("¿Para quién es esta parte?");
    b.onclick = async () => {
        const v = await menuOpciones(t("¿Para quién es esta parte?"), [
            { valor: "-", icono: "hermanos", color: "#5c6b73", titulo: t("Para cualquiera"), texto: t("Se reparte como siempre.") },
            ...L.PERFILES_PARTE.map(([k, pl]) => ({ valor: k, icono: k === "nombrados" ? "estrella" : "hermanos", color: k === "nombrados" ? "#8b2824" : "#5b3a99", titulo: t(pl),
                texto: k === "nombrados" ? t("Temas delicados, como la sangre. Solo ancianos o siervos ministeriales.") : t("Al rellenar, primero quien tenga esta etiqueta en Hermanos.") })),
        ]);
        if (!v)
            return;
        if (v === "-")
            delete part.perfil;
        else
            part.perfil = v;
        part.perfil_mano = true;
        delete part.perfil_motivo;
        S.guardarPrograma(p);
        refrescar();
    };
    return b;
}
/** Quién puede hacer esa parte, de más a menos disponible (libre y que más tiempo lleva sin parte, primero). */
let rolesCache = null; // 1.0.81: al calcular muchos a la vez (suplentes), una sola vez
function rolesAhora() {
    if (!rolesCache) {
        rolesCache = L.rolesPorPersona(S.todosLosProgramas(), S.datos.historial);
        setTimeout(() => { rolesCache = null; }, 0);
    }
    return rolesCache;
}
export function rankingPersonas(s, dic, k, rol, sala, sexo) {
    const roles = rolesAhora();
    const serv = S.datos.servicios[s.fecha] || {};
    estado._fecha = s.fecha;
    const orden = { libre: 0, cerca: 1, ocupado: 2 };
    return candidatos(rol, sala, sexo).map((h) => {
        const info = L.estadoPersona(h.nombre, s, roles, serv, { dic, k });
        if (L.fueraReunion(h, s.fecha)) {
            info.estado = "ocupado";
            info.fuera = true;
        } // estará fuera esos días
        const ult = info.ultima ? L.diasEntre(info.ultima[0], s.fecha) : 9999;
        const r = { h, info, ult, texto: infoPersona(info), pref: 0 };
        const lc = (h.lecciones || []).reduce((a, b) => (!a || b.fecha >= a.fecha ? b : a), null);
        if (lc && ["lectura", "demostracion", "discurso", "diria"].includes(rol))
            r.texto += " · " + t("toca la lección {n}", { n: Number(lc.leccion) + 1 });
        // 1.0.88 la parte es para padres, jóvenes…: quien tiene la etiqueta, arriba
        const perf = dic && dic.perfil && !(rol === "ayudante" && dic.perfil === "nombrados") ? dic.perfil : "";
        if (perf && L.cumplePerfil(h, perf)) {
            r.pref = 0.5;
            r.texto = (perf === "nombrados" ? t(L.perfilTxt(perf)) : t(L.etiquetaTxt(h, perf))) + " · " + r.texto;
        }
        // 1.0.77 parejas: «mejor con» arriba del todo; «nunca con», abajo y avisado
        if (rol === "ayudante") {
            const est = L.buscarHermano(S.datos.hermanos, dic[{ p2: "p", a2: "a" }[k]] || "");
            if (est && (L.nuncaCon(est, h) || L.nuncaCon(h, est))) {
                info.estado = "ocupado";
                info.nunca = true;
                r.texto = t("No emparejar con {n}", { n: est.nombre });
            }
            else if (est && ((est.pareja && L.clave(est.pareja) === L.clave(h.nombre)) || (h.pareja && L.clave(h.pareja) === L.clave(est.nombre)))) {
                r.pref = 1;
                r.texto = t("Su pareja preferida") + " · " + r.texto;
            }
        }
        return r;
    }).sort((x, y) => y.pref - x.pref || orden[x.info.estado] - orden[y.info.estado] || y.ult - x.ult || x.h.nombre.localeCompare(y.h.nombre));
}
export function elegirPersona(p, s, dic, k, rol, sala, sexo) {
    let antes = "";
    try {
        antes = mesAnteriorTxt(s, rol) || "";
    }
    catch { /* sin mes anterior */ }
    return elegirDeLista(rankingPersonas(s, dic, k, rol, sala, sexo), String(dic[k] || ""), L.rolTxt(rol, idiomaActual()) + (sala === "A" ? ` · ${t("Sala auxiliar")}` : ""), antes, (elegir) => opcionHermanas(s, dic, k, rol, sala, elegir));
}
/** 1.0.178 «Explique sus creencias» cuando es discurso lo da un varón. La opción de las hermanas se ve, pero apagada; solo se
 *  enciende si esa semana no hay ningún varón que pueda. */
export function opcionHermanas(s, dic, k, rol, sala, elegir) {
    if (rol !== "discurso" || !L.esDiscursoCreencias(dic))
        return null;
    const hay = L.hayVaronParaDiscurso(S.datos.hermanos.lista, sala || "P", s.fecha);
    const b = el(`<button type="button" class="lat-persona solo-varones" data-a="hermanas" ${hay ? "disabled" : ""}>${ico("persona")}
    <span><b>${esc(t("Elegir a una hermana"))}</b><small>${esc(hay ? t("Es un discurso: lo da un varón. Se activa si no hay ninguno que pueda.") : t("No hay ningún varón que pueda esta semana."))}</small></span></button>`);
    b.onclick = () => {
        const lista = rankingPersonas(s, dic, k, "demostracion", sala, "M");
        void elegirDeLista(lista, String(dic[k] || ""), t("Elegir a una hermana")).then((v) => { if (typeof v === "string")
            elegir(v); });
    };
    return b;
}
/** La lista entera, con buscador: devuelve el nombre, "" para dejarlo vacío o undefined si se cierra. */
export function elegirDeLista(lista, actual, titulo, antes = "", alFinal) {
    return new Promise((ok) => {
        const cuerpo = el(`<div>
      <input type="search" placeholder="${esc(t("Buscar o escribir un nombre"))}" style="margin-bottom:8px">
      ${antes ? `<div class="suave peq mes-ant">${esc(antes)}</div>` : ""}
      <div class="leyenda"><span><i class="punto libre"></i>${esc(t("Libre"))}</span><span><i class="punto cerca"></i>${esc(t("Parte 1 o 2 semanas antes o después"))}</span><span><i class="punto ocupado"></i>${esc(t("Ya tiene algo esta semana"))}</span></div>
      <div class="res"></div></div>`);
        const res = $(".res", cuerpo), q = $("input", cuerpo);
        const pintar = () => {
            const txt = L.clave(q.value);
            res.innerHTML = "";
            const vis = lista.filter((x) => !txt || L.clave(x.h.nombre).includes(txt));
            for (const x of vis) {
                const fila = el(`<button class="persona ${L.clave(actual) === L.clave(x.h.nombre) ? "actual" : ""}"><i class="punto ${x.info.estado}"></i>
          <span><div class="t">${esc(x.h.nombre)}</div><div class="s">${esc(x.texto)}</div></span></button>`);
                fila.onclick = () => d.cerrar(x.h.nombre);
                res.appendChild(fila);
            }
            if (q.value.trim() && !vis.some((x) => L.clave(x.h.nombre) === txt)) {
                const otro = el(`<button class="persona"><span style="width:10px"></span><span><div class="t">${esc(t("Usar «{n}»", { n: q.value.trim() }))}</div>
          <div class="s">${esc(t("No está en la lista de quienes pueden hacer esta parte"))}</div></span></button>`);
                otro.onclick = () => d.cerrar(L.capitalizar(q.value.trim()));
                res.appendChild(otro);
            }
            if (!res.children.length)
                res.appendChild(el(`<p class="suave">${esc(t("Nadie puede hacer esta parte. Revisa en Hermanos quién puede hacer cada cosa."))}</p>`));
        };
        q.oninput = pintar;
        q.onkeydown = (e) => { if (e.key === "Enter") {
            const pr = $(".persona", res);
            if (pr)
                pr.click();
        } };
        pintar();
        const extra = alFinal?.((nombre) => d.cerrar(nombre));
        if (extra)
            cuerpo.appendChild(extra);
        const pie = [];
        if (actual)
            pie.push({ texto: t("Dejar vacío"), clase: "peligro", accion: (dd) => dd.cerrar("") });
        const d = dialogo({ titulo, cuerpo, pie, alCerrar: (v) => ok(v === null ? undefined : v) });
    });
}
// ---------------------------------------------------------------- importar
async function menuImportar() {
    const v = await menuOpciones(t("Añadir programa"), [
        { valor: "jw", icono: "descargar", color: "#2c5aa0", titulo: t("Buscar la Guía en jw.org"), texto: t("Ves las portadas y eliges una o varias.") },
        { valor: "pdf", icono: "pdf", color: "#2e6b78", titulo: t("Tengo el PDF de la Guía"), texto: t("Si ya la has descargado de jw.org.") },
        { valor: "hecho", icono: "hecho", color: "#a8770f", titulo: t("Programa ya hecho"), texto: t("El PDF del mes con los nombres puestos: para sacar las hojitas.") },
        { valor: "vacio", icono: "mas1", color: "#5c6b73", titulo: t("Mes vacío"), texto: t("Para rellenarlo todo a mano.") },
    ]);
    if (v === "jw")
        elegirGuias();
    else if (v === "pdf")
        importarPdf();
    else if (v === "vacio")
        mesVacio();
    else if (v === "hecho")
        programaHecho();
}
const mesesDelNumero = (numero) => { const a = Number(numero.slice(0, 4)), m = Number(numero.slice(4)); return [[a, m], [a, m + 1]]; };
async function programaHecho() {
    const meses = await importarHecho();
    if (!meses.length)
        return;
    irAMes(...meses[0]);
    refrescar();
    toast(t("Programa guardado: {m}.", { m: meses.map(([a, m]) => etiquetaMes(a, m)).join(", ") }), { accion: { texto: t("Ver hojitas"), fn: () => { location.hash = "#hojitas"; } }, ms: 8000 });
}
async function importarPdf() {
    const archivos = await elegirArchivo("application/pdf,.pdf", true);
    if (archivos.length)
        await importarGuias(await Promise.all(archivos.map(async (f) => ({ bytes: await leerBytes(f), nombre: f.name }))));
}
/** Una o varias Guías en PDF: pone todas sus semanas y va al primer mes. */
async function importarGuias(guias) {
    const fin = cargando(guias.length > 1 ? t("Leyendo las Guías…") : t("Leyendo la Guía…"));
    const hechos = [], claves = [], malos = [];
    try {
        for (const { bytes, nombre } of guias) {
            let leido = { semanas: [] };
            try {
                leido = await PDF.leerGuia(bytes, nombre);
            }
            catch (e) {
                S.registrarError(e, "leer guía");
            }
            if (!leido.semanas.length) {
                malos.push(nombre);
                continue;
            }
            const porMes = {};
            for (const s of leido.semanas) {
                const [a, m] = L.mesDeSemana(s.fecha);
                (porMes[`${a}-${m}`] ||= []).push(s);
            }
            for (const [k, semanas] of Object.entries(porMes)) {
                const [a, m] = k.split("-").map(Number);
                let p = S.programa(a, m);
                const nuevo = !p;
                if (!p)
                    p = L.programaVacio(a, m, leido.idioma);
                if (leido.idioma)
                    p.idioma = leido.idioma;
                L.aplicarGuia(p, semanas);
                S.guardarPrograma(p);
                claves.push([a, m]);
                hechos.push(`${etiquetaMes(a, m)}: ${t("{n} semanas", { n: semanas.length })}${nuevo ? "" : " " + t("(se han conservado los nombres que ya tenías)")}`);
            }
        }
    }
    finally {
        fin();
    }
    if (claves.length) {
        irAMes(...claves.sort((x, y) => x[0] - y[0] || x[1] - y[1])[0]);
        refrescar();
        toast((guias.length - malos.length > 1 ? t("Guías importadas.") : t("Guía importada.")) + " " + hechos.join("; "), { ms: 6000 });
    }
    if (malos.length) {
        mensaje(t("Importar la Guía"), (guias.length > 1 ? malos.join(", ") + "\n\n" : "")
            + t("No he encontrado ninguna semana en ese PDF. Tiene que ser la «Guía de actividades para la reunión Vida y Ministerio Cristianos» descargada en PDF desde jw.org."));
    }
}
async function mesVacio(cual) {
    const hoy = L.partes(L.hoyIso());
    const [anio, mes] = cual || (hoy.m === 12 ? [hoy.a + 1, 1] : [hoy.a, hoy.m + 1]);
    const cuerpo = el(`<div class="rejilla"><label class="campo"><span>${esc(t("Mes"))}</span><select></select></label>
    <label class="campo"><span>${esc(t("Año"))}</span><input type="number" value="${anio}"></label></div>`);
    const sel = $("select", cuerpo);
    for (let m = 1; m <= 12; m++)
        sel.appendChild(el(`<option value="${m}" ${m === mes ? "selected" : ""}>${esc(L.may(L.mesTxt(m, idiomaActual())))}</option>`));
    dialogo({ titulo: t("Mes vacío"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Crear"), clase: "acento", accion: (d) => {
                    const m = Number(sel.value), a = Number($("input", cuerpo).value);
                    if (S.programa(a, m)) {
                        toast(t("Ese mes ya existe."));
                        return;
                    }
                    S.guardarPrograma(L.programaVacio(a, m, idiomaActual()));
                    irAMes(a, m);
                    d.cerrar();
                    refrescar();
                } }] });
}
// ---- jw.org
const API = "https://b.jw-cdn.org/apis/pub-media/GETPUBMEDIALINKS";
const PAGINA_JW = { es: "https://www.jw.org/es/biblioteca/guia-actividades-reunion-testigos-jehova/",
    va: "https://www.jw.org/ca-x-vlc/biblioteca/jw-quadern-activitats/" };
const LANG_JW = { es: "S", va: "VLC" };
function numerosCercanos() {
    const hoy = L.partes(L.hoyIso());
    const base = hoy.a * 12 + Math.floor((hoy.m - 1) / 2) * 2;
    const res = [];
    for (let k = 3; k >= -1; k--) {
        const n = base + 2 * k;
        res.push(`${Math.floor(n / 12)}${String((n % 12) + 1).padStart(2, "0")}`);
    }
    return res;
}
async function infoNumero(numero, idioma) {
    const lang = LANG_JW[idioma];
    const q = new URLSearchParams({ pub: "mwb", issue: numero, output: "json", fileformat: "PDF", alllangs: "0", langwritten: lang, txtCMSLang: lang });
    const r = await fetch(`${API}?${q}`);
    if (r.status === 404)
        return null;
    if (!r.ok)
        throw new Error("jw.org " + r.status);
    const d = await r.json();
    const f = (((d.files || {})[lang] || {}).PDF || [])[0];
    if (!f)
        return null;
    const url = f.file.url;
    return { numero, url, archivo: url.split("/").pop().split("?")[0] || `mwb_${lang}_${numero}.pdf` };
}
const portada = (numero, idioma) => {
    const lang = LANG_JW[idioma];
    return `https://cms-imgp.jw-cdn.org/img/p/mwb/${numero}/${lang}/pt/mwb_${lang}_${numero}_lg.jpg`;
};
// el idioma de la última vez (en este dispositivo), mientras no se cambie el de Atril
const CLAVE_IDIOMA = "asig.idioma_guia", CLAVE_GUARDAR = "asig.guardar_guia";
function idiomaDeGuias() {
    try {
        const [app, guia] = (localStorage.getItem(CLAVE_IDIOMA) || "").split(":");
        if (app === idiomaActual() && (guia === "es" || guia === "va"))
            return guia;
    }
    catch { /* sin almacenamiento: el de Atril */ }
    return idiomaActual();
}
/** 1.0.132 Las Guías de jw.org con su portada y sus meses: se eligen una o varias. */
function elegirGuias() {
    const falta = mesesQueFaltan();
    let idioma = idiomaDeGuias(), lista = [];
    const elegidas = new Set(falta ? [falta.numero] : []);
    const cuerpo = el(`<div class="guias">
    <div class="segmento"><button type="button" data-i="es">Castellano</button><button type="button" data-i="va">Valencià</button></div>
    <p class="estado suave" role="status"></p>
    <div class="guias-rejilla"></div>
    <label class="check"><input type="checkbox" data-a="guardar-pdf"> ${esc(t("Guardar también el PDF en este dispositivo"))}</label>
    <h3>${esc(t("O de otra forma"))}</h3><div class="guias-otras"></div></div>`);
    const est = $(".estado", cuerpo), rejilla = $(".guias-rejilla", cuerpo);
    const guardar = $("[data-a=guardar-pdf]", cuerpo);
    try {
        guardar.checked = localStorage.getItem(CLAVE_GUARDAR) === "1";
    }
    catch { /* sin almacenamiento: sin marcar */ }
    guardar.onchange = () => { try {
        localStorage.setItem(CLAVE_GUARDAR, guardar.checked ? "1" : "0");
    }
    catch { /* solo se recuerda si se puede */ } };
    const nombreDe = (numero) => {
        const [[a, m], [, m2]] = mesesDelNumero(numero);
        return { meses: L.may(`${L.mesTxt(m, idioma)} ${idioma === "va" ? "i" : "y"} ${L.mesTxt(m2, idioma)}`), anio: a };
    };
    const marcadas = () => lista.filter((g) => elegidas.has(g.numero));
    const ponerBoton = () => {
        const n = marcadas().length, b = $(".btn.acento", d.pie);
        b.disabled = !n;
        b.textContent = n > 1 ? t("Añadir {n} Guías", { n }) : t("Añadir la Guía");
    };
    const pintar = () => {
        rejilla.innerHTML = "";
        for (const g of lista) {
            const { meses, anio } = nombreDe(g.numero), ya = mesesDelNumero(g.numero).every(([a, m]) => S.programa(a, m));
            const b = el(`<button type="button" class="guia-jw" data-n="${g.numero}" aria-pressed="${elegidas.has(g.numero)}">
        <span class="guia-jw-portada"><img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(portada(g.numero, idioma))}"><i class="guia-jw-marca">${ico("hecho")}</i></span>
        <b>${esc(meses)}</b><small>${anio}${ya ? ` · ${esc(t("ya añadida"))}` : ""}</small></button>`);
            const img = $("img", b);
            img.onerror = () => img.replaceWith(el(`<span class="guia-jw-sin">${ico("pdf")}</span>`));
            b.onclick = () => {
                if (!elegidas.delete(g.numero))
                    elegidas.add(g.numero);
                b.setAttribute("aria-pressed", String(elegidas.has(g.numero)));
                ponerBoton();
            };
            rejilla.appendChild(b);
        }
        ponerBoton();
    };
    const buscar = async () => {
        $$("[data-i]", cuerpo).forEach((b) => b.classList.toggle("activa", b.dataset.i === idioma));
        const yo = idioma;
        lista = [];
        pintar();
        est.textContent = t("Buscando en jw.org…");
        try {
            const todas = await Promise.all(numerosCercanos().map((n) => infoNumero(n, yo).catch((e) => { if (e.message?.startsWith("jw"))
                return null; throw e; })));
            if (yo !== idioma)
                return;
            lista = todas.filter((x) => x !== null).sort((x, y) => (x.numero < y.numero ? -1 : 1));
            est.textContent = lista.length ? t("Toca las que quieras añadir. Puedes elegir varias.") : t("No he encontrado ninguna Guía publicada.");
            pintar();
        }
        catch (e) {
            if (yo !== idioma)
                return;
            S.registrarError(e, "jw.org");
            est.textContent = t("No he podido conectar con jw.org. Puedes añadir el PDF si ya lo tienes.");
        }
    };
    $$("[data-i]", cuerpo).forEach((b) => b.onclick = () => {
        idioma = b.dataset.i;
        try {
            localStorage.setItem(CLAVE_IDIOMA, `${idiomaActual()}:${idioma}`);
        }
        catch { /* solo se recuerda si se puede */ }
        buscar();
    });
    const otras = [["pdf", t("Ya tengo el PDF"), importarPdf], ["hecho", t("Programa ya hecho"), programaHecho],
        ["mas1", t("Mes vacío"), () => mesVacio(falta?.meses[0])]];
    for (const [icono, titulo, fn] of otras) {
        const b = el(`<button type="button" class="btn">${ico(icono)}<span>${esc(titulo)}</span></button>`);
        b.onclick = () => { d.cerrar(null); setTimeout(fn, 30); };
        $(".guias-otras", cuerpo).appendChild(b);
    }
    const d = dialogo({ titulo: t("Añadir Guías de jw.org"), cuerpo, ancho: true, pie: [
            { texto: t("Abrir jw.org"), clase: "enlace", accion: () => window.open(PAGINA_JW[idioma], "_blank") },
            { texto: t("Añadir la Guía"), clase: "acento", accion: async () => {
                    const guias = marcadas().map((g) => { const { meses, anio } = nombreDe(g.numero); return { ...g, nombre: `${meses} ${anio}` }; });
                    if (!guias.length)
                        return;
                    d.cerrar(null);
                    await traerGuias(guias, guardar.checked);
                } },
        ] });
    buscar();
}
/** 1.0.133 Trae las Guías elegidas y las añade; si se pide, guarda también los PDF en el dispositivo. */
async function traerGuias(guias, guardar) {
    let leidas = [];
    if (PROXY_JW) {
        const fin = cargando(t("Descargando de jw.org…"));
        try {
            leidas = await Promise.all(guias.map(async (g) => {
                const r = await fetch(`${PROXY_JW}?url=${encodeURIComponent(g.url)}`);
                if (!r.ok)
                    throw new Error("descarga " + r.status);
                return { bytes: new Uint8Array(await r.arrayBuffer()), nombre: g.archivo };
            }));
        }
        catch (e) {
            leidas = [];
            S.registrarError(e, "descargar guía");
        }
        finally {
            fin();
        }
    }
    if (!leidas.length) {
        bajarGuias(guias);
        return;
    }
    await importarGuias(leidas);
    if (guardar)
        for (const g of leidas)
            descargar(g.bytes, g.nombre);
}
/** Sin la función de Supabase: los PDF se descargan en el dispositivo y se eligen con un toque. */
function bajarGuias(guias) {
    const varias = guias.length > 1;
    const cuerpo = el(`<div class="guias-bajar"><p>${esc(varias ? t("Se están descargando {n} Guías en este dispositivo:", { n: guias.length }) : t("Se está descargando la Guía en este dispositivo:"))}</p><ul></ul>
    <p>${esc(varias ? t("Cuando terminen, toca «Elegir los PDF» y márcalos todos. Están en Descargas.") : t("Cuando termine, toca «Elegir el PDF». Está en Descargas."))}</p></div>`);
    for (const g of guias) {
        $("ul", cuerpo).appendChild(el(`<li><span><b>${esc(g.nombre)}</b><small>${esc(g.archivo)}</small></span>
      <a class="btn peq" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${esc(t("Descargar otra vez"))}</a></li>`));
    }
    dialogo({ titulo: varias ? t("Añadir las Guías") : t("Añadir la Guía"), cuerpo, pie: [{ texto: t("Cancelar") },
            { texto: varias ? t("Elegir los PDF") : t("Elegir el PDF"), clase: "acento", accion: (dd) => { dd.cerrar(); importarPdf(); } }] });
    for (const g of guias)
        cuerpo.appendChild(el(`<iframe hidden title="" src="${esc(g.url)}"></iframe>`));
}
// ---------------------------------------------------------------- limpiar, borrar, rellenar
async function limpiarMes(p) {
    const mes = etiquetaMes(p.anio, p.mes);
    if (!(await confirmar(t("Limpiar mes"), t("¿Quitar todos los nombres de {m}?\nLas partes se quedan; solo se vacían los nombres. Puedes deshacerlo justo después.", { m: mes }), { si: t("Limpiar") })))
        return;
    estado.deshacer = JSON.parse(JSON.stringify(p));
    for (const s of p.semanas) {
        for (const [dic, k, rol] of L.huecos(s, true))
            if (rol !== "oracion")
                dic[k] = "";
        s.estudio.conductor = "";
        s.estudio.lector = "";
        for (const part of [...s.tesoros, ...s.maestros, ...s.vida]) {
            part.p = "";
            part.p2 = "";
            part.a = "";
            part.a2 = "";
        }
    }
    S.guardarPrograma(p);
    refrescar();
    toast(t("He quitado los nombres de {m}.", { m: mes }), { accion: { texto: t("Deshacer"), fn: deshacer } });
}
function deshacer() {
    if (!S.deshacer())
        return;
    estado.deshacer = null;
    refrescar();
    toast(t("Hecho: está como antes."));
}
function borrarMeses() {
    const cuerpo = el(`<div><p class="suave" style="margin:0 0 8px">${esc(t("Marca los meses que quieres borrar. Se pueden volver a importar cuando quieras."))}</p><div class="l"></div></div>`);
    for (const [a, m] of S.meses())
        cuerpo.querySelector(".l").appendChild(el(`<label class="check"><input type="checkbox" value="${a}-${m}"> ${esc(etiquetaMes(a, m))}</label>`));
    dialogo({ titulo: t("Borrar meses"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Borrar"), clase: "acento peligro", accion: async (d) => {
                    const marcados = $$("input:checked", cuerpo).map((i) => i.value.split("-").map(Number));
                    if (!marcados.length)
                        return;
                    d.cerrar();
                    if (!(await confirmar(t("Borrar meses"), t("¿Borrar {n} mes(es)? Se quedan 30 días en la papelera (Más › Papelera).", { n: marcados.length }), { si: t("Borrar"), peligro: true })))
                        return;
                    for (const [a, m] of marcados)
                        S.borrarPrograma(a, m);
                    estado.a = null;
                    refrescar();
                } }] });
}
/** 1.0.81 (preparar el mes): rellena todo el mes sin preguntar. Devuelve cuántos nombres ha puesto. */
export function rellenarMesEntero(p) {
    const conAux = S.datos.cfg.sala_auxiliar !== false;
    const progs = S.todosLosProgramas().filter((x) => !(x.anio === p.anio && x.mes === p.mes)).concat([p]);
    const hist = S.datos.historial;
    const hechos = L.rellenar(p, p.semanas.map((_, i) => i), S.datos.hermanos, L.usoPorPersona(progs, hist), { conAux,
        servicios: S.datos.servicios, roles: L.rolesPorPersona(progs, hist), detalle: L.detallePorPersona(progs, hist),
        cfg: S.datos.cfg,
        frec: (h, rol) => L.frecuencia(h, rol === "presidente" ? "presidente_entre" : "reunion", S.datos.cfg) });
    S.guardarPrograma(p);
    return hechos.length;
}
/** Añadir programa: directo a los meses que faltan o, si no falta ninguno cercano, a elegir. */
export function abrirImportar() { return elegirGuias(); }
function rellenar(p) {
    const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 10px">${esc(t("Pongo a quien lleva más tiempo sin parte, sin repetir la misma asignación ni la misma pareja, y respetando quién puede hacer cada cosa. No toco lo que ya está puesto."))}</p>
    <div class="segmento" style="margin-bottom:12px"><button data-q="semana" class="activa">${esc(t("Esta semana"))}</button><button data-q="mes">${esc(t("Todo el mes"))}</button></div>
    <label class="check"><input type="checkbox" ${S.datos.cfg.sala_auxiliar !== false ? "checked" : ""}> ${esc(t("Hay sala auxiliar"))}</label></div>`);
    let que = "semana";
    $$("[data-q]", cuerpo).forEach((b) => b.onclick = () => { que = b.dataset.q; $$("[data-q]", cuerpo).forEach((x) => x.classList.toggle("activa", x === b)); });
    dialogo({ titulo: t("Rellenar automáticamente"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Rellenar"), clase: "acento", accion: (d) => {
                    const conAux = $("input", cuerpo).checked;
                    S.datos.cfg.sala_auxiliar = conAux;
                    S.guardar("cfg");
                    d.cerrar();
                    estado.deshacer = JSON.parse(JSON.stringify(p));
                    const progs = S.todosLosProgramas().filter((x) => !(x.anio === p.anio && x.mes === p.mes)).concat([p]);
                    const hist = S.datos.historial;
                    const indices = que === "mes" ? p.semanas.map((_, i) => i) : [estado.i];
                    const hechos = L.rellenar(p, indices, S.datos.hermanos, L.usoPorPersona(progs, hist), { conAux,
                        servicios: S.datos.servicios, roles: L.rolesPorPersona(progs, hist), detalle: L.detallePorPersona(progs, hist),
                        cfg: S.datos.cfg,
                        frec: (h, rol) => L.frecuencia(h, rol === "presidente" ? "presidente_entre" : "reunion", S.datos.cfg) });
                    S.guardarPrograma(p);
                    const vacios = indices.reduce((n, i) => n + L.huecos(p.semanas[i], conAux).filter(([dic, k, rol]) => rol !== "oracion" && !(dic[k] || "").trim()).length, 0);
                    refrescar();
                    if (!S.datos.hermanos.lista.length) {
                        mensaje(t("Rellenar automáticamente"), t("Primero añade a los hermanos en «Hermanos» y marca qué puede hacer cada uno."));
                        return;
                    }
                    toast(t("He puesto {n} nombres.", { n: hechos.length }) + (vacios ? " " + t("Quedan {n} huecos sin nadie disponible.", { n: vacios }) : ""), { accion: { texto: t("Deshacer"), fn: deshacer }, ms: 6000 });
                } }] });
}
// ---------------------------------------------------------------- PDF del programa
/** Los datos del programa para una plantilla propia (1.0.69): una «semana» por bloque. */
export function datosPrograma(p) {
    const id = idiomaProg(p);
    const bloques = p.semanas.map((s) => {
        const d = { fecha: L.rangoSemana(s.fecha, id), lectura: s.lectura_semanal || "", presidente: s.presidente || "", consejero: s.consejero || "",
            cancion1: s.canciones?.[0] || "", cancion2: s.canciones?.[1] || "", cancion3: s.canciones?.[2] || "",
            cancion1_nom: nombreCancion(s.canciones?.[0], id), cancion2_nom: nombreCancion(s.canciones?.[1], id), cancion3_nom: nombreCancion(s.canciones?.[2], id),
            oracion1: s.oracion_inicial || "", oracion2: s.oracion_final || "", limpieza: s.limpieza || "",
            nota: s.asamblea || (s.visita ? t("Visita del superintendente") : "") };
        if (s.asamblea)
            return d;
        let n = 0;
        const horas = horario(s, horaPdf());
        const pon = (pre, lista, aux) => lista.forEach((x, i) => {
            n += 1;
            d[`${pre}${i + 1}_tit`] = `${n}. ${x.titulo || ""}`;
            d[`${pre}${i + 1}_hora`] = textoRango(horas[`${{ t: "tesoros", m: "maestros", v: "vida" }[pre]}:${i}`]);
            d[`${pre}${i + 1}_nom`] = L.nombresParte(x).join(" / ");
            if (aux)
                d[`${pre}${i + 1}_aux`] = L.nombresParte(x, "A").join(" / ");
        });
        pon("t", s.tesoros || [], true);
        pon("m", s.maestros || [], true);
        pon("v", s.vida || [], false);
        d.est_hora = textoRango(horas.estudio);
        if (s.visita)
            d.est_tit = `${n + 1}. ${t("Discurso del superintendente")}`;
        else if (s.estudio) {
            d.est_tit = `${n + 1}. ${s.estudio.titulo || ""}`;
            d.est_cond = s.estudio.conductor || "";
            d.est_lector = s.estudio.lector || "";
        }
        return d;
    });
    return { hoja: { mes: `${L.may(L.mesTxt(p.mes, id))} ${p.anio}`, cong: S.datos.cfg.congregacion || "" }, bloques };
}
/** 1.0.84 Copia del programa con los nombres cortos (solo para el PDF). */
function conNombresCortos(p) {
    const q = JSON.parse(JSON.stringify(p)), corto = acortador();
    for (const s of q.semanas)
        for (const [dic, k] of L.huecos(s, true))
            if (dic[k])
                dic[k] = corto(dic[k]);
    return q;
}
async function hacerPdf(p, porHoja) {
    if (S.datos.cfg.pdf_corto)
        p = conNombresCortos(p);
    const P = await import("../comun/plantillas.js");
    if (P.propia("reunion"))
        return await P.generar("reunion", datosPrograma(p), P.propia("reunion"), nombrePdf(p).replace(/\.pdf$/, ""));
    const logo = S.datos.archivos.logo ? { bytes: b64.a(S.datos.archivos.logo.b64), tipo: S.datos.archivos.logo.tipo } : null;
    return await PDF.generarPrograma(p, { congregacion: S.datos.cfg.congregacion || "", porHoja, logo, diaNormal: dia(), hora: horaPdf() });
}
/** El PDF del programa de un mes, tal cual (para verlo desde otras pantallas, sin editar). */
export const pdfPrograma = (p) => hacerPdf(p, Number(S.datos.cfg.por_hoja || 2));
export function nombrePdf(p) {
    const va = idiomaProg(p) === "va";
    return `${va ? "vida i ministeri" : "vida y ministerio"} ${L.may(L.mesTxt(p.mes, idiomaProg(p)))} ${p.anio}.pdf`;
}
function menuPdf(p) {
    const porHoja = () => Number(S.datos.cfg.por_hoja || 2);
    // si se pone o se cambia la hora de inicio, la planificación también la enseña
    void ventanaPdf({ titulo: t("PDF del programa"), nombre: nombrePdf(p), cual: "entre", crear: () => hacerPdf(p, porHoja()), avisos: comprobarPrograma(p),
        controles: (pintar) => {
            const caja = el(`<div class="pdf-porhoja"><span class="suave">${esc(t("Semanas por hoja:"))}</span>
        <div class="segmento"><button data-h="1">${esc(t("1 semana"))}</button><button data-h="2">${esc(t("2 semanas"))}</button></div></div>`);
            const marcar = () => $$("[data-h]", caja).forEach((b) => b.classList.toggle("activa", Number(b.dataset.h) === porHoja()));
            $$("[data-h]", caja).forEach((b) => b.onclick = () => { S.datos.cfg.por_hoja = Number(b.dataset.h); S.guardar("cfg"); marcar(); pintar(); });
            marcar();
            return [caja];
        } }).then(() => refrescar());
}
export function mesReunion() {
    const p = progActual();
    return p;
}

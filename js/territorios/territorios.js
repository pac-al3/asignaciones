import { D, cfg, deshacerYa, guardar, hecho, hermanoDe, opcionesHermanos } from "./territorios-base.js";
import { abrirMapas, descargarMapas, mandarMapa, numerosEnMapas, recortarMapa, recortarSolos, vistaMapa } from "./territorios-mapas.js";
import { abrirS13, importarCsv, importarS13 } from "./territorios-s13.js";
export { deshacerYa } from "./territorios-base.js";
export { mandarMapa, recortarSolos } from "./territorios-mapas.js";
// Territorios: entregar y recoger los territorios, mandar el mapa por WhatsApp a quien no tiene la app (Hourglass)
// y sacar el S-13 (Registro de asignación de territorio) sin tener que escribirlo a mano en el Drive.
import { ir, refrescar } from "../app.js";
import { avisoPlantilla } from "../comun/editor-plantilla.js";
import { conLateral, repartirOpciones } from "../comun/lateral.js";
import * as L from "../comun/logica.js";
import { $, $$, cargando, confirmar, dialogo, el, elegirArchivo, esc, ico, leerBytes, mensaje, menuOpciones, pantallaInicio, toast } from "../comun/ui.js";
import * as S from "../datos/store.js";
import { idiomaActual, t } from "../idiomas/i18n.js";
import * as Sem from "../reunion/semanas.js";
import * as Atras from "./terr-deshacer.js";
import { empezarCampanaDialogo, importarKml, paginaPlano } from "./terr-plano.js";
import * as T from "./terr.js";
import { bloqueSalidas } from "./salidas-terr.js";
export const mesesAviso = () => Number(cfg().terr_meses ?? 4);
const fechaBonita = (iso) => (iso ? L.fechaCorta(iso, idiomaActual()) : "");
function haceTxt(n) {
    if (n == null)
        return "";
    if (n <= 0)
        return t("hoy");
    if (n < 45)
        return t("hace {n} días", { n });
    const m = Math.round(n / 30.4);
    if (m < 18)
        return t("hace {n} meses", { n: m });
    const a = Math.floor(n / 365);
    return a < 2 ? t("hace más de un año") : t("hace más de {n} años", { n: a });
}
const pila = (n) => String(n || "").trim().split(" ")[0];
let filtro = "todos", busca = "", verOcultos = false, orden = "";
/** Tamaño y distancia de cada territorio (los pone la app). */
const carac = () => T.caracteristicas(D(), cfg().terr_salon || null);
const chipsComo = (c) => (c ? [c.tam && c.tam !== "m" ? `<span class="chip-como t-${c.tam}">${esc(t(T.TAMANOS[c.tam]))}</span>` : "",
    c.dist === "l" ? `<span class="chip-como d-l">${esc(t("Lejos"))}</span>` : c.dist === "c" ? `<span class="chip-como d-c">${esc(t("Cerca"))}</span>` : ""].join("") : "");
/** La próxima visita del superintendente (desde esta semana), o null. */
export function proximaVisita(hoy = L.hoyIso()) {
    return Sem.eventos().filter((e) => e.tipo === "visita" && e.fecha >= L.masDias(hoy, -6)).sort((a, b) => (a.fecha < b.fecha ? -1 : 1))[0] || null;
}
/** ¿Falta apartar los territorios de la próxima visita? (para Inicio) */
export function faltaReservarVisita(hoy = L.hoyIso()) {
    const v = proximaVisita(hoy);
    return !!(v && D().lista.length && L.diasEntre(hoy, v.fecha) <= 45 && T.reservasVisita(D(), v.id).length < 2);
}
/** Cuántos territorios llevan más tiempo del aviso (para Inicio). */
export function tardeCuantos(hoy = L.hoyIso()) {
    return D().lista.filter((x) => !x.oculto && T.estado(D(), x.numero, hoy, mesesAviso()).tarde).length;
}
// ---------------------------------------------------------------- la pantalla
export function paginaTerritorios(cont, sub = "") {
    if (sub === "tarde")
        filtro = "tarde";
    const datos = D();
    // 1.0.70: el plano de la congregación (todos los territorios sobre el mapa)
    if (sub === "plano" && datos.lista.length) {
        paginaPlano(cont);
        return;
    }
    const hoy = L.hoyIso();
    if (!datos.lista.length) {
        const b0 = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Territorios"))}</h1></div><div class="esp"></div>
      ${Atras.hay() ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}</div>`);
        const bd0 = $("[data-a=deshacer]", b0);
        if (bd0)
            bd0.onclick = deshacerYa;
        cont.appendChild(b0);
        const av = avisoPlantilla("territorios");
        if (av)
            cont.appendChild(av);
        const extra = `<div class="fila-botones" style="margin-top:14px"><button class="btn peq" data-a="csv">${ico("subir")}<span>${esc(t("Importar una lista (CSV)"))}</span></button><button class="btn peq" data-a="crear">${esc(t("Empezar sin el S-13"))}</button></div>`;
        const c = pantallaInicio({ icono: "mapa", color: "#6b4f2a", titulo: t("Territorios"),
            texto: t("Entrega y recoge los territorios, manda el mapa a quien no tiene la app y saca el S-13 sin escribir nada en el Drive."),
            boton: t("Importar el S-13 de Word"), fn: importarS13, extra,
            pasos: [t("En el Drive, abre el S-13 y descárgalo en Word (.docx). Impórtalo aquí: salen todos los territorios y quién tiene cada uno."),
                t("Descarga la carpeta de los mapas en PNG (sale un .zip) y añádela en «Mapas»."),
                t("Para dar uno, toca «Entregar». Se apunta solo en el S-13.")] });
        $("[data-a=crear]", c).onclick = crearVacios;
        $("[data-a=csv]", c).onclick = () => importarCsv();
        cont.appendChild(c);
        return;
    }
    recortarSolos().then((n) => { if (n && !document.querySelector("#pagina .velo"))
        refrescar(); }); // sin llevarse la ficha abierta en el lateral
    const estados = new Map(datos.lista.map((x) => [x.numero, T.estado(datos, x.numero, hoy, mesesAviso())]));
    const visibles = datos.lista.filter((x) => !x.oculto).map((x) => estados.get(x.numero));
    const ocultos = datos.lista.length - visibles.length;
    const fuera = visibles.filter((e) => !e.libre).length;
    const tarde = visibles.filter((e) => e.tarde).length;
    const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Territorios"))}</h1>
      <span class="suave peq">${esc(t("{a} entregados · {l} libres", { a: fuera, l: visibles.length - fuera }))}</span></div><div class="esp"></div>
    ${Atras.hay() ? `<button class="btn" data-a="deshacer" title="${esc(t("Deshacer: {q}", { q: Atras.ultimo() }))}">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}
</div>`);
    const bd = $("[data-a=deshacer]", barra);
    if (bd)
        bd.onclick = deshacerYa;
    cont.appendChild(barra);
    cont = conLateral(cont, opcionesTerritorios(tarde, () => elegirFiltro("tarde")), { ayuda: t("Toca un territorio para ver su ficha y su mapa."), ayudaMas: t("Añadir, importar, descargar los mapas…") });
    // 1.0.73: la pantalla, en bloques: cómo están, la campaña (o los que toca entregar), la visita y la lista
    const panel = el(`<div class="terr-panel"></div>`);
    cont.appendChild(panel);
    const elegirFiltro = (f) => {
        filtro = f;
        $$("[data-f]", filtros).forEach((x) => x.classList.toggle("activa", x.dataset.f === f));
        $$("[data-tf]", panel).forEach((x) => x.classList.toggle("activa", x.dataset.tf === f));
        pintarLista();
        bloqueLista.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    bloqueResumen(panel, hoy, estados, elegirFiltro);
    if (!bloqueCampana(panel, hoy))
        bloqueParaEntregar(panel, hoy, estados);
    bloqueVisita(panel, hoy);
    const salidas = bloqueSalidas(hoy, L.masDias(hoy, 14));
    if (salidas)
        panel.appendChild(salidas);
    const bloqueLista = el(`<section class="terr-bloque terr-bloque-lista"><div class="tb-cab"><span class="tb-ico" style="--c:#6b4f2a">${ico("lista")}</span>
    <div class="esp"><h2>${esc(t("Todos los territorios"))}</h2><span class="suave peq">${esc(t("Toca uno para ver su ficha y su mapa."))}</span></div></div></section>`);
    cont.appendChild(bloqueLista);
    const filtros = el(`<div class="terr-filtros"><div class="segmento">
      <button data-f="todos">${esc(t("Todos"))}</button><button data-f="fuera">${esc(t("Entregados"))}</button>
      <button data-f="libres">${esc(t("Libres"))}</button><button data-f="tarde">${esc(t("+{m} meses", { m: mesesAviso() }))}</button>
      <button data-f="olvidados">${esc(t("+1 año"))}</button></div>
    <div class="terr-busca-fila"><input type="search" class="terr-busca" placeholder="${esc(t("Buscar"))}" value="${esc(busca)}">
    <select class="terr-orden" aria-label="${esc(t("Ordenar"))}">
      <option value="">${esc(t("Orden: normal"))}</option><option value="sin">${esc(t("Más tiempo sin hacerse"))}</option>
      <option value="grandes">${esc(t("Grandes primero"))}</option><option value="pequenos">${esc(t("Pequeños primero"))}</option>
      <option value="lejos">${esc(t("Lejanos primero"))}</option><option value="cerca">${esc(t("Cercanos primero"))}</option></select></div>
    ${ocultos ? `<label class="check peq"><input type="checkbox" data-c="ocultos" ${verOcultos ? "checked" : ""}> ${esc(t("Ver los ocultos ({n})", { n: ocultos }))}</label>` : ""}</div>`);
    $$("[data-f]", filtros).forEach((b) => { b.classList.toggle("activa", b.dataset.f === filtro); b.onclick = () => { filtro = b.dataset.f; pintarLista(); $$("[data-f]", filtros).forEach((x) => x.classList.toggle("activa", x === b)); $$("[data-tf]", panel).forEach((x) => x.classList.toggle("activa", x.dataset.tf === filtro)); }; });
    $$("[data-tf]", panel).forEach((x) => x.classList.toggle("activa", x.dataset.tf === filtro));
    $(".terr-busca", filtros).oninput = (e) => { busca = /** @type {ControlFormulario} */ e.target.value; pintarLista(); };
    const selOrden = /** @type {ControlFormulario} */ $(".terr-orden", filtros);
    selOrden.value = orden;
    selOrden.onchange = () => { orden = selOrden.value; pintarLista(); };
    const cs = carac();
    const co = $("[data-c=ocultos]", filtros);
    if (co)
        co.onchange = (e) => { verOcultos = /** @type {HTMLInputElement} */ e.target.checked; pintarLista(); };
    bloqueLista.appendChild(filtros);
    const caja = el(`<div class="terr-lista-caja"><ul class="lista terr-lista"></ul></div>`);
    bloqueLista.appendChild(caja);
    const ul = $("ul", caja);
    function pintarLista() {
        ul.innerHTML = "";
        let nums = datos.lista.filter((x) => verOcultos || !x.oculto).map((x) => x.numero);
        if (filtro === "libres")
            nums = T.sugeridos(datos, hoy).filter((n) => nums.includes(n));
        else if (filtro === "fuera")
            nums = nums.filter((n) => !estados.get(n).libre).sort((a, b) => (estados.get(a).desde < estados.get(b).desde ? -1 : 1));
        else if (filtro === "tarde")
            nums = nums.filter((n) => estados.get(n).tarde).sort((a, b) => (estados.get(a).desde < estados.get(b).desde ? -1 : 1));
        else if (filtro === "olvidados")
            nums = T.sugeridos(datos, hoy).filter((n) => nums.includes(n) && olvidado(estados.get(n)));
        const q = L.clave(busca);
        if (busca.trim())
            nums = nums.filter((n) => String(n) === busca.trim().replace(/^0+/, "") || (q && (L.clave(estados.get(n).hermano || "").includes(q) || L.clave(T.territorio(datos, n).nombre || "").includes(q))));
        if (orden) {
            const V = { p: 0, m: 1, g: 2, c: 0, n: 1, l: 2 };
            const clave = {
                sin: (n) => { const e = estados.get(n); return e.libre ? -(e.sinTrabajar ?? 99999) : 1e6 - (e.dias || 0); },
                grandes: (n) => -(cs.get(n).area || (V[cs.get(n).tam] ?? -1) * 1e-6),
                pequenos: (n) => (cs.get(n).area || ((V[cs.get(n).tam] ?? 3) + 1) * 1e9),
                lejos: (n) => -(cs.get(n).km ?? (V[cs.get(n).dist] ?? -1) * 1e-6),
                cerca: (n) => (cs.get(n).km ?? ((V[cs.get(n).dist] ?? 3) + 1) * 1e9),
            }[orden];
            nums = [...nums].sort((a, b) => clave(a) - clave(b) || a - b);
        }
        if (!nums.length) {
            ul.appendChild(el(`<li class="suave">${esc(filtro === "tarde" || filtro === "olvidados" ? t("Ninguno lleva tanto tiempo.") : t("No hay ninguno."))}</li>`));
            return;
        }
        for (const n of nums)
            ul.appendChild(filaTerritorio(n, estados.get(n), cs.get(n)));
    }
    pintarLista();
}
/** Lo que se puede hacer en Territorios, con lo que toca ahora lo primero. */
function opcionesTerritorios(tarde, verTarde) {
    const O = {
        entregar: { a: "entregar", icono: "mas1", color: "#8a5a2b", titulo: t("Entregar un territorio"), fn: () => entregar() },
        s13: { a: "s13", icono: "pdf", color: "#2c5aa0", titulo: t("Ver o imprimir el S-13"), texto: t("El registro de asignación de territorio."), fn: abrirS13 },
        plano: { a: "plano", icono: "plano", color: "#1f7a45", titulo: t("Plano con todos"), texto: t("Todos los territorios sobre el mapa."), fn: () => ir("territorios", "plano") },
        mapas: { a: "mapas", icono: "mapa", color: "#1f7a45", titulo: t("Mapas"), texto: t("Las imágenes de los territorios."), fn: abrirMapas },
        nuevo: { a: "nuevo", icono: "mas1", color: "#8a5a2b", titulo: t("Añadir territorio"), texto: t("Uno nuevo, con su número y su mapa."), fn: anadirTerritorio },
        importar: { a: "importar", icono: "subir", color: "#2c5aa0", titulo: t("Importar"), texto: t("El S-13 en Word (.docx) o una lista de territorios (.csv)"), fn: importarS13 },
        kml: { a: "kml", icono: "plano", color: "#1f7a45", titulo: t("Archivo de Google Earth"), texto: t("KML o KMZ con los territorios dibujados: salen en el plano."), fn: () => importarKml() },
        bajar: { a: "bajar", icono: "descargar", color: "#2c5aa0", titulo: t("Descargar los mapas"), texto: t("Todas las imágenes en una carpeta, en orden."), fn: () => descargarMapas() },
        plantilla: { a: "plantilla", icono: "pdf", color: "#8a5a2b", titulo: t("Plantilla del PDF"), texto: t("El S-13: el de ejemplo o el vuestro."), fn: () => import("../comun/editor-plantilla.js").then((E) => E.elegirPlantilla("territorios")) },
        opciones: { a: "opciones", icono: "ajustes", color: "#5c6b73", titulo: t("Opciones"), texto: t("Cuándo avisarte y dónde está el Salón del Reino."), fn: opciones },
    };
    const hoy = L.hoyIso(), libre = T.sugeridos(D(), hoy)[0];
    const e = libre ? T.estado(D(), libre, hoy) : null;
    const ahora = faltaReservarVisita(hoy) ? { titulo: t("Viene el superintendente"), texto: t("Aparta dos territorios para él y su esposa."),
        opcion: { a: "apartar", icono: "estrella", color: "#5b3a99", titulo: t("Apartar los territorios"), fn: () => reservarVisita() } }
        : tarde ? { titulo: tarde === 1 ? t("Un territorio lleva más de {m} meses", { m: mesesAviso() }) : t("{n} territorios llevan más de {m} meses", { n: tarde, m: mesesAviso() }), texto: t("Quizá toque preguntar cómo van."),
            opcion: { a: "ver-tarde", icono: "buscar", color: "#8a5a2b", titulo: t("Ver cuáles son"), fn: verTarde } }
            : e ? { titulo: t("Entregar el {n}", { n: T.numTxt(libre) }), texto: e.ultima ? t("Es el que más tiempo lleva sin hacerse ({h}).", { h: haceTxt(e.sinTrabajar) }) : t("Aún no se ha hecho nunca."),
                opcion: { a: "entregar-sugerido", icono: "mas1", color: "#8a5a2b", titulo: t("Entregar este"), fn: () => entregar(libre) } } : null;
    return repartirOpciones(O, ahora, ["entregar", "s13", "plano", "mapas"]);
}
/** La fila de un territorio en la lista (para marcarla mientras se ve su ficha). */
const marcaFila = (n) => `.terr-fila[data-n="${Number(n)}"]`;
function filaTerritorio(n, e, c = null) {
    const x = T.territorio(D(), n);
    const h = e.libre ? null : hermanoDe(e.hermano);
    const linea = e.libre
        ? `<span class="suave">${esc(t("Libre"))} · ${e.ultima ? esc(t("hecho {h}", { h: haceTxt(e.sinTrabajar) })) : esc(t("sin fecha"))}</span>`
        : `<b>${esc(e.hermano || t("Sin nombre"))}</b> <span class="suave">· ${esc(t("desde el {f}", { f: fechaBonita(e.desde) }))} ${e.desde > L.hoyIso() ? "" : `(${esc(haceTxt(e.dias))})`}</span>
       ${e.tarde ? `<span class="chip repite">${esc(t("Más de {m} meses", { m: mesesAviso() }))}</span>` : ""}
       ${e.prestado ? `<span class="chip ficha">${esc(t("Otra congregación"))}</span>` : ""}
       ${h && h.sin_app ? `<span class="chip seguido">${esc(t("Sin la app"))}</span>` : ""}`;
    const li = el(`<li data-n="${n}" class="toca terr-fila ${e.libre ? "libre" : ""} ${x.oculto ? "oculto-t" : ""}"><span class="terr-num">${T.numTxt(n)}</span>
    <div class="esp"><div>${linea}${x.oculto ? ` <span class="chip ficha">${esc(t("Oculto"))}</span>` : ""}</div>${x.nombre || chipsComo(c) ? `<div class="suave peq terr-sub">${esc(x.nombre || "")}${chipsComo(c)}</div>` : ""}</div>
    <button class="btn peq">${ico(e.libre ? "mas1" : "devolver")}<span>${esc(e.libre ? t("Entregar") : t("Devuelto"))}</span></button></li>`);
    $("button", li).onclick = (ev) => { ev.stopPropagation(); if (e.libre)
        entregar(n);
    else
        devolver(n); };
    li.onclick = () => ficha(n);
    return li;
}
// ---------------------------------------------------------------- crear la lista a mano
async function crearVacios() {
    const cuerpo = el(`<div><label class="campo"><span>${esc(t("¿Cuántos territorios tiene la congregación?"))}</span><input type="number" min="1" max="999" value="100"></label></div>`);
    dialogo({ titulo: t("Territorios"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Crear"), clase: "acento", accion: (d) => {
                    const n = Math.min(999, Math.max(1, Number($("input", cuerpo).value) || 0));
                    Atras.antes(t("crear los territorios"));
                    for (let i = 1; i <= n; i++)
                        T.territorio(D(), i);
                    guardar();
                    d.cerrar();
                    refrescar();
                } }] });
}
/** «para»: lo que ya se sabe al entregarlo para una salida de la congregación (1.0.200). */
export function entregar(numero = null, para = null) {
    const hoy = L.hoyIso();
    const libres = T.sugeridos(D(), hoy);
    if (!libres.length) {
        mensaje(t("Entregar"), t("Ahora mismo no hay ningún territorio libre."));
        return;
    }
    const cs = carac();
    const hayComo = libres.some((n) => cs.get(n).tam || cs.get(n).dist);
    const cuerpo = el(`<div class="terr-entregar">
    ${hayComo ? `<label class="campo" style="margin-bottom:10px"><span>${esc(t("¿Cómo lo quiere?"))}</span><select data-c="cerca"><option value="">${esc(t("Da igual"))}</option>
      <option value="t:p">${esc(t("Pequeño"))}</option><option value="t:g">${esc(t("Grande"))}</option><option value="d:c">${esc(t("Cerca"))}</option><option value="d:l">${esc(t("Lejos"))}</option></select></label>` : ""}
    <label class="campo"><span>${esc(t("Territorio"))}</span><select data-c="num"></select>
      <span class="peq">${esc(t("Arriba, los que llevan más tiempo sin trabajarse."))}</span></label>
    <label class="campo" style="margin-top:10px"><span>${esc(t("¿A quién?"))}</span><input data-c="quien" list="terr-hermanos" autocomplete="off" placeholder="${esc(t("Nombre del hermano o la hermana"))}">
      <datalist id="terr-hermanos">${opcionesHermanos()}</datalist></label>
    <label class="campo" style="margin-top:10px"><span>${esc(t("Fecha"))}</span><input type="date" data-c="fecha" value="${para?.fecha || hoy}"></label>
    ${casillaGrupo()}
    <p class="suave peq" data-c="nota" style="margin:10px 0 0"></p></div>`);
    const sel = /** @type {HTMLSelectElement} */ $("[data-c=num]", cuerpo);
    const llenar = () => {
        const cerca = /** @type {ControlFormulario} */ ($("[data-c=cerca]", cuerpo) || {}).value || "";
        sel.innerHTML = "";
        for (const n of libres) {
            const e = T.estado(D(), n, hoy), x = T.territorio(D(), n);
            const c = cs.get(n);
            if (cerca && (cerca[0] === "t" ? c.tam : c.dist) !== cerca.slice(2))
                continue;
            const como = [c.tam && c.tam !== "m" ? t(T.TAMANOS[c.tam]).toLowerCase() : "", c.dist === "l" ? t("lejos") : c.dist === "c" ? t("cerca") : ""].filter(Boolean).join(", ");
            sel.appendChild(el(`<option value="${n}">${esc(`${T.numTxt(n)}${x.nombre ? " · " + x.nombre : ""} · ${e.ultima ? t("hecho {h}", { h: haceTxt(e.sinTrabajar) }) : t("sin fecha")}${como ? " · " + como : ""}`)}</option>`));
        }
        if (!sel.options.length)
            sel.appendChild(el(`<option value="" disabled>${esc(t("No hay ninguno libre así."))}</option>`));
    };
    llenar();
    const selCerca = /** @type {ControlFormulario} */ $("[data-c=cerca]", cuerpo);
    if (selCerca)
        selCerca.onchange = llenar;
    if (numero != null) {
        sel.value = String(numero);
        if (sel.value !== String(numero) && selCerca) {
            selCerca.value = "";
            llenar();
            sel.value = String(numero);
        }
    }
    const quien = /** @type {ControlFormulario} */ $("[data-c=quien]", cuerpo), nota = $("[data-c=nota]", cuerpo);
    const ponNota = () => {
        const h = hermanoDe(quien.value);
        nota.textContent = h && h.sin_app ? t("No tiene la app: después te preparo el mapa para mandárselo por WhatsApp.")
            : t("Recuerda asignárselo también en Hourglass.");
    };
    if (para)
        quien.value = para.quien;
    quien.oninput = ponNota;
    ponNota();
    dialogo({ titulo: t("Entregar un territorio"), cuerpo, lateral: numero ? marcaFila(numero) : true, pie: [{ texto: t("Cancelar") }, { texto: t("Entregar"), clase: "acento", accion: (d) => {
                    const nombre = L.capitalizar(quien.value.trim());
                    if (!nombre) {
                        quien.focus();
                        toast(t("Escribe a quién se lo das."));
                        return;
                    }
                    const n = Number(sel.value), fecha = /** @type {ControlFormulario} */ $("[data-c=fecha]", cuerpo).value || hoy;
                    if (!n) {
                        toast(t("Elige un territorio."));
                        return;
                    }
                    const h = hermanoDe(nombre);
                    const avisar = leerCasillaGrupo(cuerpo);
                    Atras.antes(t("entregar el {n}", { n: T.numTxt(n) }));
                    const r = T.entregar(D(), n, h ? h.nombre : nombre, fecha);
                    if (para)
                        r.salida = para.salida;
                    guardar();
                    d.cerrar();
                    refrescar();
                    const luego = () => {
                        if (h && h.sin_app)
                            mandarMapa(n);
                        else
                            hecho(t("Territorio {n} entregado a {h}.", { n: T.numTxt(n), h: r.hermano }), { texto: t("Mandar el mapa"), fn: () => mandarMapa(n) });
                    };
                    if (avisar)
                        avisarGrupo(n, "entregado", r.hermano, fecha, luego);
                    else
                        luego();
                } }] });
}
// ---------------------------------------------------------------- los bloques de arriba (1.0.73)
const olvidado = (e) => e.libre && (e.sinTrabajar == null || e.sinTrabajar > 365);
/** Un bloque con su icono de color, título y subtítulo. */
function bloque(clase, icono, color, titulo, sub = "") {
    return el(`<section class="terr-bloque ${clase}"><div class="tb-cab"><span class="tb-ico" style="--c:${color}">${ico(icono)}</span>
    <div class="esp"><h2>${esc(titulo)}</h2>${sub ? `<span class="suave peq">${esc(sub)}</span>` : ""}</div></div></section>`);
}
/** Cómo están: cuatro casillas (tocar una filtra la lista) y cuánto se ha hecho en el último año. */
function bloqueResumen(panel, hoy, estados, elegirFiltro) {
    const es = D().lista.filter((x) => !x.oculto).map((x) => estados.get(x.numero));
    const n = es.length;
    const fuera = es.filter((e) => !e.libre).length, tarde = es.filter((e) => e.tarde).length, olv = es.filter(olvidado).length;
    const hechosAnio = es.filter((e) => e.ultima && L.diasEntre(e.ultima, hoy) <= 365).length;
    const pc = n ? Math.round((hechosAnio * 100) / n) : 0;
    const b = bloque("tb-resumen", "mapa", "#6b4f2a", t("Cómo están"), t("{n} territorios", { n }));
    const casilla = (f, num, txt, color) => `<button class="tb-casilla" data-tf="${f}" style="--c:${color}"><b>${num}</b><span>${esc(txt)}</span></button>`;
    b.appendChild(el(`<div class="tb-casillas">
    ${casilla("fuera", fuera, t("Entregados"), "#1f9d55")}${casilla("libres", n - fuera, t("Libres"), "#2f80ed")}
    ${casilla("tarde", tarde, t("Más de {m} meses", { m: mesesAviso() }), "#d99a00")}${casilla("olvidados", olv, t("Un año sin hacerse"), "#e0453a")}</div>`));
    b.appendChild(el(`<div class="tb-progreso"><div class="pc-barra"><i style="width:${pc}%"></i></div>
    <span class="peq">${esc(t("En el último año se han hecho {h} de {n} ({p} %).", { h: hechosAnio, n, p: pc }))}</span></div>`));
    $$("[data-tf]", b).forEach((x) => x.onclick = () => elegirFiltro(x.dataset.tf));
    // en el móvil, los botones de arriba van en «⋯»: aquí, a mano, lo que más se usa
    const at = el(`<div class="tb-atajos"><button class="btn peq" data-b="plano">${ico("plano")}<span>${esc(t("Plano"))}</span></button>
    <button class="btn peq" data-b="mapas">${ico("mapa")}<span>${esc(t("Mapas"))}</span></button><button class="btn peq" data-b="s13">${ico("pdf")}<span>${esc(t("S-13"))}</span></button></div>`);
    $("[data-b=plano]", at).onclick = () => ir("territorios", "plano");
    $("[data-b=mapas]", at).onclick = abrirMapas;
    $("[data-b=s13]", at).onclick = abrirS13;
    b.appendChild(at);
    if (tarde) {
        const av = el(`<button class="tb-aviso">${ico("campana")}<span>${esc(tarde === 1 ? t("Un territorio lleva más de {m} meses", { m: mesesAviso() }) : t("{n} territorios llevan más de {m} meses", { n: tarde, m: mesesAviso() }))} · ${esc(t("Quizá toque preguntar cómo van."))}</span></button>`);
        av.onclick = () => elegirFiltro("tarde");
        b.appendChild(av);
    }
    panel.appendChild(b);
}
/** Los libres que llevan más tiempo sin hacerse (cuando no hay campaña). */
function bloqueParaEntregar(panel, hoy, estados) {
    const nums = T.sugeridos(D(), hoy).slice(0, 6);
    const b = bloque("tb-toca", "mas1", "#2c7a4b", t("Toca entregar"), t("Libres que llevan más tiempo sin hacerse"));
    const l = el(`<div class="terr-toca-l"></div>`);
    for (const n of nums) {
        const e = estados.get(n);
        const btn = el(`<button class="terr-toca-n ${olvidado(e) ? "olvidado" : ""}"><b>${T.numTxt(n)}</b><span class="peq">${esc(e.ultima ? haceTxt(e.sinTrabajar) : t("nunca"))}</span></button>`);
        btn.onclick = () => entregar(n);
        l.appendChild(btn);
    }
    if (!nums.length)
        l.appendChild(el(`<p class="suave peq" style="margin:0">${esc(t("Ahora mismo no hay ningún territorio libre."))}</p>`));
    b.appendChild(l);
    const pie = el(`<div class="tb-pie"><button class="btn peq" data-a="empezar-campana">${ico("estrella")}<span>${esc(t("Empezar una campaña"))}</span></button>
    <span class="suave peq">${esc(t("Conmemoración, asamblea…: te digo cuáles hacer primero."))}</span></div>`);
    $("button", pie).onclick = () => empezarCampanaDialogo();
    b.appendChild(pie);
    panel.appendChild(b);
}
/** 1.0.73: la campaña en marcha: cómo va y cuáles son los mejores para hacer ahora. */
function bloqueCampana(panel, hoy) {
    const c = T.campanaActiva(D());
    if (!c)
        return false;
    const pr = T.progresoCampana(D(), c);
    const sug = T.paraLaCampana(D(), c, hoy, carac());
    const b = bloque("tb-campana", "estrella", "#2f6fdb", c.nombre, t("{h} de {n} territorios hechos ({p} %)", { h: pr.hechos.length, n: pr.total, p: pr.porcentaje }));
    b.appendChild(el(`<div class="pc-barra"><i style="width:${pr.porcentaje}%"></i></div>`));
    if (sug.libres.length) {
        b.appendChild(el(`<div class="tb-sub"><b>${esc(t("Los mejores para la campaña"))}</b><span class="suave peq">${esc(t("Libres y sin hacer desde hace más tiempo. Toca uno para entregarlo."))}</span></div>`));
        const l = el(`<div class="terr-toca-l"></div>`);
        for (const o of sug.libres.slice(0, 8)) {
            const btn = el(`<button class="terr-toca-n camp"><b>${T.numTxt(o.numero)}</b><span class="peq">${esc(o.ultima ? haceTxt(o.dias) : t("nunca"))}</span></button>`);
            btn.onclick = () => entregar(o.numero);
            l.appendChild(btn);
        }
        b.appendChild(l);
    }
    if (sug.preguntar.length) {
        const q = sug.preguntar.slice(0, 4);
        b.appendChild(el(`<div class="tb-sub"><b>${esc(t("Pregunta si los pueden terminar"))}</b><span class="suave peq">${esc(t("Los tienen desde antes de la campaña."))}</span></div>`));
        const ul = el(`<ul class="tb-preguntar"></ul>`);
        for (const o of q) {
            const li = el(`<li><button><span class="terr-num">${T.numTxt(o.numero)}</span><span class="esp"><b>${esc(o.hermano || t("Sin nombre"))}</b> <span class="suave peq">· ${esc(haceTxt(o.dias))}</span></span></button></li>`);
            $("button", li).onclick = () => ficha(o.numero);
            ul.appendChild(li);
        }
        b.appendChild(ul);
    }
    if (!sug.libres.length && !sug.preguntar.length)
        b.appendChild(el(`<p class="peq" style="margin:8px 0 0">${esc(t("¡Ya están todos hechos!"))}</p>`));
    const pie = el(`<div class="tb-pie"><button class="btn peq acento" data-a="ver-plano">${ico("plano")}<span>${esc(t("Ver en el plano"))}</span></button></div>`);
    $("button", pie).onclick = () => ir("territorios", "plano");
    b.appendChild(pie);
    panel.appendChild(b);
    return true;
}
// ---------------------------------------------------------------- visita del superintendente: dos territorios para él y su esposa
function bloqueVisita(panel, hoy) {
    const v = proximaVisita(hoy);
    if (!v || L.diasEntre(hoy, v.fecha) > 60)
        return;
    const res = T.reservasVisita(D(), v.id);
    const cuando = fechaBonita(v.fecha);
    const b = bloque("tb-visita banda-visita", "persona", "#5b3a99", t("Visita del superintendente: {f}", { f: cuando }), res.length >= 2 ? t("Apartados: {a}", { a: res.map((r) => T.numTxt(r.numero)).join(" " + t("y") + " ") })
        : t("Aparta dos territorios para él y su esposa: de los que menos se hacen, lejanos y grandes."));
    if (res.length < 2) {
        const pie = el(`<div class="tb-pie"><button class="btn peq acento">${ico("estrella")}<span>${esc(t("Apartar"))}</span></button></div>`);
        $("button", pie).onclick = () => reservarVisita(v);
        b.appendChild(pie);
    }
    else
        b.classList.add("tb-hecho");
    panel.appendChild(b);
}
export function reservarVisita(v = proximaVisita()) {
    if (!v) {
        mensaje(t("Visita del superintendente"), t("Apunta antes la visita en Eventos especiales."));
        return;
    }
    const hoy = L.hoyIso(), cs = carac();
    const mejores = T.paraLaVisita(D(), hoy, cs, 12);
    if (mejores.length < 2) {
        mensaje(t("Visita del superintendente"), t("No hay dos territorios libres."));
        return;
    }
    const ya = T.reservasVisita(D(), v.id);
    const opcion = (n) => {
        const e = T.estado(D(), n, hoy), c = cs.get(n) || {};
        const como = [c.tam ? t(T.TAMANOS[c.tam]).toLowerCase() : "", c.dist ? t(T.DISTANCIAS[c.dist]).toLowerCase() : ""].filter(Boolean).join(", ");
        return `<option value="${n}">${esc(`${T.numTxt(n)} · ${e.ultima ? t("hecho {h}", { h: haceTxt(e.sinTrabajar) }) : t("sin fecha")}${como ? " · " + como : ""}`)}</option>`;
    };
    const quienes = [t("Superintendente de circuito"), t("Esposa del superintendente")].slice(ya.length);
    const cuerpo = el(`<div class="terr-entregar"><p class="suave" style="margin-top:0">${esc(t("Te propongo los que menos se hacen, más lejanos y más grandes. Puedes cambiarlos."))}</p></div>`);
    quienes.forEach((q, i) => {
        const f = el(`<div class="carta pad" style="margin-top:8px"><label class="campo"><span>${esc(t("Territorio"))}</span><select data-k="n">${mejores.map(opcion).join("")}</select></label>
      <label class="campo" style="margin-top:8px"><span>${esc(t("¿Para quién?"))}</span><input type="text" data-k="quien" value="${esc(q)}"></label></div>`);
        /** @type {ControlFormulario} */ $("[data-k=n]", f).value = String(mejores[i]);
        cuerpo.appendChild(f);
    });
    cuerpo.appendChild(el(`<label class="campo" style="margin-top:10px"><span>${esc(t("Fecha"))}</span><input type="date" data-c="fecha" value="${v.fecha}"></label>`));
    dialogo({ titulo: t("Territorios para la visita"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Apartar"), clase: "acento", accion: (d) => {
                    const filas = $$(".carta", cuerpo).map((f) => ({ n: Number(/** @type {ControlFormulario} */ $("[data-k=n]", f).value), quien: /** @type {ControlFormulario} */ $("[data-k=quien]", f).value.trim() || t("Superintendente de circuito") }));
                    if (new Set(filas.map((f) => f.n)).size < filas.length) {
                        toast(t("Elige dos territorios distintos."));
                        return;
                    }
                    const fecha = /** @type {ControlFormulario} */ $("[data-c=fecha]", cuerpo).value || v.fecha;
                    Atras.antes(t("apartar los territorios de la visita"));
                    for (const f of filas) {
                        const r = T.entregar(D(), f.n, f.quien, fecha);
                        r.visita = v.id;
                    }
                    guardar();
                    d.cerrar();
                    refrescar();
                    hecho(t("Apartados el {a} para la visita.", { a: filas.map((f) => T.numTxt(f.n)).join(" " + t("y") + " ") }));
                } }] });
}
export function devolver(numero) {
    const r = T.abierto(D(), numero);
    if (!r)
        return;
    const quien = r.hermano || t("Sin nombre");
    const cuerpo = el(`<div class="terr-devolver"><p style="margin-top:0">${esc(t("Territorio {n} · {h}", { n: T.numTxt(numero), h: quien }))}</p>
    <div class="terr-que">
      <label class="check"><input type="radio" name="terr-que" value="devuelto" checked> <span><b>${esc(t("Devuelto"))}</b> · <span class="suave">${esc(t("lo ha terminado y queda libre"))}</span></span></label>
      <label class="check"><input type="radio" name="terr-que" value="renovado"> <span><b>${esc(t("Renovado"))}</b> · <span class="suave">${esc(t("se lo queda otra temporada"))}</span></span></label></div>
    <label class="campo" style="margin-top:10px"><span data-c="etq">${esc(t("Fecha en que se completó"))}</span><input type="date" value="${L.hoyIso()}" min="${r.asignado}"></label>
    ${casillaGrupo()}</div>`);
    const que = () => $("input[name=terr-que]:checked", cuerpo).value;
    $$("input[name=terr-que]", cuerpo).forEach((i) => (i.onchange = () => {
        $("[data-c=etq]", cuerpo).textContent = que() === "renovado" ? t("Fecha en que se renovó") : t("Fecha en que se completó");
    }));
    dialogo({ titulo: t("Devuelto o renovado"), cuerpo, lateral: marcaFila(numero), pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const fecha = $("input[type=date]", cuerpo).value || L.hoyIso();
                    const q = que(), avisar = leerCasillaGrupo(cuerpo);
                    if (q === "renovado") {
                        Atras.antes(t("renovar el {n}", { n: T.numTxt(numero) }));
                        T.renovar(D(), numero, fecha);
                    }
                    else {
                        Atras.antes(t("devolver el {n}", { n: T.numTxt(numero) }));
                        T.devolver(D(), numero, fecha);
                    }
                    guardar();
                    d.cerrar();
                    refrescar();
                    const luego = () => hecho(q === "renovado" ? t("Territorio {n} renovado a {h}.", { n: T.numTxt(numero), h: quien }) : t("Territorio {n} libre otra vez.", { n: T.numTxt(numero) }));
                    if (avisar)
                        avisarGrupo(numero, q, r.hermano, fecha, luego);
                    else
                        luego();
                } }] });
}
// ---------------------------------------------------------------- avisar en el grupo de territorios (WhatsApp)
const avisarPorDefecto = () => cfg().terr_aviso_grupo !== false;
function casillaGrupo() {
    return `<label class="check" style="margin-top:12px"><input type="checkbox" data-c="grupo" ${avisarPorDefecto() ? "checked" : ""}> ${esc(t("Avisar en el grupo de territorios"))}</label>`;
}
function leerCasillaGrupo(cuerpo) {
    const si = /** @type {HTMLInputElement} */ $("[data-c=grupo]", cuerpo).checked;
    if (si !== avisarPorDefecto()) {
        cfg().terr_aviso_grupo = si;
        S.guardar("cfg");
    } // se recuerda para la próxima vez
    return si;
}
/** Ventana con el aviso ya escrito («Nombre / 81 / 03-12-26 / Entregado») para pegarlo en el grupo. */
export function avisarGrupo(numero, que, hermano, fecha, luego = null) {
    const cuerpo = el(`<div class="terr-aviso-grupo">
    <label class="campo"><span>${esc(t("Mensaje para el grupo"))}</span><textarea rows="4"></textarea></label>
    <div class="fila-botones" style="margin-top:10px">
      <a class="btn acento" data-a="wa" target="_blank" rel="noopener">${ico("whatsapp")}<span>${esc(t("Abrir WhatsApp"))}</span></a>
      <button class="btn" data-a="copiar">${ico("copia")}<span>${esc(t("Copiar"))}</span></button></div>
    <p class="suave peq" style="margin:10px 0 0">${esc(t("Se abre WhatsApp con el mensaje ya escrito: elige el grupo de territorios y envíalo."))}</p></div>`);
    const ta = $("textarea", cuerpo), wa = /** @type {HTMLAnchorElement} */ $("[data-a=wa]", cuerpo);
    ta.value = T.avisoGrupo(hermano, numero, fecha, que, idiomaActual());
    const enlace = () => { wa.href = `https://wa.me/?text=${encodeURIComponent(ta.value)}`; };
    enlace();
    ta.oninput = enlace;
    $("[data-a=copiar]", cuerpo).onclick = async () => {
        let ok = true;
        try {
            await navigator.clipboard.writeText(ta.value);
        }
        catch {
            ok = false;
        }
        toast(ok ? t("Copiado. Pégalo en el grupo.") : t("No se ha podido copiar."), { error: !ok });
    };
    dialogo({ titulo: t("Avisar en el grupo"), cuerpo, alCerrar: () => { if (luego)
            luego(); }, pie: [
            { texto: t("Compartir"), icono: "compartir", accion: () => compartirTexto(ta.value) },
            { texto: t("Hecho"), clase: "acento", accion: (d) => d.cerrar() },
        ] });
}
async function compartirTexto(texto) {
    if (navigator.share) {
        try {
            await navigator.share({ text: texto });
            return;
        }
        catch {
            return;
        }
    }
    try {
        await navigator.clipboard.writeText(texto);
        toast(t("Copiado. Pégalo en el grupo."));
    }
    catch {
        toast(t("No se ha podido copiar."), { error: true });
    }
}
// ---------------------------------------------------------------- la ficha de un territorio
export function ficha(numero) {
    const x = T.territorio(D(), numero);
    const cuerpo = el(`<div class="terr-ficha">
    <div class="terr-mapa"><p class="suave peq">${esc(t("Buscando el mapa…"))}</p></div>
    <div class="terr-estado"></div>
    ${x.punto ? `<p class="peq" style="margin:6px 0 0"><a href="${T.enlaceMaps(x.punto)}" target="_blank" rel="noopener">${esc(t("Abrir la ubicación en Google Maps"))}</a></p>` : ""}
    <label class="campo" style="margin:12px 0"><span>${esc(t("Nombre o zona (opcional)"))}</span><input data-c="nombre" value="${esc(x.nombre || "")}"></label>
    <h3 class="terr-h3">${esc(t("Cómo es"))}</h3><div class="terr-como"></div>
    <h3 class="terr-h3">${esc(t("Historial"))}</h3><div class="terr-hist"></div></div>`);
    $("[data-c=nombre]", cuerpo).onchange = (e) => { Atras.antes(t("cambiar el nombre del {n}", { n: T.numTxt(numero) })); x.nombre = /** @type {ControlFormulario} */ e.target.value.trim(); guardar(); };
    let cambiado = false;
    const pintarComo = () => {
        const caja = $(".terr-como", cuerpo), c = carac().get(Number(numero)) || {};
        caja.innerHTML = "";
        const fila = (titulo, opciones, campo, auto) => {
            const f = el(`<div class="como-fila"><span class="suave peq">${esc(titulo)}</span><div class="segmento mini"></div></div>`);
            for (const [k, txt] of Object.entries(opciones)) {
                const b = el(`<button type="button">${esc(t(txt))}</button>`);
                b.classList.toggle("activa", (x[campo] || auto) === k);
                b.onclick = () => {
                    Atras.antes(t("cambiar cómo es el {n}", { n: T.numTxt(numero) }));
                    if (x[campo] === k || (!x[campo] && auto === k))
                        delete x[campo];
                    else
                        x[campo] = k;
                    if (x[campo] === auto)
                        delete x[campo];
                    guardar();
                    cambiado = true;
                    pintarComo();
                };
                $(".segmento", f).appendChild(b);
            }
            if (auto && !x[campo])
                f.appendChild(el(`<span class="suave peq como-auto">${esc(t("calculado por su mapa"))}</span>`));
            caja.appendChild(f);
        };
        fila(t("Tamaño"), T.TAMANOS, "tam", c.tamAuto);
        fila(t("Distancia"), T.DISTANCIAS, "dist", c.distAuto);
    };
    pintarComo();
    const pintar = () => {
        const e = T.estado(D(), numero, L.hoyIso(), mesesAviso());
        $(".terr-estado", cuerpo).innerHTML = e.libre
            ? `<b>${esc(t("Libre"))}</b>${e.ultima ? ` · <span class="suave">${esc(t("completado el {f}", { f: fechaBonita(e.ultima) }))}</span>` : ""}`
            : `<b>${esc(e.hermano)}</b> · <span class="suave">${esc(t("desde el {f}", { f: fechaBonita(e.desde) }))} ${e.desde > L.hoyIso() ? "" : `(${esc(haceTxt(e.dias))})`}</span>`;
        const hist = $(".terr-hist", cuerpo);
        hist.innerHTML = "";
        const regs = T.registrosDe(D(), numero).reverse();
        if (!regs.length)
            hist.appendChild(el(`<p class="suave peq">${esc(t("Aún no se ha entregado nunca."))}</p>`));
        for (const r of regs) {
            const f = el(`<div class="terr-reg"><input data-k="hermano" value="${esc(r.hermano)}" list="terr-hermanos2" aria-label="${esc(t("¿A quién?"))}">
        <label><span class="peq suave">${esc(t("Se asignó"))}</span><input type="date" data-k="asignado" value="${r.asignado}"></label>
        <label><span class="peq suave">${esc(t("Se completó"))}</span><input type="date" data-k="completado" value="${r.completado || ""}"></label>
        <span class="terr-reg-bot"><button class="btn peq enlace" data-a="grupo" title="${esc(t("Avisar en el grupo"))}" aria-label="${esc(t("Avisar en el grupo"))}">${ico("whatsapp")}</button><button class="btn peq enlace peligro" data-a="quitar" aria-label="${esc(t("Quitar"))}">${ico("papelera")}</button></span></div>`);
            $$("input", f).forEach((i) => (i.onchange = () => {
                const v = i.value.trim();
                if (i.dataset.k === "asignado" && !v) {
                    i.value = r.asignado;
                    return;
                }
                Atras.antes(t("corregir el historial del {n}", { n: T.numTxt(numero) }));
                r[i.dataset.k] = v;
                guardar();
                cambiado = true;
                pintar();
            }));
            $("[data-a=grupo]", f).onclick = () => (r.completado ? avisarGrupo(numero, "devuelto", r.hermano, r.completado) : avisarGrupo(numero, "entregado", r.hermano, r.asignado));
            $("[data-a=quitar]", f).onclick = async () => {
                if (!(await confirmar(t("Quitar"), t("¿Quitar esta entrega del historial?"), { si: t("Quitar"), peligro: true })))
                    return;
                Atras.antes(t("quitar una entrega del {n}", { n: T.numTxt(numero) }));
                D().registros = D().registros.filter((y) => y !== r);
                guardar();
                cambiado = true;
                pintar();
                hecho(t("Entrega quitada."));
            };
            hist.appendChild(f);
        }
        hist.appendChild(el(`<datalist id="terr-hermanos2">${opcionesHermanos()}</datalist>`));
    };
    pintar();
    vistaMapa(numero, $(".terr-mapa", cuerpo));
    const e = T.estado(D(), numero, L.hoyIso());
    dialogo({ titulo: t("Territorio {n}", { n: T.numTxt(numero) }) + (x.oculto ? " · " + t("Oculto") : ""), cuerpo, ancho: true, lateral: marcaFila(numero), alCerrar: () => refrescar(), pie: [
            { texto: t("Editar"), icono: "ajustes", accion: (d) => { d.cerrar(); editarTerritorio(numero); } },
            { texto: t("Mandar el mapa"), icono: "whatsapp", accion: () => mandarMapa(numero) },
            e.libre ? { texto: t("Entregar"), icono: "mas1", clase: "acento", accion: (d) => { d.cerrar(); entregar(numero); } }
                : { texto: t("Devuelto"), icono: "devolver", clase: "acento", accion: (d) => { d.cerrar(); devolver(numero); } },
        ] });
}
// ---------------------------------------------------------------- opciones
function opciones() {
    const cuerpo = el(`<div><label class="campo" style="max-width:300px"><span>${esc(t("Avisarme cuando un territorio lleve fuera más de"))}</span><select></select></label></div>`);
    const sel = $("select", cuerpo);
    for (const m of [2, 3, 4, 6, 8, 12])
        sel.appendChild(el(`<option value="${m}">${esc(t("{n} meses", { n: m }))}</option>`));
    sel.appendChild(el(`<option value="0">${esc(t("No avisarme"))}</option>`));
    sel.value = String(mesesAviso());
    sel.onchange = () => { cfg().terr_meses = Number(sel.value); S.guardar("cfg"); };
    const sal = el(`<div class="terr-salon"><h3 class="terr-h3">${esc(t("Salón del Reino"))}</h3>
    <p class="suave peq" style="margin:0 0 8px">${esc(t("Para saber qué territorios están cerca o lejos. Pega el enlace de Google Maps del Salón o sus coordenadas. Si no lo pones, se mide desde el centro de todos."))}</p>
    <input data-c="salon" placeholder="39.4699, -0.3763" value="${esc(cfg().terr_salon ? cfg().terr_salon.map((v) => v.toFixed(6)).join(", ") : "")}"></div>`);
    $("[data-c=salon]", sal).onchange = (e) => {
        const v = /** @type {ControlFormulario} */ e.target.value.trim();
        if (!v) {
            delete cfg().terr_salon;
            S.guardar("cfg");
            return;
        }
        const pnt = T.puntoDeTexto(v);
        if (!pnt) {
            toast(t("No entiendo esa ubicación. Pega el enlace de Google Maps o las coordenadas."));
            return;
        }
        cfg().terr_salon = pnt;
        S.guardar("cfg"); /** @type {ControlFormulario} */
        e.target.value = pnt.map((x) => x.toFixed(6)).join(", ");
        toast(t("Ubicación guardada."));
    };
    cuerpo.appendChild(sal);
    const prest = D().lista.filter((x) => !x.oculto && T.estado(D(), x.numero, L.hoyIso()).prestado);
    if (prest.length) {
        const b = el(`<button class="btn peq" style="margin-top:14px;display:flex">${esc(t("Ocultar los {n} que tiene otra congregación", { n: prest.length }))}</button>`);
        b.onclick = () => { Atras.antes(t("ocultar los de otra congregación")); prest.forEach((x) => (x.oculto = true)); guardar(); b.remove(); hecho(t("Ocultados. Siguen saliendo en el S-13.")); };
        cuerpo.appendChild(b);
    }
    const borrar = el(`<button class="btn enlace peligro peq" style="margin-top:14px">${esc(t("Borrar todos los territorios"))}</button>`);
    borrar.onclick = async () => {
        if (!(await confirmar(t("Borrar todos los territorios"), t("Se borran la lista y el historial. Si te equivocas, puedes deshacerlo justo después. ¿Seguro?"), { si: t("Borrar"), peligro: true })))
            return;
        Atras.antes(t("borrar todos los territorios"));
        S.datos.territorios = T.vacio();
        guardar();
        dlg.cerrar();
        ir("territorios");
        hecho(t("Territorios borrados."));
    };
    cuerpo.appendChild(borrar);
    const dlg = dialogo({ titulo: t("Opciones"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}
// ---------------------------------------------------------------- añadir y editar territorios
function anadirTerritorio() {
    const sig = T.siguienteNumero(D());
    const cuerpo = el(`<div><label class="campo"><span>${esc(t("Número"))}</span><input type="number" min="1" value="${sig}" data-c="num"></label>
    <label class="campo" style="margin-top:10px"><span>${esc(t("Nombre o zona (opcional)"))}</span><input data-c="nombre"></label>
    <p class="suave peq" data-c="aviso" style="margin:10px 0 0"></p></div>`);
    const num = /** @type {ControlFormulario} */ $("[data-c=num]", cuerpo), aviso = $("[data-c=aviso]", cuerpo);
    const mira = () => {
        const n = Number(num.value);
        aviso.textContent = D().lista.some((x) => x.numero === n) ? t("El {n} ya existe: el nuevo se pondrá en su sitio y del {n} en adelante subirán un número.", { n: T.numTxt(n) }) : "";
    };
    num.oninput = mira;
    mira();
    dialogo({ titulo: t("Añadir territorio"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Añadir y hacer su mapa"), clase: "acento", accion: async (d) => {
                    const n = Number(num.value);
                    if (!n || n < 1) {
                        num.focus();
                        return;
                    }
                    Atras.antes(t("añadir el territorio {n}", { n: T.numTxt(n) }));
                    if (D().lista.some((x) => x.numero === n)) {
                        if (!(await confirmar(t("Añadir territorio"), t("El {n} ya existe. ¿Meter el nuevo como {n} y subir un número a todos los siguientes (también en el historial)?", { n: T.numTxt(n) }), { si: t("Sí, correrlos") })))
                            return;
                        T.hacerHueco(D(), n);
                        await numerosEnMapas(D().lista.filter((y) => y.numero > n).map((y) => y.numero));
                    }
                    const x = T.territorio(D(), n);
                    x.nombre = /** @type {ControlFormulario} */ $("[data-c=nombre]", cuerpo).value.trim();
                    guardar();
                    d.cerrar();
                    refrescar();
                    const { editorMapa } = await import("./editor-mapa.js");
                    editorMapa(n, { alGuardar: refrescar });
                } }] });
}
async function editarTerritorio(numero) {
    const x = T.territorio(D(), numero);
    const v = await menuOpciones(t("Territorio {n}", { n: T.numTxt(numero) }), [
        { valor: "crear", icono: "mapa", color: "#6b4f2a", titulo: x.zona ? t("Rehacer su mapa") : t("Hacer su mapa aquí"), texto: t("Dibujas la zona, pones el punto y sale la tarjeta con su QR. Sin My Maps ni la plantilla.") },
        { valor: "imagen", icono: "subir", color: "#2c5aa0", titulo: t("Cambiar la imagen del mapa"), texto: t("Una imagen (PNG o JPG) o un PDF solo para este territorio.") },
        { valor: "recortar", icono: "recortar", color: "#2e6b78", titulo: t("Recortar el mapa"), texto: t("Si la imagen trae más territorios, deja solo el suyo.") },
        ...(T.mapaDe(D(), numero) ? [{ valor: "zona", icono: "plano", color: "#c2412f", titulo: t("Su zona en el plano"), texto: t("Saca el dibujo de su mapa y lo encajas en el plano: se ve entero, con su forma.") }] : []),
        { valor: "ubicacion", icono: "plano", color: "#1f9d55", titulo: t("Su ubicación"), texto: x.punto ? t("Para el plano. Ahora: {p}", { p: x.punto.map((v) => v.toFixed(5)).join(", ") }) : t("Para que salga en el plano: pega el enlace de Google Maps o las coordenadas.") },
        { valor: "numero", icono: "texto", color: "#5c6b73", titulo: t("Cambiar el número"), texto: t("Se lleva su historial y su mapa, y el número también cambia en la imagen.") },
        { valor: "numimg", icono: "mapa", color: "#2e6b78", titulo: t("Poner su número en el mapa"), texto: t("Si la imagen trae otro número, se cambia por el {n}.", { n: T.numTxt(numero) }) },
        { valor: "ocultar", icono: "ojo", color: "#6b6a66", titulo: x.oculto ? t("Volver a mostrarlo") : t("Ocultarlo"), texto: t("Los ocultos no salen en la lista pero sí en el S-13. Para los que tiene otra congregación.") },
        { valor: "quitar", icono: "papelera", color: "#a8261b", titulo: t("Quitar este territorio"), texto: t("Si ya no existe. Los siguientes bajan un número (el {s} pasa a ser el {n}).", { s: T.numTxt(numero + 1), n: T.numTxt(numero) }) },
    ]);
    if (!v)
        return;
    if (v === "crear") {
        const { editorMapa } = await import("./editor-mapa.js");
        editorMapa(numero, { alGuardar: refrescar });
    }
    else if (v === "imagen")
        cambiarImagen(numero);
    else if (v === "recortar")
        recortarMapa(numero);
    else if (v === "ubicacion") {
        const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("En Google Maps, mantén pulsado el sitio (o haz clic derecho) y copia las coordenadas, o copia el enlace. Pégalo aquí."))}</p>
      <label class="campo"><span>${esc(t("Ubicación"))}</span><input data-c="p" value="${esc(x.punto ? x.punto.map((v) => v.toFixed(6)).join(", ") : "")}" placeholder="39.4699, -0.3763"></label></div>`);
        dialogo({ titulo: t("Su ubicación"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", icono: "check", accion: (d) => {
                        const txt = /** @type {ControlFormulario} */ $("[data-c=p]", cuerpo).value.trim(), p = T.puntoDeTexto(txt);
                        if (txt && !p) {
                            toast(t("No entiendo esa ubicación. Pega el enlace de Google Maps o las coordenadas."));
                            return;
                        }
                        Atras.antes(t("cambiar la ubicación del {n}", { n: T.numTxt(numero) }));
                        if (p)
                            x.punto = p;
                        else
                            delete x.punto;
                        guardar();
                        d.cerrar();
                        refrescar();
                        hecho(t("Ubicación guardada."));
                    } }] });
    }
    else if (v === "zona") {
        const { sacarZonas } = await import("./terr-zona.js");
        sacarZonas([numero]);
    }
    else if (v === "numimg") {
        Atras.antes(t("poner el número en el mapa del {n}", { n: T.numTxt(numero) }));
        const n = await numerosEnMapas([numero]);
        if (n) {
            refrescar();
            hecho(t("Número cambiado en el mapa."));
        }
        else
            toast(t("Este territorio no tiene mapa en este dispositivo."));
    }
    else if (v === "ocultar") {
        Atras.antes(x.oculto ? t("mostrar el {n}", { n: T.numTxt(numero) }) : t("ocultar el {n}", { n: T.numTxt(numero) }));
        x.oculto = !x.oculto;
        guardar();
        refrescar();
        hecho(x.oculto ? t("Oculto. Sigue saliendo en el S-13.") : t("Vuelve a salir en la lista."));
    }
    else if (v === "numero") {
        const cuerpo = el(`<div><label class="campo"><span>${esc(t("Número nuevo"))}</span><input type="number" min="1" value="${numero}"></label></div>`);
        dialogo({ titulo: t("Cambiar el número"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Cambiar"), clase: "acento", accion: (d) => {
                        const n = Number($("input", cuerpo).value);
                        if (n === numero) {
                            d.cerrar();
                            return;
                        }
                        const foto = JSON.stringify(D());
                        if (!T.cambiarNumero(D(), numero, n)) {
                            toast(t("El {n} ya existe. Si sobra uno, usa «Quitar este territorio».", { n: T.numTxt(n) }));
                            return;
                        }
                        Atras.antesFoto(t("cambiar el número del {n}", { n: T.numTxt(numero) }), foto);
                        guardar();
                        d.cerrar();
                        numerosEnMapas([n]).then(() => { refrescar(); hecho(t("Ahora es el territorio {n}.", { n: T.numTxt(n) })); });
                    } }] });
    }
    else if (v === "quitar") {
        const regs = T.registrosDe(D(), numero).length;
        if (!(await confirmar(t("Quitar este territorio"), t("Se quita el {n}{h} y los siguientes bajan un número: el {s} pasa a ser el {n}, y así todos. Su historial y su mapa se mueven con ellos.", { n: T.numTxt(numero), s: T.numTxt(numero + 1), h: regs ? t(" (y sus {r} entregas)", { r: regs }) : "" }), { si: t("Quitar y correr"), peligro: true })))
            return;
        Atras.antes(t("quitar el territorio {n}", { n: T.numTxt(numero) }));
        S.aPapelera("territorio", t("Territorio {n}", { n: T.numTxt(numero) }), { t: D().lista.find((y) => y.numero === numero), registros: T.registrosDe(D(), numero) });
        T.quitarYCorrer(D(), numero);
        guardar();
        await numerosEnMapas(D().lista.filter((y) => y.numero >= numero).map((y) => y.numero));
        refrescar();
        hecho(t("Hecho. Revisa los S-13 antiguos: allí siguen los números de antes."));
    }
}
async function cambiarImagen(numero) {
    const a = await elegirArchivo("image/*,application/pdf,.pdf");
    if (!a)
        return;
    const fin = cargando(t("Guardando el mapa…"));
    try {
        /** @type {Blob} */
        let blob = a;
        if (/\.pdf$/i.test(a.name) || a.type === "application/pdf") {
            const PDF = await import("../comun/pdfs.js");
            const [lienzo] = await PDF.renderizar(await leerBytes(a), 1600, [1]);
            blob = (await new Promise((ok) => lienzo.toBlob(ok, "image/png")));
        }
        const { guardarComoMapa } = await import("./editor-mapa.js");
        await guardarComoMapa(numero, blob);
        toast(t("Mapa del territorio {n} guardado.", { n: T.numTxt(numero) }));
        refrescar();
    }
    catch (e) {
        S.registrarError(e, "cambiar imagen");
        toast(t("No he podido leer ese archivo."), { error: true });
    }
    finally {
        fin();
    }
}

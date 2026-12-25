// 1.0.189 Discursos por congregaciones: una tarjeta por congregación con sus oradores (como en Grupos),
// y la lista para elegir orador, con su congregación y cuánto hace que no da un discurso aquí.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as X from "./discursos-datos.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { listaCongregaciones } from "../comun/elegir-cong.js";
import { catalogo, encaja, esLaPropia, partes, porMunicipio, recordarDeAtril } from "../comun/catalogo-cong.js";
import * as N from "../datos/nube.js";
import { el, esc, ico, $, $$, toast, dialogo, confirmar, menuOpciones, conBarraAbajo, elegirArchivo, cargando } from "../comun/ui.js";
import { refrescar, ir } from "../app.js";
import { datos, guardar, haceTxt, editarOrador, pegarOradores, oradoresDeArchivo, deMiCongregacion } from "./discursos.js";
const COLOR = "#6d2e5b";
const fecha = (f) => L.fechaCorta(f, idiomaActual());
const igual = (a, b) => L.clave(a) === L.clave(b);
const iniciales = (n) => n.split(/\s+/).filter((w) => /^\p{L}/u.test(w) && w.length > 2).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || n.slice(0, 1).toUpperCase();
const cuantos = (n) => (n === 1 ? t("1 orador") : t("{n} oradores", { n }));
const TEXTO_IDIOMA = { es: "Castellano", va: "Valenciano" };
const textoIdioma = (i) => (TEXTO_IDIOMA[i] ? t(TEXTO_IDIOMA[i]) : i);
/** El idioma de la congregación propia (el de su ficha; si no se ha dicho, el de la app). */
export function idiomaPropio() {
    const c = S.datos.cfg;
    return (c.idioma_cong || c.idioma) === "va" ? "va" : "es";
}
export const nombrePropio = () => S.datos.cfg.congregacion || t("Tu congregación");
/** De qué congregación es un orador ("" si no está apuntado). */
export function congDeOrador(D, nombre) {
    const o = X.oradorDe(D, nombre);
    return o ? o.cong || nombrePropio() : nombre && L.buscarHermano(S.datos.hermanos, nombre) ? nombrePropio() : "";
}
/** Cuánto hace de su último discurso aquí, o cuándo es el próximo. */
export function cuandoTxt(v) {
    return v.proximo ? t("Próximo: {f}", { f: fecha(v.proximo.f) }) : v.ultimo ? t("Último aquí: {h}", { h: haceTxt(v.ultimo.f) }) : t("Aún no ha dado ninguno aquí");
}
/** Guarda cómo estaba Discursos, para «Deshacer». */
function recordar() {
    const antes = JSON.stringify(S.datos.cfg.discursos || X.vacio());
    return { texto: t("Deshacer"), fn: () => { S.datos.cfg.discursos = JSON.parse(antes); S.guardar("cfg"); refrescarQuieto(); } };
}
function refrescarQuieto() { const y = window.scrollY; refrescar(); window.scrollTo(0, y); }
/** ¿Es la nuestra, aunque el nombre esté escrito de otra manera? */
export const esPropia = (c) => esLaPropia(S.datos.cfg.congregacion || "", idiomaPropio(), c);
/** 1.0.191 Todas las de alrededor: las guardadas y las que Atril ya conoce, sin la propia ni las que se han quitado. */
export function todasLasCong(D) {
    const r = X.congregaciones(D).filter((c) => !esPropia(c) || c.oradores.length).map((c) => ({ ...c, guardada: true }));
    const ya = new Set([...r.map((c) => L.clave(c.nombre)), ...(D.ocultas || [])]);
    if (!D.sin_lista)
        for (const c of catalogo())
            if (!ya.has(L.clave(c.nombre)) && !esPropia(c))
                r.push({ ...c, oradores: [], guardada: false });
    return r;
}
let pedidas = false;
/** Las congregaciones creadas en Atril: se piden una vez por sesión y salen solas. */
function traerDeAtril() {
    if (pedidas || !navigator.onLine)
        return;
    pedidas = true;
    void N.buscarEnDirectorio().then((l) => { if (l.length && recordarDeAtril(l) && location.hash.startsWith("#discursos/oradores") && !document.querySelector(".velo"))
        refrescarQuieto(); });
}
// ---------------------------------------------------------------- las tarjetas
/** Las listas abiertas o cerradas a mano (en el móvil, las largas empiezan cerradas). */
const abiertas = new Map();
export function vistaCongregaciones(cont, D, estado) {
    const suyo = idiomaPropio(), otras = X.congregaciones(D, suyo).filter((c) => c.oradores.length), todas = todasLasCong(D);
    traerDeAtril();
    const cab = el(`<div class="carta gr-cab cong-cab"><input type="search" placeholder="${esc(t("Buscar congregación u orador"))}" aria-label="${esc(t("Buscar congregación u orador"))}" value="${esc(estado.q)}">
    <div class="cong-botones"><button type="button" class="btn" data-a="mapa-cong">${ico("mapa")}<span>${esc(t("Mapa"))}</span></button>
    <button type="button" class="btn acento" data-a="nueva-cong">${ico("mas1")}<span>${esc(t("Añadir congregación"))}</span></button></div></div>`);
    $("[data-a=nueva-cong]", cab).onclick = () => comoAnadir();
    $("[data-a=mapa-cong]", cab).onclick = () => { void import("./mapa-congregaciones.js").then((M) => M.abrirMapa()); };
    const zona = el(`<div></div>`), q = $("input", cab);
    const pinta = () => {
        const k = L.clave(estado.q);
        zona.replaceChildren();
        const propia = { id: "", nombre: nombrePropio(), idioma: suyo, lugar: "", pais: "", oradores: D.oradores.filter((o) => !o.cong) };
        const bloque = (titulo, l, esPropia = false) => {
            const vis = l.map((c) => (!k || L.clave(`${c.nombre} ${c.lugar}`).includes(k) ? { c, oradores: c.oradores } : { c, oradores: c.oradores.filter((o) => L.clave(o.nombre).includes(k)) }))
                .filter((x) => !k || x.oradores.length || L.clave(`${x.c.nombre} ${x.c.lugar}`).includes(k));
            if (!vis.length)
                return;
            if (titulo)
                zona.appendChild(el(`<h2 class="cong-idioma">${esc(titulo)}</h2>`));
            const r = el(`<div class="gr-rejilla"></div>`);
            for (const x of vis)
                r.appendChild(tarjeta(D, x.c, x.oradores, esPropia, !!k));
            zona.appendChild(r);
        };
        const delMismo = otras.filter((c) => !c.idioma || c.idioma === suyo), resto = otras.filter((c) => !delMismo.includes(c));
        bloque("", [propia], true);
        bloque(suyo === "va" ? t("Congregaciones de habla valenciana") : resto.length ? t("Congregaciones de habla castellana") : t("Otras congregaciones"), delMismo);
        bloque(suyo === "va" ? t("De otros idiomas") : resto.every((c) => c.idioma === "va") ? t("Congregaciones de habla valenciana") : t("De otros idiomas"), resto);
        const mun = seccionMunicipios(D, todas, k ? estado.q : "", pinta);
        if (mun)
            zona.appendChild(mun);
        if (!zona.children.length)
            zona.appendChild(el(`<p class="suave">${esc(t("Nada coincide con la búsqueda."))}</p>`));
    };
    q.oninput = () => { estado.q = q.value; pinta(); };
    pinta();
    cont.append(cab, zona);
}
let idiomaMun = ""; // idioma que se ve en «Por municipio» ("" = el de aquí)
/** 1.0.191 Las de alrededor, agrupadas por municipio. */
function seccionMunicipios(D, todas, q, repintar) {
    const idioma = q ? "todas" : idiomaMun || idiomaPropio(), vis = todas.filter((c) => (idioma === "todas" || (c.idioma || idiomaPropio()) === idioma) && encaja(c, q));
    if (q && !vis.length)
        return null;
    const n = el(`<section class="mun-zona"><div class="mun-cab"><h2>${esc(t("Por municipio"))}</h2><span class="suave peq">${esc(vis.length === 1 ? t("1 congregación") : t("{n} congregaciones", { n: vis.length }))}</span>
    ${q ? "" : `<div class="segmento">${[["es", "Castellano"], ["va", "Valenciano"], ["todas", "Todas"]].map(([v, x]) => `<button type="button" data-f="${v}" class="${v === idioma ? "activa" : ""}" aria-pressed="${v === idioma}">${esc(t(x))}</button>`).join("")}</div>`}</div><div class="mun-rejilla"></div></section>`);
    $$("[data-f]", n).forEach((b) => b.onclick = () => { idiomaMun = b.dataset.f; repintar(); });
    const suyo = partes({ nombre: catalogo().find((c) => esPropia(c))?.nombre || nombrePropio() }).municipio, r = $(".mun-rejilla", n);
    for (const g of porMunicipio(vis, suyo)) {
        const varias = g.l.length > 1, k = el(`<article class="carta mun">${varias ? `<header>${ico("mapa")}<h3>${esc(g.municipio)}</h3><i>${g.l.length}</i></header>` : ""}</article>`);
        for (const c of g.l) {
            const detalle = [!varias ? c.localidad : "", idioma === "todas" ? textoIdioma(c.idioma) : "", c.horario, c.oradores.length ? cuantos(c.oradores.length) : ""].filter(Boolean).join(" · ");
            const f = el(`<div class="mun-fila" data-cong="${esc(L.clave(c.nombre))}"><button type="button" class="mun-nom" data-a="ver-cong"><span class="mun-ini ${c.idioma === "va" ? "va" : ""}">${esc(iniciales(varias ? c.localidad || c.nombre : g.municipio))}</span>
        <span><b>${esc(varias ? c.localidad || c.nombre : g.municipio)}</b>${detalle ? `<small>${esc(detalle)}</small>` : ""}</span></button>
        <button type="button" class="mun-mas" data-a="anadir-a" aria-label="${esc(t("Añadir oradores de {c}", { c: c.nombre }))}">${ico("mas1")}<span>${esc(t("Orador"))}</span></button></div>`);
            $("[data-a=ver-cong]", f).onclick = () => editarCongregacion(c);
            $("[data-a=anadir-a]", f).onclick = () => anadirA(c.nombre);
            k.appendChild(f);
        }
        r.appendChild(k);
    }
    if (!vis.length)
        r.replaceWith(el(`<p class="suave cong-nada">${esc(t("Añade las congregaciones de alrededor y, dentro de cada una, sus oradores."))}</p>`));
    if (!q) {
        const b = el(`<button type="button" class="btn peq enlace mun-lista">${esc(D.sin_lista ? t("Mostrar las congregaciones que Atril ya conoce") : t("No son de mi zona: ver solo las que yo añada"))}</button>`);
        b.onclick = () => { const E = datos(); if (E.sin_lista)
            delete E.sin_lista;
        else
            E.sin_lista = true; guardar(E); refrescarQuieto(); };
        n.appendChild(b);
    }
    return n;
}
function tarjeta(D, c, oradores, propia, buscando) {
    const id = propia ? "" : L.clave(c.nombre), abierta = buscando || (abiertas.get(id) ?? (!conBarraAbajo() || oradores.length <= 4));
    const detalle = [propia ? t("Tu congregación") : "", c.lugar, cuantos(c.oradores.length)].filter((x) => x && !(propia && x === c.nombre)).join(" · ");
    const k = el(`<section class="carta gr cong" data-cong="${esc(id)}"><header><span class="gr-id">${esc(iniciales(c.nombre))}</span>
    <div class="cong-nom"><h2>${esc(c.nombre)}</h2><span class="suave peq">${esc(detalle)}</span></div>
    ${!propia && c.idioma && c.idioma !== idiomaPropio() ? `<span class="chip">${esc(textoIdioma(c.idioma))}</span>` : ""}
    ${propia ? "" : `<button type="button" class="btn peq enlace" data-a="editar-cong" aria-label="${esc(t("Editar {n}", { n: c.nombre }))}">${esc(t("Editar"))}</button>`}</header>
    <div class="gr-gente"></div>
    <button type="button" class="btn gr-anadir" data-a="anadir-a">${ico("mas1")}<span>${esc(t("Añadir oradores"))}</span></button></section>`);
    const gente = $(".gr-gente", k);
    if (oradores.length) {
        if (!buscando) {
            const ver = el(`<button type="button" class="gr-ver" aria-expanded="${abierta}"><span>${esc(t("Oradores ({n})", { n: oradores.length }))}</span>${ico("abajo")}</button>`);
            ver.onclick = () => { abiertas.set(id, !abierta); refrescarQuieto(); };
            gente.appendChild(ver);
        }
        if (abierta)
            for (const o of oradores)
                gente.appendChild(filaOrador(D, o));
    }
    else
        gente.appendChild(el(`<p class="suave peq">${esc(t("Aún no hay oradores."))}</p>`));
    $("[data-a=anadir-a]", k).onclick = () => (propia ? deMiCongregacion() : anadirA(c.nombre));
    if (!propia)
        $("[data-a=editar-cong]", k).onclick = () => editarCongregacion(c);
    return k;
}
function filaOrador(D, o) {
    const h = !o.cong && L.buscarHermano(S.datos.hermanos, o.nombre);
    const detalle = [cuandoTxt(X.vecesDe(D, o.nombre)), o.nums.length === 1 ? t("1 bosquejo") : o.nums.length ? t("{n} bosquejos", { n: o.nums.length }) : "", h && h.discursos === "fuera" ? t("También fuera") : ""].filter(Boolean).join(" · ");
    const f = el(`<button type="button" class="gr-fila disc-ofila"><span class="gr-av">${esc(iniciales(o.nombre))}</span><span class="gr-quien"><b>${esc(o.nombre)}</b><small>${esc(detalle)}</small></span></button>`);
    f.onclick = () => editarOrador(o);
    return f;
}
/** Añadir oradores a una congregación: uno, varios pegados o una lista. */
async function anadirA(cong) {
    const v = await menuOpciones(t("Oradores de {c}", { c: cong }), [
        { valor: "uno", icono: "persona", color: COLOR, titulo: t("Escribir su nombre"), texto: t("Su nombre y, si los sabes, sus bosquejos.") },
        { valor: "pegar", icono: "texto", color: "#5c6b73", titulo: t("Pegar nombres"), texto: t("Una línea por hermano. Si quieres, detrás los números de sus bosquejos.") },
        { valor: "archivo", icono: "subir", color: "#2c7a4b", titulo: t("Desde un archivo"), texto: t("Excel, CSV, LibreOffice, PDF, Word, texto o una foto de la lista.") },
    ]);
    if (v === "uno")
        editarOrador(null, cong);
    else if (v === "pegar")
        pegarOradores(cong);
    else if (v === "archivo")
        void oradoresDeArchivo(cong);
}
// ---------------------------------------------------------------- añadir o cambiar una congregación
function campos(c) {
    const cuerpo = el(`<div class="disc-ver"><label>${esc(t("Nombre de la congregación"))}<input type="text" data-c="nombre" value="${esc(c.nombre)}"></label>
    <label>${esc(t("Población (si quieres)"))}<input type="text" data-c="lugar" value="${esc(c.lugar)}"></label>
    <div class="cong-campo"><b>${esc(t("Idioma"))}</b><div class="segmento">${["es", "va"].map((i) => `<button type="button" data-v="${i}">${esc(textoIdioma(i))}</button>`).join("")}</div></div></div>`);
    let idioma = c.idioma;
    const pinta = () => $$("[data-v]", cuerpo).forEach((b) => { b.classList.toggle("activa", b.dataset.v === idioma); b.setAttribute("aria-pressed", String(b.dataset.v === idioma)); });
    $$("[data-v]", cuerpo).forEach((b) => b.onclick = () => { idioma = b.dataset.v; pinta(); });
    pinta();
    return { cuerpo, leer: () => ({ nombre: $("[data-c=nombre]", cuerpo).value.trim(), lugar: $("[data-c=lugar]", cuerpo).value.trim(), idioma }) };
}
export async function comoAnadir() {
    const v = await menuOpciones(t("Añadir congregación"), [
        { valor: "mano", icono: "texto", color: COLOR, titulo: t("Elegir de la lista o escribirla"), texto: t("Una congregación, con su población y su idioma.") },
        { valor: "pdf", icono: "subir", color: "#2c7a4b", titulo: t("Desde un PDF de JW Hub"), texto: t("Muchas de golpe, con su dirección y su horario.") },
    ]);
    if (v === "mano")
        anadirCongregacion();
    else if (v === "pdf")
        desdeHub();
}
/** 1.0.190 La lista de reuniones de JW Hub, guardada en PDF: se lee en el dispositivo y se revisa antes de añadirla. */
function desdeHub() {
    const cuerpo = el(`<div class="disc-ver"><ol class="cong-pasos"><li>${esc(t("Abre JW Hub y busca las reuniones de tu zona, en el idioma que quieras."))}</li>
    <li>${esc(t("Baja hasta el final de la lista, imprime la página y elige «Guardar como PDF»."))}</li><li>${esc(t("Elige aquí ese PDF. Puedes elegir varios a la vez."))}</li></ol>
    <a class="enlace" href="https://hub.jw.org/meetings/" target="_blank" rel="noopener">${esc(t("Abrir JW Hub"))}</a></div>`);
    dialogo({ titulo: t("Desde un PDF de JW Hub"), cuerpo, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Elegir PDF"), clase: "acento", accion: async (d) => {
                    const archivos = await elegirArchivo(".pdf,application/pdf", true);
                    if (!archivos || !archivos.length)
                        return;
                    d.cerrar();
                    const fin = cargando(t("Leyendo…"));
                    let l = [];
                    try {
                        const [{ textoPdf }, { congregacionesDeHub }] = await Promise.all([import("../comun/leer-archivo.js"), import("./jw-hub.js")]);
                        for (const a of archivos)
                            for (const c of congregacionesDeHub(await textoPdf(new Uint8Array(await a.arrayBuffer()))))
                                if (!l.some((x) => igual(x.nombre, c.nombre)))
                                    l.push(c);
                    }
                    catch (e) {
                        S.registrarError(e, "pdf de JW Hub");
                    }
                    fin();
                    // la propia ya está puesta: solo se apunta su salón, para el mapa
                    const mia = l.find((c) => esPropia(c));
                    if (mia) {
                        const E = datos();
                        X.ponerSalon(E.propia ||= {}, mia);
                        guardar(E);
                        l = l.filter((c) => c !== mia);
                    }
                    if (l.length)
                        revisarHub(l);
                    else if (mia) {
                        refrescar();
                        toast(t("Guardado."));
                    }
                    else
                        toast(t("En ese PDF no encuentro congregaciones. Tiene que ser la lista de reuniones de JW Hub."), { error: true });
                } }] });
}
function revisarHub(l) {
    const ya = datos().congs, nuevas = l.filter((c) => !ya.some((x) => igual(x.nombre, c.nombre))).length;
    const cuerpo = el(`<div class="disc-ver"><p class="suave" style="margin-top:0">${esc(nuevas === l.length ? t("Quita la marca de las que no quieras.") : t("{n} ya están: se pone al día su dirección y su horario. Quita la marca de las que no quieras.", { n: l.length - nuevas }))}</p>
    <div class="cong-revisar">${l.map((c, i) => `<label class="check"><input type="checkbox" data-i="${i}" checked><span><b>${esc(c.nombre)}</b><small class="suave">${esc([textoIdioma(c.idioma), c.lugar, c.horario].filter(Boolean).join(" · "))}</small></span></label>`).join("")}</div></div>`);
    dialogo({ titulo: t("{n} congregaciones", { n: l.length }), cuerpo, clase: "disc-dlg sin-foco", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Añadir"), clase: "acento", accion: (d) => {
                    const E = datos(), accion = recordar(), si = $$("[data-i]", cuerpo).filter((x) => x.checked).map((x) => l[Number(x.dataset.i)]);
                    for (const c of si)
                        X.anadirCong(E, c);
                    guardar(E);
                    d.cerrar();
                    refrescar();
                    if (si.length)
                        toast(t("Listo. En «Mapa» ves dónde está cada una."), { accion });
                } }] });
}
export function anadirCongregacion() {
    const { cuerpo, leer } = campos({ nombre: "", lugar: "", idioma: idiomaPropio() });
    const nombre = $("[data-c=nombre]", cuerpo), lista = listaCongregaciones(nombre, () => leer().idioma);
    nombre.closest("label").after(lista.caja);
    nombre.closest("label").before($("[data-v]", cuerpo).closest(".cong-campo")); // primero el idioma: manda en la lista
    $$("[data-v]", cuerpo).forEach((b) => b.addEventListener("click", lista.pintar));
    dialogo({ titulo: t("Añadir congregación"), cuerpo, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Añadir"), clase: "acento", accion: (d) => {
                    const c = leer(), E = datos();
                    if (!c.nombre) {
                        toast(t("Escribe el nombre."));
                        return;
                    }
                    if (igual(c.nombre, S.datos.cfg.congregacion || "") || X.congregaciones(E).some((x) => igual(x.nombre, c.nombre))) {
                        toast(t("Esa congregación ya está."));
                        return;
                    }
                    const accion = recordar();
                    X.anadirCong(E, c);
                    guardar(E);
                    d.cerrar();
                    abiertas.set(L.clave(c.nombre), true);
                    ir("discursos", "oradores");
                    refrescar();
                    toast(t("{c}, añadida. Ahora pon sus oradores.", { c: c.nombre }), { accion });
                } }] });
}
function editarCongregacion(c) {
    const { cuerpo, leer } = campos({ ...c, idioma: c.idioma || idiomaPropio() });
    if (c.dir || c.horario)
        cuerpo.prepend(el(`<p class="cong-donde">${ico("mapa")}<span>${[c.dir ? [c.dir, [c.cp, c.lugar].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "", c.horario].filter(Boolean).map((x) => esc(x)).join("<br>")}</span></p>`));
    dialogo({ titulo: c.nombre, cuerpo, clase: "disc-dlg", pie: [{ texto: t("Quitar"), clase: "peligro", accion: async (d) => {
                    if (c.oradores.length && !(await confirmar(t("¿Quitar {c}?", { c: c.nombre }), t("Se quita con sus oradores ({n}). Los discursos que dieron se quedan.", { n: c.oradores.length }), { si: t("Quitar"), peligro: true })))
                        return;
                    const accion = recordar(), E = datos();
                    X.quitarCong(E, c.nombre);
                    guardar(E);
                    d.cerrar();
                    refrescarQuieto();
                    toast(t("{c}, quitada.", { c: c.nombre }), { accion });
                } }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const n = leer(), E = datos();
                    if (!n.nombre) {
                        toast(t("Escribe el nombre."));
                        return;
                    }
                    if (!igual(n.nombre, c.nombre) && (igual(n.nombre, S.datos.cfg.congregacion || "") || X.congregaciones(E).some((x) => igual(x.nombre, n.nombre)))) {
                        toast(t("Esa congregación ya está."));
                        return;
                    }
                    X.cambiarCong(E, c.nombre, n);
                    if (!igual(n.nombre, c.nombre))
                        E.ocultas = [...new Set([...(E.ocultas || []), L.clave(c.nombre)])];
                    guardar(E);
                    d.cerrar();
                    refrescarQuieto();
                    toast(t("Guardado."));
                } }] });
}
// ---------------------------------------------------------------- de qué congregación es (al añadir oradores)
/** Un desplegable con las congregaciones; «De otra congregación…» deja escribir una nueva. */
export function selectorCong(D, actual, etiqueta) {
    const suyo = idiomaPropio(), otras = todasLasCong(D).sort((a, b) => Number((a.idioma || suyo) !== suyo) - Number((b.idioma || suyo) !== suyo) || a.nombre.localeCompare(b.nombre)), esta = actual && otras.some((c) => igual(c.nombre, actual));
    const nodo = el(`<div class="cong-sel"><label>${esc(etiqueta)}<select data-c="cong"><option value="">${esc(t("De tu congregación"))}</option>
    ${otras.map((c) => `<option value="${esc("c:" + c.nombre)}" ${esta && igual(c.nombre, actual) ? "selected" : ""}>${esc(c.nombre)}</option>`).join("")}
    <option value="otra" ${actual && !esta ? "selected" : ""}>${esc(t("De otra congregación…"))}</option></select></label>
    <label class="${actual && !esta ? "" : "oculto"}">${esc(t("¿Cuál?"))}<input type="text" data-c="otra" value="${esc(esta ? "" : actual)}"></label></div>`);
    const s = $("select", nodo), i = $("input", nodo);
    s.onchange = () => { i.closest("label").classList.toggle("oculto", s.value !== "otra"); if (s.value === "otra")
        i.focus(); };
    return { nodo, valor: () => (s.value === "otra" ? i.value.trim() : s.value.replace(/^c:/, "")),
        /** «De otra» sin decir cuál. */
        falta: () => s.value === "otra" && !i.value.trim(), pedirOtra: () => { s.value = "otra"; i.closest("label").classList.remove("oculto"); } };
}
/** Pone la congregación en la lista (con el idioma de aquí) si es nueva. Si es la propia, devuelve "". */
export function apuntarCong(D, cong) {
    if (!cong || igual(cong, S.datos.cfg.congregacion || ""))
        return "";
    const ya = X.congregaciones(D).find((c) => igual(c.nombre, cong));
    if (!ya)
        X.anadirCong(D, catalogo().find((c) => igual(c.nombre, cong)) || { nombre: cong, idioma: idiomaPropio() });
    return ya ? ya.nombre : cong;
}
/** Si ya hay un orador con ese nombre en otra congregación, cuál es ("" si no). */
export function chocaCong(D, nombre, cong) {
    const o = X.oradorDe(D, nombre);
    if (!o || igual(o.cong, cong))
        return "";
    return o.cong || (L.buscarHermano(S.datos.hermanos, nombre) ? nombrePropio() : "");
}
/** Los oradores para una fecha: quien más tiempo lleva sin dar un discurso aquí, primero; quien no puede ese día, al final. */
export function oradoresPara(D, f, menos = "") {
    const congs = new Map(X.congregaciones(D).map((c) => [L.clave(c.nombre), c]));
    const sinPartes = (n) => { const h = L.buscarHermano(S.datos.hermanos, n); return !!h && (!!h.situacion || h.activo === false); };
    const l = X.paraElegir(D, { menos }).filter((x) => x.o.cong || !sinPartes(x.o.nombre)).map((x) => {
        const h = !x.o.cong && L.buscarHermano(S.datos.hermanos, x.o.nombre);
        const motivo = h && f && (L.fueraEntre(h, f) || !L.semanaDisponible(h, f)) ? t("Estará fuera ese día") : "";
        return { nombre: x.o.nombre, cong: x.o.cong || nombrePropio(), propio: !x.o.cong, idioma: x.o.cong ? congs.get(L.clave(x.o.cong))?.idioma || idiomaPropio() : idiomaPropio(), texto: motivo || cuandoTxt(x), motivo };
    });
    return [...l.filter((x) => !x.motivo), ...l.filter((x) => x.motivo)];
}
/** En una congregación valenciana salen los oradores de habla valenciana (los demás, al pedirlos). */
export const soloIdioma = (l) => (idiomaPropio() === "va" ? l.filter((x) => x.idioma === "va") : l);
export function filaElegir(x, fn) {
    const b = el(`<button type="button" class="lat-persona cong-elegir"><i class="punto ${x.motivo ? "ocupado" : "libre"}"></i>
    <span><b>${esc(x.nombre)}</b><small class="cong-de">${esc(x.cong)}</small><small>${esc(x.texto)}</small></span></button>`);
    b.onclick = fn;
    return b;
}
let filtro = "";
/** La lista que sale debajo de «Orador»: por congregaciones, y se estrecha al escribir. */
export function listaElegir(D, op) {
    const caja = el(`<div class="cong-lista"></div>`), k = L.clave(op.texto), todos = oradoresPara(D, op.f, op.menos), otras = X.congregaciones(D, idiomaPropio());
    const va = idiomaPropio() === "va" && todos.some((x) => x.idioma !== "va");
    const opciones = [...(va ? [["idioma", t("De habla valenciana")]] : []), ["todas", t("Todas las congregaciones")],
        ["propia", nombrePropio()], ...otras.filter((c) => c.oradores.length).map((c) => ["c:" + c.nombre, c.nombre])];
    const elegida = opciones.some(([v]) => v === filtro) ? filtro : opciones[0][0];
    if (opciones.length > 2 && !k) {
        const s = el(`<select data-c="filtro-cong" aria-label="${esc(t("Congregación"))}">${opciones.map(([v, x]) => `<option value="${esc(v)}" ${v === elegida ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`);
        s.onchange = () => { filtro = s.value; op.repintar(false); };
        caja.appendChild(s);
    }
    // al escribir un nombre se busca en todas
    let l = k ? todos.filter((x) => L.clave(x.nombre).includes(k) || L.clave(x.cong).includes(k)) : elegida === "todas" ? todos : elegida === "idioma" ? soloIdioma(todos)
        : elegida === "propia" ? todos.filter((x) => x.propio) : todos.filter((x) => !x.propio && igual(x.cong, elegida.slice(2)));
    // los ancianos y siervos que aún no están apuntados como oradores
    if (k)
        for (const h of S.datos.hermanos.lista)
            if (!h.situacion && h.activo !== false && ["anciano", "siervo"].includes(h.privilegio || "") && L.clave(h.nombre).includes(k) && !X.oradorDe(D, h.nombre))
                l = [...l, { nombre: h.nombre, cong: nombrePropio(), propio: true, idioma: idiomaPropio(), texto: t("Aún no está entre los oradores"), motivo: "" }];
    for (const x of op.todos ? l : l.slice(0, 5))
        caja.appendChild(filaElegir(x, () => op.elegir(x.nombre)));
    if (l.length > 5 && !op.todos) {
        const b = el(`<button type="button" class="btn enlace peq" data-a="ver-oradores">${esc(t("Ver los {n}", { n: l.length }))}</button>`);
        b.onclick = () => op.repintar(true);
        caja.appendChild(b);
    }
    if (!l.length && !k)
        caja.appendChild(el(`<p class="suave peq">${esc(t("Aún no hay oradores."))}</p>`));
    return { caja, cuantos: l.length };
}

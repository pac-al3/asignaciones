// Elegir la plantilla de cada PDF y el editor para colocar los datos encima de la hoja (1.0.69).
import { enMas } from "../aplicacion/lo-mio.js";
import * as S from "../datos/store.js";
import * as P from "./plantillas.js";
import { ICONOS_REUNION, iconoReunion } from "./iconos-reunion.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, menuOpciones, toast, elegirArchivo, leerBytes, cargando, mensaje, confirmar, b64 } from "./ui.js";
const TIPOS_ORDEN = ["reunion", "hojitas", "servicios", "territorios"];
const nombreTipo = (tipo) => t(P.TIPOS[tipo].titulo);
/** Lo que se usa ahora, en palabras. */
/** Quien solo lleva una tarea no tiene «Más › Plantillas»: la cambia en su apartado. */
const textoEjemplo = () => (enMas().plantillas ? t("Usarás la de ejemplo. Puedes cambiarla cuando quieras en «Más › Plantillas».") : t("Usarás la de ejemplo. Puedes cambiarla cuando quieras en las opciones de este apartado."));
export function estadoTexto(tipo) {
    if (P.propia(tipo))
        return t("La vuestra");
    if (tipo === "hojitas" && S.datos.archivos[`plantilla_${idiomaActual() === "va" ? "va" : "es"}`])
        return t("La vuestra (S-89)");
    return P.elegida(tipo) ? t("La de ejemplo") : t("Sin elegir (se usa la de ejemplo)");
}
// ---------------------------------------------------------------- elegir
/** Usar la de ejemplo, subir la suya o hacer una nueva. Devuelve true si cambió algo. */
export async function elegirPlantilla(tipo, { datos = null } = {}) {
    const T = P.TIPOS[tipo];
    const hay = P.tieneDisenoPropio(tipo);
    const opciones = [
        ...(hay ? [{ valor: "editar", icono: "texto", color: T.color, titulo: t("Cambiar la vuestra"), texto: t("Mover los datos, cambiar tamaños o textos.") }] : []),
        { valor: "ejemplo", icono: "hecho", color: "#2c7a4b", titulo: t("Usar la de ejemplo"), texto: t(T.ejemplo) },
        { valor: "subir", icono: "subir", color: "#2c5aa0", titulo: t("Subir la vuestra"), texto: t("La que ya usabais, en PDF o en foto. Después tocas dónde va cada dato.") },
        { valor: "nueva", icono: "mas1", color: "#7a4cb0", titulo: t("Hacer una nueva"), texto: t("Empiezas con una sencilla y la cambias a tu gusto.") },
    ];
    const v = await menuOpciones(t("Plantilla: {x}", { x: nombreTipo(tipo) }), opciones);
    if (!v)
        return false;
    if (v === "ejemplo") {
        P.usarEjemplo(tipo);
        toast(textoEjemplo());
        return true;
    }
    let p = null;
    if (v === "editar")
        p = JSON.parse(JSON.stringify(P.plantilla(tipo)));
    else if (v === "nueva")
        p = P.nueva(tipo);
    else {
        const arch = await elegirArchivo("application/pdf,image/png,image/jpeg");
        if (!arch)
            return false;
        const fin = cargando(t("Preparando la hoja…"));
        try {
            const bytes = await leerBytes(arch);
            if (tipo === "hojitas" && /pdf/i.test(arch.type + arch.name) && await esS89(bytes)) {
                // la S-89 rellenable: se usa tal cual (como en Ajustes)
                S.datos.archivos[`plantilla_${idiomaActual() === "va" ? "va" : "es"}`] = { nombre: arch.name, b64: b64.de(bytes) };
                S.guardar("archivos");
                P.usarEjemplo(tipo);
                toast(t("Es la hojita S-89: la uso tal cual."));
                return true;
            }
            const f = await P.fondoDe(arch, bytes);
            p = { modo: "propia", ...f, els: [], rep: { n: 1, dx: 0, dy: 0, n2: 1, dx2: 0, dy2: 0 } };
        }
        catch (e) {
            mensaje(t("Subir la vuestra"), t("No he podido abrir ese archivo. Si la tienes en Word, guárdala como PDF (Archivo › Guardar como › PDF) y súbela."));
            S.registrarError(e, "plantilla fondo");
            return false;
        }
        finally {
            fin();
        }
    }
    const hecha = await editor(tipo, p, { datos });
    if (!hecha)
        return false;
    P.guardarPlantilla(tipo, { ...hecha, modo: "propia" });
    toast(t("Plantilla guardada. Desde ahora, el PDF de {x} sale con ella.", { x: t(P.TIPOS[tipo].para) }));
    return true;
}
async function esS89(bytes) {
    try {
        const PDF = await import("./pdfs.js");
        const lib = await PDF.pdflib();
        const d = await lib.PDFDocument.load(bytes);
        return d.getForm().getFields().some((f) => /^900_\d+_Text/.test(f.getName()));
    }
    catch {
        return false;
    }
}
/** «Más › Plantillas»: las cuatro, con lo que se usa ahora. @param {(tipo: string) => boolean} [veo] */
export function dialogoPlantillas(veo = () => true) {
    const cuerpo = el(`<div class="pl-lista"><p class="suave" style="margin-top:0">${esc(t("Cada PDF puede salir con la plantilla de ejemplo o con la vuestra: la que ya usabais (en PDF o en foto) o una nueva hecha aquí."))}</p></div>`);
    const pintar = () => {
        $$(".opcion", cuerpo).forEach((x) => x.remove());
        for (const tipo of TIPOS_ORDEN) {
            if (!veo(tipo))
                continue;
            const T = P.TIPOS[tipo];
            const b = el(`<button class="opcion" data-pl="${tipo}"><span class="ico" style="background:${T.color}">${ico(T.icono)}</span>
        <span><div class="t">${esc(nombreTipo(tipo))}</div><div class="s">${esc(estadoTexto(tipo))}</div></span></button>`);
            b.onclick = async () => { if (await elegirPlantilla(tipo))
                pintar(); };
            cuerpo.appendChild(b);
        }
    };
    pintar();
    dialogo({ titulo: t("Plantillas"), cuerpo });
}
/** El aviso de las pantallas de inicio (congregación nueva): ¿la de ejemplo o la vuestra? */
export function avisoPlantilla(tipo, alHacer = () => { }) {
    if (P.elegida(tipo) || (tipo === "hojitas" && Object.keys(S.datos.archivos).some((k) => k.startsWith("plantilla_"))))
        return null;
    const T = P.TIPOS[tipo];
    const c = el(`<div class="carta pad aviso-plantilla" style="--c:${T.color}"><div class="ap-cab">${ico("pdf")}<div>
      <b>${esc(t("¿Qué plantilla usáis para {x}?", { x: t(T.para) }))}</b>
      <div class="suave peq">${esc(t("Puedes usar la de ejemplo, subir la que ya usabais o hacer una nueva."))}</div></div></div>
    <div class="fila-botones"><button class="btn" data-a="ej">${ico("hecho")}<span>${esc(t("Usar la de ejemplo"))}</span></button>
      <button class="btn acento" data-a="otra">${ico("subir")}<span>${esc(t("Poner la nuestra"))}</span></button></div></div>`);
    $("[data-a=ej]", c).onclick = () => { P.usarEjemplo(tipo); c.remove(); toast(textoEjemplo()); alHacer(); };
    $("[data-a=otra]", c).onclick = async () => { if (await elegirPlantilla(tipo)) {
        c.remove();
        alHacer();
    } };
    return c;
}
// ---------------------------------------------------------------- el editor
const R = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const r4 = (v) => Math.round(v * 10000) / 10000;
/** Abre el editor. Devuelve la plantilla hecha (o null si se cancela). */
export function editor(tipo, p0, { datos = null } = {}) {
    const T = P.TIPOS[tipo];
    const p = JSON.parse(JSON.stringify(p0));
    p.els ||= [];
    p.rep = { n: 1, dx: 0, dy: 0, n2: 1, dx2: 0, dy2: 0, ...(p.rep || {}) };
    const [W, H] = p.pag || [595, 842];
    let sel = null, armado = null; // elemento elegido · dato o cosa que se va a poner con el próximo toque
    const cuerpo = el(`<div class="pl-ed">
    <div class="pl-izq"><div class="pl-ayuda suave peq"></div>
      <div class="pl-hoja" style="aspect-ratio:${W}/${H};--ratio:${(W / H).toFixed(4)}">${p.fondo ? `<img alt="" draggable="false" src="data:image/jpeg;base64,${p.fondo}">` : ""}<div class="pl-capa"></div></div></div>
    <aside class="pl-panel">
      <section class="pl-rep"><h3>${esc(t("¿Cuántas {b} caben en la hoja?", { b: t(T.bloques) }))}</h3>
        <div class="pl-rep-fila"><label>${esc(t("Filas"))} <input type="number" min="1" max="40" data-r="filas"></label>
          <label class="pl-sep">${esc(t("separación"))} <input type="range" min="0" max="0.6" step="0.001" data-r="dy"></label></div>
        <div class="pl-rep-fila"><label>${esc(t("Columnas"))} <input type="number" min="1" max="6" data-r="cols"></label>
          <label class="pl-sep">${esc(t("separación"))} <input type="range" min="0" max="0.6" step="0.001" data-r="dx"></label></div>
        <p class="suave peq">${esc(t("Coloca los datos en la primera; las demás salen solas (en gris). Mueve «separación» hasta que encajen."))}</p></section>
      <section class="pl-sel"></section>
      <section><h3>${esc(t("Datos"))}</h3><div class="pl-datos"></div></section>
      <section><h3>${esc(t("Añadir"))}</h3><div class="fila-botones" style="justify-content:flex-start">
        <button class="btn peq" data-n="texto">${ico("texto")}<span>${esc(t("Texto"))}</span></button>
        <button class="btn peq" data-n="linea"><span>—</span><span>${esc(t("Línea"))}</span></button>
        <button class="btn peq" data-n="caja"><span>▭</span><span>${esc(t("Recuadro"))}</span></button></div>
        ${tipo === "reunion" ? `<div class="pl-iconos"><span class="suave peq">${esc(t("Iconos de la Guía"))}</span>${Object.keys(ICONOS_REUNION).map((k) => `<button class="btn peq" data-n="icono" data-k="${k}" title="${esc(t(ICONOS_REUNION[k].nombre))}" aria-label="${esc(t(ICONOS_REUNION[k].nombre))}">${iconoReunion(k, ICONOS_REUNION[k].color)}</button>`).join("")}</div>` : ""}</section>
    </aside></div>`);
    const hoja = $(".pl-hoja", cuerpo), capa = $(".pl-capa", cuerpo), ayuda = $(".pl-ayuda", cuerpo);
    const nombreDe = (e) => (e.que === "campo" ? t((P.campoDe(tipo, e.k) || {}).t || e.k) : e.que === "texto" ? t("Texto") : e.que === "linea" ? t("Línea") : e.que === "icono" ? `${t("Icono")}: ${t(ICONOS_REUNION[e.k].nombre)}` : t("Recuadro"));
    const muestra = (e) => (e.que === "texto" ? e.txt || "" : e.que === "campo" ? (P.campoDe(tipo, e.k)?.ej ? t(P.campoDe(tipo, e.k).ej) : `[${nombreDe(e)}]`) : "");
    const dentro = (e) => (e.que === "icono" ? iconoReunion(e.k, e.col) : esc(muestra(e)));
    // ---- escala: px por punto
    const escala = () => hoja.clientWidth / W;
    new ResizeObserver(() => { hoja.style.setProperty("--k", String(escala())); }).observe(hoja);
    function ponerAyuda() {
        ayuda.textContent = armado
            ? t("Toca en la hoja dónde va «{x}».", { x: armado.nombre })
            : sel ? t("Arrastra para moverlo; el tirador de la derecha cambia el ancho. Con las flechas del teclado, poco a poco.")
                : t("Elige un dato de la lista y toca en la hoja dónde va.");
        hoja.classList.toggle("armada", !!armado);
    }
    // ---- pintar la hoja
    function estilo(e, ox = 0, oy = 0) {
        const s = [`left:${(e.x + ox) * 100}%`, `top:${(e.y + oy) * 100}%`];
        if (e.que === "linea") {
            const hz = Math.abs(e.w || 0) >= Math.abs(e.h || 0);
            s.push(hz ? `width:${(e.w || 0) * 100}%;height:0;border-top:${Math.max(1, e.g || 1)}px solid ${e.col || "#555"}` : `height:${(e.h || 0) * 100}%;width:0;border-left:${Math.max(1, e.g || 1)}px solid ${e.col || "#555"}`);
        }
        else if (e.que === "caja") {
            s.push(`width:${e.w * 100}%;height:${e.h * 100}%;${e.g === 0 ? "" : `border:${Math.max(1, e.g || 1)}px solid ${e.col || "#333"};`}${e.relleno ? `background:${e.relleno}` : ""}`);
        }
        else if (e.que === "icono") {
            s.push(`width:${(e.w || 0.03) * 100}%;aspect-ratio:1`);
        }
        else {
            s.push(`width:${(e.w || 0.3) * 100}%;font-size:calc(var(--k, 1) * ${e.tam || 10}px);text-align:${e.al === "c" ? "center" : e.al === "d" ? "right" : "left"};color:${e.col || "#111"};font-weight:${e.b ? 700 : 400}`);
        }
        return s.join(";");
    }
    function pintar() {
        capa.innerHTML = "";
        const cuantos = P.porHoja(p);
        // las copias (en gris) de los demás bloques
        for (let j = 1; j < cuantos; j++) {
            const [ox, oy] = P.desplazamiento(p, j);
            for (const e of p.els)
                if (e.rep)
                    capa.appendChild(el(`<div class="pl-el copia ${e.que}" style="${estilo(e, ox, oy)}">${dentro(e)}</div>`));
        }
        for (const e of p.els) {
            const d = el(`<div class="pl-el ${e.que} ${e.que === "campo" ? "dato" : ""} ${sel === e ? "elegido" : ""}" data-id="${e.id}" title="${esc(nombreDe(e))}" style="${estilo(e)}">${dentro(e)}<span class="asa"></span></div>`);
            arrastrar(d, e);
            capa.appendChild(d);
        }
        pintarDatos();
        pintarSel();
        ponerAyuda();
    }
    function pintarDatos() {
        const caja = $(".pl-datos", cuerpo);
        caja.innerHTML = "";
        const grupos = [[t("Una vez en cada hoja"), T.campos.filter((c) => c.hoja)], [t("En cada {b}", { b: t(T.bloque) }), T.campos.filter((c) => !c.hoja)]];
        for (const [tit, lista] of grupos) {
            if (!lista.length)
                continue;
            caja.appendChild(el(`<div class="pl-grupo">${esc(tit)}</div>`));
            for (const c of lista) {
                const puesto = p.els.find((e) => e.que === "campo" && e.k === c.k);
                const b = el(`<button class="pl-dato ${puesto ? "puesto" : ""} ${armado && armado.que === "campo" && armado.k === c.k ? "armado" : ""}">${puesto ? ico("check") : "<span class='pl-punto'></span>"}<span>${esc(t(c.t))}</span></button>`);
                b.onclick = () => {
                    if (puesto && !(armado && armado.k === c.k)) {
                        sel = puesto;
                        armado = null;
                        pintar();
                        return;
                    }
                    armado = armado && armado.k === c.k ? null : { que: "campo", k: c.k, nombre: t(c.t), hoja: !!c.hoja };
                    sel = null;
                    pintar();
                };
                caja.appendChild(b);
            }
        }
    }
    function pintarSel() {
        const caja = $(".pl-sel", cuerpo);
        caja.innerHTML = "";
        if (!sel)
            return;
        const e = sel;
        const esTexto = e.que === "campo" || e.que === "texto";
        caja.appendChild(el(`<div><h3>${esc(nombreDe(e))}</h3>
      ${e.que === "texto" ? `<label class="campo"><span>${esc(t("Texto"))}</span><input data-s="txt" value="${esc(e.txt || "")}"></label>` : ""}
      <div class="fila-botones pl-props" style="justify-content:flex-start">
        ${esTexto ? `<button class="btn peq" data-s="menos" title="${esc(t("Más pequeño"))}">A−</button><span class="pl-tam">${(e.tam || 10).toFixed(1).replace(".0", "")}</span>
        <button class="btn peq" data-s="mas" title="${esc(t("Más grande"))}">A+</button>
        <button class="btn peq ${e.b ? "acento" : ""}" data-s="b" title="${esc(t("Negrita"))}"><b>B</b></button>
        <button class="btn peq ${!e.al || e.al === "i" ? "acento" : ""}" data-s="al-i">${esc(t("Izq."))}</button>
        <button class="btn peq ${e.al === "c" ? "acento" : ""}" data-s="al-c">${esc(t("Centro"))}</button>
        <button class="btn peq ${e.al === "d" ? "acento" : ""}" data-s="al-d">${esc(t("Der."))}</button>` : ""}
        ${e.que === "linea" ? `<button class="btn peq" data-s="girar">${esc(t("Girar"))}</button><button class="btn peq" data-s="mas-g">${esc(t("Más gruesa"))}</button><button class="btn peq" data-s="menos-g">${esc(t("Más fina"))}</button>` : ""}
        ${e.que === "caja" ? `<label class="check peq"><input type="checkbox" data-s="relleno" ${e.relleno ? "checked" : ""}> ${esc(t("Con fondo"))}</label>` : ""}
        <input type="color" data-s="col" value="${e.que === "caja" && e.relleno ? e.relleno : e.col || "#111111"}" title="${esc(t("Color"))}">
      </div>
      ${e.que !== "campo" ? `<label class="check peq"><input type="checkbox" data-s="rep" ${e.rep ? "checked" : ""}> ${esc(t("Se repite en cada {b}", { b: t(T.bloque) }))}</label>` : ""}
      <div class="fila-botones" style="justify-content:flex-start;margin-top:8px"><button class="btn peq enlace peligro" data-s="quitar">${ico("papelera")}<span>${esc(t("Quitar"))}</span></button></div></div>`));
        const on = (k, fn) => { const b = /** @type {HTMLInputElement | HTMLButtonElement} */ $(`[data-s="${k}"]`, caja); if (b)
            b[b.tagName === "INPUT" && b.type !== "button" ? (b.type === "text" || b.type === "color" ? "oninput" : "onchange") : "onclick"] = fn; };
        on("txt", (ev) => { e.txt = ev.target.value; const d = $(`[data-id="${e.id}"]`, capa); if (d)
            d.firstChild.textContent = e.txt; });
        on("menos", () => { e.tam = Math.max(5, (e.tam || 10) - 0.5); pintar(); });
        on("mas", () => { e.tam = Math.min(40, (e.tam || 10) + 0.5); pintar(); });
        on("b", () => { e.b = !e.b; pintar(); });
        on("al-i", () => { e.al = "i"; pintar(); });
        on("al-c", () => { e.al = "c"; pintar(); });
        on("al-d", () => { e.al = "d"; pintar(); });
        on("girar", () => { const l = Math.abs(e.w) || Math.abs(e.h) || 0.2; if (Math.abs(e.w) >= Math.abs(e.h)) {
            e.h = l * W / H;
            e.w = 0;
        }
        else {
            e.w = l * H / W;
            e.h = 0;
        } pintar(); });
        on("mas-g", () => { e.g = Math.min(6, (e.g || 1) + 0.5); pintar(); });
        on("menos-g", () => { e.g = Math.max(0.3, (e.g || 1) - 0.3); pintar(); });
        on("relleno", (ev) => { e.relleno = ev.target.checked ? "#e8edf6" : ""; pintar(); });
        on("col", (ev) => { if (e.que === "caja" && e.relleno)
            e.relleno = ev.target.value;
        else
            e.col = ev.target.value; const d = $(`[data-id="${e.id}"]`, capa); if (d) {
            d.setAttribute("style", estilo(e));
            if (e.que === "icono")
                $("svg", d).outerHTML = iconoReunion(e.k, e.col);
        } });
        on("rep", (ev) => { e.rep = ev.target.checked; pintar(); });
        on("quitar", () => { p.els = p.els.filter((x) => x !== e); sel = null; pintar(); });
    }
    // ---- poner y mover
    const punto = (ev) => { const r = hoja.getBoundingClientRect(); return [R((ev.clientX - r.left) / r.width), R((ev.clientY - r.top) / r.height)]; };
    hoja.addEventListener("pointerdown", (ev) => {
        if ( /** @type {HTMLElement} */ev.target.closest(".pl-el:not(.copia)"))
            return;
        const [x, y] = punto(ev);
        if (!armado) {
            sel = null;
            pintar();
            return;
        }
        const a = armado;
        let e;
        if (a.que === "campo") {
            const ancho = Math.min(0.3, 1 - x);
            e = { id: `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, que: "campo", k: a.k, x: r4(x), y: r4(R(y - 0.006)), w: r4(Math.max(0.03, ancho)), tam: 10, rep: !a.hoja };
            // si ya estaba, se mueve aquí
            const ya = p.els.find((z) => z.que === "campo" && z.k === a.k);
            if (ya) {
                ya.x = e.x;
                ya.y = e.y;
                e = ya;
            }
            else
                p.els.push(e);
        }
        else if (a.que === "icono") {
            e = { id: `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, que: "icono", k: a.k, x: r4(x), y: r4(y), w: 0.03, col: ICONOS_REUNION[a.k].color, rep: true };
            p.els.push(e);
        }
        else {
            e = { id: `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, que: a.que, x: r4(x), y: r4(y), rep: false,
                ...(a.que === "texto" ? { txt: t("Texto"), w: 0.25, tam: 10, col: "#111111" } : a.que === "linea" ? { w: 0.3, h: 0, g: 1, col: "#444444" } : { w: 0.25, h: 0.06, g: 1, col: "#333333" }) };
            p.els.push(e);
        }
        sel = e;
        armado = null;
        pintar();
        if (e.que === "texto")
            setTimeout(() => { const i = /** @type {HTMLInputElement | HTMLTextAreaElement} */ $("[data-s=txt]", cuerpo); if (i) {
                i.focus();
                i.select();
            } }, 30);
    });
    function arrastrar(d, e) {
        d.addEventListener("pointerdown", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (armado) {
                armado = null;
            }
            if (sel !== e) {
                sel = e;
                capa.querySelectorAll(".elegido").forEach((x) => x.classList.remove("elegido"));
                d.classList.add("elegido");
                pintarSel();
                pintarDatos();
                ponerAyuda();
            }
            const r = hoja.getBoundingClientRect();
            const asa = ev.target.classList.contains("asa");
            const x0 = ev.clientX, y0 = ev.clientY, ex = e.x, ey = e.y, ew = e.w || 0, eh = e.h || 0;
            d.setPointerCapture(ev.pointerId);
            const mover = (m) => {
                const dx = (m.clientX - x0) / r.width, dy = (m.clientY - y0) / r.height;
                if (asa) {
                    if (e.que === "linea" && Math.abs(ew) < Math.abs(eh))
                        e.h = r4(R(eh + dy, 0.005, 1 - e.y));
                    else
                        e.w = r4(R(ew + dx, 0.005, 1 - e.x));
                    if (e.que === "caja")
                        e.h = r4(R(eh + dy, 0.005, 1 - e.y));
                }
                else {
                    e.x = r4(R(ex + dx, 0, 0.995));
                    e.y = r4(R(ey + dy, 0, 0.995));
                }
                d.setAttribute("style", estilo(e));
            };
            const soltar = () => { d.removeEventListener("pointermove", mover); d.removeEventListener("pointerup", soltar); pintar(); };
            d.addEventListener("pointermove", mover);
            d.addEventListener("pointerup", soltar);
        });
    }
    const teclas = (ev) => {
        if (!sel || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || ""))
            return;
        const paso = ev.shiftKey ? 0.01 : 0.001;
        const m = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[ev.key];
        if (m) {
            ev.preventDefault();
            sel.x = r4(R(sel.x + m[0]));
            sel.y = r4(R(sel.y + m[1]));
            pintar();
        }
        else if (ev.key === "Delete" || ev.key === "Backspace") {
            ev.preventDefault();
            p.els = p.els.filter((x) => x !== sel);
            sel = null;
            pintar();
        }
    };
    document.addEventListener("keydown", teclas);
    // ---- añadir texto, línea o recuadro
    $$("[data-n]", cuerpo).forEach((b) => {
        b.onclick = () => { armado = b.dataset.n === "icono" ? { que: "icono", k: b.dataset.k, nombre: b.title } : { que: b.dataset.n, nombre: b.textContent.trim().replace(/^[—▭]/, "") }; sel = null; pintar(); };
    });
    // ---- repetir
    const iF = /** @type {ControlFormulario} */ $("[data-r=filas]", cuerpo), iC = /** @type {ControlFormulario} */ $("[data-r=cols]", cuerpo), iDy = /** @type {ControlFormulario} */ $("[data-r=dy]", cuerpo), iDx = /** @type {ControlFormulario} */ $("[data-r=dx]", cuerpo);
    // filas y columnas: n/dx = columnas (de izquierda a derecha); n2/dy2 = filas (de arriba abajo)
    const leerRep = () => {
        const r = p.rep;
        // lo de antes de una sola dirección (n con dy) se ve como filas
        if ((r.n || 1) > 1 && (r.dy || 0) > 0 && !(r.dx > 0)) {
            r.n2 = r.n;
            r.dy2 = r.dy;
            r.n = 1;
            r.dy = 0;
        }
        iF.value = r.n2 || 1;
        iC.value = r.n || 1;
        iDy.value = r.dy2 || 0;
        iDx.value = r.dx || 0;
        iDy.disabled = Number(iF.value) < 2;
        iDx.disabled = Number(iC.value) < 2;
    };
    const ponerRep = () => {
        const f = Math.max(1, Math.min(40, Number(iF.value) || 1)), c = Math.max(1, Math.min(6, Number(iC.value) || 1));
        let dy = Number(iDy.value) || 0, dx = Number(iDx.value) || 0;
        if (f > 1 && !dy) {
            dy = r4(Math.min(0.6, 0.9 / f));
            iDy.value = String(dy);
        }
        if (c > 1 && !dx) {
            dx = r4(Math.min(0.6, 0.95 / c));
            iDx.value = String(dx);
        }
        p.rep = { n: c, dx: c > 1 ? dx : 0, dy: 0, n2: f, dx2: 0, dy2: f > 1 ? dy : 0 };
        iDy.disabled = f < 2;
        iDx.disabled = c < 2;
        pintar();
    };
    leerRep();
    [iF, iC, iDy, iDx].forEach((i) => { i.oninput = ponerRep; });
    return new Promise((ok) => {
        let hecho = null;
        const d = dialogo({ titulo: t("Plantilla: {x}", { x: nombreTipo(tipo) }), cuerpo, clase: "dialogo-plantilla",
            alCerrar: () => { document.removeEventListener("keydown", teclas); ok(hecho); },
            pie: [
                { texto: t("Ver cómo queda"), icono: "ojo", accion: () => verComoQueda(tipo, p, datos) },
                { texto: t("Cancelar"), valor: null },
                { texto: t("Guardar"), clase: "acento", icono: "hecho", accion: async () => {
                        const faltan = T.campos.filter((c) => !c.opcional && !p.els.some((e) => e.que === "campo" && e.k === c.k));
                        if (!p.els.some((e) => e.que === "campo")) {
                            mensaje(t("Guardar"), t("Aún no has puesto ningún dato en la hoja."));
                            return;
                        }
                        if (faltan.length && !(await confirmar(t("Guardar"), t("No has puesto {n} datos (por ejemplo: {x}). No saldrán en el PDF. ¿La guardo así?", { n: faltan.length, x: faltan.slice(0, 3).map((c) => t(c.t)).join(", ") }), { si: t("Guardar") })))
                            return;
                        hecho = p;
                        d.cerrar(p);
                    } },
            ] });
        // el Escape general cierra el diálogo: aquí se pregunta antes si hay cambios (se deja como está)
        requestAnimationFrame(() => { hoja.style.setProperty("--k", String(escala())); pintar(); });
    });
}
/** Genera el PDF con datos (los de verdad si los hay; si no, de ejemplo) y lo enseña. */
async function verComoQueda(tipo, p, datos) {
    const fin = cargando(t("Preparando…"));
    try {
        let d = null;
        try {
            d = datos ? await datos() : null;
        }
        catch {
            d = null;
        }
        if (!d || !d.bloques || !d.bloques.length)
            d = P.datosEjemplo(tipo, p);
        const bytes = await P.generar(tipo, d, p);
        const { verPdf } = await import("../reunion/hojitas.js");
        verPdf(bytes, `${t(P.TIPOS[tipo].titulo)}.pdf`, t("Así queda"));
    }
    finally {
        fin();
    }
}

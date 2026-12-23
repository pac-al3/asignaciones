// Importación, edición y exportación del registro S-13.
import { refrescar } from "../app.js";
import * as L from "../comun/logica.js";
import { $, $$, cargando, compartir, descargar, dialogo, el, elegirArchivo, esTactil, esc, ico, leerBytes, mensaje, toast } from "../comun/ui.js";
import * as S from "../datos/store.js";
import { idiomaActual, t } from "../idiomas/i18n.js";
import { verPdf } from "../reunion/hojitas.js";
import { aplicarS13, compararS13 } from "./s13-cambios.js";
import * as Atras from "./terr-deshacer.js";
import * as T from "./terr.js";
import { D, cfg, guardar, hecho, hermanoDe, opcionesHermanos } from "./territorios-base.js";
// ---------------------------------------------------------------- importar el S-13 de Word (o una lista en CSV)
const TIPO_WORD = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TIPOS_CSV = ".csv,.tsv,.txt,.dsv,text/csv,text/tab-separated-values,text/plain";
const esCsv = (a) => /\.(csv|tsv|txt|dsv)$/i.test(a.name) || /^text\//.test(a.type || "");
export async function importarS13() {
    const a = await elegirArchivo(TIPO_WORD + "," + TIPOS_CSV);
    if (!a)
        return;
    if (esCsv(a))
        return importarCsv(a);
    await abrirS13Word(a);
}
/** «Actualizar el S-13»: se elige el Word del Drive y se revisa lo que ha cambiado. */
async function actualizarS13() {
    const a = await elegirArchivo(TIPO_WORD);
    if (a)
        await abrirS13Word(a);
}
async function abrirS13Word(a) {
    if (!/\.docx$/i.test(a.name)) {
        mensaje(t("Importar el S-13"), t("Necesito el S-13 en Word (.docx). En el Drive: abre el documento y toca Archivo › Descargar › Microsoft Word."));
        return;
    }
    const fin = cargando(t("Leyendo el S-13…"));
    try {
        const leido = await T.leerS13Docx(await leerBytes(a));
        if (!leido.lista.length) {
            mensaje(t("Importar el S-13"), t("No he encontrado territorios en ese documento. ¿Es el S-13?"));
            return;
        }
        // con territorios ya puestos, primero se enseña lo que cambia
        if (D().lista.length) {
            revisarS13(leido);
            return;
        }
        Atras.antes(t("importar el S-13"));
        const nuevos = T.juntarS13(D(), leido);
        D().s13_fecha = L.hoyIso();
        guardar();
        const desconocidos = [...new Set(leido.registros.map((r) => r.hermano).filter((n) => n && !T.esPrestado(n) && !hermanoDe(n)))];
        await mensaje(t("S-13 importado"), t("{t} territorios ({n} nuevos) y {r} entregas.", { t: leido.lista.length, n: D().lista.length, r: nuevos })
            + (desconocidos.length ? "\n\n" + t("Estos nombres no están en Hermanos (se quedan tal cual): {l}", { l: desconocidos.slice(0, 12).join(", ") + (desconocidos.length > 12 ? "…" : "") }) : ""));
        refrescar();
    }
    catch (e) {
        S.registrarError(e, "importar S-13");
        mensaje(t("Importar el S-13"), t("No he podido leer ese documento."));
    }
    finally {
        fin();
    }
}
// ---------------------------------------------------------------- 1.0.140: revisar lo que ha cambiado antes de guardarlo
const GRUPOS_CAMBIO = [["territorios", "Territorios que no tenías"], ["nuevo", "Nuevo en el Drive"],
    ["devuelto", "Devuelto"], ["corregido", "Corregido en el Drive"], ["ultima", "Última fecha en que se completó"]];
const quienEs = (n) => n || t("Sin nombre");
function entregaTxt(r) {
    if (!r.asignado)
        return t("Sin fecha de entrega");
    return t("Entregado el {f}", { f: T.fechaS13(r.asignado) }) + (r.completado ? " · " + t("Completado el {f}", { f: T.fechaS13(r.completado) }) : "");
}
/** De un cambio: el número, a quién y qué cambia (en HTML). */
function lineaCambio(c) {
    if (c.tipo === "territorios")
        return ["", c.numeros.map(T.numTxt).join(", "), ""];
    const n = T.numTxt(c.numero);
    if (c.tipo === "ultima")
        return [n, T.fechaS13(c.fecha), ""];
    const r = c.registro;
    if (c.tipo === "nuevo") {
        const raro = r.hermano && !T.esPrestado(r.hermano) && !hermanoDe(r.hermano);
        return [n, quienEs(r.hermano), esc(entregaTxt(r)) + (raro ? "<br>" + esc(t("Este nombre no está en Hermanos.")) : "")];
    }
    if (c.tipo === "devuelto")
        return [n, quienEs(r.hermano), esc(t("Completado el {f}", { f: T.fechaS13(c.datos.completado) }))];
    const cambio = (titulo, antes, ahora) => `${esc(titulo)}: ${antes ? `<s>${esc(antes)}</s> → ` : ""}${esc(ahora)}`;
    const partes = [];
    if (c.datos.hermano)
        partes.push(cambio(t("Nombre"), r.hermano, c.datos.hermano));
    if (c.datos.asignado)
        partes.push(cambio(t("Se asignó"), T.fechaS13(r.asignado), T.fechaS13(c.datos.asignado)));
    if (c.datos.completado)
        partes.push(cambio(t("Se completó"), T.fechaS13(r.completado), T.fechaS13(c.datos.completado)));
    return [n, quienEs(c.datos.hermano || r.hermano), partes.join("<br>")];
}
function revisarS13(leido) {
    const { cambios, solo } = compararS13(D(), leido);
    const anotarFecha = () => { D().s13_fecha = L.hoyIso(); guardar(); };
    if (!cambios.length && !solo.length) {
        anotarFecha();
        mensaje(t("Actualizar el S-13"), t("No hay nada que cambiar: Atril ya está igual que ese S-13."));
        return;
    }
    const cuerpo = el(`<div class="s13-cambios"><p class="suave">${esc(cambios.length ? t("Esto es lo distinto entre el S-13 que has subido y Atril. Quita la marca de lo que no quieras cambiar.")
        : t("El S-13 que has subido no trae nada nuevo."))}</p></div>`);
    const grupo = (titulo) => {
        cuerpo.appendChild(el(`<h3>${esc(titulo)}</h3>`));
        return cuerpo.appendChild(el(`<ul></ul>`));
    };
    const linea = (n, quien, que) => `${n ? `<span class="s13-n">${n}</span>` : ""}<span class="esp"><b>${esc(quien)}</b>${que ? `<span class="suave peq">${que}</span>` : ""}</span>`;
    for (const [tipo, titulo] of GRUPOS_CAMBIO) {
        const suyos = cambios.map((c, i) => ({ c, i })).filter((x) => x.c.tipo === tipo);
        if (!suyos.length)
            continue;
        const ul = grupo(t(titulo));
        for (const { c, i } of suyos) {
            // una entrega sin nombre o sin fecha en el Word no se marca sola
            const completa = c.tipo !== "nuevo" || (c.registro.hermano && c.registro.asignado);
            ul.appendChild(el(`<li><label><input type="checkbox" data-i="${i}" ${completa ? "checked" : ""}>${linea(...lineaCambio(c))}</label></li>`));
        }
    }
    if (solo.length) {
        const ul = grupo(t("Solo está en Atril"));
        for (const { registro: r, sinDevolver, loTiene } of solo) {
            const que = sinDevolver ? t("Completado el {f}. En el Drive sigue sin devolver.", { f: T.fechaS13(r.completado) })
                : entregaTxt(r) + ". " + (loTiene ? t("En el Drive lo tiene {h}: revísalo.", { h: loTiene }) : t("Se queda como está."));
            ul.appendChild(el(`<li><div>${linea(T.numTxt(r.numero), quienEs(r.hermano), esc(que))}</div></li>`));
        }
    }
    if (!cambios.length) {
        anotarFecha();
        dialogo({ titulo: t("Cambios en el S-13"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento" }] });
        return;
    }
    const elegidos = () => $$("input:checked", cuerpo).map((x) => cambios[Number(x.dataset.i)]);
    const d = dialogo({ titulo: t("Cambios en el S-13"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: () => {
                    const los = elegidos();
                    Atras.antes(t("actualizar el S-13"));
                    aplicarS13(D(), los);
                    anotarFecha();
                    d.cerrar();
                    refrescar();
                    hecho(los.length === 1 ? t("S-13 actualizado: 1 cambio.") : t("S-13 actualizado: {n} cambios.", { n: los.length }));
                } }] });
    const boton = $(".acento", d.pie);
    const contar = () => {
        const n = elegidos().length;
        boton.disabled = !n;
        boton.textContent = n === 1 ? t("Guardar 1 cambio") : n ? t("Guardar los {n} cambios", { n }) : t("Guardar");
    };
    cuerpo.addEventListener("change", contar);
    contar();
}
/** Una lista de territorios en CSV (de Excel, Google Sheets, Hourglass…): añade los que faltan y completa los demás. */
export async function importarCsv(archivo = null) {
    const a = archivo instanceof Blob ? archivo : await elegirArchivo(TIPOS_CSV);
    if (!a)
        return;
    if (!esCsv(a)) {
        mensaje(t("Importar una lista (CSV)"), t("Necesito un archivo .csv. En Excel o Google Sheets: Archivo › Guardar como (o Descargar) › CSV."));
        return;
    }
    try {
        const leido = T.leerCsvTerritorios(T.textoDeBytes(await leerBytes(a)));
        if (!leido.lista.length) {
            mensaje(t("Importar una lista (CSV)"), t("No he encontrado territorios en ese archivo. La primera columna (o la que se llame «Número») tiene que llevar el número de cada territorio."));
            return;
        }
        Atras.antes(t("importar la lista de territorios"));
        const r = T.juntarLista(D(), leido);
        guardar();
        refrescar();
        const partes = [t("{t} territorios en el archivo: {n} nuevos y {c} actualizados.", { t: leido.lista.length, n: r.nuevos, c: r.cambiados })];
        if (r.entregas)
            partes.push(t("También {r} entregas para el S-13.", { r: r.entregas }));
        if (leido.sinNumero)
            partes.push(t("{n} filas sin número se han saltado.", { n: leido.sinNumero }));
        await mensaje(t("Lista importada"), partes.join("\n\n"));
    }
    catch (e) {
        S.registrarError(e, "importar CSV de territorios");
        mensaje(t("Importar una lista (CSV)"), t("No he podido leer ese archivo."));
    }
}
// ---------------------------------------------------------------- S-13 en PDF y en Word
const nombreS13 = (anio, ext) => `S-13 ${T.textoAnio(anio)}.${ext}`;
/** Los años de servicio con entregas apuntadas (y el actual). */
export function aniosS13() {
    const anios = new Set([T.anioServicio(L.hoyIso())]);
    for (const r of D().registros)
        if (r.asignado)
            anios.add(T.anioServicio(r.asignado));
    return anios;
}
/** El S-13 de un año en PDF, con la plantilla propia si la hay. */
export async function pdfS13(anio) {
    const nombre = nombreS13(anio, "pdf");
    const PDF = await import("../comun/pdfs.js"), P = await import("../comun/plantillas.js");
    const filas = T.filasS13(D(), anio);
    const bytes = P.propia("territorios")
        ? await P.generar("territorios", {
            hoja: { anio: T.textoAnio(anio), cong: cfg().congregacion || "" },
            bloques: filas.map((f) => Object.assign({ numero: T.numTxt(f.numero), ultima: T.fechaS13(f.ultima) }, ...f.asigs.map((r, i) => ({ [`h${i + 1}`]: r.hermano || "", [`e${i + 1}`]: T.fechaS13(r.asignado), [`c${i + 1}`]: T.fechaS13(r.completado) })))),
        }, P.propia("territorios"), nombre.replace(/\.pdf$/, ""))
        : await PDF.generarS13(filas, anio, { fechaTxt: T.fechaS13, congregacion: cfg().congregacion || "" });
    return { bytes, nombre };
}
/** Descarga (o comparte, en el móvil) el S-13 de un año en Word. */
export async function descargarS13Word(anio) {
    const W = await import("./s13word.js");
    const bytes = W.generarS13Word(T.filasS13(D(), anio), anio, { fechaTxt: T.fechaS13, congregacion: cfg().congregacion || "" });
    const tipo = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    return esTactil() ? compartir(bytes, nombreS13(anio, "docx"), tipo) : (descargar(bytes, nombreS13(anio, "docx"), tipo), true);
}
export function abrirS13() {
    const actual = T.anioServicio(L.hoyIso());
    const anios = aniosS13();
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("El Registro de asignación de territorio con todo lo apuntado aquí. Lo puedes corregir, verlo e imprimirlo, o descargarlo en Word para subirlo al Drive."))}</p>
    <label class="campo" style="max-width:260px"><span>${esc(t("Año de servicio"))}</span><select></select></label>
    <div class="s13-act"><div class="esp"><b>${esc(t("¿Ha cambiado el S-13 del Drive?"))}</b><span class="suave peq">${esc(t("Descárgalo en Word y súbelo aquí."))}${D().s13_fecha ? " " + esc(t("Última vez: {f}.", { f: L.fechaLarga(D().s13_fecha, idiomaActual()) })) : ""}</span></div>
      <button class="btn" data-a="actualizar">${ico("subir")}<span>${esc(t("Actualizar el S-13"))}</span></button></div></div>`);
    const sel = $("select", cuerpo);
    [...anios].sort((a, b) => b - a).forEach((a) => sel.appendChild(el(`<option value="${a}" ${a === actual ? "selected" : ""}>${T.textoAnio(a)}</option>`)));
    const d = dialogo({ titulo: t("S-13"), cuerpo, pie: [
            { texto: t("Editar"), icono: "texto", accion: (d) => { d.cerrar(); editarS13(Number(sel.value)); } },
            { texto: t("Descargar en Word"), icono: "descargar", accion: async () => {
                    await descargarS13Word(Number(sel.value));
                    toast(t("S-13 descargado en Word. Ya lo puedes subir al Drive."));
                } },
            { texto: t("Ver e imprimir"), clase: "acento", icono: "pdf", accion: async (d) => {
                    const anio = Number(sel.value);
                    d.cerrar();
                    const fin = cargando(t("Preparando el S-13…"));
                    try {
                        const { bytes, nombre } = await pdfS13(anio);
                        verPdf(bytes, nombre, t("S-13 · {a}", { a: T.textoAnio(anio) }));
                    }
                    finally {
                        fin();
                    }
                } },
        ] });
    $("[data-a=actualizar]", cuerpo).onclick = () => { d.cerrar(); actualizarS13(); };
}
// ---------------------------------------------------------------- corregir el S-13 en Atril, casilla a casilla
function editarS13(anio) {
    const hoy = L.hoyIso();
    let tocado = false;
    const anotar = () => { if (!tocado) {
        tocado = true;
        Atras.antes(t("cambios en el S-13"));
    } };
    const cuerpo = el(`<div class="s13-edit">
    <div class="s13-herr"><input type="search" class="terr-busca" placeholder="${esc(t("Ir al territorio…"))}">
      <span class="suave peq">${esc(t("Escribe en cualquier casilla. Para quitar una entrega, borra su nombre y sus fechas."))}</span></div>
    <div class="s13-caja"><table class="s13-tabla"><thead>
      <tr><th rowspan="2">${esc(t("Núm."))}</th><th rowspan="2">${esc(t("Última fecha en que se completó"))}</th>${`<th colspan="2">${esc(t("Asignado a"))}</th>`.repeat(4)}</tr>
      <tr>${`<th>${esc(t("Se asignó"))}</th><th>${esc(t("Se completó"))}</th>`.repeat(4)}</tr></thead><tbody></tbody></table></div></div>`);
    const tbody = $("tbody", cuerpo), caja = $(".s13-caja", cuerpo);
    const datalist = el(`<datalist id="s13-hermanos">${opcionesHermanos()}</datalist>`);
    cuerpo.appendChild(datalist);
    /** @returns {Array<ReturnType<typeof T.filasS13>[number] & { extra?: boolean }>} */
    function filasDe(n) {
        /** @type {Array<ReturnType<typeof T.filasS13>[number] & { extra?: boolean }>} */
        const f = T.filasS13(D(), anio).filter((x) => x.numero === n);
        const ultima = f.length && f[f.length - 1];
        if (!f.length || ultima.asigs.length === 4)
            f.push({ numero: n, ultima: f.length ? "" : T.territorio(D(), n).ultima || "", asigs: [], extra: true });
        return f;
    }
    function pintarTerr(n) {
        const viejas = $$(`tr[data-n="${n}"]`, tbody);
        const frag = document.createDocumentFragment();
        filasDe(n).forEach((f, i) => {
            const x = T.territorio(D(), n);
            const arriba = el(`<table><tr data-n="${n}" class="${i ? "" : "s13-primera"} ${x.oculto ? "s13-oculto" : ""}"><td rowspan="2" class="s13-num">${T.numTxt(n)}</td>
        <td rowspan="2">${i ? "" : `<input type="date" data-k="ultima" value="${x.ultima || ""}">`}</td></tr></table>`).querySelector("tr");
            const abajo = el(`<table><tr data-n="${n}"></tr></table>`).querySelector("tr");
            for (let k = 0; k < 4; k++) {
                const r = f.asigs[k] || null;
                const id = r ? r.id : "";
                arriba.appendChild(el(`<table><tr><td colspan="2"><input data-id="${id}" data-k="hermano" list="s13-hermanos" value="${esc(r ? r.hermano : "")}"></td></tr></table>`).querySelector("td"));
                abajo.appendChild(el(`<table><tr><td><input type="date" data-id="${id}" data-k="asignado" value="${r ? r.asignado : ""}"></td></tr></table>`).querySelector("td"));
                abajo.appendChild(el(`<table><tr><td><input type="date" data-id="${id}" data-k="completado" value="${r ? r.completado || "" : ""}"></td></tr></table>`).querySelector("td"));
            }
            frag.appendChild(arriba);
            frag.appendChild(abajo);
        });
        if (viejas.length) {
            viejas[0].before(frag);
            viejas.forEach((v) => v.remove());
        }
        else
            tbody.appendChild(frag);
    }
    const nums = [...D().lista].sort((a, b) => a.numero - b.numero).map((x) => x.numero);
    nums.forEach(pintarTerr);
    tbody.addEventListener("change", (e) => {
        const i = /** @type {HTMLElement} */ e.target.closest("input");
        if (!i)
            return;
        const n = Number(i.closest("tr").dataset.n), k = i.dataset.k;
        anotar();
        if (k === "ultima") {
            T.territorio(D(), n).ultima = i.value;
            guardar();
            return;
        }
        const id = i.dataset.id;
        let r = id ? D().registros.find((y) => y.id === id) : null;
        const v = k === "hermano" ? L.capitalizar(i.value.trim()) : i.value;
        if (!r) {
            if (!v)
                return;
            // una casilla vacía: es una entrega nueva
            r = T.entregar(D(), n, k === "hermano" ? v : "", k === "asignado" ? v : k === "completado" ? v : hoy);
            if (k === "completado")
                r.completado = v;
        }
        else
            r[k] = v;
        if (!r.hermano && !r.asignado && !r.completado)
            D().registros = D().registros.filter((y) => y !== r);
        else if (!r.asignado)
            r.asignado = r.completado || hoy;
        if (r.completado && r.asignado && r.completado < r.asignado)
            toast(t("Ojo: la fecha en que se completó es anterior a la de entrega."));
        guardar();
        const y = caja.scrollTop;
        pintarTerr(n);
        caja.scrollTop = y;
    });
    $(".terr-busca", cuerpo).oninput = (e) => {
        const n = Number(/** @type {ControlFormulario} */ e.target.value.replace(/\D/g, ""));
        const tr = n && $(`tr.s13-primera[data-n="${n}"]`, tbody);
        if (tr)
            caja.scrollTop = tr.offsetTop - $("thead", cuerpo).offsetHeight;
    };
    dialogo({ titulo: t("Editar el S-13 · {a}", { a: T.textoAnio(anio) }), cuerpo, ancho: true, clase: "dlg-s13", pie: [{ texto: t("Listo"), clase: "acento" }],
        alCerrar: () => { refrescar(); if (tocado)
            hecho(t("S-13 corregido.")); } });
}

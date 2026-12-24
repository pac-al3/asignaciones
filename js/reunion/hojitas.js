// Hojitas: las asignaciones de estudiantes del mes, sus hojitas S-89 y los mensajes de WhatsApp.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as PDF from "../comun/pdfs.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { pantallaInicio } from "../comun/ui.js";
import { avisoPlantilla } from "../comun/editor-plantilla.js";
import { el, esc, ico, $, dialogo, toast, elegirArchivo, leerBytes, descargar, compartir, cargando, b64, mensaje, imprimirPdf, esTactil, esMovil, menuOpciones } from "../comun/ui.js";
import { elegirPersona, pestanasSustituciones } from "./reunion.js";
import { conLateral, repartirOpciones } from "../comun/lateral.js";
import { conComprobacion } from "../comun/comprobar.js";
import { cambio, refrescar } from "../app.js";
import { importarHecho } from "./hecho.js";
import { entrarEn, navReunion, pestanasReunion, ponerReunion } from "./semana-movil.js";
import { abrirRecordatorios, recordatoriosPendientes } from "./recordatorios.js";
const estado = { a: null, m: null };
const dia = () => Number(S.datos.cfg.dia_reunion ?? 2);
function mesElegido() {
    const meses = S.meses();
    if (!meses.length)
        return null;
    if (estado.a === null || !S.programa(estado.a, estado.m)) {
        const hoy = L.partes(L.hoyIso());
        [estado.a, estado.m] = meses.find(([a, m]) => a > hoy.a || (a === hoy.a && m >= hoy.m)) || meses[meses.length - 1];
    }
    return S.programa(estado.a, estado.m);
}
export function normalizarTelefono(tel) {
    let c = String(tel || "").replace(/\D/g, "");
    if (String(tel || "").trim().startsWith("00"))
        c = c.slice(2);
    if (c.length === 9)
        c = "34" + c;
    return c;
}
function enlaceWhatsapp(nombre, texto) {
    const h = L.buscarHermano(S.datos.hermanos, nombre);
    const num = h && h.telefono ? normalizarTelefono(h.telefono) : "";
    return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`;
}
function mensajeSemanal(a, idioma) {
    const d = L.partes(L.diaReunion(a.fecha, a.visita, dia()));
    const pila = a.estudiante.split(" ")[0];
    const largo = L.tipoTxt(a.tipo, 1, idioma);
    const diaTxt = L.nombreDia(a.visita, idioma, dia());
    const con = L.TIPOS[a.tipo][2] && a.ayudante;
    if (idioma === "va") {
        return `Bones, ${pila}, et recorde que la setmana que ve, el ${diaTxt} ${d.d} ${L.deMes(d.m, "va")}, tens ${largo} (n.º ${a.parte})` +
            (con ? ` amb ${a.ayudante}` : "") + ` a la sala ${a.sala === "P" ? "principal" : "auxiliar"}. Una salutació!`;
    }
    return `Buenas, ${pila}, te recuerdo que la semana que viene, el ${diaTxt} ${d.d} de ${L.MESES[d.m - 1]}, tienes ${largo} (n.º ${a.parte})` +
        (con ? ` con ${a.ayudante}` : "") + ` en la sala ${a.sala === "P" ? "principal" : "auxiliar"}. ¡Un saludo!`;
}
function mensajeMensual(a, idioma) {
    const m = L.partes(a.fecha).m;
    return idioma === "va" ? `Bones, ací tens la teua assignació per a ${L.mesTxt(m, "va")}.` : `Buenas, aquí tienes tu asignación para ${L.MESES[m - 1]}.`;
}
// La S-89 viene incluida (castellano y valenciano). Si alguien añade la suya en Ajustes, se usa esa.
const INCLUIDA = { es: "plantillas/S-89-S.pdf", va: "plantillas/S-89-VLC.pdf" };
const cacheIncluida = {};
async function plantilla(idioma) {
    const f = S.datos.archivos[`plantilla_${idioma}`];
    if (f)
        return b64.a(f.b64);
    const ruta = INCLUIDA[idioma] || INCLUIDA.es;
    if (!cacheIncluida[ruta])
        cacheIncluida[ruta] = new Uint8Array(await (await fetch(ruta)).arrayBuffer());
    return cacheIncluida[ruta];
}
export async function anadirPlantilla(idioma) {
    const f = await elegirArchivo("application/pdf,.pdf");
    if (!f)
        return false;
    const bytes = await leerBytes(f);
    try {
        const lib = await PDF.pdflib();
        const doc = await lib.PDFDocument.load(bytes);
        const campos = doc.getForm().getFields().map((x) => x.getName());
        if (!campos.includes("900_1_Text_SanSerif"))
            throw new Error("no es la S-89");
    }
    catch {
        mensaje(t("Plantilla de las hojitas"), t("Ese PDF no parece la hojita S-89 rellenable (la de 4 hojitas por página)."));
        return false;
    }
    S.datos.archivos[`plantilla_${idioma}`] = { nombre: f.name, b64: b64.de(bytes) };
    S.guardar("archivos");
    toast(t("Plantilla guardada."));
    return true;
}
async function anadirHecho() {
    const meses = await importarHecho();
    if (!meses.length)
        return;
    [estado.a, estado.m] = meses[0];
    const semanas = S.programa(estado.a, estado.m)?.semanas || [], primera = semanas.find((s) => L.masDias(s.fecha, 4) >= L.hoyIso()) || semanas[0];
    if (primera)
        ponerReunion(primera.fecha, "entre");
    refrescar();
    toast(t("Listo: ya puedes sacar las hojitas de {m}.", { m: meses.map(([a, m]) => `${L.mesTxt(m, idiomaActual())} ${a}`).join(", ") }), { ms: 6000 });
}
// ---------------------------------------------------------------- hojitas ya mandadas (check)
const claveHojita = (a) => `${a.fecha}|${a.sala}|${a.parte}|${L.clave(a.estudiante)}`;
const hechas = () => (S.datos.cfg.hojitas_hechas ||= {});
export const hojitaHecha = (a) => !!hechas()[claveHojita(a)];
export function marcarHojita(a, si = true) {
    if (si)
        hechas()[claveHojita(a)] = L.hoyIso();
    else
        delete hechas()[claveHojita(a)];
    // lo antiguo se olvida
    const lim = L.masDias(L.hoyIso(), -120);
    for (const k of Object.keys(hechas()))
        if (k.slice(0, 10) < lim)
            delete hechas()[k];
    S.guardar("cfg");
}
function barraDeshacer(titulo) {
    const b = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(titulo)}</h1></div><div class="esp"></div>
    ${S.puedeDeshacer() ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}</div>`);
    if ($("[data-a=deshacer]", b))
        $("[data-a=deshacer]", b).onclick = deshacerHojitas;
    return b;
}
function deshacerHojitas() {
    if (S.deshacer()) {
        refrescar();
        toast(t("Hecho: está como antes."));
    }
}
/** Lo que se puede hacer en Hojitas, con lo que toca ahora lo primero. */
function opcionesHojitas(p, asigs, idioma) {
    const O = {
        recordar: { a: "recordar", icono: "whatsapp", color: "#2c7a4b", titulo: t("Recordatorios"), texto: t("Los mensajes para los de la semana que viene."), fn: () => abrirRecordatorios() },
        todas: { a: "todas", icono: "imprimir", color: "#2c5aa0", titulo: t("Imprimir o PDF"), texto: t("Eliges qué hojitas imprimir."), fn: () => elegirParaImprimir(p, asigs, idioma) },
        sustituciones: { a: "sustituciones", icono: "persona", color: "#8b2824", titulo: t("Alguien no puede"), texto: t("Eliges quién es y te propongo a otro."), fn: () => { location.hash = "#hojitas/sustituciones"; } },
        hecho: { a: "hecho", icono: "subir", color: "#2c5aa0", titulo: t("Añadir programa"), texto: t("El PDF del mes con los nombres puestos"), fn: anadirHecho },
        plantilla: { a: "plantilla", icono: "pdf", color: "#8a5a2b", titulo: t("Plantilla del PDF"), texto: t("La de ejemplo o la vuestra."), fn: () => import("../comun/editor-plantilla.js").then((E) => E.elegirPlantilla("hojitas")) },
    };
    if (esMovil() && S.puedeDeshacer())
        O.deshacer = { a: "deshacer", icono: "deshacer", color: "#0f766e", titulo: t("Deshacer el último cambio"), fn: deshacerHojitas };
    if (!asigs.length) {
        delete O.todas;
        return repartirOpciones(O, { titulo: t("Faltan los estudiantes"), texto: t("Añade el programa con los nombres o ponlos en «Reunión»."), opcion: O.hecho }, ["recordar"]);
    }
    const hoy = L.hoyIso();
    const porMandar = asigs.filter((a) => !hojitaHecha(a) && L.diaReunion(a.fecha, a.visita, dia()) >= hoy).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    const n = porMandar.length, a = porMandar[0], rec = recordatoriosPendientes();
    const ahora = n ? { titulo: n === 1 ? t("Falta 1 hojita por mandar") : t("Faltan {n} hojitas por mandar", { n }), texto: t("La siguiente es la de {n}.", { n: a.estudiante }),
        opcion: { a: "mandar-siguiente", icono: "hojitas", color: "#2c7a4b", titulo: t("Mandar la siguiente"), fn: () => mandarHojita(a, asigs.filter((x) => x.fecha === a.fecha), idioma, p) } }
        : rec ? { titulo: t("Faltan los recordatorios"), texto: t("{n} pendientes para la semana que viene", { n: rec }), opcion: { ...O.recordar, titulo: t("Mandar los recordatorios") } } : null;
    return repartirOpciones(O, ahora, ["recordar", "todas", "sustituciones", "deshacer"]);
}
export function paginaHojitas(cont, sub = "") {
    if (sub === "sustituciones") {
        cont.appendChild(barraDeshacer(esMovil() ? t("Alguien no puede") : t("Sustituciones")));
        if (!esMovil())
            cont.appendChild(pestanasSustituciones("hojitas", true));
        import("./sustituciones.js").then((M) => M.paginaSustituciones(cont));
        return;
    }
    // 1.0.186: en el teléfono, las de una sola reunión: la que se abrió en la agenda
    const una = esMovil() ? entrarEn("entre") : "";
    const cab = (b) => cont.append(b, ...(una ? [navReunion(), pestanasReunion("hojitas")] : [pestanasSustituciones("hojitas", false)]));
    if (una)
        [estado.a, estado.m] = L.mesDeSemana(una);
    const p = una ? S.programa(estado.a, estado.m) : mesElegido();
    if (!p) {
        cab(barraDeshacer(t("Hojitas")));
        const av = avisoPlantilla("hojitas");
        if (av)
            cont.appendChild(av);
        cont.appendChild(pantallaInicio({ icono: "hojitas", color: "#2c7a4b", titulo: t("Prepara las hojitas"),
            texto: t("Añade el PDF del programa con los nombres puestos y salen las hojitas de cada uno, listas para mandar."),
            boton: t("Preparar"), fn: anadirHecho,
            pasos: [t("Añade el programa"), t("Manda cada hojita"), t("Márcala con ✓"), t("Recordatorios")] }));
        return;
    }
    const idioma = p.idioma || "es";
    const asigs = L.aAsignaciones(p, idioma).filter((a) => !una || a.fecha === una);
    const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Hojitas"))}</h1></div>
    <select style="width:auto;min-width:150px"></select><div class="esp"></div>
    ${S.puedeDeshacer() ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}
</div>`);
    const sel = $("select", barra);
    for (const [a, m] of S.meses())
        sel.appendChild(el(`<option value="${a}-${m}" ${a === estado.a && m === estado.m ? "selected" : ""}>${esc(L.may(L.mesTxt(m, idiomaActual())))} ${a}</option>`));
    sel.onchange = () => { [estado.a, estado.m] = sel.value.split("-").map(Number); refrescar(); };
    if ($("[data-a=deshacer]", barra))
        $("[data-a=deshacer]", barra).onclick = deshacerHojitas;
    if (una)
        sel.remove();
    cab(barra);
    cont = conLateral(cont, opcionesHojitas(p, asigs, idioma), { ayuda: t("Toca «Hojita» en una persona para mandársela."), ayudaMas: t("Añadir un programa, plantilla…") });
    if (!asigs.length) {
        cont.appendChild(el(`<div class="carta vacio"><h2>${esc(t("Aún no hay estudiantes puestos"))}</h2>
      <p>${esc(t("Pon los nombres de la Lectura y de «Seamos mejores maestros» en «Reunión» y aparecerán aquí."))}</p></div>`));
        return;
    }
    const hoy = L.hoyIso();
    const fechas = [...new Set(asigs.map((a) => a.fecha))].sort();
    const pendientesTot = asigs.filter((a) => !hojitaHecha(a) && L.diaReunion(a.fecha, a.visita, dia()) >= hoy).length;
    const proxTot = asigs.filter((a) => L.diaReunion(a.fecha, a.visita, dia()) >= hoy).length;
    // progreso del mes
    if (proxTot && !una) {
        const hechasN = proxTot - pendientesTot;
        cont.appendChild(el(`<div class="carta pad progreso-hoj"><div class="esp"><b>${esc(pendientesTot ? t("Faltan {n} hojitas por mandar", { n: pendientesTot }) : t("¡Todas las hojitas mandadas!"))}</b>
      <div class="barra-prog"><span style="width:${Math.round((hechasN / proxTot) * 100)}%"></span></div></div><span class="prog-num">${hechasN}/${proxTot}</span></div>`));
    }
    const zona = el(`<div class="semanas-hojitas"></div>`);
    const pasadas = el(`<details class="hoj-pasadas"><summary>${esc(t("Semanas que ya pasaron"))}</summary></details>`);
    let nPasadas = 0;
    for (const f of fechas) {
        const delaSemana = asigs.filter((a) => a.fecha === f);
        const visita = delaSemana[0].visita;
        const pasada = L.diaReunion(f, visita, dia()) < hoy;
        const faltan = delaSemana.filter((a) => !hojitaHecha(a));
        const caja = el(`<div class="carta semana ${pasada ? "pasada" : ""}"><h3>${esc(L.textoDia(f, visita, { idioma: idiomaActual(), mayuscula: true, diaNormal: dia() }))}
      ${!pasada ? (faltan.length ? `<span class="chip-mini">${esc(t("faltan {n}", { n: faltan.length }))}</span>` : `<span class="chip-ok">${ico("check")}${esc(t("Mandadas"))}</span>`) : ""}
      <span class="esp"></span><button class="btn peq" data-a="imp-semana" title="${esc(t("Elige qué hojitas de esta semana imprimir"))}">${ico("imprimir")}<span>${esc(t("Imprimir"))}</span></button></h3></div>`);
        $("[data-a=imp-semana]", caja).onclick = () => elegirParaImprimir(p, asigs, idioma, f);
        const fila = (a) => {
            const hecha = hojitaHecha(a);
            const r = el(`<div class="asig ${hecha ? "hecha" : ""}">
        <div class="esp"><div><b>${esc(a.estudiante)}</b>${a.ayudante ? ` <span class="suave">${esc(t("con"))} ${esc(a.ayudante)}</span>` : ""}</div>
          <div class="sala">${a.parte}. ${esc(a.intervencion)} · ${esc(a.sala === "P" ? t("Sala principal") : t("Sala auxiliar"))}</div></div>
        <div class="acciones">
          <button class="marcar-hoj" role="checkbox" aria-checked="${hecha}" title="${esc(hecha ? t("Mandada. Toca para quitar la marca") : t("Marcar como mandada"))}"><span class="check-hoj">${ico("check")}</span><span>${esc(t("Mandada"))}</span></button>
          <button class="btn peq ${hecha ? "" : "acento"}" data-a="hojita">${ico("hojitas")}<span>${esc(t("Hojita"))}</span></button></div></div>`);
            $(".marcar-hoj", r).onclick = () => { marcarHojita(a, !hecha); refrescar(); };
            $("[data-a=hojita]", r).onclick = () => mandarHojita(a, delaSemana, idioma, p);
            return r;
        };
        for (const a of faltan)
            caja.appendChild(fila(a));
        const hechasS = delaSemana.filter((a) => hojitaHecha(a));
        if (hechasS.length && !pasada && faltan.length) {
            const det = el(`<details class="hoj-hechas"><summary>${esc(t("Ya mandadas ({n})", { n: hechasS.length }))}</summary></details>`);
            for (const a of hechasS)
                det.appendChild(fila(a));
            caja.appendChild(det);
        }
        else
            for (const a of hechasS)
                caja.appendChild(fila(a));
        if (pasada && !una) {
            pasadas.appendChild(caja);
            nPasadas++;
        }
        else
            zona.appendChild(caja);
    }
    cont.appendChild(zona);
    if (nPasadas) {
        $("summary", pasadas).textContent = t("Semanas que ya pasaron ({n})", { n: nPasadas });
        cont.appendChild(pasadas);
    }
}
/** Los datos de una hojita para una plantilla propia (1.0.69). */
function datosHojita(a, idioma) {
    return { nombre: a.estudiante || "", ayudante: a.ayudante || "",
        fecha: L.fechaLarga(L.diaReunion(a.fecha, a.visita, dia()), idioma), parte: a.intervencion || "",
        sala_p: a.sala === "P" ? "X" : "", sala_a: a.sala === "A" ? "X" : "", sala: a.sala === "A" ? t("Sala auxiliar") : t("Sala principal") };
}
async function pdfDeHoja(hoja, idioma) {
    const P = await import("../comun/plantillas.js");
    if (P.propia("hojitas"))
        return await P.generar("hojitas", { hoja: {}, bloques: hoja.grupo.map((a) => datosHojita(a, idioma)) }, P.propia("hojitas"), t("Hojitas"));
    const pl = await plantilla(idioma);
    return await PDF.rellenarHojita(pl, hoja.grupo, idioma, dia());
}
function faltaPlantilla() {
    return false;
}
/** Elegir qué hojitas imprimir: sueltas, semanas enteras o todo el mes menos lo que quites. */
function elegirParaImprimir(p, asigs, idioma, soloSemana = null) {
    if (faltaPlantilla())
        return;
    const id = idiomaActual();
    const clave = (a) => `${a.fecha}|${a.sala}|${a.parte}`;
    const sel = new Set(asigs.filter((a) => !soloSemana || a.fecha === soloSemana).map(clave));
    const fechas = [...new Set(asigs.map((a) => a.fecha))].sort();
    const cuerpo = el(`<div class="elegir-imp"><div class="ei-barra"><span class="ei-cuenta"></span><span class="esp"></span>
    <button class="btn peq enlace" data-a="todo">${esc(t("Todas"))}</button><button class="btn peq enlace" data-a="nada">${esc(t("Ninguna"))}</button></div>
    <div class="ei-lista"></div></div>`);
    const lista = $(".ei-lista", cuerpo);
    let d;
    const pintar = () => {
        lista.innerHTML = "";
        for (const f of fechas) {
            const de = asigs.filter((a) => a.fecha === f);
            const n = de.filter((a) => sel.has(clave(a))).length;
            const sem = el(`<div class="ei-semana"><label class="ei-cab"><input type="checkbox" ${n === de.length ? "checked" : ""}>
        <b>${esc(L.textoDia(f, de[0].visita, { idioma: id, mayuscula: true, diaNormal: dia() }))}</b><span class="suave peq">${n}/${de.length}</span></label></div>`);
            const cs = $("input", sem);
            cs.indeterminate = n > 0 && n < de.length;
            cs.onchange = () => { for (const a of de)
                cs.checked ? sel.add(clave(a)) : sel.delete(clave(a)); pintar(); };
            for (const a of de) {
                const fila = el(`<label class="ei-fila"><input type="checkbox" ${sel.has(clave(a)) ? "checked" : ""}>
          <span><b>${esc(a.estudiante)}</b>${a.ayudante ? ` <span class="suave">${esc(t("con"))} ${esc(a.ayudante)}</span>` : ""}
          <span class="suave peq"> · ${a.parte}. ${esc(a.intervencion)}${a.sala === "A" ? ` · ${esc(t("Sala auxiliar"))}` : ""}</span></span></label>`);
                $("input", fila).onchange = (e) => { /** @type {HTMLInputElement} */ e.target.checked ? sel.add(clave(a)) : sel.delete(clave(a)); pintar(); };
                sem.appendChild(fila);
            }
            lista.appendChild(sem);
        }
        $(".ei-cuenta", cuerpo).textContent = t("{n} hojitas elegidas", { n: sel.size });
    };
    $("[data-a=todo]", cuerpo).onclick = () => { asigs.forEach((a) => sel.add(clave(a))); pintar(); };
    $("[data-a=nada]", cuerpo).onclick = () => { sel.clear(); pintar(); };
    pintar();
    const hacer = async (imprimir) => {
        const elegidas = asigs.filter((a) => sel.has(clave(a)));
        if (!elegidas.length) {
            toast(t("Elige al menos una hojita."));
            return;
        }
        d.cerrar();
        const fin = cargando(t("Preparando las hojitas…"));
        let bytes;
        try {
            // juntas, de 4 en 4 por hoja, en el orden del mes
            const hojas = [];
            for (let i = 0; i < elegidas.length; i += 4)
                hojas.push({ grupo: elegidas.slice(i, i + 4) });
            bytes = await unir(await Promise.all(hojas.map((h) => pdfDeHoja(h, idioma))));
        }
        finally {
            fin();
        }
        if (imprimir)
            await imprimirPdf(bytes);
        else
            verPdf(bytes, `Hojitas ${L.may(L.mesTxt(p.mes, idioma))} ${p.anio}.pdf`, t("Hojitas elegidas"));
    };
    d = dialogo({ titulo: t("¿Qué hojitas imprimes?"), cuerpo, pie: [
            { texto: t("PDF"), icono: "pdf", accion: () => hacer(false) },
            { texto: t("Imprimir"), icono: "imprimir", clase: "acento", accion: () => hacer(true) },
        ] });
}
async function hojitasSemana(delaSemana, idioma, fecha, { imprimir = false } = {}) {
    if (faltaPlantilla())
        return;
    const fin = cargando(t("Preparando las hojitas…"));
    try {
        const hojas = PDF.agruparEnHojas(delaSemana);
        const bytes = await unir(await Promise.all(hojas.map((h) => pdfDeHoja(h, idioma))));
        if (imprimir) {
            fin();
            await imprimirPdf(bytes);
            return;
        }
        const d = L.partes(fecha);
        verPdf(bytes, `Hojitas ${d.d}-${d.m}-${d.a}.pdf`, t("Hojitas de esta semana"));
    }
    finally {
        fin();
    }
}
async function todasLasHojitas(p, asigs, idioma) {
    if (faltaPlantilla())
        return;
    const fin = cargando(t("Preparando las hojitas…"));
    try {
        const hojas = PDF.agruparEnHojas(asigs);
        const bytes = await unir(await Promise.all(hojas.map((h) => pdfDeHoja(h, idioma))));
        verPdf(bytes, `Hojitas ${L.may(L.mesTxt(p.mes, idioma))} ${p.anio}.pdf`, t("Todas las hojitas"));
    }
    finally {
        fin();
    }
}
/** Vista previa de las hojitas con Imprimir, Descargar y Compartir. */
export function verPdf(bytes, nombre, titulo, extra = [], comprobacion = null) {
    const cuerpo = el(`<div class="vista-pdf"><p class="suave" style="margin:0">${esc(t("Preparando la vista previa…"))}</p></div>`);
    const fuera = comprobacion ? conComprobacion(cuerpo, comprobacion) : cuerpo;
    const movil = esTactil();
    const pie = [
        ...extra,
        { texto: movil ? t("Compartir") : t("Descargar"), icono: movil ? "compartir" : "descargar", accion: () => (movil ? compartir(bytes, nombre) : descargar(bytes, nombre)) },
        { texto: t("Imprimir"), icono: "imprimir", clase: "acento", accion: () => imprimirPdf(bytes) },
    ];
    dialogo({ titulo, cuerpo: fuera, ancho: true, pie, clase: comprobacion ? "dialogo-ancho-pdf" : "" });
    setTimeout(async () => {
        try {
            const lienzos = await PDF.renderizar(bytes, Math.min(1400, cuerpo.clientWidth * (window.devicePixelRatio || 1)));
            cuerpo.innerHTML = "";
            lienzos.forEach((c) => cuerpo.appendChild(c));
        }
        catch (e) {
            cuerpo.innerHTML = `<p class="suave">${esc(t("No he podido preparar la vista previa."))}</p>`;
            throw e;
        }
    }, 30);
}
async function unir(lista) {
    const lib = await PDF.pdflib();
    const doc = await lib.PDFDocument.create();
    for (const b of lista) {
        const otro = await lib.PDFDocument.load(b);
        try {
            otro.getForm().flatten();
        }
        catch { }
        const pags = await doc.copyPages(otro, otro.getPageIndices());
        pags.forEach((x) => doc.addPage(x));
    }
    return await doc.save();
}
/** Cambiar al estudiante o al ayudante de una parte (si no puede hacerla). */
async function cambiarPersona(p, a) {
    const r = a.ref;
    if (!r)
        return;
    let cual = "est";
    if (a.ayudante || r.rol === "demostracion") {
        cual = await menuOpciones(t("¿A quién cambias?"), [
            { valor: "est", icono: "persona", color: "#2c5aa0", titulo: a.estudiante, texto: t("Estudiante") },
            { valor: "ayu", icono: "persona", color: "#7a5aa8", titulo: a.ayudante || t("Sin ayudante"), texto: t("Ayudante") },
        ]);
        if (!cual)
            return;
    }
    const k = cual === "est" ? r.k : r.k2;
    const rol = cual === "est" ? r.rol : "ayudante";
    const sexo = cual === "ayu" && r.p[r.k] ? (L.buscarHermano(S.datos.hermanos, r.p[r.k]) || {}).sexo : null;
    const antes = r.p[k] || "";
    const v = await elegirPersona(p, r.s, r.p, k, rol, a.sala, sexo);
    if (v === undefined || v === antes)
        return;
    r.p[k] = v;
    S.guardarPrograma(p);
    refrescar();
    toast(v ? t("Cambiado: {a} → {b}", { a: antes || "—", b: v }) : t("Quitado: {a}", { a: antes }));
}
/** Copia la hojita (imagen) y el mensaje a la vez. */
/** Copia solo la imagen de la hojita. (Si se copian imagen y texto juntos, WhatsApp pega la imagen y tira el texto;
 *  por eso el mensaje va escrito en el enlace de «Abrir su chat».) */
async function copiarHojita(blob) {
    try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        return true;
    }
    catch {
        return false;
    }
}
async function mandarHojita(a, delaSemana, idioma, p) {
    if (faltaPlantilla())
        return;
    const fin = cargando(t("Preparando su hojita…"));
    try {
        const hoja = PDF.agruparEnHojas(delaSemana).find((h) => h.grupo.includes(a));
        const bytes = await pdfDeHoja({ ...hoja, grupo: [a] }, idioma);
        const P = await import("../comun/plantillas.js");
        const img = P.propia("hojitas") ? await P.recorteBloque(bytes, P.propia("hojitas")) : (await PDF.recortes(bytes))[0];
        const blob = await PDF.aBlob(img);
        const nombre = `${a.estudiante} - ${a.intervencion}.png`.replace(/[\\/:*?"<>|]/g, "");
        const vista = el(`<div class="hojita-ver"><img alt="" style="display:block;max-width:100%;max-height:40vh;margin:0 auto;border-radius:8px;box-shadow:0 1px 6px rgba(0,0,0,.15)">
      <label class="campo" style="margin-top:12px"><span>${esc(t("Mensaje"))}</span><textarea rows="2"></textarea></label>
      <div class="fila-botones hoj-copiar">
        <a class="btn acento" data-a="wa" target="_blank" rel="noopener">${ico("whatsapp")}<span>${esc(t("Abrir su chat"))}</span></a>
        <button class="btn" data-a="copiar">${ico("copia")}<span>${esc(t("Copiar solo la hojita"))}</span></button>
        <button class="btn" data-a="texto">${ico("texto")}<span>${esc(t("Copiar solo el mensaje"))}</span></button></div>
      <ol class="hoj-pasos suave peq">
        <li>${esc(t("Toca «Abrir su chat»: se abre WhatsApp con el mensaje ya escrito y la hojita queda copiada."))}</li>
        <li>${esc(t("Pega la hojita en el chat: en el ordenador, Ctrl+V; en el móvil o el iPad, mantén pulsado donde se escribe y toca «Pegar»."))}</li>
        <li>${esc(t("Envía la hojita y el mensaje."))}</li></ol></div>`);
        $("img", vista).src = URL.createObjectURL(blob);
        const ta = $("textarea", vista);
        let marcada = hojitaHecha(a);
        const marcar = () => { if (!marcada) {
            marcada = true;
            marcarHojita(a, true);
            cambiado = true;
        } };
        let cambiado = false;
        ta.value = mensajeMensual(a, idioma);
        const wa = /** @type {HTMLAnchorElement} */ $("[data-a=wa]", vista);
        const ponerEnlace = () => { wa.href = enlaceWhatsapp(a.estudiante, ta.value); };
        ponerEnlace();
        ta.oninput = ponerEnlace;
        $("[data-a=copiar]", vista).onclick = async () => {
            const ok = await copiarHojita(blob);
            if (ok)
                marcar();
            toast(ok ? t("Hojita copiada. Pégala en su chat.") : t("No se ha podido copiar."), { error: !ok });
        };
        $("[data-a=texto]", vista).onclick = async () => {
            try {
                await navigator.clipboard.writeText(ta.value);
                toast(t("Mensaje copiado."));
            }
            catch {
                ta.select();
                document.execCommand("copy");
                toast(t("Mensaje copiado."));
            }
        };
        // al abrir el chat (el mensaje ya va escrito en el enlace), se copia la hojita para pegarla allí
        wa.addEventListener("click", () => { copiarHojita(blob); marcar(); });
        dialogo({ titulo: a.estudiante, cuerpo: vista, alCerrar: () => { if (cambiado)
                refrescar(); }, pie: [
                { texto: t("Imprimir"), icono: "imprimir", accion: () => imprimirPdf(bytes) },
                ...(p && cambio("reunion") ? [{ texto: t("Cambiar persona"), icono: "persona", accion: (d) => { d.cerrar(); cambiarPersona(p, a); } }] : []),
                { texto: t("Compartir"), icono: "compartir", accion: () => { compartir(blob, nombre, "image/png", ta.value); marcar(); } },
                { texto: marcada ? t("Ya mandada") : t("Marcar como mandada"), icono: "check", accion: (d) => { marcar(); d.cerrar(); toast(t("Hojita marcada como mandada.")); } },
            ] });
    }
    finally {
        fin();
    }
}

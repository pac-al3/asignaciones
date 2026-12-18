// Reunión: el programa del mes (importar la Guía, poner nombres, rellenar solo, avisos y PDF).
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as PDF from "../comun/pdfs.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { pantallaInicio } from "../comun/ui.js";
import { conComprobacion, comprobarPrograma } from "../comun/comprobar.js";
import { el, esc, ico, $, $$, dialogo, confirmar, mensaje, menuOpciones, toast, elegirArchivo, leerBytes, descargar, compartir, cargando, esMovil, b64, imprimirPdf } from "../comun/ui.js";
import { refrescar } from "../app.js";
import { importarHecho } from "./hecho.js";
import { PROXY_JW } from "../config.js";
import * as Sem from "./semanas.js";
import { dialogoLimpieza } from "../servicios/servicios.js";
import { chipsEventos } from "../aplicacion/eventos.js";
import { avisoPlantilla } from "../comun/editor-plantilla.js";
import { mesAnteriorTxt } from "./coordinar.js";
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
function barraVacia() {
    const b = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Reunión"))}</h1></div><div class="esp"></div>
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
export function paginaReunion(cont) {
    const p = progActual();
    if (!p) {
        cont.appendChild(barraVacia());
        const av = avisoPlantilla("reunion");
        if (av)
            cont.appendChild(av);
        cont.appendChild(pantallaInicio({ icono: "reunion", color: "#2c5aa0", titulo: t("Prepara la reunión"),
            texto: t("Añade la Guía de actividades (o el programa ya hecho). La app pone todas las partes y tú eliges quién las hace, o pulsas «Rellenar»."),
            boton: t("Preparar"), fn: menuImportar,
            pasos: [t("Añade la Guía"), t("Rellenar"), t("Revisa y cambia lo que quieras"), t("PDF del programa")] }));
        return;
    }
    const s = p.semanas[estado.i];
    const va = idiomaProg(p);
    // ---- barra superior
    const barra = el(`<div class="barra">
    <div class="titulo-pag"><h1>${esc(t("Reunión"))}</h1></div>
    <select class="mes" style="width:auto;min-width:150px" aria-label="${esc(t("Mes"))}"></select>
    <div class="esp"></div>
    ${S.puedeDeshacer() ? `<button class="btn" data-a="deshacer" title="${esc(t("Vuelve atrás el último cambio"))}">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}
    <button class="btn" data-a="importar">${ico("subir")}<span>${esc(t("Añadir programa"))}</span></button>
    <button class="btn" data-a="rellenar">${ico("varita")}<span>${esc(t("Rellenar"))}</span></button>
    <button class="btn acento" data-a="pdf">${ico("pdf")}<span>${esc(t("PDF"))}</span></button>
    <button class="btn icono-solo" data-a="mas-op" title="${esc(t("Más opciones"))}" aria-label="${esc(t("Más opciones"))}">${ico("mas")}</button>
  </div>`);
    const sel = /** @type {ControlFormulario} */ $(".mes", barra);
    for (const [a, m] of S.meses())
        sel.appendChild(el(`<option value="${a}-${m}" ${a === estado.a && m === estado.m ? "selected" : ""}>${esc(etiquetaMes(a, m))}</option>`));
    sel.onchange = () => { const [a, m] = sel.value.split("-").map(Number); estado.a = a; estado.m = m; estado.i = 0; refrescar(); };
    $("[data-a=importar]", barra).onclick = menuImportar;
    $("[data-a=pdf]", barra).onclick = () => menuPdf(p);
    $("[data-a=rellenar]", barra).onclick = async () => { if (!bloqueado(p) || (await desbloquear(p)))
        rellenar(p); };
    const bd = $("[data-a=deshacer]", barra);
    if (bd)
        bd.onclick = deshacer;
    $("[data-a=mas-op]", barra).onclick = async () => {
        const v = await menuOpciones(t("Más opciones"), [
            { valor: "modo", icono: "reloj", color: "#14294f", titulo: t("Modo reunión"), texto: t("Para el presidente: cada parte en grande, con su tiempo y los anuncios.") },
            { valor: "wa", icono: "whatsapp", color: "#2c7a4b", titulo: t("Compartir la semana"), texto: t("El programa de esta semana por WhatsApp.") },
            { valor: "plant", icono: "lista", color: "#2c5aa0", titulo: t("Plantillas de semana"), texto: t("Guarda una semana especial y ponla en otra con un toque.") },
            { valor: "mover", icono: "calendario", color: "#0f766e", titulo: t("Pasar a otra semana"), texto: t("Los nombres de esta semana pasan a otra (o se cambian entre las dos).") },
            { valor: "sup", icono: "hermanos", color: "#5b3a99", titulo: t("Suplentes de reserva"), texto: t("Un hermano libre para cada parte, por si alguien no puede.") },
            { valor: "limpiar", icono: "escoba", color: "#a8770f", titulo: t("Limpiar mes"), texto: t("Quita los nombres del mes y deja el programa.") },
            { valor: "borrar", icono: "papelera", color: "#8b2824", titulo: t("Borrar meses…"), texto: t("Borra meses enteros que ya no necesites.") },
            { valor: "plantilla", icono: "pdf", color: "#8a5a2b", titulo: t("Plantilla del PDF"), texto: t("La de ejemplo o la vuestra.") },
        ]);
        if (v === "modo")
            import("./modo-reunion.js").then((M) => M.abrirModoReunion(p.semanas[estado.i].fecha));
        else if (v === "wa")
            compartirSemana(p, p.semanas[estado.i]);
        else if (v === "plant")
            import("./coordinar.js").then((X) => X.plantillasSemana(p, p.semanas[estado.i]));
        else if (v === "mover")
            import("./coordinar.js").then((X) => X.moverSemana(p, p.semanas[estado.i]));
        else if (v === "sup")
            import("./sustituciones.js").then((X) => X.verSuplentes(p));
        else if (v === "limpiar") {
            if (!bloqueado(p) || (await desbloquear(p)))
                limpiarMes(p);
        }
        else if (v === "borrar")
            borrarMeses();
        else if (v === "plantilla")
            import("../comun/editor-plantilla.js").then((E) => E.elegirPlantilla("reunion", { datos: () => datosPrograma(p) }));
    };
    cont.appendChild(barra);
    // ---- semana
    const nav = el(`<div class="semana-nav">
    <button class="btn icono" data-a="ant" aria-label="${esc(t("Semana anterior"))}" ${estado.i === 0 ? "disabled" : ""}>${ico("izq")}</button>
    <div class="info"><div class="fecha">${esc(L.rangoSemana(s.fecha, idiomaActual()))}</div>
      <div class="suave peq">${esc(t("Semana {n} de {t}", { n: estado.i + 1, t: p.semanas.length }))} · ${esc(t("reunión el {d}", { d: L.textoDia(s.fecha, s.visita, { idioma: idiomaActual(), diaNormal: dia() }) }))}</div></div>
    <button class="btn icono" data-a="sig" aria-label="${esc(t("Semana siguiente"))}" ${estado.i >= p.semanas.length - 1 ? "disabled" : ""}>${ico("der")}</button>
  </div>`);
    $("[data-a=ant]", nav).onclick = () => { estado.i--; refrescar(); };
    $("[data-a=sig]", nav).onclick = () => { estado.i++; refrescar(); };
    cont.appendChild(nav);
    const sinR = Sem.sinReunion(s.fecha, "entre");
    // 1.0.68: la visita se apunta en Eventos (antes había también aquí una casilla); aquí solo se ve lo que hay esa semana
    const chips = chipsEventos(s.fecha);
    if (chips)
        cont.appendChild(el(`<div class="opciones-semana">${chips}</div>`));
    if (sinR) {
        const c = Sem.conmemoracion(s.fecha);
        cont.appendChild(el(`<div class="carta pad semana-asamblea">${ico("reunion")}<div><b>${esc(sinR)}</b>
      <div class="suave">${esc(!Sem.asamblea(s.fecha) ? t("Esta semana no hay reunión de entre semana: no se pone ninguna asignación.") : t("Esta semana no hay reuniones: no se pone ninguna asignación ni servicio, y la limpieza no cuenta."))}</div></div></div>`));
        // 1.0.83 si ya tenía nombres (por ejemplo, la reunión se cancela), se pueden pasar a otra semana
        if (L.huecos(s, true).some(([d, k, rol]) => rol !== "oracion" && (d[k] || "").trim())) {
            const b = el(`<button class="btn acento" style="margin-top:10px">${ico("calendario")}<span>${esc(t("Pasar los nombres a otra semana"))}</span></button>`);
            b.onclick = () => import("./coordinar.js").then((X) => X.moverSemana(p, s));
            cont.appendChild(b);
        }
        return;
    }
    cont.appendChild(revisa(p, s));
    const form = formulario(p, s, va);
    if (bloqueado(p)) {
        const rv = p.revision || {};
        const ban = el(`<div class="carta pad mes-bloqueado">${ico("candado")}<div class="esp"><b>${esc(t("Este mes tiene el visto bueno"))}</b>
      <div class="suave peq">${esc(t("{n} lo aprobó el {f}. Está bloqueado para que nadie lo cambie sin querer.", { n: rv.por || t("Alguien"), f: L.fechaCorta(rv.fecha || L.hoyIso(), idiomaActual()) }))}</div></div>
      <button class="btn">${esc(t("Cambiar algo"))}</button></div>`);
        $("button", ban).onclick = () => desbloquear(p);
        cont.appendChild(ban);
        form.classList.add("bloqueado");
        form.setAttribute("inert", "");
    }
    cont.appendChild(form);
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
        const quien = [pt.p, pt.p2].filter(Boolean).join(" / ");
        const aux = conSala ? [pt.a, pt.a2].filter(Boolean).join(" / ") : "";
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
async function compartirSemana(p, s) {
    const txt = textoSemana(p, s);
    if (navigator.share && esMovil()) {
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
const TIPOS_AVISO = { doble: "Dos cosas", servicio: "Servicios", ficha: "Su ficha", repite: "Repite parte", seguido: "Muy seguido", tiempo: "Tiempo" };
function revisa(p, s) {
    const progs = S.todosLosProgramas();
    const avisos = L.avisosSemana(s, L.usoPorPersona(progs, S.datos.historial), S.datos.hermanos, { serv: S.datos.servicios[s.fecha] || {}, roles: L.rolesPorPersona(progs, S.datos.historial), idioma: idiomaActual() });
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
    const max = esMovil() ? 1 : 3;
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
    return caja;
}
// ---------------------------------------------------------------- formulario de la semana
function formulario(p, s, va) {
    const f = el(`<div class="carta pad"></div>`);
    const guardar = () => guardarProg(p);
    const entrada = (dic, k, { tipo = "text", ancho = "" } = {}) => {
        const i = el(`<input type="${tipo}" value="${esc(dic[k] ?? "")}" ${ancho ? `style="width:${ancho}"` : ""}>`);
        i.oninput = () => { dic[k] = tipo === "number" ? Number(i.value || 0) : i.value; guardar(); };
        return i;
    };
    // datos generales
    const arriba = el(`<div class="rejilla"></div>`);
    const campo = (etq, nodo) => { const c = el(`<label class="campo"><span>${esc(etq)}</span></label>`); c.appendChild(nodo); return c; };
    arriba.appendChild(campo(t("Lectura semanal"), entrada(s, "lectura_semanal")));
    arriba.appendChild(campo(t("Presidente"), elegir(p, s, s, "presidente", "presidente", "")));
    arriba.appendChild(campo(t("Consejero de la sala auxiliar"), elegir(p, s, s, "consejero", "consejero", "")));
    const can = el(`<div style="display:flex;gap:8px"></div>`);
    ["inicio", "mitad", "final"].forEach((n, k) => {
        const i = el(`<input type="text" inputmode="numeric" value="${esc(s.canciones[k] || "")}" placeholder="${esc(t(n))}" aria-label="${esc(t(n))}">`);
        i.oninput = () => { s.canciones[k] = i.value.trim(); guardar(); };
        can.appendChild(i);
    });
    arriba.appendChild(campo(t("Canciones (inicio, mitad y final)"), can));
    const limp = el(`<div style="display:flex;gap:6px"></div>`);
    const il = entrada(s, "limpieza");
    il.addEventListener("input", () => { s.limpieza_auto = false; guardar(); });
    const bl = el(`<button type="button" class="btn peq" data-a="grupos" title="${esc(t("Grupos de limpieza"))}">${ico("escoba")}<span>${esc(t("Grupos"))}</span></button>`);
    bl.onclick = () => dialogoLimpieza(s.fecha);
    limp.append(il, bl);
    arriba.appendChild(campo(t("Limpieza"), limp));
    // 1.0.77: anuncios de la semana (el presidente los ve en el Modo reunión)
    const an = el(`<textarea rows="2" class="anuncios" placeholder="${esc(t("Uno por línea. Por ejemplo: el sábado hay limpieza general"))}"></textarea>`);
    an.value = s.anuncios || "";
    an.oninput = () => { s.anuncios = an.value; guardar(); };
    arriba.appendChild(campo(t("Anuncios"), an));
    f.appendChild(arriba);
    const cabecera = () => el(`<div class="cab-partes"><span>Nº</span><span>${esc(t("Parte"))}</span><span>${esc(t("Min"))}</span>
    <span>${esc(t("Auditorio principal"))}</span><span>${esc(t("Sala auxiliar"))}</span></div>`);
    let num = 0;
    const filaParte = (sec, part, rol, conAux, ayud) => {
        num += 1;
        const fila = el(`<div class="parte"><div class="num">${num}.</div></div>`);
        const tit = el(`<input type="text" value="${esc(part.titulo)}" aria-label="${esc(t("Título"))}">`);
        tit.oninput = () => { part.titulo = tit.value; guardar(); };
        if (rol === "vida" || rol === "necesidades") {
            // ¿se usan micrófonos en esta parte? (quien lleva micros no puede hacerla)
            const caja = el(`<div class="tit-mic"></div>`);
            const mic = el(`<button type="button" class="mic"></button>`);
            const pintarMic = () => {
                const si = L.usaMicros(rol, part);
                mic.classList.toggle("no", !si);
                mic.innerHTML = ico("micro");
                mic.title = si ? t("Con micrófonos (análisis con el auditorio). Toca si no se usan.") : t("Sin micrófonos. Toca si se usan.");
                mic.setAttribute("aria-label", mic.title);
            };
            pintarMic();
            mic.onclick = () => { part.micro = !L.usaMicros(rol, part); guardar(); pintarMic(); };
            caja.append(tit, mic);
            fila.appendChild(caja);
        }
        else
            fila.appendChild(tit);
        // 1.0.88 para quién es la parte (lo dice la Guía según el tema, o lo eliges tú)
        if (["demostracion", "discurso", "diria", "vida"].includes(rol)) {
            const celda = fila.lastChild;
            const col = el(`<div class="tit-col"></div>`);
            fila.replaceChild(col, celda);
            col.append(celda, chipPerfil(p, part));
        }
        const min = el(`<input type="number" min="0" value="${esc(part.min)}" aria-label="${esc(t("Minutos"))}">`);
        min.oninput = () => { part.min = Number(min.value || 0); guardar(); };
        fila.appendChild(min);
        const colP = el(`<div class="nombres"></div>`);
        if (esMovil() && conAux)
            colP.appendChild(el(`<div class="etq">${esc(t("Auditorio principal"))}</div>`));
        colP.appendChild(elegir(p, s, part, "p", rol, conAux ? "P" : ""));
        if (ayud)
            colP.appendChild(elegir(p, s, part, "p2", "ayudante", "P", "p"));
        fila.appendChild(colP);
        const colA = el(`<div class="nombres aux"></div>`);
        if (conAux) {
            if (esMovil())
                colA.appendChild(el(`<div class="etq">${esc(t("Sala auxiliar"))}</div>`));
            colA.appendChild(elegir(p, s, part, "a", rol, "A"));
            if (ayud)
                colA.appendChild(elegir(p, s, part, "a2", "ayudante", "A", "a"));
        }
        else if (esMovil())
            colA.classList.add("oculto");
        fila.appendChild(colA);
        sec.appendChild(fila);
    };
    const seccion = (titulo, color) => {
        f.appendChild(el(`<div class="seccion" style="--c:${color}">${esc(titulo)}</div>`));
        if (!esMovil())
            f.appendChild(cabecera());
        const caja = el(`<div></div>`);
        f.appendChild(caja);
        return caja;
    };
    const tx = va === "va" ? { tes: "TRESORS DE LA PARAULA DE DÉU", mae: "MILLORA EN LA PREDICACIÓ", vida: "VISQUEM COM A CRISTIANS" }
        : { tes: "TESOROS DE LA BIBLIA", mae: "SEAMOS MEJORES MAESTROS", vida: "NUESTRA VIDA CRISTIANA" };
    const c1 = seccion(tx.tes, "var(--tes)");
    for (const part of s.tesoros) {
        const ti = L.sinAcentos(part.titulo).toLowerCase();
        if (ti.includes("lectura"))
            filaParte(c1, part, "lectura", true, false);
        else
            filaParte(c1, part, L.esPerlas(ti) ? "perlas" : "tesoros", false, false);
    }
    const c2 = seccion(tx.mae, "var(--mae)");
    for (const part of s.maestros) {
        const ayud = L.conAyudante(part.titulo);
        const tipo = L.detectarTipo(part.titulo);
        filaParte(c2, part, ayud ? "demostracion" : (tipo === "diria" ? "diria" : "discurso"), true, ayud);
    }
    const bm = el(`<div class="barra" style="margin:6px 0 0"><button class="btn peq enlace">${ico("mas1")}${esc(t("Añadir parte"))}</button>
    ${s.maestros.length > 1 ? `<button class="btn peq enlace peligro">${esc(t("Quitar la última"))}</button>` : ""}</div>`);
    $$("button", bm)[0].onclick = () => { s.maestros.push(L.parte("", 4)); guardar(); refrescar(); };
    const bq = $$("button", bm)[1];
    if (bq)
        bq.onclick = () => { s.maestros.pop(); guardar(); refrescar(); };
    c2.appendChild(bm);
    const c3 = seccion(tx.vida, "var(--vida)");
    for (const part of s.vida)
        filaParte(c3, part, L.esNecesidades(part.titulo) ? "necesidades" : "vida", false, false);
    const bv = el(`<div class="barra" style="margin:6px 0 0"><button class="btn peq enlace">${ico("mas1")}${esc(t("Añadir parte"))}</button>
    ${s.vida.length > 1 ? `<button class="btn peq enlace peligro">${esc(t("Quitar la última"))}</button>` : ""}</div>`);
    $$("button", bv)[0].onclick = () => { s.vida.push(L.parte("", 10)); guardar(); refrescar(); };
    const bq2 = $$("button", bv)[1];
    if (bq2)
        bq2.onclick = () => { s.vida.pop(); guardar(); refrescar(); };
    c3.appendChild(bv);
    if (!s.visita) {
        const e = s.estudio;
        const est = el(`<div class="rejilla" style="margin-top:12px"></div>`);
        const tit = el(`<input type="text" value="${esc(e.titulo)}">`);
        tit.oninput = () => { e.titulo = tit.value; guardar(); };
        est.appendChild(campo(t("Estudio bíblico de la congregación"), tit));
        const mat = el(`<input type="text" value="${esc(e.material || "")}">`);
        mat.oninput = () => { e.material = mat.value; guardar(); };
        est.appendChild(campo(t("Material"), mat));
        est.appendChild(campo(t("Conductor"), elegir(p, s, e, "conductor", "conductor", "")));
        est.appendChild(campo(t("Lector"), elegir(p, s, e, "lector", "lector", "")));
        f.appendChild(est);
    }
    else {
        f.appendChild(el(`<p class="suave" style="margin:12px 0 0">${esc(t("Esta semana, en lugar del estudio, el superintendente de circuito da su discurso."))}</p>`));
    }
    return f;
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
function elegir(p, s, dic, k, rol, sala, compDe = null) {
    const b = el(`<button type="button" class="elegir"></button>`);
    const pintar = () => {
        const n = dic[k] || "";
        b.innerHTML = n ? `<span class="nom">${esc(n)}</span><span class="flecha">▾</span>`
            : `<span class="nom vacio-txt">${esc(rol === "ayudante" ? t("Ayudante") : t("Elegir…"))}</span><span class="flecha">▾</span>`;
    };
    pintar();
    b.onclick = () => {
        const sexo = compDe && dic[compDe] ? (L.buscarHermano(S.datos.hermanos, dic[compDe]) || {}).sexo : null;
        elegirPersona(p, s, dic, k, rol, sala, sexo).then((v) => {
            if (v === undefined)
                return;
            dic[k] = v;
            S.guardarPrograma(p);
            refrescar();
        });
    };
    return b;
}
// 1.0.88 «Para: padres y madres» debajo del título de la parte; tócalo para cambiarlo
function chipPerfil(p, part) {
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
    return new Promise((ok) => {
        const lista = rankingPersonas(s, dic, k, rol, sala, sexo);
        const cuerpo = el(`<div>
      <input type="search" placeholder="${esc(t("Buscar o escribir un nombre"))}" style="margin-bottom:8px">
      ${(() => { try {
            const x = mesAnteriorTxt(s, rol);
            return x ? `<div class="suave peq mes-ant">${esc(x)}</div>` : "";
        }
        catch {
            return "";
        } })()}
      <div class="leyenda"><span><i class="punto libre"></i>${esc(t("Libre"))}</span><span><i class="punto cerca"></i>${esc(t("Parte 1 o 2 semanas antes o después"))}</span><span><i class="punto ocupado"></i>${esc(t("Ya tiene algo esta semana"))}</span></div>
      <div class="res"></div></div>`);
        const res = $(".res", cuerpo), q = $("input", cuerpo);
        const pintar = () => {
            const txt = L.clave(q.value);
            res.innerHTML = "";
            const vis = lista.filter((x) => !txt || L.clave(x.h.nombre).includes(txt));
            for (const x of vis) {
                const fila = el(`<button class="persona ${L.clave(dic[k] || "") === L.clave(x.h.nombre) ? "actual" : ""}"><i class="punto ${x.info.estado}"></i>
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
        const pie = [];
        if (dic[k])
            pie.push({ texto: t("Dejar vacío"), clase: "peligro", accion: (dd) => dd.cerrar("") });
        const titulo = L.rolTxt(rol, idiomaActual()) + (sala === "A" ? ` · ${t("Sala auxiliar")}` : "");
        const d = dialogo({ titulo, cuerpo, pie, alCerrar: (v) => ok(v === null ? undefined : v) });
    });
}
// ---------------------------------------------------------------- importar
async function menuImportar() {
    const v = await menuOpciones(t("Añadir programa"), [
        { valor: "jw", icono: "descargar", color: "#2c5aa0", titulo: t("Buscar la Guía en jw.org"), texto: t("Elige el número y se descarga e importa sola.") },
        { valor: "pdf", icono: "pdf", color: "#2e6b78", titulo: t("Tengo el PDF de la Guía"), texto: t("Si ya la has descargado de jw.org.") },
        { valor: "hecho", icono: "hecho", color: "#a8770f", titulo: t("Programa ya hecho"), texto: t("El PDF del mes con los nombres puestos: para sacar las hojitas.") },
        { valor: "vacio", icono: "mas1", color: "#5c6b73", titulo: t("Mes vacío"), texto: t("Para rellenarlo todo a mano.") },
    ]);
    if (v === "jw")
        buscarEnJw();
    else if (v === "pdf")
        importarPdf();
    else if (v === "vacio")
        mesVacio();
    else if (v === "hecho")
        programaHecho();
}
async function programaHecho() {
    const meses = await importarHecho();
    if (!meses.length)
        return;
    [estado.a, estado.m] = meses[0];
    estado.i = 0;
    refrescar();
    toast(t("Programa guardado: {m}.", { m: meses.map(([a, m]) => etiquetaMes(a, m)).join(", ") }), { accion: { texto: t("Ver hojitas"), fn: () => { location.hash = "#hojitas"; } }, ms: 8000 });
}
async function importarPdf() {
    const f = await elegirArchivo("application/pdf,.pdf");
    if (!f)
        return;
    await importarBytes(await leerBytes(f), f.name);
}
async function importarBytes(bytes, nombre) {
    const fin = cargando(t("Leyendo la Guía…"));
    let leido;
    try {
        leido = await PDF.leerGuia(bytes, nombre);
    }
    catch (e) {
        S.registrarError(e, "leer guía");
        leido = { semanas: [] };
    }
    finally {
        fin();
    }
    if (!leido.semanas.length) {
        mensaje(t("Importar la Guía"), t("No he encontrado ninguna semana en ese PDF. Tiene que ser la «Guía de actividades para la reunión Vida y Ministerio Cristianos» descargada en PDF desde jw.org."));
        return;
    }
    const porMes = {};
    for (const s of leido.semanas) {
        const [a, m] = L.mesDeSemana(s.fecha);
        (porMes[`${a}-${m}`] ||= []).push(s);
    }
    const hechos = [];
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
        hechos.push(`${etiquetaMes(a, m)}: ${t("{n} semanas", { n: semanas.length })}${nuevo ? "" : " " + t("(se han conservado los nombres que ya tenías)")}`);
    }
    const primero = Object.keys(porMes).sort()[0].split("-").map(Number);
    [estado.a, estado.m] = primero;
    estado.i = 0;
    refrescar();
    toast(t("Guía importada.") + " " + hechos.join("; "), { ms: 6000 });
}
async function mesVacio() {
    const hoy = L.partes(L.hoyIso());
    const cuerpo = el(`<div class="rejilla"><label class="campo"><span>${esc(t("Mes"))}</span><select></select></label>
    <label class="campo"><span>${esc(t("Año"))}</span><input type="number" value="${hoy.m === 12 ? hoy.a + 1 : hoy.a}"></label></div>`);
    const sel = $("select", cuerpo);
    for (let m = 1; m <= 12; m++)
        sel.appendChild(el(`<option value="${m}" ${m === (hoy.m % 12) + 1 ? "selected" : ""}>${esc(L.may(L.mesTxt(m, idiomaActual())))}</option>`));
    dialogo({ titulo: t("Mes vacío"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Crear"), clase: "acento", accion: (d) => {
                    const m = Number(sel.value), a = Number($("input", cuerpo).value);
                    if (S.programa(a, m)) {
                        toast(t("Ese mes ya existe."));
                        return;
                    }
                    S.guardarPrograma(L.programaVacio(a, m, idiomaActual()));
                    estado.a = a;
                    estado.m = m;
                    estado.i = 0;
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
function buscarEnJw() {
    let idioma = idiomaActual();
    const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 10px">${esc(t("Elige el número y se descarga e importa sola."))}</p>
    <div class="segmento" style="margin-bottom:12px"><button data-i="es">Castellano</button><button data-i="va">Valencià</button></div>
    <div class="res carta" style="box-shadow:none"></div>
    <p class="estado suave peq" style="margin:10px 0 0"></p></div>`);
    const res = $(".res", cuerpo), est = $(".estado", cuerpo);
    let elegido = null;
    const buscar = async () => {
        $$("[data-i]", cuerpo).forEach((b) => b.classList.toggle("activa", b.dataset.i === idioma));
        res.innerHTML = "";
        est.textContent = t("Buscando en jw.org…");
        elegido = null;
        const yo = idioma;
        try {
            const lista = (await Promise.all(numerosCercanos().map((n) => infoNumero(n, yo).catch((e) => { if (e.message && e.message.startsWith("jw"))
                return null; throw e; })))).filter((x) => x !== null);
            if (yo !== idioma)
                return;
            const hoy = L.partes(L.hoyIso());
            const actual = `${hoy.a}${String(Math.floor((hoy.m - 1) / 2) * 2 + 1).padStart(2, "0")}`;
            const ya = new Set(S.meses().map(([a, m]) => `${a}${String(m).padStart(2, "0")}`));
            const ul = el(`<ul class="lista"></ul>`);
            for (const g of lista) {
                const a = Number(g.numero.slice(0, 4)), m = Number(g.numero.slice(4));
                const tit = `${L.may(L.mesTxt(m, idiomaActual()))} ${idiomaActual() === "va" ? "i" : "y"} ${L.mesTxt(m % 12 + 1, idiomaActual())} ${a}`;
                const marca = ya.has(g.numero) ? t("ya importada") : g.numero === actual ? t("la de ahora") : "";
                const li = el(`<li class="toca"><input type="radio" name="num"><div class="princ"><div class="t">${esc(tit)}</div></div><span class="marca-dcha">${esc(marca)}</span></li>`);
                li.onclick = () => { $$("li", ul).forEach((x) => x.classList.remove("sel")); li.classList.add("sel"); $("input", li).checked = true; elegido = g; };
                ul.appendChild(li);
            }
            res.appendChild(ul);
            const pendiente = [...lista].sort((x, y) => (x.numero < y.numero ? -1 : 1)).find((g) => g.numero >= actual && !ya.has(g.numero));
            const i = lista.indexOf(pendiente || lista.find((g) => g.numero === actual) || lista[0]);
            if (i >= 0)
                $$("li", ul)[i].click();
            est.textContent = lista.length ? t("{n} números publicados.", { n: lista.length }) : t("No he encontrado ninguna Guía publicada.");
        }
        catch (e) {
            S.registrarError(e, "jw.org");
            est.innerHTML = esc(t("No he podido conectar con jw.org desde aquí. Abre la página de jw.org, descarga el PDF y luego usa «Tengo el PDF de la Guía»."));
        }
    };
    $$("[data-i]", cuerpo).forEach((b) => b.onclick = () => { idioma = b.dataset.i; buscar(); });
    const d = dialogo({ titulo: t("Guía de actividades en jw.org"), cuerpo, pie: [
            { texto: t("Abrir jw.org"), clase: "enlace", accion: () => window.open(PAGINA_JW[idioma], "_blank") },
            { texto: t("Descargar e importar"), clase: "acento", accion: async () => {
                    if (!elegido)
                        return;
                    est.textContent = t("Descargando de jw.org…");
                    const intentos = PROXY_JW ? [`${PROXY_JW}?url=${encodeURIComponent(elegido.url)}`, elegido.url] : [elegido.url];
                    for (const url of intentos) {
                        try {
                            const r = await fetch(url);
                            if (!r.ok)
                                throw new Error("descarga " + r.status);
                            const bytes = new Uint8Array(await r.arrayBuffer());
                            d.cerrar();
                            await importarBytes(bytes, elegido.archivo);
                            return;
                        }
                        catch (e) {
                            if (url === intentos.at(-1) && PROXY_JW)
                                S.registrarError(e, "descargar guía");
                        }
                    }
                    // jw.org no deja descargarlo desde la app: se abre el PDF y se añade con un toque
                    window.open(elegido.url, "_blank");
                    d.cerrar();
                    const cuerpo2 = el(`<div><p style="margin-top:0">${esc(t("Te he abierto la Guía de jw.org en otra pestaña."))}</p>
        <ol style="margin:0;padding-left:20px;display:grid;gap:6px"><li>${esc(t("Descárgala (botón de descargar o «Guardar»)."))}</li>
        <li>${esc(t("Vuelve aquí y toca «Añadir la Guía descargada»."))}</li></ol></div>`);
                    dialogo({ titulo: t("Guía de actividades en jw.org"), cuerpo: cuerpo2, pie: [{ texto: t("Cancelar") },
                            { texto: t("Añadir la Guía descargada"), clase: "acento", accion: (dd) => { dd.cerrar(); importarPdf(); } }] });
                } },
        ] });
    buscar();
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
        frec: (h, rol) => L.frecuencia(h, rol === "presidente" ? "presidente_entre" : "reunion", S.datos.cfg) });
    S.guardarPrograma(p);
    return hechos.length;
}
export function abrirImportar() { return menuImportar(); }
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
            oracion1: s.oracion_inicial || "", oracion2: s.oracion_final || "", limpieza: s.limpieza || "",
            nota: s.asamblea || (s.visita ? t("Visita del superintendente") : "") };
        if (s.asamblea)
            return d;
        let n = 0;
        const pon = (pre, lista, aux) => lista.forEach((x, i) => {
            n += 1;
            d[`${pre}${i + 1}_tit`] = `${n}. ${x.titulo || ""}`;
            d[`${pre}${i + 1}_nom`] = [x.p, x.p2].filter(Boolean).join(" / ");
            if (aux)
                d[`${pre}${i + 1}_aux`] = [x.a, x.a2].filter(Boolean).join(" / ");
        });
        pon("t", s.tesoros || [], true);
        pon("m", s.maestros || [], true);
        pon("v", s.vida || [], false);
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
    const q = JSON.parse(JSON.stringify(p));
    // si dos hermanos quedarían igual, esos van completos
    const cuantos = new Map();
    for (const h of S.datos.hermanos.lista) {
        const c = L.clave(L.nombreCorto(h.nombre));
        cuantos.set(c, (cuantos.get(c) || 0) + 1);
    }
    const uno = (n) => { const c = L.nombreCorto(n); return (cuantos.get(L.clave(c)) || 0) > 1 ? n : c; };
    const corto = (v) => String(v || "").split(" / ").map(uno).join(" / ");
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
    return await PDF.generarPrograma(p, { congregacion: S.datos.cfg.congregacion || "", porHoja, logo, diaNormal: dia() });
}
/** El PDF del programa de un mes, tal cual (para verlo desde otras pantallas, sin editar). */
export const pdfPrograma = (p) => hacerPdf(p, Number(S.datos.cfg.por_hoja || 2));
export function nombrePdf(p) {
    const va = idiomaProg(p) === "va";
    return `${va ? "vida i ministeri" : "vida y ministerio"} ${L.may(L.mesTxt(p.mes, idiomaProg(p)))} ${p.anio}.pdf`;
}
function menuPdf(p) {
    let porHoja = Number(S.datos.cfg.por_hoja || 2);
    let bytes = null;
    const cuerpo = el(`<div>
    <div class="barra"><span class="suave">${esc(t("Semanas por hoja:"))}</span>
      <div class="segmento"><button data-h="1">${esc(t("1 semana"))}</button><button data-h="2">${esc(t("2 semanas"))}</button></div>
      <label class="check peq pdf-corto"><input type="checkbox" ${S.datos.cfg.pdf_corto ? "checked" : ""}> ${esc(t("Nombres cortos (sin el segundo apellido)"))}</label></div>
    <div class="vista-pdf"><p class="suave" style="margin:0">${esc(t("Preparando la vista previa…"))}</p></div></div>`);
    const vista = $(".vista-pdf", cuerpo);
    // a la izquierda, lo comprobado; a la derecha, el PDF
    const zonaPdf = el(`<div></div>`);
    while (cuerpo.firstChild)
        zonaPdf.appendChild(cuerpo.firstChild);
    cuerpo.appendChild(conComprobacion(zonaPdf, comprobarPrograma(p)));
    const pintar = async () => {
        $$("[data-h]", cuerpo).forEach((b) => b.classList.toggle("activa", Number(b.dataset.h) === porHoja));
        vista.innerHTML = `<p class="suave" style="margin:0">${esc(t("Preparando la vista previa…"))}</p>`;
        try {
            bytes = await hacerPdf(p, porHoja);
            const lienzos = await PDF.renderizar(bytes, Math.min(1400, vista.clientWidth * (window.devicePixelRatio || 1)));
            vista.innerHTML = "";
            lienzos.forEach((c) => vista.appendChild(c));
        }
        catch (e) {
            S.registrarError(e, "pdf programa");
            vista.innerHTML = `<p class="suave">${esc(t("No he podido preparar el PDF."))}</p>`;
            throw e;
        }
    };
    $$("[data-h]", cuerpo).forEach((b) => b.onclick = () => { porHoja = Number(b.dataset.h); S.datos.cfg.por_hoja = porHoja; S.guardar("cfg"); pintar(); });
    $(".pdf-corto input", cuerpo).onchange = (e) => { S.datos.cfg.pdf_corto = /** @type {HTMLInputElement} */ e.target.checked; S.guardar("cfg"); pintar(); };
    dialogo({ titulo: t("PDF del programa"), cuerpo, ancho: true, clase: "dialogo-ancho-pdf", pie: [
            { texto: t("Imprimir"), icono: "imprimir", clase: "solo-escritorio", accion: () => bytes && imprimirPdf(bytes) },
            { texto: t("Descargar"), icono: "descargar", accion: () => bytes && descargar(bytes, nombrePdf(p)) },
            { texto: t("Compartir"), icono: "compartir", clase: "acento", accion: () => bytes && compartir(bytes, nombrePdf(p)) },
        ] });
    setTimeout(pintar, 30);
}
function imprimir(bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const f = el(`<iframe style="position:fixed;right:0;bottom:0;width:0;height:0;border:0" src="${url}"></iframe>`);
    f.onload = () => { try {
        f.contentWindow.focus();
        f.contentWindow.print();
    }
    catch {
        window.open(url, "_blank");
    } };
    document.body.appendChild(f);
    setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000);
}
export function mesReunion() {
    const p = progActual();
    return p;
}

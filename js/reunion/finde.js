// 1.0.143 Reunión fin de semana: presidente, discurso público (de Discursos), su canción y el estudio de La Atalaya
// (el tema, de jw.org; quien la conduce y quien la lee). El presidente y el lector son los mismos de Servicios.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as F from "../comun/finde.js";
import * as N from "../datos/nube.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, esMovil, plegarAvisos, toast, dialogo } from "../comun/ui.js";
import { ir, refrescar, veo } from "../app.js";
import { iniciales } from "../hermanos/hermanos.js";
import { abrirHoja, cabeceraLateral, conHoja, crearLateral, hojaAbierta, lineaAhora, ordenarOpciones, panelOpciones } from "../comun/lateral.js";
import { chipsEventos } from "../aplicacion/eventos.js";
import { candidatos } from "../servicios/servicios.js";
import { diaF, nombres, poner as ponerServicio } from "../servicios/servicios-base.js";
import { datos as datosDiscursos, programar } from "../discursos/discursos.js";
import { tituloDe, vecesDe } from "../discursos/discursos-datos.js";
import { congDeOrador, cuandoTxt, filaElegir, oradoresPara, soloIdioma } from "../discursos/congregaciones.js";
import { botonModo, cambioReunion, compartirTexto, elegirDeLista, navSemana } from "./reunion.js";
import { horarioSeguido, textoRango } from "../comun/horario.js";
import { generarFinde } from "../comun/pdfs.js";
import { dialogoHoras, horaPdf, horaReunion } from "./horas-partes.js";
import { acortador, ventanaPdf } from "./ventana-pdf.js";
import { entrarEn, ponerReunion, pestanasReunion, tituloReunion } from "./semana-movil.js";
import { alLlegarCanciones, htmlCancion, nombreCancion } from "./canciones-jw.js";
const COLOR = "#3f6212";
const PARTES = ["presidente", "discurso", "cancion", "conductor", "lector"];
const estado = { a: 0, m: 0, i: 0, sel: null };
const cfg = () => S.datos.cfg;
const fechaDe = (mier) => L.diaFinde(mier, diaF());
const esVisita = (mier) => Sem.visita(mier);
// ---------------------------------------------------------------- lo que hay puesto cada fin de semana
/** El presidente y el lector están en Servicios: ¿puede cambiarlos este dispositivo? */
const llevoServicios = (mier) => N.puedoGuardar("serv:" + mier.slice(0, 7));
const enServicios = (mier, rol) => (rol === "presidente" ? nombres(mier, "finde", "oracion")[0]
    : rol === "lector" ? nombres(mier, "semana", "atalaya")[0] : "") || "";
function quienEs(mier, rol) {
    if (rol === "conductor")
        return F.conductorAtalaya(cfg(), mier);
    return enServicios(mier, rol).trim() || F.datosFinde(cfg(), mier)[rol] || "";
}
function ponerQuien(mier, rol, nombre) {
    if (rol !== "conductor" && llevoServicios(mier)) {
        F.ponerFinde(cfg(), mier, rol, "");
        if (rol === "presidente")
            ponerServicio(mier, "finde", "oracion", 0, nombre);
        else
            ponerServicio(mier, "semana", "atalaya", 0, nombre);
    }
    else
        F.ponerFinde(cfg(), mier, rol, rol === "conductor" && nombre && nombre === F.conductorFijo(cfg(), mier) ? "" : nombre);
    S.guardar("cfg");
}
/** Lo que eligió quien no lleva los servicios pasa a Servicios en cuanto lo abre quien sí los lleva (si el hueco sigue libre). */
export function pasarAServicios() {
    let cambio = false;
    for (const [mier, s] of Object.entries(cfg().finde?.semanas || {})) {
        if (!(s.presidente || s.lector) || !llevoServicios(mier))
            continue;
        for (const rol of ["presidente", "lector"]) {
            const nombre = s[rol];
            if (!nombre)
                continue;
            if (!enServicios(mier, rol).trim() && !(rol === "lector" && esVisita(mier)))
                ponerQuien(mier, rol, nombre);
            else
                F.ponerFinde(cfg(), mier, rol, "");
            cambio = true;
        }
    }
    if (cambio)
        S.guardar("cfg");
}
function temaDe(mier) {
    const mano = F.datosFinde(cfg(), mier).tema;
    const jw = ((cfg().atalaya_temas || {})[idiomaActual()] || {})[mier];
    return { t: mano || jw?.t || "", d: jw?.d || 0, mano: !!mano };
}
const superintendente = () => t("Superintendente de circuito");
function discursoDe(mier) {
    const d = F.discursoFinde(cfg(), mier), D = datosDiscursos();
    const orador = d ? D.oradores.find((o) => L.clave(o.nombre) === L.clave(d.o)) : null;
    return { d, tema: d ? tituloDe(D, d.n) : "", orador: d?.o || (esVisita(mier) ? superintendente() : ""), cong: (orador?.cong || ""),
        /** 1.0.189 La congregación, también si es la propia (para verla en la pantalla). */
        deCong: d?.o ? congDeOrador(D, d.o) : "" };
}
function falta(mier, k) {
    if (k === "discurso")
        return !discursoDe(mier).orador;
    if (k === "cancion")
        return !F.datosFinde(cfg(), mier).cancion;
    if (k === "lector" && esVisita(mier))
        return false;
    return !quienEs(mier, k);
}
export const faltanFinde = (mier) => faltan(mier);
const faltan = (mier) => PARTES.filter((k) => falta(mier, k));
/** 1.0.147 Para «Esta semana»: quién preside, quién da el discurso y quién lee («null» si ese día no hay lector). */
export function resumenFinde(mier) {
    const { orador, tema } = discursoDe(mier);
    return { presidente: quienEs(mier, "presidente"), discurso: orador, tema, lector: esVisita(mier) ? null : quienEs(mier, "lector") };
}
/** 1.0.163 El fin de semana, parte a parte, para el Modo reunión: 1 h 45 min. En la visita, La Atalaya dura 30 y el superintendente da otro discurso. */
export function agendaFinde(mier) {
    const { d, tema, orador, cong } = discursoDe(mier), at = temaDe(mier), visita = esVisita(mier);
    const preside = quienEs(mier, "presidente"), lector = visita ? "" : quienEs(mier, "lector");
    const bosquejo = d ? t("Bosquejo {n}", { n: d.n }) : "";
    const res = [
        { id: "cancion1", sec: "", nota: true, tit: t("Canción {n} y oración", { n: F.datosFinde(cfg(), mier).cancion || "" }).replace("  ", " "), sub: nombreCancion(F.datosFinde(cfg(), mier).cancion), min: 5, quien: preside },
        { id: "discurso", sec: "dis", tit: tema || bosquejo || t("Discurso público"), sub: [tema ? bosquejo : "", cong].filter(Boolean).join(" · "), min: 30, quien: orador },
        { id: "cancion2", sec: "", nota: true, cancion: true, tit: t("Canción {n}", { n: "" }).trim(), min: 5, quien: "" },
        { id: "atalaya", sec: "ata", tit: at.t || t("Estudio de La Atalaya"), min: visita ? 30 : 60, quien: quienEs(mier, "conductor"), aux: lector ? t("Lector: {n}", { n: lector }) : "", auxTxt: true },
    ];
    if (visita)
        res.push({ id: "super", sec: "sup", tit: t("Discurso del superintendente"), min: 30, quien: superintendente() });
    // si nadie ha apuntado quién hace la oración final, no se reclama: no en todas las congregaciones se apunta
    const final = nombres(mier, "finde", "oracion")[1] || "";
    res.push({ id: "cancion3", sec: "", nota: true, cancion: !final, tit: t("Canción {n} y oración", { n: "" }).replace("  ", " "), min: 5, quien: final });
    return res;
}
/** 1.0.147 Abre ese fin de semana y, si se pide, con una de sus partes ya elegida. */
export function abrirFinde(mier, parte = null) {
    [estado.a, estado.m] = L.mesDeSemana(mier);
    estado.i = Math.max(0, semanasMes().indexOf(mier));
    estado.sel = parte;
    ponerReunion(mier, "finde");
    ir("finde");
    if (parte && conHoja())
        addEventListener("hashchange", () => setTimeout(abrirSemana, 0), { once: true });
}
// ---------------------------------------------------------------- el tema de La Atalaya, de jw.org
const API = "https://b.jw-cdn.org/apis/pub-media/GETPUBMEDIALINKS";
const LANG = { es: "S", va: "VLC" };
/** Cómo va cada número en esta sesión, para no pedirlo una y otra vez. */
const pedidos = new Map();
const clavePedido = () => `${idiomaActual()}:${F.numeroAtalaya(estado.a, estado.m)}`;
async function traerTemas(aMano = false) {
    const idioma = idiomaActual(), numero = F.numeroAtalaya(estado.a, estado.m), k = clavePedido();
    if (pedidos.get(k) === "buscando" || (!aMano && pedidos.has(k)))
        return;
    pedidos.set(k, "buscando");
    if (aMano)
        refrescar();
    try {
        const q = new URLSearchParams({ pub: "w", issue: numero, output: "json", fileformat: "MP3", alllangs: "0", langwritten: LANG[idioma], txtCMSLang: LANG[idioma] });
        const r = await fetch(`${API}?${q}`);
        if (!r.ok && r.status !== 404)
            throw new Error("jw.org " + r.status);
        const temas = r.ok ? F.temasDeNumero(await r.json(), numero) : {};
        const hay = Object.keys(temas).length > 0;
        pedidos.set(k, hay ? "bien" : "sin");
        if (hay) {
            const todos = (cfg().atalaya_temas ||= {});
            todos[idioma] = { ...(todos[idioma] || {}), ...temas };
            S.guardar("cfg");
        }
    }
    catch (e) {
        pedidos.set(k, "error");
        if (navigator.onLine)
            S.registrarError(e, "tema de La Atalaya");
    }
    // sin quitarle el cursor a quien esté escribiendo
    if (document.body.dataset.pag === "finde" && !document.activeElement?.matches("input, textarea"))
        refrescar();
}
function textoSinTema() {
    const e = pedidos.get(clavePedido());
    return !e || e === "buscando" ? t("Buscando el tema en jw.org…") : e === "sin" ? t("jw.org aún no lo ha publicado") : t("No he podido conectar con jw.org");
}
// ---------------------------------------------------------------- quién puede: libre y que más tiempo lleva, primero
function enOtraCosa(mier, rol, nombre) {
    const k = L.clave(nombre), es = (n) => !!n && L.clave(n) === k;
    if (rol !== "presidente" && es(quienEs(mier, "presidente")))
        return t("Ese día preside");
    if (es(discursoDe(mier).orador))
        return t("Ese día da el discurso");
    if (rol !== "conductor" && es(quienEs(mier, "conductor")))
        return t("Ese día conduce La Atalaya");
    if (rol !== "lector" && es(quienEs(mier, "lector")))
        return t("Ese día lee La Atalaya");
    return "";
}
function posibles(mier, rol) {
    let lista;
    if (rol === "conductor") {
        const semanas = Object.entries(cfg().finde?.semanas || {});
        const ultima = (n) => semanas.filter(([f, s]) => f < mier && s.conductor && L.clave(s.conductor) === L.clave(n)).map(([f]) => f).sort().at(-1) || "";
        lista = S.datos.hermanos.lista.filter((h) => h.sexo === "H" && h.privilegio === "anciano" && h.activo !== false && !h.situacion)
            .map((h) => ({ h, u: ultima(h.nombre) })).sort((x, y) => x.u.localeCompare(y.u) || x.h.nombre.localeCompare(y.h.nombre))
            .map(({ h, u }) => ({ h, info: { estado: "libre" }, texto: u ? t("La condujo el {f}", { f: L.fechaCorta(fechaDe(u), idiomaActual()) }) : t("Anciano") }));
    }
    else {
        lista = candidatos(mier, rol === "presidente" ? "finde" : "semana", rol === "presidente" ? "oracion" : "atalaya", 0)
            .map((x) => ({ h: x.h, info: { estado: x.est }, texto: x.info.join(" · ") }));
    }
    for (const x of lista) {
        const motivo = L.fueraEntre(x.h, fechaDe(mier)) || !L.semanaDisponible(x.h, mier) ? t("Estará fuera ese día") : enOtraCosa(mier, rol, x.h.nombre);
        if (motivo) {
            x.info.estado = "ocupado";
            x.texto = motivo;
        }
    }
    const orden = { libre: 0, cerca: 1, ocupado: 2 };
    return lista.sort((x, y) => orden[x.info.estado] - orden[y.info.estado]); // lo demás se queda en el orden que traía
}
async function rellenar(semanas) {
    let n = 0;
    for (const mier of semanas) {
        if (Sem.sinReunion(mier, "finde"))
            continue;
        for (const rol of ["conductor", "lector", "presidente"]) {
            if (!falta(mier, rol))
                continue;
            const x = posibles(mier, rol).find((c) => c.info.estado !== "ocupado");
            if (!x)
                continue;
            ponerQuien(mier, rol, x.h.nombre);
            n++;
            await new Promise((ok) => setTimeout(ok, 0)); // lo ya repartido cuenta para el siguiente
        }
    }
    refrescar();
    toast(n ? t("He puesto {n} nombres.", { n }) : t("No hay huecos que pueda rellenar."), n ? { accion: { texto: t("Deshacer"), fn: deshacer } } : {});
}
function deshacer() {
    if (!S.deshacer())
        return;
    refrescar();
    toast(t("Hecho: está como antes."));
}
// ---------------------------------------------------------------- la página
const semanasMes = () => L.miercolesDelMes(estado.a, estado.m);
const semana = () => semanasMes()[estado.i];
function irA(mier) {
    [estado.a, estado.m] = L.mesDeSemana(mier);
    estado.i = Math.max(0, semanasMes().indexOf(mier));
    estado.sel = null;
    ponerReunion(mier, "finde");
    refrescar();
}
/** El primer fin de semana que aún no ha pasado. */
function proximo() {
    const mier = Sem.miercolesDe(L.hoyIso());
    return fechaDe(mier) >= L.hoyIso() ? mier : L.masDias(mier, 7);
}
export function paginaFinde(cont) {
    if (!estado.a) {
        [estado.a, estado.m] = L.mesDeSemana(proximo());
        estado.i = Math.max(0, semanasMes().indexOf(proximo()));
    }
    if (esMovil()) {
        // 1.0.186: en el teléfono, la semana es la que se abrió en la agenda
        const suya = entrarEn("finde");
        if (suya !== semana()) {
            [estado.a, estado.m] = L.mesDeSemana(suya);
            estado.i = Math.max(0, semanasMes().indexOf(suya));
            estado.sel = null;
        }
    }
    else
        cambioReunion(cont, "finde");
    const mier = semana(), id = idiomaActual(), sin = Sem.sinReunion(mier, "finde");
    const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Reunión fin de semana"))}</h1></div>
    <div class="meses-nav" role="group" aria-label="${esc(t("Mes"))}"></div>
    <div class="semana-nav" role="group" aria-label="${esc(t("Semana"))}"></div></div>`);
    botonesMeses($(".meses-nav", barra));
    const dias = id === "va" ? L.DIAS_VA : L.DIAS;
    semanasMes().forEach((x, i) => {
        const f = fechaDe(x), vecina = i === estado.i - 1 ? "ant" : i === estado.i + 1 ? "sig" : "";
        const b = el(`<button type="button" class="${i === estado.i ? "activa" : ""}" ${vecina ? `data-a="${vecina}"` : ""} ${i === estado.i ? `aria-current="true"` : ""}
      aria-label="${esc(L.fechaCorta(f, id))}">${esc(L.may(dias[L.diaSemana(f)]).slice(0, 3))} ${L.partes(f).d}</button>`);
        b.onclick = () => irA(x);
        $(".semana-nav", barra).appendChild(b);
    });
    if (esMovil()) {
        const n0 = estado.a * 12 + estado.m - 1;
        const todas = [...Array(13).keys()].map((k) => n0 - 6 + k).flatMap((n) => {
            const a = Math.floor(n / 12), m = (n % 12) + 1;
            return L.miercolesDelMes(a, m).map((x) => ({ valor: x, texto: L.fechaCorta(fechaDe(x), id), grupo: `${L.may(L.mesTxt(m, id))} ${a}` }));
        });
        const nav = navSemana(todas, mier, ...tituloReunion(mier, "finde"), irA);
        nav.dataset.titulo = "1";
        $(".meses-nav", barra).remove();
        $(".semana-nav", barra).remove();
        cont.append(barra, nav, pestanasReunion("finde"));
    }
    else
        cont.appendChild(barra);
    if (sin)
        estado.sel = null;
    const { aside, boton } = crearLateral(contenido, () => { estado.sel = null; refrescar(); abrirSemana(); });
    const columna = el(`<div class="lat-columna reunion-prog"></div>`), dos = el(`<div class="con-lateral finde-dos"></div>`);
    dos.append(columna, aside);
    if (!sin)
        columna.append(lineaAhora(opciones(mier).ahora));
    cont.append(dos, boton);
    const chips = chipsEventos(mier);
    if (chips)
        columna.appendChild(el(`<div class="opciones-semana">${chips}</div>`));
    if (sin)
        columna.appendChild(el(`<div class="carta pad semana-asamblea">${ico("atalaya")}<div><b>${esc(sin)}</b>
    <div class="suave">${esc(t("Este fin de semana no hay reunión: no hace falta poner a nadie."))}</div></div></div>`));
    else {
        const av = avisos(mier);
        if (!esMovil())
            columna.appendChild(botonModo(mier, "finde"));
        if (av)
            columna.appendChild(av);
        columna.appendChild(programa(mier));
    }
    hojaAbierta()?.pintar();
    if (semanasMes().some((x) => !temaDe(x).t))
        void traerTemas();
}
function botonesMeses(caja) {
    const n0 = estado.a * 12 + estado.m - 1, hoy = L.partes(L.hoyIso());
    const deN = (n) => [Math.floor(n / 12), (n % 12) + 1];
    const boton = (n) => {
        const [a, m] = deN(n), nombre = L.may(L.mesTxt(m, idiomaActual())), activa = n === n0;
        const b = el(`<button type="button" class="${activa ? "activa" : ""}" ${activa ? `aria-current="true"` : ""} aria-label="${esc(`${nombre} ${a}`)}">${esc(activa ? nombre : nombre.slice(0, 3))}${a !== hoy.a ? ` <small>${a}</small>` : ""}</button>`);
        b.onclick = () => irA(L.miercolesDelMes(a, m)[0]);
        return b;
    };
    for (const n of [n0 - 1, n0, n0 + 1])
        caja.appendChild(boton(n));
    const sel = el(`<select class="mes" aria-label="${esc(t("Otro mes"))}" title="${esc(t("Otro mes"))}"><option value="">${esc(t("Otro mes"))}</option>
    ${[...Array(13).keys()].map((k) => deN(n0 - 6 + k)).map(([a, m]) => `<option value="${a}-${m}">${esc(`${L.may(L.mesTxt(m, idiomaActual()))} ${a}`)}</option>`).join("")}</select>`);
    sel.onchange = () => { if (sel.value) {
        const [a, m] = sel.value.split("-").map(Number);
        irA(L.miercolesDelMes(a, m)[0]);
    } };
    caja.appendChild(sel);
}
/** Un hermano con dos cosas ese día. */
function avisos(mier) {
    const roles = [[t("Presidente"), quienEs(mier, "presidente")], [t("Discurso público"), discursoDe(mier).orador],
        [t("Conductor de La Atalaya"), quienEs(mier, "conductor")], [t("Lector de La Atalaya"), esVisita(mier) ? "" : quienEs(mier, "lector")]];
    const porNombre = new Map();
    for (const [que, nombre] of roles)
        if (nombre) {
            const x = porNombre.get(L.clave(nombre)) || { nombre, que: [] };
            x.que.push(que);
            porNombre.set(L.clave(nombre), x);
        }
    const dobles = [...porNombre.values()].filter((x) => x.que.length > 1);
    if (!dobles.length)
        return null;
    return plegarAvisos(el(`<div class="revisa"><h3>${esc(t("Revisa este fin de semana"))}</h3>${dobles.map((x) => `<div class="aviso-fila"><span class="chip doble">${esc(t("Dos cosas"))}</span>
    <b>${esc(x.nombre)}</b> <span class="suave">${esc(x.que.join(" · "))}</span></div>`).join("")}</div>`), "finde", dobles.length);
}
function programa(mier) {
    const id = idiomaActual(), visita = esVisita(mier);
    const { d, tema, orador, deCong } = discursoDe(mier), at = temaDe(mier), cancion = F.datosFinde(cfg(), mier).cancion;
    const sinPoner = `<span class="falta">${esc(t("Falta elegir"))}</span>`;
    const nombre = (rol, nota = "") => { const n = quienEs(mier, rol); return n ? `${esc(n)}${nota ? `<small>${esc(nota)}</small>` : ""}` : sinPoner; };
    const fila = (k, titulo, sub, quien) => {
        const b = el(`<button type="button" class="prog-fila ${estado.sel === k ? "sel" : ""}" data-sel="${k}" aria-pressed="${estado.sel === k}">
      <span class="pf-t">${titulo}${sub ? `<small>${sub}</small>` : ""}</span><span class="pf-q">${quien}</span>${ico("der")}</button>`);
        b.onclick = () => { estado.sel = k; refrescar(); if (conHoja())
            abrirSemana(); };
        return b;
    };
    // 1.0.178 con la hora de inicio puesta, a qué hora empieza y termina cada parte
    const horas = horarioSeguido(agendaFinde(mier), horaReunion("finde"));
    const hora = (id) => (horas[id] ? `<b class="pf-hora">${esc(textoRango(horas[id]))}</b>` : "");
    const con = (...l) => l.filter(Boolean).join(" · ");
    const f = fechaDe(mier), dias = id === "va" ? L.DIAS_VA : L.DIAS;
    const caja = el(`<section class="carta prog-semana"><h2>${esc(`${L.may(dias[L.diaSemana(f)])}, ${L.fechaCorta(f, id)}`)}</h2></section>`);
    const fijo = quienEs(mier, "conductor") && !F.datosFinde(cfg(), mier).conductor;
    caja.append(fila("presidente", esc(t("Presidente")), "", nombre("presidente")), el(`<h3 class="prog-sec" style="--c:#6d2e5b">${esc(t("Discurso público"))}</h3>`), fila("discurso", esc(d ? tema || t("Bosquejo {n}", { n: d.n }) : t("Discurso público")), con(hora("discurso"), d ? esc(t("Bosquejo {n}", { n: d.n })) : ""), orador ? `${esc(orador)}${deCong ? `<small>${esc(deCong)}</small>` : ""}` : sinPoner), fila("cancion", esc(t("Canción del discurso")), con(hora("cancion1"), esc(nombreCancion(cancion))), cancion ? esc(t("Canción {n}", { n: cancion })) : `<span class="falta">${esc(t("Falta"))}</span>`), el(`<h3 class="prog-sec" style="--c:${COLOR}">${esc(t("Estudio de La Atalaya"))}</h3>`), fila("conductor", at.t ? esc(at.t) : `<span class="suave">${esc(textoSinTema())}</span>`, con(hora("atalaya"), esc(t("Conductor"))), nombre("conductor", fijo ? t("Siempre") : "")));
    if (!horaReunion("finde")) {
        const h = el(`<button type="button" class="btn peq enlace pf-poner-hora" data-a="poner-hora">${ico("reloj")}<span>${esc(t("Poner a qué hora empieza"))}</span></button>`);
        h.onclick = () => ponerHora(mier);
        $("h2", caja).after(h);
    }
    if (visita)
        caja.appendChild(el(`<div class="prog-fila pf-fija"><span class="pf-t">${esc(t("Lector de La Atalaya"))}</span><span class="pf-q"><span class="suave">${esc(t("Sin lectura (visita)"))}</span></span></div>`));
    else
        caja.appendChild(fila("lector", esc(t("Lector de La Atalaya")), "", nombre("lector")));
    return caja;
}
const ponerHora = (mier) => dialogoHoras({ cual: "finde", terminaA: (h) => horarioSeguido(agendaFinde(mier), h).cancion3.fin }).then(() => refrescar());
// ---------------------------------------------------------------- 1.0.178 el PDF del mes
const COLORES_PDF = { dis: [0.427, 0.18, 0.357], ata: [0.247, 0.384, 0.071], sup: [0.545, 0.157, 0.141] };
export function crearPdfFinde(a, m) {
    const id = idiomaActual(), corto = acortador(), dias = id === "va" ? L.DIAS_VA : L.DIAS;
    const secciones = { dis: t("Discurso público"), ata: t("Estudio de La Atalaya"), sup: t("Superintendente de circuito") };
    const semanas = L.miercolesDelMes(a, m).map((mier) => {
        const f = fechaDe(mier), sin = Sem.sinReunion(mier, "finde"), preside = corto(quienEs(mier, "presidente"));
        const partes = sin ? [] : agendaFinde(mier), horas = horarioSeguido(partes, horaPdf("finde"));
        return { fecha: `${L.may(dias[L.diaSemana(f)])}, ${L.fechaCorta(f, id)}`, sin: sin || "", derecha: sin || !preside ? "" : `${t("Presidente")}: ${preside}`,
            partes: partes.map((p) => {
                const atalaya = p.id === "atalaya", lector = atalaya && !esVisita(mier) ? corto(quienEs(mier, "lector")) : "";
                const quien = corto(p.quien);
                return { cancion: !!p.nota, seccion: secciones[p.sec] || "", color: COLORES_PDF[p.sec] || [0, 0, 0], titulo: p.tit, min: p.min, sub: p.sub || "", hora: textoRango(horas[p.id]),
                    // el presidente ya está arriba; en la canción del final, quien hace la oración si se ha apuntado
                    quien: p.nota ? (p.id === "cancion3" && quien ? `${t("Oración")}: ${quien}` : "") : atalaya && quien ? `${t("Conductor")}: ${quien}` : quien,
                    debajo: lector ? t("Lector: {n}", { n: lector }) : "" };
            }) };
    });
    return generarFinde({ titulo: t("Reunión fin de semana"), congregacion: cfg().congregacion || "", mes: `${L.may(L.mesTxt(m, id))} ${a}`, idioma: id, semanas });
}
function menuPdfFinde() {
    const { a, m } = estado, id = idiomaActual();
    const que = { presidente: t("Presidente"), discurso: t("Discurso público"), cancion: t("Canción del discurso"), conductor: t("Conductor de La Atalaya"), lector: t("Lector de La Atalaya") };
    const avisos = L.miercolesDelMes(a, m).filter((x) => !Sem.sinReunion(x, "finde")).flatMap((x) => faltan(x).map((k) => ({ nivel: k === "cancion" ? "aviso" : "error", semana: L.fechaCorta(fechaDe(x), id), quien: t("Falta"), texto: que[k] })));
    void ventanaPdf({ titulo: t("PDF del programa"), nombre: `${t("Reunión fin de semana")} ${L.may(L.mesTxt(m, id))} ${a}.pdf`, cual: "finde", crear: () => crearPdfFinde(a, m), avisos })
        .then(() => refrescar());
}
// ---------------------------------------------------------------- el lateral
const abrirSemana = () => abrirHoja(contenido, () => { if (estado.sel) {
    estado.sel = null;
    refrescar();
} });
const volver = () => { estado.sel = null; refrescar(); };
function contenido() {
    const mier = semana(), k = estado.sel;
    if (!k)
        return panelOpciones(opciones(mier), { ayuda: t("Toca una parte del programa para cambiarla."), ayudaMas: t("Conductor habitual, temas, quitar nombres…") });
    return k === "discurso" ? panelDiscurso(mier) : k === "cancion" ? panelCancion(mier) : panelQuien(mier, k);
}
function opciones(mier) {
    const verde = "#2c7a4b", azul = "#2c5aa0", turquesa = "#0f766e";
    const O = {
        rellenar: { a: "rellenar", icono: "varita", color: COLOR, titulo: t("Rellenar este fin de semana"), texto: t("Atril propone al presidente, al conductor y al lector."), fn: () => rellenar([mier]) },
        mes: { a: "rellenar-mes", icono: "varita", color: COLOR, titulo: t("Rellenar todo el mes"), texto: t("Presidente, conductor y lector de los fines de semana que faltan por venir."),
            fn: () => rellenar(semanasMes().filter((x) => fechaDe(x) >= L.hoyIso())) },
        pdf: { a: "pdf", icono: "pdf", color: verde, titulo: t("PDF del programa"), texto: t("Para verlo, imprimirlo o mandarlo."), fn: menuPdfFinde },
        horas: { a: "horas-partes", icono: "reloj", color: azul, titulo: t("Hora de la reunión"), fn: () => ponerHora(mier) },
        whatsapp: { a: "whatsapp", icono: "whatsapp", color: verde, titulo: t("Mandar por WhatsApp"), texto: t("El programa de este fin de semana."), fn: () => compartirTexto(textoFinde(mier)) },
        fijo: { a: "conductor-fijo", icono: "persona", color: turquesa, titulo: t("Quién conduce siempre La Atalaya"), texto: t("El anciano que la conduce todas las semanas."), fn: elegirConductorFijo },
        temas: { a: "temas", icono: "descargar", color: azul, titulo: t("Volver a buscar los temas en jw.org"), fn: () => traerTemas(true) },
        limpiar: { a: "limpiar", icono: "escoba", color: "#8b2824", titulo: t("Quitar los nombres de este fin de semana"), texto: t("El discurso se queda en Discursos."), fn: () => limpiar(mier) },
    };
    // 1.0.178 siempre en el mismo orden, como en la de entre semana
    const irA = [];
    if (veo("discursos"))
        irA.push({ a: "discursos", icono: "discurso", color: "#6d2e5b", titulo: t("Ir a Discursos"), fn: () => ir("discursos") });
    if (veo("servicios"))
        irA.push({ a: "servicios", icono: "servicios", color: "#a8770f", titulo: t("Ir a Servicios"), fn: () => ir("servicios") });
    const principales = Sem.sinReunion(mier, "finde") || fechaDe(mier) < L.hoyIso() ? [O.pdf, O.whatsapp] : [O.rellenar, O.pdf, O.whatsapp];
    if (S.puedeDeshacer())
        principales.push({ a: "deshacer", icono: "deshacer", color: turquesa, titulo: t("Deshacer el último cambio"), fn: deshacer });
    return ordenarOpciones(ahoraToca(mier, O), principales, [
        { titulo: t("Preparar el mes"), opciones: [O.rellenar, O.mes, O.temas, O.fijo].filter((o) => !principales.includes(o)) },
        { titulo: t("Cómo sale el programa"), opciones: [O.horas] },
        { titulo: t("Ir a otro apartado"), opciones: irA },
        { titulo: t("Borrar"), opciones: [O.limpiar] },
    ]);
}
function ahoraToca(mier, O) {
    const hoy = L.hoyIso(), porHacer = (x) => fechaDe(x) >= hoy && !Sem.sinReunion(x, "finde") && faltan(x).length > 0;
    if (porHacer(mier)) {
        const f = faltan(mier);
        if (f.some((k) => k === "presidente" || k === "conductor" || k === "lector"))
            return { titulo: f.length === 1 ? t("Falta 1 cosa") : t("Faltan {n} cosas", { n: f.length }),
                texto: t("Atril propone al presidente, al conductor y al lector que más tiempo llevan sin hacerlo."), opcion: O.rellenar };
        if (f.includes("discurso"))
            return { titulo: t("Falta el discurso"), texto: t("El orador y el bosquejo se guardan en Discursos."),
                opcion: { a: "poner-discurso", icono: "discurso", color: COLOR, titulo: t("Poner discurso"), fn: () => abrirDiscurso(mier) } };
        return { titulo: t("Falta la canción del discurso"), texto: t("Te la dice el orador."),
            opcion: { a: "poner-cancion", icono: "libro", color: COLOR, titulo: t("Poner la canción"), fn: () => { estado.sel = "cancion"; refrescar(); if (conHoja())
                    abrirSemana(); } } };
    }
    const otra = semanasMes().find((x) => x !== mier && porHacer(x)) || (fechaDe(mier) < hoy ? proximo() : "");
    if (otra)
        return { titulo: Sem.sinReunion(mier, "finde") ? t("Este fin de semana no hay reunión") : fechaDe(mier) < hoy ? t("Este fin de semana ya ha pasado") : t("Este fin de semana está completo"),
            texto: porHacer(otra) ? t("En otro falta algo.") : "", opcion: { a: "ir-semana", icono: "der", color: COLOR, titulo: t("Ir al {f}", { f: L.fechaCorta(fechaDe(otra), idiomaActual()) }), fn: () => irA(otra) } };
    return Sem.sinReunion(mier, "finde") ? null : { titulo: t("El mes está completo"), texto: t("Ya lo puedes mandar o imprimir."), opcion: O.pdf };
}
function limpiar(mier) {
    if (llevoServicios(mier))
        for (const rol of ["presidente", "lector"])
            if (enServicios(mier, rol))
                ponerQuien(mier, rol, "");
    for (const k of ["presidente", "lector", "conductor"])
        F.ponerFinde(cfg(), mier, k, "");
    S.guardar("cfg");
    refrescar();
    toast(t("He quitado los nombres."), { accion: { texto: t("Deshacer"), fn: deshacer } });
}
function abrirDiscurso(mier) {
    const d = F.discursoFinde(cfg(), mier);
    programar(d || { f: fechaDe(mier) });
}
function panelDiscurso(mier) {
    const { d, tema, orador, deCong } = discursoDe(mier), D = datosDiscursos(), f = d?.f || fechaDe(mier);
    const abrir = (o) => {
        const fn = () => (o ? programar({ ...(d || { f }), o }) : abrirDiscurso(mier));
        if (!hojaAbierta())
            return fn();
        hojaAbierta()?.d.cerrar(null);
        setTimeout(fn, 30);
    };
    const caja = el(`<div>${orador ? `<div class="lat-actual"><div><small>${esc(t("Orador"))}</small><b>${esc(orador)}</b>${deCong ? `<small class="cong-de">${esc(deCong)}</small>` : ""}
      ${d?.o ? `<small>${esc(cuandoTxt(vecesDe(D, d.o, { antesDe: f, menos: d.id })))}</small>` : ""}</div></div>` : ""}
    ${d ? `<p class="finde-tema">${esc(`${d.n}. ${tema || t("Bosquejo {n}", { n: d.n })}`)}</p>` : ""}
    <p class="suave peq">${esc(t("El orador y el bosquejo son los de Discursos: si los cambias aquí, cambian también allí."))}</p>
    <button type="button" class="btn acento" data-a="poner-discurso">${ico("discurso")}<span>${esc(d ? t("Cambiar orador o bosquejo") : t("Poner discurso"))}</span></button></div>`);
    $("button", caja).onclick = () => abrir();
    const res = [cabeceraLateral(t("Discurso público"), L.fechaCorta(f, idiomaActual()), volver), caja];
    // 1.0.189 los que más tiempo llevan sin dar un discurso aquí, con su congregación
    const l = orador ? [] : soloIdioma(oradoresPara(D, f, d?.id)).filter((x) => !x.motivo);
    if (l.length) {
        res.push(el(`<h3 class="lat-grupo">${esc(t("Más tiempo sin dar un discurso aquí"))}</h3>`), ...l.slice(0, 4).map((x) => filaElegir(x, () => abrir(x.nombre))));
        const todos = el(`<button type="button" class="btn enlace peq" data-a="ver-todos">${ico("buscar")}<span>${esc(t("Ver todos por congregaciones"))}</span></button>`);
        todos.onclick = () => abrir();
        res.push(todos);
    }
    return res;
}
const campo = (etq, nodo) => { const c = el(`<label class="campo"><span>${esc(etq)}</span></label>`); c.appendChild(nodo); return c; };
/** Guarda lo escrito y pone al día el programa sin tocar el lateral (para no perder el cursor). */
function escribir(mier, k, valor) {
    F.ponerFinde(cfg(), mier, k, valor.trim());
    S.guardar("cfg");
    document.querySelector("#pagina .prog-semana")?.replaceWith(programa(mier));
}
function panelCancion(mier) {
    const i = el(`<input type="number" class="finde-cancion" min="1" max="999" inputmode="numeric" placeholder="${esc(t("Número"))}" value="${esc(F.datosFinde(cfg(), mier).cancion || "")}">`);
    const nom = el(`<p class="cancion-nom" aria-live="polite"></p>`);
    const ponerNombre = () => { nom.innerHTML = htmlCancion(i.value); };
    i.oninput = () => { escribir(mier, "cancion", i.value); ponerNombre(); };
    ponerNombre();
    alLlegarCanciones(i, () => { ponerNombre(); document.querySelector("#pagina .prog-semana")?.replaceWith(programa(mier)); });
    const caja = el(`<div class="lat-campos" style="margin-top:12px"></div>`);
    caja.append(campo(t("Número de la canción"), i), nom, el(`<p class="suave peq" style="margin:0">${esc(t("La que se canta al empezar. La elige el orador."))}</p>`));
    return [cabeceraLateral(t("Canción del discurso"), "", volver), caja];
}
function panelQuien(mier, rol) {
    const titulo = { presidente: t("Presidente"), conductor: t("Conductor de La Atalaya"), lector: t("Lector de La Atalaya") }[rol];
    const res = [cabeceraLateral(titulo, L.fechaCorta(fechaDe(mier), idiomaActual()), volver)];
    const actual = quienEs(mier, rol), fijo = F.conductorFijo(cfg(), mier);
    const esFijo = rol === "conductor" && !!fijo && !F.datosFinde(cfg(), mier).conductor;
    const deServicios = rol !== "conductor" && !!enServicios(mier, rol).trim();
    const elegir = (nombre) => {
        ponerQuien(mier, rol, nombre);
        if (nombre && hojaAbierta())
            hojaAbierta()?.d.cerrar(null);
        else
            refrescar();
    };
    if (actual) {
        const bloqueado = deServicios && !llevoServicios(mier);
        const a = el(`<div class="lat-actual" style="margin-top:12px"><div><small>${esc(esFijo ? t("Siempre") : deServicios ? t("Está en Servicios") : t("Ahora está"))}</small><b>${esc(actual)}</b></div>
      ${esFijo || bloqueado ? "" : `<button type="button" class="btn peq peligro" data-a="vaciar">${esc(rol === "conductor" && fijo ? t("Volver al de siempre") : t("Quitar"))}</button>`}</div>`);
        const q = a.querySelector("button");
        if (q)
            q.onclick = () => elegir("");
        res.push(a);
        if (bloqueado) {
            res.push(el(`<p class="suave peq">${esc(t("Lo ha puesto quien lleva los servicios. Si hay que cambiarlo, díselo."))}</p>`));
            return res;
        }
    }
    res.push(el(`<h3 class="lat-grupo">${esc(esFijo ? t("Solo este día, otro hermano") : actual ? t("Cambiar por") : t("Te recomiendo"))}</h3>`));
    const lista = posibles(mier, rol), otros = lista.filter((x) => L.clave(x.h.nombre) !== L.clave(actual));
    otros.slice(0, 3).forEach((x, i) => {
        const recomendado = i === 0 && !actual && x.info.estado === "libre";
        const b = el(`<button type="button" class="lat-persona ${recomendado ? "recomendada" : ""}">${esMovil() ? `<i class="lat-ini">${esc(iniciales(x.h.nombre))}<i class="punto ${x.info.estado}"></i></i>` : `<i class="punto ${x.info.estado}"></i>`}
      <span><b>${esc(x.h.nombre)}</b><small>${esc(x.texto)}</small></span>${recomendado ? `<span class="lat-chip">${esc(t("Recomendado"))}</span>` : ""}</button>`);
        b.onclick = () => elegir(x.h.nombre);
        res.push(b);
    });
    if (!otros.length && !actual)
        res.push(el(`<p class="suave peq">${esc(t("Nadie puede hacer esta parte. Revisa en Hermanos quién puede hacer cada cosa."))}</p>`));
    const todos = el(`<button type="button" class="btn enlace peq" data-a="ver-todos">${ico("buscar")}<span>${esc(esMovil() ? t("Buscar a otro hermano") : t("Ver todos o escribir un nombre"))}</span></button>`);
    todos.onclick = () => elegirDeLista(lista, esFijo ? "" : actual, titulo).then((v) => { if (typeof v === "string")
        elegir(v); });
    res.push(todos);
    if (rol === "conductor")
        res.push(...camposAtalaya(mier));
    else
        res.push(el(`<p class="suave peq">${esc(rol === "lector" ? t("Es el mismo lector que en Servicios: si lo cambias en un sitio, cambia en los dos.") : t("Es el mismo presidente que en Servicios: si lo cambias en un sitio, cambia en los dos."))}</p>`));
    return res;
}
function camposAtalaya(mier) {
    const actual = quienEs(mier, "conductor"), tema = temaDe(mier);
    const res = [];
    if (actual && actual !== F.conductorFijo(cfg(), mier)) {
        const b = el(`<button type="button" class="btn peq finde-siempre" data-a="siempre">${ico("persona")}<span>${esc(t("Que la conduzca siempre {n}", { n: actual }))}</span></button>`);
        b.onclick = () => {
            F.ponerConductorFijo(cfg(), actual, mier);
            F.ponerFinde(cfg(), mier, "conductor", "");
            S.guardar("cfg");
            refrescar();
            toast(t("Desde ahora la conduce {n}. Lo puedes cambiar en las opciones.", { n: actual }), { accion: { texto: t("Deshacer"), fn: deshacer } });
        };
        res.push(b);
    }
    const caja = el(`<div class="lat-campos"></div>`);
    const i = el(`<textarea rows="3" placeholder="${esc(tema.t ? "" : textoSinTema())}"></textarea>`);
    i.value = tema.t;
    i.oninput = () => escribir(mier, "tema", i.value);
    caja.appendChild(campo(t("Tema"), i));
    if (tema.d)
        caja.appendChild(el(`<a class="btn peq enlace" target="_blank" rel="noopener noreferrer" href="https://www.jw.org/finder?wtlocale=${LANG[idiomaActual()]}&docid=${tema.d}">${ico("libro")}<span>${esc(t("Ver el artículo en jw.org"))}</span></a>`));
    if (tema.mano || !tema.t) {
        const b = el(`<button type="button" class="btn peq" data-a="tema-jw">${ico("descargar")}<span>${esc(t("Usar el tema de jw.org"))}</span></button>`);
        b.onclick = () => { F.ponerFinde(cfg(), mier, "tema", ""); S.guardar("cfg"); if (temaDe(mier).t)
            refrescar();
        else
            void traerTemas(true); };
        caja.appendChild(b);
    }
    return [...res, el(`<h3 class="lat-grupo">${esc(t("Estudio de La Atalaya"))}</h3>`), caja];
}
export function textoFinde(mier) {
    const id = idiomaActual(), f = fechaDe(mier), dias = id === "va" ? L.DIAS_VA : L.DIAS;
    const l = [`*${L.may(dias[L.diaSemana(f)])}, ${L.fechaCorta(f, id)}*`];
    const sin = Sem.sinReunion(mier, "finde");
    if (sin)
        return `${l[0]}\n${sin}`;
    const add = (etq, v) => { if (v)
        l.push(`${etq}: ${v}`); };
    const { d, tema, orador, cong } = discursoDe(mier);
    add(t("Presidente"), quienEs(mier, "presidente"));
    l.push(`\n_${t("Discurso público")}_`);
    if (d)
        l.push(tema || t("Bosquejo {n}", { n: d.n }));
    add(t("Orador"), orador + (orador && cong ? ` (${cong})` : ""));
    const can = F.datosFinde(cfg(), mier).cancion;
    add(t("Canción"), can && [can, nombreCancion(can)].filter(Boolean).join(". "));
    l.push(`\n_${t("Estudio de La Atalaya")}_`);
    if (temaDe(mier).t)
        l.push(temaDe(mier).t);
    add(t("Conductor"), quienEs(mier, "conductor"));
    if (!esVisita(mier))
        add(t("Lector"), quienEs(mier, "lector"));
    return l.join("\n");
}
// ---------------------------------------------------------------- Ajustes: quién la conduce siempre
/** 1.0.180: se elige aquí mismo (quien prepara la reunión no tiene los ajustes de la congregación). */
function elegirConductorFijo() {
    const cuerpo = el(`<label class="campo"><span>${esc(t("Conduce siempre La Atalaya"))}</span><select data-k="conductor_atalaya"></select></label>`);
    llenarConductorFijo($("select", cuerpo));
    dialogo({ titulo: t("Quién conduce siempre La Atalaya"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento", valor: null }], alCerrar: () => refrescar() });
}
export function llenarConductorFijo(sel) {
    const s = sel, desde = Sem.miercolesDe(L.hoyIso()), actual = F.conductorFijo(cfg(), desde);
    const ancianos = S.datos.hermanos.lista.filter((h) => h.sexo === "H" && h.privilegio === "anciano" && h.activo !== false && !h.situacion).map((h) => h.nombre);
    if (actual && !ancianos.includes(actual))
        ancianos.push(actual);
    s.innerHTML = `<option value="">${esc(t("Nadie fijo"))}</option>` + ancianos.sort((a, b) => a.localeCompare(b)).map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
    s.value = actual;
    s.onchange = () => { F.ponerConductorFijo(cfg(), s.value, desde); S.guardar("cfg"); toast(t("Guardado.")); };
}

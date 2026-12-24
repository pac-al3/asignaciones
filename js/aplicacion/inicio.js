// Inicio: de un vistazo, la próxima reunión, lo que falta por hacer y los atajos.
import * as L from "../comun/logica.js";
import * as N from "../datos/nube.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, esMovil } from "../comun/ui.js";
import { apartados, abrirApartados } from "./mas.js";
import { ir, veo, cambio, perfil, misTareas } from "../app.js";
import { abrirRecordatorios, pendientes, semanaQueViene } from "../reunion/recordatorios.js";
import { hojitaHecha } from "../reunion/hojitas.js";
import { tardeCuantos, mesesAviso, faltaReservarVisita, reservarVisita } from "../territorios/territorios.js";
import * as T from "../territorios/terr.js";
import { quienSoy, loQueMeToca, elegirQuienSoy } from "./yo.js";
import { alguienNoPuede } from "../reunion/sustituciones.js";
import * as RD from "../hermanos/revisar-datos.js";
import { acceso } from "../hermanos/permisos-hermanos.js";
import { tarjetaPreparar } from "./preparar.js";
import { carpetaPidePermiso, guardarEnCarpetaAhora } from "../datos/avisos.js";
import { abrirFinde, resumenFinde } from "../reunion/finde.js";
import { verReunion } from "../reunion/ver-reunion.js";
import { cajaCambiosRecientes } from "../reunion/coordinar.js";
const cfg = () => S.datos.cfg;
const diaE = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 5);
const DIAS_ES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const DIAS_VA = ["dilluns", "dimarts", "dimecres", "dijous", "divendres", "dissabte", "diumenge"];
/** El miércoles (clave) de la próxima reunión que aún no ha pasado. */
function proximaSemana(hoy) {
    let mier = Sem.miercolesDe(hoy);
    for (let i = 0; i < 4; i++, mier = L.masDias(mier, 7)) {
        if (Sem.asamblea(mier))
            continue;
        if (L.diaFinde(mier, diaF()) >= hoy)
            return mier;
    }
    return Sem.miercolesDe(L.masDias(hoy, 7));
}
function fechaEntre(mier) {
    return Sem.visita(mier) ? L.masDias(mier, -1) : L.masDias(mier, diaE() - 2);
}
function diaTxt(iso) {
    const d = L.partes(iso), va = idiomaActual() === "va";
    const dia = (va ? DIAS_VA : DIAS_ES)[L.diaSemana(iso)];
    return va ? `${dia} ${d.d} ${L.deMes(d.m, "va")}` : `${dia} ${d.d} de ${L.mesTxt(d.m, "es")}`;
}
function cuandoTxt(iso, hoy) {
    const n = L.diasEntre(hoy, iso);
    if (n === 0)
        return t("hoy");
    if (n === 1)
        return t("mañana");
    return t("en {n} días", { n });
}
// 1.0.79: lo que se calcula una vez por pantalla (Esta semana y los números del menú lo piden a la vez)
const cachePantalla = new Map();
function unaVez(k, fn) {
    const n = window.__nPinta || 0, c = cachePantalla.get(k);
    if (c && c.n === n)
        return c.r;
    const r = fn();
    cachePantalla.set(k, { n, r });
    setTimeout(() => cachePantalla.delete(k), 0);
    return r;
}
const usoC = (progs) => unaVez("uso", () => L.usoPorPersona(progs, S.datos.historial));
const rolesC = (progs) => unaVez("roles", () => L.rolesPorPersona(progs, S.datos.historial));
/** 1.0.147 Lo que le falta a una semana: partes, y servicios de cada reunión. */
function huecosSemana(mier) {
    const r = { partes: Sem.partesSinNadie(Sem.semanaDe(mier)), entre: 0, finde: 0 };
    const sv = S.datos.servicios[mier] || {};
    const sinEntre = !!Sem.sinReunion(mier, "entre"), sinFinde = !!Sem.sinReunion(mier, "finde"); // 1.0.165: sin reunión no falta nadie
    if (sinEntre && sinFinde)
        return r;
    for (const pu of L.PUESTOS_SEMANA) {
        if (pu === "atalaya" && (sv.sin_atalaya || sinFinde))
            continue;
        for (const cual of L.cualesPuesto(pu, cfg())) { // 1.0.100: o cada reunión por separado
            if ((cual === "entre" && sinEntre) || (cual === "finde" && sinFinde))
                continue;
            const ns = (cual === "finde" ? sv.finde || {} : sv)[pu] || [];
            for (let j = 0; j < (L.cuantos(cfg())[pu] ?? 1); j++)
                if (!(ns[j] || "").trim())
                    r[pu === "atalaya" || cual === "finde" ? "finde" : "entre"]++;
        }
    }
    return r;
}
/** Las próximas cuatro semanas que aún no han pasado. */
const semanasCerca = (hoy) => [0, 7, 14, 21].map((n) => L.masDias(Sem.miercolesDe(hoy), n)).filter((mier) => !Sem.asamblea(mier) && L.diaFinde(mier, diaF()) >= hoy);
/** ¿Lleva las hojitas sin preparar el programa? (cambia la reunión, pero no se le reclama lo que falta) */
const soloHojitas = () => misTareas().includes("hojitas") && !misTareas().includes("reunion");
/** Lo que falta en las próximas cuatro semanas. */
function porHacer(hoy) {
    return unaVez("porHacer" + hoy, () => porHacerYa(hoy));
}
function porHacerYa(hoy) {
    const items = [];
    // programa del mes que viene
    const { a, m, d } = L.partes(hoy);
    const [sa, sm] = m === 12 ? [a + 1, 1] : [a, m + 1];
    const dondePrograma = cambio("reunion") && !soloHojitas() ? "reunion" : veo("hojitas") ? "hojitas" : "servicios";
    const txtProg = perfil() === "servicios" ? t("El PDF que prepara el hermano de la reunión: así nadie tiene servicio la semana que tiene parte.")
        : perfil() === "hojitas" ? t("El PDF con los nombres: salen las hojitas y los recordatorios.") : t("Así lo tienes listo con tiempo.");
    const conReunion = ["reunion", "hojitas", "servicios"].some(cambio);
    if (conReunion && !S.programa(a, m))
        items.push({ paso: "programa", ico: "reunion", color: "#2c5aa0", pag: dondePrograma, tit: t("Añade el programa de {m}", { m: L.mesTxt(m, idiomaActual()) }), txt: txtProg, fn: () => ir(dondePrograma) });
    else if (conReunion && d >= 12 && !S.programa(sa, sm))
        items.push({ paso: "programa", ico: "reunion", color: "#2c5aa0", pag: dondePrograma, tit: t("Añade el programa de {m}", { m: L.mesTxt(sm, idiomaActual()) }), txt: txtProg, fn: () => ir(dondePrograma) });
    // partes sin nadie
    let partes = 0, serv = 0;
    for (const mier of semanasCerca(hoy)) {
        const h = huecosSemana(mier);
        partes += h.partes;
        serv += h.entre + h.finde;
    }
    if (partes && cambio("reunion") && !soloHojitas())
        items.push({ paso: "partes", n: partes, pag: "reunion", ico: "varita", color: "#a8770f", tit: t("Faltan {n} partes por asignar", { n: partes }), txt: t("En las próximas semanas. «Rellenar» lo hace por ti."), fn: () => ir("reunion") });
    if (serv && cambio("servicios"))
        items.push({ paso: "servicios", n: serv, pag: "servicios", ico: "servicios", color: "#2e6b78", tit: t("Faltan {n} servicios", { n: serv }), txt: t("Acomodadores, micros, vídeo, sonido…"), fn: () => ir("servicios") });
    if (veo("hojitas")) {
        // hojitas sin mandar de las reuniones de las próximas 3 semanas
        let nh = 0;
        const lim = L.masDias(hoy, 21);
        const desde = L.masDias(hoy, -10).slice(0, 7), hasta = lim.slice(0, 7);
        for (const p of S.todosLosProgramas()) {
            const ym = `${p.anio}-${String(p.mes).padStart(2, "0")}`;
            if (ym < desde || ym > hasta)
                continue;
            for (const x of L.aAsignaciones(p, p.idioma || "es")) {
                const f = L.diaReunion(x.fecha, x.visita, diaE());
                if (f >= hoy && f <= lim && !hojitaHecha(x))
                    nh++;
            }
        }
        if (nh)
            items.push({ paso: "hojitas", n: nh, pag: "hojitas", ico: "hojitas", color: "#2c7a4b", tit: t("{n} hojitas por mandar", { n: nh }), txt: t("De las próximas tres semanas."), fn: () => ir("hojitas") });
    }
    const rec = veo("hojitas") ? pendientes(semanaQueViene(hoy)) : 0;
    if (rec)
        items.push({ paso: "recordatorios", n: rec, pag: "hojitas", ico: "whatsapp", color: "#2c7a4b", tit: t("{n} recordatorios por mandar", { n: rec }), txt: t("Para la semana que viene."), fn: () => abrirRecordatorios() });
    if (veo("territorios")) {
        const n = tardeCuantos(hoy);
        if (faltaReservarVisita(hoy))
            items.push({ paso: "territorios", pag: "territorios", ico: "estrella", color: "#5b3a99", tit: t("Aparta dos territorios para la visita"), txt: t("Para el superintendente y su esposa."), fn: () => reservarVisita() });
        if (n)
            items.push({ paso: "territorios", n, pag: "territorios", ico: "mapa", color: "#6b4f2a", tit: (n === 1 ? t("Un territorio lleva más de {m} meses", { m: mesesAviso() }) : t("{n} territorios llevan más de {m} meses", { n, m: mesesAviso() })), txt: t("Quizá toque preguntar cómo van."), fn: () => ir("territorios", "tarde") });
    }
    const piden = N.peticiones().length; // 1.0.171: solo al responsable
    if (piden)
        items.unshift({ paso: "permisos", n: piden, pag: "enlinea", ico: "candado", color: "#2b4f9e", tit: piden === 1 ? t("Una persona espera tu permiso") : t("{n} personas esperan tu permiso", { n: piden }), txt: t("Mira lo que pide y acéptalo o cámbialo."), fn: () => ir("enlinea") });
    if (!S.datos.hermanos.lista.length && acceso().todo)
        items.unshift({ paso: "hermanos", pag: "hermanos", ico: "hermanos", color: "#5b3a99", tit: t("Añade a los hermanos"), txt: t("Es lo primero: con ellos se reparte todo."), fn: () => ir("hermanos") });
    return items;
}
/** 1.0.81 Para los avisos del móvil: lo que falta hoy, en frases cortas. */
export function resumenPorHacer(hoy) {
    return porHacerYa(hoy).filter((it) => it.paso !== "hermanos").map((it) => it.tit);
}
/** 1.0.81 Avisos con fecha para los próximos días (los enseña el service worker aunque no se abra Atril). */
export function pendientesSemanas(hoy) {
    const r = [], id = idiomaActual();
    if (veo("hojitas")) {
        const porDia = new Map();
        const lim = L.masDias(hoy, 35);
        for (const p of S.todosLosProgramas())
            for (const x of L.aAsignaciones(p, p.idioma || "es")) {
                const f = L.diaReunion(x.fecha, x.visita, diaE());
                if (f > hoy && f <= lim && !hojitaHecha(x))
                    porDia.set(f, (porDia.get(f) || 0) + 1);
            }
        for (const [f, n] of porDia)
            r.push({ fecha: L.masDias(f, -10), titulo: t("{n} hojitas por mandar", { n }), texto: t("Para la reunión del {f}.", { f: L.fechaCorta(f, id) }) });
    }
    if (["reunion", "hojitas", "servicios"].some(cambio)) {
        const { a, m } = L.partes(hoy);
        const [sa, sm] = m === 12 ? [a + 1, 1] : [a, m + 1];
        if (!S.programa(sa, sm))
            r.push({ fecha: `${a}-${String(m).padStart(2, "0")}-12`, titulo: t("Añade el programa de {m}", { m: L.mesTxt(sm, id) }), texto: t("Así lo tienes listo con tiempo.") });
    }
    return r;
}
/** Para el punto rojo del menú y los cuadros del móvil: lo que falta en cada apartado (n, si se puede contar). */
export function pendientesPorPagina() {
    const r = {};
    try {
        for (const it of porHacer(L.hoyIso())) {
            if (!it.pag)
                continue;
            const x = r[it.pag] || (r[it.pag] = { n: 0, algo: false });
            x.algo = true;
            if (it.paso !== "recordatorios")
                x.n += it.n || 0; // los recordatorios van en su paso, no en el número de Hojitas
        }
        // 1.0.177: el fin de semana que viene, sin presidente, discurso o lector
        const hoy = L.hoyIso(), esta = Sem.miercolesDe(hoy), mier = L.diaFinde(esta, diaF()) >= hoy ? esta : L.masDias(esta, 7);
        if (veo("finde") && S.datos.hermanos.lista.length && !Sem.sinReunion(mier, "finde")) {
            const f = resumenFinde(mier);
            if (!f.presidente || !f.discurso || f.lector === "")
                r.finde = { n: 0, algo: true };
        }
    }
    catch (e) {
        S.registrarError(e, "pendientes del menú");
    }
    return r;
}
const icoFila = (i, color) => `<span class="sem-ico" style="--c:${color}">${ico(i)}</span>`;
/** Lo que se ha dejado abierto en «Esta semana» sigue abierto al volver a pintar la página. */
const abiertos = new Set();
/** Una línea que se abre con un toque. */
function plegable(k, icono, tit, sub, nodo, urgente = false) {
    const d = el(`<details class="sem-pl" data-pl="${k}" ${abiertos.has(k) ? "open" : ""}><summary class="sem-fila">${icoFila(icono, "#5f6b7a")}
    <span class="esp"><b>${esc(tit)}</b><small class="${urgente ? "falta" : ""}">${esc(sub)}</small></span><span class="sem-fl">${ico("der")}</span></summary></details>`);
    d.appendChild(nodo);
    d.ontoggle = () => { if (!d.isConnected)
        return; if (d.open)
        abiertos.add(k);
    else
        abiertos.delete(k); };
    return d;
}
/** 1.0.172 En el móvil, cada reunión en una línea: el día, si falta algo y un solo botón. */
function reunionMovil(cual, n, dia, paso, esHoy, sin, filas, ver, modo, cuando = "") {
    const faltan = filas.filter((f) => f.falta), primera = paso ? undefined : faltan.find((f) => f.fn);
    const estado = sin || (paso ? t("Ya ha sido") : cuando ? cuando : faltan.length === 1 ? t("Falta: {q}", { q: faltan[0].tit }) : faltan.length ? t("Faltan {n} cosas", { n: faltan.length }) : t("Todo puesto"));
    const c = el(`<section class="carta sr sem-reunion" data-reunion="${cual}" style="--c:${cual === "entre" ? "#2c5aa0" : "#3f6212"}"><span class="sem-num">${n}<small>${esc(dia.slice(0, 3))}</small></span>
    <div class="esp"><h2>${esc(cual === "entre" ? t("Entre semana") : t("Fin de semana"))}</h2><p class="${sin || paso || cuando ? "" : faltan.length ? "falta" : "bien"}">${esc(estado)}</p></div></section>`);
    const [k, texto, fn] = sin ? [] : primera ? ["completar", t("Completar"), primera.fn] : esHoy && modo ? ["abrir-modo", t("Empezar"), modo] : ver ? ["ver-reunion", t("Abrir"), ver] : [];
    if (fn) {
        const b = el(`<button type="button" class="btn" data-a="${k}">${esc(texto)}</button>`);
        b.onclick = fn;
        c.appendChild(b);
    }
    return c;
}
/** 1.0.172 En el móvil, los apartados en cuadros grandes, cada uno de su color y con lo que le falta. */
function cuadros() {
    const l = apartados().filter(([k]) => veo(k)), orden = ["modo", "reunion", "hojitas", "servicios", "territorios", "discursos", "ppoc", "hermanos"];
    // 1.0.177: «Mis horas», siempre: es de cada uno
    const mios = [...orden.map((k) => l.find((x) => x[0] === k)).filter((x) => !!x), ...l.filter(([k]) => !orden.includes(k) && k !== "finde" && k !== "mishoras")].slice(0, 8);
    mios.push(...l.filter(([k]) => k === "mishoras"));
    const pend = pendientesPorPagina();
    const c = el(`<div class="cuadros"></div>`);
    for (const [k, icono, color, tit] of mios) {
        const n = pend[k]?.n;
        const b = el(`<button type="button" data-cuadro="${k}" style="--c:${color}">${ico(icono)}<span>${esc(k === "reunion" ? t("Reunión") : k === "ppoc" ? t("Predicación") : tit)}</span>${n ? `<i>${esc(t("faltan {n}", { n }))}</i>` : ""}</button>`);
        b.onclick = () => ir(k);
        c.appendChild(b);
    }
    const mas = el(`<button type="button" data-cuadro="mas" style="--c:#5c6b73">${ico("menu")}<span>${esc(t("Todo lo demás"))}</span></button>`);
    mas.onclick = () => abrirApartados();
    c.appendChild(mas);
    return c;
}
/** Las dos reuniones de la semana: quién preside, qué falta y dónde se pone. */
function tarjetasReuniones(mier, hoy) {
    const res = [], h = huecosSemana(mier), id = idiomaActual();
    let destacado = false;
    const conModo = ["reunion", "hojitas", "servicios"].some(cambio);
    const movil = esMovil();
    const tarjeta = (cual, fecha, filas, ver, modo = false) => {
        const d = L.partes(fecha), paso = fecha < hoy, sin = Sem.sinReunion(mier, cual);
        const dia = (id === "va" ? DIAS_VA : DIAS_ES)[L.diaSemana(fecha)];
        const c = el(`<section class="carta sem-caja sem-reunion" data-reunion="${cual}"><div class="sem-dia"><span class="sem-num" style="--c:${cual === "entre" ? "#2c5aa0" : "#3f6212"}">${d.d}<small>${esc(dia.slice(0, 3))}</small></span>
      <div><h2>${esc(cual === "entre" ? t("Entre semana") : t("Fin de semana"))}</h2><p>${esc(paso ? t("Ya ha sido") : L.may(cuandoTxt(fecha, hoy)))}</p></div></div></section>`);
        // a quien no prepara esa reunión no se le avisa de lo que falta: la lee y ya está
        const soloLeer = !(cual === "entre" ? ["reunion", "servicios"] : ["finde", "servicios", "discursos"]).some(cambio);
        if (soloLeer)
            filas = filas.filter((f) => f.tit !== t("Partes")).map((f) => ({ ...f, falta: false }));
        if (movil) {
            res.push(reunionMovil(cual, d.d, dia, paso, fecha === hoy, sin || "", filas, ver, modo ? () => { void import("../reunion/modo-reunion.js").then((M) => M.abrirModoReunion(mier, cual)); } : undefined, soloLeer ? L.may(cuandoTxt(fecha, hoy)) : ""));
            return;
        }
        res.push(c);
        if (sin) {
            c.appendChild(el(`<p class="sem-sin"><b>${esc(sin)}</b><span>${esc(t("No hay reunión."))}</span></p>`));
            return;
        }
        for (const f of filas) {
            const dentro = `<span>${esc(f.tit)}</span><b class="${f.falta ? "falta" : ""}">${esc(f.txt)}</b>`;
            const r = f.fn ? el(`<button type="button" class="sem-dato">${dentro}</button>`) : el(`<div class="sem-dato">${dentro}</div>`);
            if (f.fn)
                r.onclick = f.fn;
            c.appendChild(r);
        }
        const primera = paso ? undefined : filas.find((f) => f.falta && f.fn);
        if (!primera && !ver && !modo)
            return;
        const pie = el(`<div class="sem-pie"></div>`);
        if (primera) {
            const b = el(`<button class="btn peq ${destacado ? "" : "acento"}" data-a="completar">${esc(t("Completar"))}</button>`);
            destacado = true;
            b.onclick = primera.fn;
            pie.appendChild(b);
        }
        if (ver) {
            const b = el(`<button class="btn peq" data-a="ver-reunion">${esc(t("Ver la reunión"))}</button>`);
            b.onclick = ver;
            pie.appendChild(b);
        }
        // 1.0.163: el Modo reunión, a la vista; el día de la reunión es el botón principal
        if (modo && !paso) {
            const b = el(`<button class="btn peq ${fecha === hoy && !primera ? "acento" : ""}" data-a="abrir-modo">${ico("reloj")}<span>${esc(t("Modo reunión"))}</span></button>`);
            b.onclick = () => import("../reunion/modo-reunion.js").then((M) => M.abrirModoReunion(mier, cual));
            pie.appendChild(b);
        }
        c.appendChild(pie);
    };
    const quien = (n) => (n || "").trim() || t("Sin poner");
    const irServicios = cambio("servicios") ? () => ir("servicios") : undefined;
    const filaServicios = (n) => ({ tit: t("Servicios"), txt: n ? t("{n} sin nadie", { n }) : t("Todos puestos"), falta: !!n, fn: irServicios });
    // 1.0.181: la reunión la ven todos; quien no la prepara, solo la lee
    {
        const s = Sem.semanaDe(mier), leer = () => verReunion(mier, "entre");
        const abrir = cambio("reunion") ? () => { void import("../reunion/reunion.js").then((R) => R.abrirReunion(mier)); } : undefined;
        const filas = s
            ? [{ tit: t("Presidente"), txt: quien(s.presidente), falta: !(s.presidente || "").trim(), fn: abrir },
                { tit: t("Partes"), txt: h.partes ? t("{n} sin nadie", { n: h.partes }) : t("Todas puestas"), falta: !!h.partes, fn: abrir }]
            : [{ tit: t("Programa"), txt: t("Sin añadir"), falta: true, fn: cambio("reunion") ? () => ir("reunion") : cambio("hojitas") ? () => ir("hojitas") : irServicios }];
        if (cambio("servicios"))
            filas.push(filaServicios(h.entre));
        tarjeta("entre", fechaEntre(mier), filas, abrir || (s ? leer : undefined), !!s && conModo);
    }
    {
        const r = resumenFinde(mier);
        const abrir = (parte = null) => (cambio("finde") ? () => abrirFinde(mier, parte)
            : parte === "discurso" ? (cambio("discursos") ? () => ir("discursos") : undefined) : irServicios);
        const filas = [{ tit: t("Presidente"), txt: quien(r.presidente), falta: !r.presidente, fn: abrir("presidente") },
            { tit: t("Discurso"), txt: quien(r.discurso), falta: !r.discurso, fn: abrir("discurso") }];
        if (r.lector !== null)
            filas.push({ tit: t("Lector de La Atalaya"), txt: quien(r.lector), falta: !r.lector, fn: abrir("lector") });
        if (cambio("servicios") && L.cadaReunion(cfg()))
            filas.push(filaServicios(h.finde - (r.lector === "" ? 1 : 0)));
        tarjeta("finde", L.diaFinde(mier, diaF()), filas, cambio("finde") ? abrir() : () => verReunion(mier, "finde"), ["finde", "servicios", "discursos"].some(cambio));
    }
    return res;
}
export function paginaInicio(cont) {
    const hoy = L.hoyIso();
    const id = idiomaActual();
    const mier = proximaSemana(hoy);
    const evs = Sem.eventosSemana(mier).map(Sem.nombreEvento);
    // ---- 1.0.147 «Esta semana»: las dos reuniones, lo que queda por hacer y lo demás plegado
    const g = el(`<div class="sem-grid"></div>`);
    cont.appendChild(g);
    const cab = el(`<header class="sem-cab"><div><h1>${esc(mier === Sem.miercolesDe(hoy) ? t("Esta semana") : t("La semana que viene"))}</h1>
    <p>${esc(L.rangoSemana(mier, id))}${evs.length ? ` · <b>${esc(evs.join(", "))}</b>` : ""}</p></div></header>`);
    if (Sem.semanaDe(mier) && cambio("reunion")) {
        const np = el(`<button class="btn sem-np">${ico("error")}<span>${esc(t("Alguien no puede"))}</span></button>`);
        np.onclick = () => alguienNoPuede(mier);
        cab.appendChild(np);
    }
    g.appendChild(cab);
    const reuniones = tarjetasReuniones(mier, hoy);
    if (reuniones.length) {
        const r = el(`<div class="sem-dos sem-reuniones"></div>`);
        r.append(...reuniones);
        g.appendChild(r);
    }
    const abajo = el(`<div class="sem-dos"></div>`);
    if (!esMovil())
        g.appendChild(abajo);
    let prep = null;
    if (S.datos.hermanos.lista.length) {
        try {
            prep = tarjetaPreparar(hoy);
        }
        catch (e) {
            S.registrarError(e, "preparar el mes");
        }
    }
    // lo que falta y no está ya arriba ni en «Preparar el mes»
    const items = porHacer(hoy).filter((it) => !["partes", "servicios"].includes(it.paso));
    const despues = { partes: 0, serv: 0 };
    for (const x of semanasCerca(hoy)) {
        const [a, m] = L.mesDeSemana(x);
        if (x === mier || (prep && prep.a === a && prep.m === m))
            continue;
        const h = huecosSemana(x);
        if (Sem.semanaDe(x))
            despues.partes += h.partes;
        despues.serv += h.entre + h.finde;
    }
    if (despues.partes && cambio("reunion") && !soloHojitas())
        items.push({ paso: "partes", ico: "reunion", color: "#2c5aa0", tit: t("Faltan {n} partes por asignar", { n: despues.partes }), txt: t("En las semanas siguientes."), fn: () => ir("reunion") });
    if (despues.serv && cambio("servicios"))
        items.push({ paso: "servicios", ico: "servicios", color: "#a8770f", tit: t("Faltan {n} servicios", { n: despues.serv }), txt: t("En las semanas siguientes."), fn: () => ir("servicios") });
    const BOTON = { programa: t("Añadir"), hermanos: t("Añadir"), hojitas: t("Mandar"), recordatorios: t("Mandar"), partes: t("Rellenar"), servicios: t("Rellenar") };
    const caja = el(`<section class="carta sem-caja sem-hacer"></section>`);
    for (const it of items) {
        const f = el(`<div class="sem-fila" data-paso="${it.paso}">${icoFila(it.ico, it.color)}<span class="esp"><b>${esc(it.tit)}</b><small>${esc(it.txt)}</small></span>
      <button class="btn peq">${esc(BOTON[it.paso] || t("Ver"))}</button></div>`);
        $("button", f).onclick = it.fn;
        caja.appendChild(f);
    }
    if (!items.length)
        caja.appendChild(el(`<p class="sem-todo">${ico("hecho")}<span>${esc(reuniones.some((r) => r.querySelector(".falta")) ? t("Nada más por hacer.") : t("Todo al día"))}</span></p>`));
    abajo.appendChild(caja);
    const mas = el(`<section class="carta sem-caja sem-mas"></section>`);
    abajo.appendChild(mas);
    // lo que me toca a mí (si sé quién eres entre los hermanos; si no, se elige en el botón con tu nombre)
    if (S.datos.hermanos.lista.length && quienSoy()) {
        const [x] = loQueMeToca(quienSoy());
        mas.appendChild(plegable("yo", "persona", t("Lo que te toca"), x ? `${x.que} · ${cuandoTxt(x.fecha, hoy)}` : t("No tienes nada en las próximas semanas."), cajaLoQueTeToca(hoy)));
    }
    if (["reunion", "hojitas", "servicios"].some(cambio) && S.datos.hermanos.lista.length) {
        const at = cajaAtencion(hoy, mier);
        if (at)
            mas.appendChild(plegable("atencion", "campana", at.n === 1 ? t("1 aviso para revisar") : t("{n} avisos para revisar", { n: at.n }), at.resumen, at.nodo, at.urgente));
    }
    if (prep)
        mas.appendChild(plegable("preparar", "varita", t("Preparar {m}", { m: L.mesTxt(prep.m, id) }), t("{n} de {t} pasos hechos", { n: prep.hechos, t: prep.total }), prep.nodo));
    if (cambio("reunion") || veo("coordinacion")) {
        const cr = cajaCambiosRecientes(hoy);
        if (cr)
            mas.appendChild(plegable("cambios", "deshacer", t("Cambios recientes"), t("De los últimos siete días"), cr));
    } // 1.0.83
    const rejilla = el(`<div class="inicio-rejilla"><div class="col"></div><div class="col"></div></div>`);
    const [izq, der] = rejilla.children;
    const soloTerr = perfil() === "territorios";
    mas.appendChild(plegable("detalle", "calendario", t("Ver la semana"), soloTerr ? t("Territorios y eventos") : t("Partes, servicios y eventos"), rejilla));
    if (esMovil()) {
        // lo demás, en una línea que se abre: la pantalla enseña solo las reuniones y los apartados
        const resto = el(`<div class="sem-resto"></div>`), np = $(".sem-np", cab);
        if (np)
            resto.appendChild(np);
        resto.appendChild(abajo);
        // lo que no puede esperar (alguien pide permiso, falta el programa o los hermanos, la visita), siempre a la vista
        const urge = (it) => ["permisos", "programa", "hermanos"].includes(it.paso) || (it.paso === "territorios" && !it.n);
        const resto2 = items.filter((it) => !urge(it)), filas = [...caja.children].filter((_, i) => items[i] && urge(items[i]));
        if (filas.length) {
            const c = el(`<section class="carta sem-caja sem-hacer sem-antes"></section>`);
            c.append(...filas);
            g.appendChild(c);
        }
        g.append(el(`<h2 class="sem-tit">${esc(t("¿Qué quieres hacer?"))}</h2>`), cuadros(), plegable("todo", "campana", t("Más de esta semana"), resto2.length ? resto2.map((it) => it.tit).join(" · ") : t("Todo al día"), resto));
    }
    // ---- las partes de esa semana, por salas
    const tarjetaPartes = () => {
        const s = Sem.semanaDe(mier);
        const sem = el(`<section class="carta pad ini-semana"><div class="ini-cab"><h2>${ico("reunion")} ${esc(t("Partes de esa semana"))}</h2>
      <span class="suave peq">${esc(L.rangoSemana(mier, id))}</span></div><div class="ini-cuerpo"></div>
      <div class="ini-pie">${s ? `<button class="btn peq" data-a="modo">${ico("reloj")}<span>${esc(t("Modo reunión"))}</span></button>` : ""}<button class="btn peq" data-a="ver">${esc(veo("hojitas") && perfil() === "hojitas" ? t("Ver hojitas") : t("Ver la reunión"))} ${ico("der")}</button></div></section>`);
        const cuerpo = $(".ini-cuerpo", sem);
        if (!s)
            cuerpo.appendChild(el(`<p class="suave">${esc(t("Aún no hay programa para esta semana."))}</p>`));
        else {
            if (s.presidente)
                cuerpo.appendChild(el(`<div class="ini-presi">${ico("persona")}<span class="suave">${esc(t("Presidente"))}</span><b>${esc(s.presidente)}</b></div>`));
            const asigs = L.aAsignaciones(Sem.programaDe(mier), id).filter((x) => x.fecha === mier);
            const sala = (k, titulo) => {
                const xs = asigs.filter((x) => x.sala === k);
                if (!xs.length)
                    return;
                const bloque = el(`<div class="ini-sala ${k === "A" ? "aux" : ""}"><div class="ini-sala-tit">${esc(titulo)}</div></div>`);
                if (k === "A")
                    bloque.appendChild(el(`<div class="ini-presi ini-conse">${ico("persona")}<span class="suave">${esc(t("Consejero"))}</span>${s.consejero ? `<b>${esc(s.consejero)}</b>` : `<span class="falta">${esc(t("Sin asignar"))}</span>`}</div>`));
                for (const x of xs)
                    bloque.appendChild(el(`<div class="ini-fila"><span class="ini-num">${x.parte}</span><span class="ini-que">${esc(x.intervencion || "")}</span>
          <span class="ini-quien">${x.estudiante ? esc(x.estudiante) : `<span class="falta">${esc(t("Sin asignar"))}</span>`}${x.ayudante ? `<span class="ini-ayu">${esc(t("con"))} ${esc(x.ayudante)}</span>` : ""}</span></div>`));
                cuerpo.appendChild(bloque);
            };
            sala("P", t("Sala principal"));
            sala("A", t("Sala auxiliar"));
            if (!asigs.length)
                cuerpo.appendChild(el(`<p class="suave">${esc(t("Aún no hay nadie asignado."))}</p>`));
        }
        $("[data-a=ver]", sem).onclick = () => ir(perfil() === "hojitas" ? "hojitas" : "reunion");
        const mo = $("[data-a=modo]", sem);
        if (mo)
            mo.onclick = () => import("../reunion/modo-reunion.js").then((M) => M.abrirModoReunion(mier));
        return sem;
    };
    // ---- servicios de esa semana
    const tarjetaServicios = () => {
        const sv = S.datos.servicios[mier];
        const cs = el(`<section class="carta pad ini-serv"><div class="ini-cab"><h2>${ico("servicios")} ${esc(t("Servicios de esa semana"))}</h2></div><div class="ini-cuerpo"></div>
      ${cambio("servicios") ? `<div class="ini-pie"><button class="btn peq">${esc(t("Ver servicios"))} ${ico("der")}</button></div>` : ""}</section>`);
        const cuerpo = $(".ini-cuerpo", cs);
        if (Sem.asamblea(mier))
            cuerpo.appendChild(el(`<p><b>${esc(Sem.asamblea(mier))}</b></p>`));
        else if (!sv)
            cuerpo.appendChild(el(`<p class="suave">${esc(t("Aún no hay servicios para esta semana."))}</p>`));
        else {
            const quien = (pu, i) => ((sv[pu] || [])[i] || "").trim();
            const fin = sv.finde || {};
            const filasS = [
                [t("Oración de inicio"), [(sv.oracion || [])[0], (fin.oracion || [])[0]].filter(Boolean)],
                [t("Oración de conclusión"), [(sv.oracion || [])[1], (fin.oracion || [])[1]].filter(Boolean)],
                [t("Acomodadores"), [quien("acomodador", 0), quien("acomodador", 1)]],
                [t("Micros"), [quien("micros", 0), quien("micros", 1)]],
                [t("Vídeo"), [quien("audio", 1)]], [t("Sonido"), [quien("audio", 0)]],
                [t("Plataforma"), [quien("plataforma", 0)]],
                ...(sv.sin_atalaya ? [] : [[t("Lector de La Atalaya"), [quien("atalaya", 0)]]]),
            ];
            for (const [a, ns] of filasS) {
                const txt = ns.filter(Boolean).join(", ");
                cuerpo.appendChild(el(`<div class="ini-fila"><span class="ini-que">${esc(a)}</span><span class="ini-quien">${txt ? esc(txt) : `<span class="falta">${esc(t("Sin asignar"))}</span>`}</span></div>`));
            }
        }
        const b = $(".ini-pie button", cs);
        if (b)
            b.onclick = () => ir("servicios");
        return cs;
    };
    // ---- próximos eventos
    const tarjetaEventos = () => {
        const prox = Sem.eventos().filter((e) => e.fecha >= hoy).sort((x, y) => (x.fecha < y.fecha ? -1 : 1)).slice(0, 3);
        const ce = el(`<section class="carta pad ini-ev"><div class="ini-cab"><h2>${ico("estrella")} ${esc(t("Próximos eventos"))}</h2></div><div class="ini-cuerpo"></div>
      <div class="ini-pie"><button class="btn peq">${esc(prox.length ? t("Ver eventos") : t("Añadir un evento"))} ${ico("der")}</button></div></section>`);
        if (!prox.length)
            $(".ini-cuerpo", ce).appendChild(el(`<p class="suave">${esc(t("No hay eventos apuntados."))}</p>`));
        for (const e of prox) {
            const c = (Sem.TIPOS_EVENTO[e.tipo] || Sem.TIPOS_EVENTO.otro).color;
            const d = L.partes(e.fecha);
            $(".ini-cuerpo", ce).appendChild(el(`<div class="ini-evento"><span class="ini-dia" style="--c:${c}"><b>${d.d}</b>${esc(L.mesTxt(d.m, id).slice(0, 3))}</span>
        <span><b>${esc(Sem.nombreEvento(e))}</b><span class="suave peq">${esc(cuandoTxt(e.fecha, hoy))}</span></span></div>`));
        }
        $(".ini-pie button", ce).onclick = () => ir("eventos");
        return ce;
    };
    // ---- territorios
    const tarjetaTerritorios = () => {
        const D = S.datos.territorios;
        const est = D.lista.map((x) => T.estado(D, x.numero, hoy, mesesAviso()));
        const fuera = est.filter((e) => !e.libre).length;
        const ct = el(`<section class="carta pad ini-terr"><div class="ini-cab"><h2>${ico("mapa")} ${esc(t("Territorios"))}</h2></div><div class="ini-cuerpo"></div>
      <div class="ini-pie"><button class="btn peq">${esc(D.lista.length ? t("Ver territorios") : t("Empezar"))} ${ico("der")}</button></div></section>`);
        $(".ini-cuerpo", ct).appendChild(el(D.lista.length
            ? `<div><div class="ini-fila"><span class="ini-que">${esc(t("Entregados"))}</span><span class="ini-quien">${fuera}</span></div>
         <div class="ini-fila"><span class="ini-que">${esc(t("Libres"))}</span><span class="ini-quien">${D.lista.length - fuera}</span></div></div>`
            : `<p class="suave">${esc(t("Importa el S-13 para empezar."))}</p>`));
        $(".ini-pie button", ct).onclick = () => ir("territorios");
        return ct;
    };
    if (soloTerr) {
        izq.appendChild(tarjetaTerritorios());
        der.appendChild(tarjetaEventos());
        return;
    }
    if (perfil() === "servicios") {
        izq.appendChild(tarjetaServicios());
        der.appendChild(tarjetaEventos());
        der.appendChild(tarjetaPartes());
    }
    else if (perfil() === "todo" || (perfil() === "varios" && cambio("servicios"))) {
        izq.appendChild(tarjetaPartes());
        der.appendChild(tarjetaServicios());
        der.appendChild(tarjetaEventos());
    }
    else {
        izq.appendChild(tarjetaPartes());
        der.appendChild(tarjetaEventos());
    }
    if (veo("territorios"))
        der.appendChild(tarjetaTerritorios());
}
/** «Lo que te toca»: tus partes y servicios de las próximas semanas. Si aún no sé quién eres, te lo pregunta. */
function cajaLoQueTeToca(hoy) {
    const yo = quienSoy();
    const repintar = () => { const c = document.querySelector(".ini-yo"); if (c)
        c.replaceWith(cajaLoQueTeToca(hoy)); };
    if (!yo) {
        const c = el(`<section class="ini-yo carta pad"><div class="ini-yo-cab"><h2 class="ini-h2">${esc(t("¿Quién eres?"))}</h2></div>
      <p class="suave peq" style="margin:0 0 10px">${esc(t("Dime cuál de los hermanos eres y aquí te saldrá lo que te toca: tus partes de la reunión, tus servicios y tus turnos de predicación."))}</p>
      <button class="btn acento" data-a="soy">${esc(t("Elegir mi nombre"))}</button></section>`);
        $("[data-a=soy]", c).onclick = () => elegirQuienSoy(repintar);
        return c;
    }
    const lista = loQueMeToca(yo);
    const c = el(`<section class="ini-yo"><div class="ini-yo-cab">
    ${lista.length ? `<button class="btn peq" data-a="cal">${ico("calendario")}<span>${esc(t("Al calendario"))}</span></button>` : ""}</div><div class="ini-yo-lista"></div></section>`);
    if ($("[data-a=cal]", c))
        $("[data-a=cal]", c).onclick = () => import("./calendario.js").then((C) => C.alCalendario(yo));
    const caja = $(".ini-yo-lista", c);
    if (!lista.length)
        caja.appendChild(el(`<p class="suave" style="margin:0">${esc(t("No tienes nada en las próximas semanas."))}</p>`));
    for (const [i, x] of lista.slice(0, 8).entries()) {
        const d = L.partes(x.fecha);
        caja.appendChild(el(`<div class="ini-yo-fila ${i === 0 ? "proxima" : ""}"><div class="ini-yo-dia"><b>${d.d}</b><span>${esc(L.mesTxt(d.m, idiomaActual()).slice(0, 3))}</span></div>
      <div class="ini-yo-que"><b>${esc(x.que)}</b>${x.con ? ` <span class="suave">· ${esc(t("con {n}", { n: x.con }))}</span>` : ""}
      <div class="suave peq">${esc(diaTxt(x.fecha))} · ${esc(cuandoTxt(x.fecha, hoy))}${x.detalle ? " · " + esc(x.detalle) : ""}</div></div></div>`));
    }
    return c;
}
/** 1.0.76 «Necesita atención»: avisos de la próxima semana (repite, muy seguido…) y quién lleva mucho sin parte. */
const MESES_SIN_PARTE = 3;
function cajaAtencion(hoy, mier) {
    const id = idiomaActual();
    const filas = [];
    // 1.0.80: lo urgente primero: avisar del cambio a quien ya tenía la hojita
    const avs = RD.avisosPendientes(hoy);
    for (const x of avs.slice(0, 3))
        filas.push({ ico: "whatsapp", color: "#c0392b", tit: t("Avisa a {a} del cambio", { a: x.antes }),
            txt: t("Ya no tiene «{q}» el {f}.", { q: x.que, f: L.fechaCorta(x.fecha, id) }) + (x.despues ? " " + t("Ahora lo hace {b}.", { b: x.despues }) : ""), boton: t("Avisar"), fn: () => RD.avisarCambio(x) });
    if (avs.length > 3)
        filas.push({ ico: "whatsapp", color: "#c0392b", tit: t("{n} avisos de cambio más", { n: avs.length - 3 }), txt: t("Los verás aquí cuando avises a los primeros."), boton: t("Ver"), fn: () => RD.avisarCambio(avs[3]) });
    if (carpetaPidePermiso())
        filas.push({ ico: "descargar", color: "#2c7a4b", tit: t("Guarda la copia de esta semana"), txt: t("El navegador pide un toque para escribir en tu carpeta de copias."), boton: t("Guardar"), fn: guardarEnCarpetaAhora });
    const nc = unaVez("nc", () => RD.noCorresponden(hoy));
    if (nc.length)
        filas.push({ ico: "persona", color: "#c0392b", tit: nc.length === 1 ? t("1 parte que ya no le corresponde") : t("{n} partes que ya no les corresponden", { n: nc.length }),
            txt: [...new Map(nc.map((x) => [x.nombre, `${x.nombre} (${x.motivo})`])).values()].slice(0, 2).join(", ") + (new Set(nc.map((x) => x.nombre)).size > 2 ? "…" : ""), boton: t("Ver"), fn: () => RD.verNoCorresponden(nc) });
    if (veo("hermanos")) {
        const np = acceso().todo ? unaVez("np", () => RD.nombresParecidos()) : [];
        if (np.length)
            filas.push({ ico: "hermanos", color: "#a86b00", tit: np.length === 1 ? t("1 nombre puede estar repetido") : t("{n} nombres pueden estar repetidos", { n: np.length }),
                txt: np.slice(0, 2).map(([a, b]) => `${a.nombre} / ${b.nombre}`).join(", "), boton: t("Revisar"), fn: () => RD.verParecidos(np) });
    }
    let ocultos = Math.max(0, avs.length - 4), repiten = false; // los que se juntan en «… más»
    const s = Sem.semanaDe(mier);
    const progs = S.todosLosProgramas();
    if (s) {
        const avisos = L.avisosSemana(s, usoC(progs), S.datos.hermanos, { serv: S.datos.servicios[mier] || {}, roles: rolesC(progs), idioma: id,
            oracion_final_en_reunion: !!S.datos.cfg.oracion_final_en_reunion }).filter(([tipo]) => tipo !== "ademas");
        for (const [, nombre, texto] of avisos.slice(0, 3))
            filas.push({ ico: "persona", color: "#2c5aa0", tit: nombre, txt: texto, boton: t("Revisar"), fn: () => ir(cambio("reunion") ? "reunion" : "hojitas") });
        repiten = avisos.length > 0 && filas[0].tit === avisos[0][1];
        ocultos += Math.max(0, avisos.length - 4);
        if (avisos.length > 3)
            filas.push({ ico: "reunion", color: "#2c5aa0", tit: t("{n} avisos más esta semana", { n: avisos.length - 3 }), txt: t("Los tienes todos en «Revisa esta semana»."), boton: t("Ver"), fn: () => ir(cambio("reunion") ? "reunion" : "hojitas") });
    }
    // 1.0.78: el programa espera el visto bueno
    if (veo("coordinacion")) {
        for (const p of progs.filter((x) => (x.revision || {}).estado === "revisar"))
            filas.push({ ico: "hecho", color: "#0f766e",
                tit: t("El programa de {m} espera el visto bueno", { m: L.mesTxt(p.mes, id) }), txt: t("Revísalo en Coordinación y dale el visto bueno."), boton: t("Revisar"), fn: () => ir("coordinacion", "mes") });
    }
    const olvidados = sinParteHaceTiempo(hoy, progs);
    if (olvidados.length)
        filas.push({ ico: "hermanos", color: "#a8456f",
            tit: olvidados.length === 1 ? t("1 hermano lleva más de {m} meses sin parte", { m: MESES_SIN_PARTE }) : t("{n} hermanos llevan más de {m} meses sin parte", { n: olvidados.length, m: MESES_SIN_PARTE }),
            txt: olvidados.slice(0, 3).map((h) => h.nombre).join(", ") + (olvidados.length > 3 ? "…" : ""), boton: t("Ver"), fn: () => verOlvidados(olvidados) });
    const cand = candidatos(hoy, progs);
    if (cand.length)
        filas.push({ ico: "estrella", color: "#5b3a99",
            tit: cand.length === 1 ? t("1 hermano podría tener más partes") : t("{n} hermanos podrían tener más partes", { n: cand.length }),
            txt: cand.slice(0, 2).map((x) => `${x.h.nombre} (${x.por})`).join(", ") + (cand.length > 2 ? "…" : ""), boton: t("Ver"), fn: () => verCandidatos(cand) });
    if (!filas.length)
        return null;
    // urgente: hay que avisar a alguien, guardar la copia o corregir una parte
    const urgente = ["#c0392b", "#2c7a4b"].includes(filas[0].color);
    const c = el(`<section class="ini-atencion"><div class="ini-cuerpo"></div></section>`);
    for (const f of filas) {
        const r = el(`<div class="at-fila" style="--c:${f.color}"><span class="at-ico">${ico(f.ico)}</span><span class="esp"><b>${esc(f.tit)}</b><span class="suave peq">${esc(f.txt)}</span></span>
      <button class="btn peq">${esc(f.boton)}</button></div>`);
        $("button", r).onclick = f.fn;
        $(".ini-cuerpo", c).appendChild(r);
    }
    return { n: filas.length + ocultos, urgente, nodo: c, resumen: urgente || !repiten ? filas[0].tit : t("Quién repite pronto o tiene dos cosas") };
}
/** Hermanos que pueden tener parte, sin nada en las próximas semanas y cuya última parte fue hace más de 3 meses (o nunca). */
function sinParteHaceTiempo(hoy, progs) {
    const uso = usoC(progs);
    const limite = L.masDias(hoy, -30 * MESES_SIN_PARTE);
    const hayDatos = Object.values(uso).some((u) => u.some(([f]) => f <= limite)); // si aún no hay historial de hace 3 meses, no avisa
    if (!hayDatos)
        return [];
    return S.datos.hermanos.lista.filter((h) => {
        if (h.activo === false || h.situacion)
            return false;
        const u = uso[L.clave(h.nombre)] || [];
        if (u.some(([f]) => f > hoy))
            return false;
        const pas = u.filter(([f]) => f <= hoy).map(([f]) => f).sort();
        return !pas.length || pas.at(-1) < limite;
    }).sort((a, b) => a.nombre.localeCompare(b.nombre));
}
function verOlvidados(lista) {
    import("./buscar.js").then((B) => {
        const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("No tienen nada en las próximas semanas y su última parte fue hace más de {m} meses. Al rellenar, la app ya los pone primero.", { m: MESES_SIN_PARTE }))}</p><div class="anp-lista"></div></div>`);
        let d;
        for (const h of lista) {
            const b = el(`<button class="es-boton"><span class="esp"><b>${esc(h.nombre)}</b></span>${ico("der")}</button>`);
            b.onclick = () => { d.cerrar(); B.abrirBuscador(h.nombre); };
            $(".anp-lista", cuerpo).appendChild(b);
        }
        d = dialogo({ titulo: t("Necesita atención"), cuerpo });
    });
}
/** 1.0.77 Candidatos: quién podría empezar a tener más partes.
 *  - lleva 6 meses solo de ayudante (nunca su propia parte);
 *  - varón bautizado que puede leer la Biblia y nunca la ha leído;
 *  - siervo que nunca ha hecho una parte de Tesoros o de Vida cristiana. */
function candidatos(hoy, progs) {
    const roles = rolesC(progs);
    const hace6 = L.masDias(hoy, -183);
    const hayDatos = Object.values(roles).some((u) => u.some(([f]) => f <= hace6));
    if (!hayDatos)
        return [];
    const res = [];
    for (const h of S.datos.hermanos.lista) {
        if (h.activo === false || h.situacion)
            continue;
        const r = roles[L.clave(h.nombre)] || [];
        const tiene = (rs) => r.some(([, x]) => rs.includes(x));
        const recientes = r.filter(([f]) => f >= hace6);
        if (!h.solo_ayudante && recientes.length >= 2 && recientes.every(([, x]) => x === "ayudante") && L.puede(h, h.sexo === "H" ? "discurso" : "demostracion", "P"))
            res.push({ h, por: t("solo de ayudante") });
        else if (h.sexo === "H" && L.puede(h, "lectura", "P") && !tiene(["lectura"]) && !["anciano", "siervo"].includes(h.privilegio))
            res.push({ h, por: t("nunca ha leído la Biblia") });
        else if (h.privilegio === "siervo" && L.puede(h, "tesoros", "P") && !tiene(["tesoros", "vida", "perlas"]))
            res.push({ h, por: t("aún no ha tenido Tesoros ni Vida cristiana") });
    }
    return res.sort((a, b) => a.h.nombre.localeCompare(b.h.nombre));
}
function verCandidatos(lista) {
    import("./buscar.js").then((B) => {
        const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Quizá estén listos para más. Míralo con los demás ancianos; si os parece bien, marcadlo en su ficha («Qué puede hacer»)."))}</p><div class="anp-lista"></div></div>`);
        let d;
        for (const x of lista) {
            const b = el(`<button class="es-boton"><span class="esp"><b>${esc(x.h.nombre)}</b><span class="suave peq">${esc(x.por)}</span></span>${ico("der")}</button>`);
            b.onclick = () => { d.cerrar(); B.abrirBuscador(x.h.nombre); };
            $(".anp-lista", cuerpo).appendChild(b);
        }
        d = dialogo({ titulo: t("Podrían tener más partes"), cuerpo });
    });
}

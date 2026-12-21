// Inicio: de un vistazo, la próxima reunión, lo que falta por hacer y los atajos.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo } from "../comun/ui.js";
import { ir, veo, perfil } from "../app.js";
import { abrirRecordatorios, pendientes, semanaQueViene } from "../reunion/recordatorios.js";
import { hojitaHecha } from "../reunion/hojitas.js";
import { tardeCuantos, mesesAviso, faltaReservarVisita, reservarVisita } from "../territorios/territorios.js";
import * as T from "../territorios/terr.js";
import { quienSoy, loQueMeToca, elegirQuienSoy } from "./yo.js";
import { alguienNoPuede } from "../reunion/sustituciones.js";
import * as RD from "../hermanos/revisar-datos.js";
import { tarjetaPreparar } from "./preparar.js";
import { carpetaPidePermiso, guardarEnCarpetaAhora } from "../datos/avisos.js";
import { modoElegido } from "./tema.js";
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
function saludo() {
    const h = new Date().getHours();
    return h < 13 ? t("Buenos días") : h < 20 ? t("Buenas tardes") : t("Buenas noches");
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
/** Lo que falta en las próximas cuatro semanas. */
function porHacer(hoy) {
    return unaVez("porHacer" + hoy, () => porHacerYa(hoy));
}
function porHacerYa(hoy) {
    const items = [];
    // programa del mes que viene
    const { a, m, d } = L.partes(hoy);
    const [sa, sm] = m === 12 ? [a + 1, 1] : [a, m + 1];
    const dondePrograma = veo("reunion") && perfil() !== "hojitas" ? "reunion" : veo("hojitas") ? "hojitas" : "servicios";
    const txtProg = perfil() === "servicios" ? t("El PDF que prepara el hermano de la reunión: así nadie tiene servicio la semana que tiene parte.")
        : perfil() === "hojitas" ? t("El PDF con los nombres: salen las hojitas y los recordatorios.") : t("Así lo tienes listo con tiempo.");
    const conReunion = ["reunion", "hojitas", "servicios"].some(veo);
    if (conReunion && !S.programa(a, m))
        items.push({ paso: "programa", corto: t("Falta {m}", { m: L.mesTxt(m, idiomaActual()) }), boton: t("Añadir el programa"), ico: "reunion", color: "#2c5aa0", pag: dondePrograma, tit: t("Añade el programa de {m}", { m: L.mesTxt(m, idiomaActual()) }), txt: txtProg, fn: () => ir(dondePrograma) });
    else if (conReunion && d >= 12 && !S.programa(sa, sm))
        items.push({ paso: "programa", corto: t("Falta {m}", { m: L.mesTxt(sm, idiomaActual()) }), boton: t("Añadir el programa"), ico: "reunion", color: "#2c5aa0", pag: dondePrograma, tit: t("Añade el programa de {m}", { m: L.mesTxt(sm, idiomaActual()) }), txt: txtProg, fn: () => ir(dondePrograma) });
    // partes sin nadie
    let partes = 0, serv = 0;
    for (let i = 0; i < 4; i++) {
        const mier = L.masDias(Sem.miercolesDe(hoy), 7 * i);
        if (Sem.asamblea(mier) || L.diaFinde(mier, diaF()) < hoy)
            continue;
        const s = Sem.semanaDe(mier);
        if (s)
            for (const [dic, k, rol] of L.huecos(s, true))
                if (rol !== "oracion" && !(dic[k] || "").trim())
                    partes++;
        const sv = S.datos.servicios[mier] || {};
        for (const pu of L.PUESTOS_SEMANA) {
            if (pu === "atalaya" && sv.sin_atalaya)
                continue;
            for (const cual of L.cualesPuesto(pu, cfg())) { // 1.0.100: o cada reunión por separado
                const ns = (cual === "finde" ? sv.finde || {} : sv)[pu] || [];
                for (let j = 0; j < (L.cuantos(cfg())[pu] ?? 1); j++)
                    if (!(ns[j] || "").trim())
                        serv++;
            }
        }
    }
    if (partes && veo("reunion") && perfil() !== "hojitas")
        items.push({ paso: "programa", n: partes, corto: t("{n} sin nadie", { n: partes }), boton: t("Rellenar la reunión"), pag: "reunion", ico: "varita", color: "#a8770f", tit: t("Faltan {n} partes por asignar", { n: partes }), txt: t("En las próximas semanas. «Rellenar» lo hace por ti."), fn: () => ir("reunion") });
    if (serv && veo("servicios"))
        items.push({ paso: "servicios", n: serv, corto: t("{n} sin nadie", { n: serv }), boton: t("Rellenar servicios"), pag: "servicios", ico: "servicios", color: "#2e6b78", tit: t("Faltan {n} servicios", { n: serv }), txt: t("Acomodadores, micros, vídeo, sonido…"), fn: () => ir("servicios") });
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
            items.push({ paso: "hojitas", n: nh, corto: t("{n} por mandar", { n: nh }), boton: t("Mandar hojitas"), pag: "hojitas", ico: "hojitas", color: "#2c7a4b", tit: t("{n} hojitas por mandar", { n: nh }), txt: t("De las próximas tres semanas."), fn: () => ir("hojitas") });
    }
    const rec = veo("hojitas") ? pendientes(semanaQueViene(hoy)) : 0;
    if (rec)
        items.push({ paso: "recordatorios", n: rec, corto: t("{n} por mandar", { n: rec }), boton: t("Mandar recordatorios"), pag: "hojitas", ico: "whatsapp", color: "#2c7a4b", tit: t("{n} recordatorios por mandar", { n: rec }), txt: t("Para la semana que viene."), fn: () => abrirRecordatorios() });
    if (veo("territorios")) {
        const n = tardeCuantos(hoy);
        if (faltaReservarVisita(hoy))
            items.push({ paso: "territorios", corto: t("Apartar para la visita"), boton: t("Apartar territorios"), pag: "territorios", ico: "estrella", color: "#5b3a99", tit: t("Aparta dos territorios para la visita"), txt: t("Para el superintendente y su esposa."), fn: () => reservarVisita() });
        if (n)
            items.push({ paso: "territorios", n, corto: t("{n} fuera hace tiempo", { n }), boton: t("Ver cuáles son"), pag: "territorios", ico: "mapa", color: "#6b4f2a", tit: (n === 1 ? t("Un territorio lleva más de {m} meses", { m: mesesAviso() }) : t("{n} territorios llevan más de {m} meses", { n, m: mesesAviso() })), txt: t("Quizá toque preguntar cómo van."), fn: () => ir("territorios", "tarde") });
    }
    if (!S.datos.hermanos.lista.length)
        items.unshift({ paso: "hermanos", boton: t("Añadir hermanos"), pag: "hermanos", ico: "hermanos", color: "#5b3a99", tit: t("Añade a los hermanos"), txt: t("Es lo primero: con ellos se reparte todo."), fn: () => ir("hermanos") });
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
    if (["reunion", "hojitas", "servicios"].some(veo)) {
        const { a, m } = L.partes(hoy);
        const [sa, sm] = m === 12 ? [a + 1, 1] : [a, m + 1];
        if (!S.programa(sa, sm))
            r.push({ fecha: `${a}-${String(m).padStart(2, "0")}-12`, titulo: t("Añade el programa de {m}", { m: L.mesTxt(sm, id) }), texto: t("Así lo tienes listo con tiempo.") });
    }
    return r;
}
/** Los pasos de la semana (solo los de las tareas que haces), con lo que falta en cada uno. */
const PASOS = [
    { k: "hermanos", tit: "Hermanos", ico: "hermanos", color: "#a8456f", pag: "hermanos", ve: () => !S.datos.hermanos.lista.length },
    { k: "programa", tit: "Programa", ico: "reunion", color: "#2c5aa0", pag: "reunion", ve: () => ["reunion", "hojitas", "servicios"].some(veo) },
    { k: "servicios", tit: "Servicios", ico: "servicios", color: "#a8770f", pag: "servicios", ve: () => veo("servicios") },
    { k: "hojitas", tit: "Hojitas", ico: "hojitas", color: "#2c7a4b", pag: "hojitas", ve: () => veo("hojitas") },
    { k: "recordatorios", tit: "Recordatorios", ico: "campana", color: "#1f8a5b", pag: "hojitas", ve: () => veo("hojitas") },
    { k: "territorios", tit: "Territorios", ico: "mapa", color: "#8a5a2b", pag: "territorios", ve: () => veo("territorios") },
];
function pasosDeLaSemana(items) {
    return PASOS.filter((p) => p.ve()).map((p) => ({ ...p, tit: t(p.tit), pag: p.k === "programa" && !veo("reunion") ? (veo("hojitas") ? "hojitas" : "servicios") : p.pag,
        items: items.filter((it) => it.paso === p.k) }));
}
/** Para los números del menú: lo que falta en cada apartado (n si se puede contar, si no «•»). */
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
    }
    catch (e) {
        S.registrarError(e, "pendientes del menú");
    }
    return r;
}
export function paginaInicio(cont) {
    const hoy = L.hoyIso();
    const id = idiomaActual();
    const mier = proximaSemana(hoy);
    const fE = fechaEntre(mier), fF = L.diaFinde(mier, diaF());
    const proxima = fE >= hoy ? fE : fF;
    const evs = Sem.eventosSemana(mier).map(Sem.nombreEvento);
    // ---- 1.0.75 «Esta semana»: la próxima reunión y los pasos que faltan, en un solo sitio
    const items = porHacer(hoy);
    const pasos = pasosDeLaSemana(items);
    const listos = pasos.filter((p) => !p.items.length).length;
    const sig = items[0];
    const g = el(`<div class="ini-grid sem-grid"></div>`);
    cont.appendChild(g);
    const sem = el(`<section class="sem-hero">
    <div class="sem-arr"><div class="sem-txt"><div class="sem-saludo">${esc(saludo())}</div>
      <h1>${esc(t("Próxima reunión"))}: ${esc(diaTxt(proxima))}</h1>
      <div class="sem-sub">${esc(cuandoTxt(proxima, hoy))} · ${esc(L.rangoSemana(mier, id))}${evs.length ? ` · <b>${esc(evs.join(", "))}</b>` : ""}</div></div>
      ${pasos.length ? `<div class="sem-listo" title="${esc(t("Listo esta semana"))}"><div class="sem-anillo" style="--p:${Math.round(100 * listos / pasos.length)}"><span>${listos}/${pasos.length}</span></div>
        <small>${esc(t("listo"))}</small></div>` : ""}</div>
    <div class="sem-pasos n${pasos.length}"></div>
    <div class="sem-sig"></div></section>`);
    for (const p of pasos) {
        const hecho = !p.items.length, ahora = !hecho && p.items.includes(sig);
        const b = el(`<button class="sem-paso ${hecho ? "ok" : ahora ? "ahora" : "falta"}" data-paso="${p.k}" style="--c:${p.color}">
      <span class="sem-paso-t"><span class="sem-ico">${ico(p.ico)}</span><span>${esc(p.tit)}</span></span>
      <span class="sem-estado">${hecho ? `${ico("hecho")}${esc(t("Al día"))}` : esc(p.items[0].corto || p.items[0].tit)}</span></button>`); // 1.0.87: sin «Rellenar… ›» (ya está en «Siguiente paso»)
        b.onclick = hecho ? () => ir(p.pag) : p.items[0].fn;
        $(".sem-pasos", sem).appendChild(b);
    }
    const caja = $(".sem-sig", sem);
    if (sig) {
        caja.appendChild(el(`<p><b>${esc(t("Siguiente paso"))}:</b> ${esc(sig.tit)}.${sig.txt ? " " + esc(sig.txt) : ""}</p>`));
        const b = el(`<button class="btn sem-btn">${esc(sig.boton || t("Ir"))}</button>`);
        b.onclick = sig.fn;
        caja.appendChild(b);
    }
    else
        caja.appendChild(el(`<p class="sem-todo">${ico("hecho")}<span><b>${esc(t("Todo al día"))}</b> · ${esc(t("No falta nada en las próximas semanas."))}</span></p>`));
    if (Sem.semanaDe(mier) && (veo("reunion") || veo("hojitas"))) {
        const np = el(`<button class="btn sem-np">${ico("error")}<span>${esc(t("Alguien no puede"))}</span></button>`);
        np.onclick = () => alguienNoPuede(mier);
        caja.appendChild(np);
    }
    g.appendChild(sem);
    // ---- 1.0.81: preparar el mes que viene en un solo paso
    if (S.datos.hermanos.lista.length) {
        try {
            const pr = tarjetaPreparar(hoy);
            if (pr)
                g.appendChild(pr);
        }
        catch (e) {
            S.registrarError(e, "preparar el mes");
        }
    }
    // ---- lo que me toca a mí (si sé quién eres entre los hermanos)
    // 1.0.87: si aún no sé quién eres, no sale el recuadro «¿Quién eres?» (se elige en el botón con tu nombre)
    if (S.datos.hermanos.lista.length && quienSoy())
        g.appendChild(cajaLoQueTeToca(hoy));
    // ---- 1.0.76: lo que conviene mirar antes de dar la semana por buena
    if (["reunion", "hojitas", "servicios"].some(veo) && S.datos.hermanos.lista.length) {
        const at = cajaAtencion(hoy, mier);
        if (at)
            g.appendChild(at);
    }
    if (veo("reunion") || veo("coordinacion")) {
        const cr = cajaCambiosRecientes(hoy);
        if (cr)
            g.appendChild(cr);
    } // 1.0.83
    // ---- el detalle de la semana, plegado (en el ordenador, abierto)
    const plegable = el(`<details class="ini-detalle" ${window.matchMedia("(min-width: 861px)").matches && modoElegido() === "avanzado" ? "open" : ""}><summary>${esc(t("Ver la semana: partes, servicios y eventos"))}</summary></details>`);
    const rejilla = el(`<div class="inicio-rejilla"><div class="col"></div><div class="col"></div></div>`);
    const [izq, der] = rejilla.children;
    plegable.appendChild(rejilla);
    g.appendChild(plegable);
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
      ${veo("servicios") ? `<div class="ini-pie"><button class="btn peq">${esc(t("Ver servicios"))} ${ico("der")}</button></div>` : ""}</section>`);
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
    if (perfil() === "territorios") {
        $("summary", plegable).textContent = t("Ver los territorios y los eventos");
        izq.appendChild(tarjetaTerritorios());
        der.appendChild(tarjetaEventos());
        return;
    }
    if (perfil() === "servicios") {
        izq.appendChild(tarjetaServicios());
        der.appendChild(tarjetaEventos());
        der.appendChild(tarjetaPartes());
    }
    else if (perfil() === "todo" || (perfil() === "varios" && veo("servicios"))) {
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
      <p class="suave peq" style="margin:0 0 10px">${esc(t("Dime cuál de los hermanos eres y aquí te saldrá lo que te toca: tus partes de la reunión y tus servicios."))}</p>
      <button class="btn acento" data-a="soy">${esc(t("Elegir mi nombre"))}</button></section>`);
        $("[data-a=soy]", c).onclick = () => elegirQuienSoy(repintar);
        return c;
    }
    const lista = loQueMeToca(yo);
    const c = el(`<section class="ini-yo carta pad"><div class="ini-yo-cab"><h2 class="ini-h2">${esc(t("Lo que te toca"))}</h2>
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
        const np = unaVez("np", () => RD.nombresParecidos());
        if (np.length)
            filas.push({ ico: "hermanos", color: "#a86b00", tit: np.length === 1 ? t("1 nombre puede estar repetido") : t("{n} nombres pueden estar repetidos", { n: np.length }),
                txt: np.slice(0, 2).map(([a, b]) => `${a.nombre} / ${b.nombre}`).join(", "), boton: t("Revisar"), fn: () => RD.verParecidos(np) });
    }
    const s = Sem.semanaDe(mier);
    const progs = S.todosLosProgramas();
    if (s) {
        const avisos = L.avisosSemana(s, usoC(progs), S.datos.hermanos, { serv: S.datos.servicios[mier] || {}, roles: rolesC(progs), idioma: id,
            oracion_final_en_reunion: !!S.datos.cfg.oracion_final_en_reunion });
        for (const [, nombre, texto] of avisos.slice(0, 3))
            filas.push({ ico: "persona", color: "#2c5aa0", tit: nombre, txt: texto, boton: t("Revisar"), fn: () => ir(veo("reunion") ? "reunion" : "hojitas") });
        if (avisos.length > 3)
            filas.push({ ico: "reunion", color: "#2c5aa0", tit: t("{n} avisos más esta semana", { n: avisos.length - 3 }), txt: t("Los tienes todos en «Revisa esta semana»."), boton: t("Ver"), fn: () => ir(veo("reunion") ? "reunion" : "hojitas") });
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
    // 1.0.85: en «sencillo», una sola línea («Hay 2 cosas que revisar») que se abre con un toque
    if (modoElegido() === "sencillo") {
        const c = el(`<details class="carta pad ini-atencion plegada"><summary>${ico("campana")} <b>${esc(filas.length === 1 ? t("Hay 1 cosa que revisar") : t("Hay {n} cosas que revisar", { n: filas.length }))}</b></summary><div class="ini-cuerpo"></div></details>`);
        for (const f of filas) {
            const r = el(`<div class="at-fila" style="--c:${f.color}"><span class="at-ico">${ico(f.ico)}</span><span class="esp"><b>${esc(f.tit)}</b><span class="suave peq">${esc(f.txt)}</span></span>
        <button class="btn peq">${esc(f.boton)}</button></div>`);
            $("button", r).onclick = f.fn;
            $(".ini-cuerpo", c).appendChild(r);
        }
        return c;
    }
    const c = el(`<section class="carta pad ini-atencion"><div class="ini-cab"><h2>${ico("campana")} ${esc(t("Necesita atención"))}</h2></div><div class="ini-cuerpo"></div></section>`);
    for (const f of filas) {
        const r = el(`<div class="at-fila" style="--c:${f.color}"><span class="at-ico">${ico(f.ico)}</span><span class="esp"><b>${esc(f.tit)}</b><span class="suave peq">${esc(f.txt)}</span></span>
      <button class="btn peq">${esc(f.boton)}</button></div>`);
        $("button", r).onclick = f.fn;
        $(".ini-cuerpo", c).appendChild(r);
    }
    return c;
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

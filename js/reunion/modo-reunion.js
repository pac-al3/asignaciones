// 1.0.77 Modo reunión: para el presidente. Cada parte en grande, quién la hace, su tiempo (avisa al pasarse) y los anuncios.
// 1.0.163 También el fin de semana, con los colores de la app y cada sección anunciada con su nombre.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { iconoReunion } from "../comun/iconos-reunion.js";
import { CAMPOS_HORA, horaValida, horario, horarioSeguido, textoRango } from "../comun/horario.js";
import { infoDeParte, partirLectura } from "../comun/guia-info.js";
import { htmlInfo } from "./trata.js";
import { nombreCancion } from "./canciones-jw.js";
import { agendaFinde } from "./finde.js";
import * as Sem from "./semanas.js";
import * as H from "../comun/en-hora.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { capaConAtras, dialogo, el, esc, ico, $, toast } from "../comun/ui.js";
const limpio = (x) => String(x || "").replace(/^\d+\.\s*/, "").replace(/\s*\(\d+\s*min\.?\)\s*$/i, "").trim();
/** El orden de la reunión, parte a parte, con sus minutos. */
export function agenda(s) {
    const va = idiomaActual() === "va";
    const it = [];
    const can = s.canciones || [];
    it.push({ id: "cancion1", sec: "", tit: t("Canción {n} y oración", { n: can[0] || "" }).replace("  ", " "), sub: nombreCancion(can[0]), min: 5, nota: true, quien: s.oracion_inicial || "" });
    it.push({ id: "intro", sec: "", tit: t("Palabras de introducción"), min: 1, quien: s.presidente || "" });
    for (const [i, p] of (s.tesoros || []).entries()) {
        const lec = L.clave(p.titulo).includes("lectura");
        it.push({ id: `tesoros:${i}`, parte: p, sec: "tes", tit: partirLectura(limpio(p.titulo)).titulo, sub: partirLectura(limpio(p.titulo)).texto, min: Number(p.min) || 0, quien: p.p || "", aux: lec ? p.a || "" : "", est: lec ? [p.p, p.a] : [] });
    }
    for (const [i, p] of (s.maestros || []).entries()) {
        it.push({ id: `maestros:${i}`, parte: p, sec: "mae", tit: limpio(p.titulo), min: Number(p.min) || 0, quien: L.nombresParte(p).join(" · "), aux: L.nombresParte(p, "A").join(" · "), est: [p.p, p.a] });
    }
    it.push({ id: "cancion2", sec: "", tit: t("Canción {n}", { n: can[1] || "" }).trim(), sub: nombreCancion(can[1]), min: 3, quien: "", cancion: true, nota: true });
    for (const [i, p] of (s.vida || []).entries())
        it.push({ id: `vida:${i}`, parte: p, sec: "vida", tit: limpio(p.titulo), min: Number(p.min) || 0, quien: p.p || "" });
    if (s.visita)
        it.push({ id: "estudio", sec: "vida", tit: t("Discurso del superintendente"), min: 30, quien: t("Superintendente de circuito") });
    else if (s.estudio)
        it.push({ id: "estudio", parte: s.estudio, sec: "vida", tit: limpio(s.estudio.titulo) || (va ? "Estudi bíblic de congregació" : "Estudio bíblico de la congregación"), min: Number(s.estudio.min) || 30,
            quien: s.estudio.conductor || "", aux: s.estudio.lector ? t("Lector: {n}", { n: s.estudio.lector }) : "", auxTxt: true });
    it.push({ id: "conclusion", sec: "", tit: t("Palabras de conclusión"), min: 3, quien: s.presidente || "" });
    it.push({ id: "cancion3", sec: "", tit: t("Canción {n} y oración", { n: can[2] || "" }).replace("  ", " "), sub: nombreCancion(can[2]), min: 5, nota: true, quien: s.oracion_final || "" });
    return it.filter((x) => x.tit);
}
/** 1.0.153: lo que viene después de la parte i. Si es la canción del medio, también la parte que va detrás, que es la que tiene a alguien. */
export function loSiguiente(items, i) {
    const x = items[i + 1];
    if (!x)
        return [];
    return x.cancion && items[i + 2] ? [x, items[i + 2]] : [x];
}
/** «Canción 2 y oración» son dos cosas: debajo se dice cuál es la canción y quién hace la oración. */
const conOracion = (x) => !!x.nota && !x.cancion;
const etiqueta = (x, txt) => (conOracion(x) ? `<span class="mr-et">${esc(txt)}</span> ` : "");
/** El nombre y el icono de cada sección. */
const seccion = (x) => ({
    tes: { nombre: t("Tesoros de la Biblia"), icono: iconoReunion("tesoros") },
    mae: { nombre: t("Seamos mejores maestros"), icono: iconoReunion("maestros") },
    vida: { nombre: t("Nuestra vida cristiana"), icono: iconoReunion("vida") },
    dis: { nombre: t("Discurso público"), icono: ico("discurso") },
    ata: { nombre: t("Estudio de La Atalaya"), icono: ico("atalaya") },
    sup: { nombre: t("Superintendente de circuito"), icono: ico("discurso") },
    "": { nombre: "", icono: x.nota ? iconoReunion("cancion") : "" },
})[x.sec];
// ---------------------------------------------------------------- 1.0.177 las horas, propias del Modo reunión
// Verlas o no se decide aquí, en cada dispositivo: no cambia el PDF ni el programa. La hora a la que empieza es de toda la congregación.
const K_HORAS = "asig.modo.horas";
function preferencias() {
    try {
        const x = JSON.parse(localStorage.getItem(K_HORAS) || "{}");
        return x && typeof x === "object" ? x : {};
    }
    catch {
        return {};
    }
}
/** La hora a la que empieza esa reunión, o "" si nadie la ha puesto. */
export const horaInicio = (cual) => { const h = S.datos.cfg[CAMPOS_HORA[cual].hora]; return horaValida(h) ? h : ""; };
export const verHoras = (cual) => !!horaInicio(cual) && preferencias()[cual] !== false;
export function ponerVerHoras(cual, si) {
    try {
        localStorage.setItem(K_HORAS, JSON.stringify({ ...preferencias(), [cual]: si }));
    }
    catch (e) {
        S.registrarError(e, "horas del Modo reunión");
    }
}
/** Pregunta a qué hora empieza la reunión. Devuelve si se ha guardado. */
export function pedirHora(cual, terminaA) {
    const c = CAMPOS_HORA[cual];
    const cuerpo = el(`<div><label class="campo"><span>${esc(t("La reunión empieza a las"))}</span><input type="time" class="mo-inicio" value="${esc(horaInicio(cual) || c.inicial)}"></label>
    <p class="mo-fin" style="margin:10px 0 0" aria-live="polite"></p></div>`);
    const hora = $(".mo-inicio", cuerpo);
    const pintar = () => { $(".mo-fin", cuerpo).textContent = horaValida(hora.value) ? t("Esta semana termina a las {h}.", { h: terminaA(hora.value) }) : ""; };
    hora.oninput = pintar;
    pintar();
    return new Promise((ok) => {
        dialogo({ titulo: t("¿A qué hora empieza la reunión?"), cuerpo, alCerrar: (v) => ok(v === true), pie: [{ texto: t("Cancelar"), valor: null },
                { texto: t("Guardar"), clase: "acento", accion: (d) => {
                        if (!horaValida(hora.value)) {
                            toast(t("Escribe a qué hora empieza la reunión."), { error: true });
                            return;
                        }
                        S.datos.cfg[c.hora] = hora.value;
                        S.guardar("cfg");
                        d.cerrar(true);
                    } }] });
    });
}
const sitios = new Map();
const claveSitio = (mier, cual) => `${mier}:${cual}`;
/** Solo vale durante la misma reunión: a las tres horas se empieza de nuevo. */
export function sitioGuardado(mier, cual) {
    const x = sitios.get(claveSitio(mier, cual));
    return x && Date.now() - x.visto < 3 * 3600e3 ? x : undefined;
}
/** Lo que cambia de una reunión a otra. */
export function datosReunion(mier, cual) {
    if (cual === "finde") {
        const items = agendaFinde(mier), f = L.diaFinde(mier, Number(S.datos.cfg.dia_finde ?? 5)), id = idiomaActual();
        return { items, fecha: f, texto: `${L.may((id === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)])}, ${L.fechaCorta(f, id)}`,
            horas: (h) => horarioSeguido(items, h), anuncios: null };
    }
    const s = Sem.semanaDe(mier);
    if (!s)
        return null;
    return { items: agenda(s), fecha: L.diaReunion(s.fecha, s.visita, Number(S.datos.cfg.dia_reunion ?? 2)),
        texto: L.textoDia(s.fecha, s.visita, { idioma: idiomaActual(), mayuscula: true, diaNormal: Number(S.datos.cfg.dia_reunion ?? 2) }),
        horas: (h) => horario(s, h), anuncios: String(s.anuncios || "").split("\n").map((x) => x.trim()).filter(Boolean) };
}
const minutosTxt = (n) => (n === 1 ? t("1 minuto") : t("{n} minutos", { n }));
/** El momento en que empezaba la reunión: a su hora si es hoy; si no hay hora puesta (o se está ensayando), desde que se tocó «Empezar». */
function origen(marcha, fecha, hora) {
    const desde = marcha.empezo - marcha.iba * 1000;
    if (!hora)
        return desde;
    const puesta = new Date(`${fecha}T${hora}:00`).getTime();
    return Math.abs(desde - puesta) <= 45 * 60e3 ? puesta : desde;
}
const NOMBRE_TIPO = {
    cancion: () => t("Canciones"), intro: () => t("Palabras de introducción"), discurso: () => t("Discurso de Tesoros de la Biblia"), perlas: () => t("Busquemos perlas escondidas"),
    lectura: () => t("Lectura de la Biblia"), maestros: () => t("Seamos mejores maestros"), vida: () => t("Nuestra vida cristiana"), estudio: () => t("Estudio bíblico de la congregación"),
    conclusion: () => t("Palabras de conclusión"), publico: () => t("Discurso público"), atalaya: () => t("Estudio de La Atalaya"), super: () => t("Discurso del superintendente"),
};
/** «Partes que suelen pasarse», con lo de las últimas reuniones. Vacío si aún no se ha medido ninguna. */
export function htmlSuelen(cual) {
    const r = H.suelenPasarse(S.datos.cfg.tiempos, cual);
    if (!r.reuniones)
        return "";
    if (r.reuniones < H.MINIMO)
        return `<p class="suave">${esc(t("Cuando lo hayáis usado en {n} reuniones, aquí verás qué partes suelen pasarse.", { n: H.MINIMO }))}</p>`;
    if (!r.partes.length)
        return `<p>${esc(t("Ninguna parte suele pasarse."))}</p>`;
    return `<ul class="eh-lista">${r.partes.map((x) => `<li><b>${esc(NOMBRE_TIPO[x.tipo]())}</b><span>${esc(t("{a} de {b} reuniones, unos {m} min de más", { a: x.veces, b: x.de, m: x.min }))}</span></li>`).join("")}</ul>`;
}
const mmss = (seg) => { const a = Math.abs(Math.round(seg)); return `${seg < 0 ? "−" : ""}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`; };
export function abrirModoReunion(mier, cual = "entre", alCerrar) {
    let reu = datosReunion(mier, cual);
    if (!reu) {
        toast(t("Aún no hay programa para esta semana."), { error: true });
        return;
    }
    let { items } = reu, anuncios = reu.anuncios || [];
    let horas = {};
    const antes = sitioGuardado(mier, cual), alli = antes ? items.findIndex((x) => x.id === antes.id) : -1;
    let i = Math.max(0, alli), inicio = alli < 0 ? null : antes.inicio, pasado = alli < 0 ? 0 : antes.pasado, timer = null, trataAbierto = false;
    const dichos = new Set();
    // 1.0.199 lo que lleva cada parte (volver a una sigue por donde iba) y desde cuándo se mide la reunión
    const hechos = new Map(alli < 0 ? [] : antes.hechos);
    let marcha = alli < 0 ? null : antes.marcha, plan = [], apuntado = false;
    const capa = el(`<div class="modo-r" role="dialog" aria-modal="true" aria-label="${esc(t("Modo reunión"))}">
    <div class="mr-arr"><div class="mr-tit"><b>${esc(cual === "finde" ? t("Reunión fin de semana") : t("Reunión entre semana"))}</b><span class="mr-fecha">${esc(reu.texto)}</span></div>
      <div class="mr-arr-bts"><button class="btn mr-horas" aria-label="${esc(t("Horas de cada parte"))}">${ico("reloj")}<span>${esc(t("Horas"))}</span></button>${reu.anuncios ? `<button class="btn mr-an" aria-label="${esc(t("Anuncios"))}">${ico("campana")}<span>${esc(t("Anuncios"))}</span><i class="mr-n oculto"></i></button>` : ""}
      <button class="btn mr-salir" aria-label="${esc(t("Cerrar"))}">✕</button></div></div>
    <button type="button" class="mr-ver-lista" aria-expanded="false"><span class="mr-cuantas"></span><span>${esc(t("Ver todas las partes"))}</span>${ico("abajo")}</button>
    <div class="mr-va oculto" role="status"></div>
    <div class="mr-cuerpo"><aside class="mr-lista"></aside><main class="mr-parte"></main></div>
    <div class="mr-despues" aria-live="polite"></div>
    <div class="mr-pie"><button class="btn mr-ant" aria-label="${esc(t("Anterior"))}">${ico("izq")}<span>${esc(t("Anterior"))}</span></button>
      <button class="btn acento mr-go"></button>
      <button class="btn mr-sig" aria-label="${esc(t("Siguiente"))}"><span>${esc(t("Siguiente"))}</span>${ico("der")}</button></div>
    <div class="mr-panel oculto"></div></div>`);
    const verLista = $(".mr-ver-lista", capa);
    const abrirLista = (si) => { capa.classList.toggle("con-lista", si); verLista.setAttribute("aria-expanded", String(si)); if (si)
        capa.querySelector(".mr-item.activa")?.scrollIntoView({ block: "center" }); };
    verLista.onclick = () => abrirLista(!capa.classList.contains("con-lista"));
    const lista = $(".mr-lista", capa), parte = $(".mr-parte", capa), go = $(".mr-go", capa), panel = $(".mr-panel", capa), despues = $(".mr-despues", capa);
    const segundos = () => pasado + (inicio ? (Date.now() - inicio) / 1000 : 0);
    // ---- 1.0.199 si van en hora, cuánto y qué se puede acortar
    const va = $(".mr-va", capa), bSig = $(".mr-sig", capa);
    const alDiaPlan = () => { plan = H.tramos(items, reu.horas("00:00")); };
    const desdeInicio = () => (Date.now() - origen(marcha, reu.fecha, horaInicio(cual))) / 1000;
    const pintarVa = () => {
        const k = plan.findIndex((x) => x.id === items[i].id);
        let txt = "", clase = "";
        if (marcha && k >= 0) {
            const llevan = segundos(), tarde = H.retraso(plan[k], desdeInicio(), llevan), n = H.enMinutos(tarde), ultima = plan[plan.length - 1];
            const d = new Date(origen(marcha, reu.fecha, horaInicio(cual)) + (ultima.ini + ultima.dura + tarde) * 1000);
            const acaba = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
            clase = n >= 5 ? "muy" : n >= 1 ? "tarde" : "bien";
            txt = `<b>${esc(n >= 1 ? t("Vais {m} tarde", { m: minutosTxt(n) }) : n <= -1 ? t("Vais {m} por delante", { m: minutosTxt(-n) }) : t("Vais en hora"))}</b><span>${esc(t("Acabaríais a las {h}", { h: acaba }))}</span>`;
            if (n >= 2) {
                const r = H.recortes(plan, k, llevan, n);
                if (r.partes.length)
                    txt += `<p>${esc(t("Se puede acortar:"))} ${r.partes.map((x) => `<b>${esc(x.id === plan[k].id ? t("esta parte") : x.tit)}</b> ${esc(t("({n} min)", { n: x.min }))}`).join(", ")}${r.faltan ? `. ${esc(t("Aun así, acabaríais {m} tarde.", { m: minutosTxt(r.faltan) }))}` : ""}</p>`;
            }
        }
        // solo si cambia: quien usa un lector de pantalla no lo oye cada segundo
        if (va.dataset.txt !== clase + txt) {
            va.dataset.txt = clase + txt;
            va.innerHTML = txt;
            va.className = `mr-va ${clase || "oculto"}`;
        }
        const fin = i === items.length - 1 && !!marcha;
        if (bSig.classList.contains("fin") !== fin) {
            bSig.classList.toggle("fin", fin);
            bSig.innerHTML = fin ? `<span>${esc(t("Terminar"))}</span>${ico("hecho")}` : `<span>${esc(t("Siguiente"))}</span>${ico("der")}`;
            bSig.setAttribute("aria-label", t(fin ? "Terminar" : "Siguiente"));
        }
        bSig.disabled = i === items.length - 1 && !fin;
    };
    /** Guarda lo que ha durado cada parte, sin nombres. Solo el día de la reunión: un ensayo no cuenta, ni un reloj olvidado. */
    const apuntar = (tarde) => {
        apuntado = true;
        if (reu.fecha !== L.hoyIso() || tarde > 3600)
            return;
        S.datos.cfg.tiempos = H.guardarMedida(S.datos.cfg.tiempos, mier, cual, H.medir(plan, hechos, tarde));
        S.guardar("cfg");
    };
    const terminar = () => {
        if (!marcha || !plan.length || document.querySelector(".velo"))
            return;
        const ultima = plan[plan.length - 1], tarde = desdeInicio() - (ultima.ini + ultima.dura), n = H.enMinutos(tarde);
        pasado = segundos();
        inicio = null;
        hechos.set(items[i].id, pasado);
        apuntar(tarde);
        tic();
        const hoy = H.pasadas(plan, hechos), suelen = htmlSuelen(cual);
        dialogo({ titulo: t("Cómo ha ido de tiempo"), clase: "eh-fin", cuerpo: el(`<div><p class="eh-res ${n >= 1 ? "tarde" : "bien"}">${esc(n >= 1 ? t("Habéis acabado {m} tarde.", { m: minutosTxt(n) }) : n <= -1 ? t("Habéis acabado {m} antes.", { m: minutosTxt(-n) }) : t("Habéis acabado en hora."))}</p>
      <h3>${esc(t("Hoy se han pasado"))}</h3>${hoy.length ? `<ul class="eh-lista">${hoy.map((x) => `<li><b>${esc(x.tit)}</b><span>${esc(t("{n} min de más", { n: x.min }))}</span></li>`).join("")}</ul>` : `<p>${esc(t("Ninguna parte se ha pasado."))}</p>`}
      ${suelen ? `<h3>${esc(t("Suelen pasarse"))}</h3>${suelen}` : ""}</div>`),
            pie: [{ texto: t("Volver"), valor: null }, { texto: t("Salir"), clase: "acento", accion: (d) => { d.cerrar(); cerrar(); } }] });
    };
    const tic = () => {
        pintarVa();
        const x = items[i], q = x.min * 60 - segundos();
        const r = $(".mr-reloj", parte);
        if (!r)
            return;
        r.textContent = mmss(q);
        r.className = "mr-reloj " + (q < 0 ? "pasado" : q <= 30 && x.min ? "casi" : "");
        $(".mr-barra i", parte).style.width = `${x.min ? Math.min(100, (100 * segundos()) / (x.min * 60)) : 0}%`;
        go.textContent = inicio ? t("Parar") : segundos() ? t("Seguir") : t("Empezar");
    };
    const pintar = () => {
        const x = items[i];
        lista.innerHTML = "";
        items.forEach((y, j) => {
            if (y.sec && y.sec !== items[j - 1]?.sec)
                lista.appendChild(el(`<h3 class="mr-lsec ${y.sec}">${seccion(y).icono}<span>${esc(seccion(y).nombre)}</span></h3>`));
            const b = el(`<button class="mr-item ${y.sec} ${j === i ? "activa" : ""} ${j < i ? "hecha" : ""}" ${j === i ? `aria-current="step"` : ""}><span class="mr-min">${y.min}′</span><span>${esc(y.tit)}${y.sub && (y.sec === "tes" || y.nota) ? `<small>${esc(y.sub)}</small>` : ""}${horas[y.id] ? `<small>${esc(textoRango(horas[y.id]))}</small>` : ""}</span></button>`);
            b.onclick = () => { abrirLista(false); ir(j); };
            lista.appendChild(b);
        });
        const est = (x.est || []).filter(Boolean).map((n) => L.buscarHermano(S.datos.hermanos, n)).filter(Boolean);
        const info = x.parte && infoDeParte(x.parte);
        parte.scrollTop = 0;
        $(".mr-cuantas", capa).textContent = t("{n} de {t}", { n: i + 1, t: items.length });
        const sec = seccion(x);
        parte.innerHTML = `<section class="mr-carta ${x.sec}">${sec.nombre ? `<div class="mr-sec">${sec.icono}<span>${esc(sec.nombre)}</span></div>` : ""}
      <div class="mr-dentro">
      <h2>${!sec.nombre && sec.icono ? sec.icono : ""}<span>${esc(x.tit)}</span></h2>
      ${x.sub ? `<div class="mr-sub">${etiqueta(x, t("Canción:"))}${esc(x.sub)}</div>` : ""}
      ${x.quien ? `<div class="mr-quien">${etiqueta(x, t("Oración:"))}${esc(x.quien)}</div>` : x.cancion ? "" : `<div class="mr-quien sin">${etiqueta(x, t("Oración:"))}${esc(t("Sin asignar"))}</div>`}
      ${x.aux ? `<div class="mr-aux">${x.auxTxt ? "" : `<span>${esc(t("Sala auxiliar"))}:</span> `}${esc(x.aux)}</div>` : ""}
      <div class="mr-crono"><div class="mr-reloj"></div><div class="mr-barra"><i></i></div>
      <div class="mr-tiempo">${esc(x.min === 1 ? t("1 minuto") : t("{n} minutos", { n: x.min }))}${horas[x.id] ? ` · <span class="mr-hora">${esc(t("De {a} a {b}", { a: horas[x.id].ini, b: horas[x.id].fin }))}</span>` : ""}</div></div>
      ${info ? `<details class="mr-info" ${trataAbierto ? "open" : ""}><summary><span>${esc(t("De qué trata"))}</span>${ico("abajo")}</summary><div>${htmlInfo(info)}</div></details>` : ""}
      ${est.length ? `<div class="mr-lecc"></div>` : ""}</div></section>`;
        // quien lo abre en una parte lo quiere abierto también en las siguientes
        const trata = parte.querySelector("details");
        if (trata)
            trata.ontoggle = () => { if (trata.isConnected)
                trataAbierto = trata.open; };
        for (const h of est) {
            if (!h)
                continue;
            const b = el(`<button class="btn peq">${ico("hecho")}<span>${esc(t("Lección de {n}", { n: h.nombre.split(" ")[0] }))}</span></button>`);
            b.onclick = () => import("../hermanos/hermanos.js").then((H) => H.apuntarLeccion(h, () => { }, reu.fecha));
            $(".mr-lecc", parte).appendChild(b);
        }
        /** @type {HTMLButtonElement | ControlFormulario} */ $(".mr-ant", capa).disabled = i === 0;
        const sig = loSiguiente(items, i);
        despues.classList.toggle("oculto", !sig.length);
        // al empezar una sección se anuncia con su nombre: «Tesoros de la Biblia» y, debajo, la parte y quién la hace
        despues.innerHTML = sig.map((y, j) => `<div class="mr-desp ${y.sec}"><span class="mr-desp-et">${esc(j ? t("Luego") : t("Siguiente"))}</span><div>${y.sec && y.sec !== x.sec ? `<div class="mr-desp-sec">${seccion(y).icono}<span>${esc(seccion(y).nombre)}</span></div>` : ""}<span class="mr-desp-t">${esc(y.tit)}${y.sub ? ` <small>${esc(y.sub)}</small>` : ""}</span>${y.cancion ? "" : `<b>${etiqueta(y, t("Oración:"))}${esc(y.quien || t("Sin asignar"))}</b>`}${y.aux ? `<span class="mr-desp-aux">${y.auxTxt ? "" : `${esc(t("Sala auxiliar"))}: `}${esc(y.aux)}</span>` : ""}</div></div>`).join("");
        tic();
        lista.querySelector(".activa")?.scrollIntoView({ block: "nearest" });
    };
    const ir = (j) => {
        if (segundos())
            hechos.set(items[i].id, segundos());
        i = Math.max(0, Math.min(items.length - 1, j));
        pasado = hechos.get(items[i].id) || 0;
        if (inicio)
            inicio = Date.now();
        pintar();
    };
    go.onclick = () => {
        if (inicio) {
            pasado = segundos();
            inicio = null;
        }
        else {
            inicio = Date.now();
            apuntado = false;
            marcha ||= { empezo: inicio, iba: (plan.find((x) => x.id === items[i].id)?.ini || 0) + pasado };
        }
        tic();
    };
    $(".mr-ant", capa).onclick = () => ir(i - 1);
    bSig.onclick = () => (bSig.classList.contains("fin") ? terminar() : ir(i + 1));
    const pintarAnuncios = () => {
        panel.innerHTML = `<div class="mr-panel-cab"><b>${esc(t("Anuncios"))}</b><button class="btn peq mr-cerrar-an">✕</button></div>`;
        if (!anuncios.length)
            panel.appendChild(el(`<p class="suave">${esc(t("No hay anuncios para esta semana. Se escriben en Reunión, debajo de la limpieza."))}</p>`));
        anuncios.forEach((a) => {
            const c = el(`<label class="check mr-anuncio ${dichos.has(a) ? "dicho" : ""}"><input type="checkbox" ${dichos.has(a) ? "checked" : ""}> <span>${esc(a)}</span></label>`);
            $("input", c).onchange = (e) => { /** @type {HTMLInputElement} */ e.target.checked ? dichos.add(a) : dichos.delete(a); pintarAnuncios(); };
            panel.appendChild(c);
        });
        $(".mr-cerrar-an", panel).onclick = () => panel.classList.add("oculto");
    };
    if (reu.anuncios)
        $(".mr-an", capa).onclick = () => { pintarAnuncios(); panel.classList.toggle("oculto"); };
    // un toque las pone o las quita, solo aquí; la primera vez pregunta la hora de inicio
    const bHoras = $(".mr-horas", capa);
    const alDiaHoras = () => { const si = verHoras(cual); horas = si ? reu.horas(horaInicio(cual)) : {}; bHoras.setAttribute("aria-pressed", String(si)); };
    bHoras.onclick = async () => {
        if (horaInicio(cual))
            ponerVerHoras(cual, !verHoras(cual));
        else if (await pedirHora(cual, (h) => reu.horas(h).cancion3?.fin || ""))
            ponerVerHoras(cual, true);
        alDiaHoras();
        pintar();
    };
    alDiaHoras();
    alDiaPlan();
    // 1.0.177 Si alguien cambia el programa mientras está abierto (en este dispositivo o en otro), se pone al día sin perder la parte ni el reloj
    const numeroAnuncios = () => { const n = capa.querySelector(".mr-n"); if (n) {
        n.textContent = String(anuncios.length);
        n.classList.toggle("oculto", !anuncios.length);
    } };
    const huella = () => JSON.stringify([reu.items, reu.texto, reu.anuncios, horaInicio(cual)]);
    let puesto = huella();
    const alDia = () => {
        const nuevo = datosReunion(mier, cual);
        if (!nuevo?.items.length)
            return; // lo han borrado a mitad: se queda lo que había
        reu = nuevo;
        if (huella() === puesto)
            return;
        puesto = huella();
        const id = items[i].id, j = nuevo.items.findIndex((x) => x.id === id);
        items = nuevo.items;
        anuncios = nuevo.anuncios || [];
        i = j >= 0 ? j : Math.min(i, items.length - 1);
        $(".mr-fecha", capa).textContent = nuevo.texto;
        numeroAnuncios();
        alDiaHoras();
        alDiaPlan();
        pintar();
        if (!panel.classList.contains("oculto"))
            pintarAnuncios();
    };
    numeroAnuncios();
    for (const ev of ["nube-cambio", "datos-guardados"])
        window.addEventListener(ev, alDia);
    const teclas = (e) => {
        if (document.querySelector(".velo"))
            return; // hay una ventana encima: las teclas son suyas
        if (e.key === "Escape") {
            if (!panel.classList.contains("oculto"))
                panel.classList.add("oculto");
            else if (capa.classList.contains("con-lista"))
                abrirLista(false);
            else
                cerrar();
        }
        else if (e.key === "ArrowRight")
            ir(i + 1);
        else if (e.key === "ArrowLeft")
            ir(i - 1);
        else if (e.key === " " && e.target === document.body) {
            e.preventDefault();
            go.click();
        }
    };
    let wake = null;
    // al salir a otra app el móvil suelta el bloqueo: al volver, se pide otra vez para que no se apague la pantalla
    const despierta = () => {
        if (document.visibilityState !== "visible" || !capa.isConnected)
            return;
        try {
            navigator.wakeLock?.request("screen").then((w) => { if (capa.isConnected)
                wake = w;
            else
                w.release(); }).catch(() => { });
        }
        catch { /* sin bloqueo de pantalla */ }
    };
    const cerrar = () => {
        clearInterval(timer);
        document.removeEventListener("keydown", teclas);
        document.removeEventListener("visibilitychange", despierta);
        for (const ev of ["nube-cambio", "datos-guardados"])
            window.removeEventListener(ev, alDia);
        // si se sale en la última parte sin tocar «Terminar», se apunta igual
        const ultima = plan[plan.length - 1];
        if (marcha && !apuntado && ultima && items[i].id === ultima.id) {
            hechos.set(ultima.id, segundos());
            apuntar(H.retraso(ultima, desdeInicio(), segundos()));
        }
        if ((i || segundos()) && i < items.length - 1)
            sitios.set(claveSitio(mier, cual), { id: items[i].id, pasado, inicio, visto: Date.now(), hechos, marcha });
        else
            sitios.delete(claveSitio(mier, cual));
        capa.remove();
        soltar();
        try {
            wake?.release();
        }
        catch { /* nada */ }
        alCerrar?.();
    };
    $(".mr-salir", capa).onclick = cerrar;
    document.addEventListener("keydown", teclas);
    document.getElementById("capas").appendChild(capa);
    const soltar = capaConAtras(cerrar);
    timer = setInterval(tic, 500);
    document.addEventListener("visibilitychange", despierta);
    despierta();
    pintar();
}

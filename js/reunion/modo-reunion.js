// 1.0.77 Modo reunión: para el presidente. Cada parte en grande, quién la hace, su tiempo (avisa al pasarse) y los anuncios.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { iconoReunion } from "../comun/iconos-reunion.js";
import { horario, textoRango } from "../comun/horario.js";
import { infoDeParte } from "../comun/guia-info.js";
import { dialogoHoras, horaDeInicio, ponerHoras } from "./horas-partes.js";
import { htmlInfo } from "./trata.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, toast } from "../comun/ui.js";
const limpio = (x) => String(x || "").replace(/^\d+\.\s*/, "").replace(/\s*\(\d+\s*min\.?\)\s*$/i, "").trim();
/** El orden de la reunión, parte a parte, con sus minutos. */
export function agenda(s) {
    const va = idiomaActual() === "va";
    const it = [];
    const can = s.canciones || [];
    it.push({ id: "cancion1", sec: "", tit: t("Canción {n} y oración", { n: can[0] || "" }).replace("  ", " "), min: 5, nota: true, quien: s.oracion_inicial || "" });
    it.push({ id: "intro", sec: "", tit: t("Palabras de introducción"), min: 1, quien: s.presidente || "" });
    for (const [i, p] of (s.tesoros || []).entries()) {
        const lec = L.clave(p.titulo).includes("lectura");
        it.push({ id: `tesoros:${i}`, parte: p, sec: "tes", tit: limpio(p.titulo), min: Number(p.min) || 0, quien: p.p || "", aux: lec ? p.a || "" : "", est: lec ? [p.p, p.a] : [] });
    }
    for (const [i, p] of (s.maestros || []).entries()) {
        it.push({ id: `maestros:${i}`, parte: p, sec: "mae", tit: limpio(p.titulo), min: Number(p.min) || 0, quien: [p.p, p.p2].filter(Boolean).join(" · "), aux: [p.a, p.a2].filter(Boolean).join(" · "), est: [p.p, p.a] });
    }
    it.push({ id: "cancion2", sec: "", tit: t("Canción {n}", { n: can[1] || "" }).trim(), min: 3, quien: "", cancion: true, nota: true });
    for (const [i, p] of (s.vida || []).entries())
        it.push({ id: `vida:${i}`, parte: p, sec: "vida", tit: limpio(p.titulo), min: Number(p.min) || 0, quien: p.p || "" });
    if (s.visita)
        it.push({ id: "estudio", sec: "vida", tit: t("Discurso del superintendente"), min: 30, quien: t("Superintendente de circuito") });
    else if (s.estudio)
        it.push({ id: "estudio", parte: s.estudio, sec: "vida", tit: limpio(s.estudio.titulo) || (va ? "Estudi bíblic de congregació" : "Estudio bíblico de la congregación"), min: Number(s.estudio.min) || 30,
            quien: s.estudio.conductor || "", aux: s.estudio.lector ? t("Lector: {n}", { n: s.estudio.lector }) : "", auxTxt: true });
    it.push({ id: "conclusion", sec: "", tit: t("Palabras de conclusión"), min: 3, quien: s.presidente || "" });
    it.push({ id: "cancion3", sec: "", tit: t("Canción {n} y oración", { n: can[2] || "" }).replace("  ", " "), min: 5, nota: true, quien: s.oracion_final || "" });
    return it.filter((x) => x.tit);
}
/** 1.0.153: lo que viene después de la parte i. Si es la canción del medio, también la parte que va detrás, que es la que tiene a alguien. */
export function loSiguiente(items, i) {
    const x = items[i + 1];
    if (!x)
        return [];
    return x.cancion && items[i + 2] ? [x, items[i + 2]] : [x];
}
/** El icono de la sección o, en las canciones, las notas. */
const iconoSec = (x) => ({ tes: iconoReunion("tesoros"), mae: iconoReunion("maestros"), vida: iconoReunion("vida") }[x.sec] || (x.nota ? iconoReunion("cancion") : ""));
const mmss = (seg) => { const a = Math.abs(Math.round(seg)); return `${seg < 0 ? "−" : ""}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`; };
export function abrirModoReunion(mier) {
    const s = Sem.semanaDe(mier);
    if (!s) {
        toast(t("Aún no hay programa para esta semana."), { error: true });
        return;
    }
    const items = agenda(s);
    let horas = horario(s, horaDeInicio());
    let i = 0, inicio = null, pasado = 0, timer = null;
    const anuncios = String(s.anuncios || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const dichos = new Set();
    const capa = el(`<div class="modo-r" role="dialog" aria-modal="true" aria-label="${esc(t("Modo reunión"))}">
    <div class="mr-arr"><div><b>${esc(t("Modo reunión"))}</b><span class="mr-fecha">${esc(L.textoDia(s.fecha, s.visita, { idioma: idiomaActual(), mayuscula: true, diaNormal: Number(S.datos.cfg.dia_reunion ?? 2) }))}</span></div>
      <div class="mr-arr-bts"><button class="btn mr-horas" aria-label="${esc(t("Horas de cada parte"))}">${ico("reloj")}<span>${esc(t("Horas"))}</span></button><button class="btn mr-an">${ico("campana")}<span>${esc(t("Anuncios"))}${anuncios.length ? ` (${anuncios.length})` : ""}</span></button>
      <button class="btn mr-salir" aria-label="${esc(t("Cerrar"))}">✕</button></div></div>
    <div class="mr-cuerpo"><aside class="mr-lista"></aside><main class="mr-parte"></main></div>
    <div class="mr-despues" aria-live="polite"></div>
    <div class="mr-pie"><button class="btn mr-ant">${ico("izq")}<span>${esc(t("Anterior"))}</span></button>
      <button class="btn acento mr-go"></button>
      <button class="btn mr-sig"><span>${esc(t("Siguiente"))}</span>${ico("der")}</button></div>
    <div class="mr-panel oculto"></div></div>`);
    const lista = $(".mr-lista", capa), parte = $(".mr-parte", capa), go = $(".mr-go", capa), panel = $(".mr-panel", capa), despues = $(".mr-despues", capa);
    const segundos = () => pasado + (inicio ? (Date.now() - inicio) / 1000 : 0);
    const tic = () => {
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
            const b = el(`<button class="mr-item ${y.sec} ${j === i ? "activa" : ""} ${j < i ? "hecha" : ""}"><span class="mr-min">${y.min}′</span><span>${esc(y.tit)}${horas[y.id] ? `<small>${esc(textoRango(horas[y.id]))}</small>` : ""}</span></button>`);
            b.onclick = () => ir(j);
            lista.appendChild(b);
        });
        const est = (x.est || []).filter(Boolean).map((n) => L.buscarHermano(S.datos.hermanos, n)).filter(Boolean);
        const info = x.parte && infoDeParte(x.parte);
        parte.classList.toggle("con-info", !!info);
        parte.scrollTop = 0;
        parte.innerHTML = `<div class="mr-sec ${x.sec}">${iconoSec(x)}${esc({ tes: t("Tesoros de la Biblia"), mae: t("Seamos mejores maestros"), vida: t("Nuestra vida cristiana") }[x.sec] || "")}</div>
      <h2>${esc(x.tit)}</h2>
      ${horas[x.id] ? `<div class="mr-hora">${esc(t("De {a} a {b}", { a: horas[x.id].ini, b: horas[x.id].fin }))}</div>` : ""}
      ${x.quien ? `<div class="mr-quien">${esc(x.quien)}</div>` : ""}
      ${x.aux ? `<div class="mr-aux">${x.auxTxt ? "" : `<span>${esc(t("Sala auxiliar"))}:</span> `}${esc(x.aux)}</div>` : ""}
      <div class="mr-reloj"></div><div class="mr-barra"><i></i></div>
      <div class="mr-tiempo suave">${esc(t("{n} minutos", { n: x.min }))}</div>
      ${info ? `<section class="mr-info" aria-label="${esc(t("De qué trata"))}"><h3>${esc(t("De qué trata"))}</h3>${htmlInfo(info)}</section>` : ""}
      ${est.length ? `<div class="mr-lecc"></div>` : ""}`;
        for (const h of est) {
            if (!h)
                continue;
            const b = el(`<button class="btn peq">${ico("hecho")}<span>${esc(t("Lección de {n}", { n: h.nombre.split(" ")[0] }))}</span></button>`);
            b.onclick = () => import("../hermanos/hermanos.js").then((H) => H.apuntarLeccion(h, () => { }, L.diaReunion(s.fecha, s.visita, Number(S.datos.cfg.dia_reunion ?? 2))));
            $(".mr-lecc", parte).appendChild(b);
        }
        /** @type {HTMLButtonElement | ControlFormulario} */ $(".mr-ant", capa).disabled = i === 0;
        /** @type {HTMLButtonElement | ControlFormulario} */ $(".mr-sig", capa).disabled = i === items.length - 1;
        const sig = loSiguiente(items, i);
        despues.classList.toggle("oculto", !sig.length);
        despues.innerHTML = sig.map((y, j) => `<div class="mr-desp ${y.sec}"><span class="mr-desp-et">${esc(j ? t("Luego") : t("Siguiente"))}:</span> <span>${esc(y.tit)}</span>${y.cancion ? "" : ` <b>${esc(y.quien || t("Sin asignar"))}</b>`}${y.aux ? ` <span class="mr-desp-aux">${y.auxTxt ? "" : `${esc(t("Sala auxiliar"))}: `}${esc(y.aux)}</span>` : ""}</div>`).join("");
        tic();
        lista.querySelector(".activa")?.scrollIntoView({ block: "nearest" });
    };
    const ir = (j) => { i = Math.max(0, Math.min(items.length - 1, j)); const corriendo = !!inicio; pasado = 0; inicio = corriendo ? Date.now() : null; pintar(); };
    go.onclick = () => { if (inicio) {
        pasado = segundos();
        inicio = null;
    }
    else
        inicio = Date.now(); tic(); };
    $(".mr-ant", capa).onclick = () => ir(i - 1);
    $(".mr-sig", capa).onclick = () => ir(i + 1);
    const pintarAnuncios = () => {
        panel.innerHTML = `<div class="mr-panel-cab"><b>${esc(t("Anuncios"))}</b><button class="btn peq mr-cerrar-an">✕</button></div>`;
        if (!anuncios.length)
            panel.appendChild(el(`<p class="suave">${esc(t("No hay anuncios para esta semana. Se escriben en Reunión, debajo de la limpieza."))}</p>`));
        anuncios.forEach((a, j) => {
            const c = el(`<label class="check mr-anuncio ${dichos.has(j) ? "dicho" : ""}"><input type="checkbox" ${dichos.has(j) ? "checked" : ""}> <span>${esc(a)}</span></label>`);
            $("input", c).onchange = (e) => { /** @type {HTMLInputElement} */ e.target.checked ? dichos.add(j) : dichos.delete(j); pintarAnuncios(); };
            panel.appendChild(c);
        });
        $(".mr-cerrar-an", panel).onclick = () => panel.classList.add("oculto");
    };
    $(".mr-an", capa).onclick = () => { pintarAnuncios(); panel.classList.toggle("oculto"); };
    // un toque las pone o las quita; la primera vez pregunta la hora de inicio
    const bHoras = $(".mr-horas", capa);
    const alDiaHoras = () => { horas = horario(s, horaDeInicio()); bHoras.setAttribute("aria-pressed", String(!!horaDeInicio())); };
    bHoras.onclick = async () => { if (horaDeInicio() || S.datos.cfg.hora_reunion)
        await ponerHoras(!horaDeInicio());
    else
        await dialogoHoras(true, s); alDiaHoras(); pintar(); };
    alDiaHoras();
    const teclas = (e) => {
        if (document.querySelector(".velo"))
            return; // hay una ventana encima: las teclas son suyas
        if (e.key === "Escape") {
            if (!panel.classList.contains("oculto"))
                panel.classList.add("oculto");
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
    const cerrar = () => { clearInterval(timer); document.removeEventListener("keydown", teclas); capa.remove(); try {
        wake?.release();
    }
    catch { /* nada */ } };
    $(".mr-salir", capa).onclick = cerrar;
    document.addEventListener("keydown", teclas);
    document.getElementById("capas").appendChild(capa);
    timer = setInterval(tic, 500);
    try {
        navigator.wakeLock?.request("screen").then((w) => { wake = w; }).catch(() => { });
    }
    catch { /* sin bloqueo de pantalla */ }
    pintar();
}

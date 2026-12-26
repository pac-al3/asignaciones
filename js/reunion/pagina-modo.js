// 1.0.177 «Modo reunión» en el menú: se elige la semana y se abre la reunión de entre semana o la del fin de semana.
// Todo sale del programa, de Servicios y de Discursos: aquí solo se guarda la hora a la que empieza y, desde la 1.0.199, lo que dura cada clase de parte.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { esMovil, el, esc, ico, $ } from "../comun/ui.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { ir, refrescar, veo, cambio } from "../app.js";
import { abrirModoReunion, datosReunion, horaInicio, htmlSuelen, pedirHora, ponerVerHoras, sitioGuardado, verHoras } from "./modo-reunion.js";
import { abrirFinde, resumenFinde } from "./finde.js";
import { navSemana } from "./reunion.js";
import * as Sem from "./semanas.js";
let elegida = "";
const fechaDe = (mier, cual) => (cual === "finde" ? L.diaFinde(mier, Number(S.datos.cfg.dia_finde ?? 5))
    : L.diaReunion(mier, Sem.visita(mier), Number(S.datos.cfg.dia_reunion ?? 2)));
/** Quien ve cada reunión aquí es quien ya la veía en «Esta semana». */
const veoReunion = (cual) => (cual === "finde" ? ["finde", "servicios", "discursos"] : ["reunion", "hojitas", "servicios"]).some(veo);
function falta(mier, cual) {
    if (cual === "finde") {
        const r = resumenFinde(mier);
        return !r.presidente || !r.discurso || r.lector === "";
    }
    const s = Sem.semanaDe(mier);
    return !(s?.presidente || "").trim() || Sem.partesSinNadie(s) > 0;
}
function tarjeta(mier, cual, principal) {
    const f = fechaDe(mier, cual), id = idiomaActual(), hoy = L.hoyIso(), sin = Sem.sinReunion(mier, cual);
    const c = el(`<section class="carta mo-carta" data-reunion="${cual}" style="--c:${cual === "finde" ? "#3f6212" : "#2c5aa0"}">
    <div class="mo-cab"><span class="mo-ico">${ico(cual === "finde" ? "atalaya" : "reunion")}</span><div><h2>${esc(cual === "finde" ? t("Reunión fin de semana") : t("Reunión entre semana"))}</h2>
    <p>${esc(L.may((id === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)]))}, ${esc(L.fechaCorta(f, id))}${f === hoy ? ` · <b>${esc(t("Hoy"))}</b>` : f < hoy ? ` · ${esc(t("Ya ha sido"))}` : ""}</p></div></div></section>`);
    if (sin) {
        c.appendChild(el(`<p class="mo-nada"><b>${esc(sin)}</b> · ${esc(t("No hay reunión."))}</p>`));
        return c;
    }
    const reu = datosReunion(mier, cual);
    if (!reu) {
        c.appendChild(el(`<p class="mo-nada">${esc(t("Aún no hay programa para esta semana."))}</p>`));
        if (cambio("reunion")) {
            const b = el(`<button type="button" class="btn" data-a="poner-programa">${esc(t("Ir a Reunión entre semana"))}</button>`);
            b.onclick = () => ir("reunion");
            c.appendChild(b);
        }
        return c;
    }
    // lo que está sin nadie, con un toque para ponerlo
    const puedo = cambio(cual === "finde" ? "finde" : "reunion");
    if (falta(mier, cual)) {
        const txt = `<i class="mo-punto"></i><span>${esc(t("Falta poner a alguien"))}</span>`;
        const b = puedo ? el(`<button type="button" class="mo-falta" data-a="falta">${txt}${ico("der")}</button>`) : el(`<div class="mo-falta">${txt}</div>`);
        if (puedo)
            b.onclick = () => { if (cual === "finde")
                abrirFinde(mier);
            else
                void import("./reunion.js").then((R) => R.abrirReunion(mier)); };
        c.appendChild(b);
    }
    const hora = horaInicio(cual), con = verHoras(cual), hs = reu.horas(hora);
    const h = el(`<div class="mo-horas"><label class="check"><input type="checkbox" ${con ? "checked" : ""}> <span>${esc(t("Ver a qué hora empieza y acaba cada parte"))}</span></label>
    ${con ? `<div class="mo-hora"><span>${esc(t("De {a} a {b}", { a: hora, b: hs.cancion3?.fin || "" }))}</span><button type="button" class="btn peq" data-a="hora">${esc(t("Cambiar la hora"))}</button></div>` : ""}</div>`);
    const cambiar = async () => { if (await pedirHora(cual, (x) => reu.horas(x).cancion3?.fin || ""))
        ponerVerHoras(cual, true); refrescar(); };
    const si = $("input", h);
    si.onchange = () => { if (si.checked && !hora)
        return void cambiar(); ponerVerHoras(cual, si.checked); refrescar(); };
    const bh = $("[data-a=hora]", h);
    if (bh)
        bh.onclick = cambiar;
    c.appendChild(h);
    const b = el(`<button type="button" class="btn ${principal ? "acento" : ""} mo-abrir" data-a="abrir-modo">${ico("modo")}<span>${esc(sitioGuardado(mier, cual) ? t("Seguir por donde iba") : t("Abrir el Modo reunión"))}</span></button>`);
    b.onclick = () => abrirModoReunion(mier, cual, refrescar);
    c.appendChild(b);
    return c;
}
export function paginaModo(cont) {
    const hoy = L.hoyIso(), id = idiomaActual(), esta = Sem.miercolesDe(hoy);
    const proxima = fechaDe(esta, "finde") >= hoy ? esta : L.masDias(esta, 7);
    const semanas = [...Array(17).keys()].map((n) => L.masDias(esta, 7 * (n - 4)));
    const mier = semanas.includes(elegida) ? elegida : proxima;
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Modo reunión"))}</h1></div></div>`));
    const caja = el(`<div class="modo-pag"><p class="suave mo-que">${esc(t("Para usarlo durante la reunión: cada parte en grande, quién la hace y su tiempo."))}</p></div>`);
    const movil = esMovil(), nav = navSemana(semanas.map((x) => { const { a, m } = L.partes(x); return { valor: x, texto: L.rangoSemana(x, id), grupo: `${L.may(L.mesTxt(m, id))} ${a}` }; }), mier, movil ? t("Modo reunión") : mier === esta ? t("Esta semana") : mier === L.masDias(esta, 7) ? t("La semana que viene") : L.rangoSemana(mier, id), movil || mier === esta || mier === L.masDias(esta, 7) ? L.rangoSemana(mier, id) : "", (x) => { elegida = x; refrescar(); });
    if (movil)
        nav.dataset.titulo = "1"; // 1.0.186: en el teléfono, en la cabecera
    caja.appendChild(nav);
    const cuales = ["entre", "finde"].filter(veoReunion), dos = el(`<div class="mo-dos"></div>`);
    // un solo botón de color: el de la próxima reunión que se puede abrir
    const puede = cuales.filter((c) => !Sem.sinReunion(mier, c) && datosReunion(mier, c));
    const principal = puede.find((c) => fechaDe(mier, c) >= hoy) || puede[0];
    for (const c of cuales)
        dos.appendChild(tarjeta(mier, c, c === principal));
    caja.appendChild(dos);
    // 1.0.199 qué partes suelen pasarse, de las reuniones ya medidas
    const suelen = cuales.map((c) => [c, htmlSuelen(c)]).filter(([, h]) => h);
    if (suelen.length)
        caja.appendChild(el(`<section class="carta mo-suelen"><h2>${esc(t("Partes que suelen pasarse"))}</h2>${suelen.map(([c, h]) => `<h3>${esc(c === "finde" ? t("Reunión fin de semana") : t("Reunión entre semana"))}</h3>${h}`).join("")}</section>`));
    cont.appendChild(caja);
}

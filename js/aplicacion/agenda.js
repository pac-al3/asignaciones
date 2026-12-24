// 1.0.186 La agenda: así se abre Atril en el teléfono. Arriba, la semana; debajo, cada día con sus reuniones, lo que falta
// en cada una y lo que te toca a ti. En la tableta y el ordenador sigue «Esta semana» (inicio.ts).
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { $, $$, dialogo, el, esc, ico } from "../comun/ui.js";
import { cambio, ir, misTareas, refrescar, veo } from "../app.js";
import { navSemana } from "../reunion/reunion.js";
import { horaReunion } from "../reunion/horas-partes.js";
import { verReunion } from "../reunion/ver-reunion.js";
import { cajaCambiosRecientes } from "../reunion/coordinar.js";
import { fechaDe, hojitasDe, ponerReunion, programaFalta, serviciosFalta } from "../reunion/semana-movil.js";
import { cajaAtencion, cajaLoQueTeToca, porHacer } from "./inicio.js";
import { tarjetaPreparar } from "./preparar.js";
import { loQueMeToca, quienSoy } from "./yo.js";
const SEMANAS = 4;
const estado = { lunes: "", semanas: SEMANAS };
const lunesDe = (iso) => L.masDias(iso, -L.diaSemana(iso));
const dias = () => (idiomaActual() === "va" ? L.DIAS_VA : L.DIAS);
function fila(f) {
    const x = el(`<${f.fn ? `button type="button"` : "div"} class="ag-fila" style="--c:${f.color}" ${f.a ? `data-a="${f.a}"` : ""}>${ico(f.icono)}
    <span class="ag-t">${esc(f.texto)}${f.sub ? `<small>${esc(f.sub)}</small>` : ""}</span>${f.dato ? `<b class="${f.falta ? "falta" : f.bien ? "bien" : ""}">${esc(f.dato)}</b>` : ""}</${f.fn ? "button" : "div"}>`);
    if (f.fn)
        x.onclick = () => f.fn();
    return x;
}
const tarjeta = (filas) => { const c = el(`<section class="ag-carta"></section>`); c.append(...filas); return c; };
/** Lo que ya existía para el ordenador, en una hoja que se cierra al tocar cualquiera de sus botones. */
function enHoja(titulo, nodo) {
    const d = dialogo({ titulo, cuerpo: nodo, clase: "ag-hoja" });
    nodo.addEventListener("click", (e) => { if (e.target.closest("button"))
        d.cerrar(null); }, true);
}
// ---------------------------------------------------------------- una reunión
const soloHojitas = () => misTareas().includes("hojitas") && !misTareas().includes("reunion");
function abrir(mier, cual, pagina) {
    ponerReunion(mier, cual);
    ir(pagina);
}
function abrirPrograma(mier, cual) {
    const pagina = cual === "entre" ? "reunion" : "finde";
    if (veo(pagina))
        abrir(mier, cual, pagina);
    else
        verReunion(mier, cual);
}
function reunion(mier, cual, hoy, mias) {
    const f = fechaDe(mier, cual), pasada = f < hoy, color = cual === "entre" ? "#2c5aa0" : "#3f6212";
    const c = el(`<section class="ag-carta" data-reunion="${cual}" data-mier="${mier}"><button type="button" class="ag-cab" style="--c:${color}">${ico(cual === "entre" ? "reunion" : "atalaya")}<b>${esc(cual === "entre" ? t("Entre semana") : t("Fin de semana"))}</b><span>${esc(horaReunion(cual) || "")}</span></button></section>`);
    $(".ag-cab", c).onclick = () => abrirPrograma(mier, cual);
    if (mias.length)
        c.appendChild(fila({ icono: "persona", color: "#a8456f", texto: t("Te toca: {q}", { q: mias.join(", ") }) }));
    if (f === hoy && veo("modo"))
        c.appendChild(fila({ icono: "modo", color: "#8e3a9d", texto: t("Empezar la reunión"), a: "abrir-modo", fn: () => import("../reunion/modo-reunion.js").then((M) => M.abrirModoReunion(mier, cual)) }));
    const estadoDe = (n, leo) => (pasada || leo ? { dato: n === null ? t("Aún no está") : t("Ver") } : n === null ? { dato: t("Sin añadir"), falta: true }
        : n ? { dato: n === 1 ? t("falta 1") : t("faltan {n}", { n }), falta: true } : { dato: t("completo"), bien: true });
    const llevaProg = cual === "entre" ? cambio("reunion") && !soloHojitas() : cambio("finde");
    c.appendChild(fila({ icono: "lista", color, texto: t("Programa"), a: "programa", fn: () => abrirPrograma(mier, cual), ...estadoDe(programaFalta(mier, cual), !llevaProg) }));
    if (veo("servicios"))
        c.appendChild(fila({ icono: "servicios", color: "#a8650f", texto: t("Servicios"), a: "servicios", fn: () => abrir(mier, cual, "servicios"), ...estadoDe(serviciosFalta(mier, cual), !cambio("servicios")) }));
    if (cual === "entre" && veo("hojitas")) {
        const h = hojitasDe(mier);
        if (h.total)
            c.appendChild(fila({ icono: "hojitas", color: "#2c7a4b", texto: t("Hojitas"), a: "hojitas", fn: () => abrir(mier, cual, "hojitas"), ...estadoDe(h.faltan, false), ...(h.faltan || pasada ? {} : { dato: t("mandadas") }) }));
    }
    return c;
}
// ---------------------------------------------------------------- lo de hoy
function deHoy(hoy) {
    const res = [];
    // lo de cada reunión ya sale en su tarjeta
    for (const it of porHacer(hoy).filter((x) => !["partes", "servicios", "hojitas"].includes(x.paso))) {
        const programa = it.paso === "programa" && cambio("reunion") && !soloHojitas();
        const f = fila({ icono: it.ico, color: it.color, texto: it.tit, a: `hacer-${it.paso}`, fn: programa ? () => import("../reunion/reunion.js").then((R) => R.abrirImportar()) : it.fn });
        f.dataset.paso = it.paso;
        res.push(f);
    }
    if (!S.datos.hermanos.lista.length)
        return res;
    if (["reunion", "hojitas", "servicios"].some(cambio)) {
        const mier = Sem.miercolesDe(hoy), at = cajaAtencion(hoy, L.diaFinde(mier, Number(S.datos.cfg.dia_finde ?? 5)) >= hoy ? mier : L.masDias(mier, 7));
        if (at)
            res.push(fila({ icono: "campana", color: at.urgente ? "#c0392b" : "#5c6b73", texto: at.n === 1 ? t("1 aviso para revisar") : t("{n} avisos para revisar", { n: at.n }), a: "avisos", fn: () => enHoja(t("Avisos para revisar"), at.nodo) }));
    }
    let prep = null;
    try {
        prep = tarjetaPreparar(hoy);
    }
    catch (e) {
        S.registrarError(e, "preparar el mes");
    }
    if (prep) {
        const p = prep, titulo = t("Preparar {m}", { m: L.mesTxt(p.m, idiomaActual()) });
        res.push(fila({ icono: "varita", color: "#5c6b73", texto: titulo, dato: t("{n} de {t}", { n: p.hechos, t: p.total }), a: "preparar", fn: () => enHoja(titulo, p.nodo) }));
    }
    return res;
}
// ---------------------------------------------------------------- arriba: el mes y los siete días
/** ¿Le falta algo a esa reunión, de lo que lleva esta persona? */
const leFalta = (mier, cual) => (cambio(cual === "entre" ? "reunion" : "finde") && !(cual === "entre" && soloHojitas()) && programaFalta(mier, cual) !== 0)
    || (cambio("servicios") && serviciosFalta(mier, cual) > 0) || (cual === "entre" && cambio("hojitas") && hojitasDe(mier).faltan > 0);
function irASemana(lunes) { estado.lunes = lunes; estado.semanas = SEMANAS; refrescar(); }
function cabecera(hoy) {
    const id = idiomaActual(), este = lunesDe(hoy);
    const lista = [...Array(40).keys()].map((i) => L.masDias(este, 7 * (i - 13)));
    if (!lista.includes(estado.lunes)) {
        lista.push(estado.lunes);
        lista.sort();
    }
    const mesDe = (lunes) => L.partes(L.masDias(lunes, 3));
    const m = mesDe(estado.lunes);
    const nav = navSemana(lista.map((x) => ({ valor: x, texto: L.rangoSemana(L.masDias(x, 2), id), grupo: `${L.may(L.mesTxt(mesDe(x).m, id))} ${mesDe(x).a}` })), estado.lunes, L.may(L.mesTxt(m.m, id)), "", irASemana);
    nav.dataset.titulo = "1";
    const caja = el(`<div class="ag-dias" data-cab role="group" aria-label="${esc(t("Días de la semana"))}"></div>`);
    const mier = L.masDias(estado.lunes, 2);
    const con = new Map(["entre", "finde"].filter((c) => !Sem.sinReunion(mier, c)).map((c) => [fechaDe(mier, c), c]));
    for (let i = 0; i < 7; i++) {
        const f = L.masDias(estado.lunes, i), cual = con.get(f);
        const b = el(`<button type="button" class="${f === hoy ? "hoy" : ""}" data-f="${f}" aria-label="${esc(`${dias()[i]} ${L.partes(f).d}${cual ? `: ${cual === "entre" ? t("Entre semana") : t("Fin de semana")}` : ""}`)}"><small>${esc((id === "va" ? "LMXJVSG" : "LMXJVSD")[i])}</small><b>${L.partes(f).d}</b>${cual ? `<i class="${f >= hoy && leFalta(mier, cual) ? "falta" : ""}"></i>` : ""}</button>`);
        b.onclick = () => {
            // una reunión que ya no está en la lista (de estos días) se abre; si no, se va a ese día
            if (cual && !document.querySelector(`.ag-dia[data-f="${f}"]`))
                return abrirPrograma(mier, cual);
            const d = $$(".ag-dia").find((x) => x.dataset.f >= f);
            d?.scrollIntoView({ behavior: "smooth", block: "start" });
        };
        caja.appendChild(b);
    }
    return [nav, caja];
}
export function paginaAgenda(cont) {
    const hoy = L.hoyIso(), este = lunesDe(hoy);
    if (!estado.lunes)
        estado.lunes = este;
    cont.append(...cabecera(hoy));
    const desde = estado.lunes === este ? hoy : estado.lunes, hasta = L.masDias(estado.lunes, 7 * estado.semanas - 1);
    const porDia = new Map();
    const poner = (f, ...n) => { if (n.length && f >= desde && f <= hasta)
        porDia.set(f, [...(porDia.get(f) || []), ...n]); };
    const yo = S.datos.hermanos.lista.length ? quienSoy() : "";
    const mias = yo ? loQueMeToca(yo, 26) : [];
    if (desde === hoy) {
        const l = deHoy(hoy);
        if (l.length)
            poner(hoy, tarjeta(l));
    }
    for (let i = 0; i < estado.semanas; i++) {
        const mier = L.masDias(estado.lunes, 7 * i + 2), evs = Sem.eventosSemana(mier).map(Sem.nombreEvento);
        for (const cual of ["entre", "finde"]) {
            const f = fechaDe(mier, cual), sin = Sem.sinReunion(mier, cual);
            if (sin) {
                if (cual === "finde" || !Sem.sinReunion(mier, "finde"))
                    poner(f, tarjeta([fila({ icono: "estrella", color: "#5b3a99", texto: String(sin), sub: t("No hay reunión.") })]));
                continue;
            }
            const c = reunion(mier, cual, hoy, mias.filter((x) => x.fecha === f && !x.hora).map((x) => x.que));
            if (cual === "entre" && evs.length)
                $(".ag-cab", c).after(fila({ icono: "estrella", color: "#5b3a99", texto: evs.join(", ") }));
            poner(f, c);
        }
    }
    for (const x of mias.filter((y) => y.hora))
        poner(x.fecha, tarjeta([fila({ icono: "carrito", color: "#c2410c", texto: x.que, sub: x.detalle })]));
    const lista = el(`<div class="agenda"></div>`);
    for (const f of [...porDia.keys()].sort()) {
        const d = L.partes(f), n = L.diasEntre(hoy, f), dia = `${dias()[L.diaSemana(f)]} ${d.d}`;
        const mes = d.m === L.partes(hoy).m ? "" : ` ${idiomaActual() === "va" ? L.deMes(d.m, "va") : `de ${L.mesTxt(d.m, "es")}`}`;
        const s = el(`<section class="ag-dia" data-f="${f}"><h2 class="${n === 0 ? "hoy" : ""}">${esc(n === 0 ? `${t("Hoy")}, ${dia.toLowerCase()}` : n === 1 ? `${t("Mañana")}, ${dia.toLowerCase()}` : L.may(dia))}${esc(mes)}</h2></section>`);
        s.append(...porDia.get(f));
        lista.appendChild(s);
    }
    if (estado.lunes !== este) {
        const b = el(`<button type="button" class="btn peq ag-hoy">${ico("calendario")}<span>${esc(t("Volver a hoy"))}</span></button>`);
        b.onclick = () => irASemana(este);
        lista.prepend(b);
    }
    const pie = [];
    if (yo)
        pie.push(fila({ icono: "persona", color: "#a8456f", texto: t("Lo que te toca"), a: "yo", fn: () => enHoja(t("Lo que te toca"), cajaLoQueTeToca(hoy)) }));
    if (cambio("reunion") || veo("coordinacion")) {
        const cr = cajaCambiosRecientes(hoy);
        if (cr)
            pie.push(fila({ icono: "deshacer", color: "#0f766e", texto: t("Cambios recientes"), a: "cambios", fn: () => enHoja(t("Cambios recientes"), cr) }));
    }
    const mas = fila({ icono: "calendario", color: "#1f86b0", texto: t("Ver más semanas"), a: "mas-semanas", fn: () => { estado.semanas += SEMANAS; refrescar(); } });
    lista.append(el(`<h2 class="ag-pie">${esc(t("Más adelante"))}</h2>`), tarjeta([mas, ...pie]));
    cont.appendChild(lista);
}

// 1.0.88 Estadísticas: quién ha tenido partes, cuántas, de qué tipo, quién repite y quién se ha quedado sin nada.
// Cuenta lo que hay en los programas (y el historial de hojitas): lo ya hecho y lo ya programado.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, $, $$, esMovil, conBarraAbajo } from "../comun/ui.js";
import { refrescar } from "../app.js";
import { ficha } from "./hermanos.js";
const estado = { meses: 6, que: "todas", orden: "mas", q: "" };
const ESTUDIANTE = new Set(["lectura", "demostracion", "discurso", "diria", "ayudante", ...Object.keys(L.TIPOS)]);
const PERIODOS = [[3, "3 meses"], [6, "6 meses"], [12, "12 meses"], [0, "Todo"]];
const QUE = [["todas", "Todas"], ["estudiante", "De estudiante"], ["reunion", "De la reunión"]];
const ORDEN = [["mas", "Más partes primero"], ["menos", "Menos partes primero"], ["repite", "Más repeticiones"], ["tiempo", "Más tiempo sin parte"], ["az", "De la A a la Z"]];
function nombreAsig(k) {
    const id = idiomaActual();
    if (L.TIPOS[k])
        return L.may((id === "va" ? L.TIPOS_VA : L.TIPOS)[k][1].replace(/^(la|el) /, ""));
    if (k === "demostracion")
        return t("Demostración");
    return L.rolTxt(k, id);
}
function desdeFecha() {
    if (!estado.meses)
        return "0000-00-00";
    const { a, m } = L.partes(L.hoyIso());
    const mm = m - estado.meses, aa = a + Math.floor((mm - 1) / 12), m2 = ((mm - 1) % 12 + 12) % 12 + 1;
    return `${aa}-${String(m2).padStart(2, "0")}-01`;
}
/** Una fila por hermano: total, por tipo, repeticiones, parejas repetidas, última y próxima. */
export function calcular(desde = desdeFecha(), que = estado.que, hoy = L.hoyIso()) {
    const det = L.detallePorPersona(S.todosLosProgramas(), S.datos.historial);
    const pasa = (asig) => que === "todas" || (que === "estudiante") === ESTUDIANTE.has(asig);
    const filas = [];
    for (const h of S.datos.hermanos.lista) {
        if (h.situacion)
            continue;
        const todas = (det[L.clave(h.nombre)] || []).filter(([f, a]) => pasa(a)).sort((x, y) => (x[0] < y[0] ? -1 : 1));
        const suyas = todas.filter(([f]) => f >= desde);
        const porTipo = {};
        for (const [, a] of suyas)
            porTipo[a] = (porTipo[a] || 0) + 1;
        // repite: la misma clase de parte que la vez anterior, o con la misma pareja
        let repite = 0, pareja = 0, mismoMes = 0;
        suyas.forEach((x, i) => {
            const prev = todas[todas.indexOf(x) - 1];
            if (prev && prev[1] === x[1] && x[1] !== "ayudante")
                repite++;
            if (x[2] && todas.slice(0, todas.indexOf(x)).some((y) => y[2] === x[2]))
                pareja++;
            if (i && suyas[i - 1][0].slice(0, 7) === x[0].slice(0, 7) && suyas[i - 1][0] !== x[0])
                mismoMes++;
        });
        const pasadas = todas.filter(([f]) => f <= hoy);
        const ultima = pasadas.length ? pasadas[pasadas.length - 1][0] : null;
        const proxima = todas.find(([f]) => f > hoy);
        filas.push({ h, total: suyas.length, porTipo, repite, pareja, mismoMes, ultima, proxima: proxima ? proxima[0] : null,
            dias: ultima ? L.diasEntre(ultima, hoy) : null, activo: h.activo !== false });
    }
    return filas;
}
export function paginaEstadisticas(cont) {
    const id = idiomaActual();
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Estadísticas"))}</h1>
    <span class="suave peq">${esc(t("Quién ha tenido partes, cuántas y quién repite"))}</span></div></div>`));
    const filtros = el(`<div class="barra est-filtros">
    <div class="segmento" data-g="meses">${PERIODOS.map(([v, x]) => `<button data-v="${v}">${esc(t(x))}</button>`).join("")}</div>
    <div class="segmento" data-g="que">${QUE.map(([v, x]) => `<button data-v="${v}">${esc(t(x))}</button>`).join("")}</div></div>`);
    $$("[data-g=meses] button", filtros).forEach((b) => { b.classList.toggle("activa", Number(b.dataset.v) === estado.meses); b.onclick = () => { estado.meses = Number(b.dataset.v); refrescar(); }; });
    $$("[data-g=que] button", filtros).forEach((b) => { b.classList.toggle("activa", b.dataset.v === estado.que); b.onclick = () => { estado.que = b.dataset.v; refrescar(); }; });
    cont.appendChild(filtros);
    const desde = desdeFecha();
    const filas = calcular(desde);
    const activas = filas.filter((f) => f.activo);
    const con = filas.filter((f) => f.total);
    const total = con.reduce((n, f) => n + f.total, 0);
    const sin = activas.filter((f) => !f.total && (estado.que !== "reunion" || L.ROLES_REUNION.some((r) => L.marcado(f.h, r))));
    const rep = con.filter((f) => f.repite);
    cont.appendChild(el(`<p class="suave peq" style="margin:-4px 0 12px">${esc(estado.meses
        ? t("Desde el {f}, con lo ya programado.", { f: L.fechaCorta(desde, id) }) : t("Todo lo que hay guardado, con lo ya programado."))}</p>`));
    // --- cifras
    const media = con.length ? (total / con.length) : 0;
    const kpi = el(`<div class="est-kpis">
    <div class="est-kpi"><b>${con.length}</b><span>${esc(t("hermanos con partes"))}</span><i>${esc(t("de {n} disponibles", { n: activas.length }))}</i></div>
    <div class="est-kpi"><b>${total}</b><span>${esc(t("partes repartidas"))}</span><i>${esc(t("{n} de media cada uno", { n: media.toLocaleString(id === "va" ? "ca" : "es", { maximumFractionDigits: 1 }) }))}</i></div>
    <div class="est-kpi ${rep.length ? "aviso" : ""}"><b>${rep.length}</b><span>${esc(t("han repetido parte"))}</span><i>${esc(t("la misma que la vez anterior"))}</i></div>
    <div class="est-kpi ${sin.length ? "aviso" : ""}"><b>${sin.length}</b><span>${esc(t("sin ninguna parte"))}</span><i>${esc(t("de los disponibles"))}</i></div></div>`);
    cont.appendChild(kpi);
    const dos = el(`<div class="est-dos"></div>`);
    // --- por tipo de parte (barras de un solo color, de más a menos)
    const tipos = {};
    for (const f of con)
        for (const [k, n] of Object.entries(f.porTipo))
            tipos[k] = (tipos[k] || 0) + n;
    const lt = Object.entries(tipos).sort((a, b) => b[1] - a[1]);
    const maxT = Math.max(1, ...lt.map(([, n]) => n));
    const cajaT = el(`<section class="carta pad est-tipos"><h2>${esc(t("Por tipo de parte"))}</h2><div class="est-barras"></div></section>`);
    for (const [k, n] of lt)
        cajaT.querySelector(".est-barras").appendChild(el(`<div class="est-barra" title="${esc(nombreAsig(k))}: ${n}">
    <span class="est-et">${esc(nombreAsig(k))}</span><span class="est-pista"><span style="width:${(n / maxT) * 100}%"></span></span><b>${n}</b></div>`));
    if (!lt.length)
        cajaT.appendChild(el(`<p class="suave">${esc(t("Aún no hay partes en estas fechas."))}</p>`));
    dos.appendChild(cajaT);
    // --- quién falta y quién repite
    const cajaS = el(`<section class="carta pad est-sin"><h2>${esc(t("Sin ninguna parte"))}</h2><div class="pildoras"></div>
    <h2 style="margin-top:14px">${esc(t("Repiten"))}</h2><div class="est-rep"></div></section>`);
    const ps = $(".pildoras", cajaS);
    for (const f of sin.sort((a, b) => a.h.nombre.localeCompare(b.h.nombre))) {
        const b = el(`<button class="pildora">${esc(f.h.nombre)}</button>`);
        b.onclick = () => ficha(f.h);
        ps.appendChild(b);
    }
    if (!sin.length)
        ps.appendChild(el(`<span class="suave">${esc(t("Todos han tenido alguna parte."))}</span>`));
    const er = $(".est-rep", cajaS);
    const repites = con.filter((f) => f.repite || f.pareja).sort((a, b) => (b.repite + b.pareja) - (a.repite + a.pareja)).slice(0, 8);
    for (const f of repites) {
        const txt = [f.repite ? (f.repite === 1 ? t("1 vez la misma parte seguida") : t("{n} veces la misma parte seguida", { n: f.repite })) : "",
            f.pareja ? (f.pareja === 1 ? t("1 vez con la misma pareja") : t("{n} veces con la misma pareja", { n: f.pareja })) : ""].filter(Boolean).join(" · ");
        er.appendChild(el(`<div class="bus-fila"><b>${esc(f.h.nombre)}</b><span class="suave">${esc(txt)}</span></div>`));
    }
    if (!repites.length)
        er.appendChild(el(`<p class="suave" style="margin:0">${esc(t("Nadie ha repetido."))}</p>`));
    dos.appendChild(cajaS);
    cont.appendChild(dos);
    // --- cada hermano
    const caja = el(`<section class="carta pad est-lista"><div class="ini-cab"><h2>${esc(t("Cada hermano"))}</h2>
    <input type="search" placeholder="${esc(t("Buscar"))}" value="${esc(estado.q)}">
    <select aria-label="${esc(t("Ordenar"))}">${ORDEN.map(([v, x]) => `<option value="${v}">${esc(t(x))}</option>`).join("")}</select></div>
    <div class="est-tabla"></div></section>`);
    const so = $("select", caja), q = $("input", caja);
    so.value = estado.orden;
    const maxP = Math.max(1, ...con.map((f) => f.total));
    let verTodos = false;
    const pinta = () => {
        const z = $(".est-tabla", caja);
        z.innerHTML = "";
        const k = L.clave(estado.q);
        const lista = activas.filter((f) => !k || L.clave(f.h.nombre).includes(k));
        const o = estado.orden;
        lista.sort((a, b) => (o === "mas" ? b.total - a.total : o === "menos" ? a.total - b.total : o === "repite" ? (b.repite + b.pareja) - (a.repite + a.pareja)
            : o === "tiempo" ? (b.dias ?? 1e5) - (a.dias ?? 1e5) : 0) || a.h.nombre.localeCompare(b.h.nombre));
        if (!conBarraAbajo())
            z.appendChild(el(`<div class="est-fila cab"><span>${esc(t("Nombre"))}</span><span>${esc(t("Partes"))}</span><span>${esc(t("Qué ha hecho"))}</span>
      <span>${esc(t("Repite"))}</span><span>${esc(t("Última"))}</span><span>${esc(t("Próxima"))}</span></div>`));
        // 1.0.166: en el móvil, los primeros y un botón para ver los demás
        const corta = esMovil() && !k && !verTodos && lista.length > 14 ? 12 : lista.length;
        for (const f of lista.slice(0, corta)) {
            const tipos = Object.entries(f.porTipo).sort((a, b) => b[1] - a[1]).map(([k2, n]) => `${nombreAsig(k2)}${n > 1 ? ` ×${n}` : ""}`).join(", ");
            const repTxt = [f.repite ? t("{n} la misma", { n: f.repite }) : "", f.pareja ? t("{n} misma pareja", { n: f.pareja }) : ""].filter(Boolean).join(" · ");
            const fila = el(`<button type="button" class="est-fila ${f.total ? "" : "cero"}">
        <span class="est-nom">${esc(f.h.nombre)}</span>
        <span class="est-n"><span class="est-pista"><span style="width:${(f.total / maxP) * 100}%"></span></span><b>${f.total}</b></span>
        <span class="est-tip suave">${esc(tipos || t("Ninguna"))}</span>
        <span class="est-r ${repTxt ? "si" : ""}">${esc(repTxt || "—")}</span>
        <span class="suave">${esc(f.ultima ? `${L.fechaCorta(f.ultima, id)} (${t("hace {n} días", { n: f.dias })})` : t("Nunca"))}</span>
        <span class="suave">${esc(f.proxima ? L.fechaCorta(f.proxima, id) : "—")}</span></button>`);
            fila.onclick = () => ficha(f.h);
            z.appendChild(fila);
        }
        if (corta < lista.length) {
            const b = el(`<button type="button" class="btn est-todos">${esc(t("Ver los {n}", { n: lista.length }))}</button>`);
            b.onclick = () => { verTodos = true; pinta(); };
            z.appendChild(b);
        }
        if (!lista.length)
            z.appendChild(el(`<p class="suave">${esc(t("Nadie coincide con la búsqueda."))}</p>`));
    };
    so.onchange = () => { estado.orden = so.value; pinta(); };
    q.oninput = () => { estado.q = q.value; pinta(); };
    pinta();
    cont.appendChild(caja);
}

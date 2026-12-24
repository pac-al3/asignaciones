// 1.0.78 Coordinación: para los ancianos que preparan los programas.
// Mes (revisión antes de darlo por bueno, resumen, comparar con el anterior, tablón), Año y Cambios (historial).
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, toast, confirmar, esTactil, dialogo, menuOpciones } from "../comun/ui.js";
import { ir, refrescar, veo } from "../app.js";
const estado = { pest: "mes", mes: null };
const cfg = () => S.datos.cfg;
const yo = () => { try {
    return JSON.parse(localStorage.getItem("asig.nube") || "{}").yo || "";
}
catch {
    return "";
} };
const GRUPOS = [["anciano", "Ancianos"], ["siervo", "Siervos ministeriales"], ["hermanos", "Otros hermanos"], ["hermanas", "Hermanas"]];
function grupoDe(h) {
    if (!h)
        return null;
    if (h.privilegio === "anciano")
        return "anciano";
    if (h.privilegio === "siervo")
        return "siervo";
    return h.sexo === "M" ? "hermanas" : "hermanos";
}
export function paginaCoordinacion(cont, sub = "") {
    if (["mes", "anio", "reparto", "asistencia", "superintendente", "cambios"].includes(sub))
        estado.pest = sub;
    const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Coordinación"))}</h1></div></div>`);
    cont.appendChild(barra);
    const seg = el(`<div class="segmento coord-seg" role="tablist">
    <button data-p="mes">${esc(t("Mes"))}</button><button data-p="anio">${esc(t("Año"))}</button><button data-p="reparto">${esc(t("Reparto"))}</button>
    <button data-p="asistencia">${esc(t("Asistencia"))}</button>
    <button data-p="superintendente">${esc(t("Superintendente"))}</button>
    <button data-p="cambios">${esc(t("Cambios"))}</button></div>`);
    $$("button", seg).forEach((b) => { b.classList.toggle("activa", b.dataset.p === estado.pest); b.onclick = () => { estado.pest = b.dataset.p; ir("coordinacion", b.dataset.p); }; });
    cont.appendChild(seg);
    // en el móvil no caben todas: que se vea entera la elegida
    requestAnimationFrame(() => { const b = $(".activa", seg); if (b)
        seg.scrollLeft = b.offsetLeft - seg.offsetLeft - (seg.clientWidth - b.offsetWidth) / 2; });
    if (estado.pest === "anio")
        return vistaAnio(cont);
    if (estado.pest === "cambios")
        return vistaCambios(cont);
    if (estado.pest === "reparto")
        return import("./reparto.js").then((R) => R.vistaReparto(cont));
    if (estado.pest === "asistencia")
        return import("./asistencia.js").then((A) => A.vistaAsistencia(cont));
    if (estado.pest === "superintendente")
        return import("./superintendente.js").then((V) => V.vistaSuperintendente(cont));
    vistaMes(cont);
}
// ---------------------------------------------------------------- mes
function mesPorDefecto() {
    const hoy = L.hoyIso(), { a, m, d } = L.partes(hoy);
    const sig = m === 12 ? [a + 1, 1] : [a, m + 1];
    if (d >= 12 && S.programa(...sig))
        return sig;
    if (S.programa(a, m))
        return [a, m];
    const ms = S.meses();
    return ms.length ? ms.at(-1) : [a, m];
}
/** Cuántas partes tiene cada uno en un mes (sin oraciones). */
function cuentaMes(p) {
    const n = {}, porGrupo = Object.fromEntries(GRUPOS.map(([k]) => [k, 0]));
    let huecos = 0, puestas = 0;
    if (!p)
        return { n, porGrupo, huecos, puestas };
    for (const s of p.semanas) {
        if (s.asamblea || Sem.sinReunion(s.fecha, "entre"))
            continue;
        for (const [dic, k, rol] of L.huecos(s, cfg().sala_auxiliar !== false)) {
            if (rol === "oracion")
                continue;
            const v = (dic[k] || "").trim();
            if (!v) {
                huecos++;
                continue;
            }
            puestas++;
            const c = L.clave(v);
            n[c] = (n[c] || 0) + 1;
            const g = grupoDe(L.buscarHermano(S.datos.hermanos, v));
            if (g)
                porGrupo[g]++;
        }
    }
    return { n, porGrupo, huecos, puestas };
}
function vistaMes(cont) {
    const id = idiomaActual();
    if (!estado.mes || !S.programa(...estado.mes))
        estado.mes = mesPorDefecto();
    const [a, m] = estado.mes;
    const p = S.programa(a, m);
    const ant = m === 1 ? S.programa(a - 1, 12) : S.programa(a, m - 1);
    const sel = el(`<div class="coord-mes"><select aria-label="${esc(t("Mes"))}"></select>
    <button class="btn" data-a="repaso">${ico("ojo")}<span>${esc(t("Repasar en 1 minuto"))}</span></button>
    <button class="btn" data-a="wa">${ico("whatsapp")}<span>${esc(t("Mandar a los ancianos"))}</span></button>
    <button class="btn" data-a="mas-coord" title="${esc(t("Tablón, Excel e informe para la visita"))}">${ico("mas")}<span>${esc(t("Más opciones"))}</span></button></div>`);
    for (const [x, y] of S.meses())
        $("select", sel).appendChild(el(`<option value="${x}-${y}" ${x === a && y === m ? "selected" : ""}>${esc(L.mesTxt(y, id))} ${x}</option>`));
    $("select", sel).onchange = (e) => { const [a, m] = e.target.value.split("-").map(Number); estado.mes = [a, m]; refrescar(); };
    cont.appendChild(sel);
    if (!p) {
        cont.appendChild(el(`<div class="carta vacio"><h2>${esc(t("Aún no hay programa"))}</h2><p>${esc(t("Cuando añadas el programa de un mes, aquí verás su resumen."))}</p></div>`));
        return;
    }
    $("[data-a=wa]", sel).onclick = () => mandarResumen(p);
    $("[data-a=repaso]", sel).onclick = () => import("./coordinar.js").then((X) => X.repasoRapido(p));
    // 1.0.86: lo que se usa menos, dentro de «Más opciones»
    $("[data-a=mas-coord]", sel).onclick = async () => {
        const v = await menuOpciones(t("Más opciones"), [
            { valor: "tablon", icono: "pdf", color: "#0f766e", titulo: t("Tablón"), texto: t("El programa del mes para el tablón de anuncios.") },
            { valor: "excel", icono: "tabla", color: "#2c7a4b", titulo: t("Excel"), texto: t("Todo el mes en una hoja de cálculo.") },
            { valor: "informe", icono: "estrella", color: "#5b3a99", titulo: t("Informe para la visita"), texto: t("Resumen de 6 meses para el superintendente.") },
        ]);
        if (v === "tablon")
            tablon(p);
        else if (v === "excel")
            import("./coordinar.js").then((X) => X.exportarExcel(p));
        else if (v === "informe")
            import("./coordinar.js").then((X) => X.informeVisita());
    };
    import("./coordinar.js").then((X) => { const r = X.cajaRelevo(); const ref = cont.querySelector(".coord-rev"); if (ref)
        ref.after(r);
    else
        cont.appendChild(r); });
    // ---- revisión antes de darlo por bueno
    const rv = p.revision || { estado: "borrador" };
    const c1 = el(`<section class="carta pad coord-rev ${rv.estado}"><div class="ini-cab"><h2>${ico("hecho")} ${esc(t("Revisión"))}</h2><span class="chip-rev">${esc(rv.estado === "aprobado" ? t("Visto bueno") : rv.estado === "revisar" ? t("Para revisar") : t("Borrador"))}</span></div>
    <p class="suave">${esc(rv.estado === "aprobado" ? t("{n} le dio el visto bueno el {f}.", { n: rv.por || t("Alguien"), f: L.fechaCorta(rv.fecha || L.hoyIso(), id) })
        : rv.estado === "revisar" ? t("{n} lo dejó listo para revisar el {f}. Míralo y, si está bien, dale el visto bueno.", { n: rv.por || t("Alguien"), f: L.fechaCorta(rv.fecha || L.hoyIso(), id) })
            : t("Cuando termines el programa, pide que lo revise otro anciano antes de mandar las hojitas."))}</p>
    ${rv.nota ? `<p class="coord-nota">«${esc(rv.nota)}»</p>` : ""}
    ${rv.estado === "aprobado" && (rv.despues || []).length ? `<details class="coord-lista coord-despues"><summary>${esc(t("Cambiado después del visto bueno ({n})", { n: rv.despues.length }))}</summary><div class="peq">${rv.despues.slice().reverse().map((x) => `${esc(L.fechaCorta(x.fecha, id))} · ${esc(x.que)}: ${x.antes ? `<s>${esc(x.antes)}</s>` : esc(t("vacío"))} → <b>${esc(x.despues || t("vacío"))}</b>${x.quien ? ` <span class="suave">(${esc(x.quien)})</span>` : ""}`).join("<br>")}</div></details>` : ""}
    <div class="botones"></div></section>`);
    const bts = $(".botones", c1);
    const poner = (estadoN, nota = "") => { p.revision = { estado: estadoN, por: yo(), fecha: L.hoyIso(), nota }; S.guardar("programas"); refrescar(); };
    if (rv.estado === "borrador") {
        const b = el(`<button class="btn acento">${esc(t("Pedir revisión"))}</button>`);
        b.onclick = () => poner("revisar");
        bts.appendChild(b);
    }
    if (rv.estado === "revisar") {
        const b = el(`<button class="btn acento">${esc(t("Dar el visto bueno"))}</button>`);
        b.onclick = () => poner("aprobado");
        bts.appendChild(b);
        const b2 = el(`<button class="btn">${esc(t("Hay que cambiar algo"))}</button>`);
        b2.onclick = () => {
            const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Escribe qué hay que cambiar. Lo verá quien hizo el programa."))}</p><textarea rows="3" style="width:100%"></textarea></div>`);
            dialogo({ titulo: t("Hay que cambiar algo"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null },
                    { texto: t("Devolver"), clase: "acento", accion: (d) => { const nota = $("textarea", cuerpo).value.trim(); d.cerrar(); poner("borrador", nota); } }] });
        };
        bts.appendChild(b2);
    }
    if (rv.estado === "aprobado") {
        const b = el(`<button class="btn">${esc(t("Volver a borrador"))}</button>`);
        b.onclick = () => poner("borrador");
        bts.appendChild(b);
    }
    cont.appendChild(c1);
    // ---- resumen y comparación con el mes anterior
    const ahora = cuentaMes(p), antes = cuentaMes(ant);
    const activos = S.datos.hermanos.lista.filter((h) => h.activo !== false && !h.situacion && ROLES_ALGUNO(h));
    const sinNada = activos.filter((h) => !ahora.n[L.clave(h.nombre)]);
    const muchas = activos.filter((h) => (ahora.n[L.clave(h.nombre)] || 0) >= 3 && h.privilegio !== "anciano");
    const max = Math.max(1, ...GRUPOS.map(([k]) => Math.max(ahora.porGrupo[k], antes.porGrupo[k])));
    const c2 = el(`<section class="carta pad coord-res"><div class="ini-cab"><h2>${ico("grafica")} ${esc(t("Resumen de {m}", { m: L.mesTxt(m, id) }))}</h2></div>
    <div class="coord-kpis">
      <div><b>${ahora.puestas}</b><span>${esc(t("partes puestas"))}</span></div>
      <div class="${ahora.huecos ? "mal" : ""}"><b>${ahora.huecos}</b><span>${esc(t("sin nadie"))}</span></div>
      <div><b>${sinNada.length}</b><span>${esc(t("sin ninguna parte"))}</span></div>
      <div class="${muchas.length ? "ojo" : ""}"><b>${muchas.length}</b><span>${esc(t("con 3 o más"))}</span></div></div>
    <h3 class="coord-h3">${esc(t("Por grupos, comparado con el mes anterior"))}</h3><div class="coord-barras"></div>
    <div class="coord-listas"></div></section>`);
    for (const [k, txt] of GRUPOS) {
        const x = ahora.porGrupo[k], y = antes.porGrupo[k];
        const dif = x - y;
        $(".coord-barras", c2).appendChild(el(`<div class="cb-fila"><span class="cb-nom">${esc(t(txt))}</span>
      <span class="cb-barras"><i class="ahora" style="width:${(100 * x) / max}%"></i><i class="antes" style="width:${(100 * y) / max}%"></i></span>
      <span class="cb-n"><b>${x}</b> <span class="suave peq">${ant ? (dif > 0 ? "+" : "") + dif : ""}</span></span></div>`));
    }
    $(".coord-barras", c2).appendChild(el(`<div class="cb-ley suave peq"><span><i class="ahora"></i>${esc(L.mesTxt(m, id))}</span>${ant ? `<span><i class="antes"></i>${esc(L.mesTxt(ant.mes, id))}</span>` : ""}</div>`));
    /** @param {string} titulo @param {import("../tipos/dominio.js").Hermano[]} hs @param {(h: import("../tipos/dominio.js").Hermano) => string} [extra] */
    const lista = (titulo, hs, extra = () => "") => {
        if (!hs.length)
            return;
        const d = el(`<details class="coord-lista"><summary>${esc(titulo)} (${hs.length})</summary><div class="peq">${hs.map((h) => esc(h.nombre) + extra(h)).join(" · ")}</div></details>`);
        $(".coord-listas", c2).appendChild(d);
    };
    lista(t("Sin ninguna parte este mes"), sinNada);
    lista(t("Con 3 partes o más"), muchas, (h) => ` (${ahora.n[L.clave(h.nombre)]})`);
    cont.appendChild(c2);
}
const ROLES_ALGUNO = (h) => [...L.ROLES_REUNION, ...L.ROLES_ESTUDIANTE].some((r) => L.puede(h, r, "P"));
function textoResumen(p) {
    const id = idiomaActual(), r = cuentaMes(p);
    const activos = S.datos.hermanos.lista.filter((h) => h.activo !== false && !h.situacion && ROLES_ALGUNO(h));
    const sin = activos.filter((h) => !r.n[L.clave(h.nombre)]);
    const rv = p.revision || {};
    return [`*${t("Programa de {m}", { m: L.mesTxt(p.mes, id) })} ${p.anio}*`,
        rv.estado === "aprobado" ? `✓ ${t("Con el visto bueno de {n}", { n: rv.por || "" })}` : rv.estado === "revisar" ? t("Pendiente de revisar") : t("Borrador"),
        "", `${t("Partes puestas")}: ${r.puestas}` + (r.huecos ? ` · ${t("sin nadie")}: ${r.huecos}` : ""),
        ...GRUPOS.map(([k, txt]) => `${t(txt)}: ${r.porGrupo[k]}`),
        sin.length ? `\n${t("Sin ninguna parte este mes")}: ${sin.map((h) => h.nombre).join(", ")}` : ""].filter((x) => x !== undefined).join("\n").trim();
}
async function mandarResumen(p) {
    const txt = textoResumen(p);
    if (navigator.share && esTactil()) {
        try {
            await navigator.share({ text: txt });
            return;
        }
        catch { /* cancelado */ }
    }
    try {
        await navigator.clipboard.writeText(txt);
        toast(t("Resumen copiado. Pégalo en el grupo de los ancianos."));
    }
    catch {
        window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank");
    }
}
/** Tablón: el programa y los servicios del mes en una hoja, para colgarla en el Salón. */
export function tablon(p) {
    const id = idiomaActual();
    const filas = p.semanas.filter((s) => !s.asamblea && !Sem.asamblea(s.fecha)).map((s) => {
        const sv = S.datos.servicios[s.fecha] || {};
        const partes = L.huecos(s, cfg().sala_auxiliar !== false).filter(([dic, k, rol]) => rol !== "oracion" && (dic[k] || "").trim() && !["ayudante", "consejero"].includes(rol) && !["a", "a2"].includes(k));
        const lin = partes.map(([dic, k, rol]) => {
            const tit = rol === "presidente" ? t("Presidente") : rol === "conductor" ? t("Estudio") : rol === "lector" ? t("Lector") : (dic.titulo || L.rolTxt(rol, id)).replace(/^\d+\.\s*/, "");
            const ay = rol === "demostracion" && k === "p" ? dic.p2 : "";
            return `<tr><td>${esc(tit)}</td><td>${esc(dic[k])}${ay ? " · " + esc(ay) : ""}</td></tr>`;
        }).join("");
        const serv = L.PUESTOS_SEMANA.map((pu) => (sv[pu] || []).filter(Boolean).length ? `<span><b>${esc(L.puestoTxt(pu, id))}:</b> ${esc((sv[pu] || []).filter(Boolean).join(", "))}</span>` : "").filter(Boolean).join(" "); // la reunión de entre semana
        return `<section><h2>${esc(L.textoDia(s.fecha, s.visita, { idioma: id, mayuscula: true, diaNormal: Number(cfg().dia_reunion ?? 2) }))}${s.lectura_semanal ? ` · <small>${esc(s.lectura_semanal)}</small>` : ""}</h2>
      <table>${lin}</table>${serv ? `<p class="sv">${serv}</p>` : ""}${s.limpieza ? `<p class="sv"><b>${esc(t("Limpieza"))}:</b> ${esc(s.limpieza)}</p>` : ""}</section>`;
    }).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page{size:A4;margin:12mm} body{font-family:Asig,system-ui,sans-serif;font-size:10.5pt;color:#111}
    h1{font-size:17pt;margin:0 0 8px;border-bottom:2px solid #14294f;padding-bottom:4px} h2{font-size:11.5pt;margin:0 0 3px;color:#14294f}
    h2 small{font-weight:400;color:#555} .cols{columns:2;column-gap:10mm} section{break-inside:avoid;margin:0 0 9px}
    table{width:100%;border-collapse:collapse} td{padding:1.5px 0;border-bottom:1px solid #e5e5e5;vertical-align:top} td:first-child{color:#444;width:55%;padding-right:6px}
    .sv{margin:3px 0 0;font-size:9pt;color:#333} .sv span{margin-right:8px}</style></head>
    <body><h1>${esc(cfg().congregacion ? t("Congregación {c}", { c: cfg().congregacion }) + " · " : "")}${esc(L.mesTxt(p.mes, id))} ${p.anio}</h1><div class="cols">${filas}</div></body></html>`;
    const f = el(`<iframe style="position:fixed;right:0;bottom:0;width:0;height:0;border:0"></iframe>`);
    document.body.appendChild(f);
    const d = f.contentWindow.document;
    d.open();
    d.write(html);
    d.close();
    setTimeout(() => { try {
        f.contentWindow.focus();
        f.contentWindow.print();
    }
    catch {
        toast(t("No se ha podido abrir la impresión."), { error: true });
    } }, 300);
    setTimeout(() => f.remove(), 120000);
    return html;
}
// ---------------------------------------------------------------- año
function vistaAnio(cont) {
    const id = idiomaActual(), hoy = L.hoyIso();
    let { a, m } = L.partes(hoy);
    const rej = el(`<div class="coord-anio"></div>`);
    const evs = Sem.eventos();
    for (let i = 0; i < 12; i++) {
        const p = S.programa(a, m);
        const r = cuentaMes(p);
        const pct = p ? Math.round((100 * r.puestas) / Math.max(1, r.puestas + r.huecos)) : 0;
        const rv = p ? (p.revision || {}).estado || "borrador" : "";
        const mm = `${a}-${String(m).padStart(2, "0")}`;
        const deMes = evs.filter((e) => e.fecha.slice(0, 7) === mm);
        const c = el(`<button class="carta coord-m ${p ? "" : "vacio"}"><div class="cm-cab"><b>${esc(L.mesTxt(m, id))}</b><span class="suave">${a}</span></div>
      <div class="cm-estado">${p ? `<span class="cm-barra"><i style="width:${pct}%"></i></span><span class="peq">${pct === 100 ? esc(t("Completo")) : esc(t("{n} % puesto", { n: pct }))}</span>`
            : `<span class="peq suave">${esc(t("Sin programa"))}</span>`}</div>
      ${p ? `<span class="chip-rev ${rv}">${esc(rv === "aprobado" ? t("Visto bueno") : rv === "revisar" ? t("Para revisar") : t("Borrador"))}</span>` : ""}
      <div class="cm-evs">${deMes.map((e) => `<span class="cm-ev" style="--c:${(Sem.TIPOS_EVENTO[e.tipo] || Sem.TIPOS_EVENTO.otro).color}">${L.partes(e.fecha).d} · ${esc(Sem.nombreEvento(e))}</span>`).join("")}</div></button>`);
        c.onclick = () => { if (p) {
            estado.mes = [a, m];
            estado.pest = "mes";
            ir("coordinacion", "mes");
        }
        else if (veo("reunion"))
            ir("reunion"); };
        rej.appendChild(c);
        m++;
        if (m > 12) {
            m = 1;
            a++;
        }
    }
    cont.appendChild(el(`<p class="suave peq" style="margin:0 0 10px">${esc(t("Los próximos 12 meses: cuánto está puesto, si tiene el visto bueno y los eventos (asambleas, visitas, Conmemoración)."))}</p>`));
    cont.appendChild(rej);
}
// ---------------------------------------------------------------- historial de cambios
function vistaCambios(cont) {
    S.anotarCambiosNombres();
    const id = idiomaActual();
    const l = (cfg().cambios || []).slice().reverse();
    const c = el(`<section class="carta pad coord-cambios"><p class="suave" style="margin-top:0">${esc(t("Quién ha cambiado cada nombre del programa y cuándo. Si algo no estaba bien, «Deshacer» lo deja como estaba."))}</p></section>`);
    if (!l.length)
        c.appendChild(el(`<p class="suave">${esc(t("Aún no hay cambios apuntados."))}</p>`));
    for (const x of l.slice(0, 80)) {
        const cuando = new Date(x.ts);
        const fila = el(`<div class="cc-fila"><div class="cc-cuando suave peq">${esc(L.fechaCorta(x.ts.slice(0, 10), id))} ${String(cuando.getHours()).padStart(2, "0")}:${String(cuando.getMinutes()).padStart(2, "0")}${x.quien ? `<br><b>${esc(x.quien)}</b>` : ""}</div>
      <div class="esp">${x.masivo ? `<b>${esc(t("{n} nombres a la vez", { n: x.masivo }))}</b><div class="suave peq">${esc(t("Por ejemplo, al rellenar o limpiar el mes ({m})", { m: L.mesTxt(Number(x.mes.slice(5)), id) }))}</div>`
            : `<div class="suave peq">${esc(L.fechaCorta(x.fecha, id))} · ${esc(x.que)}</div><div>${x.antes ? `<s>${esc(x.antes)}</s>` : `<span class="suave">${esc(t("vacío"))}</span>`} → ${x.despues ? `<b>${esc(x.despues)}</b>` : `<span class="suave">${esc(t("vacío"))}</span>`}</div>`}</div></div>`);
        if (!x.masivo && !x.deshecho) {
            const b = el(`<button class="btn peq">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>`);
            b.onclick = () => deshacerCambio(x);
            fila.appendChild(b);
        }
        else if (x.deshecho)
            fila.appendChild(el(`<span class="suave peq">${esc(t("Deshecho"))}</span>`));
        c.appendChild(fila);
    }
    cont.appendChild(c);
}
async function deshacerCambio(x) {
    const p = S.datos.programas[x.mes];
    const s = p && p.semanas.find((y) => y.fecha === x.fecha);
    const h = s && L.huecos(s, true)[x.i];
    if (!h || (h[0][h[1]] || "").trim() !== x.despues) {
        toast(t("Ese hueco ha vuelto a cambiar después; cámbialo a mano en Reunión."), { error: true });
        return;
    }
    if (!(await confirmar(t("Deshacer"), t("¿Volver a poner «{a}» en lugar de «{b}»?", { a: x.antes || t("vacío"), b: x.despues || t("vacío") }))))
        return;
    h[0][h[1]] = x.antes;
    x.deshecho = true;
    S.guardarPrograma(p);
    S.guardar("cfg");
    refrescar();
}

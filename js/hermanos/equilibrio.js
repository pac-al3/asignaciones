// Equilibrio: cuánto sale cada uno (por grupos —ancianos, siervos, los demás— y por persona).
// «Rellenar» en Servicios y en Reunión lo tiene en cuenta: quien está en «Más» sale el doble, en «Menos» la mitad.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, $, dialogo, toast } from "../comun/ui.js";
import { veo, cambio } from "../app.js";
const estado = { q: "", soloAjustados: false, filtro: "todos" };
const FILTROS = [["todos", "Todos"], ["hermanos", "Hermanos"], ["hermanas", "Hermanas"], ["anciano", "Ancianos"], ["siervo", "Siervos ministeriales"],
    ["bautizado", "Publicadores bautizados"], ["no_bautizado", "Publicadores no bautizados"], ["estudiante", "Estudiantes de la Biblia"]];
function pasaFiltro(h, f) {
    if (f === "hermanos")
        return h.sexo === "H";
    if (f === "hermanas")
        return h.sexo === "M";
    if (f === "todos")
        return true;
    return (h.privilegio || "") === f;
}
const NOMBRE_AREA = { atalaya: "Lectura de La Atalaya", acomodador: "Acomodador", micros: "Micros", plataforma: "Plataforma",
    video: "Vídeo", sonido: "Sonido", oracion: "Oración", reunion: "Partes de la reunión",
    presidente_entre: "Presidente (miércoles)", presidente_finde: "Presidente (sábado)" };
const GRUPOS = [["anciano", "Ancianos"], ["siervo", "Siervos"], ["otros", "Los demás"]];
const SERV = ["atalaya", "acomodador", "micros", "plataforma", "video", "sonido", "oracion"];
function areasVisibles() {
    const a = [];
    if (cambio("servicios"))
        a.push(...SERV);
    // presidentes: el de entre semana (solo ancianos) y el del sábado (ancianos y siervos ministeriales)
    if (cambio("reunion") || veo("hojitas"))
        a.push("presidente_entre");
    if (cambio("servicios"))
        a.push("presidente_finde");
    if (cambio("reunion") || veo("hojitas"))
        a.push("reunion");
    return a;
}
const nivelTxt = (v) => t((L.NIVELES_FREC.find(([n]) => n === Number(v)) || [1, "Normal"])[1]);
/** El nivel de cada uno. Con `conNo`, la primera opción es «No hace» (valor "no"). */
function selectNivel(valor, alCambiar, conNo = false) {
    const s = el(`<select class="nivel">${conNo ? `<option value="no">${esc(t("No hace"))}</option>` : ""}${L.NIVELES_FREC.map(([n, txt]) => `<option value="${n}">${esc(t(txt))}</option>`).join("")}</select>`);
    s.value = valor === "no" && conNo ? "no" : String(Number(valor) > 0 ? Number(valor) : 1);
    const pinta = () => { s.classList.toggle("cambiado", s.value !== "1" && s.value !== "no"); s.classList.toggle("no-hace", s.value === "no"); };
    pinta();
    s.onchange = () => { pinta(); alCambiar(s.value === "no" ? "no" : Number(s.value)); };
    return s;
}
// 1.0.99: en los servicios y la presidencia del sábado, cada grupo puede estar en «No hace» o hacerlo aunque
// de serie no le toque (cfg.puede_grupos). Las partes de la reunión siguen sus reglas.
// 1.0.100: también la presidencia de entre semana (en algunas congregaciones presiden también siervos).
const CON_NO = new Set([...["atalaya", "acomodador", "micros", "plataforma", "video", "sonido", "oracion"], "presidente_finde", "presidente_entre"]);
const PUBS = ["anciano", "siervo", "bautizado", "no_bautizado"];
const reglas = () => (S.datos.cfg.puede_grupos ||= {});
function ponerRegla(a, k, v) {
    const r = reglas();
    if (v === undefined) {
        if (r[a])
            delete r[a][k];
        if (r[a] && !Object.keys(r[a]).length)
            delete r[a];
    }
    else
        (r[a] ||= {})[k] = v;
}
/** ¿Puede esa persona hacer algo de esa área? */
function puedeArea(h, area, conReglas = true) {
    if (area === "reunion")
        return h.activo !== false;
    if (area === "presidente_entre")
        return L.puedePresidir(h, "entre", conReglas) && (conReglas ? L.marcado(h, "presidente") : h.privilegio === "anciano");
    if (area === "presidente_finde")
        return L.puedePresidir(h, "finde", conReglas);
    return L.puedePuesto(h, area, conReglas);
}
/** Quien podría hacerlo si su grupo lo hace (varones publicadores; acomodador, solo bautizados). */
const podria = (h, a) => CON_NO.has(a) && h.sexo === "H" && (a === "presidente_entre" ? ["anciano", "siervo", "bautizado"] : PUBS).includes(h.privilegio || "") && L.puedeSerPuesto(h, a);
const grupos = () => (S.datos.cfg.frec_grupos ||= JSON.parse(JSON.stringify(L.FREC_DEFECTO)));
export function paginaEquilibrio(cont) {
    const areas = areasVisibles();
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Equilibrio"))}</h1>
    <span class="suave peq">${esc(t("Cuánto sale cada uno al rellenar"))}</span></div></div>`));
    cont.appendChild(el(`<p class="suave" style="margin:0 0 14px;max-width:720px">${esc(t("«Normal» es lo que le toca por turno. «Más» sale el doble de veces, «Mucho más» el triple y «Menos» la mitad. Se aplica la próxima vez que pulses «Rellenar»."))}</p>`));
    // --- por grupos
    const g = grupos();
    const tabla = el(`<div class="tarjeta equi equi-grupos"><h2>${esc(t("Por grupos"))}</h2>
    <table class="equi-tabla"><thead><tr><th></th>${GRUPOS.map(([, n]) => `<th>${esc(t(n))}</th>`).join("")}</tr></thead><tbody></tbody></table></div>`);
    const tb = $("tbody", tabla);
    for (const a of areas) {
        const tr = el(`<tr><th>${esc(t(NOMBRE_AREA[a]))}</th></tr>`);
        for (const [k] of GRUPOS) {
            const td = el(`<td></td>`);
            const gente = S.datos.hermanos.lista.filter((h) => h.activo !== false && !h.situacion && L.grupoFrec(h) === k);
            const deSerie = gente.some((h) => puedeArea(h, a, false)); // sin contar lo elegido aquí
            const posible = deSerie || gente.some((h) => podria(h, a));
            if (!posible)
                td.appendChild(el(`<span class="suave peq" title="${esc(t("Nadie de este grupo puede hacerlo"))}">${gente.length ? esc(t("No hace")) : "—"}</span>`));
            else if (!CON_NO.has(a) && !gente.some((h) => puedeArea(h, a)))
                td.appendChild(el(`<span class="suave peq">${esc(t("No hace"))}</span>`));
            else {
                const r = (reglas()[a] || {})[k];
                const hace = CON_NO.has(a) ? (r === false ? false : r === true || deSerie) : true;
                td.appendChild(selectNivel(hace ? (g[a] || {})[k] ?? 1 : "no", (v) => {
                    if (CON_NO.has(a))
                        ponerRegla(a, k, v === "no" ? (deSerie ? false : undefined) : deSerie ? undefined : true);
                    g[a] ||= {};
                    if (v === 1 || v === "no")
                        delete g[a][k];
                    else
                        g[a][k] = v;
                    S.guardar("cfg", "hermanos");
                    pintaComoVa();
                    pintaPrevision();
                    pintaFiltros();
                    pintaLista();
                }, CON_NO.has(a)));
            }
            tr.appendChild(td);
        }
        tb.appendChild(tr);
    }
    tabla.appendChild(el(`<div class="prevision"></div>`));
    cont.appendChild(tabla);
    // lo que va a salir: de cada 4 semanas, cuántas de cada grupo
    function pintaPrevision() {
        const caja = $(".prevision", tabla);
        caja.innerHTML = "";
        const filas = [];
        for (const a of areas.filter((x) => x !== "reunion")) {
            const r = L.repartoGrupos(S.datos.hermanos, a, S.datos.cfg);
            const gs = GRUPOS.filter(([k]) => r[k]);
            if (gs.length < 2)
                continue;
            const n = (v) => (v * 4).toLocaleString("es", { maximumFractionDigits: 1 });
            filas.push(`<li><b>${esc(t(NOMBRE_AREA[a]))}:</b> ${gs.map(([k, nom]) => `${n(r[k])} ${esc(t(nom).toLowerCase())}`).join(" · ")}</li>`);
        }
        if (!filas.length)
            return;
        caja.appendChild(el(`<div><h3>${esc(t("Lo que va a salir"))}</h3>
      <p class="suave peq">${esc(t("De cada 4 semanas, más o menos. Cada mes salen de todos los grupos, aunque más del que esté en «Más»."))}</p>
      <ul>${filas.join("")}</ul></div>`));
    }
    pintaPrevision();
    // --- cómo va (para comprobarlo con números)
    const comoVa = el(`<div class="tarjeta equi equi-comova"><h2>${esc(t("Cómo va"))}</h2><div class="cuerpo-cv"></div></div>`);
    cont.appendChild(comoVa);
    function pintaComoVa() {
        const c = $(".cuerpo-cv", comoVa);
        c.innerHTML = "";
        const veces = vecesPorPersona();
        c.appendChild(el(`<p class="suave peq" style="margin:0 0 8px">${esc(t("Veces de media por persona en los últimos 6 meses y lo ya preparado."))}</p>`));
        const tab = el(`<table class="equi-tabla"><thead><tr><th></th>${GRUPOS.map(([, n]) => `<th>${esc(t(n))}</th>`).join("")}</tr></thead><tbody></tbody></table>`);
        for (const a of areas) {
            const tr = el(`<tr><th>${esc(t(NOMBRE_AREA[a]))}</th></tr>`);
            for (const [k] of GRUPOS) {
                const gente = S.datos.hermanos.lista.filter((h) => h.activo !== false && !h.situacion && L.grupoFrec(h) === k && puedeArea(h, a));
                if (!gente.length) {
                    tr.appendChild(el(`<td class="suave">—</td>`));
                    continue;
                }
                const tot = gente.reduce((n, h) => n + ((veces[L.clave(h.nombre)] || {})[a] || 0), 0);
                tr.appendChild(el(`<td><b>${(tot / gente.length).toLocaleString("es", { maximumFractionDigits: 1 })}</b> <span class="suave peq">· ${esc(t("{n} pers.", { n: gente.length }))}</span></td>`));
            }
            tab.querySelector("tbody").appendChild(tr);
        }
        c.appendChild(tab);
    }
    pintaComoVa();
    // --- por persona
    const pers = el(`<div class="tarjeta equi equi-pers"><h2>${esc(t("Por persona"))}</h2>
    <p class="suave peq" style="margin:0 0 10px">${esc(t("Para alguien en concreto: «En todo» vale para todo lo que hace; con «Por puesto» lo ajustas solo en una cosa."))}</p>
    <div class="barra" style="margin:0 0 8px"><input type="search" placeholder="${esc(t("Buscar"))}" style="max-width:240px">
    <label class="check peq"><input type="checkbox" data-a="aj"> ${esc(t("Solo los ajustados"))}</label></div>
    <div class="filtros"></div>
    <div class="equi-lista"></div></div>`);
    const q = $("input[type=search]", pers), aj = /** @type {HTMLInputElement} */ $("[data-a=aj]", pers);
    q.value = estado.q;
    aj.checked = estado.soloAjustados;
    q.oninput = () => { estado.q = q.value; pintaLista(); };
    aj.onchange = () => { estado.soloAjustados = aj.checked; pintaLista(); };
    cont.appendChild(pers);
    const visibles = () => S.datos.hermanos.lista.filter((h) => !h.situacion && h.activo !== false && areas.some((a) => puedeArea(h, a)));
    function pintaFiltros() {
        const caja = $(".filtros", pers);
        caja.innerHTML = "";
        const todos = visibles();
        for (const [k, txt] of FILTROS) {
            const n = todos.filter((h) => pasaFiltro(h, k)).length;
            const b = el(`<button class="filtro ${estado.filtro === k ? "activa" : ""}" data-f="${k}">${esc(t(txt))} <span>${n}</span></button>`);
            b.onclick = () => { estado.filtro = k; pintaFiltros(); pintaLista(); };
            caja.appendChild(b);
        }
    }
    pintaFiltros();
    function pintaLista() {
        const lista = $(".equi-lista", pers);
        lista.innerHTML = "";
        const k = L.clave(estado.q);
        const gente = visibles()
            .filter((h) => pasaFiltro(h, estado.filtro))
            .filter((h) => !k || L.clave(h.nombre).includes(k))
            .filter((h) => !estado.soloAjustados || Object.keys(h.frec || {}).length)
            .sort((a, b) => a.nombre.localeCompare(b.nombre));
        if (!gente.length) {
            lista.appendChild(el(`<p class="suave">${esc(t("No hay nadie así."))}</p>`));
            return;
        }
        for (const h of gente) {
            const fila = el(`<div class="equi-fila"><div class="n"><b>${esc(h.nombre)}</b><div class="suave peq resumen"></div></div>
        <div class="c"></div><button class="btn peq" data-a="puesto">${esc(t("Por puesto"))}</button></div>`);
            const resumen = () => {
                const f = h.frec || {};
                $(".resumen", fila).textContent = areas.filter((a) => f[a]).map((a) => `${t(NOMBRE_AREA[a])}: ${nivelTxt(f[a])}`).join(" · ");
            };
            resumen();
            $(".c", fila).appendChild(el(`<span class="suave peq">${esc(t("En todo"))}</span>`));
            $(".c", fila).appendChild(selectNivel((h.frec || {}).todo ?? 1, (v) => { ponerFrec(h, "todo", v); pintaComoVa(); pintaPrevision(); }));
            $("[data-a=puesto]", fila).onclick = () => porPuesto(h, areas, () => { resumen(); pintaComoVa(); pintaPrevision(); });
            lista.appendChild(fila);
        }
    }
    pintaLista();
}
function ponerFrec(h, area, v) {
    h.frec ||= {};
    if (v === 1)
        delete h.frec[area];
    else
        h.frec[area] = v;
    if (!Object.keys(h.frec).length)
        delete h.frec;
    S.guardar("hermanos");
}
function porPuesto(h, areas, alAcabar) {
    const cuerpo = el(`<div class="equi-puestos"></div>`);
    // 1.0.99: en los servicios, también «No hace» (o que sí lo haga aunque no le toque de serie)
    const SERV_P = new Set(SERV);
    const conNo = (a) => SERV_P.has(a) || a === "presidente_entre";
    for (const a of areas.filter((x) => puedeArea(h, x) || (conNo(x) && podria(h, x)))) {
        const f = el(`<label class="equi-fila"><span class="n">${esc(t(NOMBRE_AREA[a]))}</span><span class="c"></span></label>`);
        const grupoNo = conNo(a) && L.reglaGrupo(h, a) === false;
        const s = selectNivel(puedeArea(h, a) ? (h.frec || {})[a] ?? 1 : "no", (v) => {
            if (SERV_P.has(a))
                L.ponerPuesto(h, a, v !== "no");
            if (a === "presidente_entre")
                h.puede = { ...(h.puede || {}), presidente: v !== "no" }; // como en su ficha
            ponerFrec(h, a, v === "no" ? 1 : v);
        }, conNo(a));
        if (grupoNo) {
            s.disabled = true;
            s.title = t("Su grupo está en «No hace» (arriba, en «Por grupos»).");
        }
        $(".c", f).appendChild(s);
        cuerpo.appendChild(f);
    }
    dialogo({ titulo: h.nombre, cuerpo, pie: [{ texto: t("Hecho"), clase: "acento", valor: true }], alCerrar: () => { alAcabar(); toast(t("Guardado. Se aplica al pulsar «Rellenar».")); } });
}
/** Veces que ha salido cada uno en cada área (últimos 6 meses y lo ya preparado). */
function vecesPorPersona() {
    const desde = L.masDias(L.hoyIso(), -183);
    const r = {};
    const cfg = S.datos.cfg;
    for (const u of L.usoServicios(S.datos.servicios, Number(cfg.dia_finde ?? 5), Number(cfg.dia_reunion ?? 2))) {
        if (u[0] < desde)
            continue;
        const x = (r[u[2]] ||= {});
        x[u[1]] = (x[u[1]] || 0) + 1;
    }
    const uso = L.usoPorPersona(S.todosLosProgramas(), S.datos.historial);
    for (const [k, us] of Object.entries(uso)) {
        const x = (r[k] ||= {});
        x.reunion = us.filter(([f]) => f >= desde).length;
    }
    for (const p of S.todosLosProgramas())
        for (const s of p.semanas || []) {
            if (!s.presidente || s.fecha < desde)
                continue;
            const x = (r[L.clave(s.presidente)] ||= {});
            x.presidente_entre = (x.presidente_entre || 0) + 1;
        }
    return r;
}

// 1.0.76: buscador (Ctrl K o la lupa): un hermano (sus partes de antes y lo que tiene después) o un territorio.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo } from "../comun/ui.js";
import { veo } from "../app.js";
import { loQueMeToca } from "./yo.js";
import { ficha as fichaHermano } from "../hermanos/hermanos.js";
import { ficha as fichaTerritorio } from "../territorios/territorios.js";
import { buscarParte } from "../reunion/coordinar.js";
import { acceso, accesoA, llevo } from "../hermanos/permisos-hermanos.js";
export function montarBuscador() {
    const cab = document.querySelector(".cabecera");
    if (!cab || document.getElementById("buscar-btn"))
        return;
    const b = el(`<button class="buscar-btn" id="buscar-btn" title="${esc(t("Buscar"))} (Ctrl K)" aria-label="${esc(t("Buscar"))}">${ico("buscar")}<span class="bb-txt">${esc(t("Buscar…"))}</span><kbd>Ctrl K</kbd></button>`);
    b.onclick = () => abrirBuscador();
    const marca = $(".marca", cab);
    marca.after(b);
    document.addEventListener("keydown", (e) => {
        const enCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || /** @type {HTMLElement} */ document.activeElement?.isContentEditable;
        if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !enCampo)) {
            if (document.querySelector(".velo .buscador"))
                return;
            e.preventDefault();
            abrirBuscador();
        }
    });
}
const iniciales = (n) => n.split(" ").filter((w) => w.length > 2).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
export function abrirBuscador(inicial = "") {
    const cuerpo = el(`<div class="buscador"><label class="bus-campo">${ico("buscar")}<input type="search" placeholder="${esc(veo("territorios") ? t("Un hermano, una parte o un territorio") : t("Un hermano o una parte"))}" autocomplete="off"></label>
    <div class="bus-res"></div></div>`);
    const inp = $("input", cuerpo), res = $(".bus-res", cuerpo);
    if (typeof inicial === "string")
        inp.value = inicial;
    const d = dialogo({ titulo: t("Buscar"), cuerpo, clase: "dlg-buscar" });
    setTimeout(() => inp.focus(), 40);
    const pintar = () => {
        const q = L.clave(inp.value.trim());
        res.innerHTML = "";
        if (!q) {
            res.appendChild(el(`<p class="suave peq bus-ayuda">${esc(t("Escribe unas letras del nombre. Verás sus últimas partes y lo que tiene en las próximas semanas."))}</p>`));
            return;
        }
        // 1.0.164: las partes de cada uno solo las ve quien lleva la reunión, las hojitas o los servicios
        const A = acceso(), conPartes = llevo("reunion", "hojitas", "servicios");
        const hs = S.datos.hermanos.lista.filter((h) => (A.todo || !h.situacion) && L.clave(h.nombre).includes(q)).slice(0, 8);
        const ts = veo("territorios") ? (S.datos.territorios?.lista || []).filter((x) => String(x.numero) === inp.value.trim() || (x.nombre && L.clave(x.nombre).includes(q))).slice(0, 5) : [];
        for (const h of hs) {
            const b = el(`<button class="es-boton"><span class="es-ini">${esc(iniciales(h.nombre))}</span><span class="esp"><b>${esc(h.nombre)}</b>
        <span class="suave peq">${esc(conPartes ? resumen(h) : "")}</span></span>${conPartes || accesoA(h).secciones.length ? ico("der") : ""}</button>`);
            if (conPartes)
                b.onclick = () => detalle(d, h, pintar);
            else if (accesoA(h).secciones.length)
                b.onclick = () => { d.cerrar(); fichaHermano(h); };
            res.appendChild(b);
        }
        for (const x of ts) {
            const b = el(`<button class="es-boton"><span class="es-ini terr">${esc(String(x.numero))}</span><span class="esp"><b>${esc(t("Territorio {n}", { n: x.numero }))}</b>
        <span class="suave peq">${esc(x.nombre || "")}</span></span>${ico("der")}</button>`);
            b.onclick = () => { d.cerrar(); fichaTerritorio(x.numero); };
            res.appendChild(b);
        }
        // 1.0.83 buscar por parte: «lectura», «consejero», el título de una parte…
        const ps = hs.length > 3 || !conPartes ? [] : buscarParte(inp.value.trim());
        for (const x of ps) {
            const hoy = L.hoyIso();
            const prox = x.lista.filter(([f]) => f >= hoy).reverse().slice(0, 3), ant = x.lista.filter(([f]) => f < hoy).slice(0, 5);
            const b = el(`<div class="bus-parte"><b>${ico("reunion")} ${esc(x.que)}</b>
        ${prox.length ? `<div class="suave peq">${esc(t("Próximas"))}</div>${prox.map(([f, n]) => `<div class="bus-fila"><span>${esc(L.fechaCorta(f, idiomaActual()))}</span><span>${esc(n)}</span></div>`).join("")}` : ""}
        ${ant.length ? `<div class="suave peq">${esc(t("Últimas"))}</div>${ant.map(([f, n]) => `<div class="bus-fila"><span>${esc(L.fechaCorta(f, idiomaActual()))}</span><span>${esc(n)}</span></div>`).join("")}` : ""}</div>`);
            res.appendChild(b);
        }
        if (!hs.length && !ts.length && !ps.length)
            res.appendChild(el(`<p class="suave">${esc(t("No hay nadie con ese nombre."))}</p>`));
    };
    inp.oninput = pintar;
    inp.onkeydown = (e) => { if (e.key === "Enter") {
        const b = $(".es-boton", res);
        if (b)
            b.click();
    } };
    pintar();
    if (inicial && res.querySelectorAll(".es-boton").length === 1)
        $(".es-boton", res).click();
}
function historialDe(h) {
    const progs = S.todosLosProgramas();
    return (L.rolesPorPersona(progs, S.datos.historial)[L.clave(h.nombre)] || []);
}
function resumen(h) {
    const hoy = L.hoyIso();
    const pas = historialDe(h).filter(([f]) => f <= hoy);
    const ult = pas.length ? pas.at(-1)[0] : null;
    const prox = loQueMeToca(h.nombre, 8)[0];
    return [ult ? t("última: {f}", { f: L.fechaCorta(ult, idiomaActual()) }) : t("sin partes aún"),
        prox ? t("próxima: {f}", { f: L.fechaCorta(prox.fecha, idiomaActual()) }) : ""].filter(Boolean).join(" · ");
}
const ultLec = (h) => Number((h.lecciones || []).reduce((a, b) => (!a || b.fecha >= a.fecha ? b : a), null)?.leccion || 0);
function detalle(d, h, volver) {
    const hoy = L.hoyIso(), id = idiomaActual();
    const pas = historialDe(h).filter(([f]) => f <= hoy).slice(-6).reverse();
    const prox = loQueMeToca(h.nombre, 12).slice(0, 6);
    const c = el(`<div class="bus-det">
    <button class="btn enlace peq" data-a="volver">${ico("izq")}<span>${esc(t("Volver"))}</span></button>
    <h3>${esc(h.nombre)}</h3>
    <div class="bus-cols"><section><div class="es-tit">${esc(t("Lo próximo"))}</div><div data-l="prox"></div></section>
    <section><div class="es-tit">${esc(t("Lo último"))}</div><div data-l="pas"></div></section></div>
    ${(h.lecciones || []).length && acceso().secciones.includes("estudiante") ? `<p class="peq" style="margin:12px 0 0">${esc(t("Lecciones: la última, la {a}; toca la {b}.", { a: ultLec(h), b: ultLec(h) + 1 }))}</p>` : ""}
    <div class="botones"><button class="btn" data-a="ficha">${ico("hermanos")}<span>${esc(t("Abrir su ficha"))}</span></button>
    ${prox.length ? `<button class="btn" data-a="cal">${ico("calendario")}<span>${esc(t("Al calendario"))}</span></button>` : ""}</div></div>`);
    const lp = $("[data-l=prox]", c), la = $("[data-l=pas]", c);
    if (!prox.length)
        lp.appendChild(el(`<p class="suave peq">${esc(t("Nada en las próximas semanas."))}</p>`));
    for (const x of prox)
        lp.appendChild(el(`<div class="bus-fila"><span class="suave">${esc(L.fechaCorta(x.fecha, id))}</span><span>${esc(x.que)}${x.con ? ` · ${esc(t("con {n}", { n: x.con }))}` : ""}</span></div>`));
    if (!pas.length)
        la.appendChild(el(`<p class="suave peq">${esc(t("sin partes aún"))}</p>`));
    for (const [f, rol] of pas)
        la.appendChild(el(`<div class="bus-fila"><span class="suave">${esc(L.fechaCorta(f, id))}</span><span>${esc(L.rolTxt(rol, id))}</span></div>`));
    $("[data-a=volver]", c).onclick = () => { c.remove(); b.classList.remove("oculto"); volver(); $("input", b).focus(); };
    if (!accesoA(h).secciones.length)
        $("[data-a=ficha]", c).remove();
    else
        $("[data-a=ficha]", c).onclick = () => { d.cerrar(); fichaHermano(h); };
    if ($("[data-a=cal]", c))
        $("[data-a=cal]", c).onclick = () => import("./calendario.js").then((C) => C.alCalendario(h.nombre));
    const b = $(".buscador", d.cuerpo);
    b.classList.add("oculto");
    d.cuerpo.appendChild(c);
}

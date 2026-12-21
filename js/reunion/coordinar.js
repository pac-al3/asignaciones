// 1.0.83 Coordinación: informe para la visita, repasar el mes en 1 minuto, Excel, plantillas de semana,
// pasar el relevo, cambios recientes, mover las partes a otra semana y buscar por parte.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, toast, confirmar, descargar, menuOpciones } from "../comun/ui.js";
import { refrescar, ir, veo } from "../app.js";
import { etiqueta } from "./sustituciones.js";
const cfg = () => S.datos.cfg;
const id = () => idiomaActual();
const conAux = () => cfg().sala_auxiliar !== false;
const yo = () => { try {
    return JSON.parse(localStorage.getItem("asig.nube") || "{}").yo || "";
}
catch {
    return "";
} };
const semanasConReunion = (p) => p.semanas.filter((s) => !s.asamblea && !Sem.asamblea(s.fecha) && !Sem.sinReunion(s.fecha, "entre"));
const filas = (s) => L.huecos(s, conAux()).map(([dic, k, rol, sala]) => ({ dic, k, rol, sala, que: etiqueta(dic, k, rol, s) + (sala === "A" ? " (A)" : ""), nombre: (dic[k] || "").trim() }));
// ---------------------------------------------------------------- 18 Excel
export function exportarExcel(p) {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lineas = [[t("Fecha"), t("Parte"), t("Sala"), t("Nombre")].map(q).join(";")];
    for (const s of p.semanas) {
        const sin = s.asamblea || Sem.asamblea(s.fecha) || Sem.sinReunion(s.fecha, "entre");
        if (sin) {
            lineas.push([s.fecha, sin || t("Sin reunión"), "", ""].map(q).join(";"));
            continue;
        }
        for (const f of filas(s))
            lineas.push([s.fecha, f.que.replace(/ \(A\)$/, ""), f.sala === "A" ? t("Auxiliar") : t("Principal"), f.nombre].map(q).join(";"));
    }
    descargar(new Blob(["﻿" + lineas.join("\r\n")], { type: "text/csv" }), `Atril ${L.mesTxt(p.mes, id())} ${p.anio}.csv`, "text/csv");
    toast(t("Descargado. Se abre con Excel."));
}
// ---------------------------------------------------------------- 9 repasar en 1 minuto
export function repasoRapido(p) {
    const sems = semanasConReunion(p);
    if (!sems.length)
        return toast(t("Este mes no tiene reuniones que repasar."));
    const progs = S.todosLosProgramas();
    const uso = L.usoPorPersona(progs, S.datos.historial), roles = L.rolesPorPersona(progs, S.datos.historial);
    let i = 0, d;
    const cuerpo = el(`<div class="repaso"><div class="rp-cab"></div><div class="rp-lista"></div></div>`);
    const pinta = () => {
        const s = sems[i];
        const av = L.avisosSemana(s, uso, S.datos.hermanos, { serv: S.datos.servicios[s.fecha] || {}, roles, idioma: id(),
            oracion_final_en_reunion: !!S.datos.cfg.oracion_final_en_reunion });
        const conAviso = new Set(av.map((x) => L.clave(x[1])));
        const vacios = filas(s).filter((f) => !f.nombre && f.rol !== "oracion").length;
        $(".rp-cab", cuerpo).innerHTML = `<b>${esc(L.rangoSemana(s.fecha, id()))}</b> <span class="suave peq">${esc(t("Semana {n} de {t}", { n: i + 1, t: sems.length }))}</span>
      <div class="rp-estado ${av.length || vacios ? "mal" : "bien"}">${esc(vacios ? t("{n} sin nadie", { n: vacios }) : av.length ? t("{n} avisos", { n: av.length }) : t("Todo en orden"))}</div>`;
        const z = $(".rp-lista", cuerpo);
        z.innerHTML = "";
        for (const [, n, txt] of av)
            z.appendChild(el(`<div class="rp-av">⚠ <b>${esc(n)}</b> ${esc(txt)}</div>`));
        for (const f of filas(s)) {
            if (f.rol === "oracion" && !f.nombre)
                continue;
            const fila = el(`<div class="rp-fila ${!f.nombre ? "vacio" : conAviso.has(L.clave(f.nombre)) ? "aviso" : ""}"><span class="suave">${esc(f.que)}</span><b>${esc(f.nombre || "—")}</b></div>`);
            z.appendChild(fila);
        }
        /** @type {HTMLButtonElement | ControlFormulario} */ $("[data-a=ant]", d.pie).disabled = i === 0;
        $("[data-a=sig] span", d.pie).textContent = i === sems.length - 1 ? t("Terminar") : t("Siguiente");
    };
    d = dialogo({ titulo: t("Repasar {m}", { m: L.mesTxt(p.mes, id()) }), cuerpo, ancho: true });
    const pie = el(`<div class="pie"><button class="btn" data-a="ant">${ico("izq")}<span>${esc(t("Anterior"))}</span></button>
    <button class="btn acento" data-a="sig"><span>${esc(t("Siguiente"))}</span>${ico("der")}</button></div>`);
    d.cuerpo.after(pie);
    d.pie = pie;
    $("[data-a=ant]", pie).onclick = () => { if (i > 0) {
        i--;
        pinta();
    } };
    $("[data-a=sig]", pie).onclick = async () => {
        if (i < sems.length - 1) {
            i++;
            pinta();
            return;
        }
        d.cerrar();
        const rv = p.revision || {};
        if (veo("coordinacion") && rv.estado === "revisar" && (await confirmar(t("Repasado"), t("¿Le das el visto bueno a {m}?", { m: L.mesTxt(p.mes, id()) }), { si: t("Dar el visto bueno") }))) {
            p.revision = { ...rv, estado: "aprobado", por: yo() || rv.por, fecha: L.hoyIso() };
            S.guardar("programas");
            refrescar();
            toast(t("Visto bueno dado."));
        }
    };
    pinta();
}
// ---------------------------------------------------------------- 4 informe para la visita del superintendente
export async function informeVisita(hoy = L.hoyIso()) {
    const { a, m } = L.partes(hoy);
    const meses = [];
    for (let k = 5; k >= 0; k--) {
        let mm = m - k, aa = a;
        while (mm < 1) {
            mm += 12;
            aa--;
        }
        meses.push([aa, mm]);
    }
    const desde = `${meses[0][0]}-${String(meses[0][1]).padStart(2, "0")}-01`;
    const progs = S.todosLosProgramas();
    const roles = L.rolesPorPersona(progs, S.datos.historial);
    const activos = S.datos.hermanos.lista.filter((h) => h.activo !== false && !h.situacion);
    const A = await import("./asistencia.js");
    const filasMes = meses.map(([aa, mm]) => {
        const p = S.programa(aa, mm);
        let puestas = 0, est = 0;
        const gente = new Set();
        if (p)
            for (const s of semanasConReunion(p))
                for (const f of filas(s))
                    if (f.nombre && f.rol !== "oracion") {
                        puestas++;
                        gente.add(L.clave(f.nombre));
                        if (["lectura", "demostracion", "discurso", "diria", "ayudante"].includes(f.rol))
                            est++;
                    }
        const as = A ? A.resumenMes(aa, mm, "entre") : null, af = A ? A.resumenMes(aa, mm, "finde") : null;
        return `<tr><td>${esc(L.mesTxt(mm, id()))} ${aa}</td><td>${p ? puestas : "—"}</td><td>${p ? est : "—"}</td><td>${p ? gente.size : "—"}</td><td>${as && as.promedio ? as.promedio : "—"}</td><td>${af && af.promedio ? af.promedio : "—"}</td></tr>`;
    }).join("");
    const puedenEst = activos.filter((h) => ["lectura", "demostracion", "discurso", "ayudante"].some((r) => L.puede(h, r, "A") || L.puede(h, r, "P")));
    const sin = puedenEst.filter((h) => !(roles[L.clave(h.nombre)] || []).some(([f, r]) => f >= desde && f <= hoy && r !== "oracion")).map((h) => h.nombre);
    const porGrupo = {};
    for (const h of activos) {
        const g = h.privilegio || "otro";
        porGrupo[g] = (porGrupo[g] || 0) + 1;
    }
    const G = { anciano: t("Ancianos"), siervo: t("Siervos ministeriales"), bautizado: t("Bautizados"), no_bautizado: t("No bautizados"), estudiante: t("Estudiantes de la Biblia"), otro: t("Sin clasificar") };
    const html = `<div class="informe"><h2>${esc(t("Informe para la visita del superintendente"))}</h2>
    <p class="suave">${esc(cfg().congregacion || "")} · ${esc(t("Últimos 6 meses"))} · ${esc(L.fechaCorta(hoy, id()))}</p>
    <h3>${esc(t("Reunión Vida y Ministerio"))}</h3>
    <table><thead><tr><th>${esc(t("Mes"))}</th><th>${esc(t("Partes"))}</th><th>${esc(t("De estudiantes"))}</th><th>${esc(t("Hermanos distintos"))}</th><th>${esc(t("Asistencia entre semana"))}</th><th>${esc(t("Asistencia fin de semana"))}</th></tr></thead><tbody>${filasMes}</tbody></table>
    <h3>${esc(t("Publicadores en la lista"))}</h3><p>${Object.entries(porGrupo).map(([g, n]) => `${esc(G[g] || g)}: <b>${n}</b>`).join(" · ")}</p>
    <h3>${esc(t("Sin ninguna parte en 6 meses ({n})", { n: sin.length }))}</h3><p>${sin.length ? sin.map(esc).join(", ") : esc(t("Nadie. Todos han tenido alguna parte."))}</p></div>`;
    const cuerpo = el(`<div>${html}</div>`);
    dialogo({ titulo: t("Informe para la visita"), cuerpo, ancho: true, pie: [{ texto: t("Cerrar"), valor: null }, { texto: t("Imprimir o guardar en PDF"), clase: "acento", accion: () => imprimir(html) }] });
}
function imprimir(html) {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:6px 8px;text-align:left;font-size:13px}h2{margin:0 0 4px}h3{margin:18px 0 6px}.suave{color:#666}</style></head><body>${html}</body></html>`;
    f.onload = () => { try {
        f.contentWindow.print();
    }
    catch { } setTimeout(() => f.remove(), 60000); };
    document.body.appendChild(f);
}
// ---------------------------------------------------------------- 17 plantillas de semana especial
const plantillas = () => (cfg().plantillas_semana ||= []);
export async function plantillasSemana(p, s) {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Para semanas que se repiten (necesidades locales, una semana especial…): guarda cómo es la parte «Nuestra vida cristiana» y los anuncios, y ponlos en otra semana con un toque."))}</p>
    <div class="pl-lista"></div><button class="btn" data-a="guardar" style="margin-top:10px">${ico("mas1")}<span>${esc(t("Guardar esta semana como plantilla"))}</span></button></div>`);
    let d;
    const pinta = () => {
        const z = $(".pl-lista", cuerpo);
        z.innerHTML = "";
        if (!plantillas().length)
            z.appendChild(el(`<p class="suave peq">${esc(t("Aún no hay ninguna."))}</p>`));
        plantillas().forEach((x, i) => {
            const f = el(`<div class="ca-fila"><span class="esp"><b>${esc(x.nombre)}</b><span class="suave peq">${esc(x.vida.map((v) => `${v.titulo} (${v.min} min)`).join(" · "))}</span></span>
        <button class="btn peq acento" data-a="usar">${esc(t("Poner en esta semana"))}</button><button class="btn peq icono-solo" data-a="quitar" aria-label="${esc(t("Quitar"))}">✕</button></div>`);
            $("[data-a=usar]", f).onclick = () => {
                s.vida = x.vida.map((v, j) => ({ ...(s.vida[j] || {}), titulo: v.titulo, min: v.min }));
                if (x.anuncios)
                    s.anuncios = [s.anuncios, x.anuncios].filter(Boolean).join("\n");
                S.guardarPrograma(p);
                d.cerrar();
                refrescar();
                toast(t("Plantilla «{n}» puesta.", { n: x.nombre }), { accion: { texto: t("Deshacer"), fn: () => { if (S.deshacer())
                            refrescar(); } }, ms: 7000 });
            };
            $("[data-a=quitar]", f).onclick = () => { plantillas().splice(i, 1); S.guardar("cfg"); pinta(); };
            z.appendChild(f);
        });
    };
    $("[data-a=guardar]", cuerpo).onclick = () => {
        const c2 = el(`<label class="campo"><span>${esc(t("Nombre de la plantilla"))}</span><input class="pl-nombre" value="${esc((s.vida[0] && s.vida[0].titulo) || "")}"></label>`);
        dialogo({ titulo: t("Guardar como plantilla"), cuerpo: c2, pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d2) => {
                        const nombre = /** @type {ControlFormulario} */ $(".pl-nombre", c2).value.trim();
                        if (!nombre)
                            return toast(t("Ponle un nombre."));
                        plantillas().push({ nombre, vida: (s.vida || []).map((v) => ({ titulo: v.titulo || "", min: Number(v.min) || 0 })), anuncios: s.anuncios || "" });
                        S.guardar("cfg");
                        d2.cerrar();
                        pinta();
                        toast(t("Plantilla guardada."));
                    } }] });
    };
    pinta();
    d = dialogo({ titulo: t("Plantillas de semana"), cuerpo });
}
// ---------------------------------------------------------------- 37 mover las partes a otra semana (36: si se cancela la reunión)
export async function moverSemana(p, s) {
    const otras = [];
    for (const q of S.todosLosProgramas())
        for (const x of q.semanas)
            if (x !== s && x.fecha >= L.masDias(L.hoyIso(), -7) && !x.asamblea && !Sem.asamblea(x.fecha))
                otras.push([q, x]);
    otras.sort((a, b) => (a[1].fecha < b[1].fecha ? -1 : 1));
    if (!otras.length)
        return toast(t("No hay otra semana a la que pasarlas."));
    const v = await menuOpciones(t("¿A qué semana pasan los nombres?"), otras.slice(0, 8).map(([, x]) => ({ valor: x.fecha, icono: "calendario", color: "#0f766e",
        titulo: L.rangoSemana(x.fecha, id()), texto: filas(x).some((f) => f.nombre && f.rol !== "oracion") ? t("Ya tiene nombres: se cambian entre las dos semanas") : t("Vacía") })));
    if (!v)
        return;
    const par = otras.find(([, y]) => y.fecha === v);
    if (!par)
        return;
    const [q, x] = par;
    const a = filas(s), b = filas(x);
    let n = 0;
    // misma clase de parte, en el mismo orden
    const usados = new Set();
    for (const f of a) {
        if (f.rol === "oracion")
            continue;
        const j = b.findIndex((g, jj) => !usados.has(jj) && g.rol === f.rol && g.sala === f.sala && g.k === f.k);
        if (j < 0)
            continue;
        usados.add(j);
        const g = b[j];
        const tmp = g.dic[g.k] || "";
        g.dic[g.k] = f.dic[f.k] || "";
        f.dic[f.k] = tmp;
        if (g.dic[g.k] || f.dic[f.k])
            n++;
    }
    S.guardarPrograma(p);
    if (q !== p)
        S.guardarPrograma(q);
    refrescar();
    toast(t("Pasados {n} nombres a la semana del {f}.", { n, f: L.fechaCorta(x.fecha, id()) }), { accion: { texto: t("Deshacer"), fn: () => { if (S.deshacer())
                refrescar(); } }, ms: 8000 });
}
// ---------------------------------------------------------------- 32 pasar el relevo
const TAREAS = [["reunion", "Reunión"], ["servicios", "Servicios"], ["hojitas", "Hojitas"], ["territorios", "Territorios"]];
export const responsables = () => (cfg().responsables ||= {});
export function cajaRelevo() {
    const r = responsables();
    const c = el(`<section class="carta pad coord-relevo"><div class="ini-cab"><h2>${ico("hermanos")} ${esc(t("Quién prepara cada cosa"))}</h2>
    <button class="btn peq" data-a="relevo">${ico("deshacer")}<span>${esc(t("Pasar el relevo"))}</span></button></div>
    <div class="rl-lista">${TAREAS.filter(([k]) => veo(k)).map(([k, n]) => `<div class="rl-fila"><span class="suave">${esc(t(n))}</span><b>${esc((r[k] || {}).nombre || t("Sin decir"))}</b>
      ${(r[k] || {}).desde ? `<span class="suave peq">${esc(t("desde el {f}", { f: L.fechaCorta(r[k].desde, id()) }))}</span>` : ""}</div>`).join("")}</div></section>`);
    $("[data-a=relevo]", c).onclick = () => pasarRelevo();
    return c;
}
export async function pasarRelevo() {
    const nombres = S.datos.hermanos.lista.filter((h) => ["anciano", "siervo"].includes(h.privilegio) && h.activo !== false && !h.situacion).map((h) => h.nombre).sort();
    const cuerpo = el(`<div style="display:grid;gap:10px">
    <label class="campo"><span>${esc(t("Qué"))}</span><select class="tarea">${TAREAS.filter(([k]) => veo(k)).map(([k, n]) => `<option value="${k}">${esc(t(n))}</option>`).join("")}</select></label>
    <label class="campo"><span>${esc(t("Lo prepara ahora"))}</span><input class="quien" list="rl-nombres" placeholder="${esc(t("Nombre"))}"><datalist id="rl-nombres">${nombres.map((n) => `<option value="${esc(n)}">`).join("")}</datalist></label>
    <label class="campo"><span>${esc(t("Notas para quien sigue"))}</span><textarea class="nota" rows="3" placeholder="${esc(t("Por ejemplo: el hermano X solo puede los sábados"))}"></textarea></label>
    <p class="suave peq" style="margin:0">${esc(t("Se guarda en Coordinación para todos. Si quieres, después le mandas por WhatsApp lo que queda pendiente."))}</p></div>`);
    dialogo({ titulo: t("Pasar el relevo"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: async (d) => {
                    const k = /** @type {ControlFormulario} */ $(".tarea", cuerpo).value, n = /** @type {ControlFormulario} */ $(".quien", cuerpo).value.trim(), nota = /** @type {ControlFormulario} */ $(".nota", cuerpo).value.trim();
                    if (!n)
                        return toast(t("Escribe quién lo prepara ahora."));
                    responsables()[k] = { nombre: n, desde: L.hoyIso(), antes: (responsables()[k] || {}).nombre || "", nota };
                    S.guardar("cfg");
                    d.cerrar();
                    refrescar();
                    const { resumenPorHacer } = await import("../aplicacion/inicio.js");
                    const pend = resumenPorHacer(L.hoyIso());
                    const txt = t("Hola, {n}. Desde hoy preparas «{q}» en Atril.", { n, q: t(TAREAS.find((x) => x[0] === k)[1]) }) + (pend.length ? "\n\n" + t("Lo que queda pendiente:") + "\n- " + pend.join("\n- ") : "") + (nota ? "\n\n" + nota : "");
                    if (await confirmar(t("Relevo guardado"), t("¿Le mandas por WhatsApp lo que queda pendiente?"), { si: t("Abrir WhatsApp") }))
                        window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
                } }] });
}
// ---------------------------------------------------------------- 11 cambios recientes (en «Esta semana»)
export function cajaCambiosRecientes(hoy = L.hoyIso()) {
    const l = (cfg().cambios || []).filter((x) => !x.deshecho && x.ts.slice(0, 10) >= L.masDias(hoy, -7)).slice(-4).reverse();
    if (!l.length)
        return null;
    const c = el(`<section class="carta pad ini-cambios"><div class="ini-cab"><h2>${ico("deshacer")} ${esc(t("Cambios recientes"))}</h2>
    <button class="btn enlace peq" data-a="ver">${esc(t("Ver todos"))}</button></div><div class="ini-cuerpo"></div></section>`);
    for (const x of l) {
        const txt = x.masivo ? t("{n} nombres a la vez", { n: x.masivo }) : `${x.que}: ${x.antes || t("vacío")} → ${x.despues || t("vacío")}`;
        $(".ini-cuerpo", c).appendChild(el(`<div class="cr-fila"><span class="suave peq">${esc(L.fechaCorta(x.ts.slice(0, 10), id()))}${x.quien ? " · " + esc(x.quien) : ""}</span><span>${esc(txt)}</span></div>`));
    }
    $("[data-a=ver]", c).onclick = () => ir("coordinacion", "cambios");
    return c;
}
// ---------------------------------------------------------------- 23 el mes anterior al elegir a mano
export function mesAnteriorTxt(s, rol) {
    const { a, m } = L.partes(s.fecha);
    const [pa, pm] = m === 1 ? [a - 1, 12] : [a, m - 1];
    const p = S.programa(pa, pm);
    if (!p)
        return "";
    const n = [];
    for (const x of p.semanas)
        for (const [dic, k, r] of L.huecos(x, true))
            if (r === rol && (dic[k] || "").trim())
                n.push(dic[k].trim());
    return n.length ? t("En {m}: {l}", { m: L.mesTxt(pm, id()), l: [...new Set(n)].join(", ") }) : "";
}
// ---------------------------------------------------------------- 24 buscar por parte
/** Las partes cuyo nombre contiene q: [{que, lista:[[fecha, nombre]]}] (las últimas y las próximas). */
export function buscarParte(q) {
    const c = L.clave(q);
    if (c.length < 3)
        return [];
    const grupos = new Map();
    for (const p of S.todosLosProgramas())
        for (const s of p.semanas)
            for (const [dic, k, rol] of L.huecos(s, true)) {
                const n = (dic[k] || "").trim();
                if (!n)
                    continue;
                const rolTxt = L.rolTxt(rol, id());
                const tit = (dic.titulo || "").replace(/^\d+\.\s*/, "").replace(/[:(].*$/, "").trim();
                const nombre = L.clave(rolTxt).includes(c) ? rolTxt : tit && L.clave(tit).includes(c) ? tit : "";
                if (!nombre)
                    continue;
                if (!grupos.has(nombre))
                    grupos.set(nombre, []);
                grupos.get(nombre).push([s.fecha, n]);
            }
    return [...grupos.entries()].map(([que, lista]) => ({ que, lista: lista.sort((a, b) => (a[0] < b[0] ? 1 : -1)) })).slice(0, 4);
}

// Hermanos: lista por grupos, ficha de cada uno y la tabla de «Responsabilidades».
import * as L from "../comun/logica.js";
import { renombrarFinde } from "../comun/finde.js";
import * as S from "../datos/store.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast, mensaje, cargando, menuOpciones, descargar, compartir, elegirArchivo, esMovil } from "../comun/ui.js";
import * as T from "../comun/tablas.js";
import { leerLista, ACEPTA } from "../comun/leer-archivo.js";
import * as PDF from "../comun/pdfs.js";
import { verPdf } from "../reunion/hojitas.js";
import { refrescar, ir } from "../app.js";
import * as PP from "../predicacion/ppoc-logica.js";
const SECCIONES = [
    ["quien", "persona", "#5c6b73", "Quién es", "La persona"], ["cuando", "calendario", "#2c7a4b", "Cuándo puede", "La persona"],
    ["contacto", "movil", "#5c6b73", "Contacto y notas", "La persona"],
    ["entre", "reunion", "#2c5aa0", "Reunión entre semana", "Qué puede hacer"], ["finde", "atalaya", "#4f6b2a", "Reunión fin de semana", "Qué puede hacer"],
    ["estudiante", "libro", "#a8770f", "Como estudiante", "Qué puede hacer"], ["servicios", "servicios", "#8a6a14", "Servicios", "Qué puede hacer"],
    ["ppoc", "carrito", "#c2410c", "Predicación pública", "Qué puede hacer"]
];
/** El privilegio de uno solo, en el orden de L.GRUPOS. */
const PRIV_FICHA = ["Anciano", "Siervo ministerial", "Bautizado", "No bautizado", "Sin clasificar", "Bautizada", "No bautizada", "Sin clasificar", "Estudiante de la Biblia"];
const estado = { vista: "lista", filtro: "todos", etq: "", q: "", eligiendo: false, sel: new Set(), orden: "bloques", cerrados: new Set(), seccion: "quien" };
const COLOR_GRUPO = ["#2c5aa0", "#2e6b78", "#2c7a4b", "#7a8a3a", "#6b6a66", "#a8507a", "#c07a9a", "#8a6a7a", "#a8770f", "#8c8c8c", "#8c8c8c", "#8c8c8c", "#8c8c8c"];
// 1.0.88 en el móvil, los bloques de grupo con el nombre corto
const CORTO = ["Ancianos", "Siervos", "Bautizados", "No bautizados", "Sin clasificar", "Bautizadas", "No bautizadas", "Sin clasificar",
    "Estudiantes", "De momento no"];
const CABECERA = { presidente: "Pres.", consejero: "Cons.", oracion: "Orac.", tesoros: "Tes.", perlas: "Perlas", vida: "Vida",
    necesidades: "Nec.", conductor: "Est.", lector: "Lector", lectura: "Lect.", demostracion: "Demo", discurso: "Disc.",
    diria: "Diría", ayudante: "Ayud." };
const ROLES_TABLA = [...L.ROLES_REUNION, ...L.ROLES_ESTUDIANTE];
function filtrados() {
    const q = L.clave(estado.q);
    return S.datos.hermanos.lista.filter((h) => {
        if (q && !L.clave(h.nombre).includes(q))
            return false;
        const f = estado.filtro;
        if (f.startsWith("g:") && L.grupo(h) !== f.slice(2))
            return false;
        if ((f === "fuera") !== !!h.situacion)
            return false;
        if (estado.etq && !L.etiquetas(h).includes(estado.etq))
            return false;
        return true;
    });
}
const iniciales = (n) => String(n || "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const colorDe = (h) => { const i = L.GRUPOS.indexOf(L.grupo(h)); return i >= 0 ? COLOR_GRUPO[i] : "var(--acento)"; };
function porGrupo(lista) {
    const g = Object.fromEntries(L.GRUPOS.map((x) => [x, []]));
    for (const h of lista)
        g[L.grupo(h)].push(h);
    for (const k of Object.keys(g))
        g[k].sort((a, b) => a.nombre.localeCompare(b.nombre));
    return Object.entries(g).filter(([, v]) => v.length);
}
function estadoTxt(h) {
    if (h.situacion)
        return t(Object.fromEntries(L.SITUACIONES)[h.situacion] || "");
    if (h.activo === false)
        return t("De momento no");
    const fuera = L.ausencias(h)[0];
    if (fuera && fuera[0] <= L.masDias(L.hoyIso(), 30))
        return fuera[0] <= L.hoyIso() ? t("Fuera hasta el {f}", { f: L.fechaCorta(fuera[1], idiomaActual()) })
            : t("Fuera del {a} al {b}", { a: L.fechaCorta(fuera[0], idiomaActual()), b: L.fechaCorta(fuera[1], idiomaActual()) });
    if (h.solo_ayudante)
        return t("Solo de ayudante");
    if (h.solo_auxiliar)
        return t("Solo sala auxiliar");
    return "";
}
export function paginaHermanos(cont, sub = "") {
    if (sub === "grupos")
        estado.vista = "grupos";
    const hs = S.datos.hermanos.lista;
    const dentro = hs.filter((h) => !h.situacion);
    const nH = dentro.filter((h) => h.sexo === "H").length;
    const barra = el(`<div class="barra">
    <div class="titulo-pag"><h1>${esc(t("Hermanos"))}</h1><span class="suave peq">${esc(t("{n} en la congregación · {h} hermanos · {m} hermanas", { n: dentro.length, h: nH, m: dentro.length - nH }))}</span></div>
    <div class="esp"></div>
    <button class="btn acento" data-a="nuevo">${ico("mas1")}<span>${esc(t("Añadir"))}</span></button>
    <button class="btn icono-solo" data-a="mas-op" title="${esc(t("Más opciones"))}" aria-label="${esc(t("Más opciones"))}">${ico("mas")}</button></div>`);
    // 1.0.98: al añadir se elige: uno, varios pegando la lista o desde un archivo (Excel, Word, PDF, foto…)
    $("[data-a=nuevo]", barra).onclick = async () => {
        const v = await menuOpciones(t("Añadir hermanos"), [
            { valor: "uno", icono: "persona", color: "#2b4f9e", titulo: t("Un hermano o hermana"), texto: t("Escribe su nombre y elige qué es.") },
            { valor: "archivo", icono: "subir", color: "#2c7a4b", titulo: t("Desde un archivo"), texto: t("Excel, CSV, LibreOffice, Word, PDF, texto o una foto de la lista. Antes de guardar ves a quién he encontrado.") },
            { valor: "varios", icono: "lista", color: "#5c6b73", titulo: t("Pegar una lista"), texto: t("Pega los nombres, uno por línea.") },
        ]);
        if (v === "uno")
            ficha(null);
        else if (v === "archivo")
            hermanosDeArchivo();
        else if (v === "varios")
            anadirVarios();
    };
    // 1.0.68: lo que se usa menos, en «⋯»; Equilibrio ya está arriba (en el móvil, aquí)
    $("[data-a=mas-op]", barra).onclick = async () => {
        const v = await menuOpciones(t("Más opciones"), [
            { valor: "varios", icono: "lista", color: "#2c7a4b", titulo: t("Añadir varios"), texto: t("Pega una lista de nombres, uno por línea.") },
            { valor: "archivo", icono: "subir", color: "#2c7a4b", titulo: t("Añadir desde un archivo"), texto: t("Excel, CSV, Word, PDF o una foto de la lista.") },
            { valor: "pasar", icono: "compartir", color: "#2e6b78", titulo: t("Pasar o imprimir"), texto: t("La lista en un archivo para otro dispositivo, o en PDF.") },
            ...(esMovil() ? [{ valor: "equi", icono: "balanza", color: "#c0532f", titulo: t("Equilibrio"), texto: t("Cuánto sale cada uno al rellenar") }] : []),
        ]);
        if (v === "varios")
            anadirVarios();
        else if (v === "archivo")
            hermanosDeArchivo();
        else if (v === "pasar")
            pasarHermanos();
        else if (v === "equi")
            location.hash = "#equilibrio";
    };
    cont.appendChild(barra);
    const herr = el(`<div class="barra herr-hermanos">
    <div class="segmento"><button data-v="lista">${esc(t("Fichas"))}</button><button data-v="tabla">${esc(t("Responsabilidades"))}</button><button data-v="grupos">${esc(t("Grupos"))}</button></div>
    <input type="search" placeholder="${esc(t("Buscar"))}" value="${esc(estado.q)}" style="max-width:240px">
    <select data-a="orden" style="width:auto" aria-label="${esc(t("Ordenar"))}">
      <option value="bloques">${esc(t("Por bloques"))}</option><option value="az">${esc(t("De la A a la Z"))}</option>
      <option value="menos">${esc(t("Menos asignaciones primero"))}</option></select>
    <div class="esp"></div>
    <button class="btn ${estado.eligiendo ? "acento" : ""}" data-a="elegir" ${estado.eligiendo ? "" : "data-menu-movil"}>${ico("hecho")}<span>${esc(estado.eligiendo ? t("Terminar") : t("Seleccionar varios"))}</span></button></div>`);
    $$("[data-v]", herr).forEach((b) => { b.classList.toggle("activa", b.dataset.v === estado.vista); b.onclick = () => { estado.vista = b.dataset.v; refrescar(); }; });
    const q = $("input", herr);
    const so = /** @type {ControlFormulario} */ $("[data-a=orden]", herr);
    so.value = estado.orden;
    so.onchange = () => { estado.orden = so.value; pintarCuerpo(); };
    q.oninput = () => { estado.q = q.value; pintarCuerpo(); };
    $("[data-a=elegir]", herr).onclick = () => { estado.eligiendo = !estado.eligiendo; estado.sel.clear(); if (estado.eligiendo)
        estado.vista = "lista"; refrescar(); };
    // 1.0.88: los grupos son bloques (toca uno para ver solo a esos) y, debajo, las etiquetas
    const tiles = el(`<div class="h-grupos" role="tablist"></div>`);
    const tile = (k, txt, n, color, corto = txt) => {
        const b = el(`<button class="h-grupo ${estado.filtro === k ? "activa" : ""}" style="--c:${color}" data-f="${esc(k)}" title="${esc(txt)}"><b>${n}</b><span class="largo">${esc(txt)}</span><span class="corto">${esc(corto)}</span></button>`);
        b.onclick = () => { estado.filtro = estado.filtro === k && k !== "todos" ? "todos" : k; refrescar(); };
        tiles.appendChild(b);
    };
    tile("todos", t("Todos"), dentro.length, "var(--acento)");
    L.GRUPOS.slice(0, 10).forEach((g, i) => { const n = hs.filter((h) => L.grupo(h) === g).length; if (n)
        tile("g:" + g, t(g), n, COLOR_GRUPO[i], t(CORTO[i])); });
    const nFuera = hs.length - dentro.length;
    if (nFuera)
        tile("fuera", t("Ya no están"), nFuera, "#8c8c8c");
    const chips = el(`<div class="filtros h-etiquetas"><span class="suave peq h-etq-tit">${esc(t("Etiquetas"))}</span></div>`);
    for (const [k, , , pl] of L.ETIQUETAS) {
        const n = dentro.filter((h) => L.etiquetas(h).includes(k)).length;
        const b = el(`<button class="filtro ${estado.etq === k ? "activa" : ""}" data-e="${k}">${esc(t(pl))} <span>${n}</span></button>`);
        b.onclick = () => { estado.etq = estado.etq === k ? "" : k; refrescar(); };
        chips.appendChild(b);
    }
    cont.appendChild(tiles);
    cont.appendChild(herr);
    if (hs.length)
        cont.appendChild(chips);
    const cuerpo = el(`<div></div>`);
    cont.appendChild(cuerpo);
    const pintarCuerpo = () => {
        cuerpo.innerHTML = "";
        if (!hs.length) {
            cuerpo.appendChild(el(`<div class="carta vacio"><h2>${esc(t("Aún no hay hermanos"))}</h2>
        <p>${esc(t("Añádelos uno a uno, pega una lista de nombres o pasa los datos desde la app de Windows (Más › Copia de seguridad)."))}</p></div>`));
            return;
        }
        cuerpo.appendChild(estado.vista === "tabla" ? tabla() : estado.vista === "grupos" ? vistaGrupos(pintarCuerpo) : lista(pintarCuerpo));
        if (estado.eligiendo)
            cuerpo.appendChild(barraSeleccion(pintarCuerpo));
    };
    pintarCuerpo();
}
function lista(repintar) {
    const usos = L.usoPorPersona(S.todosLosProgramas(), S.datos.historial);
    const hoy = L.hoyIso(), hace = L.masDias(hoy, -365), mes = hoy.slice(0, 7);
    const n12De = (h) => (usos[L.clave(h.nombre)] || []).filter(([f]) => f >= hace && f <= hoy).length;
    const c = el(`<div class="bloques"></div>`);
    let grupos;
    if (estado.orden === "bloques")
        grupos = porGrupo(filtrados());
    else {
        const todos = [...filtrados()].sort((a, b) => (estado.orden === "menos" ? n12De(a) - n12De(b) : 0) || a.nombre.localeCompare(b.nombre));
        grupos = todos.length ? [[estado.orden === "menos" ? t("Menos asignaciones primero") : t("De la A a la Z"), todos]] : [];
    }
    const unGrupo = grupos.length === 1 && estado.filtro.startsWith("g:");
    for (const [g, hs] of grupos) {
        const i = L.GRUPOS.indexOf(g);
        const cerrado = estado.cerrados.has(g) && !estado.q && !unGrupo;
        const bloque = el(`<section class="h-bloque" style="--c:${i >= 0 ? COLOR_GRUPO[i] : "var(--acento)"}"></section>`);
        const cab = el(`<div class="h-grupo-cab bloque-cab">${estado.eligiendo ? `<input type="checkbox" ${hs.every((h) => estado.sel.has(h)) ? "checked" : ""}>` : ""}
      <span class="bloque-tit">${esc(t(g))}</span><span class="bloque-n">${hs.length}</span><span class="esp"></span>
      ${unGrupo ? "" : `<span class="bloque-flecha">${cerrado ? "▸" : "▾"}</span>`}</div>`);
        cab.onclick = (e) => {
            if (estado.eligiendo && /** @type {HTMLElement} */ e.target.matches("input")) {
                const todos = hs.every((h) => estado.sel.has(h));
                hs.forEach((h) => (todos ? estado.sel.delete(h) : estado.sel.add(h)));
            }
            else if (!unGrupo)
                cerrado ? estado.cerrados.delete(g) : estado.cerrados.add(g);
            repintar();
        };
        bloque.appendChild(cab);
        const rejilla = el(`<div class="h-tarjetas"></div>`);
        if (!cerrado)
            bloque.appendChild(rejilla);
        c.appendChild(bloque);
        for (const h of hs) {
            const u = usos[L.clave(h.nombre)] || [];
            const pasadas = u.filter(([f]) => f <= hoy).map(([f]) => f);
            const ult = pasadas.length ? pasadas.sort().at(-1) : null;
            const n12 = u.filter(([f]) => f >= hace && f <= hoy).length, nMes = u.filter(([f]) => f.slice(0, 7) === mes).length;
            const est = estadoTxt(h);
            const marcado = estado.sel.has(h);
            const etq = L.etiquetas(h).map((k) => `<span class="h-etq">${esc(t(L.etiquetaTxt(h, k)))}</span>`).join("");
            const card = el(`<button type="button" class="h-tarj ${h.activo === false || h.situacion ? "fuera" : ""} ${marcado ? "sel" : ""}" style="--c:${colorDe(h)}">
        ${estado.eligiendo ? `<input type="checkbox" tabindex="-1" ${marcado ? "checked" : ""}>` : ""}
        <span class="h-ava">${esc(iniciales(h.nombre))}</span>
        <span class="h-cuerpo"><span class="h-nom">${esc(h.nombre)}</span>
          ${etq || est ? `<span class="h-etqs">${etq}${est ? `<span class="h-est">${esc(est)}</span>` : ""}</span>` : ""}
          <span class="h-dato">${esc(ult ? t("última: {f}", { f: L.fechaCorta(ult, idiomaActual()) }) : t("sin partes aún"))}${nMes ? ` · <b>${esc(t("{n} este mes", { n: nMes }))}</b>` : n12 ? " · " + esc(t("{n} en 12 meses", { n: n12 })) : ""}</span></span></button>`);
            card.onclick = () => {
                if (!estado.eligiendo)
                    return ficha(h);
                marcado ? estado.sel.delete(h) : estado.sel.add(h);
                repintar();
            };
            rejilla.appendChild(card);
        }
    }
    if (!c.children.length)
        c.appendChild(el(`<div class="carta pad suave">${esc(t("Nadie coincide con la búsqueda."))}</div>`));
    return c;
}
function tabla() {
    const c = el(`<div><p class="suave peq" style="margin:0 0 8px">${esc(t("Toca una casilla para marcarla o quitarla.  ✓ la hace · ○ podría · – no le corresponde por su privilegio"))}</p>
    <div class="carta tabla-resp"><table><thead><tr><th>${esc(t("Nombre"))}</th>${ROLES_TABLA.map((r) => `<th title="${esc(L.rolTxt(r, idiomaActual()))}">${esc(t(CABECERA[r]))}</th>`).join("")}</tr></thead><tbody></tbody></table></div></div>`);
    const tb = $("tbody", c);
    for (const [g, hs] of porGrupo(filtrados())) {
        tb.appendChild(el(`<tr class="grupo"><td colspan="${ROLES_TABLA.length + 1}">${esc(t(g))}</td></tr>`));
        for (const h of hs) {
            const tr = el(`<tr><td>${esc(h.nombre)}</td></tr>`);
            for (const rol of ROLES_TABLA) {
                const td = el(`<td class="c"></td>`);
                const pintar = () => {
                    const per = L.permitido(h, rol), m = L.marcado(h, rol);
                    td.className = "c " + (!per ? "nunca" : m ? "si" : "no");
                    td.textContent = !per ? "–" : m ? "✓" : "○";
                    td.title = `${h.nombre}: ${L.rolTxt(rol, idiomaActual())}`;
                };
                pintar();
                td.onclick = () => {
                    if (!L.permitido(h, rol)) {
                        toast(t("«{r}» no le corresponde por su privilegio.", { r: L.rolTxt(rol, idiomaActual()) }));
                        return;
                    }
                    L.ponerRol(h, rol, !L.marcado(h, rol));
                    S.guardar("hermanos");
                    pintar();
                };
                tr.appendChild(td);
            }
            /** @type {HTMLElement} */ tr.firstChild.style.cursor = "pointer";
            /** @type {HTMLElement} */ tr.firstChild.onclick = () => ficha(h);
            tb.appendChild(tr);
        }
    }
    return c;
}
// ---------------------------------------------------------------- 1.0.101 grupos de la congregación
function vistaGrupos(repintar) {
    const cfg = S.datos.cfg;
    const G = PP.grupos(cfg);
    const hs = S.datos.hermanos.lista.filter((h) => h.nombre && !h.situacion).sort((a, b) => a.nombre.localeCompare(b.nombre));
    const c = el(`<div class="h-gruposc"><div class="carta h-gr-n">
    <label class="campo"><span>${esc(t("Cuántos grupos hay"))}</span><input type="number" min="0" max="30" value="${G.n || ""}" placeholder="0"></label>
    <p class="suave peq" style="margin:6px 0 0">${esc(t("Los grupos de la congregación. Cada hermano va en el suyo y cada grupo tiene su responsable. Se usan en Predicación pública (los sábados sale el responsable del grupo al que le toca)."))}</p>
    ${G.n ? `<button class="btn" data-a="ppoc">${ico("carrito")}<span>${esc(t("Ir a Predicación pública"))}</span></button>` : ""}</div><div class="h-gr-lista"></div></div>`);
    $("input", c).onchange = (e) => {
        const n = Math.max(0, Math.min(30, Number(e.target.value) || 0));
        cfg.grupos_campo = { ...(cfg.grupos_campo || {}), n, resp: (cfg.grupos_campo || {}).resp || {} };
        S.guardar("cfg");
        refrescar();
    };
    if ($("[data-a=ppoc]", c))
        $("[data-a=ppoc]", c).onclick = () => ir("ppoc");
    const lista = $(".h-gr-lista", c);
    const selGrupo = (h) => {
        const s = el(`<select aria-label="${esc(t("Grupo"))}"><option value="0">${esc(t("Sin grupo"))}</option>${[...Array(G.n).keys()].map((i) => `<option value="${i + 1}" ${PP.grupoDe(h) === i + 1 ? "selected" : ""}>${esc(t("Grupo {n}", { n: i + 1 }))}</option>`).join("")}</select>`);
        s.onchange = () => { h.grupo_campo = Number(s.value) || ""; S.guardar("hermanos"); repintar(); };
        return s;
    };
    if (!G.n)
        return c;
    for (let n = 0; n <= G.n; n++) {
        const del = hs.filter((h) => PP.grupoDe(h) === n);
        if (n === 0 && !del.length)
            continue;
        const card = el(`<div class="carta h-gr ${n ? "" : "sin"}"><div class="h-gr-cab"><b>${esc(n ? t("Grupo {n}", { n }) : t("Sin grupo"))}</b><span class="suave peq">${del.length}</span></div><div class="h-gr-miembros"></div></div>`);
        if (n) {
            const resp = G.resp[n] || "";
            const auto = PP.responsable({ grupos_campo: { n: G.n, resp: {} } }, S.datos.hermanos.lista, n);
            const hombres = hs.filter((h) => h.sexo === "H" && ["anciano", "siervo", "bautizado"].includes(h.privilegio || ""));
            const r = el(`<label class="campo h-gr-resp"><span>${esc(t("Responsable"))}</span><select><option value="">${esc(auto ? t("{n} (el anciano o siervo del grupo)", { n: auto }) : t("Nadie"))}</option>
        ${hombres.map((h) => `<option ${L.clave(h.nombre) === L.clave(resp) ? "selected" : ""}>${esc(h.nombre)}</option>`).join("")}</select></label>`);
            $("select", r).onchange = (e) => {
                const g = (cfg.grupos_campo ||= { n: G.n, resp: {} });
                g.resp ||= {};
                const valor = e.target.value;
                if (valor)
                    g.resp[n] = valor;
                else
                    delete g.resp[n];
                S.guardar("cfg");
            };
            card.insertBefore(r, $(".h-gr-miembros", card));
        }
        const mm = $(".h-gr-miembros", card);
        for (const h of del) {
            const f = el(`<div class="h-gr-fila"><span>${esc(h.nombre)}</span></div>`);
            f.appendChild(selGrupo(h));
            mm.appendChild(f);
        }
        if (!del.length)
            mm.appendChild(el(`<p class="suave peq" style="margin:4px 0">${esc(t("Aún no hay nadie."))}</p>`));
        if (n) {
            const sin = hs.filter((h) => !PP.grupoDe(h));
            if (sin.length) {
                const ad = el(`<select class="h-gr-anadir"><option value="">${esc(t("Añadir a alguien…"))}</option>${sin.map((h) => `<option>${esc(h.nombre)}</option>`).join("")}</select>`);
                ad.onchange = () => { const h = L.buscarHermano(S.datos.hermanos, ad.value); if (h) {
                    h.grupo_campo = n;
                    S.guardar("hermanos");
                    repintar();
                } };
                card.appendChild(ad);
            }
        }
        lista.appendChild(card);
    }
    return c;
}
// ---------------------------------------------------------------- ficha
export function ficha(h) {
    const nuevo = !h;
    const x = h ? h : L.nuevoHermano("", { sexo: "H", lectura: true, discurso: true });
    // 1.0.148: secciones a la izquierda y su contenido al lado; en el móvil, primero la lista y se entra en cada una
    let pest = nuevo ? "quien" : estado.seccion, dentro = nuevo;
    const cuerpo = el(`<div class="fi">
    ${nuevo ? `<label class="campo" style="margin-bottom:12px"><span>${esc(t("Nombre"))}</span><input type="text" class="nombre" placeholder="${esc(t("Nombre y apellido"))}"></label>` : `<div class="fi-cab"></div>`}
    <div class="fi-dos"><nav class="fi-indice" aria-label="${esc(t("Secciones de la ficha"))}"></nav>
      <div class="fi-sec"><button class="fi-volver" type="button">${ico("izq")}<span>${esc(t("Todas las secciones"))}</span></button><h3 class="fi-tit"></h3><div class="zona"></div></div></div></div>`);
    const zona = $(".zona", cuerpo);
    const guardar = () => { if (!nuevo)
        S.guardar("hermanos"); pintarIndice(); };
    const grupoPildoras = (titulo, opciones, actual, fn) => {
        const g = el(`<div style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(titulo)}</div><div class="pildoras"></div></div>`);
        for (const [v, txt, desact] of opciones) {
            const b = el(`<button class="pildora ${actual === v ? "activa" : ""}" ${desact ? "disabled" : ""}>${esc(txt)}</button>`);
            b.onclick = () => { fn(v); guardar(); pintar(); };
            $(".pildoras", g).appendChild(b);
        }
        return g;
    };
    // «Estará fuera»: vacaciones, viajes… esos días no le toca nada (ni en la reunión ni en servicios)
    const bloqueFuera = () => {
        const va = idiomaActual();
        const g = el(`<div class="fuera-bloque" style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(t("Estará fuera"))}</div>
      <div class="fuera-lista"></div>
      <div class="fuera-nueva oculto" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin:6px 0">
        <label class="campo"><span>${esc(t("Desde"))}</span><input type="date" class="f-desde"></label>
        <label class="campo"><span>${esc(t("Hasta"))}</span><input type="date" class="f-hasta"></label>
        <button class="btn acento f-ok">${esc(t("Guardar"))}</button></div>
      <button class="btn f-mas">${ico("mas1")}<span>${esc(t("Añadir fechas"))}</span></button>
      <p class="suave peq" style="margin:6px 0 0">${esc(t("Esos días no le toca nada: ni partes ni servicios. Luego vuelve solo."))}</p></div>`);
        const lista = $(".fuera-lista", g);
        for (const [a, b] of L.ausencias(x)) {
            const fila = el(`<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span class="pildora activa" style="flex:1">${esc(t("Del {a} al {b}", { a: L.fechaCorta(a, va), b: L.fechaCorta(b, va) }))}</span>
        <button class="btn icono-solo" title="${esc(t("Quitar"))}" aria-label="${esc(t("Quitar"))}">✕</button></div>`);
            $("button", fila).onclick = () => { x.fuera = (x.fuera || []).filter(([p, q]) => p !== a || q !== b); guardar(); pintar(); };
            lista.appendChild(fila);
        }
        const nueva = $(".fuera-nueva", g), desde = /** @type {ControlFormulario} */ $(".f-desde", g), hasta = /** @type {ControlFormulario} */ $(".f-hasta", g);
        $(".f-mas", g).onclick = () => { nueva.classList.remove("oculto"); $(".f-mas", g).classList.add("oculto"); desde.value ||= L.hoyIso(); desde.focus(); };
        desde.onchange = () => { if (!hasta.value || hasta.value < desde.value)
            hasta.value = desde.value; };
        $(".f-ok", g).onclick = () => {
            let a = desde.value, b = hasta.value || desde.value;
            if (!a)
                return toast(t("Pon desde qué día."));
            if (b < a)
                [a, b] = [b, a];
            x.fuera = [...(x.fuera || []).filter(([, q]) => q >= L.masDias(L.hoyIso(), -60)), [a, b]]; // las muy viejas se quitan solas
            guardar();
            pintar();
        };
        return g;
    };
    // 1.0.82: solo puede algunas semanas del mes, y «nuevo o vuelve» (pronto una parte sencilla)
    const bloqueDisponible = () => {
        const sm = Array.isArray(x.semanas_mes) ? x.semanas_mes : [];
        const g = el(`<div style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(t("Qué semanas puede"))}</div>
      <div class="pildoras disp-sem"><button class="pildora ${sm.length ? "" : "activa"}" data-s="0">${esc(t("Todas"))}</button>
      ${[1, 2, 3, 4, 5].map((n) => `<button class="pildora ${sm.includes(n) ? "activa" : ""}" data-s="${n}">${esc(t("{n}.ª", { n }))}</button>`).join("")}</div>
      <p class="suave peq" style="margin:6px 0 0">${esc(t("Si solo puede algunas semanas (por turnos de trabajo, por ejemplo), marca cuáles. Las demás no le toca nada."))}</p>
      <label class="check" style="margin-top:10px"><input type="checkbox" class="nuevo" ${x.nuevo_desde ? "checked" : ""}> ${esc(x.sexo === "M" ? t("Es nueva o vuelve después de tiempo") : t("Es nuevo o vuelve después de tiempo"))}</label>
      <p class="suave peq" style="margin:4px 0 0">${esc(t("Al rellenar le doy pronto una parte sencilla (lectura o demostración, no un discurso). Se quita solo después de 2 partes."))}</p></div>`);
        $$("[data-s]", g).forEach((b) => b.onclick = () => {
            const n = Number(b.dataset.s);
            if (!n)
                x.semanas_mes = [];
            else {
                const l = new Set(sm);
                l.has(n) ? l.delete(n) : l.add(n);
                x.semanas_mes = [...l].sort();
                if (x.semanas_mes.length === 5)
                    x.semanas_mes = [];
            }
            guardar();
            pintar();
        });
        $(".nuevo", g).onchange = (e) => { if ( /** @type {HTMLInputElement} */e.target.checked)
            x.nuevo_desde = L.hoyIso();
        else
            delete x.nuevo_desde; guardar(); };
        return g;
    };
    // 1.0.77: con quién va mejor de ayudante y con quién no
    const bloqueParejas = () => {
        const otros = S.datos.hermanos.lista.filter((y) => y !== x && y.sexo === x.sexo && y.activo !== false && !y.situacion);
        const g = el(`<div class="parejas" style="margin:14px 0 12px"><div style="font-weight:600;margin-bottom:6px">${esc(t("Parejas (en las demostraciones)"))}</div>
      <label class="campo" style="margin-bottom:8px"><span>${esc(t("Mejor con (si puede)"))}</span><select class="pj-con"><option value="">${esc(t("Nadie en especial"))}</option>
        ${otros.map((y) => `<option ${x.pareja && L.clave(x.pareja) === L.clave(y.nombre) ? "selected" : ""}>${esc(y.nombre)}</option>`).join("")}</select></label>
      <div style="margin-bottom:4px">${esc(t("Nunca con"))}</div><div class="pildoras pj-no"></div>
      <select class="pj-anadir" style="margin-top:6px"><option value="">${esc(t("Añadir a alguien…"))}</option>${otros.map((y) => `<option>${esc(y.nombre)}</option>`).join("")}</select>
      <p class="suave peq" style="margin:6px 0 0">${esc(t("Al rellenar, la app lo pone con su pareja si puede y nunca con los de «Nunca con». Por ejemplo, un matrimonio o dos personas que mejor no coincidan."))}</p></div>`);
        $(".pj-con", g).onchange = (e) => { x.pareja = /** @type {ControlFormulario} */ e.target.value; guardar(); };
        const no = $(".pj-no", g);
        for (const n of x.no_con || []) {
            const b = el(`<button class="pildora activa">${esc(n)} ✕</button>`);
            b.onclick = () => { x.no_con = (x.no_con || []).filter((y) => y !== n); guardar(); pintar(); };
            no.appendChild(b);
        }
        if (!(x.no_con || []).length)
            no.appendChild(el(`<span class="suave peq">${esc(t("Nadie"))}</span>`));
        $(".pj-anadir", g).onchange = (e) => { const v = /** @type {ControlFormulario} */ e.target.value; if (v && !(x.no_con || []).includes(v)) {
            x.no_con = [...(x.no_con || []), v];
            guardar();
            pintar();
        } };
        return g;
    };
    // 1.0.77: lecciones del folleto que ha trabajado como estudiante (las apunta el consejero)
    const bloqueLecciones = () => {
        const ls = (x.lecciones || []).slice().sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
        const g = el(`<div class="lecciones" style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(t("Lecciones como estudiante"))}</div>
      <div class="lc-lista"></div><button class="btn peq lc-mas">${ico("mas1")}<span>${esc(t("Apuntar lección"))}</span></button></div>`);
        const lista = $(".lc-lista", g);
        if (!ls.length)
            lista.appendChild(el(`<p class="suave peq" style="margin:0 0 6px">${esc(t("Aún no hay lecciones apuntadas."))}</p>`));
        for (const l of ls.slice(0, 6))
            lista.appendChild(el(`<div class="bus-fila"><span class="suave">${esc(L.fechaCorta(l.fecha, idiomaActual()))}</span><span><b>${esc(t("Lección {n}", { n: l.leccion }))}</b>${l.nota ? " · " + esc(l.nota) : ""}</span></div>`));
        $(".lc-mas", g).onclick = () => apuntarLeccion(x, () => pintar());
        return g;
    };
    // 1.0.88 etiquetas: al leer la Guía, las partes que hablan de hijos, jóvenes… se dan a quien las tenga
    const bloqueEtiquetas = () => {
        const g = el(`<div class="etiquetas-bloque" style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(t("Etiquetas"))}</div><div class="pildoras"></div>
      <p class="suave peq" style="margin:6px 0 0">${esc(t("Si una parte de la Guía habla de hijos, de jóvenes o de personas mayores, al rellenar se la doy primero a quien tenga esa etiqueta."))}</p></div>`);
        for (const [k] of L.ETIQUETAS) {
            const si = L.etiquetas(x).includes(k);
            const b = el(`<button class="pildora ${si ? "activa" : ""}" data-etq="${k}">${si ? "✓ " : ""}${esc(t(L.etiquetaTxt(x, k)))}</button>`);
            b.onclick = () => { x.etiquetas = si ? L.etiquetas(x).filter((y) => y !== k) : [...L.etiquetas(x), k]; guardar(); pintar(); };
            $(".pildoras", g).appendChild(b);
        }
        return g;
    };
    // 1.0.138 con quién está casado (vale para las dos fichas) y si salen juntos en la predicación
    const bloqueConyuge = () => {
        const lista = S.datos.hermanos.lista, c = L.conyuge(lista, x);
        const otros = lista.filter((y) => y !== x && (y === c || ((!x.sexo || !y.sexo || y.sexo !== x.sexo) && !y.situacion && !L.conyuge(lista, y)))).sort((a, b) => a.nombre.localeCompare(b.nombre));
        const g = el(`<div class="h-conyuge" style="margin-bottom:12px"><label class="campo"><span style="font-weight:600;font-size:inherit;color:inherit">${esc(x.sexo === "M" ? t("Casada con") : t("Casado con"))}</span>
      <select class="cy-con"><option value="">${esc(t("Nadie (o no lo pongo)"))}</option>${otros.map((y) => `<option value="${esc(y.nombre)}" ${y === c ? "selected" : ""}>${esc(y.nombre)}</option>`).join("")}</select></label>
      ${c ? `<label class="check" style="margin-top:8px"><input type="checkbox" class="cy-juntos" ${L.vanJuntos(lista, x) ? "checked" : ""}> ${esc(t("Que salgan juntos en la predicación"))}</label>` : ""}
      <p class="suave peq" style="margin:6px 0 0">${esc(c ? t("Queda puesto también en la ficha de {n}.", { n: c.nombre }) : t("Al ponerlo aquí, queda puesto también en la otra ficha."))}</p></div>`);
        $(".cy-con", g).onchange = (e) => {
            const b = lista.find((y) => y.nombre === e.target.value) || null;
            const antes = structuredClone(lista.filter((y) => [x, c, b].includes(y)));
            L.casar(lista, x, b);
            guardar();
            pintar();
            toast(b ? t("{a} y {b} constan como matrimonio.", { a: x.nombre, b: b.nombre }) : t("Ya no constan como matrimonio."), { accion: { texto: t("Deshacer"), fn: () => {
                        for (const v of antes) {
                            const y = S.datos.hermanos.lista.find((z) => z.nombre === v.nombre);
                            if (!y)
                                continue;
                            for (const k of ["conyuge", "juntos_ppoc", "etiquetas"])
                                if (v[k] === undefined)
                                    delete y[k];
                                else
                                    y[k] = v[k];
                        }
                        S.guardar("hermanos");
                        if (cuerpo.isConnected)
                            pintar();
                        else
                            refrescar();
                    } } });
        };
        if (c)
            $(".cy-juntos", g).onchange = (e) => { L.ponerJuntos(lista, x, e.target.checked); guardar(); };
        return g;
    };
    // 1.0.101 Predicación pública: qué días quiere salir a los carritos y si puede llevar la salida
    const bloquePpoc = () => {
        const P = PP.normalizar(S.datos.cfg.ppoc);
        const fr = [...new Set(P.turnos.map((tu) => PP.claveTurno(tu.dia, tu.ini)))].sort();
        const frEnc = [...new Set([...fr, ...P.salidasCongregacion.filter((salida) => salida.hora && salida.lugar?.trim()).map((salida) => PP.claveTurno(salida.dia, salida.hora))])].sort();
        const g = el(`<div class="h-ppoc" style="margin:14px 0 12px"><div style="font-weight:600;margin-bottom:6px">${esc(t("Predicación pública"))}</div><div class="pildoras"></div>
      <p class="suave peq" style="margin:6px 0 0">${esc(fr.length ? t("Los días que quiere salir a los carritos. Atril lo pone esos días, sin repetir.") : t("Cuando pongas los turnos en Predicación pública, aquí marcas qué días quiere salir."))}</p></div>`);
        const pil = $(".pildoras", g);
        const dias = idiomaActual() === "va" ? PP.DIAS_CORTOS_VA : PP.DIAS_CORTOS;
        for (const k of fr) {
            const si = PP.disponibilidad(x).includes(k);
            const b = el(`<button class="pildora ${si ? "activa" : ""}">${si ? "✓ " : ""}${esc(dias[Number(k[0])] + " " + (k[1] === "m" ? t("mañana") : t("tarde")))}</button>`);
            b.onclick = () => { if (x.sexo === "H" && !Array.isArray(x.ppoc_dias_enc))
                x.ppoc_dias_enc = [...PP.diasEncargado(x, frEnc)]; x.ppoc = si ? PP.disponibilidad(x).filter((y) => y !== k) : [...PP.disponibilidad(x), k].sort(); guardar(); pintar(); };
            pil.appendChild(b);
        }
        return g;
    };
    const nombrado = () => x.sexo === "H" && ["anciano", "siervo"].includes(x.privilegio || "");
    /** Un interruptor con su nombre. */
    const interruptor = (clave, txt, si, fn) => {
        const c = el(`<label class="fi-sw" data-k="${clave}"><span>${esc(txt)}</span><input type="checkbox" role="switch" ${si ? "checked" : ""}></label>`);
        $("input", c).onchange = (e) => { fn(e.target.checked); guardar(); };
        return c;
    };
    const roles = (rs) => rs.filter((rol) => L.permitido(x, rol)).map((rol) => [rol, L.rolTxt(rol, idiomaActual()), () => L.marcado(x, rol), (v) => L.ponerRol(x, rol, v)]);
    const puestos = (ps) => ps.filter((pu) => L.puedeSerPuesto(x, pu)).map((pu) => [pu, L.puestoTxt(pu, idiomaActual(), true), () => L.puedePuesto(x, pu), (v) => L.ponerPuesto(x, pu, v)]);
    /** Lo que se puede marcar en cada sección (solo lo que le corresponde por su privilegio). */
    const interruptores = (k) => {
        if (k === "entre")
            return roles(L.ROLES_REUNION);
        if (k === "estudiante")
            return roles(L.ROLES_ESTUDIANTE);
        if (k === "servicios")
            return puestos(L.CAPACIDADES.filter((pu) => pu !== "atalaya"));
        if (k === "finde" && x.sexo === "H")
            return [
                ...(nombrado() ? [["presidente_finde", t("Presidente"), () => L.puedePresidir(x, "finde"), (v) => L.ponerPuesto(x, "presidente_finde", v)]] : []),
                ...puestos(["atalaya"])
            ];
        return [];
    };
    const seccionesVisibles = () => SECCIONES.filter(([k]) => !(x.sexo === "M" && (k === "entre" || k === "finde")));
    function pintarIndice() {
        // se cambia lo que hay, sin volver a crear los botones: si no, al salir de una casilla escrita se perdería el toque
        const nav = $(".fi-indice", cuerpo), visibles = seccionesVisibles();
        if ($$(".fi-it", nav).map((b) => b.dataset.p).join() !== visibles.map(([k]) => k).join()) {
            nav.innerHTML = "";
            let grupo = "";
            for (const [k, icono, color, tit, gr] of visibles) {
                if (gr !== grupo) {
                    grupo = gr;
                    nav.appendChild(el(`<div class="fi-g">${esc(t(gr))}</div>`));
                }
                const b = el(`<button type="button" class="fi-it" data-p="${k}"><span class="fi-ico" style="--c:${color}">${ico(icono)}</span><span class="fi-n">${esc(t(tit))}</span><span class="fi-cuenta"></span><span class="fi-flecha">${ico("der")}</span></button>`);
                b.onclick = () => verSeccion(k);
                nav.appendChild(b);
            }
        }
        for (const [k] of visibles) {
            const it = interruptores(k);
            const n = k === "ppoc" ? PP.disponibilidad(x).length : it.filter(([, , si]) => si()).length + (k === "finde" && nombrado() && x.discursos ? 1 : 0);
            const de = k === "finde" && nombrado() ? it.length + 1 : it.length;
            const cuenta = k === "ppoc" ? (n ? (n === 1 ? t("1 día") : t("{n} días", { n })) : "") : de ? t("{n} de {m}", { n, m: de }) : "";
            const b = $(`[data-p=${k}]`, nav);
            b.classList.toggle("activa", k === pest);
            if (k === pest)
                b.setAttribute("aria-current", "true");
            else
                b.removeAttribute("aria-current");
            $(".fi-cuenta", b).textContent = cuenta;
        }
        const cab = $(".fi-cab", cuerpo);
        if (!cab)
            return;
        const priv = L.grupo({ ...x, situacion: "", activo: true });
        const nG = PP.grupos(S.datos.cfg).n ? PP.grupoDe(x) : 0;
        const est = estadoTxt(x);
        if (!cab.children.length) {
            cab.innerHTML = `<span class="h-ava"></span><span class="fi-quien"><b></b><span class="suave peq"></span></span><button type="button" class="fi-estado"></button>`;
            $(".fi-estado", cab).onclick = () => verSeccion(x.situacion ? "quien" : "cuando");
        }
        $(".h-ava", cab).style.setProperty("--c", colorDe(x));
        $(".h-ava", cab).textContent = iniciales(x.nombre);
        $("b", cab).textContent = x.nombre;
        $(".fi-quien span", cab).textContent = [t(PRIV_FICHA[L.GRUPOS.indexOf(priv)] || priv), nG ? t("Grupo {n}", { n: nG }) : ""].filter(Boolean).join(" · ");
        $(".fi-estado", cab).textContent = est || t("Disponible");
        $(".fi-estado", cab).classList.toggle("ojo", !!est);
    }
    function verSeccion(k, entrar = true) {
        pest = k;
        dentro = entrar;
        if (!nuevo && entrar)
            estado.seccion = k;
        pintar();
        const caja = cuerpo.closest(".cuerpo");
        if (caja)
            caja.scrollTop = 0;
    }
    $(".fi-volver", cuerpo).onclick = () => { verSeccion(pest, false); $(".fi-it.activa", cuerpo)?.focus({ preventScroll: true }); };
    const pintar = () => {
        if (!seccionesVisibles().some(([k]) => k === pest))
            pest = "quien";
        cuerpo.classList.toggle("dentro", dentro);
        pintarIndice();
        $(".fi-tit", cuerpo).textContent = t(SECCIONES.find(([k]) => k === pest)[3]);
        zona.innerHTML = "";
        const mujer = x.sexo === "M";
        const lista = interruptores(pest);
        if (lista.length) {
            const c = el(`<div class="fi-lista"></div>`);
            for (const [k, txt, si, fn] of lista)
                c.appendChild(interruptor(k, txt, si(), fn));
            zona.appendChild(c);
        }
        const no = pest === "entre" ? L.ROLES_REUNION : pest === "estudiante" ? L.ROLES_ESTUDIANTE : [];
        const fuera = no.filter((rol) => !L.permitido(x, rol)).map((rol) => L.rolTxt(rol, idiomaActual()));
        if (!x.privilegio && ["entre", "finde", "servicios"].includes(pest))
            zona.appendChild(el(`<p class="suave peq">${esc(t("Elige su privilegio en «Quién es» para ver todo lo que puede hacer."))}</p>`));
        else if (fuera.length)
            zona.appendChild(el(`<p class="suave peq fi-no">${esc(t("Por su privilegio no le corresponde: {l}.", { l: fuera.join(", ") }))}</p>`));
        if (pest === "quien") {
            zona.appendChild(grupoPildoras(t("Es"), [["H", t("Hermano")], ["M", t("Hermana")]], x.sexo, (v) => {
                x.sexo = v;
                if (v === "M" && ["anciano", "siervo"].includes(x.privilegio))
                    L.cambiarPrivilegio(x, "bautizado");
            }));
            zona.appendChild(grupoPildoras(t("Privilegio"), [...(mujer ? [] : [["anciano", t("Anciano")], ["siervo", t("Siervo ministerial")]]),
                ["bautizado", mujer ? t("Bautizada") : t("Bautizado")], ["no_bautizado", mujer ? t("No bautizada") : t("No bautizado")],
                ["estudiante", t("Estudiante de la Biblia")]], x.privilegio, (v) => L.cambiarPrivilegio(x, v)));
            const nG = PP.grupos(S.datos.cfg).n;
            if (nG)
                zona.appendChild(grupoPildoras(t("Grupo"), [[0, t("Sin grupo")], ...Array.from({ length: nG }, (_, i) => [i + 1, String(i + 1)])], PP.grupoDe(x), (v) => { x.grupo_campo = v || ""; }));
            if (!nuevo)
                zona.appendChild(bloqueConyuge());
            zona.appendChild(bloqueEtiquetas());
            zona.appendChild(grupoPildoras(t("Situación"), [["", t("En la congregación")], ["se_fue", t("Se ha ido")],
                ["censurado", t("Censurado")], ["sacado", t("Sacado")]], x.situacion || "", (v) => { x.situacion = v; }));
            if (!nuevo) {
                const b = el(`<button class="btn enlace peligro peq" data-a="borrar-hermano">${esc(t("Eliminar de la lista"))}</button>`);
                b.onclick = async () => {
                    if (!(await confirmar(t("Eliminar hermano"), t("¿Eliminar a {n} de la lista? Podrás recuperarlo en la papelera de este dispositivo durante 30 días. Las asignaciones ya guardadas conservarán su nombre.", { n: x.nombre }), { si: t("Eliminar"), peligro: true })))
                        return;
                    const anteriores = new Set(S.papelera().map((elemento) => elemento.id));
                    S.aPapelera("hermano", x.nombre, x);
                    if (!S.papelera().some((elemento) => !anteriores.has(elemento.id) && elemento.tipo === "hermano")) {
                        mensaje(t("Eliminar hermano"), t("No se ha podido guardar en la papelera. No se ha eliminado a nadie."));
                        return;
                    }
                    L.casar(S.datos.hermanos.lista, x, null); // la papelera guarda con quién estaba, por si se recupera
                    S.datos.hermanos.lista = S.datos.hermanos.lista.filter((y) => y !== x);
                    S.guardar("hermanos");
                    d.cerrar();
                    refrescar();
                };
                zona.appendChild(b);
            }
        }
        else if (pest === "cuando") {
            zona.appendChild(grupoPildoras(t("Asignaciones"), [["si", t("Disponible")], ["no", t("De momento no")]], x.activo === false ? "no" : "si", (v) => { x.activo = v === "si"; }));
            if (x.activo !== false) {
                zona.appendChild(bloqueFuera());
                zona.appendChild(bloqueDisponible());
            }
        }
        else if (pest === "finde") {
            // 1.0.92 discursos públicos (ancianos y siervos): solo en la congregación o también fuera
            if (nombrado()) {
                const gd = grupoPildoras(t("Discursos públicos"), [["", t("No da discursos")], ["dentro", t("En la congregación")], ["fuera", t("También fuera")]], x.discursos || "", (v) => { x.discursos = v; });
                gd.classList.add("h-discursos");
                gd.appendChild(el(`<p class="suave peq" style="margin:6px 0 0">${esc(t("Sale en Discursos › Oradores. Allí apuntas sus bosquejos."))}</p>`));
                zona.appendChild(gd);
            }
        }
        else if (pest === "estudiante") {
            $(".fi-lista", zona)?.appendChild(interruptor("solo_ayudante", t("Solo de ayudante"), !!x.solo_ayudante, (v) => { x.solo_ayudante = v; }));
            zona.appendChild(grupoPildoras(t("Sala"), [["no", t("Ambas salas")], ["si", t("Solo sala auxiliar")]], x.solo_auxiliar ? "si" : "no", (v) => { x.solo_auxiliar = v === "si"; }));
            if (!nuevo) {
                zona.appendChild(bloqueParejas());
                zona.appendChild(bloqueLecciones());
                const hist = S.datos.historial.filter((y) => [y.estudiante, y.ayudante].some((n) => L.clave(n || "") === L.clave(x.nombre)))
                    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, 5);
                zona.appendChild(el(`<div class="suave peq" style="margin:6px 0 10px">${hist.length ? esc(t("Últimas asignaciones de estudiante")) + "<br>" +
                    hist.map((y) => esc(`${L.fechaCorta(y.fecha, idiomaActual())} · ${y.intervencion || ""}`)).join("<br>") : esc(t("Sin asignaciones de estudiante registradas."))}</div>`));
            }
        }
        else if (pest === "ppoc")
            zona.appendChild(bloquePpoc());
        else if (pest === "contacto") {
            const campo = (k, etq, tipo = "text", ayuda = "") => {
                const c = el(`<label class="campo" style="margin-bottom:10px"><span>${esc(etq)}</span><input type="${tipo}" value="${esc(x[k] || "")}">${ayuda ? `<span class="peq">${esc(ayuda)}</span>` : ""}</label>`);
                $("input", c).onchange = (e) => {
                    const v = /** @type {ControlFormulario} */ e.target.value.trim();
                    if (k === "nombre" && !nuevo) {
                        if (!v) { /** @type {ControlFormulario} */
                            e.target.value = x.nombre;
                            return;
                        }
                        const otro = L.buscarHermano(S.datos.hermanos, v);
                        if (otro && otro !== x) {
                            toast(t("Ya existe «{n}».", { n: otro.nombre })); /** @type {ControlFormulario} */
                            e.target.value = x.nombre;
                            return;
                        }
                        renombrar(x, v);
                    }
                    else
                        x[k] = v;
                    guardar();
                };
                return c;
            };
            if (!nuevo)
                zona.appendChild(campo("nombre", t("Nombre")));
            zona.appendChild(campo("telefono", t("Teléfono (para WhatsApp)"), "tel", t("Por ejemplo 664 12 34 56")));
            const sinApp = el(`<label class="check" style="margin-bottom:10px"><input type="checkbox" ${x.sin_app ? "checked" : ""}> ${esc(t("No tiene la app de territorios: mandarle el mapa por WhatsApp"))}</label>`);
            $("input", sinApp).onchange = (e) => { x.sin_app = /** @type {HTMLInputElement} */ e.target.checked; guardar(); };
            zona.appendChild(sinApp);
            zona.appendChild(campo("notas", t("Notas")));
        }
    };
    pintar();
    const pie = nuevo ? [{ texto: t("Cancelar") }, { texto: t("Añadir a la lista"), clase: "acento", accion: (dd) => {
                const n = L.capitalizar(/** @type {ControlFormulario} */ $(".nombre", cuerpo).value.trim());
                if (!n) {
                    toast(t("Escribe el nombre."));
                    return;
                }
                if (L.buscarHermano(S.datos.hermanos, n)) {
                    toast(t("Ya existe «{n}».", { n }));
                    return;
                }
                x.nombre = n;
                S.datos.hermanos.lista.push(x);
                S.guardar("hermanos");
                dd.cerrar();
                refrescar();
                toast(t("{n} añadido.", { n }));
            } }] : [{ texto: t("Listo"), clase: "acento" }];
    const d = dialogo({ titulo: nuevo ? t("Nuevo hermano") : t("Ficha"), clase: nuevo ? "dlg-ficha" : "dlg-ficha sin-foco", cuerpo, pie, alCerrar: () => { if (!nuevo)
            refrescar(); } });
}
function renombrar(h, nuevo) {
    const viejo = h.nombre, casado = L.conyuge(S.datos.hermanos.lista, h);
    if (casado)
        casado.conyuge = nuevo;
    if (L.clave(viejo) !== L.clave(nuevo))
        S.datos.hermanos.correcciones[viejo] = nuevo;
    h.nombre = nuevo;
    for (const p of S.todosLosProgramas())
        for (const s of p.semanas)
            for (const [dic, k] of L.huecos(s, true))
                if (dic[k] === viejo)
                    dic[k] = nuevo;
    for (const x of S.datos.historial)
        for (const k of ["estudiante", "ayudante"])
            if (x[k] === viejo)
                x[k] = nuevo;
    renombrarFinde(S.datos.cfg, viejo, nuevo);
    S.guardar("programas", "historial", "hermanos", "cfg");
}
// ---------------------------------------------------------------- añadir varios (pegando una lista)
function anadirVarios() {
    const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 8px">${esc(t("Pega los nombres, uno por línea (sirve copiar la lista de la congregación). Luego elige qué son todos."))}</p>
    <textarea style="min-height:160px" placeholder="${esc(t("Ana López\nDaniel Ruiz\n…"))}"></textarea>
    <div class="rejilla" style="margin-top:10px">
      <label class="campo"><span>${esc(t("Son"))}</span><select class="sexo"><option value="H">${esc(t("Hermanos"))}</option><option value="M">${esc(t("Hermanas"))}</option></select></label>
      <label class="campo"><span>${esc(t("Privilegio"))}</span><select class="priv">
        <option value="anciano">${esc(t("Ancianos"))}</option><option value="siervo">${esc(t("Siervos ministeriales"))}</option>
        <option value="bautizado" selected>${esc(t("Publicadores bautizados"))}</option><option value="no_bautizado">${esc(t("Publicadores no bautizados"))}</option>
        <option value="estudiante">${esc(t("Estudiantes de la Biblia"))}</option></select></label></div></div>`);
    dialogo({ titulo: t("Añadir varios"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Añadir"), clase: "acento", accion: (d) => {
                    const sexo = $(".sexo", cuerpo).value, priv = $(".priv", cuerpo).value;
                    if (sexo === "M" && ["anciano", "siervo"].includes(priv)) {
                        toast(t("Las hermanas no pueden ser ancianos ni siervos."));
                        return;
                    }
                    let nuevos = 0, act = 0;
                    for (let linea of $("textarea", cuerpo).value.split("\n")) {
                        linea = linea.replace(/^\s*\d+[.)-]?\s*/, "").replace(/\s+/g, " ").trim();
                        if (!linea || /\d{6,}/.test(linea))
                            continue;
                        const m = linea.match(/^([^,]+),\s*(.+)$/); // «APELLIDOS, Nombre»
                        if (m)
                            linea = `${m[2]} ${m[1]}`;
                        const n = L.capitalizar(linea.split(" ").map((w) => (w === w.toUpperCase() && w.length > 1 ? w[0] + w.slice(1).toLowerCase() : w)).join(" "));
                        let h = L.buscarHermano(S.datos.hermanos, n);
                        if (h)
                            act++;
                        else {
                            h = L.nuevoHermano(n, { sexo });
                            S.datos.hermanos.lista.push(h);
                            nuevos++;
                        }
                        h.sexo = sexo;
                        h.situacion = "";
                        L.cambiarPrivilegio(h, priv);
                        if (sexo === "H") {
                            h.lectura = true;
                            h.discurso = true;
                        }
                    }
                    S.guardar("hermanos");
                    d.cerrar();
                    refrescar();
                    toast(t("{a} añadidos y {b} actualizados.", { a: nuevos, b: act }));
                } }] });
}
// ---------------------------------------------------------------- 1.0.98 añadir hermanos desde un archivo
const PRIVS = [["anciano", "Anciano"], ["siervo", "Siervo ministerial"], ["bautizado", "Bautizado"], ["no_bautizado", "No bautizado"], ["estudiante", "Estudiante de la Biblia"], ["", "Sin clasificar"]];
async function hermanosDeArchivo() {
    const a = await elegirArchivo(ACEPTA);
    if (!a)
        return;
    const fin = cargando(t("Leyendo el archivo…"));
    let lista = [];
    try {
        const l = await leerLista(a, null);
        for (const h of l.hojas)
            lista.push(...T.hermanosDeTabla(h));
        if (!lista.length && l.texto.trim())
            lista = T.hermanosDeTexto(l.texto);
    }
    catch (e) {
        fin();
        console.warn(e);
        mensaje(t("No he podido leer el archivo"), e.motivo === "xls" ? t("Es un Excel antiguo (.xls). Ábrelo y guárdalo como «Libro de Excel (.xlsx)» y prueba otra vez.")
            : e.motivo === "doc" ? t("Es un Word antiguo (.doc). Ábrelo y guárdalo como «Documento de Word (.docx)» y prueba otra vez.")
                : t("Prueba con otro archivo (Excel, CSV, Word o PDF) o pega los nombres."));
        return;
    }
    fin();
    // los repetidos entre hojas, una sola vez
    const vistos = new Set();
    lista = lista.filter((h) => { const k = L.clave(h.nombre); if (vistos.has(k))
        return false; vistos.add(k); return true; });
    if (!lista.length) {
        mensaje(t("No he encontrado nombres"), t("Necesito una línea (o una fila) por hermano. Prueba a pegar los nombres con «Pegar una lista»."));
        return;
    }
    revisarHermanos(lista);
}
/** Antes de guardar: quién sale, si es hermano o hermana y su privilegio. Los que ya están, desmarcados. */
function revisarHermanos(lista) {
    const filas = lista.map((x) => {
        const ya = L.buscarHermano(S.datos.hermanos, x.nombre);
        const sexo = x.sexo || (ya && ya.sexo) || T.sexoPorNombre(x.nombre) || "H";
        let priv = x.privilegio || (ya ? ya.privilegio || "" : "bautizado");
        if (sexo === "M" && ["anciano", "siervo"].includes(priv))
            priv = "bautizado";
        return { ...x, ya, sexo, priv, adivinado: !x.sexo };
    });
    const nuevos = filas.filter((f) => !f.ya).length;
    const cuerpo = el(`<div class="disc-ver imp-h">
    <p style="margin-top:0">${esc(t("He encontrado {n} personas ({m} nuevas). Revisa si es hermano o hermana y su privilegio, y quita a quien sobre.", { n: filas.length, m: nuevos }))}</p>
    <div class="imp-todos"><span class="suave peq">${esc(t("Poner a todos los marcados:"))}</span>
      <select data-c="todos-priv"><option value="">${esc(t("Privilegio…"))}</option>${PRIVS.map(([v, x]) => `<option value="${v || "-"}">${esc(t(x))}</option>`).join("")}</select></div>
    <div class="disc-rev imp-lista"></div>
    <p class="suave peq">${esc(t("«¿?» quiere decir que lo he supuesto por el nombre: compruébalo. Los que ya están en Hermanos salen desmarcados; si los marcas, se les cambia lo que elijas aquí."))}</p></div>`);
    const z = $(".imp-lista", cuerpo);
    filas.forEach((f, i) => {
        const fila = el(`<div class="imp-fila${f.ya ? " imp-ya" : ""}">
      <input type="checkbox" ${f.ya ? "" : "checked"} data-i="${i}" aria-label="${esc(t("Añadir"))}">
      <div class="imp-nom"><input type="text" value="${esc(f.nombre)}" data-nom="${i}" aria-label="${esc(t("Nombre"))}">${f.ya ? `<span class="suave peq">${esc(t("Ya está en Hermanos"))}</span>` : ""}${f.telefono ? `<span class="suave peq">${esc(f.telefono)}</span>` : ""}</div>
      <select data-sexo="${i}" aria-label="${esc(t("Hermano o hermana"))}"><option value="H">${esc(t("Hermano"))}${f.adivinado && f.sexo === "H" ? " ¿?" : ""}</option><option value="M">${esc(t("Hermana"))}${f.adivinado && f.sexo === "M" ? " ¿?" : ""}</option></select>
      <select data-priv="${i}" aria-label="${esc(t("Privilegio"))}">${PRIVS.map(([v, x]) => `<option value="${v}">${esc(t(x))}</option>`).join("")}</select></div>`);
        /** @type {ControlFormulario} */ $(`[data-sexo="${i}"]`, fila).value = f.sexo;
        /** @type {ControlFormulario} */ $(`[data-priv="${i}"]`, fila).value = f.priv;
        // una hermana no puede ser anciano ni siervo
        const ajusta = () => {
            const m = /** @type {ControlFormulario} */ $(`[data-sexo="${i}"]`, fila).value === "M";
            $$(`[data-priv="${i}"] option`, fila).forEach((o) => { o.disabled = m && ["anciano", "siervo"].includes(o.value); });
            if (m && ["anciano", "siervo"].includes(/** @type {ControlFormulario} */ $(`[data-priv="${i}"]`, fila).value)) /** @type {ControlFormulario} */
                $(`[data-priv="${i}"]`, fila).value = "bautizado";
        };
        $(`[data-sexo="${i}"]`, fila).onchange = ajusta;
        ajusta();
        z.appendChild(fila);
    });
    $("[data-c=todos-priv]", cuerpo).onchange = (e) => {
        const v = /** @type {ControlFormulario} */ e.target.value === "-" ? "" : /** @type {ControlFormulario} */ e.target.value;
        if (!e.target.value)
            return;
        $$("[data-i]", cuerpo).filter((c) => /** @type {HTMLInputElement} */ c.checked).forEach((c) => {
            const i = c.dataset.i;
            if (["anciano", "siervo"].includes(v)) /** @type {ControlFormulario} */
                $(`[data-sexo="${i}"]`, cuerpo).value = "H";
            /** @type {ControlFormulario} */ $(`[data-priv="${i}"]`, cuerpo).value = v;
            $(`[data-sexo="${i}"]`, cuerpo).onchange?.(new Event("change"));
        });
        /** @type {ControlFormulario} */ e.target.value = "";
    };
    dialogo({ titulo: t("Añadir desde un archivo"), cuerpo, ancho: true, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const antes = JSON.stringify(S.datos.hermanos.lista);
                    let n = 0, m = 0;
                    for (const c of $$("[data-i]", cuerpo).filter((x) => /** @type {HTMLInputElement} */ x.checked)) {
                        const i = c.dataset.i, f = filas[i];
                        const nombre = L.capitalizar(/** @type {ControlFormulario} */ $(`[data-nom="${i}"]`, cuerpo).value);
                        if (!nombre)
                            continue;
                        const sexo = $(`[data-sexo="${i}"]`, cuerpo).value, priv = $(`[data-priv="${i}"]`, cuerpo).value;
                        let h = L.buscarHermano(S.datos.hermanos, nombre);
                        if (h)
                            m++;
                        else {
                            h = L.nuevoHermano(nombre, { sexo });
                            S.datos.hermanos.lista.push(h);
                            n++;
                        }
                        h.sexo = sexo;
                        h.situacion = "";
                        if ((h.privilegio || "") !== priv)
                            L.cambiarPrivilegio(h, priv);
                        if (sexo === "H" && !f.ya) {
                            h.lectura = true;
                            h.discurso = true;
                        }
                        if (f.telefono && !h.telefono)
                            h.telefono = f.telefono;
                    }
                    S.guardar("hermanos");
                    d.cerrar();
                    refrescar();
                    toast(t("{a} añadidos y {b} actualizados.", { a: n, b: m }), { ms: 9000, accion: { texto: t("Deshacer"), fn: () => {
                                S.datos.hermanos.lista = JSON.parse(antes);
                                S.guardar("hermanos");
                                refrescar();
                            } } });
                } }] });
}
// ---------------------------------------------------------------- varios a la vez
function barraSeleccion(repintar) {
    const hs = [...estado.sel];
    const visibles = filtrados();
    const b = el(`<div class="barra-sel">
    <div class="cuenta"><b>${hs.length}</b> ${esc(t("seleccionados"))}
      <button class="btn enlace peq" data-a="todos">${esc(visibles.every((h) => estado.sel.has(h)) && visibles.length ? t("Quitar todos") : t("Elegir todos"))}</button></div>
    <div class="acciones">
      <button class="btn peq acento" data-a="puede" ${hs.length ? "" : "disabled"}>${esc(t("Qué pueden hacer"))}</button>
      <button class="btn peq" data-a="priv" ${hs.length ? "" : "disabled"}>${esc(t("Privilegio"))}</button>
      <button class="btn peq" data-a="etq" ${hs.length ? "" : "disabled"}>${esc(t("Etiquetas"))}</button>
      <button class="btn peq" data-a="mas" ${hs.length ? "" : "disabled"}>${esc(t("Más cambios"))}</button>
      <button class="btn peq peligro" data-a="borrar" ${hs.length ? "" : "disabled"}>${ico("papelera")}<span>${esc(t("Borrar"))}</span></button>
    </div></div>`);
    $("[data-a=todos]", b).onclick = () => {
        const todos = visibles.every((h) => estado.sel.has(h));
        visibles.forEach((h) => (todos ? estado.sel.delete(h) : estado.sel.add(h)));
        repintar();
    };
    $("[data-a=priv]", b).onclick = () => cambiarVarios(hs, "priv", repintar);
    $("[data-a=puede]", b).onclick = () => quePuedenHacer(hs);
    $("[data-a=mas]", b).onclick = () => cambiarVarios(hs, "mas", repintar);
    $("[data-a=etq]", b).onclick = async () => {
        const v = await menuOpciones(t("Etiquetas"), L.ETIQUETAS.map(([k, , , pl]) => {
            const todos = hs.every((h) => L.etiquetas(h).includes(k));
            return { valor: k, icono: todos ? "papelera" : "mas1", color: todos ? "#8b2824" : "#2c7a4b", titulo: todos ? t("Quitar «{e}»", { e: t(pl) }) : t("Poner «{e}»", { e: t(pl) }), texto: "" };
        }));
        if (!v)
            return;
        const quitar = hs.every((h) => L.etiquetas(h).includes(v));
        for (const h of hs)
            h.etiquetas = quitar ? L.etiquetas(h).filter((y) => y !== v) : [...new Set([...L.etiquetas(h), v])];
        S.guardar("hermanos");
        estado.sel.clear();
        estado.eligiendo = false;
        refrescar();
        toast(quitar ? t("Etiqueta quitada a {n}.", { n: hs.length }) : t("Etiqueta puesta a {n}.", { n: hs.length }));
    };
    $("[data-a=borrar]", b).onclick = async () => {
        const nombres = hs.slice(0, 6).map((h) => h.nombre).join(", ") + (hs.length > 6 ? "…" : "");
        if (!(await confirmar(t("Borrar"), t("¿Borrar a {n} hermanos de la lista?\n{l}\n\nSi se han ido de la congregación, mejor márcalos en «Más cambios › Situación».", { n: hs.length, l: nombres }), { si: t("Borrar"), peligro: true })))
            return;
        for (const h of hs)
            S.aPapelera("hermano", h.nombre, h);
        for (const h of hs)
            L.casar(S.datos.hermanos.lista, h, null);
        S.datos.hermanos.lista = S.datos.hermanos.lista.filter((h) => !estado.sel.has(h));
        S.guardar("hermanos");
        estado.sel.clear();
        estado.eligiendo = false;
        refrescar();
        toast(t("Borrados {n} hermanos.", { n: hs.length }));
    };
    return b;
}
function cambiarVarios(hs, que, repintar) {
    const cuerpo = el(`<div></div>`);
    const aplicar = (fn, texto) => {
        let saltados = 0;
        for (const h of hs)
            if (fn(h) === false)
                saltados++;
        S.guardar("hermanos");
        d.cerrar();
        estado.sel.clear();
        estado.eligiendo = false;
        refrescar();
        toast(texto + (saltados ? " " + t("({n} hermanas no pueden ser ancianos ni siervos.)", { n: saltados }) : ""));
    };
    const grupo = (titulo, opciones) => {
        const g = el(`<div style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(titulo)}</div><div class="pildoras"></div></div>`);
        for (const [txt, fn] of opciones) {
            const b = el(`<button class="pildora">${esc(txt)}</button>`);
            b.onclick = () => aplicar(fn, t("Cambiados {n} hermanos.", { n: hs.length }));
            $(".pildoras", g).appendChild(b);
        }
        cuerpo.appendChild(g);
    };
    const priv = (p) => (h) => {
        if (["anciano", "siervo"].includes(p) && h.sexo !== "H")
            return false;
        L.cambiarPrivilegio(h, p);
    };
    if (que === "priv") {
        grupo(t("Privilegio"), [[t("Ancianos"), priv("anciano")], [t("Siervos ministeriales"), priv("siervo")],
            [t("Publicadores bautizados"), priv("bautizado")], [t("Publicadores no bautizados"), priv("no_bautizado")],
            [t("Estudiantes de la Biblia"), priv("estudiante")]]);
    }
    else {
        grupo(t("Son"), [[t("Hermanos"), (h) => { h.sexo = "H"; }], [t("Hermanas"), (h) => {
                    h.sexo = "M";
                    if (["anciano", "siervo"].includes(h.privilegio))
                        L.cambiarPrivilegio(h, "bautizado");
                }]]);
        grupo(t("Asignaciones"), [[t("Disponible"), (h) => { h.activo = true; }], [t("De momento no"), (h) => { h.activo = false; }]]);
        grupo(t("Sala"), [[t("Ambas salas"), (h) => { h.solo_auxiliar = false; }], [t("Solo sala auxiliar"), (h) => { h.solo_auxiliar = true; }]]);
        grupo(t("Situación"), [[t("En la congregación"), (h) => { h.situacion = ""; }], [t("Se ha ido"), (h) => { h.situacion = "se_fue"; }],
            [t("Censurado"), (h) => { h.situacion = "censurado"; }], [t("Sacado"), (h) => { h.situacion = "sacado"; }]]);
    }
    const d = dialogo({ titulo: t("{n} seleccionados", { n: hs.length }), cuerpo });
}
// ---------------------------------------------------------------- qué pueden hacer varios a la vez
function quePuedenHacer(hs) {
    const id = idiomaActual();
    const grupos = [
        [t("En la reunión"), L.ROLES_REUNION.map((r) => ["rol", r, L.rolTxt(r, id)])],
        [t("Como estudiante"), L.ROLES_ESTUDIANTE.map((r) => ["rol", r, L.rolTxt(r, id)])],
        [t("Servicios"), L.CAPACIDADES.map((pu) => ["serv", pu, L.puestoTxt(pu, id, true)])],
    ];
    const cambios = new Map();
    const cuerpo = el(`<div class="que-pueden"><p class="suave" style="margin-top:0">${esc(t("Elige «Sí» o «No» solo en lo que quieras cambiar a los {n} seleccionados. Lo que dejes en «—» no se toca.", { n: hs.length }))}</p></div>`);
    for (const [titulo, items] of grupos) {
        const cab = el(`<div class="la-mes">${esc(titulo)}</div>`);
        cuerpo.appendChild(cab);
        let filas = 0;
        for (const [tipo, k, txt] of items) {
            const validos = hs.filter((h) => (tipo === "rol" ? L.permitido(h, k) : L.puedeSerPuesto(h, k)));
            const si = validos.filter((h) => (tipo === "rol" ? L.marcado(h, k) : L.puedePuesto(h, k))).length;
            if (!validos.length)
                continue;
            const f = el(`<div class="qp-fila"><div class="qp-txt"><b>${esc(txt)}</b><div class="suave peq">${esc(t("{s} de {n} ya pueden", { s: si, n: validos.length }))}</div></div>
        <div class="segmento"><button data-v="">—</button><button data-v="si">${esc(t("Sí"))}</button><button data-v="no">${esc(t("No"))}</button></div></div>`);
            $$("[data-v]", f).forEach((b) => {
                b.classList.toggle("activa", b.dataset.v === "");
                b.onclick = () => {
                    $$("[data-v]", f).forEach((x) => x.classList.toggle("activa", x === b));
                    if (b.dataset.v)
                        cambios.set(`${tipo}|${k}`, b.dataset.v === "si");
                    else
                        cambios.delete(`${tipo}|${k}`);
                };
            });
            cuerpo.appendChild(f);
            filas++;
        }
        if (!filas)
            cab.remove();
    }
    const d = dialogo({ titulo: t("Qué pueden hacer ({n})", { n: hs.length }), cuerpo, ancho: true, pie: [{ texto: t("Cancelar") },
            { texto: t("Aplicar"), clase: "acento", accion: () => {
                    let n = 0;
                    for (const [clave, valor] of cambios) {
                        const [tipo, k] = clave.split("|");
                        for (const h of hs) {
                            if (tipo === "rol") {
                                if (L.permitido(h, k)) {
                                    L.ponerRol(h, k, valor);
                                    n++;
                                }
                            }
                            else if (L.puedeSerPuesto(h, k)) {
                                L.ponerPuesto(h, k, valor);
                                n++;
                            }
                        }
                    }
                    S.guardar("hermanos");
                    d.cerrar();
                    estado.sel.clear();
                    estado.eligiendo = false;
                    refrescar();
                    toast(cambios.size ? t("Hecho: {c} cambios en {n} hermanos.", { c: cambios.size, n: hs.length }) : t("No has cambiado nada."));
                } }] });
}
// ---------------------------------------------------------------- pasar los hermanos a otro dispositivo, o imprimirlos
async function pasarHermanos() {
    const v = await menuOpciones(t("Pasar o imprimir"), [
        { valor: "archivo", icono: "descargar", color: "#2c7a4b", titulo: t("Archivo para otro dispositivo"), texto: t("Todos los hermanos con lo que puede hacer cada uno. Se abre en la otra app con «Abrir un archivo de hermanos».") },
        { valor: "abrir", icono: "subir", color: "#2c5aa0", titulo: t("Abrir un archivo de hermanos"), texto: t("Añade o actualiza los hermanos que vienen en el archivo. Los demás no se tocan.") },
        { valor: "pdf", icono: "pdf", color: "#8b2824", titulo: t("Lista en PDF"), texto: t("Por bloques, con lo que puede hacer cada uno. Para leer o imprimir.") },
    ]);
    const hoy = L.hoyIso();
    if (v === "archivo") {
        const datos = JSON.stringify({ app: "Asignaciones", tipo: "hermanos", fecha: hoy, hermanos: S.datos.hermanos }, null, 1);
        const nombre = `Hermanos ${S.datos.cfg.congregacion || ""} ${hoy}.json`.replace(/\s+/g, " ");
        if (esMovil())
            await compartir(datos, nombre, "application/json", t("Hermanos de Atril"));
        else
            descargar(datos, nombre, "application/json");
        toast(t("Lleva nombres y teléfonos: pásalo solo por privado."));
    }
    else if (v === "abrir") {
        const f = await elegirArchivo("application/json,.json");
        if (!f)
            return;
        let obj;
        try {
            obj = JSON.parse(await f.text());
        }
        catch {
            toast(t("Ese archivo no es de Atril."));
            return;
        }
        const lista = (obj && obj.hermanos && obj.hermanos.lista) || [];
        if (!lista.length) {
            toast(t("Ese archivo no trae hermanos."));
            return;
        }
        let nuevos = 0, actualizados = 0;
        for (const h of lista) {
            const ya = S.datos.hermanos.lista.find((x) => L.clave(x.nombre) === L.clave(h.nombre));
            if (ya) {
                Object.assign(ya, h);
                actualizados++;
            }
            else {
                S.datos.hermanos.lista.push(h);
                nuevos++;
            }
        }
        S.guardar("hermanos");
        refrescar();
        toast(t("Hermanos: {a} añadidos y {b} actualizados.", { a: nuevos, b: actualizados }));
    }
    else if (v === "pdf") {
        verPdf(await pdfHermanos(), `${t("Hermanos")} ${hoy}.pdf`, t("Hermanos"));
    }
}
async function pdfHermanos() {
    const id = idiomaActual();
    const { lib, doc, F } = await PDF.prepararDoc(t("Hermanos"));
    const W = 595, H = 842, M = 36;
    const negro = lib.rgb(0.1, 0.1, 0.1), gris = lib.rgb(0.42, 0.42, 0.42);
    let pg = doc.addPage([W, H]), y = H - M;
    const titulo = `${t("Hermanos")}${S.datos.cfg.congregacion ? " · " + t("Congregación {c}", { c: S.datos.cfg.congregacion }) : ""}`;
    pg.drawText(titulo, { x: M, y: y - 16, size: 18, font: F.B, color: negro });
    pg.drawText(L.fechaCorta(L.hoyIso(), id), { x: M, y: y - 32, size: 10, font: F.N, color: gris });
    y -= 52;
    const partir = (txt, tam, ancho) => {
        const res = [];
        let act = "";
        for (const w of txt.split(" ")) {
            const p = act ? act + " " + w : w;
            if (F.N.widthOfTextAtSize(p, tam) > ancho && act) {
                res.push(act);
                act = w;
            }
            else
                act = p;
        }
        if (act)
            res.push(act);
        return res;
    };
    const nueva = () => { pg = doc.addPage([W, H]); y = H - M; };
    for (const [g, hs] of porGrupo(S.datos.hermanos.lista.filter((h) => !h.situacion))) {
        if (y < M + 60)
            nueva();
        const i = L.GRUPOS.indexOf(g);
        const col = COLOR_GRUPO[i] || "#2c5aa0";
        const rgb = lib.rgb(parseInt(col.slice(1, 3), 16) / 255, parseInt(col.slice(3, 5), 16) / 255, parseInt(col.slice(5, 7), 16) / 255);
        pg.drawRectangle({ x: M, y: y - 18, width: W - 2 * M, height: 22, color: rgb });
        pg.drawText(`${t(g)} · ${hs.length}`, { x: M + 8, y: y - 11, size: 12, font: F.B, color: lib.rgb(1, 1, 1) });
        y -= 30;
        for (const h of hs) {
            const puede = [...L.ROLES_REUNION, ...L.ROLES_ESTUDIANTE].filter((r) => L.permitido(h, r) && L.marcado(h, r)).map((r) => L.rolTxt(r, id));
            const serv = L.CAPACIDADES.filter((pu) => L.puedePuesto(h, pu)).map((pu) => L.puestoTxt(pu, id, true));
            const extra = [h.telefono, estadoTxt(h)].filter(Boolean).join(" · ");
            const lineas = partir([...puede, ...serv].join(", ") || t("Sin asignaciones"), 9, W - 2 * M - 170);
            const alto = Math.max(14, lineas.length * 11) + (extra ? 2 : 0) + 6;
            if (y - alto < M)
                nueva();
            pg.drawText(h.nombre, { x: M + 4, y: y - 10, size: 11, font: F.S, color: negro });
            if (extra)
                pg.drawText(extra, { x: M + 4, y: y - 21, size: 8, font: F.N, color: gris });
            lineas.forEach((l, k) => pg.drawText(l, { x: M + 170, y: y - 10 - k * 11, size: 9, font: F.N, color: negro }));
            y -= Math.max(alto, extra ? 26 : 18);
            pg.drawLine({ start: { x: M, y: y + 3 }, end: { x: W - M, y: y + 3 }, thickness: 0.4, color: lib.rgb(0.85, 0.83, 0.8) });
        }
        y -= 10;
    }
    return await doc.save();
}
/** 1.0.77: el consejero apunta qué lección trabajó el estudiante (y una nota). Se propone la siguiente a la última. */
export function apuntarLeccion(h, luego = () => { }, fecha = L.hoyIso()) {
    const ult = siguienteLeccion(h);
    const cuerpo = el(`<div><label class="campo" style="margin-bottom:10px"><span>${esc(t("Lección"))}</span><input type="number" min="1" max="99" class="lc-n" value="${ult || ""}"></label>
    <label class="campo" style="margin-bottom:10px"><span>${esc(t("Fecha"))}</span><input type="date" class="lc-f" value="${esc(fecha)}"></label>
    <label class="campo"><span>${esc(t("Nota (opcional)"))}</span><input type="text" class="lc-t" placeholder="${esc(t("Por ejemplo: bien la introducción; trabajar las preguntas"))}"></label></div>`);
    dialogo({ titulo: t("Lección de {n}", { n: h.nombre }), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const n = Number(/** @type {ControlFormulario} */ $(".lc-n", cuerpo).value);
                    if (!n) {
                        toast(t("Pon el número de la lección."));
                        return;
                    }
                    h.lecciones = [...(h.lecciones || []), { fecha: /** @type {ControlFormulario} */ $(".lc-f", cuerpo).value || L.hoyIso(), leccion: n, nota: /** @type {ControlFormulario} */ $(".lc-t", cuerpo).value.trim() }];
                    S.guardar("hermanos");
                    d.cerrar();
                    toast(t("Lección apuntada."));
                    luego();
                } }] });
}
/** La lección que toca ahora: la siguiente a la última apuntada (o nada si no hay ninguna). */
export function siguienteLeccion(h) {
    const ls = (h && h.lecciones) || [];
    if (!ls.length)
        return 0;
    const ult = ls.reduce((a, b) => (a.fecha >= b.fecha ? a : b));
    return Number(ult.leccion) + 1;
}

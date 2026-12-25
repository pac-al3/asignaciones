// 1.0.90 Discursos: la lista de bosquejos, quién tiene preparado cada uno, cuándo se dio y quién lo da.
// Al poner un discurso a un orador, recomienda los bosquejos que hace más tiempo que no se dan
// y avisa si ya está programado, si se dio hace poco o si el orador no lo tiene preparado.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as X from "./discursos-datos.js";
import { leerZip } from "../territorios/terr.js";
import { leerLista, ACEPTA } from "../comun/leer-archivo.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, toast, dialogo, confirmar, mensaje, menuOpciones, elegirArchivo, leerBytes, cargando, conBarraAbajo } from "../comun/ui.js";
import { conLateral, repartirOpciones } from "../comun/lateral.js";
import { refrescar, ir } from "../app.js";
import { apuntarCong, chocaCong, comoAnadir, congDeOrador, cuandoTxt, listaElegir, nombrePropio, selectorCong, todasLasCong, vistaCongregaciones } from "./congregaciones.js";
import { invitar } from "./invitar.js";
import { apuntarSalida, marcarFuera, vistaSalidas } from "./salidas.js";
const estado = { pest: "programa", q: "", orden: "numero", todos: false };
const COLOR = "#6d2e5b";
export function datos() { return X.sumarHermanos(X.normalizar(S.datos.cfg.discursos), S.datos.hermanos.lista); }
const hermanoDe = (nombre) => L.buscarHermano(S.datos.hermanos, nombre);
const DA = [["", "No da discursos"], ["dentro", "En la congregación"], ["fuera", "También fuera"]];
export function guardar(D) { S.datos.cfg.discursos = D; S.guardar("cfg"); }
const fecha = (f) => L.fechaCorta(f, idiomaActual());
const tx = (a) => t(a.k, { ...a.p, f: a.p.f ? fecha(a.p.f) : "" });
/** Cuántos meses o días hace (texto corto). */
export function haceTxt(f, hoy = L.hoyIso()) {
    const d = L.diasEntre(f, hoy);
    if (d < 0)
        return t("dentro de {n} días", { n: -d });
    if (d < 45)
        return t("hace {n} días", { n: d });
    const m = Math.round(d / 30.44);
    return m < 24 ? t("hace {n} meses", { n: m }) : t("hace {n} años", { n: Math.floor(m / 12) });
}
/** El día por defecto: el mismo día de la semana que el último discurso apuntado (o el domingo). */
export function diaPorDefecto(D) {
    const hoy = L.hoyIso();
    const ult = [...D.dados].sort((a, b) => (a.f < b.f ? 1 : -1))[0];
    const dia = ult ? L.diaSemana(ult.f) : 6;
    const ocupados = new Set(D.dados.map((d) => d.f));
    let f = L.masDias(hoy, ((dia - L.diaSemana(hoy)) + 7) % 7);
    while (ocupados.has(f))
        f = L.masDias(f, 7);
    return f;
}
// ---------------------------------------------------------------- página
export function paginaDiscursos(cont, sub = "") {
    if (sub === "congregaciones")
        sub = "oradores";
    if (["programa", "bosquejos", "oradores"].includes(sub))
        estado.pest = sub;
    const D = datos();
    const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Discursos"))}</h1>
    <span class="suave peq">${esc(t("Bosquejos, quién los tiene preparados y cuándo se dio cada uno"))}</span></div>
  </div>`);
    cont.appendChild(barra);
    cont = conLateral(cont, opcionesDiscursos(D), { ayuda: t("Toca un discurso, un bosquejo o un orador para cambiarlo."), ayudaMas: t("Importar Excel, escribir la lista, borrar…") });
    const seg = el(`<div class="segmento disc-seg" role="tablist">
    <button data-p="programa">${esc(t("Próximos"))}</button><button data-p="bosquejos">${esc(t("Bosquejos"))} <i>${D.lista.length}</i></button>
    <button data-p="oradores">${esc(t("Congregaciones"))} <i>${todasLasCong(D).length + 1}</i></button></div>`);
    $$("button", seg).forEach((b) => { b.classList.toggle("activa", b.dataset.p === estado.pest); b.onclick = () => { estado.pest = b.dataset.p; estado.q = ""; ir("discursos", b.dataset.p); }; });
    cont.appendChild(seg);
    if (!D.lista.length && !D.oradores.length && !D.dados.length && !D.congs.length && !D.salidas?.length && estado.pest !== "oradores") {
        const v = el(`<div class="carta vacio disc-vacio"><div class="disc-ico">${ico("discurso")}</div><h2>${esc(t("Aún no hay bosquejos"))}</h2>
      <p>${esc(t("Añade los bosquejos (jwpub, PDF, Word, RTF o braille) y Atril saca el número y el título de cada uno. Luego importa el Excel con los hermanos que tienen cada bosquejo preparado."))}</p>
      <div class="disc-botones"><button class="btn acento" data-a="b">${ico("subir")}<span>${esc(t("Añadir bosquejos"))}</span></button>
      <button class="btn" data-a="e">${ico("tabla")}<span>${esc(t("Importar Excel"))}</span></button>
      <button class="btn" data-a="m">${ico("texto")}<span>${esc(t("Escribir la lista"))}</span></button></div></div>`);
        $("[data-a=b]", v).onclick = anadirBosquejos;
        $("[data-a=e]", v).onclick = importarExcel;
        $("[data-a=m]", v).onclick = escribirLista;
        cont.appendChild(v);
        return;
    }
    if (estado.pest === "bosquejos")
        return vistaBosquejos(cont, D);
    if (estado.pest === "oradores")
        return vistaCongregaciones(cont, D, estado);
    vistaPrograma(cont, D);
}
/** Lo que se puede hacer en Discursos, con lo que toca ahora lo primero. */
function opcionesDiscursos(D) {
    const O = {
        programar: { a: "programar", icono: "mas1", color: COLOR, titulo: t("Poner discurso"), texto: t("La fecha, el orador y el bosquejo."), fn: () => programar({}) },
        congregacion: { a: "congregacion", icono: "grupos", color: "#4a54a8", titulo: t("Añadir congregación"), texto: t("Las de alrededor, con sus oradores."), fn: () => comoAnadir() },
        mapa: { a: "mapa", icono: "mapa", color: "#0f766e", titulo: t("Mapa de congregaciones"), texto: t("Dónde está cada una, por idioma y municipio."), fn: () => { void import("./mapa-congregaciones.js").then((M) => M.abrirMapa()); } },
        salida: { a: "salida", icono: "salir", color: "#a2502a", titulo: t("Apuntar discurso fuera"), texto: t("Uno de los vuestros va a otra congregación."), fn: () => apuntarSalida() },
        orador: { a: "orador", icono: "persona", color: "#2e6b78", titulo: t("Añadir oradores"), fn: anadirOradores },
        bosquejos: { a: "bosquejos", icono: "subir", color: "#2c5aa0", titulo: t("Añadir bosquejos"), texto: t("jwpub, PDF, Word, RTF o braille"), fn: anadirBosquejos },
        excel: { a: "excel", icono: "tabla", color: "#2c7a4b", titulo: t("Importar Excel"), texto: t("La lista de la congregación con quién tiene cada bosquejo"), fn: () => importarExcel(null) },
        lista: { a: "lista", icono: "texto", color: "#5c6b73", titulo: t("Escribir la lista"), fn: escribirLista },
        borrar: { a: "borrar", icono: "papelera", color: "#8b2824", titulo: t("Borrar bosquejos"), texto: t("Quitar los bosquejos y volver a empezar"), fn: borrarTodo },
    };
    // sin nada aún: los tres primeros pasos ya están en el centro de la pantalla
    if (!D.lista.length && !D.oradores.length && !D.dados.length && !D.congs.length && !D.salidas?.length)
        return { ahora: null, cerca: [O.mapa, O.congregacion, O.orador, O.programar, O.salida], resto: [] };
    const hoy = L.hoyIso(), tambien = ["programar", "salida", "mapa", "congregacion", "orador", "bosquejos"];
    const paso = (titulo, texto, opcion) => repartirOpciones(O, { titulo, texto, opcion }, tambien);
    if (!D.lista.length)
        return paso(t("Faltan los bosquejos"), t("Atril saca el número y el título de cada uno."), O.bosquejos);
    if (!D.oradores.length)
        return paso(t("Faltan los oradores"), t("Marca quién da discursos y qué bosquejos tiene."), O.orador);
    const sinOrador = D.dados.filter((d) => d.f > hoy && !d.o).sort((a, b) => (a.f < b.f ? -1 : 1))[0];
    if (sinOrador)
        return paso(t("Falta el orador del {f}", { f: fecha(sinOrador.f) }), t("El bosquejo ya está puesto."), { a: "poner-orador", icono: "persona", color: COLOR, titulo: t("Elegir al orador"), fn: () => programar(sinOrador) });
    const f = diaPorDefecto(D);
    return paso(t("Falta el discurso del {f}", { f: fecha(f) }), t("Te recomiendo los bosquejos que hace más tiempo que no se dan."), { ...O.programar, fn: () => programar({ f }) });
}
// ---------------------------------------------------------------- próximos y últimos
function filaDado(d, D, hoy) {
    const av = d.f > hoy ? X.avisos(D, d, hoy).filter((a) => a.nivel === "rojo" || /no tiene/.test(a.k)) : [];
    const f = el(`<button type="button" data-id="${esc(d.id)}" class="disc-fila ${d.f <= hoy ? "pasado" : ""}">
    <span class="disc-fecha"><b>${esc(fecha(d.f))}</b><i>${esc(haceTxt(d.f, hoy))}</i></span>
    <span class="disc-num">${d.n}</span>
    <span class="disc-tit"><b>${esc(X.tituloDe(D, d.n) || t("Bosquejo {n}", { n: d.n }))}</b><span class="suave">${esc(d.o ? [d.o, congDeOrador(D, d.o)].filter(Boolean).join(" · ") : t("Sin orador"))}</span>
    ${av.map((a) => `<span class="disc-aviso ${a.nivel}">${ico("error")}${esc(tx(a))}</span>`).join("")}</span></button>`);
    f.onclick = () => programar(d);
    return f;
}
function vistaPrograma(cont, D) {
    const hoy = L.hoyIso();
    const fut = D.dados.filter((d) => d.f > hoy).sort((a, b) => (a.f < b.f ? -1 : 1));
    const pas = D.dados.filter((d) => d.f <= hoy).sort((a, b) => (a.f < b.f ? 1 : -1));
    const c1 = el(`<section class="carta pad disc-prox"><div class="ini-cab"><h2>${esc(t("Próximos discursos"))}</h2></div><div class="disc-lista"></div></section>`);
    const l1 = $(".disc-lista", c1);
    for (const d of fut)
        l1.appendChild(filaDado(d, D, hoy));
    if (!fut.length)
        l1.appendChild(el(`<p class="suave">${esc(t("No hay ningún discurso puesto. Toca «Poner discurso»."))}</p>`));
    cont.appendChild(c1);
    vistaSalidas(cont, D);
    // lo que conviene dar pronto: los que hace más tiempo que no se dan
    const est = X.estadoBosquejos(D, hoy);
    const prog = new Set(fut.map((d) => d.n));
    const olvid = D.lista.filter((b) => !prog.has(b.n)).map((b) => ({ b, u: (est[b.n] || {}).ultima, quien: X.quienLoTiene(D, b.n, hoy) }))
        .sort((a, b) => (a.u ? 1 : 0) - (b.u ? 1 : 0) || (a.u ? a.u.f.localeCompare(b.u.f) : 0) || (b.quien.length - a.quien.length) || a.b.n - b.b.n).slice(0, 6);
    if (olvid.length) {
        const c2 = el(`<section class="carta pad disc-olvid"><div class="ini-cab"><h2>${esc(t("Hace tiempo que no se dan"))}</h2></div>
      <p class="suave peq" style="margin:-4px 0 8px">${esc(t("Buenos para el próximo orador: toca uno para ponerlo."))}</p><div class="disc-chips"></div></section>`);
        for (const x of olvid) {
            const b = el(`<button class="disc-chip"><b>${x.b.n}</b><span>${esc(x.b.t || t("Bosquejo {n}", { n: x.b.n }))}</span>
        <i>${esc(x.u ? t("Última vez: {f}", { f: fecha(x.u.f) }) : t("Nunca se ha dado"))} · ${esc(x.quien.length === 1 ? t("1 lo tiene") : t("{n} lo tienen", { n: x.quien.length }))}</i></button>`);
            b.onclick = () => programar({ n: x.b.n });
            $(".disc-chips", c2).appendChild(b);
        }
        cont.appendChild(c2);
    }
    const c3 = el(`<section class="carta pad disc-pas"><div class="ini-cab"><h2>${esc(t("Ya dados"))}</h2></div><div class="disc-lista"></div></section>`);
    const l3 = $(".disc-lista", c3);
    for (const d of estado.todos ? pas : pas.slice(0, 8))
        l3.appendChild(filaDado(d, D, hoy));
    if (!pas.length)
        l3.appendChild(el(`<p class="suave">${esc(t("Aún no hay ninguno apuntado."))}</p>`));
    if (pas.length > 8 && !estado.todos) {
        const b = el(`<button class="btn enlace">${esc(t("Ver los {n}", { n: pas.length }))}</button>`);
        b.onclick = () => { estado.todos = true; refrescar(); };
        c3.appendChild(b);
    }
    cont.appendChild(c3);
}
// ---------------------------------------------------------------- bosquejos
function vistaBosquejos(cont, D) {
    const hoy = L.hoyIso();
    const est = X.estadoBosquejos(D, hoy);
    const caja = el(`<section class="carta pad disc-bosq"><div class="ini-cab"><h2>${esc(t("Bosquejos"))}</h2>
    <input type="search" placeholder="${esc(t("Buscar número o tema"))}" value="${esc(estado.q)}">
    <select aria-label="${esc(t("Ordenar"))}"><option value="numero">${esc(t("Por número"))}</option><option value="tiempo">${esc(t("Más tiempo sin darse"))}</option>
    <option value="nadie">${esc(t("Menos oradores primero"))}</option></select></div><div class="disc-tabla"></div></section>`);
    const q = $("input", caja), so = $("select", caja);
    so.value = estado.orden;
    const pinta = () => {
        const z = $(".disc-tabla", caja);
        z.innerHTML = "";
        const k = L.clave(estado.q), num = (estado.q.match(/^\s*(\d{1,3})\s*$/) || [])[1];
        const l = D.lista.filter((b) => (num ? String(b.n).startsWith(num) : !k || L.clave(b.t).includes(k)))
            .map((b) => ({ b, e: est[b.n] || { ultima: null, proximas: [], veces: 0 }, quien: X.quienLoTiene(D, b.n, hoy) }));
        if (estado.orden === "tiempo")
            l.sort((a, b) => (a.e.ultima ? 1 : 0) - (b.e.ultima ? 1 : 0) || (a.e.ultima?.f || "").localeCompare(b.e.ultima?.f || "") || a.b.n - b.b.n);
        if (estado.orden === "nadie")
            l.sort((a, b) => a.quien.length - b.quien.length || a.b.n - b.b.n);
        if (!conBarraAbajo())
            z.appendChild(el(`<div class="disc-bfila cab"><span>${esc(t("Nº"))}</span><span>${esc(t("Tema"))}</span><span>${esc(t("Última vez"))}</span><span>${esc(t("Lo tienen"))}</span><span>${esc(t("Próximo"))}</span></div>`));
        for (const x of l) {
            const u = x.e.ultima, p = x.e.proximas[0];
            const fila = el(`<button type="button" class="disc-bfila ${u ? "" : "nunca"}">
        <span class="disc-num">${x.b.n}</span><span class="disc-bt">${esc(x.b.t || "—")}</span>
        <span class="suave">${esc(u ? `${fecha(u.f)} · ${u.o || "?"}` : t("Nunca"))}</span>
        <span class="${x.quien.length ? "" : "suave"}">${esc(x.quien.length ? x.quien.slice(0, 2).map((y) => y.o.nombre).join(", ") + (x.quien.length > 2 ? ` +${x.quien.length - 2}` : "") : t("Nadie"))}</span>
        <span>${p ? `<span class="chip seguido">${esc(fecha(p.f))}</span>` : ""}</span></button>`);
            fila.onclick = () => verBosquejo(x.b.n);
            z.appendChild(fila);
        }
        if (!l.length)
            z.appendChild(el(`<p class="suave">${esc(t("Nada coincide con la búsqueda."))}</p>`));
    };
    q.oninput = () => { estado.q = q.value; pinta(); };
    so.onchange = () => { estado.orden = so.value; pinta(); };
    pinta();
    cont.appendChild(caja);
}
function verBosquejo(n) {
    const D = datos(), hoy = L.hoyIso();
    const b = D.lista.find((x) => x.n === n) || { n, t: "" };
    const veces = D.dados.filter((d) => d.n === n).sort((a, b2) => (a.f < b2.f ? 1 : -1));
    const quien = X.quienLoTiene(D, n, hoy);
    const cuerpo = el(`<div class="disc-ver">
    <label>${esc(t("Título"))}<input type="text" value="${esc(b.t)}" data-c="t"></label>
    <h3>${esc(t("Lo tienen preparado"))}</h3><div class="disc-quien"></div>
    <h3>${esc(t("Cuándo se ha dado"))}</h3><div class="disc-veces"></div></div>`);
    const zq = $(".disc-quien", cuerpo);
    for (const x of quien)
        zq.appendChild(el(`<div class="bus-fila"><b>${esc(x.o.nombre)}</b><span class="suave">${esc([x.o.cong, x.ultima ? t("lo dio el {f}", { f: fecha(x.ultima) }) : t("aún no lo ha dado aquí")].filter(Boolean).join(" · "))}</span></div>`));
    if (!quien.length)
        zq.appendChild(el(`<p class="suave" style="margin:0">${esc(t("Nadie lo tiene apuntado. Añádelo en la ficha de un orador."))}</p>`));
    const zv = $(".disc-veces", cuerpo);
    for (const d of veces)
        zv.appendChild(el(`<div class="bus-fila"><span>${esc(fecha(d.f))}</span><span>${esc(d.o || "?")}</span><span class="suave">${esc(d.f > hoy ? t("programado") : haceTxt(d.f, hoy))}</span></div>`));
    if (!veces.length)
        zv.appendChild(el(`<p class="suave" style="margin:0">${esc(t("Nunca se ha dado."))}</p>`));
    dialogo({ titulo: t("Bosquejo {n}", { n }), cuerpo, lateral: true, clase: "disc-dlg", pie: [
            { texto: t("Quitar de la lista"), clase: "peligro", accion: async (d) => {
                    if (!(await confirmar(t("¿Quitar el bosquejo {n}?", { n }), t("Se quita de la lista y de los oradores. Las fechas en que se dio se quedan."), { si: t("Quitar"), peligro: true })))
                        return;
                    const E = datos();
                    E.lista = E.lista.filter((x) => x.n !== n);
                    for (const o of E.oradores)
                        o.nums = o.nums.filter((k) => k !== n);
                    guardar(E);
                    d.cerrar();
                    refrescar();
                } },
            { texto: t("Poner discurso"), accion: (d) => { d.cerrar(); programar({ n }); } },
            { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const E = datos();
                    X.anadirBosquejos(E, [{ n, t: /** @type {ControlFormulario} */ $("[data-c=t]", cuerpo).value.trim() }]);
                    guardar(E);
                    d.cerrar();
                    refrescar();
                } },
        ] });
}
// ---------------------------------------------------------------- oradores (la lista, por congregaciones, está en congregaciones.ts)
/** «1, 5, 20-23» → [1, 5, 20, 21, 22, 23] */
export function leerNumeros(s) {
    const r = [];
    for (const m of String(s).matchAll(/(\d{1,3})\s*(?:[-–]\s*(\d{1,3}))?/g)) {
        const a = Number(m[1]), b = Number(m[2] || m[1]);
        for (let k = Math.min(a, b); k <= Math.max(a, b) && k - a < 400; k++)
            if (k > 0)
                r.push(k);
    }
    return [...new Set(r)].sort((a, b) => a - b);
}
export function editarOrador(o, cong = "") {
    const D = datos(), hoy = L.hoyIso();
    const nuevo = !o;
    o = o || { id: X.nuevoId(), nombre: "", cong, nums: [] };
    const cuerpo = el(`<div class="disc-ver">
    <label>${esc(t("Nombre"))}<input type="text" data-c="nombre" value="${esc(o.nombre)}"></label><div class="disc-cong"></div>
    <label>${esc(t("Bosquejos que tiene preparados"))}<input type="text" data-c="nums" inputmode="numeric" placeholder="${esc(t("Por ejemplo: 3, 17, 40-45"))}" value="${esc(o.nums.join(", "))}"></label>
    <div class="disc-da"></div><div class="disc-recs"></div></div>`);
    const recs = $(".disc-recs", cuerpo), sc = selectorCong(D, o.cong, t("Congregación"));
    if (nuevo && !cong)
        sc.pedirOtra();
    $(".disc-cong", cuerpo).appendChild(sc.nodo);
    if (!nuevo)
        $(".disc-cong", cuerpo).appendChild(el(`<p class="suave peq disc-cuando">${esc(cuandoTxt(X.vecesDe(D, o.nombre)))}</p>`));
    if (!nuevo && o.cong)
        $(".disc-cong", cuerpo).appendChild(botonInvitar(() => { d.cerrar(); invitar({ nombre: o.nombre, f: diaPorDefecto(datos()) }); }));
    // 1.0.92 si es un hermano de la congregación: si da discursos solo aquí o también fuera (lo mismo que en su ficha)
    const h0 = !o.cong && o.nombre && hermanoDe(o.nombre);
    if (h0) {
        const z = $(".disc-da", cuerpo);
        z.appendChild(el(`<div style="font-weight:600;font-size:13.5px;margin-bottom:6px">${esc(t("Da discursos"))}</div>`));
        const seg = el(`<div class="segmento">${DA.slice(1).map(([v, x]) => `<button data-v="${v}" class="${(h0.discursos || "dentro") === v ? "activa" : ""}">${esc(t(x))}</button>`).join("")}</div>`);
        $$("button", seg).forEach((b) => b.onclick = () => { h0.discursos = b.dataset.v; S.guardar("hermanos"); $$("button", seg).forEach((y) => y.classList.toggle("activa", y === b)); });
        z.appendChild(seg);
    }
    const pintaRec = () => {
        const nombre = /** @type {ControlFormulario} */ $("[data-c=nombre]", cuerpo).value.trim();
        recs.innerHTML = "";
        if (!nombre)
            return;
        const E = datos();
        const tmp = X.oradorDe(E, nombre) || { nombre, nums: [] };
        tmp.nums = leerNumeros(/** @type {ControlFormulario} */ $("[data-c=nums]", cuerpo).value);
        if (!X.oradorDe(E, nombre))
            E.oradores.push(tmp);
        const l = X.recomendar(E, nombre, { hoy });
        if (!l.length)
            return;
        recs.appendChild(el(`<h3>${esc(t("Le iría bien"))}</h3>`));
        for (const r of l) {
            const b = el(`<button class="disc-chip peq"><b>${r.n}</b><span>${esc(r.t || t("Bosquejo {n}", { n: r.n }))}</span><i>${esc(r.ultima ? t("Última vez: {f}", { f: fecha(r.ultima.f) }) : t("Nunca se ha dado"))}${r.yaLoDio ? " · " + esc(t("él ya lo dio")) : ""}</i></button>`);
            b.onclick = async () => { if (await guardarOrador(d, true))
                programar({ n: r.n, o: nombre }); };
            recs.appendChild(b);
        }
    };
    $("[data-c=nombre]", cuerpo).onchange = pintaRec;
    $("[data-c=nums]", cuerpo).onchange = pintaRec;
    const guardarOrador = async (d, callado = false) => {
        const nombre = /** @type {ControlFormulario} */ $("[data-c=nombre]", cuerpo).value.trim();
        if (!nombre) {
            toast(t("Escribe el nombre."));
            return false;
        }
        if (sc.falta()) {
            toast(t("Di de qué congregación es."));
            return false;
        }
        let E = datos();
        const suya = apuntarCong(E, sc.valor()), ya = nuevo || L.clave(nombre) !== L.clave(o.nombre) ? chocaCong(E, nombre, suya) : "";
        if (ya && !(await confirmar(t("Ya hay un {n} en {c}", { n: nombre, c: ya }), t("Si es el mismo hermano, lo paso a {c}. Si es otro, cierra y ponle también el segundo apellido.", { c: suya || nombrePropio() }), { si: t("Es el mismo") })))
            return false;
        if (ya) {
            E = datos();
            apuntarCong(E, sc.valor());
        }
        const otro = X.oradorDe(E, nombre);
        let x = E.oradores.find((y) => y.id === o.id);
        if (otro && otro !== x)
            x = otro;
        if (!x) {
            x = { id: o.id };
            E.oradores.push(x);
        }
        const antes = x.nombre;
        Object.assign(x, { nombre, cong: suya, nums: leerNumeros(/** @type {ControlFormulario} */ $("[data-c=nums]", cuerpo).value) });
        if (antes && L.clave(antes) !== L.clave(nombre))
            for (const g of E.dados)
                if (L.clave(g.o) === L.clave(antes))
                    g.o = nombre;
        E.oradores.sort((a, b) => a.nombre.localeCompare(b.nombre));
        guardar(E);
        d.cerrar();
        if (!callado) {
            toast(t("Guardado."));
            refrescar();
        }
        return true;
    };
    /** @type {import("./ui.js").BotonDialogo[]} */
    const pie = [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (dd) => guardarOrador(dd) }];
    if (!nuevo)
        pie.unshift({ texto: t("Quitar"), clase: "peligro", accion: async (dd) => {
                if (!(await confirmar(t("¿Quitar a {n}?", { n: o.nombre }), t("Se quita de los oradores. Los discursos que dio se quedan."), { si: t("Quitar"), peligro: true })))
                    return;
                const E = datos();
                E.oradores = E.oradores.filter((y) => y.id !== o.id);
                const h = !o.cong && hermanoDe(o.nombre);
                if (h && h.discursos) {
                    h.discursos = "";
                    S.guardar("hermanos");
                }
                guardar(E);
                dd.cerrar();
                refrescar();
            } });
    const d = dialogo({ titulo: nuevo ? t("Añadir orador") : o.nombre, cuerpo, pie, lateral: true, clase: "disc-dlg" });
    pintaRec();
}
/** 1.0.196 Para un orador de otra congregación: el texto de la invitación, listo para mandar. */
function botonInvitar(fn) {
    const b = el(`<button type="button" class="btn disc-invitar" data-a="invitar">${ico("whatsapp")}<span>${esc(t("Invitarle a dar un discurso"))}</span></button>`);
    b.onclick = fn;
    return b;
}
// ---------------------------------------------------------------- poner un discurso
export function programar(d0 = {}) {
    const D = datos(), hoy = L.hoyIso();
    const g = { id: d0.id || null, f: d0.f || diaPorDefecto(D), n: d0.n || "", o: d0.o || "" };
    const cuerpo = el(`<div class="disc-ver disc-prog">
    <div class="disc-2"><label>${esc(t("Fecha"))}<input type="date" data-c="f" value="${esc(g.f)}"></label>
    <label>${esc(t("Orador"))}<input type="text" data-c="o" autocomplete="off" value="${esc(g.o)}" placeholder="${esc(t("Busca por nombre o congregación"))}"></label></div>
    <div class="disc-orador"></div>
    <label>${esc(t("Bosquejo"))}<div class="disc-bsel"><input type="number" min="1" max="999" data-c="n" value="${esc(g.n)}" placeholder="${esc(t("Nº"))}">
      <select data-c="sel"><option value="">${esc(t("Elige el tema…"))}</option>${D.lista.map((b) => `<option value="${b.n}">${b.n}. ${esc(b.t)}</option>`).join("")}</select></div></label>
    <div class="disc-avisos"></div><div class="disc-recs"></div><div class="disc-otros"></div></div>`);
    const $c = (k) => $(`[data-c=${k}]`, cuerpo);
    // 1.0.189 quién es y de qué congregación o, si aún no se ha elegido, la lista para elegirlo
    let nueva = null;
    const pintaOrador = (todos = false) => {
        const E = datos(), z = $(".disc-orador", cuerpo), nombre = $c("o").value.trim();
        z.replaceChildren();
        nueva = null;
        const cong = nombre ? congDeOrador(E, nombre) : "";
        if (cong && (X.oradorDe(E, nombre) || hermanoDe(nombre)?.nombre === nombre)) {
            const f = $c("f").value || g.f;
            const c = el(`<div class="lat-actual"><div><small>${esc(cong)}</small><b>${esc(nombre)}</b><small>${esc(cuandoTxt(X.vecesDe(E, nombre, { antesDe: f, menos: g.id || "" })))}</small></div>
        <button type="button" class="btn peq" data-a="otro-orador">${esc(t("Elegir a otro"))}</button></div>`);
            $("button", c).onclick = () => ponerOrador("");
            z.appendChild(c);
            if (X.oradorDe(E, nombre)?.cong)
                z.appendChild(botonInvitar(() => { pinta(); invitar({ nombre, f: g.f, n: Number(g.n) || 0 }); }));
            return;
        }
        const { caja, cuantos } = listaElegir(E, { f: $c("f").value, menos: g.id || "", texto: nombre, todos, elegir: ponerOrador, repintar: pintaOrador });
        z.appendChild(caja);
        if (!cuantos && nombre.length > 2) {
            nueva = selectorCong(E, "", t("Es nuevo. ¿De qué congregación es?"));
            z.appendChild(nueva.nodo);
        }
    };
    const ponerOrador = (nombre) => { $c("o").value = nombre; pintaOrador(); pinta(); };
    const pinta = () => {
        g.f = /** @type {ControlFormulario} */ $c("f").value || g.f;
        g.o = /** @type {ControlFormulario} */ $c("o").value.trim();
        g.n = Number(/** @type {ControlFormulario} */ $c("n").value) || "";
        /** @type {ControlFormulario} */ $c("sel").value = g.n && D.lista.some((b) => b.n === g.n) ? String(g.n) : "";
        const E = datos();
        // avisos
        const za = $(".disc-avisos", cuerpo);
        za.innerHTML = "";
        const av = X.avisos(E, { ...g }, hoy);
        if (g.n || av.length) {
            for (const a of av)
                za.appendChild(el(`<div class="disc-aviso ${a.nivel}">${ico("error")}<span>${esc(tx(a))}</span></div>`));
            if (!av.length)
                za.appendChild(el(`<div class="disc-aviso bien">${ico("hecho")}<span>${esc(t("Bien: no se ha dado en el último año y nadie más lo tiene puesto."))}</span></div>`));
        }
        // recomendados para el orador
        const zr = $(".disc-recs", cuerpo);
        zr.innerHTML = "";
        if (g.o) {
            const or = X.oradorDe(E, g.o);
            const l = X.recomendar(E, g.o, { hoy, fecha: g.f, max: 5 });
            if (l.length) {
                zr.appendChild(el(`<h3>${esc(or && or.nums.length ? t("De los que tiene {o}, hace más tiempo que no se dan:", { o: g.o }) : t("Hace más tiempo que no se dan:"))}</h3>`));
                for (const r of l) {
                    const b = el(`<button class="disc-chip peq ${r.n === g.n ? "activa" : ""}"><b>${r.n}</b><span>${esc(r.t || t("Bosquejo {n}", { n: r.n }))}</span>
            <i>${esc(r.ultima ? t("Última vez: {f}", { f: fecha(r.ultima.f) }) : t("Nunca se ha dado"))}${r.yaLoDio ? " · " + esc(t("él ya lo dio")) : ""}</i></button>`);
                    b.onclick = () => { /** @type {ControlFormulario} */ $c("n").value = r.n; pinta(); };
                    zr.appendChild(b);
                }
            }
        }
        // quién más lo tiene (por si conviene buscar a otro hermano)
        const zo = $(".disc-otros", cuerpo);
        zo.innerHTML = "";
        if (g.n) {
            const q = X.quienLoTiene(E, g.n, hoy).filter((x) => L.clave(x.o.nombre) !== L.clave(g.o));
            if (q.length) {
                zo.appendChild(el(`<h3>${esc(t("También lo tienen preparado"))}</h3>`));
                const p = el(`<div class="disc-pild"></div>`);
                for (const x of q.slice(0, 8)) {
                    const b = el(`<button class="pildora">${esc(x.o.nombre)}<i>${x.o.cong ? esc(x.o.cong) + " · " : ""}${esc(x.ultima ? t("lo dio el {f}", { f: fecha(x.ultima) }) : t("no lo ha dado"))}</i></button>`);
                    b.onclick = () => ponerOrador(x.o.nombre);
                    p.appendChild(b);
                }
                zo.appendChild(p);
            }
        }
    };
    $c("f").onchange = () => { pintaOrador(); pinta(); };
    $c("o").oninput = () => { pintaOrador(); pinta(); };
    $c("o").onchange = pinta;
    $c("n").oninput = pinta;
    $c("sel").onchange = () => { /** @type {ControlFormulario} */ $c("n").value = /** @type {ControlFormulario} */ $c("sel").value; pinta(); };
    const pie = [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (dd) => {
                pinta();
                if (!g.n) {
                    toast(t("Elige el bosquejo."));
                    return;
                }
                if (!g.f) {
                    toast(t("Elige la fecha."));
                    return;
                }
                if (nueva?.falta()) {
                    toast(t("Di de qué congregación es."));
                    return;
                }
                const E = datos();
                let x = g.id && E.dados.find((y) => y.id === g.id);
                if (!x) {
                    x = { id: X.nuevoId() };
                    E.dados.push(x);
                }
                Object.assign(x, { f: g.f, n: g.n, o: g.o });
                if (!E.lista.some((b) => b.n === g.n))
                    X.anadirBosquejos(E, [{ n: g.n, t: "" }]);
                if (g.o && !X.oradorDe(E, g.o))
                    X.anadirOradores(E, [{ nombre: g.o, nums: [g.n], cong: apuntarCong(E, nueva?.valor() || "") }]);
                guardar(E);
                dd.cerrar();
                const deFuera = g.f > hoy && !!X.oradorDe(E, g.o)?.cong;
                toast(t("Discurso puesto: {f}.", { f: fecha(g.f) }), deFuera ? { accion: { texto: t("Invitar"), fn: () => invitar({ nombre: g.o, f: g.f, n: Number(g.n) || 0 }) } } : {});
                refrescar();
            } }];
    if (g.id)
        pie.unshift({ texto: t("Borrar"), clase: "peligro", accion: (dd) => {
                const E = datos();
                E.dados = E.dados.filter((y) => y.id !== g.id);
                guardar(E);
                dd.cerrar();
                refrescar();
            } });
    dialogo({ titulo: g.id ? t("Discurso") : t("Poner discurso"), cuerpo, pie, lateral: g.id ? `.disc-fila[data-id="${g.id}"]` : true, clase: "disc-dlg" });
    pintaOrador();
    pinta();
}
// ---------------------------------------------------------------- añadir bosquejos (archivos)
async function textoPdf(u8) {
    const { pdfjs } = await import("../comun/pdfs.js");
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: u8 }).promise;
    let out = "";
    for (let i = 1; i <= doc.numPages; i++) {
        const c = await (await doc.getPage(i)).getTextContent();
        let y = null;
        for (const it of c.items) {
            const yy = it.transform ? Math.round(it.transform[5]) : y;
            if (y !== null && yy !== null && Math.abs(yy - y) > 2)
                out += "\n";
            else if (y !== null && out && !out.endsWith(" "))
                out += " ";
            out += it.str;
            y = yy;
            if (it.hasEOL) {
                out += "\n";
                y = null;
            }
        }
        out += "\f";
    }
    return out;
}
/** Bosquejos que hay en un archivo. */
export async function leerArchivo(archivo) {
    const nombre = archivo.name || "";
    const ext = (nombre.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || "";
    const u8 = await leerBytes(archivo);
    if (ext === "jwpub") {
        const fuera = leerZip(u8);
        const dentro = fuera.find((f) => f.nombre === "contents");
        const z = dentro ? leerZip(await dentro.bytes()) : fuera;
        const db = z.find((f) => /\.db$/i.test(f.nombre));
        if (!db)
            throw new Error("jwpub sin base de datos");
        return X.bosquejosDeJwpub(X.leerSqlite(await db.bytes()));
    }
    let txt = "";
    if (ext === "pdf")
        txt = await textoPdf(u8);
    else if (ext === "docx") {
        const f = leerZip(u8).find((x) => x.nombre === "word/document.xml");
        txt = f ? X.textoDocx(new TextDecoder().decode(await f.bytes())) : "";
    }
    else {
        const s = new TextDecoder(/[�]/.test(new TextDecoder().decode(u8.subarray(0, 4000))) ? "windows-1252" : "utf-8").decode(u8);
        txt = ext === "rtf" || s.startsWith("{\\rtf") ? X.textoRtf(s) : ext === "brl" || ext === "brf" ? X.textoBrl(s) : s;
    }
    return X.bosquejosDeTexto(txt, nombre);
}
async function anadirBosquejos() {
    const v = await menuOpciones(t("Añadir bosquejos"), [
        { valor: "arch", icono: "subir", color: COLOR, titulo: t("Desde archivos"), texto: t("jwpub, PDF, Word (docx), RTF o braille (brl). Puedes elegir varios a la vez.") },
        { valor: "mano", icono: "texto", color: "#5c6b73", titulo: t("Escribir o pegar la lista"), texto: t("Una línea por bosquejo: número y título.") },
    ]);
    if (v === "mano")
        return escribirLista();
    if (v !== "arch")
        return;
    const archivos = await elegirArchivo(".jwpub,.pdf,.docx,.rtf,.brl,.brf,.txt", true);
    if (!archivos || !archivos.length)
        return;
    const fin = cargando(t("Leyendo los bosquejos…"));
    const todos = [], fallos = [];
    for (const a of archivos) {
        try {
            const l = await leerArchivo(a);
            if (!l.length)
                fallos.push(a.name);
            for (const x of l) {
                const i = todos.findIndex((y) => y.n === x.n);
                if (i >= 0) {
                    if (x.t)
                        todos[i] = x;
                }
                else
                    todos.push(x);
            }
        }
        catch (e) {
            console.warn(e);
            fallos.push(a.name);
        }
    }
    fin();
    todos.sort((a, b) => a.n - b.n);
    revisarBosquejos(todos, fallos);
}
function escribirLista() {
    const cuerpo = el(`<div class="disc-ver"><p class="suave" style="margin-top:0">${esc(t("Una línea por bosquejo, con el número y el título. Por ejemplo: «12. El título del bosquejo»."))}</p>
    <textarea rows="10" data-c="l"></textarea></div>`);
    dialogo({ titulo: t("Escribir la lista"), cuerpo, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Siguiente"), clase: "acento", accion: (d) => {
                    const l = X.bosquejosDeTexto($("textarea", cuerpo).value);
                    const lineas = $("textarea", cuerpo).value.split("\n").map((s) => s.match(/^\s*(\d{1,3})\s*[.):\-–]?\s*(.+)$/)).filter(Boolean).map((m) => ({ n: Number(m[1]), t: m[2].trim() }));
                    const r = l.length >= lineas.length ? l : lineas;
                    if (!r.length) {
                        toast(t("No he encontrado ningún número."));
                        return;
                    }
                    d.cerrar();
                    revisarBosquejos(r, []);
                } }] });
}
function revisarBosquejos(lista, fallos) {
    const D = datos();
    if (!lista.length) {
        mensaje(t("No he encontrado bosquejos"), t("No he podido sacar el número y el título de: {a}. Prueba con otro archivo o escribe la lista a mano.", { a: fallos.join(", ") || "—" }));
        return;
    }
    const nuevos = lista.filter((x) => !D.lista.some((b) => b.n === x.n)).length;
    const cuerpo = el(`<div class="disc-ver"><p style="margin-top:0">${esc(t("He encontrado {n} bosquejos ({m} nuevos). Revisa los títulos antes de guardar:", { n: lista.length, m: nuevos }))}</p>
    ${fallos.length ? `<div class="disc-aviso naranja">${ico("error")}<span>${esc(t("No he podido leer: {a}", { a: fallos.join(", ") }))}</span></div>` : ""}
    <div class="disc-rev"></div></div>`);
    const z = $(".disc-rev", cuerpo);
    for (const x of lista)
        z.appendChild(el(`<label class="disc-rfila"><input type="checkbox" checked data-n="${x.n}"><span class="disc-num">${x.n}</span>
    <input type="text" value="${esc(x.t)}" data-t="${x.n}"></label>`));
    dialogo({ titulo: t("Añadir bosquejos"), cuerpo, ancho: true, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const E = datos();
                    const sel = $$("[data-n]", cuerpo).filter((c) => /** @type {HTMLInputElement} */ c.checked).map((c) => ({ n: Number(c.dataset.n), t: /** @type {ControlFormulario} */ $(`[data-t="${c.dataset.n}"]`, cuerpo).value.trim() }));
                    const n = X.anadirBosquejos(E, sel);
                    guardar(E);
                    d.cerrar();
                    toast(t("Guardados: {n} nuevos, {m} actualizados.", { n, m: sel.length - n }));
                    estado.pest = "bosquejos";
                    ir("discursos", "bosquejos");
                } }] });
}
// ---------------------------------------------------------------- Excel de la congregación
/** Oradores de un archivo (Excel, CSV, LibreOffice, Word, PDF, foto…): las tablas que tenga y, si no, el texto. */
async function oradoresDeLista(a) {
    const fin = cargando(t("Leyendo el archivo…"));
    let l;
    try {
        l = await leerLista(a);
    }
    catch (e) {
        fin();
        console.warn(e);
        mensaje(t("No he podido leer el archivo"), e.motivo === "xls" ? t("Es un Excel antiguo (.xls). Ábrelo y guárdalo como «Libro de Excel (.xlsx)» y prueba otra vez.")
            : e.motivo === "doc" ? t("Es un Word antiguo (.doc). Ábrelo y guárdalo como «Documento de Word (.docx)» y prueba otra vez.")
                : t("Guárdalo como Excel (.xlsx) o CSV y prueba otra vez."));
        return null;
    }
    fin();
    const r = { bosquejos: [], oradores: [], dados: [] };
    for (const h of l.hojas) {
        const x = X.leerTabla(h);
        r.bosquejos.push(...x.bosquejos);
        r.oradores.push(...x.oradores);
        r.dados.push(...x.dados);
    }
    if (!r.oradores.length && !r.bosquejos.length && l.texto.trim())
        return X.oradoresDeTexto(l.texto);
    // el mismo orador en dos filas u hojas: uno solo, con todos sus bosquejos
    const junto = new Map();
    for (const o of r.oradores) {
        const k = L.clave(o.nombre);
        const y = junto.get(k);
        if (y) {
            y.nums = [...new Set([...y.nums, ...o.nums])];
            y.cong ||= o.cong;
        }
        else
            junto.set(k, { ...o });
    }
    r.oradores = [...junto.values()];
    return r;
}
async function importarExcel(yaElegido) {
    let r = yaElegido && Array.isArray(yaElegido.oradores) ? yaElegido : null;
    if (!r) {
        const a = yaElegido instanceof Blob ? yaElegido : await elegirArchivo(ACEPTA);
        if (!a)
            return;
        r = await oradoresDeLista(a);
        if (!r)
            return;
    }
    if (!r.oradores.length && !r.bosquejos.length) {
        mensaje(t("No he entendido la tabla"), t("Necesito una columna con el nombre de cada hermano y otra con los números de los bosquejos que tiene (o una fila por bosquejo con su número, el título y los hermanos)."));
        return;
    }
    const cuerpo = el(`<div class="disc-ver"><p style="margin-top:0">${esc(t("He encontrado {o} oradores, {b} títulos de bosquejos y {f} fechas.", { o: r.oradores.length, b: r.bosquejos.length, f: r.dados.length }))}</p>
    <div class="disc-rev"></div><p class="suave peq">${esc(t("Quita los que no sean oradores. Si un orador ya está, se le suman los bosquejos nuevos. No se borra nada."))}</p></div>`);
    const z = $(".disc-rev", cuerpo);
    // 1.0.98: se ve cada orador con su congregación y sus bosquejos, y se quitan los que sobren
    r.oradores.forEach((o, i) => z.appendChild(el(`<label class="disc-rfila disc-imp"><input type="checkbox" checked data-i="${i}">
    <span><b>${esc(o.nombre)}</b><span class="suave peq">${esc([o.cong || t("De tu congregación"), o.nums.length ? t("Bosquejos: {l}", { l: o.nums.join(", ") }) : t("sin bosquejos")].join(" · "))}</span></span></label>`)));
    dialogo({ titulo: t("Importar Excel"), cuerpo, ancho: true, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Importar"), clase: "acento", accion: (d) => {
                    const E = datos();
                    X.anadirBosquejos(E, r.bosquejos);
                    const nums = new Set(E.lista.map((b) => b.n));
                    const sel = $$("[data-i]", cuerpo).filter((c) => /** @type {HTMLInputElement} */ c.checked).map((c) => r.oradores[c.dataset.i]);
                    X.anadirBosquejos(E, sel.flatMap((o) => o.nums).filter((n) => !nums.has(n)).map((n) => ({ n, t: "" })));
                    const no = X.anadirOradores(E, sel);
                    const nd = X.anadirDados(E, r.dados);
                    for (const o of sel) {
                        const h = !o.cong && hermanoDe(o.nombre);
                        if (h && !h.discursos)
                            h.discursos = "dentro";
                    }
                    S.guardar("hermanos");
                    guardar(E);
                    d.cerrar();
                    toast(t("Importado: {o} oradores nuevos y {f} fechas.", { o: no, f: nd }));
                    estado.pest = "oradores";
                    ir("discursos", "oradores");
                } }] });
}
// ---------------------------------------------------------------- 1.0.92 borrar todo y añadir oradores de muchas formas
async function borrarTodo() {
    const v = await menuOpciones(t("Borrar bosquejos"), [
        { valor: "lista", icono: "papelera", color: "#8b2824", titulo: t("Quitar todos los bosquejos"), texto: t("Se vacía la lista de bosquejos. Los oradores y las fechas se quedan.") },
        { valor: "todo", icono: "papelera", color: "#8b2824", titulo: t("Empezar de cero"), texto: t("Se borran los bosquejos, las congregaciones con sus oradores y las fechas: Discursos queda como al principio.") },
    ]);
    if (!v)
        return;
    const antes = JSON.stringify(S.datos.cfg.discursos || X.vacio());
    const hAntes = S.datos.hermanos.lista.filter((h) => h.discursos).map((h) => [h, h.discursos]);
    if (!(await confirmar(v === "todo" ? t("¿Empezar de cero?") : t("¿Quitar todos los bosquejos?"), v === "todo" ? t("Se borra todo lo de Discursos. Puedes deshacerlo justo después.") : t("Se quitan los {n} bosquejos. Puedes deshacerlo justo después.", { n: datos().lista.length }), { si: t("Borrar"), peligro: true })))
        return;
    const fueraEsosDias = (si) => { for (const x of JSON.parse(antes).salidas || [])
        marcarFuera(x.o, x.f, si); };
    if (v === "todo") {
        fueraEsosDias(false);
        S.datos.cfg.discursos = X.vacio();
        for (const [h] of hAntes)
            h.discursos = "";
        S.guardar("hermanos");
    }
    else {
        const E = datos();
        E.lista = [];
        S.datos.cfg.discursos = E;
    }
    S.guardar("cfg");
    estado.pest = "programa";
    refrescar();
    toast(v === "todo" ? t("Discursos está vacío.") : t("Bosquejos quitados."), { ms: 9000, accion: { texto: t("Deshacer"), fn: () => {
                S.datos.cfg.discursos = JSON.parse(antes);
                for (const [h, x] of hAntes)
                    h.discursos = x;
                fueraEsosDias(true);
                S.guardar("hermanos");
                S.guardar("cfg");
                refrescar();
            } } });
}
async function anadirOradores() {
    const v = await menuOpciones(t("Añadir oradores"), [
        { valor: "congre", icono: "hermanos", color: COLOR, titulo: t("De tu congregación"), texto: t("Ancianos y siervos ministeriales: marca quién da discursos aquí y quién también fuera.") },
        { valor: "otra", icono: "persona", color: "#5c6b73", titulo: t("De otra congregación"), texto: t("Escribe su nombre, su congregación y sus bosquejos.") },
        { valor: "pegar", icono: "texto", color: "#5c6b73", titulo: t("Pegar nombres"), texto: t("Una línea por hermano. Si quieres, detrás los números de sus bosquejos.") },
        { valor: "archivo", icono: "subir", color: "#2c7a4b", titulo: t("Desde un archivo"), texto: t("Excel, CSV, LibreOffice, PDF, Word, texto o una foto de la lista.") },
    ]);
    if (v === "congre")
        deMiCongregacion();
    else if (v === "otra")
        editarOrador(null);
    else if (v === "pegar")
        pegarOradores();
    else if (v === "archivo")
        oradoresDeArchivo();
}
export function deMiCongregacion() {
    const hs = S.datos.hermanos.lista.filter((h) => !h.situacion && ["anciano", "siervo"].includes(h.privilegio || ""))
        .sort((a, b) => (a.privilegio === b.privilegio ? 0 : a.privilegio === "anciano" ? -1 : 1) || a.nombre.localeCompare(b.nombre));
    const cuerpo = el(`<div class="disc-ver"><p class="suave" style="margin-top:0">${esc(t("Lo mismo se cambia en la ficha de cada hermano (Hermanos › ficha › Reunión fin de semana)."))}</p><div class="disc-congre"></div></div>`);
    const z = $(".disc-congre", cuerpo);
    const elegido = new Map(hs.map((h) => [h, h.discursos || ""]));
    if (!hs.length)
        z.appendChild(el(`<p class="suave">${esc(t("No hay ancianos ni siervos ministeriales en Hermanos. Marca su privilegio en su ficha."))}</p>`));
    for (const h of hs) {
        const f = el(`<div class="disc-cfila"><span><b>${esc(h.nombre)}</b><span class="suave peq">${esc(t(h.privilegio === "anciano" ? "Anciano" : "Siervo ministerial"))}</span></span>
      <div class="segmento">${DA.map(([v, x]) => `<button data-v="${v}">${esc(t(v ? x : "No"))}</button>`).join("")}</div></div>`);
        const pinta = () => $$("button", f).forEach((b) => b.classList.toggle("activa", b.dataset.v === elegido.get(h)));
        $$("button", f).forEach((b) => b.onclick = () => { elegido.set(h, b.dataset.v); pinta(); });
        pinta();
        z.appendChild(f);
    }
    dialogo({ titulo: t("Oradores de tu congregación"), cuerpo, ancho: true, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const E = datos();
                    for (const [h, v] of elegido) {
                        h.discursos = v;
                        if (!v) {
                            const o = X.oradorDe(E, h.nombre);
                            if (o && !o.cong && !o.nums.length && !E.dados.some((g) => L.clave(g.o) === L.clave(h.nombre)))
                                E.oradores = E.oradores.filter((y) => y !== o);
                        }
                    }
                    S.guardar("hermanos");
                    guardar(X.sumarHermanos(E, S.datos.hermanos.lista));
                    d.cerrar();
                    estado.pest = "oradores";
                    ir("discursos", "oradores");
                } }] });
}
export function pegarOradores(cong = "") {
    const cuerpo = el(`<div class="disc-ver"><p class="suave" style="margin-top:0">${esc(t("Una línea por hermano. Detrás, si quieres, los números de los bosquejos que tiene. Por ejemplo: «Juan Pérez: 3, 17, 40»."))}</p>
    <textarea rows="9" data-c="l"></textarea></div>`);
    dialogo({ titulo: t("Pegar nombres"), cuerpo, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Siguiente"), clase: "acento", accion: (d) => {
                    const r = X.oradoresDeTexto($("textarea", cuerpo).value);
                    if (!r.oradores.length) {
                        toast(t("No he encontrado ningún nombre."));
                        return;
                    }
                    d.cerrar();
                    revisarOradores(r, cong);
                } }] });
}
export async function oradoresDeArchivo(cong = "") {
    const a = await elegirArchivo(ACEPTA);
    if (!a)
        return;
    const r = await oradoresDeLista(a);
    if (!r)
        return;
    if (!r.oradores.length) {
        mensaje(t("No he encontrado nombres"), t("Necesito una línea por hermano (y, si quieres, los números de sus bosquejos). Prueba a pegar los nombres."));
        return;
    }
    // una tabla con bosquejos, congregaciones o fechas se importa tal cual; una lista de nombres se revisa antes
    if (r.bosquejos.length || r.dados.length || r.oradores.some((o) => o.cong)) {
        if (cong)
            for (const o of r.oradores)
                o.cong ||= cong;
        return importarExcel(r);
    }
    revisarOradores(r, cong);
}
/** Antes de guardar: qué oradores salen, de qué congregación son, y quitar los que sobren. */
function revisarOradores(r, deCong = "") {
    const sc = selectorCong(datos(), deCong, t("Congregación"));
    const cuerpo = el(`<div class="disc-ver"><p style="margin-top:0">${esc(t("He encontrado {n} hermanos. Quita los que no sean oradores:", { n: r.oradores.length }))}</p>
    <div class="disc-cong"></div>
    <div class="disc-rev"></div></div>`);
    $(".disc-cong", cuerpo).appendChild(sc.nodo);
    const z = $(".disc-rev", cuerpo);
    r.oradores.forEach((o, i) => z.appendChild(el(`<label class="disc-rfila"><input type="checkbox" checked data-i="${i}"><span class="disc-num">${o.nums.length}</span>
    <input type="text" value="${esc(o.nombre)}" data-nom="${i}"></label>`)));
    dialogo({ titulo: t("Añadir oradores"), cuerpo, ancho: true, clase: "disc-dlg", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    if (sc.falta()) {
                        toast(t("Di de qué congregación es."));
                        return;
                    }
                    const E = datos(), cong = apuntarCong(E, sc.valor());
                    let sel = $$("[data-i]", cuerpo).filter((c) => /** @type {HTMLInputElement} */ c.checked).map((c) => ({ ...r.oradores[c.dataset.i], nombre: /** @type {ControlFormulario} */ $(`[data-nom="${c.dataset.i}"]`, cuerpo).value.trim(), cong }))
                        .filter((o) => o.nombre);
                    // quien ya está en otra congregación no se toca: puede ser otro hermano con el mismo nombre
                    const chocan = sel.filter((o) => chocaCong(E, o.nombre, cong));
                    sel = sel.filter((o) => !chocan.includes(o));
                    const nums = new Set(E.lista.map((b) => b.n));
                    X.anadirBosquejos(E, sel.flatMap((o) => o.nums).filter((n) => !nums.has(n)).map((n) => ({ n, t: "" })));
                    const n = X.anadirOradores(E, sel);
                    if (!cong)
                        for (const o of sel) {
                            const h = hermanoDe(o.nombre);
                            if (h && !h.discursos)
                                h.discursos = "dentro";
                        }
                    S.guardar("hermanos");
                    guardar(E);
                    d.cerrar();
                    toast([t("Añadidos: {n} oradores nuevos.", { n }), chocan.length ? t("Ya están en otra congregación y no los he tocado: {l}.", { l: chocan.map((o) => o.nombre).join(", ") }) : ""].filter(Boolean).join(" "), chocan.length ? { ms: 9000 } : {});
                    estado.pest = "oradores";
                    ir("discursos", "oradores");
                } }] });
}

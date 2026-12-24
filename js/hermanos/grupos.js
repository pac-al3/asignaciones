// 1.0.150 Grupos de la congregación: cuántos hay, quién va en cada uno, su responsable y su auxiliar.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast, conBarraAbajo } from "../comun/ui.js";
import { ir, refrescar } from "../app.js";
import * as PP from "../predicacion/ppoc-logica.js";
import * as G from "../comun/grupos-logica.js";
import { accesoVista as acceso } from "./permisos-hermanos.js";
/** Los grupos cuya lista se ha abierto o cerrado a mano (en el móvil empiezan cerradas). */
const abiertos = new Map();
const iniciales = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const cuantas = (n) => (n === 1 ? t("1 persona") : t("{n} personas", { n }));
const nombreCargo = (c) => (c === "resp" ? t("Responsable") : t("Auxiliar"));
const nombrePriv = (h) => (h.privilegio === "anciano" ? t("Anciano") : h.privilegio === "siervo" ? t("Siervo ministerial") : "");
const guardar = () => { S.guardar("hermanos", "cfg"); refrescarQuieto(); };
/** Vuelve a pintar sin saltar arriba. */
function refrescarQuieto() { const y = window.scrollY; refrescar(); window.scrollTo(0, y); }
/** Guarda cómo estaba todo, para «Deshacer». */
function recordar() {
    const antes = JSON.stringify(S.datos.cfg.grupos_campo || null);
    const de = S.datos.hermanos.lista.map((h) => [h, h.grupo_campo]);
    return { texto: t("Deshacer"), fn: () => {
            S.datos.cfg.grupos_campo = JSON.parse(antes) || undefined;
            for (const [h, g] of de)
                h.grupo_campo = g;
            guardar();
        } };
}
export function paginaGrupos(cont) {
    const cfg = S.datos.cfg, hs = G.enCongregacion(S.datos.hermanos.lista), n = PP.grupos(cfg).n;
    const sin = hs.filter((h) => !G.suGrupo(cfg, h));
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Grupos"))}</h1>
    <span class="suave peq">${esc(t("Quién va en cada grupo, su responsable y su auxiliar"))}</span></div></div>`));
    if (!hs.length) {
        const v = el(`<div class="carta vacio"><h2>${esc(t("Aún no hay hermanos"))}</h2><p>${esc(t("Añádelos primero en Hermanos y luego ponlos aquí en su grupo."))}</p>
      <button class="btn acento">${ico("hermanos")}<span>${esc(t("Ir a Hermanos"))}</span></button></div>`);
        $("button", v).onclick = () => ir("hermanos");
        cont.appendChild(v);
        return;
    }
    // 1.0.164: los grupos los cambia quien lleva las fichas; los demás los ven
    const todo = acceso().todo;
    if (!n) {
        cont.appendChild(todo ? empezar() : el(`<div class="carta vacio"><p>${esc(t("Los grupos los pone el responsable de la congregación."))}</p></div>`));
        return;
    }
    const cab = el(`<div class="carta gr-cab">
    <div class="gr-num"><span>${esc(t("Cuántos grupos hay"))}</span><div class="gr-pasos">
      <button type="button" data-a="menos" aria-label="${esc(t("Quitar un grupo"))}">−</button><b>${n}</b>
      <button type="button" data-a="mas" aria-label="${esc(t("Añadir un grupo"))}" ${n >= 30 ? "disabled" : ""}>+</button></div></div>
    <div class="gr-faltan ${sin.length ? "" : "listo"}">${sin.length
        ? `<span><b>${sin.length}</b> ${esc(sin.length === 1 ? t("está sin grupo") : t("están sin grupo"))}</span><button class="btn acento" data-a="colocar">${esc(t("Ponerlos en su grupo"))}</button>`
        : `${ico("check")}<span>${esc(t("Todos tienen su grupo"))}</span>`}</div></div>`);
    $("[data-a=menos]", cab).onclick = () => quitarUltimo(n);
    $("[data-a=mas]", cab).onclick = () => { G.cambiarNumero(cfg, S.datos.hermanos.lista, n + 1); guardar(); };
    if (sin.length)
        $("[data-a=colocar]", cab).onclick = () => colocarLista(sin);
    if (todo)
        cont.appendChild(cab);
    const rejilla = el(`<div class="gr-rejilla"></div>`);
    for (let i = 1; i <= n; i++)
        rejilla.appendChild(tarjeta(i, hs));
    cont.appendChild(rejilla);
}
/** La primera vez: solo se pregunta cuántos grupos hay. */
function empezar() {
    const c = el(`<div class="carta gr-empezar"><div class="gr-ico">${ico("grupos")}</div>
    <h2>${esc(t("¿Cuántos grupos hay?"))}</h2><p class="suave">${esc(t("Luego pones a cada uno en el suyo."))}</p><div class="gr-numeros"></div></div>`);
    for (let i = 1; i <= 12; i++) {
        const b = el(`<button type="button" class="gr-n" data-n="${i}">${i}</button>`);
        b.onclick = () => { G.cambiarNumero(S.datos.cfg, S.datos.hermanos.lista, i); guardar(); };
        $(".gr-numeros", c).appendChild(b);
    }
    return c;
}
async function quitarUltimo(n) {
    const dentro = S.datos.hermanos.lista.filter((h) => !h.situacion && G.suGrupo(S.datos.cfg, h) === n);
    if (dentro.length && !(await confirmar(t("Quitar el grupo {n}", { n }), dentro.length === 1
        ? t("Hay 1 persona en este grupo. Se quedará sin grupo.") : t("Hay {m} personas en este grupo. Se quedarán sin grupo.", { m: dentro.length }), { si: t("Quitar"), peligro: true })))
        return;
    const accion = recordar();
    G.cambiarNumero(S.datos.cfg, S.datos.hermanos.lista, n - 1);
    guardar();
    toast(t("Grupo {n} quitado.", { n }), { accion });
}
function tarjeta(n, hs) {
    const cfg = S.datos.cfg;
    const todos = hs.filter((h) => G.suGrupo(cfg, h) === n);
    const resp = G.conCargo(cfg, hs, "resp", n), aux = G.conCargo(cfg, hs, "aux", n);
    const demas = todos.filter((h) => h !== resp && h !== aux);
    const abierta = abiertos.get(n) ?? !conBarraAbajo();
    const c = el(`<section class="carta gr" data-g="${n}"><header><span class="gr-id">${n}</span><h2>${esc(t("Grupo {n}", { n }))}</h2><span class="suave peq">${esc(cuantas(todos.length))}</span></header>
    <div class="gr-cargos"></div><div class="gr-gente"></div>
    <button type="button" class="btn gr-anadir" data-a="anadir">${ico("mas1")}<span>${esc(t("Añadir al grupo"))}</span></button></section>`);
    for (const [cargo, h] of [["resp", resp], ["aux", aux]]) {
        const b = el(`<button type="button" class="gr-cargo ${h ? "" : "vacio"}" data-cargo="${cargo}"><span class="gr-av">${h ? esc(iniciales(h.nombre)) : ico("mas1")}</span>
      <span class="gr-quien"><small>${esc(nombreCargo(cargo))}</small><b>${esc(h ? h.nombre : t("Elegir"))}</b></span></button>`);
        b.onclick = () => elegirCargo(cargo, n, hs);
        $(".gr-cargos", c).appendChild(b);
    }
    const gente = $(".gr-gente", c);
    if (demas.length) {
        const ver = el(`<button type="button" class="gr-ver" aria-expanded="${abierta}"><span>${esc(resp || aux ? t("Los demás ({n})", { n: demas.length }) : t("En el grupo ({n})", { n: demas.length }))}</span>${ico("abajo")}</button>`);
        ver.onclick = () => { abiertos.set(n, !abierta); refrescarQuieto(); };
        gente.appendChild(ver);
        if (abierta)
            for (const h of demas) {
                const f = el(`<button type="button" class="gr-fila"><span>${esc(h.nombre)}</span><small>${esc(nombrePriv(h))}</small></button>`);
                f.onclick = () => mover(h);
                gente.appendChild(f);
            }
    }
    else if (!todos.length)
        gente.appendChild(el(`<p class="suave peq">${esc(t("Aún no hay nadie."))}</p>`));
    $("[data-a=anadir]", c).onclick = () => anadir(n, hs);
    if (!acceso().todo) {
        $("[data-a=anadir]", c).remove();
        for (const b of $$(".gr-cargo, .gr-fila", c))
            b.disabled = true;
        for (const b of $$(".gr-cargo.vacio b", c))
            b.textContent = t("Sin elegir");
        if (!acceso().privilegios)
            for (const s of $$(".gr-fila small", c))
                s.remove();
    }
    return c;
}
/** Un buscador que deja a la vista solo las filas que coinciden. */
function conBuscador(cuerpo, lista) {
    const q = el(`<input type="search" class="gr-buscar" placeholder="${esc(t("Buscar"))}" aria-label="${esc(t("Buscar"))}">`);
    q.oninput = () => { const x = L.clave(q.value); for (const f of $$("[data-nombre]", lista))
        f.classList.toggle("oculto", !!x && !L.clave(f.dataset.nombre).includes(x)); };
    cuerpo.append(q, lista);
}
const botonesGrupo = (n, actual, fn) => {
    const c = el(`<div class="gr-numeros peq"></div>`);
    for (let i = 1; i <= n; i++) {
        const b = el(`<button type="button" class="gr-n ${i === actual ? "activa" : ""}" data-n="${i}" aria-pressed="${i === actual}" aria-label="${esc(t("Grupo {n}", { n: i }))}">${i}</button>`);
        b.onclick = () => fn(i);
        c.appendChild(b);
    }
    return c;
};
/** La lista de los que no tienen grupo: se toca el número del suyo y se guarda al momento. */
function colocarLista(sin) {
    const cfg = S.datos.cfg, n = PP.grupos(cfg).n;
    const cuerpo = el(`<div class="gr-dlg"><p class="suave" style="margin:0 0 10px">${esc(t("Toca el número del grupo de cada uno. Se guarda al momento."))}</p></div>`);
    const lista = el(`<div class="gr-lista"></div>`);
    for (const h of sin) {
        const f = el(`<div class="gr-poner" data-nombre="${esc(h.nombre)}"><span class="gr-nom">${esc(h.nombre)}</span></div>`);
        const pinta = () => {
            const g = G.suGrupo(cfg, h);
            $(".gr-numeros", f)?.remove();
            f.classList.toggle("puesto", !!g);
            f.appendChild(botonesGrupo(n, g, (i) => { G.colocar(cfg, h, i === g ? 0 : i); S.guardar("hermanos", "cfg"); pinta(); $(`[data-n="${i}"]`, f).focus({ preventScroll: true }); }));
        };
        pinta();
        lista.appendChild(f);
    }
    conBuscador(cuerpo, lista);
    dialogo({ titulo: t("Poner a cada uno en su grupo"), cuerpo, clase: "sin-foco", pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: refrescarQuieto });
}
/** Añadir a varios a un grupo: primero los que no tienen; los de otro grupo se cambian. */
function anadir(n, hs) {
    const cfg = S.datos.cfg, sel = new Set();
    const cuerpo = el(`<div class="gr-dlg"></div>`), lista = el(`<div class="gr-lista"></div>`);
    const otros = hs.filter((h) => G.suGrupo(cfg, h) !== n);
    const d = dialogo({ titulo: t("Añadir al grupo {n}", { n }), cuerpo, clase: "sin-foco", pie: [{ texto: t("Cancelar") }, { texto: t("Añadir"), clase: "acento", accion: (x) => {
                    const accion = recordar(), m = sel.size;
                    for (const h of sel)
                        G.colocar(cfg, h, n);
                    x.cerrar();
                    guardar();
                    toast(m === 1 ? t("1 persona añadida al grupo {n}.", { n }) : t("{m} personas añadidas al grupo {n}.", { m, n }), { accion });
                } }] });
    const boton = $("button.acento", d.pie);
    const pinta = () => { boton.disabled = !sel.size; boton.textContent = sel.size ? t("Añadir ({n})", { n: sel.size }) : t("Añadir"); };
    for (const h of [...otros.filter((x) => !G.suGrupo(cfg, x)), ...otros.filter((x) => G.suGrupo(cfg, x))]) {
        const g = G.suGrupo(cfg, h);
        const f = el(`<label class="gr-marcar" data-nombre="${esc(h.nombre)}"><input type="checkbox"><span class="gr-nom">${esc(h.nombre)}</span><small>${esc(g ? t("Grupo {n}", { n: g }) : t("Sin grupo"))}</small></label>`);
        const i = $("input", f);
        i.onchange = () => { if (i.checked)
            sel.add(h);
        else
            sel.delete(h); pinta(); };
        lista.appendChild(f);
    }
    if (!otros.length)
        lista.appendChild(el(`<p class="suave">${esc(t("Ya están todos en este grupo."))}</p>`));
    conBuscador(cuerpo, lista);
    pinta();
}
/** Elegir responsable o auxiliar: primero los del grupo. */
function elegirCargo(cargo, n, hs) {
    const cfg = S.datos.cfg, actual = G.conCargo(cfg, hs, cargo, n);
    const cuerpo = el(`<div class="gr-dlg"></div>`), lista = el(`<div class="gr-lista"></div>`);
    const pueden = hs.filter(G.puedeLlevar);
    let d;
    const elegir = (h) => {
        const accion = recordar();
        G.ponerCargo(cfg, cargo, n, h);
        d.cerrar();
        guardar();
        toast(!h ? t("{c} del grupo {n}: nadie.", { c: nombreCargo(cargo), n }) : t("{c} del grupo {n}: {h}.", { c: nombreCargo(cargo), n, h: h.nombre }), { accion });
    };
    const bloque = (titulo, l) => {
        if (!l.length)
            return;
        lista.appendChild(el(`<h3 class="gr-tit">${esc(titulo)}</h3>`));
        for (const h of l) {
            const g = G.suGrupo(cfg, h), ca = G.cargoDe(cfg, h);
            const detalle = [nombrePriv(h), ca && !(ca.n === n && ca.cargo === cargo) ? t("{c} del grupo {n}", { c: nombreCargo(ca.cargo), n: ca.n }) : g && g !== n ? t("Grupo {n}", { n: g }) : ""].filter(Boolean).join(" · ");
            const b = el(`<button type="button" class="gr-elegir ${h === actual ? "activa" : ""}" data-nombre="${esc(h.nombre)}"><span class="gr-av">${esc(iniciales(h.nombre))}</span><span class="gr-quien"><b>${esc(h.nombre)}</b><small>${esc(detalle)}</small></span>${h === actual ? ico("check") : ""}</button>`);
            b.onclick = () => (h === actual ? d.cerrar() : elegir(h));
            lista.appendChild(b);
        }
    };
    const orden = (h) => ["anciano", "siervo"].indexOf(h.privilegio || "") + 1 || 3;
    const ordenados = [...pueden].sort((a, b) => orden(a) - orden(b) || a.nombre.localeCompare(b.nombre));
    bloque(t("De este grupo"), ordenados.filter((h) => G.suGrupo(cfg, h) === n));
    bloque(t("Los demás (pasan a este grupo)"), ordenados.filter((h) => G.suGrupo(cfg, h) !== n));
    if (!pueden.length)
        lista.appendChild(el(`<p class="suave">${esc(t("Pueden serlo los ancianos, los siervos ministeriales y los hermanos bautizados. Pon su privilegio en Hermanos."))}</p>`));
    conBuscador(cuerpo, lista);
    d = dialogo({ titulo: t("{c} del grupo {n}", { c: nombreCargo(cargo), n }), cuerpo, clase: "sin-foco",
        pie: actual ? [{ texto: t("Dejar sin elegir"), accion: () => elegir(null) }] : [] });
}
/** Al tocar a alguien: cambiarlo de grupo o darle un cargo. */
function mover(h) {
    const cfg = S.datos.cfg, g = G.suGrupo(cfg, h);
    const cuerpo = el(`<div class="gr-dlg"><h3 class="gr-tit">${esc(t("Cambiar de grupo"))}</h3></div>`);
    let d;
    const hacer = (fn, texto) => { const accion = recordar(); fn(); d.cerrar(); guardar(); toast(texto, { accion }); };
    cuerpo.appendChild(botonesGrupo(PP.grupos(cfg).n, g, (i) => (i === g ? d.cerrar()
        : hacer(() => G.colocar(cfg, h, i), t("{h}, al grupo {n}.", { h: h.nombre, n: i })))));
    const pie = el(`<div class="gr-acciones"></div>`);
    const boton = (icono, texto, fn) => { const b = el(`<button type="button" class="btn">${ico(icono)}<span>${esc(texto)}</span></button>`); b.onclick = fn; pie.appendChild(b); };
    if (G.puedeLlevar(h))
        for (const c of ["resp", "aux"])
            boton("persona", c === "resp" ? t("Hacer responsable") : t("Hacer auxiliar"), () => hacer(() => G.ponerCargo(cfg, c, g, h), t("{c} del grupo {n}: {h}.", { c: nombreCargo(c), n: g, h: h.nombre })));
    boton("salir", t("Quitar del grupo"), () => hacer(() => G.colocar(cfg, h, 0), t("{h}, sin grupo.", { h: h.nombre })));
    cuerpo.appendChild(pie);
    d = dialogo({ titulo: h.nombre, cuerpo, clase: "sin-foco" });
}

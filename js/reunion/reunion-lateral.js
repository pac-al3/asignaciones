import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, toast } from "../comun/ui.js";
import { refrescar } from "../app.js";
import { dialogoLimpieza } from "../servicios/servicios.js";
import { sincronizarOracionInicial } from "../comun/reparto-reunion.js";
import { chipPerfil, elegirPersona, rankingPersonas } from "./reunion.js";
const estado = { sel: null, hueco: 0, masAbierto: false };
let ctx = null;
let hoja = null;
const conHoja = () => window.matchMedia("(max-width: 1080px)").matches;
const lleno = (h) => !!String(h.dic[h.k] || "").trim();
const DATOS = "semana";
/** Al cambiar de semana o de mes no se queda elegida una parte de la anterior. */
export function soltarParte() { estado.sel = null; estado.hueco = 0; }
// ---------------------------------------------------------------- las partes de la semana
function filas(s) {
    const conAux = S.datos.cfg.sala_auxiliar !== false;
    const uno = (dic, k, rol, etq, falta = true) => ({ dic, k, rol, sala: "", etq, hace_falta: falta });
    const porSalas = (dic, rol, ayudante) => {
        const res = [];
        for (const [sala, k, k2, nombre] of [["P", "p", "p2", t("Auditorio principal")], ["A", "a", "a2", t("Sala auxiliar")]]) {
            const falta = sala === "P" || conAux;
            res.push({ dic, k, rol, sala, etq: ayudante ? `${nombre} · ${t("Estudiante")}` : nombre, hace_falta: falta });
            if (ayudante)
                res.push({ dic, k: k2, rol: "ayudante", sala, etq: `${nombre} · ${t("Ayudante")}`, con: k, hace_falta: falta });
        }
        return res;
    };
    let num = 0;
    const parte = (sec, dic, i, huecos) => ({ id: `${sec}:${i}`, titulo: dic.titulo, num: ++num, min: dic.min, parte: dic, lista: sec === "tesoros" ? undefined : s[sec], huecos });
    const inicio = [
        { id: "presidente", titulo: t("Presidente"), huecos: [uno(s, "presidente", "presidente", t("Presidente"))] },
        { id: "consejero", titulo: t("Consejero de la sala auxiliar"), huecos: [uno(s, "consejero", "consejero", t("Consejero de la sala auxiliar"), conAux)] },
    ];
    const tesoros = s.tesoros.map((x, i) => {
        const ti = L.sinAcentos(x.titulo).toLowerCase();
        return parte("tesoros", x, i, ti.includes("lectura") ? porSalas(x, "lectura", false) : [uno(x, "p", L.esPerlas(ti) ? "perlas" : "tesoros", "")]);
    });
    const maestros = s.maestros.map((x, i) => {
        const ayud = L.conAyudante(x.titulo);
        return parte("maestros", x, i, porSalas(x, ayud ? "demostracion" : L.detectarTipo(x.titulo) === "diria" ? "diria" : "discurso", ayud));
    });
    const vida = s.vida.map((x, i) => parte("vida", x, i, [uno(x, "p", L.esNecesidades(x.titulo) ? "necesidades" : "vida", "")]));
    if (!s.visita)
        vida.push({ id: "estudio", titulo: s.estudio.titulo || t("Estudio bíblico de la congregación"), parte: s.estudio,
            huecos: [uno(s.estudio, "conductor", "conductor", t("Conductor")), uno(s.estudio, "lector", "lector", t("Lector"))] });
    if (S.datos.cfg.oracion_final_en_reunion)
        vida.push({ id: "oracion-final", titulo: t("Oración final"),
            huecos: [uno(s, "oracion_final", "oracion", t("Oración de conclusión"))] });
    return { inicio, tesoros, maestros, vida };
}
const buscarFila = (s, id) => Object.values(filas(s)).flat().find((f) => f.id === id);
/** Cuántos nombres hacen falta esa semana y cuántos quedan por poner. */
export function contarHuecos(s) {
    const hs = Object.values(filas(s)).flat().flatMap((f) => f.huecos).filter((h) => h.hace_falta);
    return { vacios: hs.filter((h) => !lleno(h)).length, total: hs.length };
}
const primeroVacio = (f) => f.huecos.findIndex((h) => h.hace_falta && !lleno(h));
// ---------------------------------------------------------------- el programa
function nombresFila(f) {
    const v = (h) => (h ? String(h.dic[h.k] || "").trim() : "");
    const falta = `<span class="falta">${esc(t("Falta elegir"))}</span>`;
    const [h1, h2] = f.huecos;
    if (!lleno(h1))
        return h1.hace_falta ? falta : `<span class="suave">${esc(t("Sin poner"))}</span>`;
    let extra = "";
    if (h2?.rol === "ayudante")
        extra = v(h2) ? esc(t("con {n}", { n: v(h2) })) : `<span class="falta">${esc(t("Falta el ayudante"))}</span>`;
    if (h2?.rol === "lector")
        extra = v(h2) ? esc(t("Lector: {n}", { n: v(h2) })) : `<span class="falta">${esc(t("Falta el lector"))}</span>`;
    return `${esc(v(h1))}${extra ? `<small>${extra}</small>` : ""}`;
}
function reflejarOracionesServicios(s) {
    const sv = (S.datos.servicios[s.fecha] ||= {});
    const oraciones = [s.oracion_inicial || "", s.oracion_final || ""];
    if (JSON.stringify(sv.oracion || []) === JSON.stringify(oraciones))
        return;
    sv.oracion = oraciones;
    S.guardar("servicios");
}
function textoAuxiliar(f) {
    const aux = f.huecos.filter((h) => h.sala === "A");
    if (!aux.length)
        return "";
    const nombres = aux.map((h) => String(h.dic[h.k] || "").trim()).filter(Boolean);
    if (nombres.length)
        return esc(t("Sala auxiliar: {n}", { n: nombres.join(" / ") })) + (nombres.length < aux.length && aux[0].hace_falta ? ` · <span class="falta">${esc(t("falta alguien"))}</span>` : "");
    return aux[0].hace_falta ? `<span class="falta">${esc(t("Falta la sala auxiliar"))}</span>` : "";
}
function pintarFila(f) {
    const sub = [f.min ? esc(t("{n} min", { n: f.min })) : "", textoAuxiliar(f)].filter(Boolean).join(" · ");
    const b = el(`<button type="button" class="prog-fila ${estado.sel === f.id ? "sel" : ""}" data-sel="${f.id}" aria-pressed="${estado.sel === f.id}">
    <span class="pf-t">${f.num ? `${f.num}. ` : ""}${esc(f.titulo || t("Parte sin título"))}${sub ? `<small>${sub}</small>` : ""}</span>
    <span class="pf-q">${nombresFila(f)}</span>${ico("der")}</button>`);
    b.onclick = () => abrirParte(f.id);
    return b;
}
async function abrirParte(id) {
    if (!ctx || !(await ctx.puedoCambiar()))
        return;
    estado.sel = id;
    const f = buscarFila(ctx.s, id);
    estado.hueco = f ? Math.max(0, primeroVacio(f)) : 0;
    refrescar();
    if (conHoja())
        abrirHoja();
}
export function programaSemana(c, fecha, va) {
    const { s, p } = c;
    if (S.datos.cfg.oracion_final_en_reunion) {
        const cambioFinal = L.migrarOracionFinal(s, S.datos.servicios[s.fecha]);
        const cambioInicial = sincronizarOracionInicial(s, S.datos.cfg);
        if (cambioFinal || cambioInicial)
            S.guardarPrograma(p);
        reflejarOracionesServicios(s);
    }
    const f = filas(s);
    const caja = el(`<section class="carta prog-semana"><h2>${esc(fecha)}</h2></section>`);
    const canciones = (s.canciones || []).filter(Boolean).join(", ");
    const sinDatos = `<span class="falta">${esc(t("Falta"))}</span>`;
    const datos = el(`<button type="button" class="prog-fila pf-datos ${estado.sel === DATOS ? "sel" : ""}" data-sel="${DATOS}" aria-pressed="${estado.sel === DATOS}">
    <span class="pf-t">${esc(t("Lectura, canciones, limpieza y anuncios"))}
      <small>${esc(t("Lectura semanal"))}: ${esc(s.lectura_semanal || "") || sinDatos} · ${esc(t("Canciones"))}: ${esc(canciones) || sinDatos}</small></span>${ico("der")}</button>`);
    datos.onclick = () => abrirParte(DATOS);
    caja.append(datos, ...f.inicio.map(pintarFila));
    const tx = va === "va" ? ["Tresors de la Paraula de Déu", "Millora en la predicació", "Visquem com a cristians"]
        : ["Tesoros de la Biblia", "Seamos mejores maestros", "Nuestra vida cristiana"];
    const seccion = (titulo, color, lista, sec) => {
        caja.append(el(`<h3 class="prog-sec" style="--c:${color}">${esc(titulo)}</h3>`), ...lista.map(pintarFila));
        if (!sec)
            return;
        const mas = el(`<button type="button" class="btn peq enlace" data-a="anadir-${sec}">${ico("mas1")}<span>${esc(t("Añadir parte"))}</span></button>`);
        mas.onclick = async () => {
            if (!(await c.puedoCambiar()))
                return;
            s[sec].push(L.parte("", sec === "maestros" ? 4 : 10));
            S.guardarPrograma(p);
            abrirParte(`${sec}:${s[sec].length - 1}`);
        };
        caja.appendChild(mas);
    };
    seccion(tx[0], "var(--tes)", f.tesoros);
    seccion(tx[1], "var(--mae)", f.maestros, "maestros");
    seccion(tx[2], "var(--vida)", f.vida, "vida");
    if (s.visita)
        caja.appendChild(el(`<p class="suave" style="margin:12px 0 0">${esc(t("Esta semana, en lugar del estudio, el superintendente de circuito da su discurso."))}</p>`));
    return caja;
}
// ---------------------------------------------------------------- el lateral
/** Pone el lateral (o, en pantallas estrechas, el botón que lo abre) y devuelve lo que hay que añadir a la página. */
export function lateral(c, cambiable) {
    ctx = c;
    if (estado.sel && (!cambiable || (estado.sel !== DATOS && !buscarFila(c.s, estado.sel))))
        soltarParte();
    const aside = el(`<aside class="carta lateral" aria-label="${esc(t("Opciones"))}"></aside>`);
    rellenarLateral(aside);
    const boton = el(`<div class="lateral-abrir"><button type="button" class="btn acento" data-a="opciones-semana">${ico("menu")}<span>${esc(t("¿Qué quieres hacer?"))}</span></button></div>`);
    $("button", boton).onclick = () => { soltarParte(); refrescar(); abrirHoja(); };
    return { aside, boton };
}
/** Tras volver a pintar la página, la hoja abierta enseña lo mismo que ella. */
export function ponerHojaAlDia() { hoja?.pintar(); }
function rellenarLateral(cont) {
    if (!ctx)
        return;
    cont.replaceChildren(...(estado.sel ? panelParte(ctx, estado.sel) : panelOpciones(ctx)));
}
function abrirHoja() {
    if (hoja)
        return hoja.pintar();
    const cuerpo = el(`<div class="lateral en-hoja"></div>`);
    const d = dialogo({ titulo: "", cuerpo, clase: "hoja-lateral", alCerrar: () => {
            hoja = null;
            if (estado.sel) {
                soltarParte();
                refrescar();
            }
        } });
    const pintar = () => {
        rellenarLateral(cuerpo);
        // el título va en la cabecera de la hoja, que no se mueve al desplazar
        const h = cuerpo.querySelector(".lat-cab h2");
        $(".cab h2", d.velo).textContent = h?.textContent || "";
    };
    hoja = { d, pintar };
    pintar();
}
const cabecera = (titulo, sub, cerrar) => {
    const c = el(`<div class="lat-cab"><div><h2>${esc(titulo)}</h2>${sub ? `<p class="suave peq">${esc(sub)}</p>` : ""}</div>
    ${cerrar ? `<button type="button" class="lat-cerrar" aria-label="${esc(t("Volver a las opciones"))}" title="${esc(t("Volver a las opciones"))}">×</button>` : ""}</div>`);
    if (cerrar)
        $(".lat-cerrar", c).onclick = () => { soltarParte(); refrescar(); };
    return c;
};
const pulsarOpcion = (o) => () => {
    if (!hoja)
        return o.fn();
    hoja.d.cerrar(null);
    setTimeout(o.fn, 30); // la ventana siguiente, cuando esta ya se ha cerrado
};
function botonOpcion(o) {
    const b = el(`<button type="button" class="lat-op" data-a="${o.a}" style="--c:${o.color}" ${o.texto ? `title="${esc(o.texto)}"` : ""}>
    <span class="lat-ico">${ico(o.icono)}</span><span><b>${esc(o.titulo)}</b></span></button>`);
    b.onclick = pulsarOpcion(o);
    return b;
}
function panelOpciones(c) {
    const { ahora, cerca, resto } = c.opciones;
    const res = [cabecera(t("¿Qué quieres hacer?"), t("Toca una parte del programa para cambiarla."), false)];
    if (ahora) {
        const a = el(`<div class="lat-ahora"><small>${esc(t("Ahora toca"))}</small><b>${esc(ahora.titulo)}</b><p>${esc(ahora.texto)}</p>
      <button type="button" class="btn acento" data-a="${ahora.opcion.a}">${ico(ahora.opcion.icono)}<span>${esc(ahora.opcion.titulo)}</span></button></div>`);
        $("button", a).onclick = pulsarOpcion(ahora.opcion);
        res.push(a);
    }
    res.push(el(`<h3 class="lat-grupo">${esc(t("También puedes"))}</h3>`), ...cerca.map(botonOpcion));
    const mas = el(`<details class="lat-mas" ${estado.masAbierto ? "open" : ""}><summary><span><b>${esc(t("Más opciones"))}</b><small>${esc(t("Plantillas, diseño del PDF, borrar…"))}</small></span>${ico("abajo")}</summary></details>`);
    mas.append(...resto.map(botonOpcion));
    mas.ontoggle = () => { estado.masAbierto = mas.open; };
    res.push(mas);
    return res;
}
const campo = (etq, nodo) => { const c = el(`<label class="campo"><span>${esc(etq)}</span></label>`); c.appendChild(nodo); return c; };
/** Una casilla de texto que se guarda al escribir; al salir de ella se pone al día el programa. */
function casilla(p, valor, poner, atributos = `type="text"`) {
    const i = el(`<input ${atributos} value="${esc(valor ?? "")}">`);
    i.oninput = () => { poner(i.value); S.guardarPrograma(p); ponerFilasAlDia(); };
    return i;
}
/** Vuelve a pintar solo el programa, sin tocar el lateral (para no perder el cursor mientras se escribe). */
let repintarPrograma = null;
export function alEscribir(fn) { repintarPrograma = fn; }
const ponerFilasAlDia = () => repintarPrograma?.();
function panelDatos({ p, s }) {
    const caja = el(`<div class="lat-campos"></div>`);
    caja.appendChild(campo(t("Lectura semanal"), casilla(p, s.lectura_semanal, (v) => { s.lectura_semanal = v; })));
    const can = el(`<div class="lat-canciones"></div>`);
    ["inicio", "mitad", "final"].forEach((n, k) => can.appendChild(casilla(p, s.canciones[k], (v) => { s.canciones[k] = v.trim(); }, `type="text" inputmode="numeric" placeholder="${esc(t(n))}" aria-label="${esc(t(n))}"`)));
    caja.appendChild(campo(t("Canciones (inicio, mitad y final)"), can));
    const limp = el(`<div class="lat-limpieza"></div>`);
    const grupos = el(`<button type="button" class="btn peq" data-a="grupos" title="${esc(t("Grupos de limpieza"))}">${ico("escoba")}<span>${esc(t("Grupos"))}</span></button>`);
    grupos.onclick = () => dialogoLimpieza(s.fecha);
    limp.append(casilla(p, s.limpieza, (v) => { s.limpieza = v; s.limpieza_auto = false; }), grupos);
    caja.appendChild(campo(t("Limpieza"), limp));
    const an = el(`<textarea rows="3" class="anuncios" placeholder="${esc(t("Uno por línea. Por ejemplo: el sábado hay limpieza general"))}"></textarea>`);
    an.value = s.anuncios || "";
    an.oninput = () => { s.anuncios = an.value; S.guardarPrograma(p); };
    caja.appendChild(campo(t("Anuncios"), an));
    return [cabecera(t("Datos de la semana"), "", true), caja];
}
function panelParte(c, id) {
    if (id === DATOS)
        return panelDatos(c);
    const f = buscarFila(c.s, id);
    if (!f)
        return panelOpciones(c);
    const res = [cabecera(f.titulo || t("Parte sin título"), f.min ? t("{n} min", { n: f.min }) : "", true)];
    estado.hueco = Math.min(estado.hueco, f.huecos.length - 1);
    if (f.huecos.length > 1) {
        const sitios = el(`<div class="lat-sitios"></div>`);
        f.huecos.forEach((h, i) => {
            const b = el(`<button type="button" class="lat-sitio ${i === estado.hueco ? "activa" : ""}" aria-pressed="${i === estado.hueco}"><small>${esc(h.etq)}</small>
        ${lleno(h) ? `<b>${esc(h.dic[h.k])}</b>` : `<b class="${h.hace_falta ? "falta" : "suave"}">${esc(h.hace_falta ? t("Falta elegir") : t("Sin poner"))}</b>`}</button>`);
            b.onclick = () => { estado.hueco = i; refrescar(); };
            sitios.appendChild(b);
        });
        res.push(sitios);
    }
    res.push(...quien(c, f, f.huecos[estado.hueco]));
    if (f.parte)
        res.push(el(`<h3 class="lat-grupo">${esc(t("Cambiar la parte"))}</h3>`), camposParte(c, f, f.parte));
    return res;
}
/** «¿Quién la hace?»: los que más tiempo llevan sin parte, y la lista entera a un toque. */
function quien(c, f, h) {
    const { p, s } = c;
    const sexo = h.con && h.dic[h.con] ? L.buscarHermano(S.datos.hermanos, h.dic[h.con])?.sexo : null;
    const poner = (nombre) => {
        h.dic[h.k] = nombre;
        if (S.datos.cfg.oracion_final_en_reunion && h.dic === s && (h.k === "presidente" || h.k === "oracion_final")) {
            sincronizarOracionInicial(s, S.datos.cfg);
            reflejarOracionesServicios(s);
        }
        S.guardarPrograma(p);
        const siguiente = nombre ? primeroVacio(f) : -1;
        if (siguiente >= 0)
            estado.hueco = siguiente;
        if (hoja && nombre && siguiente < 0)
            hoja.d.cerrar(null); // ya está todo: la hoja se cierra y se ve el programa
        else
            refrescar();
    };
    const actual = String(h.dic[h.k] || "").trim();
    const res = [el(`<h3 class="lat-grupo">${esc(h.rol === "ayudante" ? t("¿Quién ayuda?") : t("¿Quién la hace?"))}</h3>`)];
    if (actual) {
        const a = el(`<div class="lat-actual"><div><small>${esc(t("Ahora está"))}</small><b>${esc(actual)}</b></div>
      <button type="button" class="btn peq peligro" data-a="vaciar">${esc(t("Quitar"))}</button></div>`);
        $("button", a).onclick = () => poner("");
        res.push(a);
    }
    const otros = rankingPersonas(s, h.dic, h.k, h.rol, h.sala, sexo).filter((x) => L.clave(x.h.nombre) !== L.clave(actual));
    otros.slice(0, 3).forEach((x, i) => {
        const recomendado = i === 0 && !actual && x.info.estado === "libre";
        const b = el(`<button type="button" class="lat-persona ${recomendado ? "recomendada" : ""}"><i class="punto ${x.info.estado}"></i>
      <span><b>${esc(x.h.nombre)}</b><small>${esc(x.texto)}</small></span>
      ${recomendado ? `<span class="lat-chip">${esc(x.h.sexo === "M" ? t("Recomendada") : t("Recomendado"))}</span>` : ""}</button>`);
        b.onclick = () => poner(x.h.nombre);
        res.push(b);
    });
    if (!otros.length && !actual)
        res.push(el(`<p class="suave peq">${esc(t("Nadie puede hacer esta parte. Revisa en Hermanos quién puede hacer cada cosa."))}</p>`));
    const todos = el(`<button type="button" class="btn enlace peq" data-a="ver-todos">${ico("buscar")}<span>${esc(t("Ver todos o escribir un nombre"))}</span></button>`);
    todos.onclick = () => elegirPersona(p, s, h.dic, h.k, h.rol, h.sala, sexo).then((v) => { if (typeof v === "string")
        poner(v); });
    res.push(todos);
    return res;
}
function camposParte(c, f, parte) {
    const { p } = c;
    const caja = el(`<div class="lat-campos"></div>`);
    caja.appendChild(campo(t("Título"), casilla(p, parte.titulo, (v) => { parte.titulo = v; })));
    if (f.id === "estudio") {
        caja.appendChild(campo(t("Material"), casilla(p, parte.material, (v) => { parte.material = v; })));
        return caja;
    }
    caja.appendChild(campo(t("Minutos"), casilla(p, parte.min, (v) => { parte.min = Number(v || 0); }, `type="number" min="0"`)));
    const rol = f.huecos[0].rol;
    if (rol === "vida" || rol === "necesidades") {
        // ¿se usan micrófonos en esta parte? (quien lleva micros no puede hacerla)
        const mic = el(`<label class="check lat-mic"><input type="checkbox" ${L.usaMicros(rol, parte) ? "checked" : ""}> ${esc(t("Se usan micrófonos"))}</label>`);
        $("input", mic).onchange = (e) => { parte.micro = e.target.checked; S.guardarPrograma(p); };
        caja.appendChild(mic);
    }
    if (["demostracion", "discurso", "diria", "vida"].includes(rol)) {
        const para = el(`<div class="campo"><span>${esc(t("¿Para quién es esta parte?"))}</span></div>`);
        para.appendChild(chipPerfil(p, parte));
        caja.appendChild(para);
    }
    const lista = f.lista;
    if (lista && lista.length > 1) {
        const q = el(`<button type="button" class="btn peq enlace peligro" data-a="quitar-parte">${ico("papelera")}<span>${esc(t("Quitar esta parte"))}</span></button>`);
        q.onclick = () => {
            lista.splice(lista.indexOf(parte), 1);
            S.guardarPrograma(p);
            soltarParte();
            if (hoja)
                hoja.d.cerrar(null);
            refrescar();
            toast(t("He quitado la parte."), { accion: { texto: t("Deshacer"), fn: () => { if (S.deshacer())
                        refrescar(); } } });
        };
        caja.appendChild(q);
    }
    return caja;
}

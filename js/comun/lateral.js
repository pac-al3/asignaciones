// El lateral de los apartados de Preparar (1.0.135; antes, solo en Reunión). Sin tocar nada enseña todo lo que se puede hacer:
// «Ahora toca», «También puedes» y «Más opciones». En pantallas estrechas es una hoja que sube desde abajo.
import { t } from "../idiomas/i18n.js";
import { $, dialogo, el, esc, ico } from "./ui.js";
/** Qué hoja está abierta (solo en pantallas estrechas). */
let hoja = null;
let masAbierto = false;
export const conHoja = () => window.matchMedia("(max-width: 1000px)").matches;
export const hojaAbierta = () => hoja;
/** Reparte las opciones: primero «Ahora toca», después las que sirven en este momento y el resto, en «Más opciones». */
export function repartirOpciones(todas, ahora, tambien) {
    const cerca = tambien.map((k) => todas[k]).filter((o) => o && o.a !== ahora?.opcion.a);
    return { ahora, cerca, resto: Object.values(todas).filter((o) => o.a !== ahora?.opcion.a && !cerca.includes(o)) };
}
export function cabeceraLateral(titulo, sub, volver) {
    const c = el(`<div class="lat-cab"><div><h2>${esc(titulo)}</h2>${sub ? `<p class="suave peq">${esc(sub)}</p>` : ""}</div>
    ${volver ? `<button type="button" class="lat-cerrar" aria-label="${esc(t("Volver a las opciones"))}" title="${esc(t("Volver a las opciones"))}">×</button>` : ""}</div>`);
    if (volver)
        $(".lat-cerrar", c).onclick = volver;
    return c;
}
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
export function panelOpciones({ ahora, cerca, resto }, textos) {
    const res = [cabeceraLateral(t("¿Qué quieres hacer?"), textos.ayuda)];
    if (ahora) {
        const a = el(`<div class="lat-ahora"><small>${esc(t("Ahora toca"))}</small><b>${esc(ahora.titulo)}</b><p>${esc(ahora.texto)}</p>
      <button type="button" class="btn acento" data-a="${ahora.opcion.a}">${ico(ahora.opcion.icono)}<span>${esc(ahora.opcion.titulo)}</span></button></div>`);
        $("button", a).onclick = pulsarOpcion(ahora.opcion);
        res.push(a);
    }
    if (cerca.length)
        res.push(el(`<h3 class="lat-grupo">${esc(t("También puedes"))}</h3>`), ...cerca.map(botonOpcion));
    if (resto.length) {
        const mas = el(`<details class="lat-mas" ${masAbierto ? "open" : ""}><summary><span><b>${esc(t("Más opciones"))}</b><small>${esc(textos.ayudaMas)}</small></span>${ico("abajo")}</summary></details>`);
        mas.append(...resto.map(botonOpcion));
        mas.ontoggle = () => { masAbierto = mas.open; };
        res.push(mas);
    }
    return res;
}
/** Abre la hoja del lateral (o la pone al día si ya lo está). */
export function abrirHoja(contenido, alCerrar) {
    if (hoja)
        return hoja.pintar();
    const cuerpo = el(`<div class="lateral en-hoja"></div>`);
    const d = dialogo({ titulo: "", cuerpo, clase: "hoja-lateral", alCerrar: () => { hoja = null; alCerrar?.(); } });
    const pintar = () => {
        cuerpo.replaceChildren(...contenido());
        // el título va en la cabecera de la hoja, que no se mueve al desplazar
        $(".cab h2", d.velo).textContent = cuerpo.querySelector(".lat-cab h2")?.textContent || "";
    };
    hoja = { d, pintar };
    pintar();
}
/** El lateral y, para las pantallas estrechas, el botón que abre su hoja. */
export function crearLateral(contenido, abrir, ahora = null) {
    const aside = el(`<aside class="carta lateral" aria-label="${esc(t("Opciones"))}"></aside>`);
    aside.append(...contenido());
    const boton = el(`<div class="lateral-abrir"><button type="button" class="btn ${ahora ? "" : "acento"}" data-a="abrir-opciones">${ico("menu")}<span>${esc(ahora ? t("Opciones") : t("¿Qué quieres hacer?"))}</span></button></div>`);
    $("button", boton).onclick = abrir;
    // 1.0.166: lo que toca ahora, a un toque (antes había que abrir la hoja)
    if (ahora) {
        const b = el(`<button type="button" class="btn acento la-ahora">${ico(ahora.opcion.icono)}<span>${esc(ahora.opcion.titulo)}</span></button>`);
        b.onclick = () => ahora.opcion.fn();
        boton.prepend(b);
    }
    return { aside, boton };
}
/** Pone en la página el lateral con sus opciones y devuelve la columna donde va lo demás. */
export function conLateral(cont, opciones, textos) {
    const contenido = () => panelOpciones(opciones, textos);
    const { aside, boton } = crearLateral(contenido, () => abrirHoja(contenido), opciones.ahora);
    const columna = el(`<div class="lat-columna"></div>`);
    const dos = el(`<div class="con-lateral"></div>`);
    dos.append(columna, aside);
    cont.append(dos, boton);
    return columna;
}

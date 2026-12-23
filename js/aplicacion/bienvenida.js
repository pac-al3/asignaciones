// 1.0.167 La bienvenida para quien es nuevo en Atril. Son dos cosas:
//  · portada(): lo primero que se ve sin cuenta (qué es Atril y por dónde empezar).
//  · bienvenida(): ya dentro, una sola pantalla con dos preguntas (qué preparas y cómo lo quieres ver) y la salida:
//    ver lo básico con un ejemplo o entrar. Antes eran cinco ventanas seguidas y un recorrido entero.
import * as S from "../datos/store.js";
import * as N from "../datos/nube.js";
import { t, idiomaActual, ponerIdioma } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, esMovil, toast } from "../comun/ui.js";
import { modoElegido, hayModo, ponerModo } from "./tema.js";
import { guardarTareas, misTareas, textoTareas } from "../app.js";
// ---------------------------------------------------------------- ¿es nuevo este dispositivo?
const CONOCIDO = "asig.conocido";
export const marcarConocido = () => localStorage.setItem(CONOCIDO, "1");
/** Quien ya usó Atril aquí va directo a su correo y su contraseña; la portada es para quien llega por primera vez. */
export const esNuevoAqui = () => !localStorage.getItem(CONOCIDO) && !hayModo() && !S.datos.cfg.tutorial_visto && !S.datos.hermanos.lista.length;
// ---------------------------------------------------------------- idioma (antes de entrar no se podía elegir)
export function botonesIdioma(alCambiar) {
    const va = idiomaActual() === "va";
    const s = el(`<div class="segmento mini bv-idioma" role="group" aria-label="${esc(t("Idioma"))}">
    <button type="button" data-i="es" lang="es" class="${va ? "" : "activa"}" aria-pressed="${!va}">Castellano</button>
    <button type="button" data-i="va" lang="ca" class="${va ? "activa" : ""}" aria-pressed="${va}">Valencià</button></div>`);
    $$("[data-i]", s).forEach((b) => {
        b.onclick = () => {
            if (b.dataset.i === idiomaActual())
                return;
            S.datos.cfg.idioma = b.dataset.i;
            S.guardar("cfg");
            ponerIdioma(b.dataset.i);
            alCambiar();
        };
    });
    return s;
}
// ---------------------------------------------------------------- portada (sin cuenta)
/** El lado azul de la entrada: la marca y una muestra de cómo queda una semana preparada. */
export function ladoMarca() {
    const fila = (icono, color, titulo, estado) => `<div class="ent-fila"><span class="ini-ico" style="--c:${color}">${ico(icono)}</span>
    <span>${esc(titulo)}</span><span class="ent-ok">${ico("check")}${esc(estado)}</span></div>`;
    return el(`<section class="ent-marca"><div class="ent-logo"><img src="iconos/icono-192.png" alt="" width="44" height="44"><b>Atril</b></div>
    <div class="ent-lema"><h1>${esc(t("Las reuniones, preparadas entre todos"))}</h1>
      <p>${esc(t("El programa, las hojitas, los servicios y los territorios de tu congregación, en un solo sitio."))}</p></div>
    <div class="ent-muestra" aria-hidden="true"><b>${esc(t("Esta semana"))}</b>
      ${fila("reunion", "#2c5aa0", t("Programa"), t("Completo"))}
      ${fila("hojitas", "#2c7a4b", t("Hojitas"), t("Enviadas"))}
      ${fila("servicios", "#b5651d", t("Servicios"), t("Completos"))}</div></section>`);
}
/** Las tres formas de empezar. `elegir`: «cuenta», «nueva» o «entrar». */
export function opcionesPortada(elegir) {
    const op = (que, icono, titulo, texto) => `<button type="button" class="ent-op" data-e="${que}">
    <span class="ent-op-ico">${ico(icono)}</span><span class="esp"><b>${esc(titulo)}</b><span class="suave">${esc(texto)}</span></span>${ico("der")}</button>`;
    const c = el(`<div class="ent-inicio"><h2>${esc(t("¿Cómo quieres empezar?"))}</h2>
    ${op("cuenta", "hermanos", t("Mi congregación ya usa Atril"), t("Crea tu cuenta y el responsable te acepta."))}
    ${op("nueva", "mas1", t("Mi congregación es nueva en Atril"), t("Créala en un minuto y luego invita a los demás."))}
    <div class="ent-ya"><span>${esc(t("¿Ya tienes cuenta?"))}</span><button type="button" class="btn" data-e="entrar">${esc(t("Iniciar sesión"))}</button></div>
    <p class="ent-seguro">${ico("candado")}<span>${esc(t("Los datos se guardan cifrados: solo los ve tu congregación."))}</span></p></div>`);
    $$("[data-e]", c).forEach((b) => { b.onclick = () => elegir(b.dataset.e); });
    return c;
}
// ---------------------------------------------------------------- bienvenida (ya dentro)
const tareas = () => ({
    reunion: { icono: "reunion", color: "#2c5aa0", titulo: t("La reunión"), texto: t("El programa y quién hace cada parte") },
    hojitas: { icono: "hojitas", color: "#2c7a4b", titulo: t("Hojitas y recordatorios"), texto: t("Mandar a cada uno su asignación") },
    servicios: { icono: "servicios", color: "#b5651d", titulo: t("Servicios"), texto: t("Acomodadores, micros, vídeo y sonido") },
    territorios: { icono: "mapa", color: "#6b4f2a", titulo: t("Territorios"), texto: t("Entregarlos, recogerlos y el S-13") },
    discursos: { icono: "discurso", color: "#6d2e5b", titulo: t("Discursos públicos"), texto: t("Oradores y bosquejos") },
    ppoc: { icono: "carrito", color: "#c2410c", titulo: t("Predicación pública"), texto: t("Turnos y zonas de los carritos") },
    horas: { icono: "reloj", color: "#0e7490", titulo: t("Horas"), texto: t("Los informes de cada mes") },
});
const modos = () => [
    { k: "sencillo", titulo: t("Sencillo"), texto: t("Letra grande y pocos botones.") },
    { k: "normal", titulo: t("Normal"), texto: t("Lo de cada día a la vista.") },
    { k: "avanzado", titulo: t("Avanzado"), texto: t("Todo a la vista y atajos de teclado.") },
];
/** Un dibujo pequeño de cada modo: cuántas cosas se ven a la vez. */
const dibujo = (k) => {
    const n = { sencillo: 2, normal: 4, avanzado: 7 }[k];
    return `<span class="bv-dib ${k}" aria-hidden="true"><span class="bv-dib-menu">${"<i></i>".repeat(n)}</span><span class="bv-dib-pag">${"<i></i>".repeat(n)}</span></span>`;
};
const instalada = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const primerNombre = () => (N.nombreCuenta() || "").trim().split(/\s+/)[0] || "";
/** La bienvenida. Devuelve true si quiere ver lo básico con el ejemplo. `otraVez`: desde el tutorial (no cambia nada si se cierra). */
export function bienvenida({ otraVez = false } = {}) {
    return new Promise((ok) => {
        // 1.0.171: lo que hace cada uno lo elige él, pero si hay un responsable es solo una petición: hasta que la acepte no cambia nada
        const pedir = N.puedoPedir() && !N.yaPedi() && misTareas().length < N.TAREAS.length;
        const pasos = [...(N.mandaOtro() && !pedir ? [] : ["tareas"]), "modo", "listo"];
        const elegidas = new Set(pedir || S.datos.cfg.perfil ? misTareas() : []);
        const cambia = () => N.textoPermiso([...elegidas]) !== N.textoPermiso(misTareas());
        let modo = hayModo() ? modoElegido() : "normal", i = 0;
        const capa = el(`<div class="bv" role="dialog" aria-modal="true" aria-labelledby="bv-tit"><div class="bv-cab">
        <img src="iconos/icono-192.png" alt="" width="32" height="32"><div class="bv-pasos" role="img"></div><div class="bv-cab-der"></div></div>
      <div class="bv-cuerpo"><div class="bv-dentro"></div></div>
      <div class="bv-pie"><div class="bv-pie-dentro"></div></div></div>`);
        const dentro = $(".bv-dentro", capa), pie = $(".bv-pie-dentro", capa);
        const guardar = () => {
            if (pedir) {
                if (elegidas.size && cambia())
                    N.pedirTareas([...elegidas]).catch((e) => toast(t(e.message), { error: true }));
            }
            else if (pasos.includes("tareas"))
                guardarTareas(elegidas.size ? N.TAREAS.filter((k) => elegidas.has(k)) : [...N.TAREAS]);
            ponerModo(modo);
        };
        const cerrar = (ver, conservar = true) => {
            if (conservar)
                guardar();
            capa.remove();
            document.getElementById("app").inert = false;
            ok(ver);
        };
        const boton = (texto, clase, fn, a) => {
            const b = el(`<button type="button" class="btn ${clase}" data-a="${a}">${esc(texto)}</button>`);
            b.onclick = fn;
            pie.appendChild(b);
            return b;
        };
        const mover = (n) => { i = n; pintar(); $(".bv-cuerpo", capa).scrollTop = 0; $("#bv-tit", capa).focus(); };
        const cabeza = (titulo, texto) => `<h1 id="bv-tit" tabindex="-1">${esc(titulo)}</h1><p class="bv-texto">${esc(texto)}</p>`;
        const pasoTareas = () => {
            const n = primerNombre();
            dentro.innerHTML = `${n && !otraVez ? `<p class="bv-hola">${esc(t("Hola, {n}. Te damos la bienvenida.", { n }))}</p>` : ""}
        ${pedir ? cabeza(t("¿Qué vas a hacer en la congregación?"), t("Está marcado lo que ya puedes hacer. Si marcas algo más, se lo pido al responsable: hasta que lo acepte, no cambia nada."))
                : cabeza(t("¿Qué vas a preparar?"), t("Marca lo tuyo y verás solo eso. Lo puedes cambiar cuando quieras."))}
        <button type="button" class="bv-todo" data-a="todo"></button><div class="bv-tareas"></div>`;
            const caja = $(".bv-tareas", dentro), todo = $(".bv-todo", dentro);
            for (const [k, x] of Object.entries(tareas())) {
                const b = el(`<button type="button" class="bv-op" data-t="${k}"><span class="ini-ico" style="--c:${x.color}">${ico(x.icono)}</span>
          <span class="esp"><b>${esc(x.titulo)}</b><span class="suave">${esc(x.texto)}</span></span><span class="marca-sel">${ico("check")}</span></button>`);
                b.onclick = () => { if (!elegidas.delete(k))
                    elegidas.add(k); ver(); };
                caja.appendChild(b);
            }
            todo.onclick = () => { const todas = elegidas.size === N.TAREAS.length; elegidas.clear(); if (!todas)
                N.TAREAS.forEach((k) => elegidas.add(k)); ver(); };
            const seguir = boton(t("Seguir"), "acento grande", () => mover(i + 1), "sig");
            const ver = () => {
                $$("[data-t]", caja).forEach((b) => { const si = elegidas.has(b.dataset.t); b.classList.toggle("activa", si); b.setAttribute("aria-pressed", String(si)); });
                todo.textContent = elegidas.size === N.TAREAS.length ? t("Quitar todo") : t("Marcar todo");
                seguir.disabled = !elegidas.size;
            };
            ver();
        };
        const pasoModo = () => {
            const n = primerNombre();
            dentro.innerHTML = `${n && !otraVez && i === 0 ? `<p class="bv-hola">${esc(t("Hola, {n}. Te damos la bienvenida.", { n }))}</p>` : ""}
        ${cabeza(t("¿Cómo quieres ver Atril?"), t("Los tres hacen lo mismo: solo cambia cuánto ves a la vez."))}
        <div class="bv-modos" role="radiogroup" aria-labelledby="bv-tit"></div>`;
            const caja = $(".bv-modos", dentro);
            for (const m of modos()) {
                const b = el(`<button type="button" role="radio" class="bv-op bv-modo" data-modo="${m.k}">${dibujo(m.k)}
          <span class="esp"><b>${esc(m.titulo)}</b><span class="suave">${esc(m.texto)}</span>${m.k === "normal" ? `<span class="bv-rec">${esc(t("Recomendado"))}</span>` : ""}</span><span class="marca-sel">${ico("check")}</span></button>`);
                b.onclick = () => { modo = m.k; ver(); };
                caja.appendChild(b);
            }
            const ver = () => $$("[data-modo]", caja).forEach((b) => { const si = b.dataset.modo === modo; b.classList.toggle("activa", si); b.setAttribute("aria-checked", String(si)); });
            ver();
            if (i)
                boton(t("Atrás"), "grande", () => mover(i - 1), "atras");
            boton(t("Seguir"), "acento grande", () => mover(i + 1), "sig");
        };
        const pasoListo = () => {
            const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
            const instalar = instalada() ? "" : iOS ? t("Para tenerla como una app: Compartir › «Añadir a pantalla de inicio».")
                : esMovil() ? t("Para tenerla como una app: menú ⋮ › «Instalar aplicación».") : t("Para tenerla como un programa: el icono de instalar, en la barra de direcciones.");
            dentro.innerHTML = `<div class="bv-hecho">${ico("check")}</div>${cabeza(t("Todo listo"), t("Si quieres, te enseño lo básico con una congregación de ejemplo. Es un minuto y tus datos no se tocan."))}
        <ul class="bv-notas">${pedir && cambia() ? `<li class="bv-pide">${ico("candado")}<span>${esc(t("Le pido al responsable: {x}. Cuando lo acepte, te aparecerá solo.", { x: textoTareas(N.textoPermiso([...elegidas])) }))}</span></li>` : ""}
          <li>${ico("libro")}<span>${esc(t("El tutorial completo, por temas, está en «Más › Tutorial»."))}</span></li>
          ${instalar ? `<li>${ico("descargar")}<span>${esc(instalar)}</span></li>` : ""}</ul>`;
            dentro.classList.add("centro");
            boton(t("Entrar en Atril"), "grande", () => cerrar(false), "entrar");
            boton(t("Enséñame lo básico"), "acento grande", () => cerrar(true), "basico");
        };
        const pintar = () => {
            dentro.innerHTML = "";
            pie.innerHTML = "";
            dentro.className = "bv-dentro";
            const pasosEl = $(".bv-pasos", capa), der = $(".bv-cab-der", capa);
            pasosEl.innerHTML = pasos.map((_, k) => `<i class="${k <= i ? "si" : ""}"></i>`).join("");
            pasosEl.setAttribute("aria-label", t("Paso {a} de {b}", { a: i + 1, b: pasos.length }));
            der.innerHTML = "";
            if (!i)
                der.appendChild(botonesIdioma(pintar));
            if (otraVez) {
                const x = el(`<button type="button" class="btn enlace peq" data-a="cerrar">${esc(t("Cerrar"))}</button>`);
                x.onclick = () => cerrar(false, false);
                der.appendChild(x);
            }
            ({ tareas: pasoTareas, modo: pasoModo, listo: pasoListo }[pasos[i]]());
        };
        pintar();
        document.getElementById("capas").appendChild(capa);
        document.getElementById("app").inert = true; // lo de detrás no se toca con el teclado
        $("#bv-tit", capa).focus();
    });
}

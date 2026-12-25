// Tu perfil, arriba a la derecha: quién eres, con qué cuenta has entrado y, desde ahí, editar tu perfil,
// cambiar de cuenta o cerrar sesión.
import * as S from "../datos/store.js";
import * as N from "../datos/nube.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo } from "../comun/ui.js";
import { ir, elegirPerfil, perfil, PERFILES, textoTareas, misTareas, refrescar } from "../app.js";
import { quienSoy, elegirQuienSoy, hermanoDe } from "./yo.js";
export function miNombre() {
    return quienSoy() || (N.activo() ? (N.info().conf || {}).yo : "") || "";
}
export function iniciales(n) {
    const p = String(n || "").replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/).filter((x) => x.length > 1 || /\p{Lu}/u.test(x));
    if (!p.length)
        return "";
    return ((p[0][0] || "") + (p.length > 1 ? p[p.length > 2 ? 1 : p.length - 1][0] : "")).toUpperCase();
}
/** Un color fijo para cada nombre (el mismo en todos los dispositivos). */
function colorDe(n) {
    const C = ["#2350b0", "#1f7a5a", "#a2502a", "#6b3fa0", "#1d6f86", "#9a3b54", "#5a6b1f"];
    let h = 0;
    for (const c of String(n || ""))
        h = (h * 31 + c.codePointAt(0)) >>> 0;
    return C[h % C.length];
}
const avatar = (n, clase = "") => `<span class="avatar ${clase}" style="--c:${colorDe(n)}">${iniciales(n) ? esc(iniciales(n)) : ico("persona")}</span>`;
export function montarPerfil() {
    const cab = document.querySelector(".cabecera");
    if (!cab)
        return;
    let b = document.getElementById("perfil-btn");
    if (!b) {
        b = el(`<button class="perfil-btn" id="perfil-btn" aria-haspopup="menu" aria-expanded="false"></button>`);
        b.onclick = (e) => { e.stopPropagation(); abrirMenu(b); };
        cab.appendChild(b);
        N.alCambiar((x) => { if (x && x.yo)
            montarPerfil(); });
        window.addEventListener("atril-yo", () => montarPerfil());
        window.addEventListener("hashchange", () => montarPerfil());
    }
    const pintar = () => {
        const n = miNombre();
        b.innerHTML = `${avatar(n)}<span class="perfil-nombre">${esc(n ? n.split(/\s+/)[0] : t("Tu perfil"))}</span>`;
        b.title = n || t("Tu perfil");
        b.setAttribute("aria-label", t("Tu perfil"));
    };
    pintar();
}
let menuAbierto = null;
function cerrarMenu() {
    if (!menuAbierto)
        return;
    menuAbierto.remove();
    menuAbierto = null;
    const b = document.getElementById("perfil-btn");
    if (b)
        b.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", fuera, true);
    document.removeEventListener("keydown", tecla);
}
const fuera = (e) => { if (menuAbierto && !menuAbierto.contains(e.target) && !e.target.closest("#perfil-btn"))
    cerrarMenu(); };
const tecla = (e) => { if (e.key === "Escape")
    cerrarMenu(); };
function abrirMenu(b) {
    if (menuAbierto) {
        cerrarMenu();
        return;
    }
    const n = miNombre(), cuenta = N.conCuenta() ? N.correoCuenta() : "";
    const cong = S.datos.cfg.congregacion ? t("Congregación {c}", { c: S.datos.cfg.congregacion }) : "";
    const tareas = textoTareas(perfil() === "varios" ? misTareas().join("+") : perfil());
    const m = el(`<div class="perfil-menu" role="menu">
    <div class="pm-cab">${avatar(n, "grande")}<div class="pm-quien"><b>${esc(n || t("Sin nombre"))}</b>
      <span>${esc(cuenta || (N.activo() ? t("Sin cuenta: entras con el código") : t("Solo en este dispositivo")))}</span>
      ${cong ? `<span>${esc(cong)}</span>` : ""}</div></div>
    <div class="pm-tareas">${esc(N.esperando() ? t("Esperando permiso") : t("Qué haces: {x}", { x: tareas }))}</div>
    <div class="pm-ops"></div></div>`);
    const ops = $(".pm-ops", m);
    const op = (icono, texto, fn, clase = "") => {
        const x = el(`<button class="pm-op ${clase}" role="menuitem">${ico(icono)}<span>${esc(texto)}</span></button>`);
        x.onclick = () => { cerrarMenu(); fn(); };
        ops.appendChild(x);
    };
    // 1.0.87: «Elegir mi nombre» está aquí (ya no sale el recuadro «¿Quién eres?» en Esta semana)
    if (!quienSoy() && S.datos.hermanos.lista.length)
        op("hermanos", t("Elegir mi nombre"), () => elegirQuienSoy(() => { montarPerfil(); refrescar(); }));
    // 1.0.164: cada uno pone cuándo puede y qué días sale en la predicación, sin buscarse en la lista
    const mio = hermanoDe(quienSoy());
    if (mio)
        op("calendario", t("Mi disponibilidad"), async () => { const H = await import("../hermanos/hermanos.js"); H.ficha(mio, "cuando"); });
    op("persona", t("Editar perfil"), editarPerfil);
    op("ojo", t("Tamaño de todo"), async () => { const M = await import("./mas.js"); M.elegirTamano(); });
    if (N.conCuenta()) {
        op("candado", t("Cambiar la contraseña"), async () => { const M = await import("../datos/contrasena.js"); M.pedirCambiarContrasena(); });
        op("hermanos", t("Cambiar de cuenta"), async () => { const E = await import("../datos/enlinea.js"); E.pedirCerrarSesion({ cambiar: true }); });
        op("salir", t("Cerrar sesión"), async () => { const E = await import("../datos/enlinea.js"); E.pedirCerrarSesion(); }, "peligro");
        op("papelera", t("Eliminar mi cuenta"), async () => { const E = await import("../datos/enlinea.js"); E.pedirEliminarCuenta(); }, "peligro");
    }
    else if (N.activo() && !N.esperando()) {
        op("candado", t("Crear mi cuenta"), () => { ir("enlinea"); setTimeout(() => { const c = document.querySelector(".cuenta"); if (c) {
            c.scrollIntoView({ behavior: "smooth", block: "center" });
            const i = c.querySelector("input");
            if (i)
                i.focus();
        } }, 400); });
    }
    document.getElementById("capas").appendChild(m);
    const r = b.getBoundingClientRect();
    // 1.0.87: en el ordenador el botón está abajo a la izquierda: el menú se abre hacia arriba (antes quedaba fuera de la pantalla)
    if (r.top > window.innerHeight / 2)
        m.style.bottom = Math.round(window.innerHeight - r.top + 8) + "px";
    else
        m.style.top = Math.round(r.bottom + 8) + "px";
    if (r.left < window.innerWidth / 2)
        m.style.left = Math.max(8, Math.round(r.left)) + "px";
    else
        m.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + "px";
    menuAbierto = m;
    b.setAttribute("aria-expanded", "true");
    setTimeout(() => { document.addEventListener("click", fuera, true); document.addEventListener("keydown", tecla); }, 0);
    const primero = $(".pm-op", m);
    if (primero)
        primero.focus({ preventScroll: true });
}
/** Editar perfil: quién eres, qué haces en la app y cómo se ve. */
function editarPerfil() {
    const n = miNombre();
    const P = PERFILES[perfil()] || PERFILES.todo;
    const cuerpo = el(`<div class="editar-perfil">
    <div class="ep-cab">${avatar(n, "grande")}<div><b>${esc(n || t("Sin nombre"))}</b>
      ${N.conCuenta() ? `<div class="suave peq">${esc(N.correoCuenta())}</div>` : ""}</div></div>
    <button class="ep-fila" data-a="nombre">${ico("persona")}<span><b>${esc(t("Quién eres"))}</b><span class="suave peq">${esc(n ? t("Eres {n} en la lista de hermanos", { n }) : t("Elige tu nombre en la lista de hermanos"))}</span></span>${ico("der")}</button>
    <button class="ep-fila" data-a="tareas">${ico(P.icono)}<span><b>${esc(t("Qué hago en la app"))}</b><span class="suave peq">${esc(textoTareas(perfil() === "varios" ? misTareas().join("+") : perfil()))}</span></span>${ico("der")}</button>
    <button class="ep-fila" data-a="tema">${ico("luna")}<span><b>${esc(t("Apariencia"))}</b><span class="suave peq">${esc(t("Clara, oscura o como el dispositivo"))}</span></span>${ico("der")}</button>
  </div>`);
    const d = dialogo({ titulo: t("Tu perfil"), cuerpo, pie: [{ texto: t("Cerrar"), valor: null }] });
    const despues = () => { montarPerfil(); refrescar(); };
    $("[data-a=nombre]", cuerpo).onclick = () => {
        d.cerrar();
        if (!S.datos.hermanos.lista.length) {
            const nuevo = prompt(t("Tu nombre"), n || "");
            if (nuevo && nuevo.trim()) {
                S.datos.cfg.soy = nuevo.trim();
                S.guardar("cfg");
                if (N.activo())
                    N.cambiarMiNombre(nuevo.trim()).catch(() => { });
                despues();
            }
            return;
        }
        elegirQuienSoy(despues);
    };
    $("[data-a=tareas]", cuerpo).onclick = async () => { d.cerrar(); await elegirPerfil(); despues(); };
    $("[data-a=tema]", cuerpo).onclick = async () => { d.cerrar(); const M = await import("./mas.js"); M.elegirTema(); };
}

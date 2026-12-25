// Piezas de interfaz: escapar texto, crear elementos, diálogos, avisos flotantes, iconos, archivos.
import { t } from "../idiomas/i18n.js";

export const esc = (s: any) => String(s ?? "").replace(/[&<>"']/g, (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c]));
import type { ElementoDePlantilla, ElementoDeSelector } from "../../tipos/dom.js";
export function el<T extends string>(html: T): ElementoDePlantilla<T> {
  const tpl = document.createElement("template");
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild as ElementoDePlantilla<T>;
}
export function $<T extends string>(sel: T, raiz: ParentNode = document): ElementoDeSelector<T> {
  return raiz.querySelector(sel) as ElementoDeSelector<T>;
}
export function $$<T extends string>(sel: T, raiz: ParentNode = document): ElementoDeSelector<T>[] {
  return [...raiz.querySelectorAll(sel)] as ElementoDeSelector<T>[];
}

// ---------------------------------------------------------------- iconos (trazos simples)
const P = {
  // Reunión: un orador en la plataforma, ante el atril
  reunion: '<circle cx="12" cy="4.6" r="2.1"/><path d="M8.6 10.6c.5-1.6 1.8-2.6 3.4-2.6s2.9 1 3.4 2.6"/><path d="M5 11h14l-1.6 3.2H6.6z"/><path d="M9.5 14.2V20M14.5 14.2V20M7 20.5h10"/>',
  // Hojitas: la S-89, con sus renglones y las dos casillas de la sala
  hojitas: '<rect x="4.5" y="3" width="15" height="18" rx="1.8"/><path d="M8 6.8h8"/><path d="M7.5 10h9M7.5 12.8h9M7.5 15.6h5" stroke-width="1.4"/><rect x="7.5" y="17.6" width="2" height="2" rx=".3" stroke-width="1.3"/><rect x="12.5" y="17.6" width="2" height="2" rx=".3" stroke-width="1.3"/>',
  grupos: '<circle cx="12" cy="7" r="3"/><path d="M7 19c.4-4 2.4-6 5-6s4.6 2 5 6z"/><circle cx="4.8" cy="10" r="2"/><path d="M2 18c.1-2.4 1-4 2.8-4"/><circle cx="19.2" cy="10" r="2"/><path d="M22 18c-.1-2.4-1-4-2.8-4"/>',
  hermanos: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.3 6-5.3s5.4 1.9 6 5.3"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.6c2.6.2 4.4 1.9 5 4.9"/>',
  escudo: '<path d="M12 3l7.5 2.8v5.4c0 4.6-3.1 8.2-7.5 9.8-4.4-1.6-7.5-5.2-7.5-9.8V5.8L12 3z"/><path d="M8.8 12l2.3 2.3 4.2-4.4"/>',
  candado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  mas: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  descargar: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  pdf: '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/>',
  texto: '<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>',
  mas1: '<path d="M12 5v14M5 12h14"/>',
  hecho: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  izq: '<path d="M15 5l-7 7 7 7"/>',
  der: '<path d="M9 5l7 7-7 7"/>',
  varita: '<path d="M4 20L15 9M14 4v3M19 9h-3M17.5 5.5l-2 2M12 6.5l-1-1M18.5 12l-1-1"/>',
  deshacer: '<path d="M9 4.5 3.5 10 9 15.5"/><path d="M3.5 10H15a5.5 5.5 0 0 1 0 11h-4"/>',
  escoba: '<path d="M14 4l6 6M9 9l6 6M4 20l5-11 6 6-11 5z"/>',
  papelera: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  compartir: '<circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.2 11l7.6-3.8M8.2 13l7.6 3.8"/>',
  whatsapp: '<path d="M4 20l1.2-3.8A8 8 0 1 1 8 19z"/><path d="M9 9.5c.3 2 2.4 4.2 4.6 4.6l1.2-1.1 1.6.8-.4 1.6c-3.4.6-8.2-4-7.6-7.6l1.6-.4.8 1.6z"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  copia: '<path d="M4 7a3 3 0 0 1 3-3h7l6 6v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M8 13l3 3 5-6"/>',
  reloj: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  // 1.0.177 Modo reunión: la pantalla con cada parte
  modo: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M10.2 7.6v5.3l4.3-2.65zM12 16.5V20M8 20h8"/>',
  // 1.0.156 Mis horas: el calendario con su reloj
  horas: '<path d="M20.5 10.5V7A2 2 0 0 0 18.5 5h-13a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H11"/><path d="M3.5 10H13M8 3v4M16 3v4"/><circle cx="17" cy="17" r="4.5"/><path d="M17 14.8V17l1.5 1"/>',
  // 1.0.90 Discursos: un bocadillo de diálogo con las líneas del bosquejo
  carrito: '<path d="M7 3h10v12H7z"/><path d="M9.5 6.5h5M9.5 9.5h5"/><path d="M8 15l-1.5 4M16 15l1.5 4"/><circle cx="6.5" cy="20" r="1.3"/><circle cx="17.5" cy="20" r="1.3"/>',
  discurso: '<path d="M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-4 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 8h8M8 11.5h5"/>',
  barras: '<path d="M4 20h16"/><path d="M6 20V10M10 20V5M14 20v-8M18 20v-12"/>',
  grafica: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  ojo: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  error: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  movil: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
  idioma: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  buscar: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  persona: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-4 3.6-6 7-6s6.2 2 7 6"/>',
  tabla: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16M15 4v16"/>',
  conmemoracion: '<path d="M3 3h8.2l-.5 4.1a3.6 3.6 0 0 1-7.2 0z"/><path d="M3.4 6h7.4"/><path d="M7.1 10.9v9.6M4.3 20.5h5.6"/><ellipse cx="17.3" cy="13.6" rx="4.7" ry="2.5"/><path d="M12.6 13.6v1.5c0 1.4 2.1 2.5 4.7 2.5s4.7-1.1 4.7-2.5v-1.5"/><path d="M12.3 20.5h10"/>',
  inicio: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-6h4v6"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  abajo: '<path d="M7 10l5 5 5-5"/>',
  arriba: '<path d="M7 14l5-5 5 5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  lista: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  imprimir: '<path d="M7 9V3h10v6M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7"/>',
  correo: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  atalaya: '<path d="M7 21l1.4-11h7.2L17 21M6.5 10h11V6.5h-11zM8 6.5L12 3l4 3.5M7.7 15.5h8.6"/>',
  libro: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M19 19v2H6"/><path d="M9 8h6M9 11h4"/>',
  subir: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
  servicios: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
  salir: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>',
  luna: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  nube: '<path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.6 1.5A3.75 3.75 0 0 1 17.5 18z"/>',
  balanza: '<path d="M12 4v16M7 20h10M5 7h14M12 4l-1 3h2z"/><path d="M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>',
  estrella: '<path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.8z"/>',
  campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  // Territorios: un plano doblado en tres
  plano: '<path d="M4 4h16v16H4z"/><path d="M4 11l6-2 3 5 7-3M10 9V4M13 14l-2 6"/>',
  mapa: '<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  recortar: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>',
  devolver: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
};
export function ico(n: any, extra: string = "") {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${(P as Record<string, any>)[n] || ""}</svg>`;
}

// ---------------------------------------------------------------- diálogos
/** @typedef {{ velo: HTMLElement, cuerpo: HTMLElement, pie: HTMLElement, cerrar: (valor?: unknown) => void }} Dialogo */
/** @typedef {{ texto: string, clase?: string, icono?: string, valor?: unknown, accion?: (d: Dialogo) => unknown }} BotonDialogo */
/** @typedef {{ titulo?: string, cuerpo?: string | Node, pie?: BotonDialogo[], ancho?: boolean, alCerrar?: (valor: unknown) => void, clase?: string }} OpcionesDialogo */
const pila: any[] = [];
/** @param {OpcionesDialogo} [opciones] @returns {Dialogo} */
export function dialogo({ titulo = "", cuerpo = "", pie = [], ancho = false, alCerrar = undefined, clase = "", lateral = false }: OpcionesDialogo = {}) {
  const velo = el(`<div class="velo" role="dialog" aria-modal="true">
    <div class="dialogo ${ancho ? "ancho" : ""} ${clase}">
      <div class="cab"><h2>${esc(titulo)}</h2><button class="cerrar" aria-label="${esc(t("Cerrar"))}">×</button></div>
      <div class="cuerpo"></div>
      <div class="pie"></div>
    </div></div>`);
  const cuerpoEl = $(".cuerpo", velo), pieEl = $(".pie", velo);
  if (typeof cuerpo === "string") cuerpoEl.innerHTML = cuerpo;
  else if (cuerpo) cuerpoEl.appendChild(cuerpo);
  const cerrar = (valor?: any) => {
    if (!velo.isConnected) return;
    velo.remove();
    quitarDelHistorial(d);
    const i = pila.indexOf(d);
    if (i >= 0) pila.splice(i, 1);
    if (d.acoplado) desmarcarLateral();
    if (alCerrar) alCerrar(valor);
  };
  const d: any = { velo, cuerpo: cuerpoEl, pie: pieEl, cerrar };
  for (const b of pie) {
    const boton = el(`<button class="btn ${b.clase || ""}">${b.icono ? ico(b.icono) : ""}${esc(b.texto)}</button>`);
    boton.addEventListener("click", () => (b.accion ? b.accion(d) : cerrar(b.valor)));
    pieEl.appendChild(boton);
  }
  if (!pie.length) pieEl.remove();
  $(".cerrar", velo).addEventListener("click", () => cerrar(null));
  // 1.0.126: en el móvil, la hoja se cierra también arrastrando su parte de arriba hacia abajo
  if (conBarraAbajo()) {
    const caja = $(".dialogo", velo), cab = $(".cab", velo);
    let y0 = 0, dy = 0;
    cab.addEventListener("touchstart", (e: TouchEvent) => { y0 = e.touches[0].clientY; dy = 0; caja.style.transition = "none"; }, { passive: true });
    cab.addEventListener("touchmove", (e: TouchEvent) => { dy = Math.max(0, e.touches[0].clientY - y0); caja.style.transform = dy ? `translateY(${dy}px)` : ""; }, { passive: true });
    cab.addEventListener("touchend", () => { caja.style.transition = "transform .18s ease-out"; if (dy > 90) cerrar(null); else caja.style.transform = ""; });
  }
  velo.addEventListener("mousedown", (e) => { if (e.target === velo) cerrar(null); });
  const sitio = lateral ? sitioLateral() : null;
  if (sitio) {
    d.acoplado = true;
    velo.classList.add("en-lateral");
    velo.setAttribute("role", "region");
    velo.setAttribute("aria-label", titulo);
    velo.removeAttribute("aria-modal");
    sitio.classList.add("ocupado");
    sitio.appendChild(velo);
    sitio.scrollTop = 0;
    if (typeof lateral === "string") document.querySelector(lateral)?.classList.add("sel-lat");
    pila.push(d);
    $(".cerrar", velo).focus({ preventScroll: true });
    return d;
  }
  document!.getElementById("capas")!.appendChild(velo);
  pila.push(d);
  // si acaba de cerrarse otra (menú → ventana), se espera a su «atrás»: si no, se llevaría el paso de esta
  trasAtras(() => { if (velo.isConnected) ponerEnHistorial(d); });
  setTimeout(() => { const f = $("input, select, textarea", cuerpoEl); if (f && !esTactil() && !clase.includes("sin-foco")) f.focus(); }, 30);
  return d;
}
// 1.0.135: en los apartados con lateral, la ficha de lo que se toca se abre en él, sin tapar la pantalla
/** Deja libre el lateral de la página (si se ve y no hay ninguna ventana encima) y lo devuelve. */
function sitioLateral(): HTMLElement | null {
  if (pila.some((x: any) => !x.acoplado)) return null;
  pila[pila.length - 1]?.cerrar(null);
  const a = document.querySelector<HTMLElement>("#pagina .con-lateral > .lateral");
  return a && a.getClientRects().length ? a : null;
}
function desmarcarLateral() {
  document.querySelectorAll(".lateral.ocupado").forEach((x) => x.classList.remove("ocupado"));
  document.querySelectorAll(".sel-lat").forEach((x) => x.classList.remove("sel-lat"));
}
/** Al volver a pintar la página, lo que había abierto en su lateral desaparece con ella. */
export function soltarAcoplado() {
  for (let i = pila.length - 1; i >= 0; i--) if (pila[i].acoplado) pila.splice(i, 1);
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && pila.length && !pila[pila.length - 1].teclasPropias) pila[pila.length - 1].cerrar(null); });
// 1.0.126: en el móvil, el gesto o botón «atrás» cierra la ventana abierta (antes salía del apartado o de Atril)
let atrasPropios = 0;
function ponerEnHistorial(d: any) {
  if (!esTactil()) return;
  try { history.pushState({ ...(history.state || {}), atrilVentana: pila.length }, ""); d.enHistorial = true; } catch { /* sin historial (vista previa) */ }
}
function quitarDelHistorial(d: any) {
  if (!d.enHistorial) return;
  d.enHistorial = false;
  // se cerró con la × o un botón: se quita su paso del historial para que «atrás» no se quede «vacío»
  if (history.state?.atrilVentana) {
    atrasPropios++;
    history.back();
    // por si el navegador no avisa del «atrás»: no se queda nada esperando
    setTimeout(() => { if (atrasPropios) { atrasPropios = 0; const l = esperandoAtras; esperandoAtras = []; for (const fn of l) fn(); } }, 800);
  }
}
let esperandoAtras: (() => void)[] = [];
/** Si una ventana acaba de cerrarse y su «atrás» aún no ha llegado, espera a que llegue (si no, desharía este cambio de apartado). */
export function trasAtras(fn: () => void) {
  if (atrasPropios) esperandoAtras.push(fn); else fn();
}
window.addEventListener("popstate", () => {
  if (atrasPropios) {
    atrasPropios--;
    if (!atrasPropios) { const l = esperandoAtras; esperandoAtras = []; for (const fn of l) fn(); }
    return;
  }
  const d = pila[pila.length - 1];
  if (d?.enHistorial) { d.enHistorial = false; d.cerrar(null); }
});

/** 1.0.165 Una pantalla que lo tapa todo (el Modo reunión): el «atrás» del móvil la cierra, en vez de cambiar lo de debajo.
 *  Devuelve lo que hay que llamar al cerrarla. */
export function capaConAtras(cerrar: () => void) {
  const d: any = { cerrar, teclasPropias: true };
  pila.push(d);
  trasAtras(() => { if (pila.includes(d)) ponerEnHistorial(d); });
  return () => {
    const i = pila.indexOf(d);
    if (i < 0) return;
    pila.splice(i, 1);
    quitarDelHistorial(d);
  };
}

export function confirmar(titulo: any, texto: any, { si = t("Sí"), no = t("Cancelar"), peligro = false }: { si?: any; no?: any; peligro?: boolean; } = {}) {
  return new Promise((ok: (value: any) => void) => {
    dialogo({ titulo, cuerpo: `<p style="margin:0 0 6px">${esc(texto).replace(/\n/g, "<br>")}</p>`,
      pie: [{ texto: no, valor: false }, { texto: si, clase: peligro ? "acento peligro" : "acento", valor: true }],
      alCerrar: (v: unknown) => ok(!!v) });
  });
}
export function mensaje(titulo: any, texto: any) {
  return new Promise((ok: (value: any) => void) => dialogo({ titulo, cuerpo: `<p style="margin:0">${esc(texto).replace(/\n/g, "<br>")}</p>`,
    pie: [{ texto: t("Entendido"), clase: "acento", valor: true }], alCerrar: ok }));
}
/** Menú de opciones con icono y una línea que explica cada una. */
// 1.0.87: los botones que «Más opciones» recoge de la barra salen arriba en la misma lista (antes, un menú dentro de otro)
let delaBarra: any = null;
/**
 * @template T
 * @param {string} titulo
 * @param {{ valor: T, titulo: string, icono: string, texto?: string, color?: string, activo?: boolean }[]} opciones
 * @returns {Promise<T | null>}
 */
export function menuOpciones<T>(titulo: string, opciones: { valor: T; titulo: string; icono: string; texto?: string; color?: string; activo?: boolean; }[]) {
  const previos = delaBarra || [];
  delaBarra = null;
  return new Promise<T | null>((ok) => {
    const cuerpo = el(`<div></div>`);
    for (const p of previos) {
      const b = el(`<button class="opcion"><span class="ico" style="background:var(--acento)">${p.svg}</span>
        <span><div class="t">${esc(p.texto)}</div>${p.sub ? `<div class="s">${esc(p.sub)}</div>` : ""}</span></button>`);
      b.addEventListener("click", () => { d.cerrar(null); setTimeout(() => p.boton.click(), 30); });
      cuerpo.appendChild(b);
    }
    for (const o of opciones) {
      const b = el(`<button class="opcion" data-v="${esc(o.valor)}" ${o.activo === false ? "disabled" : ""}>
        <span class="ico" style="background:${o.color || "var(--acento)"}">${ico(o.icono)}</span>
        <span><div class="t">${esc(o.titulo)}</div><div class="s">${esc(o.texto || "")}</div></span></button>`);
      b.addEventListener("click", () => d.cerrar(o.valor));
      cuerpo.appendChild(b);
    }
  const d = dialogo({ titulo, cuerpo, alCerrar: (valor: unknown) => ok(/** @type {T | null} */ (valor as T | null)) });
  });
}

// ---------------------------------------------------------------- avisos flotantes
export function toast(texto: any, { accion = null, error = false, ms = 3800 }: { accion?: any; error?: boolean; ms?: number; } = {}) {
  const n = el(`<div class="toast ${error ? "error" : ""}"><span>${esc(texto)}</span></div>`);
  if (accion) {
    const esDeshacer = accion.texto === t("Deshacer");
    const b = el(`<button ${esDeshacer ? 'class="toast-deshacer"' : ""}>${esDeshacer ? ico("deshacer") : ""}${esc(accion.texto)}</button>`);
    b.addEventListener("click", () => { n.remove(); accion.fn(); });
    n.appendChild(b);
  }
  document!.getElementById("avisos")!.appendChild(n);
  setTimeout(() => n.remove(), accion ? ms + 3000 : ms);
}

// ---------------------------------------------------------------- archivos
/** @overload @param {string} accept @param {true} varios @returns {Promise<File[]>} */
/** @overload @param {string} [accept] @param {false} [varios] @returns {Promise<File | null>} */
/** @param {string} [accept] @param {boolean} [varios] @returns {Promise<File | File[] | null>} */
export function elegirArchivo(accept: string, varios: true): Promise<File[]>;
export function elegirArchivo(accept?: string, varios?: false): Promise<File | null>;
export function elegirArchivo(accept: string = "", varios: boolean = false): Promise<File | File[] | null> {
  return new Promise((ok: (value: File | File[] | PromiseLike<File | File[]>) => void) => {
    const i = el(`<input type="file" ${accept ? `accept="${accept}"` : ""} ${varios ? "multiple" : ""} style="display:none">`);
    i.addEventListener("change", () => { ok(varios ? [...(i.files || [])] : i!.files![0] || null); i.remove(); });
    document.body.appendChild(i);
    i.click();
  });
}
export async function leerBytes(archivo: any) {
  return new Uint8Array(await archivo.arrayBuffer());
}
export function descargar(datos: any, nombre: any, tipo: string = "application/pdf") {
  const blob = datos instanceof Blob ? datos : new Blob([datos], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = el(`<a download="${esc(nombre)}" href="${url}" style="display:none"></a>`);
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
}
/** Comparte un archivo (en el móvil abre WhatsApp, correo…); si no se puede, lo descarga. */
export async function compartir(datos: any, nombre: any, tipo: string = "application/pdf", texto: string = "") {
  const blob = datos instanceof Blob ? datos : new Blob([datos], { type: tipo });
  const archivo = new File([blob], nombre, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: texto || undefined });
      return true;
    } catch (e) {
      if (e && (e as any).name === "AbortError") return false;
    }
  }
  descargar(blob, nombre, tipo);
  return true;
}
export const b64 = {
  de(bytes: any) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
  a(texto: any) {
    const s = atob(texto);
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  },
};
/** Un teléfono, de pie o tumbado (1.0.166: el iPad ya no cuenta como móvil). Es el mismo ancho que en css/app.css y css/movil.css. */
export const ANCHO_MOVIL = "(max-width: 700px), (max-width: 960px) and (max-height: 500px)";
export const esMovil = () => window.matchMedia(ANCHO_MOVIL).matches;
/** El menú va abajo: el móvil y la tableta de pie (1.0.172). Tumbada, el menú está a la izquierda, como en el ordenador. */
export const ANCHO_BARRA = "(max-width: 860px), (max-width: 960px) and (max-height: 500px)";
export const conBarraAbajo = () => window.matchMedia(ANCHO_BARRA).matches;
/** Se maneja con el dedo: un móvil o una tableta. Ahí, compartir abre WhatsApp, correo… y no descarga el archivo. */
export const esTactil = () => esMovil() || window.matchMedia("(pointer: coarse)").matches;
const avisosAbiertos = new Set<string>();
/** 1.0.172 En el móvil, los avisos de un apartado ocupan una línea que se abre con un toque («k» recuerda si estaba abierta). */
export function plegarAvisos(caja: HTMLElement, k: string, n: number) {
  if (!esMovil()) return caja;
  const b = el(`<button type="button" class="av-linea">${ico("error")}<b>${esc(n === 1 ? t("1 aviso para revisar") : t("{n} avisos para revisar", { n }))}</b><span></span></button>`);
  const poner = () => { const si = avisosAbiertos.has(k); b.setAttribute("aria-expanded", String(si)); b.querySelector("span")!.textContent = si ? t("Ocultar") : t("Ver"); };
  b.onclick = () => { if (!avisosAbiertos.delete(k)) avisosAbiertos.add(k); poner(); };
  poner();
  caja.classList.add("plegada");
  caja.prepend(b);
  return caja;
}
export function cargando(texto: any) {
  const n = el(`<div class="toast"><span>${esc(texto)}</span></div>`);
  document!.getElementById("avisos")!.appendChild(n);
  return () => n.remove();
}

/** Imprime un PDF (abre el diálogo de imprimir del navegador). */
export async function imprimirPdf(bytes: any) {
  // En el ordenador se imprime el PDF tal cual. En el móvil (que no sabe imprimir un PDF dentro de la página)
  // se imprimen las páginas como imágenes: funciona en Android, iPhone y iPad.
  const ua = navigator.userAgent;
  const movil = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  if (!movil) {
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const f = el(`<iframe style="position:fixed;right:0;bottom:0;width:0;height:0;border:0" src="${url}"></iframe>`);
    f.onload = () => { try { f!.contentWindow!.focus(); f!.contentWindow!.print(); } catch { window.open(url, "_blank"); } };
    document.body.appendChild(f);
    setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000);
    return;
  }
  const fin = cargando(t("Preparando para imprimir…"));
  try {
    const PDF = await import("./pdfs.js");
    const lienzos = await PDF.renderizar(bytes, 1600);
    const imgs = lienzos.map((c) => `<img src="${c.toDataURL("image/jpeg", 0.92)}">`).join("");
    const f = el(`<iframe style="position:fixed;right:0;bottom:0;width:0;height:0;border:0"></iframe>`);
    document.body.appendChild(f);
    const d = f!.contentWindow!.document;
    d.open();
    d.write(`<!doctype html><html><head><style>@page{margin:0}html,body{margin:0}img{display:block;width:100%;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>${imgs}</body></html>`);
    d.close();
    await new Promise((ok: (value: any) => void) => setTimeout(ok, 400));
    f!.contentWindow!.focus();
    f!.contentWindow!.print();
    setTimeout(() => f.remove(), 120000);
  } finally { fin(); }
}

/** Pantalla de inicio de una sección vacía: icono, qué es, un botón «Preparar» y los pasos. */
export function pantallaInicio({ icono, color = "var(--acento)", titulo, texto, boton, fn, pasos = [], extra = "" }: { icono: any; color?: string; titulo: any; texto: any; boton: any; fn: any; pasos?: any[]; extra?: string; }) {
  const c = el(`<div class="carta pantalla-inicio"><div class="pi-ico" style="--c:${color}">${ico(icono)}</div>
    <h2>${esc(titulo)}</h2><p class="suave">${esc(texto)}</p>
    <button class="btn acento grande" data-a="preparar">${ico("mas1")}<span>${esc(boton)}</span></button>
    ${pasos.length ? `<ol class="pi-pasos">${pasos.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}${extra}</div>`);
  $("[data-a=preparar]", c).onclick = fn;
  return c;
}

// ---------------------------------------------------------------- móvil: barra de arriba más sencilla (1.0.48)
/** En el móvil deja a la vista solo lo principal de la barra de arriba (el botón azul, el mes y Deshacer)
 *  y pasa el resto a un solo botón «⋯». Los botones de la página con data-menu-movil también van ahí. */
/** @param {HTMLElement} barra @param {ParentNode} [raiz] */
export function compactarBarra(barra: HTMLElement, raiz: ParentNode = document) {
  // 1.0.85: en el modo «sencillo», también en el ordenador (las opciones raras, dentro de «Más opciones»)
  // 1.0.86: en el ordenador, en todos los modos: arriba solo lo principal y lo demás en «Más opciones» (con su nombre)
  const simple = document.documentElement.dataset.modo === "sencillo";
  const pc = !conBarraAbajo();
  if (!barra || barra.querySelector(".mas-movil") || barra.dataset.sinCompactar!) return;
  const extra = $$("[data-menu-movil]", raiz);
  const queda = (b: any) => b.classList.contains("acento") || b.classList.contains("elegir-meses") || b.dataset.a === "deshacer" || b.dataset.a === "rellenar" || b.dataset.a === "atras"
    || (pc && !simple && (b.dataset.a === "pdf" || b.dataset.a === "recordar" || b.dataset.a === "s13"));
  const mover = $$(":scope > .btn", barra).filter((b) => !queda(b));
  if (mover.length + extra.length < (pc || simple ? 1 : 2)) return;
  for (const b of [...mover, ...extra]) b.classList.add("en-menu");
  const d = $(':scope > [data-a="deshacer"]', barra);
  if (d) {
    const nombre = d.getAttribute("aria-label") || d.textContent.trim() || d.title;
    d.classList.add("icono-solo");
    if (nombre) {
      d.setAttribute("aria-label", nombre);
      if (!d.title) d.title = nombre;
    }
  }
  barra.classList.add("compacta");
  const conTexto = simple || pc;
  const mas = el(`<button class="btn ${conTexto ? "" : "icono-solo "}mas-movil" aria-label="${esc(t("Más opciones"))}" title="${esc(t("Más opciones"))}">${ico("mas")}${conTexto ? `<span>${esc(t("Más opciones"))}</span>` : ""}</button>`);
  const menuPropio = [...mover, ...extra].find((b) => b.dataset.a === "mas-op" || b.dataset.a === "opciones");
  mas.onclick = () => {
    if (menuPropio) {
      delaBarra = [...mover, ...extra].filter((b) => b !== menuPropio && !/** @type {HTMLButtonElement | ControlFormulario} */ (b as HTMLButtonElement | ControlFormulario).disabled).map((b) => {
        const texto = b.querySelector("span")?.textContent.trim() || (b.getAttribute("aria-label") || b.title || "").trim();
        return { texto, sub: b.title && b.title !== texto ? b.title : "", svg: b.querySelector("svg")?.outerHTML || "", boton: b };
      });
      menuPropio.click();
      delaBarra = null;
      return;
    }
    const cuerpo = el(`<div class="menu-movil"></div>`);
    let dlg: any;
    for (const b of [...mover, ...extra]) {
      const txt = b.querySelector("span")?.textContent.trim() || (b.dataset.a === "mas-op" || b.dataset.a === "opciones" ? t("Otras opciones")
        : (b.getAttribute("aria-label") || b.title || "").trim());
      const svg = b.querySelector("svg")?.outerHTML || "";
      const o = el(`<button class="mm-op">${svg}<span>${esc(txt)}</span></button>`);
      o.onclick = () => { dlg.cerrar(null); setTimeout(() => b.click(), 30); };
      cuerpo.appendChild(o);
    }
    dlg = dialogo({ titulo: t("Más opciones"), cuerpo, clase: "dlg-menu-movil" });
  };
  barra.appendChild(mas);
}


export type Dialogo = { velo: HTMLElement; cuerpo: HTMLElement; pie: HTMLElement; cerrar: (valor?: unknown) => void };
export type BotonDialogo = { texto: string; clase?: string; icono?: string; valor?: unknown; accion?: (d: Dialogo) => unknown };
export type OpcionesDialogo = { titulo?: string; cuerpo?: string | Node; pie?: BotonDialogo[]; ancho?: boolean; alCerrar?: (valor: unknown) => void; clase?: string;
  /** En el ordenador, se abre en el lateral del apartado (si lo tiene) y marca este elemento de la página. */
  lateral?: string | boolean };

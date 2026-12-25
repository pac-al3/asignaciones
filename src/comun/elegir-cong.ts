// 1.0.190 Elegir una congregación de la lista: idioma, y debajo solo las de ese idioma, por municipio. Si no sale, se escribe el nombre.
import { t } from "../idiomas/i18n.js";
import { $, $$, el, esc, dialogo, toast, type Dialogo } from "./ui.js";
import { catalogo, encaja, porMunicipio } from "./catalogo-cong.js";

export type IdiomaCong = "es" | "va";

/** La lista que acompaña a la casilla del nombre. `pintar` la vuelve a hacer (al escribir o al cambiar de idioma). */
export function listaCongregaciones(entrada: HTMLInputElement, idioma: () => string) {
  const caja = el(`<div class="cong-elige" role="group" aria-label="${esc(t("Congregaciones"))}"></div>`);
  const pintar = () => {
    const l = catalogo().filter((c) => c.idioma === idioma() && encaja(c, entrada.value)), elegida = l.some((c) => c.nombre === entrada.value);
    caja.replaceChildren(...(elegida ? [] : porMunicipio(l)).map((g) => {
      const varias = g.l.length > 1, nodo = el(`<div class="ce-mun">${varias ? `<h4>${esc(g.municipio)}<i>${g.l.length}</i></h4>` : ""}</div>`);
      for (const c of g.l) {
        const b = el(`<button type="button" data-n="${esc(c.nombre)}"><b>${esc(varias ? c.localidad || c.nombre : g.municipio)}</b>${!varias && c.localidad ? `<small>${esc(c.localidad)}</small>` : ""}</button>`);
        b.onclick = () => { entrada.value = c.nombre; caja.replaceChildren(); };
        nodo.appendChild(b);
      }
      return nodo;
    }));
  };
  entrada.addEventListener("input", pintar);
  pintar();
  return { caja, pintar };
}
/** Castellano o valenciano. */
export function segmentoIdioma(elegido: IdiomaCong, alCambiar: () => void) {
  const nodo = el(`<div class="segmento">${([["es", t("Castellano")], ["va", t("Valenciano")]] as const).map(([v, x]) => `<button type="button" data-v="${v}">${esc(x)}</button>`).join("")}</div>`);
  let valor: string = elegido;
  const pinta = () => $$("[data-v]", nodo).forEach((b) => { b.classList.toggle("activa", b.dataset.v === valor); b.setAttribute("aria-pressed", String(b.dataset.v === valor)); });
  $$("[data-v]", nodo).forEach((b) => { b.onclick = () => { valor = b.dataset.v!; pinta(); alCambiar(); }; });
  pinta();
  return { nodo, valor: () => valor };
}
/** 1.0.191 Una ventana para elegir la congregación de la lista, o escribirla si no sale. */
export function elegirCongregacion(actual: string, idioma: IdiomaCong, alElegir: (c: { nombre: string; idioma: IdiomaCong }) => void) {
  const cuerpo = el(`<div class="disc-ver"><div class="cong-campo"><b>${esc(t("Idioma"))}</b></div>
    <label>${esc(t("Busca la tuya, o escríbela si no sale"))}<input type="text" data-c="nombre" autocomplete="off"></label></div>`);
  const entrada = $("[data-c=nombre]", cuerpo) as HTMLInputElement, seg = segmentoIdioma(idioma, () => lista.pintar()), lista = listaCongregaciones(entrada, seg.valor);
  $(".cong-campo", cuerpo).appendChild(seg.nodo);
  cuerpo.appendChild(lista.caja);
  if (actual) cuerpo.prepend(el(`<p class="suave" style="margin-top:0">${esc(t("Ahora: {c}", { c: actual }))}</p>`));
  dialogo({ titulo: t("Congregación"), cuerpo, clase: "sin-foco", pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: (d: Dialogo) => {
    const nombre = entrada.value.trim() || actual;           // sin tocar el nombre, se puede cambiar solo el idioma
    if (!nombre) { toast(t("Elige tu congregación.")); return; }
    d.cerrar();
    alElegir({ nombre, idioma: seg.valor() as IdiomaCong });
  } }] });
}

// 1.0.190 Elegir una congregación de la lista: idioma, y debajo solo las de ese idioma. Si no sale, se escribe el nombre.
import { t } from "../idiomas/i18n.js";
import { $$, el, esc } from "./ui.js";
import { CONGREGACIONES } from "./congregaciones-lista.js";

export type IdiomaCong = "es" | "va";
const plano = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
/** Las de un idioma que encajan con lo escrito, sin mirar tildes. */
export const congregacionesDe = (idioma: string, texto: string = "") => (CONGREGACIONES[idioma as IdiomaCong] || []).filter((n) => plano(n).includes(plano(texto)));

/** La lista que acompaña a la casilla del nombre. `pintar` la vuelve a hacer (al escribir o al cambiar de idioma). */
export function listaCongregaciones(entrada: HTMLInputElement, idioma: () => string) {
  const caja = el(`<div class="cong-elige" role="group" aria-label="${esc(t("Congregaciones"))}"></div>`);
  const pintar = () => {
    const l = congregacionesDe(idioma(), entrada.value);
    caja.replaceChildren(...(l.length === 1 && l[0] === entrada.value ? [] : l).map((n) => {
      const b = el(`<button type="button">${esc(n)}</button>`);
      b.onclick = () => { entrada.value = n; caja.replaceChildren(); };
      return b;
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

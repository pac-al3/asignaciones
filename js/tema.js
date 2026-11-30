// Apariencia: clara, oscura o como el dispositivo.
import * as S from "./store.js";

const medio = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
export const temaElegido = () => S.datos.cfg.tema || "claro";
export function aplicarTema() {
  const t = temaElegido();
  const oscuro = t === "oscuro" || (t === "auto" && medio && medio.matches);
  document.documentElement.dataset.tema = oscuro ? "oscuro" : "claro";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", oscuro ? "#15171a" : "#f5f3ef");
}
export function ponerTema(t) {
  S.datos.cfg.tema = t;
  S.guardar("cfg");
  aplicarTema();
}
if (medio && medio.addEventListener) medio.addEventListener("change", aplicarTema);

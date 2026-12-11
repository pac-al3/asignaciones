// Apariencia: clara, oscura o como el dispositivo.
import * as S from "./store.js";

const medio = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
export const temaElegido = () => S.datos.cfg.tema || "auto";       // 1.0.84: si no se ha elegido, como el dispositivo
/** 1.0.84 «Por la noche»: oscuro de 21:00 a 7:00. */
const deNoche = () => { const h = new Date().getHours(); return h >= 21 || h < 7; };
export function aplicarTema() {
  const t = temaElegido();
  const oscuro = t === "oscuro" || (t === "auto" && medio && medio.matches) || (t === "noche" && deNoche());
  document.documentElement.dataset.tema = oscuro ? "oscuro" : "claro";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", oscuro ? "#132038" : "#1d3a6e");
}
export function ponerTema(t) {
  S.datos.cfg.tema = t;
  S.guardar("cfg");
  aplicarTema();
}
if (medio && medio.addEventListener) medio.addEventListener("change", aplicarTema);
setInterval(() => { if (temaElegido() === "noche") aplicarTema(); }, 5 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && temaElegido() === "noche") aplicarTema(); });

// ---------------------------------------------------------------- 1.0.84 letra más grande (solo en este dispositivo)
export const TAMANOS = { normal: 1, grande: 1.12, muy_grande: 1.25 };
export const letraElegida = () => localStorage.getItem("asig.letra") || "normal";
export function aplicarLetra() {
  const z = TAMANOS[letraElegida()] || 1;
  document.documentElement.style.zoom = z === 1 ? "" : String(z);
  document.documentElement.dataset.letra = letraElegida();
}
export function ponerLetra(v) {
  localStorage.setItem("asig.letra", v in TAMANOS ? v : "normal");
  aplicarLetra();
}
aplicarLetra();

// Apariencia: clara, oscura o como el dispositivo.
import * as S from "../datos/store.js";
import { ANCHO_MOVIL, esMovil } from "../comun/ui.js";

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
export function ponerTema(t: any) {
  S.datos.cfg.tema = t;
  S.guardar("cfg");
  aplicarTema();
}
if (medio && medio.addEventListener) medio.addEventListener("change", aplicarTema);
setInterval(() => { if (temaElegido() === "noche") aplicarTema(); }, 5 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && temaElegido() === "noche") aplicarTema(); });

// ---------------------------------------------------------------- 1.0.84 el tamaño de todo (solo en este dispositivo)
// 1.0.187: también más pequeño; y en el teléfono, «Normal» es más pequeño que antes
export const TAMANOS = { muy_pequena: 0.8, pequena: 0.9, normal: 1, grande: 1.12, muy_grande: 1.25 };
const TAMANOS_MOVIL = { muy_pequena: 0.76, pequena: 0.84, normal: 0.92, grande: 1.04, muy_grande: 1.18 };
export const letraElegida = () => localStorage.getItem("asig.letra") || "normal";
export function aplicarLetra() {
  const l = (esMovil() ? TAMANOS_MOVIL : TAMANOS) as Record<string, number>, z = l[letraElegida()] || l.normal!;
  document.documentElement.style.zoom = z === 1 ? "" : String(z);
  document.documentElement.style.setProperty("--zoom", String(z));
  document.documentElement.dataset.letra = letraElegida();
}
export function ponerLetra(v: any) {
  localStorage.setItem("asig.letra", v in TAMANOS ? v : "normal");
  aplicarLetra();
}
aplicarLetra();
if (window.matchMedia) window.matchMedia(ANCHO_MOVIL).addEventListener?.("change", aplicarLetra);

// ---------------------------------------------------------------- 1.0.85 modo: sencillo, normal o avanzado (solo en este dispositivo)
// Los tres hacen lo mismo; cambia cuánto se ve a la vez. Quien ya usaba Atril sigue en «avanzado» (como estaba).
export const MODOS = ["sencillo", "normal", "avanzado"] as const;
export type Modo = typeof MODOS[number];
export const modoElegido = () => { const m = localStorage.getItem("asig.modo"); return m && (MODOS as readonly string[]).includes(m) ? m as Modo : "avanzado"; };
export const hayModo = () => (MODOS as readonly string[]).includes(localStorage.getItem("asig.modo") || "");
export const sencillo = () => modoElegido() === "sencillo";
export function aplicarModo() { document.documentElement.dataset.modo = modoElegido(); }
export function ponerModo(m: any) {
  if (!(MODOS as readonly string[]).includes(m)) return;
  const antes = localStorage.getItem("asig.modo");
  localStorage.setItem("asig.modo", m);
  // en «sencillo», la letra grande desde el principio (se puede cambiar en Apariencia)
  if (m === "sencillo" && antes !== "sencillo" && letraElegida() === "normal") ponerLetra("grande");
  aplicarModo();
}
aplicarModo();

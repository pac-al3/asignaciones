// 1.0.80 Bloqueo con PIN: Atril tiene nombres y teléfonos de hermanos. El PIN se guarda cifrado y solo en este dispositivo.
import { t } from "./i18n.js";
import { el, esc, ico, $, dialogo, toast, confirmar } from "./ui.js";

const CLAVE = "asig.pin", MINUTOS = 5;
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || "null"); } catch { return null; } };
export const tienePin = () => !!leer();
async function resumen(pin, sal) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sal + "|" + pin));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function correcto(pin) {
  const p = leer();
  return !!p && (await resumen(pin, p.sal)) === p.hash;
}
async function guardarPin(pin) {
  const sal = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(CLAVE, JSON.stringify({ sal, hash: await resumen(pin, sal) }));
}

let abierto = false, oculta = 0;
/** Al abrir la app y al volver después de 5 minutos fuera. */
export function montarBloqueo() {
  if (tienePin()) bloquear();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") oculta = Date.now();
    else if (tienePin() && oculta && Date.now() - oculta > MINUTOS * 60000) bloquear();
  });
}
export function bloquear() {
  if (abierto || !tienePin()) return;
  abierto = true;
  let fallos = 0, esperaHasta = 0;
  const v = el(`<div class="bloqueo" role="dialog" aria-modal="true"><div class="bl-caja">
    <img src="iconos/icono-192.png" width="64" height="64" alt="">
    <h2>Atril</h2><p class="suave">${esc(t("Escribe tu PIN"))}</p>
    <input type="password" inputmode="numeric" autocomplete="off" maxlength="8" class="bl-pin" aria-label="${esc(t("PIN"))}">
    <p class="bl-error" aria-live="polite"></p>
    <button class="btn acento bl-entrar">${esc(t("Entrar"))}</button>
    <button class="btn enlace peq bl-olvido">${esc(t("He olvidado el PIN"))}</button></div></div>`);
  document.body.appendChild(v);
  const input = $(".bl-pin", v), err = $(".bl-error", v);
  setTimeout(() => input.focus(), 50);
  const probar = async () => {
    if (Date.now() < esperaHasta) { err.textContent = t("Espera {n} segundos.", { n: Math.ceil((esperaHasta - Date.now()) / 1000) }); return; }
    if (await correcto(input.value)) { v.remove(); abierto = false; return; }
    fallos++;
    input.value = "";
    v.classList.remove("mal"); void v.offsetWidth; v.classList.add("mal");
    if (fallos % 5 === 0) { esperaHasta = Date.now() + 30000; err.textContent = t("Demasiados intentos. Espera 30 segundos."); }
    else err.textContent = t("PIN incorrecto.");
  };
  $(".bl-entrar", v).onclick = probar;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") probar(); });
  $(".bl-olvido", v).onclick = async () => {
    v.style.zIndex = "40";
    const si = await confirmar(t("He olvidado el PIN"), t("Para quitar el PIN hay que borrar todos los datos de Atril de este dispositivo.\nSi usas «En línea», al volver a entrar se descargan otra vez. Si no, solo los recuperas con una copia de seguridad."), { si: t("Borrar este dispositivo"), peligro: true });
    v.style.zIndex = "";
    if (!si) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith("asig")) localStorage.removeItem(k);
    location.reload();
  };
}

/** Más › Bloqueo con PIN. */
export async function configurarPin() {
  if (tienePin()) {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Atril pide el PIN al abrirla y si vuelves después de {m} minutos.", { m: MINUTOS }))}</p>
      <label class="campo"><span>${esc(t("PIN actual"))}</span><input type="password" inputmode="numeric" maxlength="8" class="pin-act"></label></div>`);
    dialogo({ titulo: t("Bloqueo con PIN"), cuerpo, pie: [
      { texto: t("Quitar el PIN"), accion: async (d) => {
        if (!(await correcto($(".pin-act", cuerpo).value))) { toast(t("PIN incorrecto."), { error: true }); return; }
        localStorage.removeItem(CLAVE); d.cerrar(); toast(t("PIN quitado."));
      } },
      { texto: t("Cambiar el PIN"), clase: "acento", accion: async (d) => {
        if (!(await correcto($(".pin-act", cuerpo).value))) { toast(t("PIN incorrecto."), { error: true }); return; }
        d.cerrar(); nuevoPin();
      } }] });
  } else nuevoPin();
}
function nuevoPin() {
  const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Elige un PIN de 4 a 8 números. Atril lo pedirá al abrirla en este dispositivo. Apúntalo: si lo olvidas, hay que borrar los datos de este dispositivo."))}</p>
    <label class="campo"><span>${esc(t("PIN nuevo"))}</span><input type="password" inputmode="numeric" maxlength="8" class="pin1"></label>
    <label class="campo"><span>${esc(t("Repite el PIN"))}</span><input type="password" inputmode="numeric" maxlength="8" class="pin2"></label></div>`);
  dialogo({ titulo: t("Bloqueo con PIN"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: async (d) => {
    const a = $(".pin1", cuerpo).value, b = $(".pin2", cuerpo).value;
    if (!/^\d{4,8}$/.test(a)) { toast(t("El PIN tiene que tener de 4 a 8 números."), { error: true }); return; }
    if (a !== b) { toast(t("Los dos PIN no coinciden."), { error: true }); return; }
    await guardarPin(a); d.cerrar(); toast(t("Listo: Atril pedirá el PIN al abrirla."));
  } }] });
}

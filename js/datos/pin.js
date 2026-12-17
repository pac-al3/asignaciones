// Bloqueo con PIN: solo se guarda el verificador del PIN en este dispositivo.
import { t } from "../idiomas/i18n.js";
import { el, esc, $, dialogo, toast, confirmar } from "../comun/ui.js";
import { crearVerificador, comprobarPin } from "./pin-hash.js";
const CLAVE = "asig.pin", MINUTOS = 5;
const leer = () => { try {
    return JSON.parse(localStorage.getItem(CLAVE) || "null");
}
catch {
    return null;
} };
export const tienePin = () => !!leer();
async function correcto(pin) {
    const p = leer();
    if (!(await comprobarPin(pin, p)))
        return false;
    if (JSON.stringify(leer()) !== JSON.stringify(p))
        return false;
    if (p.version === undefined) {
        const nuevo = await crearVerificador(pin);
        if (JSON.stringify(leer()) !== JSON.stringify(p))
            return false;
        try {
            localStorage.setItem(CLAVE, JSON.stringify(nuevo));
        }
        catch { /* el PIN anterior sigue siendo válido */ }
    }
    return true;
}
async function guardarPin(pin) {
    localStorage.setItem(CLAVE, JSON.stringify(await crearVerificador(pin)));
}
let abierto = false, oculta = 0;
/** Al abrir la app y al volver después de 5 minutos fuera. */
export function montarBloqueo() {
    if (tienePin())
        bloquear();
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden")
            oculta = Date.now();
        else if (tienePin() && oculta && Date.now() - oculta > MINUTOS * 60000)
            bloquear();
    });
}
export function bloquear() {
    if (abierto || !tienePin())
        return;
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
    const input = /** @type {ControlFormulario} */ $(".bl-pin", v), err = $(".bl-error", v);
    setTimeout(() => input.focus(), 50);
    const probar = async () => {
        if (Date.now() < esperaHasta) {
            err.textContent = t("Espera {n} segundos.", { n: Math.ceil((esperaHasta - Date.now()) / 1000) });
            return;
        }
        if (await correcto(input.value)) {
            v.remove();
            abierto = false;
            return;
        }
        fallos++;
        input.value = "";
        v.classList.remove("mal");
        void v.offsetWidth;
        v.classList.add("mal");
        if (fallos % 5 === 0) {
            esperaHasta = Date.now() + 30000;
            err.textContent = t("Demasiados intentos. Espera 30 segundos.");
        }
        else
            err.textContent = t("PIN incorrecto.");
    };
    $(".bl-entrar", v).onclick = probar;
    input.addEventListener("keydown", (e) => { if (e instanceof KeyboardEvent && e.key === "Enter")
        probar(); });
    $(".bl-olvido", v).onclick = async () => {
        v.style.zIndex = "40";
        const si = await confirmar(t("He olvidado el PIN"), t("Para quitar el PIN hay que borrar los datos de Atril guardados en el navegador. Las copias guardadas en carpetas no se borran.\nSi usas «En línea», al volver a entrar se descargan otra vez. Si no, solo los recuperas con una copia de seguridad."), { si: t("Borrar este dispositivo"), peligro: true });
        v.style.zIndex = "";
        if (!si)
            return;
        try {
            await (await import("./avisos.js")).borrarDatosAuxiliares({ desactivarAvisos: true });
            for (const k of Object.keys(localStorage))
                if (k.startsWith("asig"))
                    localStorage.removeItem(k);
            location.reload();
        }
        catch {
            err.textContent = t("No se han podido borrar todos los datos. Cierra las demás pestañas de Atril y vuelve a intentarlo.");
        }
    };
}
/** Más › Bloqueo con PIN. */
export async function configurarPin() {
    if (tienePin()) {
        const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Atril pide el PIN al abrirla y si vuelves después de {m} minutos.", { m: MINUTOS }))}</p>
      <label class="campo"><span>${esc(t("PIN actual"))}</span><input type="password" inputmode="numeric" maxlength="8" class="pin-act"></label></div>`);
        dialogo({ titulo: t("Bloqueo con PIN"), cuerpo, pie: [
                { texto: t("Quitar el PIN"), accion: async (d) => {
                        if (!(await correcto(/** @type {ControlFormulario} */ $(".pin-act", cuerpo).value))) {
                            toast(t("PIN incorrecto."), { error: true });
                            return;
                        }
                        localStorage.removeItem(CLAVE);
                        d.cerrar();
                        toast(t("PIN quitado."));
                    } },
                { texto: t("Cambiar el PIN"), clase: "acento", accion: async (d) => {
                        if (!(await correcto(/** @type {ControlFormulario} */ $(".pin-act", cuerpo).value))) {
                            toast(t("PIN incorrecto."), { error: true });
                            return;
                        }
                        d.cerrar();
                        nuevoPin();
                    } }
            ] });
    }
    else
        nuevoPin();
}
function nuevoPin() {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Elige un PIN de 4 a 8 números. Atril lo pedirá al abrirla en este dispositivo. Apúntalo: si lo olvidas, hay que borrar los datos de este dispositivo."))}</p>
    <label class="campo"><span>${esc(t("PIN nuevo"))}</span><input type="password" inputmode="numeric" maxlength="8" class="pin1"></label>
    <label class="campo"><span>${esc(t("Repite el PIN"))}</span><input type="password" inputmode="numeric" maxlength="8" class="pin2"></label></div>`);
    dialogo({ titulo: t("Bloqueo con PIN"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", accion: async (d) => {
                    const a = /** @type {ControlFormulario} */ $(".pin1", cuerpo).value, b = /** @type {ControlFormulario} */ $(".pin2", cuerpo).value;
                    if (!/^\d{4,8}$/.test(a)) {
                        toast(t("El PIN tiene que tener de 4 a 8 números."), { error: true });
                        return;
                    }
                    if (a !== b) {
                        toast(t("Los dos PIN no coinciden."), { error: true });
                        return;
                    }
                    await guardarPin(a);
                    d.cerrar();
                    toast(t("Listo: Atril pedirá el PIN al abrirla."));
                } }] });
}

// 1.0.156 «Mis horas»: lo de cada uno. Se guarda aparte de lo de la congregación (nadie más lo ve) y por cuenta,
// por si en el mismo dispositivo entra otra persona. nube-horas.ts lo lleva cifrado a sus otros dispositivos.
import * as S from "../datos/store.js";
import * as N from "../datos/nube.js";
import * as H from "./horas-logica.js";
const PREF = "asig.mishoras.";
/** Un nombre corto para cada cuenta (sin el correo a la vista). */
function deQuien() {
    const c = N.correoCuenta();
    if (!c)
        return "local";
    let n = 5381;
    for (const x of c)
        n = ((n * 33) ^ x.charCodeAt(0)) >>> 0;
    return n.toString(36);
}
let de = "", datos = H.vacias(), ejemplo = null;
/** Un mes a medias para el tutorial (no se guarda). */
function deEjemplo() {
    const d = H.vacias(), hoy = H.mesDe(new Date().toISOString().slice(0, 10));
    d.hecho = true;
    d.desde[hoy] = { t: "aux30", h: 30, margen: 2 };
    d.dias = { ppam: 2, ppoc: 2 };
    d.fijas = [{ id: "e1", dia: 1, ini: "17:00", fin: "19:00", tipo: "predicar" }, { id: "e2", dia: 3, ini: "10:00", fin: "12:00", tipo: "ppam", semanas: [1, 3] },
        { id: "e3", dia: 5, ini: "10:00", fin: "13:00", tipo: "predicar" }];
    d.registros = [{ id: "r1", f: `${hoy}-01`, min: 120 }];
    return d;
}
export function mias() {
    if (S.enEjemplo())
        return (ejemplo ||= deEjemplo());
    ejemplo = null;
    const quien = deQuien();
    if (quien !== de) {
        de = quien;
        let txt = localStorage.getItem(PREF + de);
        // lo que apuntó antes de tener cuenta pasa a su cuenta
        if (!txt && de !== "local") {
            txt = localStorage.getItem(PREF + "local");
            if (txt) {
                localStorage.setItem(PREF + de, txt);
                localStorage.removeItem(PREF + "local");
            }
        }
        try {
            datos = H.normalizar(JSON.parse(txt || "null"));
        }
        catch {
            datos = H.vacias();
        }
    }
    return datos;
}
export function guardarMias({ aviso = true } = {}) {
    if (S.enEjemplo())
        return;
    const d = mias();
    try {
        localStorage.setItem(PREF + de, JSON.stringify(d));
    }
    catch (e) {
        S.registrarError(e, "guardar mis horas");
        window.dispatchEvent(new CustomEvent("sin-espacio"));
    }
    if (aviso)
        window.dispatchEvent(new CustomEvent("mis-horas"));
}
/** Lo que llega de otro dispositivo mío, o lo de antes al deshacer. */
export function cambiarMias(nuevo, op) {
    mias();
    if (S.enEjemplo())
        ejemplo = H.normalizar(nuevo);
    else
        datos = H.normalizar(nuevo);
    guardarMias(op);
}
export const cuentaMias = () => { mias(); return de; };
/** 1.0.159 El cronómetro, solo en este dispositivo: se guarda para que siga contando aunque se cierre Atril. */
let cronoEjemplo = null;
export function crono() {
    if (S.enEjemplo())
        return cronoEjemplo;
    cronoEjemplo = null;
    try {
        const c = JSON.parse(localStorage.getItem(PREF + "crono." + cuentaMias()) || "null");
        return c && typeof c.suma === "number" ? c : null;
    }
    catch {
        return null;
    }
}
export function ponerCrono(c) {
    if (S.enEjemplo()) {
        cronoEjemplo = c;
        return;
    }
    const k = PREF + "crono." + cuentaMias();
    try {
        if (c)
            localStorage.setItem(k, JSON.stringify(c));
        else
            localStorage.removeItem(k);
    }
    catch (e) {
        S.registrarError(e, "guardar el cronómetro");
        window.dispatchEvent(new CustomEvent("sin-espacio"));
    }
}
/** Al cerrar sesión borrando los datos, o al eliminar la cuenta. */
export function borrarMias() {
    for (const k of Object.keys(localStorage))
        if (k.startsWith(PREF))
            localStorage.removeItem(k);
    de = "";
    datos = H.vacias();
}

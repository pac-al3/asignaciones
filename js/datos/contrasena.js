// 1.0.196 Cambiar la contraseña y escribir el código que llega al correo.
import * as N from "./nube.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, $, dialogo, toast } from "../comun/ui.js";
const fallo = (cuerpo, m) => { const e = $(".error-acceso", cuerpo); e.textContent = m; e.classList.toggle("oculto", !m); };
/** Cambiar la contraseña desde el perfil (sabiendo la de ahora). */
export function pedirCambiarContrasena() {
    const campo = (k, texto, auto) => `<label class="campo"><span>${esc(texto)}</span><input data-c="${k}" type="password" autocomplete="${auto}"></label>`;
    const cuerpo = el(`<form class="contrasena" novalidate><p class="suave" style="margin-top:0">${esc(t("En tus otros dispositivos tendrás que volver a entrar con la nueva."))}</p>
    <input type="email" autocomplete="username" value="${esc(N.correoCuenta())}" hidden>
    ${campo("actual", t("Contraseña de ahora"), "current-password")}${campo("nueva", t("Contraseña nueva (mínimo 8)"), "new-password")}
    <label class="check peq"><input type="checkbox" data-c="ver"> ${esc(t("Mostrar la contraseña"))}</label>
    <p class="error-acceso oculto" role="alert"></p>
    <p class="suave peq">${esc(t("¿No la recuerdas? Cierra la sesión y, en «Iniciar sesión», toca «He olvidado la contraseña»."))}</p></form>`);
    const v = (k) => $(`[data-c=${k}]`, cuerpo);
    v("ver").onchange = () => { for (const k of ["actual", "nueva"])
        v(k).type = v("ver").checked ? "text" : "password"; };
    let ocupado = false;
    const cambiar = async () => {
        if (ocupado)
            return;
        if (!v("actual").value)
            return fallo(cuerpo, t("Escribe la contraseña de ahora."));
        if (v("nueva").value.length < 8)
            return fallo(cuerpo, t("La contraseña tiene que tener al menos 8 letras o números."));
        ocupado = true;
        fallo(cuerpo, "");
        const b = $(".btn.acento", d.pie);
        b.disabled = true;
        try {
            await N.cambiarContrasena(v("actual").value, v("nueva").value);
            d.cerrar();
            toast(t("Contraseña cambiada."));
        }
        catch (e) {
            fallo(cuerpo, t(e.message || String(e)));
        }
        finally {
            ocupado = false;
            b.disabled = false;
        }
    };
    const d = dialogo({ titulo: t("Cambiar la contraseña"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Cambiarla"), clase: "acento", accion: () => { void cambiar(); } }] });
    cuerpo.onsubmit = (e) => { e.preventDefault(); void cambiar(); };
}
/** Pide el código que ha llegado al correo. Devuelve null si se cierra la ventana. */
export const ventanaCodigoCorreo = ({ correo, fallo: antes, reenviar }) => new Promise((ok) => {
    const cuerpo = el(`<form class="contrasena" novalidate><p style="margin-top:0">${esc(t("Te hemos mandado un código a {c}. Escríbelo aquí para confirmar que el correo es tuyo.", { c: correo }))}</p>
    <label class="campo"><span>${esc(t("Código del correo"))}</span><input data-c="otp" type="text" inputmode="numeric" autocomplete="one-time-code"></label>
    <p class="error-acceso oculto" role="alert"></p>
    <p class="suave peq">${esc(t("Puede tardar un par de minutos o estar en «Correo no deseado»."))}</p>
    <button type="button" class="btn peq" data-a="otro">${esc(t("Mandarme otro código"))}</button></form>`);
    const seguir = () => {
        const x = $("[data-c=otp]", cuerpo).value.replace(/\D/g, "");
        if (x.length < 6)
            return fallo(cuerpo, t("Escribe el código que te ha llegado al correo."));
        d.cerrar(x);
    };
    fallo(cuerpo, antes && t(antes));
    $("[data-a=otro]", cuerpo).onclick = async () => {
        try {
            await reenviar();
            fallo(cuerpo, "");
            toast(t("Código mandado. Mira tu correo."));
        }
        catch (e) {
            fallo(cuerpo, t(e.message));
        }
    };
    const d = dialogo({ titulo: t("Confirma tu correo"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Confirmar"), clase: "acento", accion: seguir }],
        alCerrar: (x) => ok(typeof x === "string" ? x : null) });
    cuerpo.onsubmit = (e) => { e.preventDefault(); seguir(); };
});

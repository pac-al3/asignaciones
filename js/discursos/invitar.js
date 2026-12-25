// 1.0.196 Invitar a un orador de otra congregación: el texto ya escrito, para copiarlo o abrirlo en WhatsApp.
// Su teléfono no se guarda en Atril: es de otra congregación. WhatsApp deja elegir a quién se manda.
import * as S from "../datos/store.js";
import * as X from "./discursos-datos.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, toast, dialogo } from "../comun/ui.js";
import { horaPuesta, horaValida } from "../comun/horario.js";
import { datos, guardar } from "./discursos.js";
import { idiomaPropio } from "./congregaciones.js";
export function invitar({ nombre, f, n = 0 }) {
    const D = datos(), suyos = X.oradorDe(D, nombre)?.nums || [];
    const salon = D.propia?.dir ? [D.propia.dir, [D.propia.cp, D.propia.lugar].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "", hora = horaPuesta(S.datos.cfg, "finde");
    const lista = suyos.length ? D.lista.filter((b) => suyos.includes(b.n) || b.n === n) : D.lista;
    let idioma = idiomaPropio();
    const cuerpo = el(`<div class="disc-ver disc-inv"><div class="disc-2"><label>${esc(t("Fecha"))}<input type="date" data-c="f" value="${esc(f)}"></label>
      <label>${esc(t("Hora"))}<input type="time" data-c="hora" value="${esc(hora)}"></label></div>
    <label>${esc(t("Dirección del Salón"))}<input type="text" data-c="lugar" autocomplete="off" value="${esc(salon)}"></label>
    <label>${esc(t("Bosquejo"))}<select data-c="n"><option value="0">${esc(t("Que lo elija él"))}</option>${lista.map((b) => `<option value="${b.n}" ${b.n === n ? "selected" : ""}>${b.n}. ${esc(b.t)}</option>`).join("")}</select></label>
    <div class="cong-campo"><b>${esc(t("Idioma del mensaje"))}</b><div class="segmento">${[["es", "Castellano"], ["va", "Valenciano"]].map(([v, x]) => `<button type="button" data-v="${v}">${esc(t(x))}</button>`).join("")}</div></div>
    <label>${esc(t("Mensaje (puedes cambiarlo)"))}<textarea data-c="txt" rows="12"></textarea></label>
    <button type="button" class="btn peq disc-siempre" data-a="siempre">${ico("ajustes")}<span>${esc(t("Cambiar el mensaje para siempre"))}</span></button>
    <div class="rec-acc"><button type="button" class="btn acento" data-a="copiar">${ico("copia")}<span>${esc(t("Copiar mensaje"))}</span></button>
      <a class="btn" data-a="wa" target="_blank" rel="noopener">${ico("whatsapp")}<span>${esc(t("Abrir WhatsApp"))}</span></a></div></div>`);
    const campo = (k) => $(`[data-c=${k}]`, cuerpo), txt = campo("txt"), wa = $("[data-a=wa]", cuerpo);
    const enlace = () => { wa.href = `https://wa.me/?text=${encodeURIComponent(txt.value)}`; };
    const pinta = () => {
        $$("[data-v]", cuerpo).forEach((b) => { b.classList.toggle("activa", b.dataset.v === idioma); b.setAttribute("aria-pressed", String(b.dataset.v === idioma)); });
        const k = Number(campo("n").value);
        if (campo("f").value)
            txt.value = X.textoInvitacion({ nombre, cong: S.datos.cfg.congregacion || "", f: campo("f").value, hora: campo("hora").value, lugar: campo("lugar").value.trim(), n: k, titulo: X.tituloDe(D, k), idioma, plantilla: datos().invitacion?.[idioma] });
        enlace();
    };
    $$("[data-v]", cuerpo).forEach((b) => b.onclick = () => { idioma = b.dataset.v; pinta(); });
    for (const k of ["f", "hora", "lugar", "n"])
        campo(k).onchange = pinta;
    txt.oninput = enlace;
    $("[data-a=siempre]", cuerpo).onclick = () => cambiarPlantilla(idioma, pinta);
    /** La hora y la dirección, si aún no se sabían, quedan guardadas para la próxima. */
    const recordar = () => {
        const h = campo("hora").value, dir = campo("lugar").value.trim();
        if (!hora && horaValida(h)) {
            S.datos.cfg.hora_finde = h;
            S.guardar("cfg");
        }
        if (!salon && dir) {
            const E = datos();
            X.ponerSalon(E.propia ||= {}, { dir });
            guardar(E);
        }
    };
    wa.addEventListener("click", recordar);
    $("[data-a=copiar]", cuerpo).onclick = async () => {
        recordar();
        try {
            await navigator.clipboard.writeText(txt.value);
        }
        catch {
            txt.select();
            document.execCommand("copy");
        }
        toast(t("Mensaje copiado. Pégalo en su chat."));
    };
    dialogo({ titulo: t("Invitar a {n}", { n: nombre }), cuerpo, clase: "disc-dlg sin-foco", pie: [{ texto: t("Cerrar"), valor: null }] });
    pinta();
}
/** El mensaje de siempre, el que sale para todos los oradores. Lo comparte toda la congregación. */
function cambiarPlantilla(idioma, alGuardar) {
    const suyo = datos().invitacion?.[idioma], deAtril = X.INVITACION[idioma];
    const cuerpo = el(`<div class="disc-ver disc-plantilla"><p class="suave" style="margin-top:0">${esc(t("Escríbelo como quieras: saldrá así con todos los oradores, y lo verán también los demás que llevan los discursos."))}</p>
    <textarea data-c="txt" rows="14" aria-label="${esc(t("Mensaje"))}"></textarea>
    <p class="suave peq">${esc(t("Atril cambia lo que va entre corchetes por el dato de cada orador. Toca uno para ponerlo donde estés escribiendo:"))}</p>
    <div class="disc-huecos">${X.HUECOS_INVITACION[idioma].map((h) => `<button type="button" class="btn peq" data-h="[${esc(h)}]">[${esc(h)}]</button>`).join("")}</div></div>`);
    const txt = $("[data-c=txt]", cuerpo);
    txt.value = suyo || deAtril;
    $$("[data-h]", cuerpo).forEach((b) => b.onclick = () => { txt.setRangeText(b.dataset.h, txt.selectionStart, txt.selectionEnd, "end"); txt.focus(); });
    dialogo({ titulo: t("El mensaje de siempre"), cuerpo, clase: "disc-dlg sin-foco", pie: [
            { texto: t("Volver al de Atril"), accion: () => { txt.value = deAtril; } },
            { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const v = txt.value.trim(), E = datos(), todos = { ...(E.invitacion || {}) };
                    if (v && v !== deAtril)
                        todos[idioma] = v;
                    else
                        delete todos[idioma];
                    E.invitacion = todos;
                    guardar(E);
                    d.cerrar();
                    alGuardar();
                    toast(t("Guardado. Desde ahora sale así."));
                } }
        ] });
}

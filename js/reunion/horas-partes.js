// 1.0.162 Poner o quitar las horas de cada parte (el programa, el PDF y el Modo reunión usan lo mismo).
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import { dialogo, el, esc, $, toast } from "../comun/ui.js";
import { horario, horaPuesta, horaValida, HORA_INICIAL } from "../comun/horario.js";
export const horaDeInicio = () => horaPuesta(S.datos.cfg);
/** Activa o quita las horas. La primera vez pregunta a qué hora empieza la reunión. */
export async function ponerHoras(si) {
    if (si && !horaValida(S.datos.cfg.hora_reunion)) {
        await dialogoHoras(true);
        return;
    }
    S.datos.cfg.horas_partes = si;
    S.guardar("cfg");
}
/** La ventana con la hora de inicio y la casilla. Con «s», dice a qué hora acabaría esa semana. */
export function dialogoHoras(activar = !!horaDeInicio(), s) {
    const cfg = S.datos.cfg;
    const cuerpo = el(`<div><label class="check"><input type="checkbox" class="hp-si" ${activar ? "checked" : ""}> ${esc(t("Poner a qué hora empieza y termina cada parte"))}</label>
    <label class="campo" style="margin-top:14px"><span>${esc(t("La reunión empieza a las"))}</span><input type="time" class="hp-hora" value="${esc(horaValida(cfg.hora_reunion) ? cfg.hora_reunion : HORA_INICIAL)}"></label>
    <p class="hp-fin" style="margin:10px 0 0" aria-live="polite"></p>
    <p class="suave peq" style="margin:10px 0 0">${esc(t("Sale en el programa, en el PDF y en el Modo reunión. Después de cada parte de estudiante cuento 1 minuto para el consejo."))}</p></div>`);
    const si = $(".hp-si", cuerpo), hora = $(".hp-hora", cuerpo);
    const pintar = () => {
        hora.disabled = !si.checked;
        $(".hp-fin", cuerpo).textContent = s && si.checked && horaValida(hora.value) ? t("Esta semana termina a las {h}.", { h: horario(s, hora.value).cancion3.fin }) : "";
    };
    si.onchange = pintar;
    hora.oninput = pintar;
    pintar();
    return new Promise((ok) => {
        dialogo({ titulo: t("Horas de cada parte"), cuerpo, alCerrar: () => ok(), pie: [{ texto: t("Cancelar"), valor: null },
                { texto: t("Guardar"), clase: "acento", accion: (d) => {
                        if (si.checked && !horaValida(hora.value)) {
                            toast(t("Escribe a qué hora empieza la reunión."), { error: true });
                            return;
                        }
                        cfg.horas_partes = si.checked;
                        if (horaValida(hora.value))
                            cfg.hora_reunion = hora.value;
                        S.guardar("cfg");
                        d.cerrar();
                    } }] });
    });
}

// 1.0.162 Las horas de cada parte. 1.0.178: con la hora de inicio puesta, en la planificación salen siempre; en el PDF se
// ponen o se quitan en su ventana, sin tocar lo demás.
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import { dialogo, el, esc, $, toast } from "../comun/ui.js";
import { CAMPOS_HORA, horaEnPdf, horaPuesta, horaValida } from "../comun/horario.js";
/** A qué hora empieza la reunión ("" si aún no se ha dicho). */
export const horaReunion = (cual = "entre") => horaPuesta(S.datos.cfg, cual);
/** La hora de inicio, solo si el PDF lleva las horas. */
export const horaPdf = (cual = "entre") => horaEnPdf(S.datos.cfg, cual);
/** Pregunta a qué hora empieza la reunión. «terminaA» dice a qué hora acabaría esa semana. */
export function dialogoHoras({ cual = "entre", terminaA } = {}) {
    const cfg = S.datos.cfg, c = CAMPOS_HORA[cual];
    const cuerpo = el(`<div><label class="campo"><span>${esc(t("La reunión empieza a las"))}</span><input type="time" class="hp-hora" value="${esc(horaReunion(cual) || c.inicial)}"></label>
    <p class="hp-fin" style="margin:10px 0 0" aria-live="polite"></p>
    <p class="suave peq" style="margin:10px 0 0">${esc(t("En el programa verás a qué hora empieza y termina cada parte. En el PDF puedes ponerlas o quitarlas."))}</p></div>`);
    const hora = $(".hp-hora", cuerpo);
    const pintar = () => { $(".hp-fin", cuerpo).textContent = terminaA && horaValida(hora.value) ? t("Esta semana termina a las {h}.", { h: terminaA(hora.value) }) : ""; };
    hora.oninput = pintar;
    pintar();
    return new Promise((ok) => {
        dialogo({ titulo: t("Hora de la reunión"), cuerpo, alCerrar: () => ok(), pie: [{ texto: t("Cancelar"), valor: null },
                { texto: t("Guardar"), clase: "acento", accion: (d) => {
                        if (!horaValida(hora.value)) {
                            toast(t("Escribe a qué hora empieza la reunión."), { error: true });
                            return;
                        }
                        cfg[c.hora] = hora.value;
                        S.guardar("cfg");
                        d.cerrar();
                    } }] });
    });
}

export const HORA_INICIAL = "19:30";
const CONSEJO = 1;
const minutos = (h) => {
    const m = String(h ?? "").match(/^(\d{1,2}):(\d{2})$/);
    return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const hhmm = (n) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export const horaValida = (h) => minutos(h) !== null;
export const CAMPOS_HORA = { entre: { si: "horas_partes", hora: "hora_reunion", inicial: HORA_INICIAL }, finde: { si: "horas_finde", hora: "hora_finde", inicial: "11:00" } };
/** A qué hora empieza la reunión, si se ha dicho; si no, "". */
export const horaPuesta = (cfg, cual = "entre") => (horaValida(cfg[CAMPOS_HORA[cual].hora]) ? cfg[CAMPOS_HORA[cual].hora] : "");
/** Lo mismo, pero solo si el PDF lleva las horas. */
export const horaEnPdf = (cfg, cual = "entre") => (cfg[CAMPOS_HORA[cual].si] ? horaPuesta(cfg, cual) : "");
/** Las horas de la semana, por parte: «cancion1», «intro», «tesoros:0», «maestros:0», «cancion2», «vida:0», «estudio»
 *  (o el discurso del superintendente), «conclusion» y «cancion3». Sin hora de inicio, vacío. */
export function horario(s, inicio) {
    const res = {};
    let n = minutos(inicio);
    if (n === null)
        return res;
    const pon = (id, min, despues = 0) => {
        const dura = Math.max(0, Math.round(Number(min) || 0));
        res[id] = { ini: hhmm(n), fin: hhmm(n + dura) };
        n += dura + (dura ? despues : 0);
    };
    pon("cancion1", 5);
    pon("intro", 1);
    (s.tesoros || []).forEach((p, i) => pon(`tesoros:${i}`, p.min, /lectura/i.test(p.titulo || "") ? CONSEJO : 0));
    (s.maestros || []).forEach((p, i) => pon(`maestros:${i}`, p.min, CONSEJO));
    pon("cancion2", 3);
    (s.vida || []).forEach((p, i) => pon(`vida:${i}`, p.min));
    pon("estudio", s.visita ? 30 : s.estudio?.min || 30);
    pon("conclusion", 3);
    pon("cancion3", 5);
    return res;
}
/** Las horas de unas partes que van una detrás de otra (el fin de semana). */
export function horarioSeguido(partes, inicio) {
    const res = {};
    let n = minutos(inicio);
    if (n === null)
        return res;
    for (const p of partes) {
        res[p.id] = { ini: hhmm(n), fin: hhmm(n + p.min) };
        n += p.min;
    }
    return res;
}
export const textoRango = (r) => (r ? `${r.ini}–${r.fin}` : "");

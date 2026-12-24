// 1.0.162 A qué hora empieza y termina cada parte de la reunión de entre semana, contando desde la hora de inicio.
// La canción y oración, 5 minutos; la introducción, 1; la canción de en medio, 3; la conclusión, 3. Detrás de cada parte
// de estudiante va 1 minuto para el consejo del presidente: con 4 estudiantes, la reunión dura 1 h 45 min.
type Dic = Record<string, any>;
export type Rango = { ini: string; fin: string };
export const HORA_INICIAL = "19:30";
const CONSEJO = 1;

const minutos = (h: unknown) => {
  const m = String(h ?? "").match(/^(\d{1,2}):(\d{2})$/);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const hhmm = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export const horaValida = (h: unknown) => minutos(h) !== null;
/** Las dos reuniones guardan por separado su hora de inicio y si las horas salen en el PDF (1.0.178; en la planificación salen siempre). */
export type Reunion = "entre" | "finde";
export const CAMPOS_HORA = { entre: { si: "horas_partes", hora: "hora_reunion", inicial: HORA_INICIAL }, finde: { si: "horas_finde", hora: "hora_finde", inicial: "11:00" } } as const;
/** A qué hora empieza la reunión, si se ha dicho; si no, "". */
export const horaPuesta = (cfg: Dic, cual: Reunion = "entre"): string => (horaValida(cfg[CAMPOS_HORA[cual].hora]) ? cfg[CAMPOS_HORA[cual].hora] : "");
/** Lo mismo, pero solo si el PDF lleva las horas. */
export const horaEnPdf = (cfg: Dic, cual: Reunion = "entre"): string => (cfg[CAMPOS_HORA[cual].si] ? horaPuesta(cfg, cual) : "");

/** Las horas de la semana, por parte: «cancion1», «intro», «tesoros:0», «maestros:0», «cancion2», «vida:0», «estudio»
 *  (o el discurso del superintendente), «conclusion» y «cancion3». Sin hora de inicio, vacío. */
export function horario(s: Dic, inicio: string): Record<string, Rango> {
  const res: Record<string, Rango> = {};
  let n = minutos(inicio);
  if (n === null) return res;
  const pon = (id: string, min: unknown, despues = 0) => {
    const dura = Math.max(0, Math.round(Number(min) || 0));
    res[id] = { ini: hhmm(n!), fin: hhmm(n! + dura) };
    n! += dura + (dura ? despues : 0);
  };
  pon("cancion1", 5);
  pon("intro", 1);
  (s.tesoros || []).forEach((p: Dic, i: number) => pon(`tesoros:${i}`, p.min, /lectura/i.test(p.titulo || "") ? CONSEJO : 0));
  (s.maestros || []).forEach((p: Dic, i: number) => pon(`maestros:${i}`, p.min, CONSEJO));
  pon("cancion2", 3);
  (s.vida || []).forEach((p: Dic, i: number) => pon(`vida:${i}`, p.min));
  pon("estudio", s.visita ? 30 : s.estudio?.min || 30);
  pon("conclusion", 3);
  pon("cancion3", 5);
  return res;
}
/** Las horas de unas partes que van una detrás de otra (el fin de semana). */
export function horarioSeguido(partes: { id: string; min: number }[], inicio: string): Record<string, Rango> {
  const res: Record<string, Rango> = {};
  let n = minutos(inicio);
  if (n === null) return res;
  for (const p of partes) { res[p.id] = { ini: hhmm(n), fin: hhmm(n + p.min) }; n += p.min; }
  return res;
}
export const textoRango = (r?: Rango) => (r ? `${r.ini}–${r.fin}` : "");

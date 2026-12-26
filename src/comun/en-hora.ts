// 1.0.199 «La reunión va en hora»: cuánto se llevan de retraso, qué se puede acortar y qué partes suelen pasarse (sin pantalla).
import type { Rango } from "./horario.js";

export type Tipo = "cancion" | "intro" | "discurso" | "perlas" | "lectura" | "maestros" | "vida" | "estudio" | "conclusion" | "publico" | "atalaya" | "super";
export interface Tramo { id: string; tipo: Tipo; tit: string; /** Segundos desde que empieza la reunión. */ ini: number; /** Lo que dura, con el minuto de consejo si lo lleva. */ dura: number }
interface ParteConTiempo { id: string; sec: string; tit: string; min: number }

const seg = (h: string) => { const [a, b] = h.split(":").map(Number); return (a * 60 + b) * 60; };

function tipoDe(x: ParteConTiempo): Tipo | null {
  if (x.id.startsWith("cancion")) return "cancion";
  if (x.id === "intro" || x.id === "conclusion" || x.id === "estudio" || x.id === "atalaya" || x.id === "super") return x.id === "estudio" && /superintendent/i.test(x.tit) ? "super" : x.id;
  if (x.id === "discurso") return "publico";
  if (x.id.startsWith("tesoros:")) return /lectura/i.test(x.tit) ? "lectura" : x.id === "tesoros:0" ? "discurso" : "perlas";
  return x.id.startsWith("maestros:") ? "maestros" : x.id.startsWith("vida:") ? "vida" : null;
}
/** Cada parte con su sitio en la reunión. «desdeCero» son sus horas contando desde las 00:00. */
export function tramos(items: ParteConTiempo[], desdeCero: Record<string, Rango>): Tramo[] {
  const con = items.filter((x) => desdeCero[x.id] && tipoDe(x));
  return con.map((x, i) => {
    const ini = seg(desdeCero[x.id].ini), fin = seg(desdeCero[x.id].fin), sig = con[i + 1];
    const hueco = sig ? seg(desdeCero[sig.id].ini) - fin : 0;
    return { id: x.id, tipo: tipoDe(x)!, tit: x.tit, ini, dura: fin - ini + (hueco > 0 && hueco <= 60 ? hueco : 0) };
  });
}
/** Segundos de retraso (negativo: van por delante) si lo que falta dura lo previsto. «ahora», desde la hora de inicio; «llevan», en esta parte. */
export const retraso = (x: Tramo, ahora: number, llevan: number) => ahora + Math.max(0, x.dura - llevan) - (x.ini + x.dura);
/** Minutos enteros: por debajo de uno, van en hora. */
export const enMinutos = (s: number) => Math.trunc(s / 60) || 0;

/** Cuántos minutos se pueden quitar: solo donde se comenta con el auditorio y en la conclusión. Nunca a los estudiantes, los discursos ni las canciones. */
function margen(x: Tramo): number {
  switch (x.tipo) {
    case "perlas": return 2;
    case "vida": return Math.floor(x.dura / 300);
    case "estudio": case "atalaya": return 5;
    case "conclusion": return 1;
    default: return 0;
  }
}
export interface Recorte { id: string; tit: string; min: number }
/** De dónde quitar «min» minutos: la parte más larga que lo cubra sola; si ninguna puede, entre varias. «faltan»: los que no hay de dónde sacar. */
export function recortes(todos: Tramo[], i: number, llevan: number, min: number): { partes: Recorte[]; faltan: number } {
  const puede = todos.slice(i).map((x, j) => {
    // en la parte de ahora, solo lo que aún le queda por delante
    const m = j ? margen(x) : Math.min(margen(x), Math.floor((x.dura - llevan) / 60) - 1);
    return { x, m };
  }).filter((p) => p.m > 0);
  const partes: Recorte[] = [];
  let faltan = min;
  for (const p of [...puede].sort((a, b) => b.m - a.m || b.x.dura - a.x.dura)) {
    if (faltan <= 0) break;
    const n = Math.min(p.m, faltan);
    partes.push({ id: p.x.id, tit: p.x.tit, min: n });
    faltan -= n;
  }
  const orden = todos.map((x) => x.id);
  return { partes: partes.sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id)), faltan: Math.max(0, faltan) };
}

// ---------------------------------------------------------------- lo que ha durado cada reunión
/** r: segundos de retraso al acabar. p: de cada clase de parte, los segundos de más (o de menos) de cada una. Sin nombres. */
export interface Medida { r: number; p: Partial<Record<Tipo, number[]>> }
export type Tiempos = Record<string, { entre?: Medida; finde?: Medida }>;
const SEMANAS = 20;
const OLVIDO = 30 * 60;

/** Las partes de hoy que se han pasado un minuto o más. */
export const pasadas = (todos: Tramo[], hechos: Map<string, number>) => todos.map((x) => ({ tit: x.tit, min: enMinutos((hechos.get(x.id) || 0) - x.dura) })).filter((x) => x.min >= 1);
/** Lo que se guarda. Una parte que apenas se ha abierto (un toque de más en «Siguiente») no cuenta, ni un reloj que se quedó en marcha. */
export function medir(todos: Tramo[], hechos: Map<string, number>, r: number): Medida {
  const p: Medida["p"] = {};
  for (const x of todos) {
    const s = hechos.get(x.id) || 0;
    if (s >= x.dura / 4 && s - x.dura < OLVIDO) (p[x.tipo] ||= []).push(Math.round(s - x.dura));
  }
  return { r: Math.round(r), p };
}
export function guardarMedida(antes: Tiempos | undefined, mier: string, cual: "entre" | "finde", m: Medida): Tiempos {
  const t: Tiempos = { ...antes, [mier]: { ...antes?.[mier], [cual]: m } };
  return Object.fromEntries(Object.entries(t).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, SEMANAS));
}
export interface Costumbre { tipo: Tipo; veces: number; de: number; min: number }
export const MINIMO = 3;
/** Las clases de parte que se pasan un minuto o más en al menos la mitad de las reuniones medidas (de tres en adelante), la peor primero. */
export function suelenPasarse(t: Tiempos | undefined, cual: "entre" | "finde"): { reuniones: number; tarde: number; partes: Costumbre[] } {
  const ms = Object.values(t || {}).map((x) => x?.[cual]).filter((x): x is Medida => !!x?.p);
  const de = new Map<Tipo, number[]>();                 // de cada reunión, lo que más se pasó una parte de esa clase
  for (const m of ms) for (const [k, v] of Object.entries(m.p) as [Tipo, number[]][]) if (v.length) de.set(k, [...(de.get(k) || []), Math.max(...v)]);
  const partes = [...de].map(([tipo, v]) => {
    const mas = v.filter((s) => s >= 60);
    return { tipo, veces: mas.length, de: v.length, min: mas.length ? Math.round(mas.reduce((a, b) => a + b, 0) / mas.length / 60) : 0 };
  }).filter((x) => x.de >= MINIMO && x.veces * 2 >= x.de).sort((a, b) => b.veces / b.de - a.veces / a.de || b.min - a.min);
  return { reuniones: ms.length, tarde: ms.filter((m) => m.r >= 60).length, partes };
}

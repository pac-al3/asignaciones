// 1.0.179 El nombre de cada canción y el texto bíblico en el que se basa. La lista completa va en Atril (canciones-lista.ts);
// de las que salgan después, el nombre se pide a jw.org en reunion/canciones-jw.ts y se añade aquí.
import { LISTA } from "./canciones-lista.js";

export interface Cancion { nombre: string; texto: string }
/** Canciones más nuevas que la lista: { es: { 165: "nombre" }, va: {…} }. */
export type CancionesNuevas = Record<string, Record<string, string>>;
let nuevas: CancionesNuevas = {};
export function ponerNuevas(x: CancionesNuevas) { nuevas = x; }

/** «12», «12 y oración», 12 → 12. Cero si no hay número. */
export const numeroCancion = (x: unknown) => Number(String(x ?? "").match(/^\s*(\d{1,3})(?!\d)/)?.[1] || 0);
export function cancion(x: unknown, idioma: string): Cancion | null {
  const n = numeroCancion(x), f = LISTA[n - 1];
  if (f) return idioma === "va" && f[2] ? { nombre: f[2], texto: f[3] } : { nombre: f[0], texto: f[1] };
  const nombre = nuevas[idioma]?.[n] || nuevas.es?.[n];
  return nombre ? { nombre, texto: "" } : null;
}
/** «Tu nombre es Jehová (Salmo 83:18)», o nada si no se conoce. */
export function nombreYTexto(x: unknown, idioma: string) {
  const c = cancion(x, idioma);
  return !c ? "" : c.texto ? `${c.nombre} (${c.texto})` : c.nombre;
}
/** Lee la respuesta de jw.org (los títulos vienen como «165. Nombre») y se queda con las que no están en la lista. */
export function nuevasDeRespuesta(respuesta: unknown): Record<string, string> {
  const res: Record<string, string> = {};
  const files = (respuesta as { files?: Record<string, { MP3?: unknown }> } | null)?.files || {};
  for (const idioma of Object.values(files)) {
    if (!Array.isArray(idioma?.MP3)) continue;
    for (const x of idioma.MP3 as Array<{ title?: unknown; track?: unknown }>) {
      const m = String(x?.title || "").replace(/&nbsp;|\s+/g, " ").trim().match(/^(\d{1,3})\. (.+)$/);
      // las que llevan audiodescripción repiten el número con otra pista
      if (m && Number(m[1]) === Number(x.track) && Number(m[1]) > LISTA.length) res[m[1]] = m[2].slice(0, 200);
    }
  }
  return res;
}

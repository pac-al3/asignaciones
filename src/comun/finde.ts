// 1.0.143 La reunión del fin de semana: lo que no está en Servicios ni en Discursos (sin DOM, para poder probarlo).
// cfg.finde = {
//   semanas: { "miércoles": { cancion, tema, conductor, presidente, lector } },
//   fijos: [{ id, desde: "miércoles", nombre }] }        ← quién conduce siempre La Atalaya, y desde cuándo
// El presidente y el lector son los de Servicios (la oración de inicio del sábado y «atalaya»); aquí solo se guardan
// si quien los pone no lleva los servicios, hasta que el dispositivo de quien los lleva los recoge.
// cfg.atalaya_temas = { es|va: { "miércoles": { t: título, d: número de documento de jw.org } } }
import { mesDeNombre } from "./guia.js";
import { clave, diaSemana, fechaValida, masDias } from "./texto-fechas.js";

export interface SemanaFinde { cancion?: string; tema?: string; conductor?: string; presidente?: string; lector?: string }
export interface Finde { semanas?: Record<string, SemanaFinde>; fijos?: Array<{ id: string; desde: string; nombre: string }> }
export interface TemaAtalaya { t: string; d: number }
export interface Discurso { id: string; f: string; n: number; o: string }
interface CfgFinde { finde?: Finde; discursos?: { dados?: Discurso[] } | null; dia_finde?: number }

export const datosFinde = (cfg: CfgFinde, mier: string): SemanaFinde => cfg.finde?.semanas?.[mier] || {};
/** Quién conduce siempre La Atalaya en esa semana ("" si no se ha elegido a nadie). */
export function conductorFijo(cfg: CfgFinde, mier: string) {
  const antes = (cfg.finde?.fijos || []).filter((x) => x.desde <= mier).sort((a, b) => (a.desde < b.desde ? 1 : -1));
  return antes[0]?.nombre || "";
}
export const conductorAtalaya = (cfg: CfgFinde, mier: string) => datosFinde(cfg, mier).conductor || conductorFijo(cfg, mier);
/** Cambia quién la conduce siempre, a partir de esa semana (lo de antes se queda como fue). */
export function ponerConductorFijo(cfg: CfgFinde, nombre: string, desde: string) {
  const f = (cfg.finde ||= {});
  f.fijos = [...(f.fijos || []).filter((x) => x.desde < desde), { id: desde, desde, nombre }];
}
export function ponerFinde(cfg: CfgFinde, mier: string, k: keyof SemanaFinde, valor: string) {
  const f = (cfg.finde ||= {}), semanas = (f.semanas ||= {});
  const s = { ...(semanas[mier] || {}) };
  if (valor) s[k] = valor; else delete s[k];
  if (Object.keys(s).length) semanas[mier] = s; else delete semanas[mier];
}
/** El discurso de ese fin de semana (en Discursos): el del día de la reunión o, si no, el del otro día del fin de semana. */
export function discursoFinde(cfg: CfgFinde, mier: string): Discurso | null {
  const dados = (cfg.discursos?.dados || []).filter((d) => d && d.f >= masDias(mier, 3) && d.f <= masDias(mier, 4));
  const dia = masDias(mier, Number(cfg.dia_finde ?? 5) - 2);
  return dados.find((d) => d.f === dia) || dados[0] || null;
}
/** ¿Tiene ya algo ese fin de semana que impide leer La Atalaya (la conduce o da el discurso)? */
export function ocupadoFinde(cfg: CfgFinde, mier: string, nombre: string) {
  const k = clave(nombre);
  return [conductorAtalaya(cfg, mier), discursoFinde(cfg, mier)?.o || ""].some((n) => n && clave(n) === k);
}
export function renombrarFinde(cfg: CfgFinde, viejo: string, nuevo: string) {
  const igual = (n?: string) => !!n && clave(n) === clave(viejo);
  for (const x of cfg.finde?.fijos || []) if (igual(x.nombre)) x.nombre = nuevo;
  for (const s of Object.values(cfg.finde?.semanas || {})) for (const k of ["conductor", "presidente", "lector"] as const) if (igual(s[k])) s[k] = nuevo;
}

// ---------------------------------------------------------------- los temas de La Atalaya, de jw.org
/** El número de La Atalaya que se estudia en un mes: sale dos meses antes (diciembre, el de octubre). */
export function numeroAtalaya(anio: number, mes: number) {
  const n = anio * 12 + mes - 1 - 2;
  return `${Math.floor(n / 12)}${String((n % 12) + 1).padStart(2, "0")}`;
}
// «… (7-13 de diciembre)», «… (30 de noviembre-6 de diciembre)», «… (del 7 al 13 de desembre)», «… (de l'11 al 17 de gener de 2027)»
const RE_SEMANA = /^(.+?)\s*\((?:del\s+|de\s+l['’])?(\d{1,2})(?:\s+(?:de\s+|d['’])(\p{L}+)(?:\s+(?:de|del)\s+\d{4})?)?(?:\s*[-–—]\s*|\s+al?\s+(?:l['’])?)(\d{1,2})\s+(?:de\s+|d['’])(\p{L}+)(?:\s+(?:de|del)\s+\d{4})?\)\s*$/iu;
/** Lee la respuesta de jw.org (los artículos en audio llevan su semana en el título) → { miércoles: tema }. */
export function temasDeNumero(respuesta: unknown, numero: string): Record<string, TemaAtalaya> {
  const res: Record<string, TemaAtalaya> = {};
  const anio = Number(numero.slice(0, 4)), mesNumero = Number(numero.slice(4));
  const files = (respuesta as { files?: Record<string, { MP3?: unknown }> } | null)?.files || {};
  for (const idioma of Object.values(files)) {
    if (!Array.isArray(idioma?.MP3)) continue;
    for (const x of idioma.MP3 as Array<{ title?: unknown; docid?: unknown }>) {
      const m = String(x?.title || "").replace(/&nbsp;| /g, " ").match(RE_SEMANA);
      const mes = m && mesDeNombre(m[3] || m[5]);
      if (!m || !mes) continue;
      const lunes = fechaValida(mes < mesNumero ? anio + 1 : anio, mes, Number(m[2]));
      if (!lunes || diaSemana(lunes) !== 0) continue;
      res[masDias(lunes, 2)] = { t: m[1].trim().slice(0, 300), d: Number(x.docid) || 0 };
    }
  }
  return res;
}

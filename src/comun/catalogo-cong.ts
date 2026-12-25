// 1.0.191 Las congregaciones que Atril ya conoce: las de la lista (Valencia y alrededores) y las creadas en Atril que quieren salir.
// Aquí se decide de qué municipio es cada una. Sin DOM, para poder probarlo en Node.
import { CONGREGACIONES } from "./congregaciones-lista.js";

export interface CongLista { nombre: string; idioma: string; lugar: string; pais: string }
/** El centro de cada municipio (GeoNames, CC BY 4.0): el punto del mapa hasta saber la dirección del salón. */
export const PUNTOS: Record<string, [number, number]> = {
  "Alaquàs": [39.4557, -0.461],
  "Alberic": [39.1167, -0.5167],
  "Alcoi": [38.7054, -0.4743],
  "Aldaia": [39.4657, -0.4601],
  "Alfafar": [39.4167, -0.3833],
  "Algemesí": [39.1904, -0.4357],
  "Alzira": [39.15, -0.4333],
  "Benetúser": [39.4226, -0.3969],
  "Benifaió": [39.2844, -0.426],
  "Burjasot": [39.5098, -0.4133],
  "Burriana": [39.889, -0.085],
  "Buñol": [39.4167, -0.7833],
  "Carcaixent": [39.1218, -0.4481],
  "Castelló": [39.9857, -0.0493],
  "Catarroja": [39.4, -0.4],
  "Chiva": [39.4667, -0.7167],
  "Cuart de Poblet": [39.4814, -0.4394],
  "Cullera": [39.1667, -0.25],
  "Gandia": [38.9667, -0.1833],
  "L'Alcúdia": [39.1972, -0.5054],
  "La Pobla de Vallbona": [39.5975, -0.5547],
  "Manises": [39.4914, -0.4635],
  "Masamagrell": [39.5667, -0.3333],
  "Meliana": [39.5333, -0.3333],
  "Mislata": [39.4752, -0.4183],
  "Moncada": [39.5455, -0.3955],
  "Nules": [39.8536, -0.1564],
  "Onda": [39.965, -0.2604],
  "Onteniente": [38.8219, -0.606],
  "Paterna": [39.5026, -0.4408],
  "Pego": [38.843, -0.1171],
  "Picasent": [39.3635, -0.4595],
  "Ribarroja del Turia": [39.5459, -0.5707],
  "Sagunto": [39.6833, -0.2667],
  "Segorbe": [39.85, -0.4833],
  "Silla": [39.3626, -0.4117],
  "Sueca": [39.2026, -0.3111],
  "Torrent": [39.437, -0.4655],
  "Vall de Uxó": [39.8234, -0.2326],
  "València": [39.4739, -0.3797],
  "Xàtiva": [38.9904, -0.5185],
};
const plano = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const PUNTO_DE = new Map(Object.entries(PUNTOS).map(([k, v]) => [plano(k), v]));
export const puntoDe = (municipio: string) => PUNTO_DE.get(plano(municipio)) || null;

/** «València - Cabanyal» → municipio «València», localidad «Cabanyal». Sin guion: el nombre es el municipio, salvo que se haya escrito otra población. */
export function partes(c: { nombre: string; lugar?: string; dir?: string }) {
  const m = /^(.+?)\s+[-–]\s+(.+)$/.exec(c.nombre);
  if (m) return { municipio: m[1]!, localidad: m[2]! };
  // si trae dirección, «lugar» es donde está el salón, que puede ser otro municipio
  return c.lugar && !c.dir && plano(c.lugar) !== plano(c.nombre) && !puntoDe(c.nombre) ? { municipio: c.lugar, localidad: c.nombre } : { municipio: c.nombre, localidad: "" };
}
const K = "asig.congs_atril";
/** Las creadas en Atril, tal como llegaron la última vez (para verlas también sin conexión). */
function deAtril(): CongLista[] {
  try { const l = JSON.parse(localStorage.getItem(K) || "[]"); return Array.isArray(l) ? l.filter((c) => c && c.nombre) : []; } catch { return []; }
}
/** Guarda las que llegan del servidor. Devuelve si hay algo nuevo. */
export function recordarDeAtril(l: CongLista[]) {
  const n = JSON.stringify(l), nuevo = n !== (localStorage.getItem(K) || "[]");
  if (nuevo) localStorage.setItem(K, n);
  return nuevo;
}
/** Todas las que se conocen, sin repetir. */
export function catalogo(): CongLista[] {
  const r = new Map<string, CongLista>();
  for (const i of ["es", "va"] as const) for (const nombre of CONGREGACIONES[i]) r.set(plano(nombre), { nombre, idioma: i, lugar: partes({ nombre }).municipio, pais: "ES" });
  for (const c of deAtril()) if (!r.has(plano(c.nombre))) r.set(plano(c.nombre), { nombre: c.nombre, idioma: c.idioma || "", lugar: c.lugar || "", pais: c.pais || "" });
  return [...r.values()];
}
/** ¿Es la propia? Su nombre puede estar escrito más corto: «Cabanyal», «Valencia Cabanyal» o «Sueca». */
export function esLaPropia(propia: string, idioma: string, c: { nombre: string; idioma?: string }) {
  const p = plano(propia), n = plano(c.nombre);
  if (!p) return false;
  if (p === n) return true;
  const { municipio, localidad } = partes({ nombre: c.nombre });
  if (!localidad || (c.idioma && idioma && c.idioma !== idioma)) return false;
  if (p === plano(localidad)) return !/^(norte|sur|este|oeste|centro)$/.test(p);
  return p === plano(municipio) && catalogo().filter((x) => plano(partes(x).municipio) === p && x.idioma === idioma).length === 1;
}
export interface Grupo<T> { municipio: string; l: Array<T & { localidad: string }> }
/** Por municipio, en orden alfabético; «primero» va delante. */
export function porMunicipio<T extends { nombre: string; lugar?: string; dir?: string }>(l: T[], primero = ""): Grupo<T>[] {
  const g = new Map<string, Grupo<T>>();
  for (const c of l) {
    const { municipio, localidad } = partes(c), k = plano(municipio);
    if (!g.has(k)) g.set(k, { municipio, l: [] });
    g.get(k)!.l.push({ ...c, localidad });
  }
  const orden = (a: string, b: string) => a.localeCompare(b, "ca"), p = plano(primero);
  return [...g.values()].map((x) => ({ ...x, l: x.l.sort((a, b) => orden(a.localidad, b.localidad)) }))
    .sort((a, b) => (plano(b.municipio) === p ? 1 : 0) - (plano(a.municipio) === p ? 1 : 0) || orden(a.municipio, b.municipio));
}
export const encaja = (c: { nombre: string; lugar?: string }, texto: string) => plano(`${c.nombre} ${c.lugar || ""}`).includes(plano(texto));

import type { Hermano } from "../../tipos/dominio.js";
import type { GruposCampo } from "../predicacion/modelo.js";
// 1.0.150 Los grupos de la congregación (sin pantalla): quién va en cada uno, su responsable y su auxiliar.
// cfg.grupos_campo = { n: 8, resp: { "1": "Nombre" }, aux: { "1": "Nombre" } }   ·   hermano: h.grupo_campo = 3
import * as L from "../logica.js";
import { grupos, grupoDe } from "../predicacion/ppoc-logica.js";

export type Cargo = "resp" | "aux";
type Cfg = Record<string, unknown>;
const CARGOS: Cargo[] = ["resp", "aux"];
const mismo = (a: string, b: string) => !!a && L.clave(a) === L.clave(b);

/** Los que siguen en la congregación, por orden alfabético. */
export const enCongregacion = (lista: Hermano[]) => lista.filter((h) => h.nombre && !h.situacion).sort((a, b) => a.nombre.localeCompare(b.nombre));
/** Su grupo, o 0 si no tiene o el suyo ya no existe. */
export const suGrupo = (cfg: Cfg, h: Hermano) => { const g = grupoDe(h); return g >= 1 && g <= grupos(cfg).n ? g : 0; };
/** Pueden ser responsables o auxiliares los varones bautizados (1.0.192: si no están «De momento no»). */
export const puedeLlevar = (h: Hermano) => !h.situacion && h.activo !== false && h.sexo === "H" && ["anciano", "siervo", "bautizado"].includes(h.privilegio || "");
/** Quien tiene el cargo, si sigue en la congregación y puede tener asignaciones. */
export function conCargo(cfg: Cfg, lista: Hermano[], cargo: Cargo, n: number): Hermano | null {
  const nombre = grupos(cfg)[cargo][n] || "";
  return lista.find((h) => !h.situacion && h.activo !== false && mismo(h.nombre, nombre)) || null;
}
/** El cargo de un hermano y en qué grupo, o null. */
export function cargoDe(cfg: Cfg, h: Hermano): { cargo: Cargo; n: number } | null {
  const G = grupos(cfg);
  for (let n = 1; n <= G.n; n++) for (const cargo of CARGOS) if (mismo(G[cargo][n], h.nombre)) return { cargo, n };
  return null;
}
function guardable(cfg: Cfg): GruposCampo {
  const G = grupos(cfg);
  const g: GruposCampo = { ...(cfg.grupos_campo as object || {}), n: G.n, resp: { ...G.resp }, aux: { ...G.aux } };
  cfg.grupos_campo = g;
  return g;
}
/** Pone a alguien en un grupo (0 = sin grupo). Si llevaba otro grupo, deja de llevarlo. */
export function colocar(cfg: Cfg, h: Hermano, n: number) {
  h.grupo_campo = n || "";
  const g = guardable(cfg);
  for (const cargo of CARGOS) for (const k of Object.keys(g[cargo])) if (Number(k) !== n && mismo(g[cargo][k], h.nombre)) delete g[cargo][k];
}
/** Elige al responsable o al auxiliar de un grupo (null = nadie). Pasa a ese grupo y no puede tener los dos cargos. */
export function ponerCargo(cfg: Cfg, cargo: Cargo, n: number, h: Hermano | null) {
  if (h) colocar(cfg, h, n);
  const g = guardable(cfg);
  const otro = cargo === "resp" ? "aux" : "resp";
  if (!h) { delete g[cargo][n]; return; }
  if (mismo(g[otro][n], h.nombre)) delete g[otro][n];
  g[cargo][n] = h.nombre;
}
/** Cambia cuántos grupos hay. Los de un grupo que se quita se quedan sin grupo. */
export function cambiarNumero(cfg: Cfg, lista: Hermano[], n: number) {
  const g = guardable(cfg);
  g.n = Math.max(0, Math.min(30, Math.round(n) || 0));
  for (const cargo of CARGOS) for (const k of Object.keys(g[cargo])) if (Number(k) > g.n) delete g[cargo][k];
  for (const h of lista) if (grupoDe(h) > g.n) h.grupo_campo = "";
}
/** Al cambiar el nombre de un hermano, sigue llevando su grupo. */
export function renombrarEnGrupos(cfg: Cfg, viejo: string, nuevo: string) {
  if (!cfg.grupos_campo) return;
  const g = guardable(cfg);
  for (const cargo of CARGOS) for (const k of Object.keys(g[cargo])) if (mismo(g[cargo][k], viejo)) g[cargo][k] = nuevo;
}

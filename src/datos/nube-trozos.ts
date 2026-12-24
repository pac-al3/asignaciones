// 1.0.173 Los datos de los hermanos y los ajustes, en trozos: a cada dispositivo le llegan solo los de su tarea.
// El servidor no puede mirar dentro de lo cifrado, así que lo que no es para todos tiene que ir en un trozo aparte: él
// decide por la clave del trozo quién lo recibe (puedo_leer) y quién lo cambia (puedo_guardar) en nube/esquema.sql.
// Las dos tablas de aquí tienen que decir lo mismo que esas dos funciones (lo vigila pruebas/trozos.test.mjs).
//
// Cada hermano lleva un «id» que une sus trozos. Aquí no hay DOM ni red.
import type { Hermano, Hermanos as DatosHermanos } from "../../tipos/dominio.js";
import { CAMPOS_HERMANO } from "../comun/hermanos-reglas.js";
import { clave } from "../comun/texto-fechas.js";
import { igual, volcar } from "./nube-fusion.js";

type Ficha = Hermano & Record<string, any>;
type Mapa = Record<string, Record<string, any>>;
/** El último valor común de un trozo (null si no se tiene). */
export type Previo = (trozo: string) => any;
type Quien = "todos" | "responsable" | string[];

/** Qué campos de cada hermano van en cada trozo. Uno que no esté aquí va a «her:priv» (solo quien lo lleva todo). */
export const CAMPOS_TROZO: Record<string, string[]> = {
  "her:base": ["nombre", "sexo", "privilegio", "grupo_campo", "conyuge"],
  "her:cuando": ["activo", "fuera", "semanas_mes", "ppoc", "ppoc_enc", "ppoc_dias_enc", "ppoc_con", "juntos_ppoc"],
  "her:tel": ["telefono", "contacto", "sin_app"],
  "her:partes": ["lectura", "discurso", "demostracion", "ayudante", "lector", "solo_auxiliar", "solo_ayudante", "puede", "frec"],
  "her:serv": ["servicios", "discursos"],
  "her:est": ["nuevo_desde", "pareja", "no_con", "mejor_con", "lecciones", "etiquetas"],
};
const MAPAS = Object.keys(CAMPOS_TROZO).filter((k) => k !== "her:base");
const DE_CAMPO = new Map(Object.entries(CAMPOS_TROZO).flatMap(([t, l]) => l.map((c) => [c, t] as const)));

/** Quién recibe y quién cambia cada trozo. */
export const REGLAS: Record<string, { leer: Quien; guardar: Quien }> = {
  "her:base": { leer: "todos", guardar: "responsable" },
  "her:priv": { leer: "responsable", guardar: "responsable" },
  "her:cuando": { leer: "todos", guardar: "todos" },                 // cada uno pone su propia disponibilidad
  "her:tel": { leer: ["hojitas", "territorios"], guardar: ["hojitas", "territorios"] },
  "her:partes": { leer: ["reunion", "hojitas", "servicios"], guardar: ["reunion", "hojitas", "servicios"] },
  "her:serv": { leer: ["reunion", "hojitas", "servicios", "discursos"], guardar: ["reunion", "servicios", "discursos"] },
  "her:est": { leer: ["reunion", "hojitas"], guardar: ["reunion", "hojitas"] },
  "cfg:gen": { leer: "todos", guardar: ["reunion", "hojitas", "servicios", "discursos"] },
  "cfg:serv": { leer: "todos", guardar: ["servicios"] },
  "cfg:ppoc": { leer: "todos", guardar: ["ppoc"] },
  "cfg:disc": { leer: "todos", guardar: ["reunion", "discursos"] },   // quién da cada discurso (sale en «lo que me toca»)
  "cfg:orad": { leer: ["reunion", "hojitas", "discursos"], guardar: ["reunion", "discursos"] },
  "cfg:terr": { leer: ["territorios"], guardar: ["territorios"] },
};
export const TROZOS = Object.keys(REGLAS);
export const esTrozo = (k: string) => k in REGLAS;
/** El orden en que se reciben: primero quién hay, para que lo demás encuentre a su dueño. Al subir, al revés. */
export const ORDEN = ["her:base", "her:priv", ...TROZOS.filter((k) => k !== "her:base" && k !== "her:priv")];
const cumple = (q: Quien, perfil: string) => q === "todos" || (q !== "responsable" && perfil.split("+").some((t) => q.includes(t)));
/** ¿Recibe ese trozo quien tiene esas tareas? (perfil: «reunion+hojitas»; «todo» lo recibe todo; «pendiente», nada) */
export const leeTrozo = (k: string, perfil: string) => perfil === "todo" || (perfil !== "pendiente" && cumple(REGLAS[k]!.leer, perfil));
export const guardaTrozo = (k: string, perfil: string) => perfil === "todo" || (perfil !== "pendiente" && cumple(REGLAS[k]!.guardar, perfil));

// ---------------------------------------------------------------- hermanos
const copia = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
const deSerie = (c: string) => (c === "puede" ? {} : (CAMPOS_HERMANO as Record<string, unknown>)[c]);
/** Lo de esa ficha que no es lo de serie (lo de serie no se guarda). */
function extraer(h: Ficha, campos: string[]) {
  const r: Record<string, any> = {};
  for (const c of campos) if (h[c] !== undefined && !igual(h[c], deSerie(c))) r[c] = h[c];
  return r;
}
const sobran = (h: Ficha) => Object.keys(h).filter((c) => c !== "id" && !DE_CAMPO.has(c));
export const nuevoId = () => [...crypto.getRandomValues(new Uint8Array(9))].map((x) => (x % 36).toString(36)).join("");
/** Todos con su id (y sin dos iguales, por si se duplicó una ficha). */
export function ponerIds(lista: Ficha[]) {
  const vistos = new Set<string>();
  for (const h of lista) { if (!h.id || vistos.has(h.id)) h.id = nuevoId(); vistos.add(h.id); }
}
/** Las personas de aquí que ya están en la congregación con otro id toman el de allí (por el nombre). */
export function casarIds(lista: Ficha[], alli: Array<{ id?: string; nombre: string }>) {
  const idsAlli = new Set(alli.map((x) => x.id)), usados = new Set(lista.map((h) => h.id).filter((x) => x && idsAlli.has(x)));
  const libres = new Map<string, string[]>();
  for (const x of alli) if (x.id && !usados.has(x.id)) libres.set(clave(x.nombre), [...(libres.get(clave(x.nombre)) || []), x.id]);
  for (const h of lista) if (!h.id || !idsAlli.has(h.id)) { const id = libres.get(clave(h.nombre))?.shift(); if (id) h.id = id; }
}
const personas = (v: any): any[] => (v && Array.isArray(v.lista) ? v.lista : []);

/** Las fichas de este dispositivo, en trozos. Quien ya no está en la congregación (situación) va entero en «her:priv».
 *  `todo`: lleva las fichas; solo él borra a alguien de los demás trozos. Lo que hay en un trozo de alguien que aquí
 *  aún no se conoce no se toca: puede que su ficha esté por llegar. */
export function partirHermanos(H: DatosHermanos, previo: Previo, todo: boolean): Record<string, any> {
  const lista = H.lista as Ficha[];
  ponerIds(lista);
  const dentro = lista.filter((h) => !h.situacion), ids = new Set(lista.map((h) => h.id!));
  const conocidos = new Set([...personas(previo("her:base")), ...personas(previo("her:priv"))].map((x) => x.id));
  const r: Record<string, any> = {
    "her:base": { correcciones: H.correcciones || {}, dudosos: H.dudosos || [],
      lista: dentro.map((h) => ({ id: h.id, nombre: h.nombre, ...extraer(h, CAMPOS_TROZO["her:base"]!) })) },
  };
  const porPersona = (trozo: string, antes: Mapa, campos: (h: Ficha) => string[]) => {
    const m: Mapa = {};
    for (const [id, x] of Object.entries(antes || {})) if (!ids.has(id) && !(todo && conocidos.has(id))) m[id] = x;
    for (const h of dentro) { const x = extraer(h, campos(h)); if (Object.keys(x).length) m[h.id!] = x; }
    return m;
  };
  for (const k of MAPAS) r[k] = porPersona(k, previo(k), () => CAMPOS_TROZO[k]!);
  r["her:priv"] = { lista: lista.filter((h) => h.situacion).map((h) => ({ ...h })).sort((a, b) => (a.id! < b.id! ? -1 : 1)), mas: porPersona("her:priv", previo("her:priv")?.mas, sobran) };
  return r;
}
function ponerCampos(h: Ficha, campos: string[], v: Record<string, any> | undefined) {
  for (const c of campos) {
    const x = v && c in v ? copia(v[c]) : copia(deSerie(c));
    if (x === undefined) delete h[c]; else (h as any)[c] = volcar(h[c], x);
  }
}
/** Una ficha entera a partir de los trozos que se tienen. */
function montar(x: any, previo: Previo): Ficha {
  const h = { id: x.id } as Ficha;
  for (const c of Object.keys(CAMPOS_HERMANO)) if (!DE_CAMPO.has(c)) (h as any)[c] = copia(deSerie(c));
  for (const k of MAPAS) ponerCampos(h, CAMPOS_TROZO[k]!, previo(k)?.[x.id]);
  Object.assign(h, copia(previo("her:priv")?.mas?.[x.id] || {}));
  ponerCampos(h, CAMPOS_TROZO["her:base"]!, x);
  return h;
}
/** Pone un trozo en las fichas de este dispositivo, sin cambiar de objeto las que ya están. */
export function ponerHermanos(H: DatosHermanos, trozo: string, valor: any, previo: Previo) {
  const lista = H.lista as Ficha[], porId = new Map(lista.map((h) => [h.id, h]));
  const poner = (l: Ficha[]) => { lista.splice(0, lista.length, ...l); };
  if (trozo === "her:base") {
    const v = valor || {}, ids = new Set(personas(v).map((x) => x.id));
    H.correcciones = volcar(H.correcciones, copia(v.correcciones || {}));
    H.dudosos = volcar(H.dudosos, copia(v.dudosos || []));
    poner([...personas(v).map((x) => {
      const h = porId.get(x.id);
      if (!h) return montar(x, previo);
      if (!h.situacion) ponerCampos(h, CAMPOS_TROZO["her:base"]!, x);      // si ya no está, manda «her:priv»
      return h;
    }), ...lista.filter((h) => h.situacion && !ids.has(h.id!))]);
  } else if (trozo === "her:priv") {
    const v = valor || {}, fuera = new Map(personas(v).map((x) => [x.id, x])), base = new Map(personas(previo("her:base")).map((x) => [x.id, x]));
    const r: Ficha[] = [];
    for (const h of lista) {
      const x = fuera.get(h.id);
      if (x) r.push(volcar(h, copia(x)));
      else if (h.situacion) { const b = base.get(h.id); if (b) r.push(montar(b, previo)); }   // ha vuelto (o se ha borrado)
      else {
        const m = v.mas?.[h.id!] || {}, campos = new Set([...sobran(h), ...Object.keys(m)]);
        for (const c of Object.keys(CAMPOS_HERMANO)) if (!DE_CAMPO.has(c)) campos.add(c);
        ponerCampos(h, [...campos], m); r.push(h);
      }
    }
    poner([...r, ...[...fuera.values()].filter((x) => !porId.has(x.id)).map((x) => copia(x) as Ficha)]);
  } else for (const h of lista) if (!h.situacion) ponerCampos(h, CAMPOS_TROZO[trozo]!, valor?.[h.id!]);
}

// ---------------------------------------------------------------- ajustes
const DE_PPOC = new Set(["ppoc", "ppoc_extras", "ppoc_lugares"]), DE_SERV = new Set(["puestos2", "acom_sitios", "limpieza"]);
const trozoDeAjuste = (k: string) => (k.startsWith("terr_") || k === "plano_fondo" ? "cfg:terr" : DE_PPOC.has(k) ? "cfg:ppoc"
  : k.startsWith("serv_") || DE_SERV.has(k) ? "cfg:serv" : "cfg:gen");
/** Los ajustes compartidos, en trozos (los oradores, con sus congregaciones, aparte de quién da cada discurso). */
export function partirAjustes(cfg: Record<string, any>): Record<string, any> {
  const r: Record<string, any> = { "cfg:gen": {}, "cfg:serv": {}, "cfg:ppoc": {}, "cfg:disc": {}, "cfg:orad": {}, "cfg:terr": {} };
  for (const [k, v] of Object.entries(cfg)) {
    if (v === undefined) continue;
    if (k !== "discursos" || !v || typeof v !== "object") { r[trozoDeAjuste(k)][k] = v; continue; }
    const { oradores, ...resto } = v;
    r["cfg:disc"] = resto;
    if (oradores?.length) r["cfg:orad"] = { oradores };
  }
  return r;
}
/** Pone un trozo en los ajustes. `propia`: los que son de cada dispositivo y no se tocan. */
export function ponerAjustes(cfg: Record<string, any>, trozo: string, valor: any, propia: (k: string) => boolean) {
  const v = copia(valor || {});
  if (trozo === "cfg:disc" || trozo === "cfg:orad") {
    const { oradores, ...resto } = cfg.discursos || {};
    const nuevo = trozo === "cfg:disc" ? { ...v, ...(oradores ? { oradores } : {}) } : { ...resto, ...v };
    if (Object.keys(nuevo).length) cfg.discursos = volcar(cfg.discursos, nuevo); else delete cfg.discursos;
    return;
  }
  for (const k of Object.keys(cfg)) if (k !== "discursos" && !propia(k) && trozoDeAjuste(k) === trozo && !(k in v)) delete cfg[k];
  for (const [k, x] of Object.entries(v)) cfg[k] = volcar(cfg[k], x);
}

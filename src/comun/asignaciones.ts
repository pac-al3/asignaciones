import type { Parte,Programa,Sala } from "../../tipos/dominio.js";
import { conAyudante,esNecesidades,esPerlas,nombresParte } from "./modelo.js";
import { clave,detectarTipo,partes,sinAcentos,tipoTxt } from "./texto-fechas.js";

export interface Asignacion {
  fecha: string;
  semana: number;
  sala: Sala;
  parte: number;
  tipo: NonNullable<ReturnType<typeof detectarTipo>>;
  estudiante: string;
  ayudante: string;
  visita: boolean;
  incluir: boolean;
  intervencion: string;
  ref: { s: Programa["semanas"][number]; p: Parte; k: "p" | "a"; k2: "p2" | "a2"; rol: string };
}

// ---------------------------------------------------------------- del programa a las hojitas
export function aAsignaciones(prog: Programa, idioma: string = prog.idioma || "es") {
  const res: Asignacion[] = [];
  for (const s of prog.semanas) {
    if (s.asamblea) continue;                                    // semana de asamblea: no hay reunión
    const num = s.tesoros.length;
    const lista: Array<[Parte, number]> = s.tesoros.length ? [[s.tesoros[num - 1], num]] : [];
    s.maestros.forEach((p, i) => lista.push([p, num + 1 + i]));
    for (const [p, n] of lista) {
      const tipo = detectarTipo(p.titulo);
      if (!tipo) continue;
      for (const [sala, est, ayu] of [["P", p.p, p.p2], ["A", p.a, p.a2]] as const) {
        if (!est) continue;
        const lect = sinAcentos(p.titulo).toLowerCase().includes("lectura") && s.tesoros.includes(p);
        const rol = lect ? "lectura" : conAyudante(p) ? "demostracion" : (tipo === "diria" ? "diria" : "discurso");
        const a = { fecha: s.fecha, semana: Math.floor((partes(s.fecha).d - 1) / 7) + 1, sala, parte: n, tipo,
          estudiante: est, ayudante: conAyudante(p) ? (ayu || "") : "", visita: !!s.visita, incluir: true,
          intervencion: "" } as Asignacion;
        // para poder cambiar a la persona desde Hojitas (no se copian al PDF)
        Object.defineProperty(a, "ref", { value: { s, p, k: sala === "P" ? "p" : "a", k2: sala === "P" ? "p2" : "a2", rol }, enumerable: false });
        res.push(a);
      }
    }
  }
  for (const a of res) {
    const abrev = tipoTxt(a.tipo, 0, idioma);
    const mismas = new Set(res.filter((b) => b.fecha === a.fecha && b.tipo === a.tipo).map((b) => b.parte));
    a.intervencion = mismas.size > 1 ? `${abrev} ${a.parte}` : abrev;
  }
  res.sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : Number(x.sala !== "P") - Number(y.sala !== "P") || x.parte - y.parte));
  return res;
}

// ---------------------------------------------------------------- reparto automático
export function huecos(s: any, conAux: boolean = true) {
  const res = [[s, "presidente", "presidente", "", null]];
  if (conAux) res.push([s, "consejero", "consejero", "", null]);
  if (!s.visita) res.push([s.estudio, "conductor", "conductor", "", null]);
  for (const p of s.tesoros) {
    const t = sinAcentos(p.titulo).toLowerCase();
    if (!t.includes("lectura")) res.push([p, "p", esPerlas(t) ? "perlas" : "tesoros", "", null]);
  }
  for (const p of s.vida) res.push([p, "p", esNecesidades(p.titulo) ? "necesidades" : "vida", "", null]);
  res.push([s, "oracion_inicial", "oracion", "", null], [s, "oracion_final", "oracion", "", null]);
  if (!s.visita) res.push([s.estudio, "lector", "lector", "", null]);
  const salas = conAux ? [["P", "p", "p2"], ["A", "a", "a2"]] : [["P", "p", "p2"]];
  for (const p of s.tesoros) {
    if (sinAcentos(p.titulo).toLowerCase().includes("lectura")) for (const [sala, k] of salas) res.push([p, k, "lectura", sala, null]);
  }
  for (const p of s.maestros) {
    const tipo = detectarTipo(p.titulo), ayud = conAyudante(p);
    const rol = ayud ? "demostracion" : (tipo === "diria" ? "diria" : "discurso");
    for (const [sala, k, k2] of salas) {
      res.push([p, k, rol, sala, null]);
      if (ayud) res.push([p, k2, "ayudante", sala, k]);
    }
  }
  return res;
}
export function nombresSemana(s: any) {
  const n = ["presidente", "consejero", "oracion_inicial", "oracion_final"].map((k) => s[k] || "");
  n.push(s.estudio.conductor || "", s.estudio.lector || "");
  for (const sec of ["tesoros", "maestros", "vida"]) for (const p of s[sec]) n.push(...nombresParte(p), ...nombresParte(p, "A"));
  return n.filter(Boolean);
}
export const GRUPO_ROL = { presidente: "presidir", consejero: "presidir", tesoros: "discurso_reunion",
  perlas: "discurso_reunion", vida: "discurso_reunion", necesidades: "discurso_reunion", conductor: "estudio",
  lector: "estudio", oracion: "oracion", lectura: "estudiante", discurso: "estudiante", demostracion: "estudiante",
  diria: "estudiante", ayudante: "ayudante" };

export function claveAsig(dic: any, rol: any) {
  return ["demostracion", "discurso", "diria"].includes(rol) ? (detectarTipo(dic.titulo || "") || rol) : rol;
}
function anotarSet(obj: any, k: any, v: any) {
  (obj[k] ||= new Map()).set(JSON.stringify(v), v);
}
function cerrarSets<T extends any[]>(obj: Record<string, Map<string, T>>): Record<string, T[]> {
  return Object.fromEntries(Object.entries(obj).map(([k, m]) => [k, [...m.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : String(a[1]) < String(b[1]) ? -1 : 1))]));
}
// historial: [{fecha, estudiante, ayudante, tipo, …}]
export function usoPorPersona(programas: any, historial: any[] = []) {
  const uso: Record<string, Map<string, [string, string]>> = {};
  const anotar = (n: any, f: any, g: any) => n && anotarSet(uso, clave(n), [f, g]);
  for (const x of historial) { anotar(x.estudiante, x.fecha, "estudiante"); anotar(x.ayudante, x.fecha, "ayudante"); }
  for (const prog of programas) for (const s of prog.semanas) for (const [dic, k, rol] of huecos(s, true)) anotar(dic[k], s.fecha, (GRUPO_ROL as Record<string, any>)[rol]);
  return cerrarSets(uso);
}
export function rolesPorPersona(programas: any, historial: any[] = []): Record<string, Array<[string, string]>> {
  const res = {};
  const anotar = (n: any, f: any, r: any) => n && anotarSet(res, clave(n), [f, r]);
  for (const x of historial) {
    const t = x.tipo || "";
    anotar(x.estudiante, x.fecha, ["lectura", "diria", "discurso"].includes(t) ? t : "demostracion");
    anotar(x.ayudante, x.fecha, "ayudante");
  }
  for (const prog of programas) for (const s of prog.semanas) for (const [dic, k, rol] of huecos(s, true)) anotar(dic[k], s.fecha, rol);
  return cerrarSets(res);
}
export function detallePorPersona(programas: any, historial: any[] = []): Record<string, any[][]> {
  const res = {};
  const anotar = (n: any, f: any, asig: any, otro: string = "") => n && anotarSet(res, clave(n), [f, asig, otro ? clave(otro) : ""]);
  for (const x of historial) {
    anotar(x.estudiante, x.fecha, x.tipo || "demostracion", x.ayudante || "");
    anotar(x.ayudante, x.fecha, "ayudante", x.estudiante || "");
  }
  for (const prog of programas) {
    for (const s of prog.semanas) {
      for (const [dic, k, rol, , comp] of huecos(s, true)) {
        const n = dic[k];
        if (!n) continue;
        if (comp) anotar(n, s.fecha, "ayudante", dic[comp] || "");
        else {
          const pareja = dic.titulo === undefined || conAyudante(dic) ? ({ p: "p2", a: "a2" } as Record<string, any>)[k] : "";
          anotar(n, s.fecha, claveAsig(dic, rol), pareja ? (dic[pareja] || "") : "");
        }
      }
    }
  }
  return cerrarSets(res);
}

// servicios de una reunión: {oracion:[], acomodador:[], micros:[], audio:[], plataforma:[]}
export const COLUMNAS_SERVICIO = { oracion: "Oración", acomodador: "Acomodador", micros: "Micros",
  audio: "Vídeo / sonido", plataforma: "Plataforma" };
export const BLOQUEAN = ["audio", "plataforma"];
// Los micrófonos se usan en Perlas, «¿Qué dirías?», el Estudio y las partes de Vida cristiana con el auditorio
// (cada parte de Vida cristiana se puede marcar sin micrófonos). Quien lleva micros no puede hacer esas partes.
export const ROLES_CON_MICROS = ["presidente", "consejero", "perlas", "diria", "conductor", "lector"];
export function usaMicros(rol: any, dic: any = null) {
  if (ROLES_CON_MICROS.includes(rol)) return true;
  if (rol === "vida") return !dic || dic.micro !== false;           // por defecto, sí (análisis con el auditorio)
  if (rol === "necesidades") return !!dic && dic.micro === true;     // por defecto, no (suele ser un discurso)
  return false;
}
export function limitesServicio(serv: {} = {}) {
  const nada = new Set(BLOQUEAN.flatMap((k) => ((serv as Record<string, any>)[k] || []).filter(Boolean).map(clave)));
  const micros = new Set(((serv as any).micros || []).filter(Boolean).map(clave).filter((k: any) => !nada.has(k)));
  return [nada, micros];
}
export function permiteServicio(serv: any, nombre: any, rol: any, dic: any = null) {
  const [nada, micros] = limitesServicio(serv);
  const k = clave(nombre);
  if (nada.has(k)) return false;
  // el lector de La Atalaya no tiene nada más esa semana
  if ([...(serv.atalaya || []), ...((serv.finde || {}).atalaya || [])].some((n) => n && clave(n) === k)) return false;
  if (micros.has(k)) return !usaMicros(rol, dic);
  return true;
}

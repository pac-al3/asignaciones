// 1.0.164 Qué ve y qué puede cambiar cada uno de los hermanos, según las tareas que le ha dado el responsable.
// Quien lleva una sola cosa ve la lista, pero de cada ficha solo lo que necesita para esa tarea.
import * as N from "../datos/nube.js";
import * as L from "../comun/logica.js";
import { quienSoy } from "../aplicacion/yo.js";

export type SeccionFicha = "quien" | "cuando" | "contacto" | "entre" | "finde" | "estudiante" | "servicios" | "ppoc";
export interface AccesoHermanos {
  /** El responsable, quien lo lleva todo y quien usa Atril por su cuenta: añadir, borrar, privilegios, grupos, copias… */
  todo: boolean;
  /** Las secciones de la ficha que se abren. */
  secciones: SeccionFicha[];
  /** Ve los privilegios (ancianos, siervos…). */
  privilegios: boolean;
  /** Ve las partes que ha tenido cada uno y sus etiquetas. */
  partes: boolean;
}

const SECCIONES_TAREA: Record<string, SeccionFicha[]> = {
  reunion: ["cuando", "entre", "finde", "estudiante"],
  hojitas: ["cuando", "contacto", "estudiante"],
  servicios: ["cuando", "finde", "servicios"],
  territorios: ["contacto"],
  discursos: ["cuando", "finde"],
  ppoc: ["cuando", "ppoc"],
  horas: [],
};
const TODAS: SeccionFicha[] = ["quien", "cuando", "contacto", "entre", "finde", "estudiante", "servicios", "ppoc"];

/** Lo mismo, dicho para el responsable cuando da los permisos. */
export const TEXTO_HERMANOS: Record<string, string> = {
  reunion: "De cada hermano: cuándo puede y qué hace en las reuniones.",
  hojitas: "De cada hermano: cuándo puede, su teléfono y lo de estudiante.",
  servicios: "De cada hermano: cuándo puede y qué servicios hace.",
  territorios: "De cada hermano: su teléfono y si tiene la app de territorios.",
  discursos: "De cada hermano: cuándo puede y si da discursos.",
  ppoc: "De cada hermano: cuándo puede y qué días sale.",
  horas: "De cada hermano: solo el nombre y su grupo.",
};

/** Lo que puede ver de los hermanos quien tiene esas tareas (null: no se lo limita nadie). */
export function accesoDe(tareas: string[] | null): AccesoHermanos {
  if (!tareas || N.TAREAS.every((k) => tareas.includes(k))) return { todo: true, secciones: [...TODAS], privilegios: true, partes: true };
  const tiene = (...l: string[]) => l.some((k) => tareas.includes(k));
  return {
    todo: false,
    secciones: TODAS.filter((s) => tareas.some((k) => (SECCIONES_TAREA[k] || []).includes(s))),
    privilegios: tiene("reunion", "hojitas", "servicios", "discursos"),
    partes: tiene("reunion", "hojitas"),
  };
}
/** Lo que puedo ver yo. «Qué hago en la app» no limita nada: solo limita lo que decide el responsable en línea. */
export const acceso = () => accesoDe(N.misPermisos());
/** En su propia ficha, cada uno pone además cuándo puede y qué días sale en la predicación, lleve la tarea que lleve. */
export function conLoMio(a: AccesoHermanos): AccesoHermanos {
  return { ...a, secciones: TODAS.filter((s) => a.secciones.includes(s) || s === "cuando" || s === "ppoc") };
}
/** Lo que puedo ver de la ficha de esa persona. */
export function accesoA(h: { nombre: string } | null | undefined): AccesoHermanos {
  const a = acceso(), yo = a.todo || !h ? "" : quienSoy();
  return yo && L.clave(yo) === L.clave(h!.nombre) ? conLoMio(a) : a;
}
/** ¿Tengo alguna de estas tareas? (o nadie me limita) */
export function llevo(...tareas: string[]) {
  const mias = N.misPermisos();
  return !mias || tareas.some((k) => mias.includes(k));
}

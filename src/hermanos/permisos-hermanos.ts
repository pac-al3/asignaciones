// 1.0.164 Qué ve y qué puede cambiar cada uno de los hermanos, según las tareas que le ha dado el responsable.
// Quien lleva una sola cosa ve la lista, pero de cada ficha solo lo que necesita para esa tarea.
import * as N from "../datos/nube.js";
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { quienSoy } from "../aplicacion/yo.js";

export type SeccionFicha = "quien" | "cuando" | "contacto" | "entre" | "finde" | "estudiante" | "servicios" | "ppoc";
export interface AccesoHermanos {
  /** El responsable, quien lo lleva todo y quien usa Atril por su cuenta: añadir, borrar, privilegios, grupos, copias… */
  todo: boolean;
  /** Las secciones de la ficha que se abren. */
  secciones: SeccionFicha[];
  /** 1.0.181 De esas secciones, las que puede cambiar; las demás, solo leerlas. */
  cambia: SeccionFicha[];
  /** Ve los privilegios (ancianos, siervos…). */
  privilegios: boolean;
  /** Ve las partes que ha tenido cada uno y sus etiquetas. */
  partes: boolean;
  /** 1.0.181 Puede apuntar que alguien, de momento, no tenga asignaciones (solo quien las reparte). */
  asignaciones: boolean;
}

const SECCIONES_TAREA: Record<string, SeccionFicha[]> = {
  reunion: ["cuando", "entre", "finde", "estudiante"],
  hojitas: ["cuando", "contacto", "estudiante"],
  servicios: ["cuando", "finde", "servicios"],
  territorios: ["contacto"],
  discursos: ["cuando", "finde"],
  ppoc: ["ppoc"],                    // 1.0.181: qué días sale y cuándo estará fuera; nada de asignaciones
  horas: [],
};
/** 1.0.181 Estas tareas miran la ficha, pero no la cambian (lo pidió el dueño): los servicios se ajustan en Equilibrio. */
const SOLO_VEN = ["servicios"];
const TODAS: SeccionFicha[] = ["quien", "cuando", "contacto", "entre", "finde", "estudiante", "servicios", "ppoc"];

/** Lo mismo, dicho para el responsable cuando da los permisos. */
export const TEXTO_HERMANOS: Record<string, string> = {
  reunion: "De cada hermano: cuándo puede y qué hace en las reuniones.",
  hojitas: "De cada hermano: cuándo puede, su teléfono y lo de estudiante.",
  servicios: "Ve de cada hermano cuándo puede y qué servicios hace, sin cambiarlo.",
  territorios: "No ve la lista de hermanos: solo sus nombres y teléfonos para entregar y avisar.",
  discursos: "De cada hermano: cuándo puede y si da discursos.",
  ppoc: "De cada hermano: qué días sale a la predicación y cuándo estará fuera.",
  horas: "De cada hermano: solo el nombre y su grupo.",
};

/** Lo que puede ver de los hermanos quien tiene esas tareas (null: no se lo limita nadie). */
export function accesoDe(tareas: string[] | null): AccesoHermanos {
  if (!tareas || N.TAREAS.every((k) => tareas.includes(k))) return { todo: true, secciones: [...TODAS], cambia: [...TODAS], privilegios: true, partes: true, asignaciones: true };
  const tiene = (...l: string[]) => l.some((k) => tareas.includes(k));
  const de = (l: string[]) => TODAS.filter((s) => l.some((k) => (SECCIONES_TAREA[k] || []).includes(s)));
  return {
    todo: false,
    secciones: de(tareas),
    cambia: de(tareas.filter((k) => !SOLO_VEN.includes(k))),
    privilegios: tiene("reunion", "hojitas", "servicios", "discursos"),
    partes: tiene("reunion", "hojitas"),
    asignaciones: tiene("reunion", "hojitas", "servicios", "discursos"),
  };
}
/** Lo que puedo ver yo. «Qué hago en la app» no limita nada: solo limita lo que decide el responsable en línea. */
export const acceso = () => accesoDe(N.misPermisos());
/** ¿He elegido llevar solo la predicación pública? (en línea; el responsable puede volver a «Todo» cuando quiera) */
function soloPpoc() {
  const c = S.datos.cfg, l = Array.isArray(c.perfiles) && c.perfiles.length ? c.perfiles : [c.perfil];
  return N.activo() && c.perfil !== "todo" && l.length === 1 && l[0] === "ppoc";
}
/** 1.0.181 Lo que se enseña en Hermanos y en Grupos: quien lleva solo la predicación pública ve lo mismo aunque sea el responsable. */
export const accesoVista = () => (soloPpoc() ? accesoDe(["ppoc"]) : acceso());
/** En su propia ficha, cada uno pone además cuándo puede y qué días sale en la predicación, lleve la tarea que lleve. */
export function conLoMio(a: AccesoHermanos): AccesoHermanos {
  // las asignaciones son suyas también; a quien lleva la predicación pública no se le enseñan (lo pidió el dueño)
  const con = (l: SeccionFicha[]) => TODAS.filter((s) => l.includes(s) || s === "cuando" || s === "ppoc");
  return { ...a, asignaciones: a.asignaciones || !a.secciones.includes("ppoc"), secciones: con(a.secciones), cambia: con(a.cambia) };
}
/** Lo que puedo ver de la ficha de esa persona. */
export function accesoA(h: { nombre: string } | null | undefined): AccesoHermanos {
  const a = accesoVista(), yo = a.todo || !h ? "" : quienSoy();
  return yo && L.clave(yo) === L.clave(h!.nombre) ? conLoMio(a) : a;
}
/** ¿Tengo alguna de estas tareas? (o nadie me limita) */
export function llevo(...tareas: string[]) {
  const mias = N.misPermisos();
  return !mias || tareas.some((k) => mias.includes(k));
}

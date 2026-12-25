import type { Hermano } from "../../tipos/dominio.js";
import { esNecesidades } from "./modelo.js";
import { clave,hoyIso,masDias,sinAcentos } from "./texto-fechas.js";

// ---------------------------------------------------------------- hermanos y privilegios
export const CAMPOS_HERMANO = {
  nombre: "", sexo: "M" as const, lectura: false, discurso: false, demostracion: true, ayudante: true, contacto: "",
  telefono: "", privilegio: "", lector: false, solo_auxiliar: false, solo_ayudante: false, puede: {},
  situacion: "", activo: true, notas: "", sin_app: false,
};
export function nuevoHermano(nombre: string, extra: Partial<Hermano> = {}): Hermano {
  return { ...CAMPOS_HERMANO, puede: {}, nombre, ...extra };
}
export const GRUPOS = ["Ancianos", "Siervos ministeriales", "Publicadores bautizados", "Publicadores no bautizados",
  "Hermanos sin clasificar", "Publicadoras bautizadas", "Publicadoras no bautizadas", "Hermanas sin clasificar",
  "Estudiantes de la Biblia", "De momento sin asignaciones", "Se han ido de la congregación"];
export const SITUACIONES = [["", "En la congregación"], ["se_fue", "Se ha ido"]];
/** 1.0.192 «Censurado» y «Sacado» ya no se guardan (protección de datos): el primero sigue en la congregación, de momento
 *  sin asignaciones; el segundo queda como que se ha ido. Devuelve si ha cambiado algo. */
export function quitarSituacionesViejas(lista: Array<{ situacion?: string; activo?: boolean }>) {
  let cambio = false;
  for (const h of lista) {
    if (h.situacion === "censurado") { h.situacion = ""; h.activo = false; cambio = true; }
    else if (h.situacion === "sacado") { h.situacion = "se_fue"; cambio = true; }
  }
  return cambio;
}
export function grupo(h: Hermano) {
  if (h.situacion) return GRUPOS[10]!;
  if (h.activo === false) return GRUPOS[9];
  const p = h.privilegio || "";
  if (p === "estudiante") return GRUPOS[8];
  if (h.sexo === "H") return ({ anciano: GRUPOS[0], siervo: GRUPOS[1], bautizado: GRUPOS[2], no_bautizado: GRUPOS[3] } as Record<string, any>)[p] || GRUPOS[4];
  return ({ bautizado: GRUPOS[5], no_bautizado: GRUPOS[6] } as Record<string, any>)[p] || GRUPOS[7];
}

export const PARTES = [
  ["presidente", "Presidente"], ["consejero", "Consejero de la sala auxiliar"], ["oracion", "Oración"],
  ["tesoros", "Discurso de Tesoros"], ["perlas", "Busquemos perlas escondidas"], ["vida", "Partes de Vida cristiana"],
  ["necesidades", "Necesidades de la congregación"], ["conductor", "Conductor del estudio"],
  ["lector", "Lector del estudio"], ["lectura", "Lectura de la Biblia"], ["demostracion", "Demostraciones"],
  ["discurso", "Discurso de estudiante"], ["diria", "¿Qué dirías?"], ["ayudante", "Ayudante"],
];
export const PARTES_VA = {
  presidente: "President", consejero: "Conseller de la sala auxiliar", oracion: "Oració",
  tesoros: "Discurs de Tresors", perlas: "Joies espirituals", vida: "Parts de Visquem com a cristians",
  necesidades: "Necessitats de la congregació", conductor: "Conductor de l'estudi", lector: "Lector de l'estudi",
  lectura: "Lectura de la Bíblia", demostracion: "Demostracions", discurso: "Discurs d'estudiant",
  diria: "Què diries?", ayudante: "Ajudant",
};
export const ROLES = Object.fromEntries(PARTES);
export function rolTxt(rol: string, idioma: string = "es") {
  return idioma === "va" ? ((PARTES_VA as Record<string, string>)[rol] || rol) : (ROLES[rol] || rol);
}
export const ROLES_REUNION = ["presidente", "consejero", "oracion", "tesoros", "perlas", "vida", "necesidades",
  "conductor", "lector"];
export const ROLES_ESTUDIANTE = ["lectura", "demostracion", "discurso", "diria", "ayudante"];

export function permitido(h: Hermano, rol: string) {
  const hombre = h.sexo === "H", p = h.privilegio || "";
  // 1.0.100: en «Equilibrio» se puede decir que los siervos o los demás (bautizados) también presiden entre semana,
  // o que algún grupo no lo hace
  if (rol === "presidente") {
    const r = reglaGrupo(h, "presidente_entre");
    if (r === false) return false;
    return hombre && (["anciano", "siervo"].includes(p) || (r === true && p === "bautizado"));
  }
  if (["consejero", "necesidades"].includes(rol)) return hombre && p === "anciano";
  if (["tesoros", "perlas", "vida", "conductor"].includes(rol)) return hombre && ["anciano", "siervo"].includes(p);
  if (rol === "oracion" || rol === "lector") return hombre && ["anciano", "siervo", "bautizado"].includes(p);
  // 1.0.148: los ancianos pueden hacer todas las de estudiante (la lectura y el discurso, solo si se marcan)
  if (rol === "diria") return hombre && ["anciano", "siervo"].includes(p);
  if (rol === "lectura" || rol === "discurso") return hombre;
  return true;
}
export function porDefecto(h: Hermano, rol: string) {
  const p = h.privilegio || "";
  if (ROLES_REUNION.includes(rol)) {
    if (rol === "lector") return !!h.lector || ["siervo", "bautizado"].includes(p);
    if (p === "anciano") return true;
    if (p === "siervo") return ["oracion", "tesoros", "perlas", "vida"].includes(rol);
    return rol === "oracion" && p === "bautizado";
  }
  if (rol === "diria") return ["anciano", "siervo"].includes(p);
  if (p === "anciano" && (rol === "lectura" || rol === "discurso")) return false;
  if (rol === "demostracion" && p === "anciano" && h.demostracion === undefined) return true;
  if (rol === "discurso" && p === "siervo") return true;
  return !!(h as unknown as Record<string, unknown>)[rol];
}
export function marcado(h: Hermano, rol: string) {
  if (!permitido(h, rol)) return false;
  const v = (h.puede || {})[rol];
  if ((v === undefined || v === null) && rol === "presidente" && reglaGrupo(h, "presidente_entre") === true) return true;
  return v === undefined || v === null ? porDefecto(h, rol) : !!v;
}
/** «Estará fuera» (vacaciones, viaje…): h.fuera = [[desde, hasta], …]. ¿Coincide con esos días? */
export function fueraEntre(h: Hermano | null | undefined, desde: string, hasta: string = desde) {
  return ((h && h.fuera) || []).some(([a, b]) => a && b && a <= hasta && b >= desde);
}
/** 1.0.84 Nombre corto para el PDF: sin el segundo apellido («Juan García Pérez» → «Juan García»,
 *  «José Luis García Pérez» → «José Luis García»). Con tres palabras, si la segunda es un nombre de pila, no se toca. */
const NOMBRES_DE_PILA = new Set(["jose", "luis", "maria", "antonio", "manuel", "carlos", "angel", "miguel", "carmen", "isabel", "pilar", "luisa",
  "teresa", "elena", "jesus", "ramon", "javier", "pablo", "andres", "alberto", "ignacio", "francisco", "juan", "pedro", "vicente", "enrique",
  "fernando", "dolores", "rosa", "mercedes", "victoria", "cristina", "eugenia", "alejandro", "daniel", "emilio", "rafael", "jaime", "joaquin",
  "ana", "lucia", "paula", "sofia", "mar", "angeles", "eva", "jorge", "martin", "felix", "mariano", "esteban", "julio", "ines", "belen", "ester"]);
export function nombreCorto(n: string | null | undefined) {
  const w = String(n || "").trim().split(/\s+/).filter(Boolean);
  if (w.length < 3) return w.join(" ");
  if (w.length === 3 && NOMBRES_DE_PILA.has(clave(w[1]))) return w.join(" ");
  const enlace = ["de", "del", "la", "las", "los", "y", "i"];
  // fuera la última palabra (y «de», «del»… que quede colgando)
  let fin = w.length - 1;
  while (fin > 2 && enlace.includes(w[fin - 1].toLowerCase())) fin--;
  return w.slice(0, fin).join(" ");
}
/** 1.0.82 Poca disponibilidad: h.semanas_mes = [1, 3] → solo puede la 1.ª y la 3.ª semana de cada mes
 *  (cuenta el miércoles de esa semana: la 1.ª es la del día 1 al 7). */
export function semanaDelMes(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  const mier = new Date(d.getTime() + (2 - ((d.getUTCDay() + 6) % 7)) * 864e5);
  return Math.ceil(mier.getUTCDate() / 7);
}
export const semanaDisponible = (h: Hermano | null | undefined, fecha: string) => !(h && Array.isArray(h.semanas_mes) && h.semanas_mes.length) || h!.semanas_mes!.includes(semanaDelMes(fecha));
/** Los días de la reunión de entre semana (el martes de la visita incluido). */
export const fueraReunion = (h: Hermano | null | undefined, fecha: string) => fueraEntre(h, masDias(fecha, -1), masDias(fecha, 1)) || !semanaDisponible(h, fecha);
/** Las ausencias de hoy en adelante, ordenadas. */
export const ausencias = (h: Hermano | null | undefined, hoy: string = hoyIso()) => ((h && h.fuera) || []).filter(([, b]) => b >= hoy).sort((x, y) => (x[0] < y[0] ? -1 : 1));
export function puede(h: Hermano | null | undefined, rol: string, sala: string = "P") {
  if (!h || h.activo === false || h.situacion || !marcado(h, rol)) return false;
  if (ROLES_ESTUDIANTE.includes(rol)) {
    if (sala === "P" && h.solo_auxiliar) return false;
    if (rol !== "ayudante" && h.solo_ayudante) return false;
  }
  return true;
}
/** 1.0.178 ¿Hay algún varón que pueda dar un discurso de estudiante esa semana en esa sala? Si lo hay, no lo da una hermana. */
export const hayVaronParaDiscurso = (lista: Hermano[], sala: string, fecha: string) => lista.some((h) => h.sexo === "H" && puede(h, "discurso", sala) && !fueraReunion(h, fecha));
// ---------------------------------------------------------------- 1.0.88 etiquetas de cada hermano y partes con un perfil
/** Etiquetas que se ponen en la ficha (las define la app): [clave, como hermano, como hermana, en plural]. */
export const ETIQUETAS = [
  ["padres", "Padre", "Madre", "Padres y madres"],
  ["casado", "Casado", "Casada", "Matrimonios"],
  ["joven", "Joven", "Joven", "Jóvenes"],
  ["mayor", "Mayor", "Mayor", "Personas mayores"],
  ["precursor", "Precursor", "Precursora", "Precursores"],
];
/** Para quién puede ser una parte: las etiquetas y, además, «ancianos o siervos» (temas delicados). */
export const PERFILES_PARTE = [...ETIQUETAS.map(([k, , , pl]) => [k, pl]), ["nombrados", "Ancianos o siervos"]];
export const perfilTxt = (k: string) => (PERFILES_PARTE.find(([x]) => x === k) || [k, ""])[1];
export function etiquetaTxt(h: Hermano | null | undefined, k: string) {
  const e = ETIQUETAS.find(([x]) => x === k);
  return e ? (h && h.sexo === "M" ? e[2] : e[1]) : k;
}
export const etiquetas = (h: Hermano | null | undefined): string[] => Array.isArray(h?.etiquetas) ? h.etiquetas : [];
export function cumplePerfil(h: Hermano | null | undefined, perfil: string | null | undefined) {
  if (!perfil) return true;
  if (perfil === "nombrados") return !!h && h.sexo === "H" && ["anciano", "siervo"].includes(h.privilegio);
  return etiquetas(h).includes(perfil);
}
// ---------------------------------------------------------------- 1.0.138 matrimonios
// h.conyuge = nombre, en las dos fichas (si solo está en una, no cuenta). h.juntos_ppoc = false, también en las dos:
// no hace falta que salgan juntos en la predicación.
/** Con quién está casado, si las dos fichas lo dicen. */
export function conyuge(lista: Hermano[], h: Hermano | null | undefined): Hermano | null {
  if (!h?.conyuge) return null;
  const c = lista.find((x) => x !== h && clave(x.nombre) === clave(h.conyuge || ""));
  return c && clave(c.conyuge || "") === clave(h.nombre) ? c : null;
}
/** Su cónyuge, si han de salir juntos en la predicación. */
export function vanJuntos(lista: Hermano[], h: Hermano | null | undefined): Hermano | null {
  const c = conyuge(lista, h);
  return c && h!.juntos_ppoc !== false && c.juntos_ppoc !== false ? c : null;
}
/** Une a dos en matrimonio (o, sin b, quita el de a). Limpia en las dos fichas lo que hubiera antes. */
export function casar(lista: Hermano[], a: Hermano, b: Hermano | null) {
  for (const x of [a, b]) {
    if (!x) continue;
    const antes = conyuge(lista, x);
    for (const y of [x, antes]) if (y) { delete y.conyuge; delete y.juntos_ppoc; }
  }
  if (!b || a === b) return;
  a.conyuge = b.nombre; b.conyuge = a.nombre;
  for (const x of [a, b]) if (!etiquetas(x).includes("casado")) x.etiquetas = [...etiquetas(x), "casado"];
}
/** La casilla «Que salgan juntos en la predicación», para los dos a la vez. */
export function ponerJuntos(lista: Hermano[], h: Hermano, si: boolean) {
  for (const x of [h, conyuge(lista, h)]) if (x) { if (si) delete x.juntos_ppoc; else x.juntos_ppoc = false; }
}
// palabras que dicen de qué trata la parte (castellano y valenciano), en orden: lo delicado primero
const TEMAS = [
  ["nombrados", /\b(sangre|transfusi\w*|hemoderivad\w*|fracciones de la sangre|comites? judicial\w*|comite de|expulsad\w*|expulsi\w*|desasociad\w*|desasociaci\w*|excomulga\w*|ya no pertenec\w*|ya no son testigos|dejado de ser testigos?|disciplina\w*|inmoralidad|sexual\w*|pornografi\w*|abusos?|suicidi\w*|apostat\w*|espiritismo|ocultismo|sang|transfusio)\b/],
  ["padres", /\b(hij[oa]s?|nin[oa]s?|bebes?|crianza|criar|madres?|padres|mama|papa|fills?|filles|xiquets?|xiquetes?|mare|pares)\b|\bpadre\b/],
  ["joven", /\b(joven|jovenes|adolescentes?|companer[oa]s? de clase|escuela|colegio|instituto|universidad|jove|joves|escola|institut|universitat)\b/],
  ["mayor", /\b(persona mayor|personas mayores|edad avanzada|tercera edad|jubilad[oa]s?|residencia|abuel[oa]s?|viud[oa]s?|gent gran|jubilat\w*|iaio|iaia)\b/],
  ["casado", /\b(matrimonios?|espos[oa]s?|conyuges?|casad[oa]s?|marido|matrimoni|marit)\b/],
  ["precursor", /\b(precursor\w*|precursorado)\b/],
];
/** De qué trata una parte de «Seamos mejores maestros» o «Nuestra vida cristiana» → {perfil, motivo} o null.
 *  «Padre» con mayúscula es Jehová: no cuenta. Las necesidades de la congregación ya son de ancianos. */
export function perfilDeParte(seccion: string, titulo: string = "", tema: string = "") {
  if (seccion === "tesoros" || esNecesidades(titulo)) return null;
  const orig = `${titulo} . ${tema}`.replace(/\([^)]*\b(lmd|th|lff|be|w|g|ijwyp|lfb)\b[^)]*\)/gi, " ");
  const txt = sinAcentos(orig.replace(/\bPadres?\b(?!\s+y\b)/g, (m, i) => (m === "Padres" || i === 0 ? m : "Él"))).toLowerCase();
  for (const [perfil, re] of TEMAS) {
    if (perfil === "precursor" && seccion !== "vida") continue;
    const m = txt.match(re);
    if (m) {
      // la palabra tal como sale en la Guía (con sus tildes)
      const ac = { a: "aáà", e: "eéè", i: "iíï", o: "oóò", u: "uúü", n: "nñ", c: "cç" };
      const re2 = new RegExp(m[0].replace(/[aeiounc]/g, (c) => `[${(ac as Record<string, string>)[c]}]`), "i");
      const o = orig.match(re2);
      return { perfil, motivo: (o ? o[0] : m[0]).toLowerCase() };
    }
  }
  return null;
}
export function ponerRol(h: Hermano, rol: string, valor: boolean) {
  if (ROLES_ESTUDIANTE.includes(rol)) (h as unknown as Record<string, unknown>)[rol] = valor;
  if (rol === "lector") h.lector = false;
  if ([...ROLES_REUNION, "diria", "discurso", "lectura"].includes(rol)) {
    const pu = { ...(h.puede || {}) };
    delete pu[rol];
    h.puede = pu;
    if (valor !== porDefecto(h, rol)) pu[rol] = valor;
  }
}
export function cambiarPrivilegio(h: Hermano, privilegio: string) {
  h.privilegio = privilegio;
  const quitar = [...ROLES_REUNION, "diria", "discurso", "lectura"];
  h.puede = Object.fromEntries(Object.entries(h.puede || {}).filter(([k]) => !quitar.includes(k)));
}

// ---------------------------------------------------------------- 1.0.99 «Equilibrio»: qué hace cada grupo
// cfg.puede_grupos = { area: { anciano|siervo|otros: true (sí lo hace) | false (no lo hace) } }.
// Lo lee de donde diga store.js (así las pruebas de lógica funcionan sin datos).
type GrupoFrecuencia = "anciano" | "siervo" | "otros";
type ReglasGrupos = Record<string, Partial<Record<GrupoFrecuencia, boolean>>>;
let fuenteReglas: () => ReglasGrupos | null | undefined = () => null;
export function usarReglasGrupos(f: typeof fuenteReglas) { fuenteReglas = f; }
export const grupoFrec = (h: Pick<Hermano, "privilegio">): GrupoFrecuencia =>
  h.privilegio === "anciano" || h.privilegio === "siervo" ? h.privilegio : "otros";
export const reglaGrupo = (h: Pick<Hermano, "privilegio">, area: string): boolean | undefined =>
  fuenteReglas()?.[area]?.[grupoFrec(h)];

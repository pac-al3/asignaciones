import type { Parte,SemanaPrograma } from "../../tipos/dominio.js";
import { TIPOS,detectarTipo,diaSemana,masDias,may,mesTxt,partes,sinAcentos } from "./texto-fechas.js";

// ---------------------------------------------------------------- modelo del programa
/** @param {string} [titulo] @param {number} [min] @param {Partial<import("../tipos/dominio.js").Parte>} [extra] @returns {import("../tipos/dominio.js").Parte} */
export function parte(titulo: string = "", min: number = 0, extra: Partial<Parte> = {}) {
  return { titulo, min, p: "", p2: "", a: "", a2: "", ...extra };
}
/** @param {import("../tipos/dominio.js").FechaISO} fecha @returns {import("../tipos/dominio.js").SemanaPrograma} */
export function semanaVacia(fecha: string, idioma: string = "es") {
  const va = idioma === "va";
  return {
    fecha, visita: false, lectura_semanal: "", presidente: "", consejero: "", limpieza: "",
    oracion_inicial: "", oracion_final: "", canciones: ["", "", ""],
    tesoros: [parte("", 10), parte(va ? "Joies espirituals" : "Busquemos perlas escondidas", 10),
      parte(va ? "Lectura de la Bíblia" : "Lectura de la Biblia", 4)],
    maestros: [parte(va ? "Inicia una conversació" : "Empiece conversaciones", 3), parte("", 4), parte("", 5)],
    vida: [parte("", 15)],
    estudio: { titulo: va ? "Estudi bíblic de congregació" : "Estudio bíblico de la congregación", min: 30,
      conductor: "", lector: "" },
  };
}
export function completarSemana(s: Partial<SemanaPrograma> & Pick<SemanaPrograma, "fecha">): SemanaPrograma {
  const base = semanaVacia(s.fecha);
  for (const k of Object.keys(base) as Array<keyof typeof base>) {
    if (!(k in s)) Object.assign(s, { [k]: base[k] });
  }
  return s as SemanaPrograma;
}
export function miercolesDelMes(anio: number, mes: number) {
  // semanas cuyo lunes cae en ese mes
  let lunes = `${anio}-${String(mes).padStart(2, "0")}-01`;
  lunes = masDias(lunes, (7 - diaSemana(lunes)) % 7);
  const res = [];
  while (partes(lunes).m === mes) {
    res.push(masDias(lunes, 2));
    lunes = masDias(lunes, 7);
  }
  return res;
}
/** @param {number} anio @param {number} mes @returns {import("../tipos/dominio.js").Programa} */
export function programaVacio(anio: number, mes: number, idioma: string = "es") {
  return { anio, mes, idioma, semanas: miercolesDelMes(anio, mes).map((f) => semanaVacia(f, idioma)) };
}
export function mesDeSemana(miercoles: string): [number, number] {
  const l = partes(masDias(miercoles, -2));
  return [l.a, l.m];
}
export function rangoSemana(miercoles: string, idioma: string = "es") {
  const l = partes(masDias(miercoles, -2)), d = partes(masDias(miercoles, 4));
  const m = (n: number) => may(mesTxt(n, idioma));
  return l.m === d.m ? `${l.d} – ${d.d} ${m(d.m)}` : `${l.d} ${m(l.m)} – ${d.d} ${m(d.m)}`;
}
export function esPerlas(titulo: string | null | undefined) {
  const t = sinAcentos(titulo).toLowerCase();
  return t.includes("perlas") || t.includes("joies") || t.includes("gems");
}
export function esNecesidades(titulo: string | null | undefined) {
  const t = sinAcentos(titulo).toLowerCase();
  return t.includes("necesidades") || t.includes("necessitats");
}
type ParteGuia = { titulo?: string | null; tema?: string; info?: string };
/** 1.0.178 «Explique sus creencias»: unas semanas es una escenificación (dos hermanos o dos hermanas) y otras, un discurso
 *  (un varón, sin ayudante). Lo dice la Guía al empezar la parte. */
export function esDiscursoCreencias(p: ParteGuia) {
  return detectarTipo(p.titulo) === "creencias" && (/^\W*discurs/i.test(p.info || p.tema || "") || /discurs/i.test(p.titulo || ""));
}
/** ¿Lleva ayudante? */
export function conAyudante(p: ParteGuia) {
  const tipo = detectarTipo(p.titulo);
  return tipo ? TIPOS[tipo][2] && !esDiscursoCreencias(p) : true;
}
/** Quién hace la parte en una sala: el estudiante y, si lo lleva, su ayudante. */
export function nombresParte(p: Parte, sala: "P" | "A" = "P") {
  return (sala === "P" ? [p.p, conAyudante(p) ? p.p2 : ""] : [p.a, conAyudante(p) ? p.a2 : ""]).filter(Boolean);
}

// Estado y operaciones compartidas por la pantalla y sus documentos.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { idiomaActual, t } from "../idiomas/i18n.js";
import * as Sem from "../reunion/semanas.js";
import { mesesInicialesServicios, vaciarTurnos } from "./reparto-servicios.js";
import type { PuestoServicio,TurnoServicio } from "./turnos-servicios.js";

export const TURNOS_REUNION = ["entre", "finde"] as const;


export const estado: { a: number | null; m: number | null; comparar: boolean } = { a: null, m: null, comparar: false };

export const cfg = () => S.datos.cfg;

export const diaE = () => Number(cfg().dia_reunion ?? 2);

export const diaF = () => Number(cfg().dia_finde ?? 5);

export const va = () => idiomaActual() === "va";

// 1.0.99: cada congregación puede llamar a las columnas a su manera (cfg.serv_nombres)
export const PT = (k: string, largo: boolean = false) => ((cfg().serv_nombres || {})[k] || "").trim() || L.puestoTxt(k, idiomaActual(), largo);

export const COLORES = { oracion: "#e39a9a", acomodador: "#93b6e0", micros: "#b9d9a6", audio: "#b7a9d8", plataforma: "#f6bb8c", atalaya: "#d9d9d9", limpieza: "#a9dede" };

export const conLimpieza = () => false;
   // la limpieza va en la Reunión, no en Servicios
// 1.0.100: «Cada reunión, otros hermanos» (el miércoles y el sábado, por separado) y acomodadores con su sitio
export const cada = () => L.cadaReunion(cfg());

export const dividido = (pu: PuestoServicio) => L.cualesPuesto(pu, cfg())[0] === "entre";

export const SITIOS = { entrada: "Entrada", auditorio: "Auditorio" };

/** La etiqueta pequeña de un hueco: Vídeo/Sonido, o Entrada/Auditorio en los acomodadores. */
export function etiquetaHueco(pu: PuestoServicio, i: number) {
  if (pu === "audio") return PT(L.capacidad(pu, i));
  if (pu === "acomodador") { const s = (L.sitiosAcomodador(cfg()) || [])[i]; return s ? t((SITIOS as Record<string, any>)[s]) : ""; }
  return "";
}


export const programaDe = Sem.programaDe, semanaDe = Sem.semanaDe;

/** Los meses de Servicios: los que elige el usuario (al principio, los que ya tienen datos, este y el siguiente). */
export function mesesPosibles() {
  if (!Array.isArray(cfg().serv_lista)) {
    cfg().serv_lista = mesesInicialesServicios(S.datos);
    S.guardar("cfg");
  }
  return cfg().serv_lista.map((k: any) => k.split("-").map(Number)).sort((x: any, y: any) => x[0] - y[0] || x[1] - y[1]);
}

export const fechaReunion = (mier: string, cual: TurnoServicio) => {
  if (cual === "finde") return L.diaFinde(mier, diaF());
  return L.diaReunion(mier, Sem.visita(mier), diaE());
};

/** «Miércoles 4», «MARTES 8» (visita), «Sábado 2 enero» (si cae en otro mes). */
export function textoFecha(mier: string, cual: TurnoServicio, mesTabla: number) {
  const f = fechaReunion(mier, cual), d = L.partes(f);
  const dias = va() ? L.DIAS_VA : L.DIAS;
  let txt = `${L.may(dias[L.diaSemana(f)])} ${d.d}`;
  if (cual === "entre" && Sem.visita(mier)) txt = txt.toUpperCase();
  if (d.m !== mesTabla) txt += ` ${L.mesTxt(d.m, idiomaActual())}`;
  return txt;
}

export function guardar() { S.guardar("servicios"); }

/** Vacía los servicios de una semana, también la oración del miércoles (que está en el programa de la reunión). */
export function vaciarSemana(mier: string) {
  if (vaciarTurnos(S.datos.servicios[mier], semanaDe(mier), false, !!cfg().oracion_final_en_reunion)) S.guardarPrograma(programaDe(mier));
}

/** En pantalla, los nombres largos se acortan («S. Guillem»), sin cambiar el nombre guardado. */
export function corto(nombre: string, max: number = 15) {
  const formas = L.formasCortas(nombre);
  return formas.find((f) => f.length <= max) || formas.at(-1);
}

export const dosMeses = () => cfg().serv_meses !== 1;

export const siguiente = ([a, m]: [number, number]) => (m === 12 ? [a + 1, 1] : [a, m + 1]);

/** Los meses que se ven (uno o dos seguidos). */
/** Los meses que has elegido ver (uno, dos o los que quieras). */
export function mesesElegidos() {
  const v = Array.isArray(cfg().serv_ver) ? cfg().serv_ver : [];
  return v.map((k: any) => k.split("-").map(Number)).filter(([a, m]: any) => a && m).sort((x: any, y: any) => x[0] - y[0] || x[1] - y[1]);
}

export function ponerMeses(lista: number[][]) {
  const ks = lista.map(([a, m]) => `${a}-${m}`);
  cfg().serv_ver = ks;
  for (const k of ks) if (!cfg().serv_lista.includes(k)) cfg().serv_lista.push(k);
  S.guardar("cfg");
  if (lista.length) [estado.a, estado.m] = lista[0];
}

/** 1.0.186 En el teléfono, el mes de la reunión abierta, si no es ninguno de los elegidos. */
let abierto: [number, number] | null = null;
export function verTambien(mes: [number, number] | null) { abierto = mes; }
export function mesesVisibles() {
  const el_ = mesesElegidos();
  if (abierto && !el_.some(([a, m]: any) => a === abierto![0] && m === abierto![1])) return [abierto];
  if (el_.length) return el_;
  const p = [estado.a, estado.m];
  if (!dosMeses()) return [p];
  // el siguiente de la lista de meses (si no hay, el siguiente del calendario)
  const lista = mesesPosibles();
  const i = lista.findIndex(([a, m]: any) => a === p[0] && m === p[1]);
  return i >= 0 && lista[i + 1] ? [p, lista[i + 1]] : [p];
}

export const nombreMeses = () => mesesVisibles().map(([a, m]: any) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`).join(" – ");


/** Nombres de un puesto. La oración de entre semana es la del programa de la reunión. */
export function nombres(mier: string, cual: TurnoServicio, pu: PuestoServicio): (string | null)[] {
  const sv = S.datos.servicios[mier] || {};
  if (cual === "entre" && pu === "oracion") {
    const s = semanaDe(mier);
    if (S.datos.cfg.oracion_final_en_reunion) return s ? [s.presidente || "", s.oracion_final || ""] : (sv.oracion || []);
    const ors = s ? [s.oracion_inicial || "", s.oracion_final || ""] : [];
    const guardadas = sv.oracion || [];
    return [0, 1].map((i) => ors[i] || guardadas[i] || "");
  }
  const r = cual === "semana" ? sv : L.reunionServicio(sv, cual);
  return r[pu] || [];
}

export function poner(mier: string, cual: TurnoServicio, pu: PuestoServicio, i: number, v: string) {
  if (cual === "entre" && pu === "oracion" && S.datos.cfg.oracion_final_en_reunion) return;
  const sv = (S.datos.servicios[mier] ||= {});
  let r = sv;
  if (cual === "finde") r = (sv.finde ||= {});
  (r as Record<string, any>)[pu] ||= [];
  while ((r as Record<string, any>)[pu].length <= i) (r as Record<string, any>)[pu].push("");
  (r as Record<string, any>)[pu][i] = v;
  const h = v && L.buscarHermano(S.datos.hermanos, v), cap = L.capacidad(pu, i);
  if (h && (h.servicios || {})[cap] === undefined && L.puedeSerPuesto(h, cap) && !L.puedePuesto(h, cap)) { L.ponerPuesto(h, cap, true); S.guardar("hermanos"); }
  if (cual === "entre" && pu === "oracion") {
    const p = programaDe(mier), s = semanaDe(mier);
    if (p && s) { s[i === 0 ? "oracion_inicial" : "oracion_final"] = v; S.guardarPrograma(p); }
  }
  guardar();
}

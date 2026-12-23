// 1.0.156 Horas de predicación (sin pantalla, para poder probarlo): «Mis horas» y las de la congregación.
// Mis horas (solo de cada uno, ver mis-datos.ts): MisHoras.
// Congregación: S.datos.horas = { tipos: { clave: { desde: { "2026-09": "reg" } } }, meses: { "2026-12": { clave: Informe } } }
import type { Predicacion, SalidaCampo } from "../predicacion/modelo.js";
import * as L from "../comun/logica.js";

export type Servicio = "pub" | "aux15" | "aux30" | "reg";
export type TipoSalida = "predicar" | "ppam" | "ppoc" | "revisitas" | "curso";
export const HORAS: Record<Servicio, number> = { pub: 0, aux15: 15, aux30: 30, reg: 50 };
export const SERVICIOS: Servicio[] = ["pub", "aux15", "aux30", "reg"];
export const TIPOS_SALIDA: TipoSalida[] = ["predicar", "ppam", "ppoc", "revisitas", "curso"];
/** 1.0.159 Los cuatro turnos de la PPAM. */
export const TURNOS_PPAM: Array<[string, string]> = [["09:00", "12:00"], ["12:00", "15:00"], ["15:00", "18:00"], ["18:00", "21:00"]];
/** «T1»…«T4» si es un turno entero de la PPAM. */
export function turnoPpam(x: { tipo: TipoSalida; ini: string; fin: string }) {
  const i = x.tipo === "ppam" ? TURNOS_PPAM.findIndex(([a, b]) => a === x.ini && b === x.fin) : -1;
  return i < 0 ? "" : `T${i + 1}`;
}
/** Un precursor regular hace 600 horas en el año de servicio (de septiembre a agosto). */
export const HORAS_ANIO = 600;

export interface Plan { t: Servicio; h: number; margen?: number }
export interface Fija { id: string; dia: number; ini: string; fin: string; tipo: TipoSalida; semanas?: number[]; sin?: string[] }
export interface Suelta { id: string; f: string; ini: string; fin: string; tipo: TipoSalida }
export interface Registro { id: string; f: string; min: number; nota?: string }
export interface Informe { p?: boolean | undefined; c?: number; h?: number | undefined; t?: Servicio | ""; n?: string | undefined; de?: string; ts?: string }
export interface MisHoras {
  hecho?: boolean;
  /** El día que empezó a usar el apartado (de antes no se le pide que apunte nada). */
  empece?: string;
  /** Lo que hago desde ese mes en adelante, y lo que hago solo en un mes (por ejemplo, auxiliar en marzo). */
  desde: Record<string, Plan>; solo: Record<string, Plan>;
  fijas: Fija[]; sueltas: Suelta[]; registros: Registro[];
  cursos: Record<string, number>;
  /** Cuántos días al mes quiero (o tengo) de PPAM y de PPOC. */
  dias: { ppam: number; ppoc: number };
  /** Turnos de la Predicación pública que no cuento en mis horas. */
  sinPpoc: string[];
  enviados: Record<string, Informe>;
}
export interface HorasCongregacion { tipos: Record<string, { desde: Record<string, Servicio> }>; meses: Record<string, Record<string, Informe>> }

export const vacias = (): MisHoras => ({ desde: {}, solo: {}, fijas: [], sueltas: [], registros: [], cursos: {}, dias: { ppam: 0, ppoc: 0 }, sinPpoc: [], enviados: {} });
export const vaciasCongregacion = (): HorasCongregacion => ({ tipos: {}, meses: {} });
export function normalizar(x: unknown): MisHoras {
  const o = (x && typeof x === "object" ? x : {}) as Partial<MisHoras>, v = vacias();
  return { ...v, ...o, dias: { ...v.dias, ...(o.dias || {}) } };
}
export const normalizarCongregacion = (x: unknown): HorasCongregacion => ({ ...vaciasCongregacion(), ...(x && typeof x === "object" ? x : {}) });
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------------------------------------------------------------- 1.0.159 el cronómetro
/** «desde»: cuándo se puso en marcha (null = en pausa). «suma»: lo contado antes de la última pausa. Sigue contando con Atril cerrado. */
export interface Crono { f: string; desde: number | null; suma: number }
export const contado = (c: Crono, ahora: number) => c.suma + (c.desde === null ? 0 : Math.max(0, ahora - c.desde));
export const pausar = (c: Crono, ahora: number): Crono => ({ ...c, suma: contado(c, ahora), desde: null });
export const seguir = (c: Crono, ahora: number): Crono => (c.desde === null ? { ...c, desde: ahora } : c);
/** 3 725 000 → «1:02:05». */
export function relojTxt(ms: number) {
  const s = Math.floor(ms / 1000), d = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${d(Math.floor(s / 60) % 60)}:${d(s % 60)}`;
}

// ---------------------------------------------------------------- horas y meses
export const aMin = (h: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ""); return m ? (Number(m[1]) % 24) * 60 + Number(m[2]) : 0; };
export const aHora = (m: number) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
/** Lo que dura (si acaba «antes» de empezar, pasa de medianoche; si es la misma hora, nada). */
export const dura = (ini: string, fin: string) => ((aMin(fin) - aMin(ini)) % 1440 + 1440) % 1440;
/** 90 → «1,5». */
export const enHoras = (min: number) => String(Math.round(min / 6) / 10).replace(".", ",");
/** 90 → «1 h 30 min». */
export const durTxt = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" "); };
export const mesDe = (f: string) => f.slice(0, 7);
export function sumaMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number), x = a * 12 + m - 1 + n;
  return `${Math.floor(x / 12)}-${String((x % 12) + 1).padStart(2, "0")}`;
}
export function diasDelMes(mes: string) {
  const [a, m] = mes.split("-").map(Number), n = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
}
/** Los 12 meses del año de servicio (septiembre a agosto) en el que cae ese mes. */
export function anioServicio(mes: string) {
  const [a, m] = mes.split("-").map(Number), a0 = m >= 9 ? a : a - 1;
  return { a0, meses: Array.from({ length: 12 }, (_, i) => sumaMes(`${a0}-09`, i)) };
}
const vigente = <T>(desde: Record<string, T>, mes: string): T | undefined => {
  const k = Object.keys(desde || {}).filter((x) => x <= mes).sort().at(-1);
  return k ? desde[k] : undefined;
};

// ---------------------------------------------------------------- mis horas
export const planDe = (d: MisHoras, mes: string): Plan => d.solo[mes] || vigente(d.desde, mes) || { t: "pub", h: 0 };
/** Cambia lo que hago: solo ese mes, o de ese mes en adelante. */
export function ponerPlan(d: MisHoras, mes: string, p: Plan, soloEseMes: boolean) {
  if (soloEseMes) { d.solo[mes] = p; return; }
  delete d.solo[mes];
  for (const k of Object.keys(d.desde)) if (k > mes) delete d.desde[k];
  d.desde[mes] = p;
}
export const metaDe = (p: Plan) => (p.h ? p.h + (p.margen || 0) : 0);

export interface Turno { id: string; f: string; ini: string; fin: string; tipo: TipoSalida; origen: "fija" | "suelta" | "ppoc"; zona?: string; dirige?: boolean }
/** Los turnos de Predicación pública en los que está puesto (de encargado, en el carrito o dirigiendo la salida). */
export function turnosPpoc(P: Predicacion | undefined, nombre: string, mes: string, sin: string[] = []): Turno[] {
  const yo = L.clave(nombre), soy = (n: string | undefined) => !!n && L.clave(n) === yo;
  if (!yo || !P?.meses?.[mes]) return [];
  const suya = (s: SalidaCampo) => soy(s.enc) || (s.hs || []).some(soy) || (s.sitios || []).some((x) => soy(x.enc));
  return (P.meses[mes].salidas || []).filter((s) => suya(s) && s.ini && !sin.includes(s.id)).map((s): Turno => {
    // la salida de la congregación no dice cuándo acaba: se cuentan dos horas
    const salida = s.tipo === "salida_congregacion";
    return { id: s.id, f: s.f, ini: s.ini, fin: s.fin || aHora(aMin(s.ini) + 120), tipo: salida ? "predicar" : "ppoc", origen: "ppoc",
      zona: s.sitios?.find((x) => soy(x.enc))?.lugar || s.zona || "", dirige: salida };
  });
}
const pisa = (a: { ini: string; fin: string }, b: { ini: string; fin: string }) => {
  const a0 = aMin(a.ini), b0 = aMin(b.ini);
  return a0 < b0 + dura(b.ini, b.fin) && b0 < a0 + dura(a.ini, a.fin);
};
export const tocaFija = (x: Fija, f: string) => x.dia === L.diaSemana(f) && !(x.sin || []).includes(f)
  && !(x.semanas?.length && !x.semanas.includes(Math.ceil(Number(f.slice(8)) / 7)));
/** Lo que hay un día. Un turno de Predicación pública ocupa el sitio de lo fijo que coincide a esa hora. */
export function turnosDia(d: MisHoras, f: string, ppoc: Turno[]): Turno[] {
  const p = ppoc.filter((x) => x.f === f);
  return [...p,
    ...d.fijas.filter((x) => tocaFija(x, f) && !p.some((y) => pisa(x, y))).map((x): Turno => ({ id: x.id, f, ini: x.ini, fin: x.fin, tipo: x.tipo, origen: "fija" })),
    ...d.sueltas.filter((x) => x.f === f).map((x): Turno => ({ ...x, origen: "suelta" })),
  ].sort((a, b) => a.ini.localeCompare(b.ini));
}
/** Minutos de varios turnos sin contar dos veces lo que coincide. */
export function minutos(ts: Array<{ ini: string; fin: string }>) {
  let total = 0, hasta = -1;
  for (const [a, b] of ts.map((x) => [aMin(x.ini), aMin(x.ini) + dura(x.ini, x.fin)]).sort((x, y) => x[0] - y[0])) {
    total += Math.max(0, b - Math.max(a, hasta));
    hasta = Math.max(hasta, b);
  }
  return total;
}
export const hechoEn = (d: MisHoras, mes: string) => d.registros.filter((r) => mesDe(r.f) === mes).reduce((s, r) => s + r.min, 0);
/** El mes entero: cada día, lo hecho, lo planificado que queda y lo que falta por apuntar. */
export function resumenMes(d: MisHoras, mes: string, ppoc: Turno[], hoy: string) {
  const hechos: Record<string, number> = {};
  for (const r of d.registros) if (mesDe(r.f) === mes) hechos[r.f] = (hechos[r.f] || 0) + r.min;
  let plan = 0;
  const dias = diasDelMes(mes).map((f) => {
    const turnos = turnosDia(d, f, ppoc), min = minutos(turnos), hecho = hechos[f] || 0;
    if (f >= hoy && !hecho) plan += min;
    return { f, turnos, min, hecho };
  });
  const hecho = hechoEn(d, mes), cuenta = (t: TipoSalida) => dias.filter((x) => x.turnos.some((y) => y.tipo === t)).length;
  return { dias, hecho, plan, total: hecho + plan, ppam: cuenta("ppam"), ppoc: cuenta("ppoc"),
    // solo desde que usa el apartado: lo de antes no se le pide
    sinApuntar: d.hecho ? dias.filter((x) => x.f < hoy && x.f >= (d.empece || hoy) && x.min && !x.hecho) : [] };
}
/** Minutos a la semana de lo fijo (lo que es solo algunas semanas del mes, en proporción). */
export const porSemana = (fijas: Fija[]) => fijas.reduce((s, x) => s + dura(x.ini, x.fin) * (x.semanas?.length ? x.semanas.length * 12 / 52 : 1), 0);
export const hechoAnio = (d: MisHoras, mes: string) => anioServicio(mes).meses.reduce((s, m) => s + hechoEn(d, m), 0);
/** Lo que se manda: participó, cursos y, solo si es precursor ese mes, las horas enteras. */
export function informeDe(d: MisHoras, mes: string): Informe {
  const min = hechoEn(d, mes), t = planDe(d, mes).t, c = d.cursos[mes] || 0;
  return { p: min > 0 || c > 0, c, t, ...(t === "pub" ? {} : { h: Math.floor(min / 60) }) };
}

// ---------------------------------------------------------------- la congregación
/** El mes que se está recogiendo: hasta el día 20, el anterior. */
export const mesInforme = (hoy: string) => (Number(hoy.slice(8)) <= 20 ? sumaMes(mesDe(hoy), -1) : mesDe(hoy));
export const servicioDe = (H: HorasCongregacion, nombre: string, mes: string): Servicio => {
  const k = L.clave(nombre), e = H.meses[mes]?.[k];
  return (e && e.t) || vigente(H.tipos[k]?.desde || {}, mes) || "pub";
};
export function ponerServicio(H: HorasCongregacion, nombre: string, mes: string, t: Servicio, soloEseMes: boolean) {
  const k = L.clave(nombre), x = (H.tipos[k] ||= { desde: {} });
  if (soloEseMes) { informe(H, nombre, mes).t = t; return; }
  for (const m of Object.keys(x.desde)) if (m > mes) delete x.desde[m];
  x.desde[mes] = t;
  if (H.meses[mes]?.[k]) delete H.meses[mes][k].t;
}
export const informe = (H: HorasCongregacion, nombre: string, mes: string): Informe => ((H.meses[mes] ||= {})[L.clave(nombre)] ||= {});
/** Apunta lo que cambia (con la hora, para saber qué es lo último si también llega desde su Atril). */
export function apuntar(H: HorasCongregacion, nombre: string, mes: string, cambio: Partial<Informe>, ts = new Date().toISOString()) {
  Object.assign(informe(H, nombre, mes), { de: "mano" }, cambio, { ts });
}
/** Un informe que ha mandado el propio hermano: vale si es más nuevo que lo que hay. */
export function recibirInforme(H: HorasCongregacion, nombre: string, mes: string, x: Informe): boolean {
  const e = H.meses[mes]?.[L.clave(nombre)];
  if (!x.ts || (e?.ts && e.ts >= x.ts)) return false;
  const t = x.t && x.t !== servicioDe(H, nombre, mes) ? { t: x.t } : {};
  const n = informe(H, nombre, mes);
  delete n.h;
  Object.assign(n, { p: !!x.p, c: x.c || 0, ...(x.h === undefined ? {} : { h: x.h }), ...t, de: "suyo", ts: x.ts });
  return true;
}
export const esPublicador = (h: { nombre: string; situacion?: string | undefined; privilegio?: string | undefined }) => !!h.nombre && !h.situacion && h.privilegio !== "estudiante";
export function totales(H: HorasCongregacion, nombres: string[], mes: string) {
  const fila = () => ({ n: 0, cursos: 0, horas: 0 }), r = { pub: fila(), aux: fila(), reg: fila() };
  let informados = 0;
  for (const n of nombres) {
    const e = H.meses[mes]?.[L.clave(n)];
    if (e?.p !== undefined) informados++;             // «no participó» también es un informe
    if (!e?.p) continue;
    const s = servicioDe(H, n, mes), x = s === "reg" ? r.reg : s === "pub" ? r.pub : r.aux;
    x.n++; x.cursos += e.c || 0; if (s !== "pub") x.horas += e.h || 0;
  }
  return { ...r, informados, total: nombres.length };
}
/** Las horas de un precursor en el año de servicio y las que tocarían hasta ese mes. */
export function anioDe(H: HorasCongregacion, nombre: string, mes: string) {
  const k = L.clave(nombre), ms = anioServicio(mes).meses.filter((m) => m <= mes);
  const suyos = ms.filter((m) => servicioDe(H, nombre, m) === "reg");
  return { horas: ms.reduce((s, m) => s + (H.meses[m]?.[k]?.h || 0), 0), toca: suyos.length * HORAS.reg, meses: suyos.length };
}
/** Al cambiar el nombre de un hermano, sus horas le siguen. */
export function renombrarEnHoras(H: HorasCongregacion | undefined, viejo: string, nuevo: string) {
  const a = L.clave(viejo), b = L.clave(nuevo);
  if (!H || a === b) return;
  for (const g of [H.tipos, ...Object.values(H.meses)] as Array<Record<string, unknown>>) if (g[a] !== undefined) { if (g[b] === undefined) g[b] = g[a]; delete g[a]; }
}

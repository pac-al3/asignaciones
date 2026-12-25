import type { Hermano } from "../../tipos/dominio.js";
import type { AvisoCampo, GruposCampo, MesCampo, Predicacion, ReglaSalida, SalidaCampo, SitioGrupo, TurnoCampo, TurnoSalidaCongregacion } from "./modelo.js";
// 1.0.101 Predicación pública (PPOC): datos y reparto del mes (sin pantalla, para poder probarlo).
// cfg.ppoc = { zonas: ["…"], turnos: [{id, dia, ini, fin, zona, plazas, grupo}], juntos: false, notas: "…",
//              meses: { "2026-12": { salidas: [{id, f, ini, fin, zona, enc, hs: [], plazas, grupo, turno}], festivos: ["2026-12-08"] } } }
// cfg.grupos_campo = { n: 8, resp: { "1": "Nombre" }, aux: { "1": "Nombre" } }   ·   hermano: h.grupo_campo = 3, h.ppoc = ["1m", "3t"], h.ppoc_enc = true/false
import * as L from "../logica.js";

export function normalizar(p: unknown): Predicacion {
  const x = (p && typeof p === "object" ? p : {}) as Partial<Predicacion>;
  return {
    zonas: Array.isArray(x.zonas) ? x.zonas.filter(Boolean) : [],
    turnos: Array.isArray(x.turnos) ? x.turnos.map((tu: Partial<TurnoCampo>) => ({ plazas: 2, zona: "", ini: "10:00", fin: "12:30", grupo: false, ...tu } as TurnoCampo)) : [],
    salidasCongregacion: Array.isArray(x.salidasCongregacion) ? x.salidasCongregacion : [],
    juntos: !!x.juntos,
    notas: typeof x.notas === "string" ? x.notas : "",
    carritos: Array.isArray(x.carritos) ? x.carritos : [],
    meses: x.meses && typeof x.meses === "object" ? x.meses : {},
  };
}
export const id = () => Math.random().toString(36).slice(2, 9);
/** Mañana o tarde, según la hora de empezar. */
export const franja = (ini: string) => (String(ini || "") < "14:00" ? "m" : "t");
/** La clave de disponibilidad de un turno: «1m» = martes por la mañana. */
export const claveTurno = (dia: number, ini: string) => `${dia}${franja(ini)}`;
/** Lo que se lee de una clave: el día entero y las horas de sus turnos («Martes» y «de 10:00 a 12:30»).
 *  Con «salidas» cuentan también las de la congregación (solo tienen hora de empezar), si no caen dentro de un turno. */
export function diaYHoras(P: Predicacion, clave: string, idioma: string, salidas = false) {
  const va = idioma === "va";
  const suyo = (dia: number, ini: string) => claveTurno(dia, ini) === clave;
  const horas = new Map<string, string>();   // «10:00-12:30» → texto; ordenadas por la hora
  const turnos = P.turnos.filter((tu) => suyo(tu.dia, tu.ini));
  for (const tu of turnos) horas.set(`${tu.ini}-${tu.fin || ""}`, tu.fin ? `de ${tu.ini} a ${tu.fin}` : `${va ? "a les" : "a las"} ${tu.ini}`);
  if (salidas) for (const s of P.salidasCongregacion) {
    if (s.hora && s.lugar?.trim() && suyo(s.dia, s.hora) && !turnos.some((tu) => tu.ini <= s.hora && s.hora < (tu.fin || "~"))) horas.set(`${s.hora}-`, `${va ? "a les" : "a las"} ${s.hora}`);
  }
  return {
    dia: L.may((va ? L.DIAS_VA : L.DIAS)[Number(clave[0])] || ""),
    horas: [...horas].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, txt]) => txt).join(va ? " i " : " y "),
  };
}
export const claveMes = (a: number, m: number) => `${a}-${String(m).padStart(2, "0")}`;
export function mesDe(P: Predicacion, a: number, m: number): MesCampo {
  const k = claveMes(a, m);
  const x = (P.meses[k] ||= { salidas: [], festivos: [] });
  x.salidas ||= [];
  x.festivos ||= [];
  return x;
}
/** Todos los días del mes (iso). */
export function diasDelMes(a: number, m: number) {
  const r = [];
  for (let d = 1; d <= 31; d++) {
    const f = `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (new Date(a, m - 1, d).getMonth() !== m - 1) break;
    r.push(f);
  }
  return r;
}
/** Las semanas del mes para la tabla: filas de 7 (lunes a domingo), con null fuera del mes. */
export function semanasDelMes(a: number, m: number) {
  const dias = diasDelMes(a, m);
  const filas = [];
  let fila: Array<string | null> = Array(L.diaSemana(dias[0])).fill(null);
  for (const f of dias) {
    fila.push(f);
    if (fila.length === 7) { filas.push(fila); fila = []; }
  }
  if (fila.length) filas.push([...fila, ...Array(7 - fila.length).fill(null)]);
  return filas;
}
export const ordenSalidas = (a: SalidaCampo, b: SalidaCampo) => (a.f < b.f ? -1 : a.f > b.f ? 1 : String(a.ini).localeCompare(String(b.ini)));
/** Cuenta personas distintas, incluido el encargado si participa en el turno. */
export const participantes = (s: SalidaCampo) => new Set([s.enc, ...(s.hs || [])].filter(Boolean).map(L.clave)).size;

// ---------------------------------------------------------------- grupos
export function grupos(cfg: Record<string, unknown>): GruposCampo {
  const g = (cfg.grupos_campo && typeof cfg.grupos_campo === "object" ? cfg.grupos_campo : {}) as Partial<GruposCampo>;
  return { n: Math.max(0, Math.min(30, Number(g.n) || 0)), resp: g.resp && typeof g.resp === "object" ? g.resp : {},
    aux: g.aux && typeof g.aux === "object" ? g.aux : {} };
}
export const grupoDe = (h: Hermano) => Number(h && h.grupo_campo) || 0;
/** El responsable (o encargado) de un grupo: el elegido; si no hay o de momento no tiene asignaciones (1.0.192), el primer anciano o siervo del grupo. */
export function responsable(cfg: Record<string, unknown>, hermanos: Hermano[], n: number) {
  const r = grupos(cfg).resp[n];
  if (r && !hermanos.some((h) => (h.situacion || h.activo === false) && L.clave(h.nombre) === L.clave(r))) return r;
  const hs = hermanos.filter((h) => grupoDe(h) === n && !h.situacion && h.activo !== false && h.sexo === "H");
  const h = hs.find((x) => x.privilegio === "anciano") || hs.find((x) => x.privilegio === "siervo");
  return h ? h.nombre : "";
}
/** Parejas de grupos que salen juntos (todos contra todos, va cambiando cada sábado). */
export function parejasGrupos(n: number, k: number) {
  if (n < 2) return [];
  const l = [...Array(n).keys()].map((i) => i + 1);
  if (l.length % 2) l.push(0);
  const N = l.length, fijo = l[0], resto = l.slice(1);
  const r = ((k % (N - 1)) + (N - 1)) % (N - 1);
  const rot = [...resto.slice(N - 1 - r), ...resto.slice(0, N - 1 - r)];
  const ronda = [fijo, ...rot];
  const pares = [];
  for (let i = 0; i < N / 2; i++) {
    const a = ronda[i], b = ronda[N - 1 - i];
    if (a && b) pares.push([Math.min(a, b), Math.max(a, b)]);
  }
  return pares.sort((x, y) => x[0] - y[0]);
}

/** 1.0.158: los grupos de un sitio: el suyo y los que salen con él. */
export const gruposSitio = (x: { g: number; con?: number[] }) => [x.g, ...(x.con || [])];
/** Todos los grupos, juntados como dicen esas parejas; el que no tiene con quién, solo. */
export function completarParejas(parejas: number[][], n: number): number[][] {
  const vistos = new Set<number>(), r: number[][] = [];
  for (const p of parejas) {
    const l = [...new Set(p)].filter((g) => g >= 1 && g <= n && !vistos.has(g)).sort((x, y) => x - y);
    l.forEach((g) => vistos.add(g));
    if (l.length) r.push(l);
  }
  for (let g = 1; g <= n; g++) if (!vistos.has(g)) r.push([g]);
  return r.sort((x, y) => x[0] - y[0]);
}
/** Las rondas de parejas, en orden: 1 y 2, 1 y 3, 1 y 4… (con grupos impares, al final el 1 sale solo). */
const rondasGrupos = (n: number) => Array.from({ length: Math.max(1, n % 2 ? n : n - 1) }, (_, k) => completarParejas(parejasGrupos(n, k), n))
  .sort((x, y) => (x[0][1] || n + 1) - (y[0][1] || n + 1));
const numRonda = (parejas: number[][], n: number) => rondasGrupos(n).findIndex((r) => JSON.stringify(r) === JSON.stringify(completarParejas(parejas, n)));
/** Las parejas del mes siguiente a esos meses (en orden): duran todo el mes, y cada grupo pasa por todos los demás antes de repetir. Las cambiadas a mano no cuentan. */
export function parejasSiguientes(n: number, meses: number[][][] = []): number[][] {
  const rondas = rondasGrupos(n), i = meses.map((p) => numRonda(p, n)).filter((x) => x >= 0).at(-1) ?? -1;
  return rondas[(i + 1) % rondas.length];
}
/** Un sitio para cada pareja: el de las parejas; si no, el del primero de los dos que lo tenga puesto; si no, por decidir («») si alguno lo está, o el de siempre. */
export const sitiosDe = (parejas: number[][], lugares: Record<string, string> | undefined, deSiempre: string): SitioGrupo[] =>
  parejas.map(([g, ...con]) => {
    const suyos = [g, ...con].map((x) => lugares?.[x]);
    const lugar = (con.length ? lugares?.parejas : undefined) ?? (suyos.find(Boolean) || (suyos.includes("") ? "" : deSiempre));
    return { g, ...(con.length ? { con } : {}), lugar, enc: "" };
  });

// ---------------------------------------------------------------- 1.0.146 qué grupos salen, «veces al mes»
/** «lugar»: el que dice la regla; vacío, el de siempre; sin el dato, no se toca el que hay. */
export type PlanSalida = { f: string; grupos?: number[]; regla?: string; sitios?: SitioGrupo[]; lugar?: string };
/** 1.0.149: lo que se puede activar en las salidas (cfg.ppoc_extras, aparte de cfg.ppoc para que un Atril anterior no lo borre). Apagado si no se toca. */
export function extras(cfg: Record<string, unknown>): { encGrupo: boolean; especiales: boolean } {
  const x = (cfg.ppoc_extras && typeof cfg.ppoc_extras === "object" ? cfg.ppoc_extras : {}) as Record<string, unknown>;
  return { encGrupo: !!x.encGrupo, especiales: !!x.especiales };
}
type Evento = { tipo: string; fecha: string };
const eventosDe = (cfg: Record<string, unknown>, f: string) => (Array.isArray(cfg.eventos) ? cfg.eventos as Evento[] : []).filter((e) => e.fecha && lunes(e.fecha) === lunes(f));
/** Los días de asamblea: sábado y domingo de esa semana, y también el viernes en la regional. */
export const diaAsamblea = (cfg: Record<string, unknown>, f: string) =>
  eventosDe(cfg, f).some((e) => (e.tipo === "circuito" && L.diaSemana(f) >= 5) || (e.tipo === "regional" && L.diaSemana(f) >= 4));
export const semanaVisita = (cfg: Record<string, unknown>, f: string) => eventosDe(cfg, f).some((e) => e.tipo === "visita");
/** Todos los que dirigen una salida: uno, o el de cada grupo si van en sitios distintos. */
export const dirigen = (s: SalidaCampo): string[] => s.sitios?.length ? s.sitios.map((x) => x.enc).filter(Boolean) : [s.enc].filter(Boolean);
const faltaEncargado = (s: SalidaCampo) => s.sitios?.length ? s.sitios.some((x) => !x.enc) : !s.enc;
/** Cuántas veces sale cada grupo en el mes; null si ninguna salida dice qué grupos van. */
export function vecesPorGrupo(mes: MesCampo, n: number): number[] | null {
  const ss = mes.salidas.filter((s) => s.tipo === "salida_congregacion" && s.grupos);
  return n && ss.length ? Array.from({ length: n }, (_, i) => ss.filter((s) => !s.grupos!.length || s.grupos!.includes(i + 1)).length) : null;
}
const mismos = (a: number[] = [], b: number[] = []) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
/** Una regla de grupos sin ningún grupo elegido (o que ya no existe) no pone nada. */
export const reglaCompleta = (r: ReglaSalida, n: number) => r.quien === "todos" || (r.quien === "turno" ? n > 0 : r.quien === "cada" || r.quien === "parejas" ? n > 1 : r.grupos.some((g) => g >= 1 && g <= n));
/** 1.0.161: ¿cada regla tiene su semana del mes (el primer sábado, el segundo…)? */
const porSemanas = (reglas: ReglaSalida[]) => reglas.length > 0 && new Set(reglas.map((r) => r.cuando)).size === reglas.length &&
  reglas.every((r) => typeof r.cuando === "number" && r.cuando >= 1 && r.cuando <= 5);
/**
 * Quién sale cada semana del mes en una salida semanal, según sus reglas.
 * Con una regla por semana (1.0.161), cada una va en la suya; si ese día no hay salida, no se pasa a otro.
 * De antes de la 1.0.161:
 * Primero van las que tienen semana fija; luego las que dicen cuántas veces, repartidas por el mes; y «las que queden» se turnan lo demás.
 * Lo que ya tiene grupos se respeta y cuenta como hecho; con «desde», de ese día en adelante se vuelve a repartir.
 */
export function planGrupos(P: Predicacion, cfg: Record<string, unknown>, salida: TurnoSalidaCongregacion, a: number, m: number, { rehacerDesde = "" } = {}) {
  const nG = grupos(cfg).n, km = claveMes(a, m), mes = P.meses[km];
  const reglas = (salida.reglas || []).filter((r) => reglaCompleta(r, nG));
  const suyas = (ms: MesCampo | undefined) => (ms?.salidas || []).filter((s) => s.tipo === "salida_congregacion" && s.turno === salida.id);
  const { especiales } = extras(cfg);
  const deDia = diasDelMes(a, m).filter((f) => L.diaSemana(f) === Number(salida.dia));
  const fechas = [...new Set([...deDia.filter((f) => !mes?.festivos?.includes(f) && !mes?.quitadas?.includes(`${f}|${salida.id}`) && !(especiales && diaAsamblea(cfg, f))), ...suyas(mes).map((s) => s.f)])].sort();
  const plan: PlanSalida[] = fechas.map((f) => {
    const s = suyas(mes).find((x) => x.f === f);
    return s?.grupos && !(rehacerDesde && f >= rehacerDesde) ? { f, grupos: s.grupos, regla: s.regla, sitios: s.sitios }
      : especiales && semanaVisita(cfg, f) ? { f, grupos: [], lugar: "" } : { f, lugar: "" };
  });
  const listaDe = (r: ReglaSalida) => r.quien === "todos" ? [] : r.quien === "cada" || r.quien === "parejas" ? Array.from({ length: nG }, (_, i) => i + 1) : r.grupos.filter((g) => g >= 1 && g <= nG).sort((x, y) => x - y);
  const es = (r: ReglaSalida, p: { grupos?: number[]; regla?: string }) => !!p.grupos && (p.regla ? p.regla === r.id : r.quien !== "turno" && r.quien !== "cada" && r.quien !== "parejas" && mismos(p.grupos, listaDe(r)));
  const hechas = plan.filter((p) => p.grupos);
  const libres = () => plan.filter((p) => !p.regla && !p.grupos);
  const poner = (p: PlanSalida, r: ReglaSalida) => { p.regla = r.id; p.lugar = r.lugar || ""; if (r.quien !== "turno") p.grupos = listaDe(r);
    if (r.quien === "cada") p.sitios = sitiosDe(p.grupos!.map((g) => [g]), salida.lugaresGrupo, salida.lugar); };
  let sinSitio = 0;
  const fijas = porSemanas(salida.reglas || []);
  if (fijas) for (const r of reglas) {
    const p = plan.find((x) => x.f === deDia[Number(r.cuando) - 1]);
    if (p && !p.grupos) poner(p, r);
  }
  // 1) las que tienen su semana fija (si ese día no hay salida o está cogido, la siguiente libre)
  for (const r of reglas.filter((x) => !fijas && typeof x.cuando === "number" && x.cuando !== 0)) {
    if (hechas.some((p) => es(r, p))) continue;
    const l = libres(), f = r.cuando === -1 ? deDia.at(-1)! : deDia[Number(r.cuando) - 1];
    const p = r.cuando === -1 ? l.at(-1) : l.find((x) => x.f >= f) || l.at(-1);
    if (p) poner(p, r); else sinSitio++;
  }
  // 2) cuántas le tocan a cada una de las demás
  let quedan = libres().length;
  const cuotas: Array<{ r: ReglaSalida | null; n: number; saldo: number }> = [];
  for (const r of reglas.filter((x) => x.cuando === 0)) {
    const pide = Math.max(0, (Number(r.veces) || 1) - hechas.filter((p) => es(r, p)).length), n = Math.min(pide, quedan);
    sinSitio += pide - n; quedan -= n;
    cuotas.push({ r, n, saldo: 0 });
  }
  const antes = Object.keys(P.meses).filter((k) => k < km).sort().flatMap((k) => suyas(P.meses[k]).sort(ordenSalidas));
  const resto = reglas.filter((x) => x.cuando === "resto").map((r) => ({ r, n: 0, saldo: 0 }));
  if (resto.length) {
    // siguen el turno donde se quedó
    const ult = [...antes, ...hechas].filter((s) => resto.some((x) => es(x.r, s))).at(-1);
    const i0 = ult ? resto.findIndex((x) => es(x.r, ult)) + 1 : 0;
    const orden = resto.map((_, i) => resto[(i0 + i) % resto.length]);
    for (let i = 0; i < quedan; i++) orden[i % orden.length].n++;
    cuotas.push(...orden);
  } else cuotas.push({ r: null, n: quedan, saldo: 0 });
  // 3) repartidas por el mes, sin juntar las de la misma regla si se puede
  const huecos = libres();
  for (const p of huecos) {
    for (const c of cuotas) c.saldo += c.n;
    const c = cuotas.reduce((x, y) => (y.saldo > x.saldo ? y : x));
    c.saldo -= huecos.length;
    if (c.r) poner(p, c.r);
  }
  // 4) «un grupo cada vez»: sigue al último que salió así, aunque sea en otra semana o con una regla que ya no está
  const ids = new Set(reglas.map((r) => r.id)), idsDe = (f: (r: ReglaSalida) => boolean) => new Set(reglas.filter(f).map((r) => r.id));
  const turnos = idsDe((r) => r.quien === "turno");
  if (turnos.size) {
    const porTurno = (s: PlanSalida | SalidaCampo) => !!s.regla && !!s.grupos?.length && !s.sitios && (turnos.has(s.regla) || (!ids.has(s.regla) && s.grupos.length === 1));
    let ult = antes.filter(porTurno).at(-1)?.grupos?.[0] || 0;
    for (const p of plan) {
      if (p.regla && turnos.has(p.regla) && !p.grupos) p.grupos = [ult % nG + 1];
      if (porTurno(p)) ult = p.grupos![0];
    }
  }
  // 5) «de dos en dos»: las parejas fijas o las de este mes, que son las mismas todas las semanas y cambian al mes siguiente
  const conFijas = idsDe((r) => r.quien === "parejas" && !!r.parejas);
  const rondaDe = (l: { regla?: string; sitios?: SitioGrupo[] }[]) => l.filter((s) => s.regla && !conFijas.has(s.regla) && s.sitios?.length).map((s) => s.sitios!.map(gruposSitio)).find((p) => numRonda(p, nG) >= 0);
  const meses = [...new Set(antes.map((s) => s.f.slice(0, 7)))].map((k) => rondaDe(antes.filter((s) => s.f.startsWith(k)))).filter((p) => !!p);
  for (const r of reglas.filter((x) => x.quien === "parejas")) {
    const tocan = r.parejas ? completarParejas(r.parejas, nG) : rondaDe(plan) || parejasSiguientes(nG, meses);
    for (const p of plan) if (p.regla === r.id && !p.sitios) p.sitios = sitiosDe(tocan, salida.lugaresGrupo, salida.lugar);
  }
  return { plan, sinSitio };
}
export type SemanaSalida = { regla: ReglaSalida | null; plan?: PlanSalida };
/**
 * 1.0.161: el mes a la vista: quién sale el primer sábado, el segundo… (cinco), con lo que daría ese mes si no hubiera nada puesto.
 * Con las reglas de antes («dos veces al mes»), las semanas que Atril elige ese mes.
 */
export function semanasDe(P: Predicacion, cfg: Record<string, unknown>, salida: TurnoSalidaCongregacion, a: number, m: number): SemanaSalida[] {
  const reglas = salida.reglas || [], { [claveMes(a, m)]: _, ...meses } = P.meses;
  const { plan } = planGrupos({ ...P, meses }, { ...cfg, eventos: [] }, salida, a, m), fijas = porSemanas(reglas);
  return Array.from({ length: 5 }, (_x, i) => {
    const p = plan[i], regla = fijas ? reglas.find((r) => r.cuando === i + 1) : p ? reglas.find((r) => r.id === p.regla) : reglas.find((r) => r.cuando === "resto");
    return { regla: regla || null, plan: p };
  });
}
/** Deja escrita una regla para cada semana del mes. La que se repite conserva su nombre solo la primera vez. */
export function fijarSemanas(salida: TurnoSalidaCongregacion, semanas: (ReglaSalida | null)[]) {
  const usados = new Set<string>();
  salida.reglas = semanas.flatMap((r, i) => {
    if (!r) return [];
    const x = { ...structuredClone(r), id: usados.has(r.id) ? id() : r.id, veces: 1, cuando: i + 1 };
    usados.add(x.id);
    return [x];
  });
}
/** Las parejas que se van cambiando: las de ese mes y las del siguiente. Null si no hay. */
export function parejasDosMeses(P: Predicacion, cfg: Record<string, unknown>, salida: TurnoSalidaCongregacion, a: number, m: number, plan: PlanSalida[]): number[][][] | null {
  const auto = new Set((salida.reglas || []).filter((r) => r.quien === "parejas" && !r.parejas).map((r) => r.id));
  const de = (l: PlanSalida[]) => l.find((p) => p.regla && auto.has(p.regla) && p.sitios)?.sitios?.map(gruposSitio);
  const este = de(plan);
  if (!este) return null;
  const km = claveMes(a, m), puestas = plan.filter((p) => p.grupos).map((p) => ({ ...p, id: p.f, turno: salida.id, tipo: "salida_congregacion", ini: salida.hora }) as unknown as SalidaCampo);
  const [a2, m2] = m === 12 ? [a + 1, 1] : [a, m + 1], { [claveMes(a2, m2)]: _, ...meses } = P.meses;
  const luego = de(planGrupos({ ...P, meses: { ...meses, [km]: { festivos: [], salidas: puestas } } }, { ...cfg, eventos: [] }, salida, a2, m2).plan);
  return luego ? [este, luego] : [este];
}
/** 1.0.152: las de una salida semanal que ya están puestas en los meses, desde ese día. */
export const puestasDesde = (P: Predicacion, salida: string, desde: string): SalidaCampo[] => Object.values(P.meses)
  .flatMap((mes) => (mes.salidas || []).filter((s) => s.tipo === "salida_congregacion" && s.turno === salida && s.f >= desde));
/** Las quita de los meses y las devuelve, para poder deshacerlo. Los carritos de esos días se quedan. */
export function quitarPuestas(P: Predicacion, salida: string, desde: string): SalidaCampo[] {
  const fuera = puestasDesde(P, salida, desde);
  for (const mes of Object.values(P.meses)) if (mes.salidas) mes.salidas = mes.salidas.filter((s) => !fuera.includes(s));
  return fuera;
}
export function devolverPuestas(P: Predicacion, puestas: SalidaCampo[]) {
  for (const s of puestas) {
    const [a, m] = s.f.split("-").map(Number), mes = mesDe(P, a, m);
    if (!mes.salidas.some((x) => x.id === s.id)) mes.salidas.push(s);
    mes.salidas.sort(ordenSalidas);
  }
}
/** El lugar de un sitio del plan; si está por decidir y ese día ya se puso a mano, el que se puso. */
const conLugar = (x: SitioGrupo, s: SalidaCampo): SitioGrupo => {
  const y = x.lugar ? undefined : s.sitios?.find((z) => z.decidido && z.lugar && mismos(gruposSitio(z), gruposSitio(x)));
  return y ? { ...x, lugar: y.lugar, decidido: true } : x;
};
const lugaresDe = (l: SitioGrupo[] = []) => l.map((x) => [gruposSitio(x), x.lugar]);
/** Dónde se reúnen ese día según el plan. Si el lugar se cambió a mano, se queda. */
const zonaDe = (s: SalidaCampo, p: PlanSalida | undefined, deSiempre: string) =>
  p?.lugar === undefined || L.clave(s.zona) !== L.clave(s.zonaRegla || deSiempre) ? s.zona : p.lugar || deSiempre;
/** ¿El plan dice lo mismo que ya hay puesto ese día? */
export const igualPlan = (s: SalidaCampo, p: PlanSalida | undefined, salida?: TurnoSalidaCongregacion) =>
  (!salida || zonaDe(s, p, salida.lugar) === s.zona) && JSON.stringify([s.grupos, lugaresDe(s.sitios)]) === JSON.stringify([p?.grupos, lugaresDe(p?.sitios?.map((x) => conLugar(x, s)))]);
/** Apunta en las salidas del mes los grupos del plan. Con «cambiaEnc», donde cambian los grupos se vuelve a buscar encargado. */
export function ponerPlan(mes: MesCampo, salida: TurnoSalidaCongregacion, plan: PlanSalida[], { cambiaEnc = false } = {}) {
  for (const s of mes.salidas) {
    if (s.tipo !== "salida_congregacion" || s.turno !== salida.id) continue;
    const p = plan.find((x) => x.f === s.f);
    const zona = zonaDe(s, p, salida.lugar);
    if (zona !== s.zona) { s.zona = zona; if (p!.lugar) s.zonaRegla = zona; else delete s.zonaRegla; }
    if (igualPlan(s, p)) { if (p?.regla) s.regla = p.regla; continue; }
    if (p?.sitios || s.sitios || cambiaEnc) s.enc = "";
    if (p?.sitios) s.sitios = p.sitios.map((x) => ({ ...conLugar(x, s), enc: s.sitios?.find((y) => mismos(gruposSitio(y), gruposSitio(x)))?.enc || x.enc })); else delete s.sitios;
    if (p?.grupos) { s.grupos = [...p.grupos]; if (p.regla) s.regla = p.regla; else delete s.regla; }
    else { delete s.grupos; delete s.regla; }
  }
}

// ---------------------------------------------------------------- quién puede
const dentro = (h: Hermano) => h && h.nombre && !h.situacion && h.activo !== false && h.privilegio !== "estudiante";
/** Pueden dirigir la salida los hermanos varones. */
export function puedeEncargarse(h: Hermano) {
  return !!dentro(h) && h.sexo === "H";
}
export const disponibilidad = (h: Hermano): string[] => Array.isArray(h.ppoc) ? h.ppoc : [];
/** Conserva la configuración anterior hasta que se elijan días de dirección. */
export const diasEncargado = (h: Hermano, franjas: string[]): string[] => {
  if (Array.isArray(h.ppoc_dias_enc)) return h.ppoc_dias_enc;
  const antesPodia = h.ppoc_enc === true || (h.ppoc_enc !== false && ["anciano", "siervo"].includes(h.privilegio || ""));
  return antesPodia ? (disponibilidad(h).length ? disponibilidad(h) : franjas) : [];
};
export const quiereEncargarse = (h: Hermano, dia: number, ini: string): boolean => {
  if (!puedeEncargarse(h) || !quiere(h, dia, ini)) return false;
  const clave = claveTurno(dia, ini);
  return diasEncargado(h, [clave]).includes(clave);
};
/** Dirigir una salida de la congregación no exige participar en un carrito. */
export const quiereDirigirSalida = (h: Hermano, dia: number, hora: string): boolean =>
  puedeEncargarse(h) && diasEncargado(h, [claveTurno(dia, hora)]).includes(claveTurno(dia, hora));
/** ¿El carrito está donde se reúne la salida? Si no, en el mes se dicen los dos sitios. */
export const mismoLugar = (carrito: SalidaCampo, salida: SalidaCampo | undefined): boolean =>
  !!salida && !!salida.zona && !!carrito.zona && L.clave(salida.zona) === L.clave(carrito.zona);
/** La salida unida a este carrito. Desde la 1.0.139 (otroLugar) puede reunirse en otro sitio; lo preparado antes sigue como estaba. */
export const salidaVinculada = (mes: MesCampo, carrito: SalidaCampo): SalidaCampo | undefined => {
  if (!carrito.salidaCongregacion) return undefined;
  return mes.salidas.find((s) => s.tipo === "salida_congregacion" && s.turno === carrito.salidaCongregacion &&
    s.f === carrito.f && (carrito.otroLugar || mismoLugar(carrito, s)));
};
/** 1.0.139: los lugares de salida (cfg.ppoc_lugares, aparte de cfg.ppoc para que un Atril anterior no los borre al guardar).
 *  Mientras no se haya tocado la lista, son los que ya usan las salidas. */
export function lugaresSalida(guardados: unknown, P: Predicacion): string[] {
  const l: string[] = [];
  for (const x of Array.isArray(guardados) ? guardados : P.salidasCongregacion.map((s) => s.lugar)) {
    const v = String(x || "").trim();
    if (v && !l.some((y) => L.clave(y) === L.clave(v))) l.push(v);
  }
  return l;
}
/** Quiere salir ese día (y a esa hora) a los carritos. */
export const quiere = (h: Hermano, dia: number, ini: string): boolean => !!dentro(h) && disponibilidad(h).includes(claveTurno(dia, ini));
const fuera = (h: Hermano, f: string) => L.fueraEntre(h, f);
const lunes = (f: string) => L.masDias(f, -L.diaSemana(f));

// ---------------------------------------------------------------- 1.0.138 turnos de dos
const conSexo = (h: Hermano | undefined) => !!h && (h.sexo === "H" || h.sexo === "M");
/** En un turno de dos, un hermano y una hermana solo si son matrimonio. Si falta el dato en una ficha, no se adivina. */
export const puedenIrLosDos = (lista: Hermano[], a: Hermano | undefined, b: Hermano | undefined) =>
  !conSexo(a) || !conSexo(b) || a!.sexo === b!.sexo || L.conyuge(lista, a) === b;
const esDeDos = (s: SalidaCampo) => !s.grupo && s.tipo !== "salida_congregacion" && Number(s.plazas) === 2;
const fichaDe = (lista: Hermano[], n: string) => lista.find((h) => L.clave(h.nombre) === L.clave(n));

// ---------------------------------------------------------------- 1.0.151 preferencias
// h.ppoc_con = nombre de la persona con quien le gustaría salir. Va en la ficha, no en cfg.ppoc, para que un Atril anterior no lo borre.
/** Con quién le gustaría salir, si esa persona sigue en la lista. */
export function gustaCon(lista: Hermano[], h: Hermano | null | undefined): Hermano | null {
  if (!h?.ppoc_con) return null;
  const c = fichaDe(lista, h.ppoc_con);
  return c && c !== h ? c : null;
}
/** Por qué no se podrá cumplir (del todo) una preferencia: no coinciden ningún día, o en los turnos de dos no pueden ir juntos. */
export function pegaPreferencia(P: Predicacion, lista: Hermano[], h: Hermano): "" | "dias" | "mixto" {
  const c = gustaCon(lista, h);
  if (!c) return "";
  const comunes = P.turnos.filter((tu) => !tu.grupo && quiere(h, Number(tu.dia), tu.ini) && quiere(c, Number(tu.dia), tu.ini));
  if (!comunes.length) return "dias";
  return comunes.some((tu) => Number(tu.plazas) === 2) && !puedenIrLosDos(lista, h, c) ? "mixto" : "";
}
/** Si alguien cambia de nombre, quienes lo prefieren lo siguen prefiriendo. */
export function renombrarPreferencias(lista: Hermano[], viejo: string, nuevo: string) {
  for (const h of lista) {
    if (!h.ppoc_con || L.clave(h.ppoc_con) !== L.clave(viejo)) continue;
    if (L.clave(h.nombre) === L.clave(nuevo)) delete h.ppoc_con; else h.ppoc_con = nuevo;
  }
}

// ---------------------------------------------------------------- reparto
/**
 * Pone las salidas del mes según los turnos y reparte encargados y hermanos.
 * soloHuecos: deja lo que ya hay y solo rellena lo vacío. Si no, vuelve a hacer el mes desde «desde».
 * Reglas: nadie dos veces el mismo día ni la misma semana (si se puede); en el mes, nadie repite hasta que
 * hayan salido todos los que quieren ese turno; primero quien lleva más tiempo sin salir.
 * 1.0.138: los matrimonios salen juntos si pueden los dos, y en un turno de dos plazas un hermano y una hermana
 * solo van juntos si son matrimonio.
 * 1.0.151: antes que los matrimonios van las preferencias de cada uno (con quién le gustaría salir), con esa misma regla.
 * 1.0.160: si los dos de un matrimonio pueden ese día, van los dos o ninguno (salvo en un turno de una plaza), aunque uno dirija la salida.
 * Quien fue al carrito la semana anterior deja paso a los demás, y a igualdad en el mes va antes quien fue menos el mes anterior.
 */
export function repartirMes(P0: Predicacion, hermanos: Hermano[], cfg: Record<string, unknown>, a: number, m: number, { soloHuecos = true, desde = "" } = {}) {
  const P = normalizar(P0);
  const mes = mesDe(P, a, m);
  const dias = diasDelMes(a, m);
  const fest = new Set(mes.festivos), ex = extras(cfg);
  // 1) las salidas según los turnos (las que falten)
  if (!soloHuecos) mes.salidas = mes.salidas.filter((s) => desde && s.f < desde);
  for (const f of dias) {
    if (fest.has(f) || (desde && f < desde)) continue;
    if (ex.especiales && diaAsamblea(cfg, f)) continue;     // 1.0.155: ni salidas ni carritos
    for (const tu of P.salidasCongregacion.filter((x) => Number(x.dia) === L.diaSemana(f) && x.hora && x.lugar?.trim())) {
      if (mes.salidas.some((s) => s.f === f && s.turno === tu.id && s.tipo === "salida_congregacion")) continue;
      if (soloHuecos && mes.quitadas && mes.quitadas.includes(`${f}|${tu.id}`)) continue;
      mes.salidas.push({ id: id(), turno: tu.id, tipo: "salida_congregacion", f, ini: tu.hora, fin: "", zona: tu.lugar, plazas: 0, grupo: false, enc: "", hs: [] });
    }
    for (const tu of P.turnos.filter((x) => Number(x.dia) === L.diaSemana(f))) {
      if (mes.salidas.some((s) => s.f === f && s.turno === tu.id && s.tipo !== "salida_congregacion")) continue;
      if (soloHuecos && mes.quitadas && mes.quitadas.includes(`${f}|${tu.id}`)) continue;
      mes.salidas.push({ id: id(), turno: tu.id, f, ini: tu.ini, fin: tu.fin, zona: tu.zona || "", plazas: Number(tu.plazas) || 0, grupo: !!tu.grupo, reunionEnZona: !!tu.reunionEnZona, salidaCongregacion: tu.salidaCongregacion, ...(tu.salidaCongregacion ? { otroLugar: true } : {}), enc: "", hs: [] });
    }
  }
  mes.salidas.sort(ordenSalidas);
  for (const x of P.salidasCongregacion) if (x.reglas?.length || ex.especiales) ponerPlan(mes, x, planGrupos(P, cfg, x, a, m).plan);
  // 2) lo que cada uno ya lleva (este mes y los anteriores) para repartir por igual
  const usos: Record<string, { n: number; ult: string; nEnc: number; ultEnc: string; dias: Set<string>; semanas: Set<string>; carro: Set<string>; nAnt: number }> = {};   // clave → {n: en el mes, ult: última fecha, nEnc, ultEnc, carro: semanas que fue a un carrito, nAnt: carritos del mes anterior}
  const u = (n: string) => (usos[L.clave(n)] ||= { n: 0, ult: "", nEnc: 0, ultEnc: "", dias: new Set(), semanas: new Set(), carro: new Set(), nAnt: 0 });
  const mesAntes = claveMes(m === 1 ? a - 1 : a, m === 1 ? 12 : m - 1);
  for (const [k, ms] of Object.entries(P.meses)) {
    for (const s of ms.salidas || []) {
      const esteMes = k === claveMes(a, m);
      if (esteMes && desde && s.f >= desde && !soloHuecos) continue;
      const apunta = (nombre: string, enc: boolean) => {
        if (!nombre) return;
        const x = u(nombre);
        if (enc) { if (esteMes) x.nEnc++; if (s.f > x.ultEnc) x.ultEnc = s.f; }
        else { if (esteMes) x.n++; if (s.f > x.ult) x.ult = s.f; }
        x.dias.add(s.f); x.semanas.add(lunes(s.f));
      };
      if (s.sitios?.length) for (const n of dirigen(s)) apunta(n, true);
      else apunta(s.enc, !!s.grupo || !!s.reunionEnZona || s.tipo === "salida_congregacion");
      for (const n of s.hs || []) apunta(n, false);
      if (s.tipo !== "salida_congregacion" && !s.grupo) for (const c of new Set([s.enc, ...(s.hs || [])].filter(Boolean).map(L.clave))) {
        const x = u(c); x.carro.add(lunes(s.f)); if (k === mesAntes) x.nAnt++;
      }
    }
  }
  const hs = hermanos.filter(dentro);
  // 3) los sábados (o turnos «de grupo»): el responsable del grupo al que le toca, por turnos
  const G = grupos(cfg);
  const turnoGrupo = ultimoGrupo(P, a, m);
  let sig = turnoGrupo.siguiente, k = turnoGrupo.k;
  for (const s of mes.salidas) {
    if (!s.grupo || (desde && s.f < desde)) continue;
    if (!s.n_grupo && G.n) { s.n_grupo = sig; sig = sig % G.n + 1; }
    else if (s.n_grupo) sig = s.n_grupo % (G.n || 1) + 1;
    if (!s.enc && s.n_grupo) {
      s.enc = responsable(cfg, hermanos, s.n_grupo);
      if (s.enc && P.salidasCongregacion.length) { const x = u(s.enc); x.nEnc++; x.ultEnc = s.f; x.dias.add(s.f); x.semanas.add(lunes(s.f)); }
    }
    if (P.juntos && G.n >= 2 && !s.juntos) s.juntos = parejasGrupos(G.n, k);
    k++;
  }
  // 4) encargados y hermanos de los carritos
  /** ¿Fue a un carrito la semana anterior? */
  const semanaAntes = (h: Hermano, f: string) => u(h.nombre).carro.has(L.masDias(lunes(f), -7)) ? 1 : 0;
  const elegir = (cands: Hermano[], f: string, enc: boolean, compartido: (h: Hermano) => boolean = () => false, carrito = false) => cands
    .filter((h) => !fuera(h, f) && (!u(h.nombre).dias.has(f) || compartido(h)))
    .map((h) => ({ h, x: u(h.nombre) }))
    .sort((p, q) => {
      const sp = p.x.semanas.has(lunes(f)) ? 1 : 0, sq = q.x.semanas.has(lunes(f)) ? 1 : 0;
      if (sp !== sq) return sp - sq;
      if (carrito && semanaAntes(p.h, f) !== semanaAntes(q.h, f)) return semanaAntes(p.h, f) - semanaAntes(q.h, f);
      const np = enc ? p.x.nEnc : p.x.n, nq = enc ? q.x.nEnc : q.x.n;
      if (np !== nq) return np - nq;
      const up = enc ? p.x.ultEnc : p.x.ult, uq = enc ? q.x.ultEnc : q.x.ult;
      if (up !== uq) return up < uq ? -1 : 1;
      return p.h.nombre.localeCompare(q.h.nombre);
    }).map((p) => p.h);
  // 1.0.141: quien dirige la salida de la congregación puede estar además en un carrito ese día (unidos o no)
  const eseDia = (h: Hermano, f: string) => mes.salidas.filter((s) => s.f === f && [...dirigen(s), ...(s.hs || [])].some((n) => L.clave(n || "") === L.clave(h.nombre)));
  const soloDirige = (f: string) => (h: Hermano) => eseDia(h, f).every((s) => s.tipo === "salida_congregacion");
  const soloCarrito = (f: string) => (h: Hermano) => eseDia(h, f).every((s) => s.tipo !== "salida_congregacion");
  /** ¿Ha salido ya esa semana? 1.0.154: a quien dirige la salida ese mismo día, solo le cuentan los carritos; si no, dirigir lo separaba de su pareja. */
  const yaSalio = (h: Hermano, f: string) => {
    if (!u(h.nombre).semanas.has(lunes(f))) return false;
    const k = L.clave(h.nombre);
    if (!mes.salidas.some((s) => s.f === f && s.tipo === "salida_congregacion" && dirigen(s).some((n) => L.clave(n) === k))) return true;
    return Object.values(P.meses).some((ms) => (ms.salidas || []).some((s) => s.tipo !== "salida_congregacion" && lunes(s.f) === lunes(f) && [...dirigen(s), ...(s.hs || [])].some((n) => L.clave(n || "") === k)));
  };
  const casado = (h: Hermano) => L.vanJuntos(hermanos, h);
  /** Quién va con quién ese día: primero quienes se prefieren los dos, luego quien prefiere a alguien sin otra pareja, los matrimonios y el resto. En los turnos de más de dos caben todos: primero los matrimonios. */
  const parejas = (cands: Hermano[], s: SalidaCampo): Map<Hermano, Hermano> => {
    const r = new Map<Hermano, Hermano>();
    const sem = (h: Hermano) => yaSalio(h, s.f);
    // juntos, salvo que uno haya salido ya esa semana o lleve dos salidas más que el otro (eso, a los matrimonios no los separa)
    const vale = (x: Hermano, y: Hermano | null): y is Hermano => !!y && cands.includes(y) &&
      (casado(x) === y || (sem(x) === sem(y) && Math.abs(u(x.nombre).n - u(y.nombre).n) < 2 && (!esDeDos(s) || puedenIrLosDos(hermanos, x, y))));
    const unir = (x: Hermano, y: Hermano | null) => { if (vale(x, y) && !r.has(x) && !r.has(y)) { r.set(x, y); r.set(y, x); } };
    const gusta = (h: Hermano) => gustaCon(hermanos, h);
    if (Number(s.plazas) > 2) for (const h of cands) unir(h, casado(h));
    for (const h of cands) { const g = gusta(h); if (g && gusta(g) === h) unir(h, g); }
    for (const h of cands) { const g = gusta(h); if (g && !vale(g, gusta(g)) && !vale(g, casado(g))) unir(h, g); }
    for (const h of cands) unir(h, casado(h));
    for (const h of cands) unir(h, gusta(h));
    return r;
  };
  type Turno1 = { hs: Hermano[]; n: number };
  const esMatrimonio = (x: Turno1) => x.hs.length === 2 && casado(x.hs[0]) === x.hs[1];
  /** Quién va ahora, de uno en uno o la pareja entera, en el orden que les toca. */
  const porTurnos = (cands: Hermano[], s: SalidaCampo): Turno1[] => {
    const f = s.f, van = parejas(cands, s);
    const vistos = new Set<Hermano>(), r: Array<Turno1 & { sem: number; ant: number; nAnt: number; ult: string }> = [];
    for (const h of cands) {
      if (vistos.has(h)) continue;
      const x = u(h.nombre), c = van.get(h);
      // al matrimonio solo le cuentan los carritos: que uno dirija la salida no los deja atrás
      const sem = (c && casado(h) === c ? x.carro.has(lunes(f)) || u(c.nombre).carro.has(lunes(f)) : c ? yaSalio(h, f) : x.semanas.has(lunes(f))) ? 1 : 0;
      if (c) {
        const y = u(c.nombre);
        vistos.add(c); r.push({ hs: [h, c], n: (x.n + y.n) / 2, sem, ant: Math.max(semanaAntes(h, f), semanaAntes(c, f)), nAnt: (x.nAnt + y.nAnt) / 2, ult: x.ult > y.ult ? x.ult : y.ult });
      } else r.push({ hs: [h], n: x.n, sem, ant: semanaAntes(h, f), nAnt: x.nAnt, ult: x.ult });
      vistos.add(h);
    }
    return r.sort((p, q) => p.sem - q.sem || p.ant - q.ant || p.n - q.n || p.nAnt - q.nAnt || (p.ult < q.ult ? -1 : p.ult > q.ult ? 1 : p.hs[0].nombre.localeCompare(q.hs[0].nombre)));
  };
  /** Los siguientes para un turno con «libres» plazas. Quienes se prefieren solo se separan si no hay nadie más que lleve las mismas salidas o menos; un matrimonio, solo si el turno es de una plaza. */
  const siguientes = (cands: Hermano[], s: SalidaCampo, libres: number, cabe: (h: Hermano) => boolean): Hermano[] => {
    const l = porTurnos(cands, s);
    const uno = (vale: (h: Hermano) => boolean): Turno1 | null => {
      const solo = l.find((x) => x.hs.length === 1 && vale(x.hs[0]));
      const partido = l.filter((x) => x.hs.length === 2 && (Number(s.plazas) === 1 || !esMatrimonio(x))).flatMap((x) => x.hs).filter(vale).map((h) => ({ hs: [h], n: u(h.nombre).n })).sort((p, q) => p.n - q.n)[0];
      return solo && partido ? (partido.n < solo.n ? partido : solo) : solo || partido || null;
    };
    if (libres === 1) return uno(cabe)?.hs || [];
    if (!esDeDos(s)) {
      // el primero al que le toque, sin dejar después una plaza suelta donde solo cabría medio matrimonio
      const llena = (y: Turno1[], sitio: number) => {
        const dos = y.filter(esMatrimonio).length, sueltos = y.filter((x) => !esMatrimonio(x)).reduce((n, x) => n + x.hs.length, 0);
        return Math.max(...Array.from({ length: Math.min(dos, Math.floor(sitio / 2)) + 1 }, (_, i) => 2 * i + Math.min(sueltos, sitio - 2 * i)));
      };
      const tope = llena(l, libres);
      return l.find((x) => x.hs.length + llena(l.filter((y) => y !== x), libres - x.hs.length) >= tope)?.hs || [];
    }
    // turno de dos, vacío: la pareja a la que le toque, o dos que puedan ir juntos
    let espera: Turno1 | null = null;
    for (const x of l) {
      if (espera && espera.n < x.n) return espera.hs;
      if (x.hs.length === 2) return x.hs;
      const [h] = x.hs;
      const otro = l.find((y) => y !== x && y.hs.length === 1 && puedenIrLosDos(hermanos, h, y.hs[0]));
      if (otro) return espera ? espera.hs : [h, otro.hs[0]];
      const partido = uno((y) => y !== h && puedenIrLosDos(hermanos, h, y));
      if (partido && !espera) espera = { hs: [h, partido.hs[0]], n: x.n };
    }
    return espera ? espera.hs : l[0]?.hs.slice(0, 1) || [];
  };
  // Las salidas se asignan primero, incluso cuando ese día no hay carrito.
  for (const s of mes.salidas) {
    if (s.tipo !== "salida_congregacion" || !faltaEncargado(s) || (desde && s.f < desde)) continue;
    // 1.0.149: los responsables de unos grupos que ese día pueden (no están fuera ni tienen otra salida)
    const responsables = (gs: number[]) => elegir(hs.filter((x) => x.sexo === "H" && gs.some((g) => L.clave(responsable(cfg, hermanos, g)) === L.clave(x.nombre))), s.f, true, soloCarrito(s.f));
    if (s.sitios?.length) {
      for (const x of s.sitios) if (!x.enc) {
        const r = responsables(gruposSitio(x))[0];
        if (r) { x.enc = r.nombre; const y = u(r.nombre); y.nEnc++; y.ultEnc = s.f; y.dias.add(s.f); y.semanas.add(lunes(s.f)); }
      }
      continue;
    }
    const h = (ex.encGrupo && s.grupos?.length ? responsables(s.grupos)[0] : null) || elegir(hs.filter((x) => quiereDirigirSalida(x, L.diaSemana(s.f), s.ini)), s.f, true, soloCarrito(s.f))[0];
    if (h) { s.enc = h.nombre; const x = u(h.nombre); x.nEnc++; x.ultEnc = s.f; x.dias.add(s.f); x.semanas.add(lunes(s.f)); }
  }
  for (const s of mes.salidas) {
    if (desde && s.f < desde) continue;
    if (s.tipo === "salida_congregacion") continue;
    const dia = L.diaSemana(s.f);
    const salida = salidaVinculada(mes, s);
    const deDos = esDeDos(s);
    const presentes = () => [...new Set([s.enc, ...(s.hs || [])].filter(Boolean))].map((n) => fichaDe(hermanos, n));
    const cabe = (h: Hermano) => !deDos || presentes().every((p) => p === h || puedenIrLosDos(hermanos, p, h));
    const aMano = presentes();
    const libres = () => (Number(s.plazas) || 0) - participantes(s);
    const pueden = () => elegir(hs.filter((x) => quiere(x, dia, s.ini) && !presentes().includes(x)), s.f, false, soloDirige(s.f));
    /** ¿Se quedaría fuera su cónyuge, que también puede, por falta de sitio? */
    const dejaSolo = (h: Hermano) => { const c = casado(h); return !!c && Number(s.plazas) > 1 && libres() < 2 && pueden().includes(c); };
    if (!s.grupo && salida?.enc && participantes(s) < (Number(s.plazas) || 0) && ![s.enc, ...(s.hs || [])].some((n) => L.clave(n || "") === L.clave(salida.enc))) {
      const h = hs.find((x) => L.clave(x.nombre) === L.clave(salida.enc));
      const ocupado = mes.salidas.some((otra) => otra !== s && otra !== salida && otra.f === s.f && [otra.enc, ...(otra.hs || [])].some((n) => L.clave(n || "") === L.clave(salida.enc)));
      if (h && !ocupado && quiere(h, dia, s.ini) && !fuera(h, s.f) && cabe(h) && !dejaSolo(h)) {
        (s.hs ||= []).push(h.nombre); const x = u(h.nombre); x.n++; if (s.f > x.ult) x.ult = s.f; x.carro.add(lunes(s.f));
      }
    }
    if (!s.grupo && !salida && s.reunionEnZona && !s.enc) {
      const dirigen = elegir(hs.filter((x) => quiereEncargarse(x, dia, s.ini) && cabe(x)), s.f, true, undefined, true);
      // en un turno de dos, mejor quien tenga con quién ir: su cónyuge o alguien que no deje solo al suyo
      const acompanado = (x: Hermano) => { const l = pueden(), c = casado(x); return !!c && l.includes(c) || l.some((y) => { const cy = casado(y); return y !== x && puedenIrLosDos(hermanos, x, y) && !(cy && l.includes(cy)); }); };
      const h = (deDos && !aMano.length ? dirigen.find(acompanado) : null) || dirigen[0];
      if (h) { s.enc = h.nombre; const x = u(h.nombre); x.nEnc++; x.ultEnc = s.f; x.dias.add(s.f); x.semanas.add(lunes(s.f)); x.carro.add(lunes(s.f)); }
    }
    if (s.grupo) continue;
    s.hs = (s.hs || []).filter(Boolean);
    const poner = (...nuevos: Hermano[]) => {
      for (const h of nuevos) { s.hs.push(h.nombre); const x = u(h.nombre); x.n++; if (s.f > x.ult) x.ult = s.f; x.dias.add(s.f); x.semanas.add(lunes(s.f)); x.carro.add(lunes(s.f)); }
    };
    // con cada uno que se pone, a mano o no: con quien prefiere ir, su cónyuge y quien lo prefiere a él
    const vistos = new Set<Hermano>();
    const acompanar = () => {
      for (let p; (p = presentes().find((x) => x && !vistos.has(x)));) {
        vistos.add(p);
        const g = gustaCon(hermanos, p), c = casado(p), aEl = pueden().filter((x) => gustaCon(hermanos, x) === p);
        // en un turno de más de dos caben los dos: primero el cónyuge
        for (const x of Number(s.plazas) > 2 ? [c, g, ...aEl] : [g, c, ...aEl]) {
          if (!x || libres() < 1 || !pueden().includes(x) || !cabe(x)) continue;
          if (x === c || (aMano.includes(p) && x === g) || (!dejaSolo(x) && u(x.nombre).n - u(p.nombre).n < 2 && !yaSalio(x, s.f))) poner(x);
        }
      }
    };
    acompanar();
    while (libres() > 0) {
      const elegidos = siguientes(pueden(), s, libres(), cabe);
      if (!elegidos.length) break;
      poner(...elegidos);
      acompanar();
    }
  }
  return P;
}
/** El grupo al que le toca el primer turno «de grupo» del mes, siguiendo al último que se puso antes. */
export function ultimoGrupo(P: Predicacion, a: number, m: number) {
  const antes = Object.keys(P.meses).filter((k) => k < claveMes(a, m)).sort();
  let ult = 0, k = 0;
  for (const km of antes) for (const s of (P.meses[km].salidas || []).filter((x) => x.grupo)) { if (s.n_grupo) ult = s.n_grupo; k++; }
  return { siguiente: ult + 1, k };
}
/** Un turno de dos con una sola persona: ¿había quien pudiera, pero no con ella? */
function motivoHueco(s: SalidaCampo, mes: MesCampo, hermanos: Hermano[]): { motivo?: "H" | "M" } {
  if (!esDeDos(s) || participantes(s) !== 1) return {};
  const p = fichaDe(hermanos, s.enc || s.hs.find(Boolean) || "");
  if (!conSexo(p)) return {};
  const ese = new Set(mes.salidas.filter((x) => x.f === s.f && x.tipo !== "salida_congregacion").flatMap((x) => [x.enc, ...(x.hs || [])]).filter(Boolean).map(L.clave));
  const podian = hermanos.filter((h) => quiere(h, L.diaSemana(s.f), s.ini) && !fuera(h, s.f) && !ese.has(L.clave(h.nombre)));
  return podian.length && podian.every((h) => !puedenIrLosDos(hermanos, p, h)) ? { motivo: p!.sexo } : {};
}
/** Avisos: alguien que sale dos veces el mismo día o la misma semana, o salidas sin encargado. */
export function avisos(P: Predicacion, a: number, m: number, hermanos: Hermano[] = []): AvisoCampo[] {
  const mes = mesDe(normalizar(P), a, m);
  const r: AvisoCampo[] = [];
  const vistos: Record<string, SalidaCampo[]> = {};
  // 1.0.160: dirigir la salida un día e ir al carrito otro con su cónyuge es lo esperado, no un choque
  const dirigeYVaConSuConyuge = (quien: string, x: SalidaCampo, y: SalidaCampo) => {
    if ((x.tipo === "salida_congregacion") === (y.tipo === "salida_congregacion")) return false;
    const c = L.vanJuntos(hermanos, hermanos.find((h) => L.clave(h.nombre) === quien)), carro = x.tipo === "salida_congregacion" ? y : x;
    return !!c && [carro.enc, ...(carro.hs || [])].some((n) => L.clave(n || "") === L.clave(c.nombre));
  };
  for (const s of mes.salidas) {
    if (faltaEncargado(s) && (s.tipo === "salida_congregacion" || (!s.grupo && s.reunionEnZona && !salidaVinculada(mes, s)))) r.push({ f: s.f, tipo: "sin_enc", s });
    if (!s.grupo && (s.plazas || 0) > participantes(s)) r.push({ f: s.f, tipo: "faltan", s, n: s.plazas - participantes(s), ...motivoHueco(s, mes, hermanos) });
    if (esDeDos(s) && hermanos.length) {
      const van = [...new Set([s.enc, ...(s.hs || [])].filter(Boolean))].map((n) => fichaDe(hermanos, n)).filter((h) => !!h);
      for (const h of van) if (!conSexo(h) && !r.some((x) => x.tipo === "sin_sexo" && x.nombre === h.nombre)) r.push({ f: s.f, tipo: "sin_sexo", s, nombre: h.nombre });
      if (van.length === 2 && !puedenIrLosDos(hermanos, van[0], van[1])) r.push({ f: s.f, tipo: "mixto", s, nombre: `${van[0].nombre} · ${van[1].nombre}` });
    }
    for (const n of [...dirigen(s), ...(s.hs || [])].filter(Boolean)) {
      const kk = L.clave(n);
      for (const anterior of vistos[kk] || []) {
        // dirigir la salida e ir al carrito el mismo día no es un choque
        if (anterior.f === s.f && (anterior.tipo === "salida_congregacion") !== (s.tipo === "salida_congregacion")) continue;
        if (anterior.f === s.f) r.push({ f: s.f, tipo: "mismo_dia", nombre: n });
        else if (dirigeYVaConSuConyuge(kk, anterior, s)) continue;
        else if (lunes(anterior.f) === lunes(s.f) && !s.grupo) r.push({ f: s.f, tipo: "misma_semana", nombre: n });
      }
      (vistos[kk] ||= []).push(s);
    }
  }
  return r;
}
/** Cuántas veces ha salido cada uno en el mes (para la lista). */
export function cuentas(P: Predicacion, a: number, m: number) {
  const mes = mesDe(normalizar(P), a, m);
  const c: Record<string, { enc: number; hs: number }> = {};
  for (const s of mes.salidas) {
    const vinculada = salidaVinculada(mes, s);
    if (s.enc && !s.sitios?.length && !(vinculada && L.clave(vinculada.enc || "") === L.clave(s.enc))) (c[L.clave(s.enc)] ||= { enc: 0, hs: 0 })[s.grupo || s.reunionEnZona || s.tipo === "salida_congregacion" ? "enc" : "hs"]++;
    if (s.sitios?.length) for (const n of dirigen(s)) (c[L.clave(n)] ||= { enc: 0, hs: 0 }).enc++;
    for (const n of s.hs || []) if (n && !(vinculada && L.clave(vinculada.enc || "") === L.clave(n))) (c[L.clave(n)] ||= { enc: 0, hs: 0 }).hs++;
  }
  return c;
}

/** Cuenta por separado los turnos de carrito y las salidas de la congregación. */
export function cuentasPorTipo(P: Predicacion, a: number, m: number) {
  const c: Record<string, { turnos: number; salidas: number }> = {};
  for (const s of mesDe(P, a, m).salidas) {
    const tipo = s.tipo === "salida_congregacion" ? "salidas" : "turnos";
    const nombres = new Set([...dirigen(s), ...(s.hs || [])].filter(Boolean).map(L.clave));
    for (const n of nombres) (c[n] ||= { turnos: 0, salidas: 0 })[tipo]++;
  }
  return c;
}

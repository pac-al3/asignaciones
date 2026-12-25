import type { Hermanos } from "../../tipos/dominio.js";
// 1.0.90 Discursos: leer bosquejos y listas de oradores (sin DOM, para poder probarlo en Node)
// y decidir qué bosquejo conviene a cada orador (el que hace más tiempo que no se da).
// Datos (en cfg.discursos, se comparten En línea):
//   lista:    [{ n, t }]                          número y título de cada bosquejo
//   oradores: [{ id, nombre, cong, nums: [n] }]   quién tiene preparado cada bosquejo
//   congs:    [{ id, nombre, idioma, lugar, pais }]   las congregaciones de alrededor (1.0.189); la propia no está
//   dados:    [{ id, f, n, o }]                   fecha (AAAA-MM-DD), bosquejo y orador (dados y programados)
//   salidas:  [{ id, f, o, cong, n }]             1.0.196: los de la propia que van a otra congregación (n: 0 si no se sabe)
//   invitacion: { es, va }                        1.0.196: el mensaje para invitar, si la congregación ha cambiado el de Atril
import { clave, deMes, DIAS, DIAS_VA, diasEntre, diaSemana, hoyIso, MESES, nombreCorto, partes } from "../comun/logica.js";
import { filaCabecera, rolCab, limpiarNombre, pareceNombre } from "../comun/tablas.js";

export const MESES_AVISO = 12;          // si se dio hace menos de un año, se avisa
export interface CongDisc { id: string; nombre: string; idioma: string; lugar: string; pais: string;
  /** 1.0.190, de JW Hub: dirección y código postal del salón, horario y punto en el mapa (aprox: solo la población). */
  dir?: string; cp?: string; horario?: string; lat?: number; lon?: number; aprox?: boolean }
export interface Orador { id: string; nombre: string; cong: string; nums: number[] }
export interface Dado { id: string; f: string; n: number; o: string }
export interface Salida { id: string; f: string; o: string; cong: string; n: number }
export interface DatosDiscursos { lista: Array<{ n: number; t: string }>; oradores: Orador[]; dados: Dado[]; congs: CongDisc[];
  /** 1.0.191: el salón de la propia (para el mapa), las de la lista que se han quitado y si la lista no es de su zona. */
  propia?: Partial<CongDisc>; ocultas?: string[]; sin_lista?: boolean; salidas?: Salida[]; invitacion?: Record<string, string> }
export const vacio = (): DatosDiscursos => ({ lista: [], oradores: [], dados: [], congs: [] });
export function normalizar(D: any) {
  const r: DatosDiscursos = { ...vacio(), ...(D || {}) };
  r.congs = (r.congs || []).filter((c) => c && c.nombre).map((c) => ({ ...c, idioma: c.idioma || "", lugar: c.lugar || "", pais: c.pais || "" }));
  r.lista = (r.lista || []).filter((x: any) => x && Number(x.n) > 0).map((x: any) => ({ n: Number(x.n), t: String(x.t || "") }));
  r.oradores = (r.oradores || []).filter((o: any) => o && o.nombre).map((o: any) => ({ cong: "", ...o, nums: [...new Set<number>((o.nums || []).map(Number).filter((n: number) => n > 0))].sort((a, b) => a - b) }));
  r.dados = (r.dados || []).filter((d: any) => d && d.f && Number(d.n) > 0);
  return r;
}
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const tituloDe = (D: any, n: any) => (D.lista.find((x: any) => x.n === Number(n)) || {}).t || "";
export const oradorDe = (D: any, nombre: any) => D.oradores.find((o: any) => clave(o.nombre) === clave(nombre)) || null;

/** Añade bosquejos a la lista (si el número ya está, cambia el título solo si se le pasa uno). Devuelve cuántos son nuevos. */
export function anadirBosquejos(D: any, nuevos: any) {
  let n = 0;
  for (const x of nuevos) {
    const k = Number(x.n);
    if (!(k > 0)) continue;
    const ya = D.lista.find((y: any) => y.n === k);
    if (ya) { if (x.t) ya.t = x.t; } else { D.lista.push({ n: k, t: x.t || "" }); n++; }
  }
  D.lista.sort((a: any, b: any) => a.n - b.n);
  return n;
}
/** Junta oradores (por nombre): suma sus bosquejos. Devuelve cuántos oradores son nuevos. */
export function anadirOradores(D: any, nuevos: any) {
  let n = 0;
  for (const x of nuevos) {
    let o = oradorDe(D, x.nombre);
    if (!o) { o = { id: nuevoId(), nombre: x.nombre.trim(), cong: x.cong || "", nums: [] }; D.oradores.push(o); n++; }
    if (x.cong && !o.cong) o.cong = x.cong;
    o.nums = [...new Set([...o.nums, ...(x.nums || []).map(Number)])].filter((k) => k > 0).sort((a, b) => a - b);
  }
  D.oradores.sort((a: any, b: any) => a.nombre.localeCompare(b.nombre));
  return n;
}
/** Añade fechas ya dadas sin repetir (misma fecha, bosquejo y orador). */
export function anadirDados(D: any, nuevos: any) {
  let n = 0;
  for (const x of nuevos) {
    if (D.dados.some((d: any) => d.f === x.f && d.n === Number(x.n) && clave(d.o) === clave(x.o))) continue;
    D.dados.push({ id: nuevoId(), f: x.f, n: Number(x.n), o: x.o || "" });
    n++;
  }
  return n;
}

// ---------------------------------------------------------------- 1.0.189 los oradores, por congregaciones
export const congDe = (D: DatosDiscursos, nombre: string) => D.congs.find((c) => clave(c.nombre) === clave(nombre)) || null;
/** Las otras congregaciones con sus oradores: las guardadas y las que solo salen en un orador. Primero, las del idioma pedido. */
export function congregaciones(D: DatosDiscursos, idioma = "") {
  const r = D.congs.map((c) => ({ ...c, oradores: [] as Orador[] }));
  for (const o of D.oradores) {
    if (!o.cong) continue;
    let c = r.find((x) => clave(x.nombre) === clave(o.cong));
    if (!c) { c = { id: "c-" + clave(o.cong), nombre: o.cong, idioma: "", lugar: "", pais: "", oradores: [] }; r.push(c); }
    c.oradores.push(o);
  }
  // sin idioma puesto cuenta como del idioma de aquí
  const otro = (c: CongDisc) => (idioma && c.idioma && c.idioma !== idioma ? 1 : 0);
  return r.sort((a, b) => otro(a) - otro(b) || a.nombre.localeCompare(b.nombre));
}
/** Pone al día la dirección y el horario; si se han mudado, hay que volver a buscar el punto. */
export function ponerSalon(ya: Partial<CongDisc>, c: Partial<CongDisc>) {
  if (c.dir && (c.dir !== ya.dir || c.cp !== ya.cp)) { ya.dir = c.dir; ya.cp = c.cp || ""; if (c.lugar) ya.lugar = c.lugar; delete ya.lat; delete ya.lon; delete ya.aprox; }
  if (c.horario) ya.horario = c.horario;
}
/** Añade una congregación, o completa la que ya está. Devuelve si es nueva. */
export function anadirCong(D: DatosDiscursos, c: Partial<CongDisc> & { nombre: string }) {
  const nombre = c.nombre.trim(), ya = congDe(D, nombre);
  if (!nombre) return false;
  if (D.ocultas) D.ocultas = D.ocultas.filter((k) => k !== clave(nombre));
  if (ya) {
    ponerSalon(ya, c);
    for (const k of ["idioma", "lugar", "pais"] as const) if (c[k] && !ya[k]) ya[k] = c[k]!;
    return false;
  }
  D.congs.push({ id: c.id || nuevoId(), nombre, idioma: c.idioma || "", lugar: c.lugar || "", pais: c.pais || "",
    ...(c.dir ? { dir: c.dir } : {}), ...(c.cp ? { cp: c.cp } : {}), ...(c.horario ? { horario: c.horario } : {}) });
  return true;
}
/** Cambia una congregación; si cambia de nombre, sus oradores van con ella. */
export function cambiarCong(D: DatosDiscursos, viejo: string, c: { nombre: string; idioma: string; lugar: string }) {
  let x = congDe(D, viejo);
  if (!x) { anadirCong(D, { nombre: viejo }); x = congDe(D, viejo)!; }
  if (c.lugar !== x.lugar) { delete x.lat; delete x.lon; delete x.aprox; }     // otro sitio: hay que volver a buscarlo
  Object.assign(x, c);
  for (const o of D.oradores) if (o.cong && clave(o.cong) === clave(viejo)) o.cong = c.nombre;
}
/** Quita una congregación y sus oradores (y ya no sale de la lista de Atril). Los discursos que dieron se quedan. */
export function quitarCong(D: DatosDiscursos, nombre: string) {
  D.ocultas = [...new Set([...(D.ocultas || []), clave(nombre)])];
  D.congs = D.congs.filter((c) => clave(c.nombre) !== clave(nombre));
  D.oradores = D.oradores.filter((o) => !o.cong || clave(o.cong) !== clave(nombre));
}
// ---------------------------------------------------------------- 1.0.196 discursos en otras congregaciones e invitaciones
/** Adónde va ese hermano a dar un discurso ese día (null si no sale). */
export const salidaDe = (D: Pick<DatosDiscursos, "salidas">, nombre: string, f: string) => (D.salidas || []).find((x) => x.f === f && !!nombre && clave(x.o) === clave(nombre)) || null;
/** Los huecos del mensaje de invitación, con su nombre en cada idioma (valen los de los dos en cualquier mensaje). */
export const HUECOS_INVITACION: Record<string, string[]> = { es: ["nombre", "congregación", "día", "hora", "lugar", "bosquejo"], va: ["nom", "congregació", "dia", "hora", "lloc", "esquema"] };
/** El mensaje de Atril. Cada congregación puede guardar el suyo (cfg.discursos.invitacion). */
export const INVITACION: Record<string, string> = {
  es: "Querido hermano [nombre]:\n\nNos gustaría invitarte a dar un discurso público en nuestra congregación, [congregación].\n\nDía: [día]\nHora: [hora]\nLugar: [lugar]\nBosquejo: [bosquejo]\n\n¿Podrías venir ese día? Cuando lo sepas, contéstanos y lo organizamos.\n\nMuchas gracias y un abrazo.",
  va: "Benvolgut germà [nom]:\n\nEns agradaria convidar-te a fer un discurs públic en la nostra congregació, [congregació].\n\nDia: [dia]\nHora: [hora]\nLloc: [lloc]\nEsquema: [esquema]\n\nPodries vindre eixe dia? Quan ho sàpies, contesta'ns i ho organitzem.\n\nMoltes gràcies i una abraçada.",
};
/** El texto para invitar a un orador de otra congregación. La línea de un dato que no se sabe (hora, lugar) no sale. */
export function textoInvitacion(x: { nombre: string; cong: string; f: string; hora?: string; lugar?: string; n?: number; titulo?: string; idioma?: string; plantilla?: string }) {
  const va = x.idioma === "va", d = partes(x.f), dia = `${(va ? DIAS_VA : DIAS)[diaSemana(x.f)]} ${d.d} ${va ? deMes(d.m, "va") : "de " + MESES[d.m - 1]}`;
  const valores = [nombreCorto(x.nombre), x.cong, dia, x.hora || "", x.lugar || "",
    x.n ? `${x.n}${x.titulo ? `, «${x.titulo}»` : ""}` : va ? "el que preferisques" : "el que prefieras"];
  const valor = (h: string) => { for (const l of Object.values(HUECOS_INVITACION)) { const i = l.findIndex((k) => clave(k) === clave(h)); if (i >= 0) return valores[i]!; } return null; };
  return (x.plantilla?.trim() || INVITACION[va ? "va" : "es"]!).split("\n").flatMap((linea) => {
    const solo = /^[^:[\]]*:\s*\[([^\]]+)\]\s*$/.exec(linea);
    if (solo && valor(solo[1]!) === "") return [];
    return [linea.replace(/(,\s*)?\[([^\]]+)\]/g, (todo, coma, h) => { const v = valor(h); return v === null ? todo : v && (coma || "") + v; })];
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** El último discurso que dio aquí antes de una fecha y el próximo que tiene puesto (sin contar el de «menos»). */
export function vecesDe(D: DatosDiscursos, nombre: string, { hoy = hoyIso(), antesDe = "", menos = "" }: { hoy?: string; antesDe?: string; menos?: string } = {}) {
  const suyos = D.dados.filter((d) => d.id !== menos && clave(d.o) === clave(nombre)).sort((a, b) => (a.f < b.f ? -1 : 1));
  return { ultimo: suyos.filter((d) => (antesDe ? d.f < antesDe : d.f <= hoy)).at(-1) || null, proximo: suyos.find((d) => d.f > hoy) || null };
}
/** Los oradores para elegir: primero quien nunca ha venido y quien más tiempo lleva; al final, quien ya tiene uno puesto. */
export function paraElegir(D: DatosDiscursos, { hoy = hoyIso(), menos = "" }: { hoy?: string; menos?: string } = {}) {
  return D.oradores.map((o) => ({ o, ...vecesDe(D, o.nombre, { hoy, menos }) }))
    .sort((a, b) => (a.proximo ? 1 : 0) - (b.proximo ? 1 : 0) || (a.ultimo?.f || "").localeCompare(b.ultimo?.f || "") || a.o.nombre.localeCompare(b.o.nombre));
}

// ---------------------------------------------------------------- cuándo se dio cada uno
/** Por bosquejo: la última vez que se dio (hasta hoy) y lo que hay programado después. */
export function estadoBosquejos(D: any, hoy: string = hoyIso()) {
  const r = {};
  const de = (n: any) => ((r as Record<string, any>)[n] ||= { ultima: null, proximas: [], veces: 0 });
  for (const d of [...D.dados].sort((a, b) => (a.f < b.f ? -1 : 1))) {
    const e = de(d.n);
    if (d.f <= hoy) { e.ultima = d; e.veces++; } else e.proximas.push(d);
  }
  return r;
}
/** Los oradores que tienen preparado un bosquejo, el que menos lo ha dado (o hace más que no lo da) primero. */
export function quienLoTiene(D: any, n: any, hoy: string = hoyIso()) {
  n = Number(n);
  return D.oradores.filter((o: any) => o.nums.includes(n)).map((o: any) => {
    const suyas = D.dados.filter((d: any) => d.n === n && clave(d.o) === clave(o.nombre) && d.f <= hoy).sort((a: any, b: any) => (a.f < b.f ? -1 : 1));
    return { o, ultima: suyas.length ? suyas.at(-1).f : null };
  }).sort((a: any, b: any) => (a.ultima || "") .localeCompare(b.ultima || "") || a.o.nombre.localeCompare(b.o.nombre));
}
/**
 * Los bosquejos que más le convienen a un orador: de los que tiene preparados (si no tiene ninguno apuntado, de todos),
 * primero los que nunca se han dado y luego los que hace más tiempo que no se dan. Fuera los que ya están programados.
 */
export function recomendar(D: any, nombre: any, { hoy = hoyIso(), fecha = hoy, max = 5 }: { hoy?: string; fecha?: any; max?: number; } = {}) {
  const o = oradorDe(D, nombre);
  const est = estadoBosquejos(D, fecha);
  const nums = o && o.nums.length ? o.nums : D.lista.map((x: any) => x.n);
  const prog = new Set(D.dados.filter((d: any) => d.f > hoy).map((d: any) => d.n));
  const suyoDado = (n: any) => D.dados.some((d: any) => d.n === n && clave(d.o) === clave(nombre) && d.f <= fecha);
  return nums.filter((n: any) => !prog.has(n)).map((n: any) => {
    const e = (est as Record<string, any>)[n] || {};
    return { n, t: tituloDe(D, n), ultima: e.ultima || null, dias: e.ultima ? diasEntre(e.ultima.f, fecha) : null, yaLoDio: suyoDado(n) };
  }).sort((a: any, b: any) => (a.ultima ? 1 : 0) - (b.ultima ? 1 : 0) || (b.dias ?? 0) - (a.dias ?? 0)
    || (a.yaLoDio ? 1 : 0) - (b.yaLoDio ? 1 : 0) || a.n - b.n).slice(0, max);
}
/**
 * Lo que conviene saber antes de poner un bosquejo a un orador en una fecha.
 * [{ nivel: "rojo"|"naranja"|"info", k: texto con {…}, p: {…} }]
 */
export function avisos(D: any, { n, o = "", f, id = null }: { n: any; o?: string; f: any; id?: any; }, hoy: string = hoyIso()) {
  n = Number(n);
  const r: any[] = [], sale = salidaDe(D, o, f);
  if (sale) r.push({ nivel: "rojo", k: "Ese día {o} da un discurso en {c}.", p: { o, c: sale.cong } });
  if (!(n > 0)) return r;
  const otros = D.dados.filter((d: any) => d.n === n && d.id !== id);
  const fut = otros.filter((d: any) => d.f > hoy && d.f !== f).sort((a: any, b: any) => (a.f < b.f ? -1 : 1));
  for (const d of fut) r.push({ nivel: "rojo", k: "Ya está programado el {f} con {o}.", p: { f: d.f, o: d.o || "?" } });
  const antes = otros.filter((d: any) => d.f <= f && d.f <= hoy).sort((a: any, b: any) => (a.f < b.f ? 1 : -1));
  const ult = antes[0];
  if (ult) {
    const meses = Math.floor(diasEntre(ult.f, f) / 30.44);
    if (meses < MESES_AVISO) r.push({ nivel: "rojo", k: meses < 1 ? "Se dio hace menos de un mes ({f}, {o})." : meses === 1 ? "Se dio hace 1 mes ({f}, {o})." : "Se dio hace {m} meses ({f}, {o}).", p: { f: ult.f, o: ult.o || "?", m: meses } });
  }
  if (o) {
    const or = oradorDe(D, o);
    if (or && or.nums.length && !or.nums.includes(n)) r.push({ nivel: "naranja", k: "{o} no tiene apuntado este bosquejo.", p: { o: or.nombre } });
    const suyo = antes.find((d: any) => clave(d.o) === clave(o));
    if (suyo) r.push({ nivel: "naranja", k: "{o} ya lo dio el {f}.", p: { o, f: suyo.f } });
  }
  return r;
}

// ---------------------------------------------------------------- leer textos de bosquejos
const NO_TITULO = /^(s-?34|bosquejo|esquema|discurso p[uú]blico|discurs p[uú]blic|n[uú]m(ero)?\.?|no\.?|p[aà]gina|page|\d+)$/i;
const LINEA = /^(?:(?:n[.ºo°]*|n[uú]m(?:ero)?\.?|bosquejo|esquema)\s*)?(\d{1,3})\s*(?:[.):\-–—]\s*|\s+)(.{3,160})$/i;
const limpiaTit = (s: any) => s.replace(/\s+/g, " ").replace(/^[«"“]|[»"”]$/g, "").replace(/[\s.·…_-]+\d{0,3}$/, (m: any) => (/\d/.test(m) ? "" : m)).trim();
/** Número que sale en el nombre de un archivo (S-34_S_012.pdf → 12; «012 Título.docx» → 12). */
export function numeroDeNombre(nombre: string = "") {
  const s = String(nombre).replace(/\.[a-z0-9]+$/i, "").replace(/s-?34/gi, " ").replace(/\b(19|20)\d\d\b/g, " ");
  const m = s.match(/(?:^|\D)(\d{1,3})(?=\D|$)/);
  return m && Number(m[1]) > 0 ? Number(m[1]) : 0;
}
/**
 * Bosquejos que hay en un texto: si es una lista («1. Título», «Nº 2 Título»…), todos;
 * si es un solo bosquejo, su número (del texto o del nombre del archivo) y su título (la primera línea con texto).
 */
export function bosquejosDeTexto(txt: any, nombreArchivo: string = "") {
  const lineas = String(txt || "").split(/\r?\n|\f/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const pares = [];
  const vistos = new Set();
  for (const l of lineas) {
    const m = l.match(LINEA);
    if (!m) continue;
    const n = Number(m[1]), t = limpiaTit(m[2]);
    if (!(n > 0) || !/[a-záéíóúñàèòç]{3}/i.test(t) || vistos.has(n)) continue;
    vistos.add(n);
    pares.push({ n, t });
  }
  const conTexto = lineas.filter((l) => /[a-z]{3}/i.test(l)).length;
  if (pares.length >= 10 || (pares.length >= 3 && pares.length >= conTexto * 0.5)) return pares.sort((a, b) => a.n - b.n);
  // un solo bosquejo
  const m = String(txt).match(/(?:^|\s)(?:n[.º°o]|n[uú]m\.?|n[uú]mero)\s*(\d{1,3})\b/i) || String(txt).match(/\b(\d{1,3})-[A-Z]{1,3}\b/);
  const n = numeroDeNombre(nombreArchivo) || (m ? Number(m[1]) : 0);
  const tit = lineas.find((l) => /[a-záéíóúñ]{3}/i.test(l) && l.length >= 6 && !NO_TITULO.test(l.replace(/[\s.:]+$/, "")) && !/^s-?34\b/i.test(l));
  if (n > 0) return [{ n, t: tit ? limpiaTit(tit.replace(LINEA, "$2")).slice(0, 160) : "" }];
  return pares.sort((a, b) => a.n - b.n);
}

// ---------------------------------------------------------------- formatos
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const desXml = (s: any) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === "#"
  ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENT as Record<string, any>)[e.toLowerCase()] ?? m));
/** Texto del document.xml de un .docx (un párrafo por línea). */
export function textoDocx(xml: any) {
  return desXml(String(xml).replace(/<w:tab\/>/g, "\t").replace(/<w:br\/>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, ""));
}
/** Texto de un .rtf. */
export function textoRtf(rtf: any) {
  let s = String(rtf);
  // quitar grupos que no son texto: {\*\…}, fuentes, colores, estilos, información, imágenes
  for (const g of ["\\*", "\\fonttbl", "\\colortbl", "\\stylesheet", "\\info", "\\pict", "\\listtable", "\\listoverridetable"]) {
    let i;
    while ((i = s.indexOf("{" + g)) >= 0) {
      let d = 0, j = i;
      for (; j < s.length; j++) { if (s[j] === "\\") { j++; continue; } if (s[j] === "{") d++; else if (s[j] === "}" && --d === 0) break; }
      s = s.slice(0, i) + s.slice(j + 1);
    }
  }
  return s.replace(/\\'([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u(-?\d+)\??/g, (m, n) => String.fromCharCode(Number(n) < 0 ? Number(n) + 65536 : Number(n)))
    .replace(/\\(par|line|sect|page)\b ?/g, "\n").replace(/\\tab\b ?/g, "\t")
    .replace(/\\[a-z]+-?\d* ?/gi, "").replace(/\\([{}\\])/g, "$1").replace(/[{}]/g, "").replace(/\r/g, "");
}
// Braille (.brl, código NABCC de 6 puntos) en castellano: letras, acentos, mayúsculas, números y signos.
const BRL = { "(": "á", "!": "é", "/": "í", "+": "ó", ")": "ú", "]": "ñ", "\\": "ü", "1": ",", "2": ";", "3": ":", "'": ".", "5": "?", "6": "!", "-": "-", "8": "«", "0": "»", "7": "(", "4": "." };
/** Pasa un archivo .brl (braille en ASCII) a texto. */
export function textoBrl(brl: any) {
  let out = "", num = false, mayus = false;
  for (const c0 of String(brl)) {
    const c = c0.toLowerCase();
    if (c === "#") { num = true; continue; }
    if (c === ".") { mayus = true; continue; }
    if (/[a-z]/.test(c)) {
      if (num && c <= "j") { out += String((c.charCodeAt(0) - 96) % 10); continue; }
      num = false;
      out += mayus ? c.toUpperCase() : c;
      mayus = false;
      continue;
    }
    if (c === "4" && num) { out += "."; continue; }    // punto de los miles / decimal
    num = false;
    if (/\s/.test(c)) { out += c; mayus = false; continue; }
    const v = (BRL as Record<string, any>)[c] ?? "";
    out += mayus ? v.toUpperCase() : v;
    mayus = false;
  }
  return out;
}

// ---------------------------------------------------------------- SQLite (la base de datos de dentro del .jwpub), solo leer
export function leerSqlite(u8: any) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (new TextDecoder().decode(u8.subarray(0, 15)) !== "SQLite format 3") throw new Error("no es SQLite");
  let ps = dv.getUint16(16);
  if (ps === 1) ps = 65536;
  const U = ps - u8[20];
  const dec = new TextDecoder();
  const varint = (p: any) => {
    let v = 0;
    for (let i = 0; i < 9; i++) {
      const b = u8[p + i];
      if (i === 8) return [v * 256 + b, p + 9];
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return [v, p + i + 1];
    }
    return [v, p + 9];
  };
  const pagina = (n: any) => (n - 1) * ps;
  function carga(p: any, total: any) {
    const X = U - 35;
    if (total <= X) return u8.subarray(p, p + total);
    const M = Math.floor(((U - 12) * 32) / 255) - 23;
    const K = M + ((total - M) % (U - 4));
    const local = K <= X ? K : M;
    const out = new Uint8Array(total);
    out.set(u8.subarray(p, p + local));
    let hecho = local, sig = dv.getUint32(p + local);
    while (sig && hecho < total) {
      const o = pagina(sig);
      const trozo = Math.min(U - 4, total - hecho);
      out.set(u8.subarray(o + 4, o + 4 + trozo), hecho);
      hecho += trozo;
      sig = dv.getUint32(o);
    }
    return out;
  }
  function registro(b: any) {
    const bv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let [h, p] = (() => { let v = 0, i = 0; for (; i < 9; i++) { v = v * 128 + (b[i] & 0x7f); if (!(b[i] & 0x80)) break; } return [v, i + 1]; })();
    const tipos = [];
    while (p < h) { let v = 0, i = 0; for (; i < 9; i++) { v = v * 128 + (b[p + i] & 0x7f); if (!(b[p + i] & 0x80)) break; } tipos.push(v); p += i + 1; }
    let q = h;
    return tipos.map((t) => {
      if (t === 0) return null;
      if (t === 8) return 0;
      if (t === 9) return 1;
      if (t >= 1 && t <= 6) {
        const n = [0, 1, 2, 3, 4, 6, 8][t];
        let v = 0;
        for (let i = 0; i < n; i++) v = v * 256 + b[q + i];
        if (b[q] & 0x80) v -= 2 ** (8 * n);
        q += n;
        return v;
      }
      if (t === 7) { const v = bv.getFloat64(q); q += 8; return v; }
      const n = Math.floor((t - 12) / 2);
      const x = b.subarray(q, q + n);
      q += n;
      return t % 2 ? dec.decode(x) : x;
    });
  }
  function filas(raiz: any) {
    const out: any[] = [];
    const ver = (n: any) => {
      const o = pagina(n), h = o + (n === 1 ? 100 : 0);
      const tipo = u8[h], nc = dv.getUint16(h + 3);
      if (tipo === 0x05) {
        for (let i = 0; i < nc; i++) ver(dv.getUint32(o + dv.getUint16(h + 12 + 2 * i)));
        ver(dv.getUint32(h + 8));
      } else if (tipo === 0x0d) {
        for (let i = 0; i < nc; i++) {
          let p = o + dv.getUint16(h + 8 + 2 * i), total, rowid;
          [total, p] = varint(p);
          [rowid, p] = varint(p);
          out.push([rowid, registro(carga(p, total))]);
        }
      }
    };
    ver(raiz);
    return out;
  }
  const maestro = filas(1).map(([, r]) => ({ tipo: r[0], nombre: r[1], raiz: r[3], sql: r[4] || "" }));
  return {
    tablas: maestro.filter((m) => m.tipo === "table").map((m) => m.nombre),
    tabla(nombre: any) {
      const m = maestro.find((x) => x.tipo === "table" && String(x.nombre).toLowerCase() === nombre.toLowerCase());
      if (!m) return [];
      const cuerpo = m.sql.slice(m.sql.indexOf("(") + 1, m.sql.lastIndexOf(")"));
      const cols = [];
      let d = 0, cur = "";
      for (const c of cuerpo + ",") {
        if (c === "(") d++;
        if (c === ")") d--;
        if (c === "," && !d) { cols.push(cur.trim()); cur = ""; } else cur += c;
      }
      const nombres = cols.filter((c) => !/^(primary|foreign|unique|check|constraint)\b/i.test(c)).map((c) => c.split(/\s+/)[0].replace(/["`[\]]/g, ""));
      const pk = cols.findIndex((c) => /\binteger\b.*\bprimary\s+key/i.test(c));
      return filas(m.raiz).map(([rowid, r]) => Object.fromEntries(nombres.map((k, i) => [k, i === pk && r[i] == null ? rowid : r[i] ?? null])));
    },
  };
}
/** Bosquejos de la tabla Document de un .jwpub (solo títulos y números; el contenido va cifrado y no se toca). */
export function bosquejosDeJwpub(db: any) {
  const docs = db.tabla("Document");
  const out: any[] = [];
  for (const d of docs) {
    const tit = String(d.Title || d.TocTitle || "").trim();
    if (!tit) continue;
    const m = tit.match(LINEA) || String(d.TocTitle || "").match(LINEA) || String(d.ContextTitle || "").match(/(\d{1,3})/);
    let n = m ? Number(m[1]) : 0;
    let t = m && m[2] ? limpiaTit(m[2]) : tit;
    if (!n && Number(d.ChapterNumber) > 0) n = Number(d.ChapterNumber);
    if (!n && Number(d.SectionNumber) > 0 && docs.length > 20) n = Number(d.SectionNumber);
    if (n > 0 && n < 1000 && /[a-záéíóúñ]{3}/i.test(t) && !out.some((x) => x.n === n)) out.push({ n, t });
  }
  return out.sort((a, b) => a.n - b.n);
}

// ---------------------------------------------------------------- tablas (Excel / CSV): oradores y fechas
// 1.0.98: leer los archivos está en tablas.js (también lo usa Hermanos)
export { filasCsv, filasXlsx } from "../comun/tablas.js";
/** «14/03/2025», «2025-03-14», «14-3-25» o un número de fecha de Excel → AAAA-MM-DD (o ""). */
export function fechaDe(x: any) {
  const s = String(x || "").trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) {           // número de serie de Excel
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5);
    return d.toISOString().slice(0, 10);
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    if (Number(m[2]) > 12 || Number(m[1]) > 31) return "";
    return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return "";
}
const esNum = (s: any) => /^\s*\d{1,3}\s*$/.test(String(s || "")) && Number(s) > 0;
const numsDe = (s: any) => {
  s = String(s || "").replace(/(\d)\.0+(?!\d)/g, "$1");
  if (/@/.test(s) || /\d{6,}|\d[\d\s]{8,}\d/.test(s) || fechaDe(s)) return [];
  return [...s.matchAll(/(?:^|[^\d/.-])(\d{1,3})(?=$|[^\d/.])/g)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 1000);
};
const esNombre = (s: any) => /[a-záéíóúñ]{2,}/i.test(String(s || "")) && !/^\d/.test(String(s));
/**
 * Lee la tabla de la congregación. Entiende tres formas:
 *  1) una fila por bosquejo: número | título | hermanos (separados por comas) | última vez
 *  2) una fila por hermano: nombre (o nombre y apellidos) | (congregación) | números de bosquejo (en una celda o en varias)
 *  3) un cuadro: arriba los números de bosquejo y una marca (x, sí, una fecha…) en la fila de cada hermano
 * Las cabeceras pueden ir debajo de un título, en castellano, valenciano o inglés, y se saltan teléfonos, correos,
 * números de orden y fechas. Una fila suelta «Congregación X» pone esa congregación a los que vienen debajo.
 * Devuelve { bosquejos: [{n,t}], oradores: [{nombre, cong, nums}], dados: [{f, n, o}] }.
 */
export function leerTabla(filas: any) {
  filas = filas.map((f: any) => Array.from(f, (c) => String(c ?? "").trim())).filter((f: any) => f.some(Boolean));
  const r: { bosquejos: Array<{ n: number; t: string }>; oradores: Array<{ nombre: string; cong: string; nums: number[] }>; dados: Array<{ f: string; n: number; o: string }> } = { bosquejos: [], oradores: [], dados: [] };
  if (!filas.length) return r;
  const ci = filaCabecera(filas);
  const ciNums = filas.slice(0, 10).findIndex((f: any) => f.filter(esNum).length >= 5);
  // 3) cuadro de marcas
  if (ciNums >= 0 && (ci < 0 || ciNums <= ci)) {
    const cab = filas[ciNums];
    const colNom = cab.findIndex((c: any, i: any) => !esNum(c) && filas.slice(ciNums + 1).some((f: any) => esNombre(f[i])));
    for (const f of filas.slice(ciNums + 1)) {
      const nombre = String(f[colNom >= 0 ? colNom : 0] || "").trim();
      if (!esNombre(nombre)) continue;
      const nums: any[] = [];
      cab.forEach((c: any, i: any) => {
        if (!esNum(c) || !String(f[i] || "").trim() || /^(no|-|0)$/i.test(String(f[i]).trim())) return;
        nums.push(Number(c));
        const fe = fechaDe(f[i]);
        if (fe) r.dados.push({ f: fe, n: Number(c), o: limpiarNombre(nombre) });
      });
      r.oradores.push({ nombre: limpiarNombre(nombre), cong: "", nums });
    }
    return r;
  }
  const roles = ci >= 0 ? filas[ci].map(rolCab) : [];
  const col = (x: any) => roles.indexOf(x);
  const cuerpo = filas.slice(ci + 1).filter((f: any) => !(ci >= 0 && f.every((c: any, i: any) => !c || rolCab(c) === roles[i])));   // cabecera repetida
  let cT = col("titulo"), cH = col("nombre"), cC = col("cong"), cF = col("fecha");
  let cN = col("bosq1");
  if (cN < 0 && cT >= 0) cN = col("num") >= 0 ? col("num") : col("bosq");
  // sin cabecera: la primera columna son números → una fila por bosquejo
  if (ci < 0) {
    const pri = cuerpo.filter((f: any) => esNum(f[0])).length;
    if (pri >= cuerpo.length * 0.6) { cN = 0; cT = cuerpo.some((f: any) => esNombre(f[1])) ? 1 : -1; cH = cT === 1 ? 2 : 1; const fr = cuerpo.find((f: any) => f.some((c: any) => fechaDe(c))); cF = fr ? fr.findIndex((c: any) => fechaDe(c)) : -1; }
  }
  // 1) una fila por bosquejo: un solo número en cada fila (o hay una columna de títulos)
  const llenasN = cN >= 0 ? cuerpo.filter((f: any) => f[cN]) : [];
  if (cN >= 0 && (cT >= 0 || llenasN.filter((f: any) => numsDe(f[cN]).length === 1).length >= llenasN.length * 0.8)) {
    const porNombre = {};
    for (const f of cuerpo) {
      const n = Number(String(f[cN] || "").match(/\d{1,3}/)?.[0] || 0);
      if (!(n > 0)) continue;
      if (cT >= 0 && esNombre(f[cT])) r.bosquejos.push({ n, t: String(f[cT]).trim() });
      const nombres = cH >= 0 ? String(f[cH] || "").split(/[,;/\n]| y /).map((s) => limpiarNombre(s)).filter(esNombre) : [];
      for (const nom of nombres) ((porNombre as Record<string, any>)[nom] ||= { nombre: nom, cong: cC >= 0 ? f[cC] || "" : "", nums: [] }).nums.push(n);
      const fe = cF >= 0 ? fechaDe(f[cF]) : "";
      if (fe) r.dados.push({ f: fe, n, o: nombres.length === 1 ? nombres[0] : "" });
    }
    r.oradores = Object.values(porNombre);
    return r;
  }
  // 2) una fila por hermano
  if (cH < 0) {
    const n = Math.max(...cuerpo.map((f: any) => f.length));
    let cuantas = 0;
    for (let i = 0; i < n; i++) { if (roles[i] && roles[i] !== "nombre") continue; const k = cuerpo.filter((f: any) => pareceNombre(f[i]) && esNombre(f[i])).length; if (k > cuantas) { cuantas = k; cH = i; } }
  }
  if (cH < 0) return r;
  const cApe = roles.map((x: any, i: any) => (x === "apellidos" ? i : -1)).filter((i: any) => i >= 0);
  const deBosq = roles.map((x: any, i: any) => (x === "bosq" || x === "bosq1" ? i : -1)).filter((i: any) => i >= 0);
  let cong = "";
  for (const f of cuerpo) {
    const llenas = f.filter(Boolean);
    const mc = llenas.length === 1 && llenas[0].match(/^congregaci[oó]n\s*:?\s+(.+)$/i);
    if (mc) { cong = mc[1].trim(); continue; }
    let bruto = f[cH] || "";
    const ape = cApe.map((i: any) => f[i]).filter(Boolean).join(" ");
    if (ape) bruto = `${bruto} ${ape}`;
    if (!esNombre(bruto) || !pareceNombre(bruto)) continue;
    const nums: any[] = [];
    f.forEach((c: any, i: any) => {
      if (i === cH || cApe.includes(i)) return;
      if (deBosq.length ? deBosq.includes(i) : !roles[i]) nums.push(...numsDe(c));
    });
    const nombre = limpiarNombre(bruto);
    const u = [...new Set(nums)];
    r.oradores.push({ nombre, cong: (cC >= 0 ? f[cC] : "") || cong, nums: u });
    const fe = cF >= 0 ? fechaDe(f[cF]) : "";
    if (fe && u.length === 1) r.dados.push({ f: fe, n: u[0], o: nombre });
  }
  return r;
}

// ---------------------------------------------------------------- 1.0.92 oradores desde texto (pegar nombres, PDF, Word…)
/**
 * Oradores de un texto: una línea por hermano, con o sin los números de sus bosquejos
 * («Juan Pérez: 3, 17, 40» o «Juan Pérez	3	17»). Si el texto es una tabla, se lee como el Excel.
 */
export function oradoresDeTexto(txt: any) {
  const lineas = String(txt || "").split(/\r?\n|\f/).map((l) => l.trim()).filter(Boolean);
  const filas = lineas.map((l) => l.split(/\t|;|\s[-–—|]\s|:\s*|\s{3,}/).map((c) => c.trim()).filter(Boolean));
  const r = leerTabla(filas);
  if (r.oradores.length >= Math.max(1, lineas.filter((l) => /[a-záéíóúñ]{2}/i.test(l)).length * 0.5)) return r;
  // si no, cada línea con letras es un nombre (y los números que lleve, sus bosquejos)
  const oradores = [];
  for (const l of lineas) {
    const nombre = l.replace(/^\s*\d{1,3}[.)-]\s+/, "").replace(/[\d,;:–—()\-.]+/g, " ").replace(/\s+/g, " ").trim();
    if (!/[a-záéíóúñ]{2,}/i.test(nombre) || nombre.split(" ").length > 6) continue;
    const nums = [...l.replace(/^\s*\d{1,3}[.)-]\s+/, "").matchAll(/\b(\d{1,3})\b/g)].map((m) => Number(m[1])).filter((n) => n > 0);
    oradores.push({ nombre, cong: "", nums });
  }
  return { bosquejos: [], oradores, dados: [] };
}
/** Los oradores de la congregación según la ficha de cada hermano (h.discursos: "dentro" o "fuera"). */
export function sumarHermanos(D: any, hermanos: any) {
  for (const h of hermanos) {
    if (!h.discursos || h.situacion || h.activo === false) continue;
    if (!oradorDe(D, h.nombre)) D.oradores.push({ id: "h-" + clave(h.nombre), nombre: h.nombre, cong: "", nums: [] });
  }
  D.oradores.sort((a: any, b: any) => a.nombre.localeCompare(b.nombre));
  return D;
}

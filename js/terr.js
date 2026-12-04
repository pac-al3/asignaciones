// Territorios: la lógica (sin pantalla). Quién tiene cada territorio, el registro S-13, los nombres de los mapas
// y leer el S-13 en Word (.docx) que ya se llevaba a mano.
//
// Datos (S.datos.territorios):
//   lista:     [{ numero: 30, nombre: "", notas: "", ultima: "AAAA-MM-DD", recorte: {x,y,w,h} (0-1), oculto: true,
//                 zona: [[lat,lng]…], punto: [lat,lng] }]      (oculto: no sale en la lista, sí en el S-13)
//   registros: [{ id, numero, hermano, asignado: "AAAA-MM-DD", completado: "AAAA-MM-DD" | "" }]
//   mapas:     { "28,29,30-1.png": [28, 29, 30] }   (las imágenes, en el dispositivo: js/mapas.js). La posición es el
//              hueco de la imagen (1.º, 2.º, 3.º); un 0 es un hueco que ya no es de ningún territorio.

export const vacio = () => ({ lista: [], registros: [], mapas: {}, etiquetas: [] });

// ---------------------------------------------------------------- etiquetas («Cerca del centro», «Cerca del Salón del Reino»…)
export const ETIQUETAS_EJEMPLO = ["Cerca de la Rambleta", "Cerca de Tráfico", "Cerca del centro", "Cerca del Salón del Reino", "Ciudad Bella"];
/** Todas las etiquetas: las creadas y las que ya lleva algún territorio. */
export function etiquetas(T) {
  const l = [...(T.etiquetas || [])];
  for (const x of T.lista) for (const e of x.etiquetas || []) if (!l.includes(e)) l.push(e);
  return l;
}
export function crearEtiqueta(T, nombre) {
  const n = String(nombre || "").trim().replace(/\s+/g, " ");
  if (!n) return "";
  const ya = etiquetas(T).find((e) => e.toLowerCase() === n.toLowerCase());
  if (ya) return ya;
  (T.etiquetas ||= []).push(n);
  return n;
}
export function ponerEtiqueta(T, numero, nombre, si = true) {
  const x = territorio(T, numero), n = crearEtiqueta(T, nombre);
  const l = new Set(x.etiquetas || []);
  if (si) l.add(n); else l.delete(n);
  x.etiquetas = [...l];
  if (!x.etiquetas.length) delete x.etiquetas;
}
export function renombrarEtiqueta(T, vieja, nueva) {
  nueva = String(nueva || "").trim();
  if (!nueva) return;
  T.etiquetas = [...new Set((T.etiquetas || []).map((e) => (e === vieja ? nueva : e)))];
  for (const x of T.lista) if (x.etiquetas) x.etiquetas = [...new Set(x.etiquetas.map((e) => (e === vieja ? nueva : e)))];
}
export function borrarEtiqueta(T, nombre) {
  T.etiquetas = (T.etiquetas || []).filter((e) => e !== nombre);
  for (const x of T.lista) if (x.etiquetas) { x.etiquetas = x.etiquetas.filter((e) => e !== nombre); if (!x.etiquetas.length) delete x.etiquetas; }
}

// ---------------------------------------------------------------- fechas
const dos = (n) => String(n).padStart(2, "0");
/** «03-08-26», «1/11/26», «03-08-2026» o «2026-08-03» → «2026-08-03» (o "" si no es una fecha). */
export function fechaDeTxt(txt) {
  const s = String(txt || "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2}|\d{4})$/);
  if (!m) return "";
  const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return valida(a, +m[2], +m[1]);
}
function valida(a, m, d) {
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? `${a}-${dos(m)}-${dos(d)}` : "";
}
/** «2026-08-03» → «03-08-26» (como en el S-13). */
export const fechaS13 = (iso) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(2, 4)}` : "");
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** Año de servicio (septiembre a agosto): el del 3 de agosto de 2026 es el 2025 (2025-2026). */
export const anioServicio = (iso) => (Number(iso.slice(5, 7)) >= 9 ? Number(iso.slice(0, 4)) : Number(iso.slice(0, 4)) - 1);
export const textoAnio = (a) => `${a}-${a + 1}`;
export const numTxt = (n) => dos(n);

// ---------------------------------------------------------------- territorios y registros
const nuevoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export function territorio(T, numero) {
  numero = Number(numero);
  let x = T.lista.find((y) => y.numero === numero);
  if (!x) { x = { numero, nombre: "", notas: "", ultima: "" }; T.lista.push(x); T.lista.sort((a, b) => a.numero - b.numero); }
  return x;
}
export const registrosDe = (T, numero) => T.registros.filter((r) => r.numero === Number(numero)).sort((a, b) => (a.asignado < b.asignado ? -1 : a.asignado > b.asignado ? 1 : 0));
/** El registro abierto (sin devolver) de un territorio, o null. */
export const abierto = (T, numero) => registrosDe(T, numero).filter((r) => !r.completado).pop() || null;
/** La última vez que se completó (por los registros o por lo apuntado a mano). */
export function ultimaVez(T, numero) {
  const fs = registrosDe(T, numero).map((r) => r.completado).filter(Boolean);
  const x = T.lista.find((y) => y.numero === Number(numero));
  if (x && x.ultima) fs.push(x.ultima);
  return fs.sort().pop() || "";
}
/** Dejado a otra congregación («Congregación …»): no cuenta como «lleva mucho tiempo». */
export const esPrestado = (n) => /^\s*(congregaci[oó]n|congregaci[oó])\b/i.test(String(n || ""));
/** Cómo está cada territorio: libre o con quién, desde cuándo y si lleva demasiado tiempo. */
export function estado(T, numero, hoy, meses = 4) {
  const r = abierto(T, numero);
  const ultima = ultimaVez(T, numero);
  if (r) {
    const d = dias(r.asignado, hoy);
    const prestado = esPrestado(r.hermano);
    return { libre: false, registro: r, hermano: r.hermano, desde: r.asignado, dias: d, prestado, tarde: !prestado && meses > 0 && d > meses * 30.5, ultima };
  }
  return { libre: true, registro: null, ultima, sinTrabajar: ultima ? dias(ultima, hoy) : null };
}
export function entregar(T, numero, hermano, fecha) {
  territorio(T, numero);
  const r = { id: nuevoId(), numero: Number(numero), hermano: String(hermano || "").trim(), asignado: fecha, completado: "" };
  T.registros.push(r);
  return r;
}
export function devolver(T, numero, fecha) {
  const r = abierto(T, numero);
  if (r) r.completado = fecha < r.asignado ? r.asignado : fecha;
  return r;
}
/** Renovado: se cierra lo que tenía y se le vuelve a apuntar a la misma persona ese día (así sale en el S-13). */
export function renovar(T, numero, fecha) {
  const r = abierto(T, numero);
  if (!r) return null;
  devolver(T, numero, fecha);
  return entregar(T, numero, r.hermano, fecha < r.asignado ? r.asignado : fecha);
}
const PALABRAS = {
  es: { entregado: "Entregado", devuelto: "Devuelto", renovado: "Renovado" },
  va: { entregado: "Lliurat", devuelto: "Tornat", renovado: "Renovat" },
};
/** El aviso para el grupo de territorios de WhatsApp: nombre, número, fecha (como en el S-13) y qué ha pasado.
 *  «Juliana Laserna\n81\n03-12-26\nEntregado» */
export function avisoGrupo(hermano, numero, fecha, que, idioma = "es") {
  const p = (PALABRAS[idioma] || PALABRAS.es)[que] || que;
  return [String(hermano || "").trim(), numTxt(numero), fechaS13(fecha), p].filter(Boolean).join("\n");
}
/** Los libres primero, empezando por el que lleva más tiempo sin trabajarse (los nunca trabajados, antes). */
export function sugeridos(T, hoy) {
  return T.lista.filter((x) => !x.oculto).map((x) => ({ x, e: estado(T, x.numero, hoy) })).filter((o) => o.e.libre)
    .sort((a, b) => (a.e.ultima || "") < (b.e.ultima || "") ? -1 : (a.e.ultima || "") > (b.e.ultima || "") ? 1 : a.x.numero - b.x.numero)
    .map((o) => o.x.numero);
}

// ---------------------------------------------------------------- S-13
/** Las filas del S-13 de un año de servicio: cada territorio con sus asignaciones de ese año (4 por fila; si hay más,
 *  sigue en otra fila con el mismo número). Entra también la que venía abierta del año anterior. */
export function filasS13(T, anio) {
  const ini = `${anio}-09-01`, fin = `${anio + 1}-08-31`;
  const filas = [];
  for (const x of [...T.lista].sort((a, b) => a.numero - b.numero)) {
    const regs = registrosDe(T, x.numero).filter((r) => (r.asignado >= ini && r.asignado <= fin) || (r.asignado < ini && (!r.completado || r.completado >= ini)));
    // «Última fecha en que se completó»: la de antes de lo que sale en la hoja
    const primero = regs.length ? regs[0].asignado : `${anio + 1}-09-01`;
    const antes = registrosDe(T, x.numero).filter((r) => r.completado && r.completado <= primero && !regs.includes(r)).map((r) => r.completado);
    if (x.ultima && x.ultima <= primero) antes.push(x.ultima);
    const ultima = antes.sort().pop() || "";
    if (!regs.length) { filas.push({ numero: x.numero, ultima, asigs: [] }); continue; }
    for (let i = 0; i < regs.length; i += 4) filas.push({ numero: x.numero, ultima: i ? "" : ultima, asigs: regs.slice(i, i + 4) });
  }
  return filas;
}

// ---------------------------------------------------------------- mapas: qué territorios hay en cada imagen
/** «28,29,30-1.png» → [28,29,30] · «79-81-1.png» → [79,80,81] · «111-113 1-1.png» → [111,112,113] · «1,2,3.png» → [1,2,3]. */
export function numerosDeArchivo(nombre) {
  let s = String(nombre || "").split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/i, "").trim();
  s = s.replace(/^(territorios?|terr\.?|t)\s*/i, "");
  s = s.replace(/\s*\(\d+\)$/, "");                     // «… (1)» de las copias
  s = s.replace(/\s+\d+\s*-\s*\d+$/, "");                // « 1-1» (página)
  let nums = s.split(/[^0-9]+/).filter(Boolean).map(Number);
  const seps = s.match(/[^0-9]+/g) || [];
  // el último «-1» es la página si es más pequeño que el número de antes
  if (nums.length >= 2 && /-\s*$/.test(seps[seps.length - 1] || "") && nums[nums.length - 1] < nums[nums.length - 2]) {
    nums = nums.slice(0, -1); seps.pop();
  }
  if (nums.length === 2 && /^\s*-\s*$/.test(seps[0] || "") && nums[1] > nums[0] && nums[1] - nums[0] < 10) {
    const r = [];
    for (let n = nums[0]; n <= nums[1]; n++) r.push(n);
    return r;
  }
  return [...new Set(nums)].filter((n) => n > 0 && n < 10000);
}
/** El hueco (0, 1, 2…) que ocupa un territorio en su imagen. */
export function huecoDe(T, numero) {
  const a = mapaDe(T, numero);
  return a ? T.mapas[a].indexOf(Number(numero)) : -1;
}
/** Pone una imagen solo para un territorio (lo quita de la que tuviera, dejando su hueco vacío). */
export function ponerMapaPropio(T, numero, archivo) {
  numero = Number(numero);
  for (const [k, ns] of Object.entries(T.mapas)) if (ns.includes(numero)) T.mapas[k] = ns.map((n) => (n === numero ? 0 : n));
  T.mapas[archivo] = [numero];
  delete territorio(T, numero).recorte;
}

// ---------------------------------------------------------------- cambiar números
const usado = (T, n) => T.lista.some((x) => x.numero === n);
/** Cambia el número de un territorio (con su historial y su mapa). No deja pisar otro que ya exista. */
export function cambiarNumero(T, de, a) {
  de = Number(de); a = Number(a);
  if (!a || a < 1 || de === a) return false;
  if (usado(T, a)) return false;
  renumerar(T, (n) => (n === de ? a : n));
  return true;
}
/** Quita un territorio (con su historial) y corre los siguientes un número hacia abajo: el 31 pasa a ser el 30… */
export function quitarYCorrer(T, numero) {
  numero = Number(numero);
  T.lista = T.lista.filter((x) => x.numero !== numero);
  T.registros = T.registros.filter((r) => r.numero !== numero);
  for (const [k, ns] of Object.entries(T.mapas)) T.mapas[k] = ns.map((n) => (n === numero ? 0 : n));
  renumerar(T, (n) => (n > numero ? n - 1 : n));
}
/** Hace hueco en un número: ese y los siguientes suben uno (para meter uno nuevo en medio). */
export function hacerHueco(T, numero) {
  numero = Number(numero);
  renumerar(T, (n) => (n >= numero ? n + 1 : n));
  territorio(T, numero);
}
function renumerar(T, f) {
  for (const x of T.lista) x.numero = f(x.numero);
  for (const r of T.registros) r.numero = f(r.numero);
  for (const [k, ns] of Object.entries(T.mapas)) T.mapas[k] = ns.map((n) => (n ? f(n) : 0));
  T.lista.sort((a, b) => a.numero - b.numero);
}
export const siguienteNumero = (T) => T.lista.reduce((m, x) => Math.max(m, x.numero), 0) + 1;
/** Enlace de Google Maps a un punto. */
export const enlaceMaps = (p) => (p ? `https://www.google.com/maps/search/?api=1&query=${p[0].toFixed(6)},${p[1].toFixed(6)}` : "");
/** El punto que se pone por defecto: el centro de la zona dibujada. */
export function centroDe(zona) {
  if (!zona || !zona.length) return null;
  const s = zona.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]);
  return [s[0] / zona.length, s[1] / zona.length];
}
/** «39.4699, -0.3763», un enlace de Google Maps con @lat,lng o ?q=lat,lng → [lat, lng] (o null). */
export function puntoDeTexto(txt) {
  const s = String(txt || "");
  const m = s.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/)
    || s.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/) || s.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const p = [Number(m[1]), Number(m[2])];
  return Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 ? p : null;
}
/** El archivo de mapa en el que sale un territorio (o ""). */
export function mapaDe(T, numero) {
  numero = Number(numero);
  const e = Object.entries(T.mapas || {}).find(([, ns]) => ns.includes(numero));
  return e ? e[0] : "";
}

// ---------------------------------------------------------------- leer un .zip (el .docx es un zip; Drive baja las carpetas en .zip)
async function inflar(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
/** Los archivos de un .zip: [{nombre, bytes()}] (se descomprimen al pedirlos). */
export function leerZip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let fin = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error("no es un archivo .zip");
  const total = dv.getUint16(fin + 10, true);
  let p = dv.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  const out = [];
  for (let k = 0; k < total; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true);
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nombre = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + le + lc;
    if (nombre.endsWith("/")) continue;
    out.push({ nombre, async bytes() {
      const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const datos = u8.subarray(inicio, inicio + tam);
      if (metodo === 0) return datos.slice();
      if (metodo === 8) return inflar(datos);
      throw new Error("compresión no admitida");
    } });
  }
  return out;
}

// ---------------------------------------------------------------- leer el S-13 en Word
const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const textoCelda = (c) => (c.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, "")).join("")
  .replace(/&(amp|lt|gt|quot|apos);/g, (m) => ENT[m]).replace(/\s+/g, " ").trim();
/** Las tablas de un document.xml de Word: [[ [celda, …], … ]]. */
export function tablasDeWord(xml) {
  return (xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []).map((tb) =>
    (tb.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((tr) => (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map(textoCelda)));
}
/** Del S-13 (document.xml): año, territorios y asignaciones. Cada territorio son dos filas: arriba número, última fecha
 *  y los nombres; abajo, por cada nombre, la fecha en que se asignó y la fecha en que se completó. */
export function leerS13Xml(xml) {
  const lista = [], registros = [];
  let anio = null;
  for (const filas of tablasDeWord(xml)) {
    for (const f of filas) for (const c of f) { const m = c.match(/^(\d{4})\s*[-/]\s*\d{2,4}$/); if (m && !anio) anio = Number(m[1]); }
    for (let i = 0; i < filas.length; i++) {
      const arr = filas[i];
      if (!arr.length || !/^\d{1,4}$/.test(arr[0]) || i + 1 >= filas.length) continue;
      const abajo = filas[i + 1];
      const numero = Number(arr[0]);
      const desplaz = abajo.length - (arr.length - 2) * 2;   // celdas de la izquierda que siguen (núm. y última fecha)
      let x = lista.find((y) => y.numero === numero);
      if (!x) { x = { numero, nombre: "", notas: "", ultima: "" }; lista.push(x); }
      const u = fechaDeTxt(arr[1]);
      if (u && u > (x.ultima || "")) x.ultima = u;
      arr.slice(2).forEach((nombre, k) => {
        const asignado = fechaDeTxt(abajo[desplaz + 2 * k] || ""), completado = fechaDeTxt(abajo[desplaz + 2 * k + 1] || "");
        if (!nombre && !asignado) return;
        registros.push({ id: nuevoId(), numero, hermano: nombre, asignado: asignado || completado || "", completado: completado && completado >= asignado ? completado : "" });
      });
      i++;
    }
  }
  if (!anio) { const m = xml.replace(/<[^>]+>/g, "").match(/servicio:?\s*(\d{4})\s*[-/]\s*\d{2,4}/i); if (m) anio = Number(m[1]); }
  lista.sort((a, b) => a.numero - b.numero);
  return { anio, lista, registros };
}
export async function leerS13Docx(u8) {
  const doc = leerZip(u8).find((f) => f.nombre === "word/document.xml");
  if (!doc) throw new Error("no es un documento de Word (.docx)");
  return leerS13Xml(new TextDecoder().decode(await doc.bytes()));
}
/** Junta lo leído del S-13 con lo que ya hay (sin repetir asignaciones). */
export function juntarS13(T, leido) {
  for (const y of leido.lista) {
    const x = territorio(T, y.numero);
    if (y.ultima && y.ultima > (x.ultima || "")) x.ultima = y.ultima;
  }
  let nuevos = 0;
  const k = (r) => `${r.numero}|${r.asignado}|${(r.hermano || "").toLowerCase().replace(/\s+/g, " ").trim()}`;
  const hay = new Map(T.registros.map((r) => [k(r), r]));
  for (const r of leido.registros) {
    const ya = hay.get(k(r));
    if (ya) { if (!ya.completado && r.completado) ya.completado = r.completado; continue; }
    T.registros.push(r); hay.set(k(r), r); nuevos++;
  }
  return nuevos;
}

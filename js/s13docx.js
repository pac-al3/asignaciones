// Apuntar en el S-13 de Word (.docx) que se guarda en el Drive: el nombre y la fecha al entregar, y la fecha al
// devolver, en la casilla que toca, sin tocar nada más del documento (mismo diseño, mismas letras).
// Sin pantalla: se prueba con node (pruebas/territorios.test.mjs).
import { leerZip, fechaS13 } from "./terr.js";

const escXml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const texto = (c) => (c.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, "")).join("")
  .replace(/&(amp|lt|gt|quot|apos);/g, (m) => ENT[m]).replace(/\s+/g, " ").trim();
const clave = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

/** Las filas de las tablas con la posición de cada celda dentro del XML. */
function filas(xml) {
  const out = [];
  for (const tb of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)) {
    for (const tr of tb[0].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) {
      const ini = tb.index + tr.index;
      const celdas = [...tr[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => ({ ini: ini + c.index, fin: ini + c.index + c[0].length, xml: c[0], txt: texto(c[0]) }));
      out.push(celdas);
    }
  }
  return out;
}
/** El formato de letra para escribir en una celda vacía: el de su propio párrafo o el de otra celda con texto. */
function formato(celda, vecinas) {
  const p = celda.xml.match(/<w:pPr>[\s\S]*?<w:rPr>([\s\S]*?)<\/w:rPr>[\s\S]*?<\/w:pPr>/);
  if (p) return `<w:rPr>${p[1]}</w:rPr>`;
  for (const v of vecinas) { const r = v.xml.match(/<w:r>\s*(<w:rPr>[\s\S]*?<\/w:rPr>)\s*<w:t/); if (r && v.txt) return r[1]; }
  return "";
}
/** La forma del párrafo (centrado, márgenes…) de otra celda de la fila que ya tenga texto. */
function parrafo(vecinas) {
  for (const v of vecinas) { if (!v.txt) continue; const m = v.xml.match(/<w:p[ >][\s\S]*?(<w:pPr>[\s\S]*?<\/w:pPr>)/); if (m) return m[1]; }
  return "";
}
function escribir(celda, valor, rPr, pPr = "") {
  const run = `<w:r>${rPr}<w:t xml:space="preserve">${escXml(valor)}</w:t></w:r>`;
  let x = celda.xml.replace(/<w:r>[\s\S]*?<\/w:r>|<w:r [\s\S]*?<\/w:r>/g, "");
  if (pPr) { x = x.replace(/(<w:p[ >][\s\S]*?)<w:pPr>[\s\S]*?<\/w:pPr>/, "$1"); x = x.replace(/<w:p( [^>]*)?>/, (m) => m + pPr); }
  if (/<w:p\/>/.test(x)) x = x.replace(/<w:p\/>/, `<w:p>${pPr}${run}</w:p>`);
  else if (/<w:p[ >][\s\S]*?<\/w:p>/.test(x)) x = x.replace(/(<w:p[ >][\s\S]*?)(<\/w:p>)/, `$1${run}$2`);
  else x = x.replace("</w:tc>", `<w:p>${run}</w:p></w:tc>`);
  return x;
}
/** Busca las dos filas de un territorio: arriba [núm, última, 4 nombres], abajo [.., .., 8 fechas]. */
function territorio(F, numero) {
  for (let i = 0; i + 1 < F.length; i++) {
    const a = F[i];
    if (a.length >= 3 && /^\d{1,4}$/.test(a[0].txt) && Number(a[0].txt) === Number(numero)) {
      const b = F[i + 1];
      return { arriba: a, abajo: b, desplaz: b.length - (a.length - 2) * 2, huecos: a.length - 2 };
    }
  }
  return null;
}
function aplicar(xml, cambios) {
  for (const c of cambios.sort((p, q) => q.celda.ini - p.celda.ini)) xml = xml.slice(0, c.celda.ini) + c.nuevo + xml.slice(c.celda.fin);
  return xml;
}

/** Apunta una entrega: el nombre en el primer «Asignado a» libre del territorio y la fecha debajo.
 *  Devuelve el XML nuevo. Si la fila ya está llena, lanza un error con codigo "llena". */
export function apuntarEntrega(xml, numero, hermano, fecha) {
  const F = filas(xml), tr = territorio(F, numero);
  if (!tr) throw Object.assign(new Error(`El territorio ${numero} no está en el S-13 del Drive.`), { codigo: "no-esta" });
  for (let k = 0; k < tr.huecos; k++) {
    const nom = tr.arriba[2 + k], asig = tr.abajo[tr.desplaz + 2 * k], comp = tr.abajo[tr.desplaz + 2 * k + 1];
    if (!nom || !asig) break;
    if (nom.txt || asig.txt || (comp && comp.txt)) continue;
    return aplicar(xml, [
      { celda: nom, nuevo: escribir(nom, hermano, formato(nom, tr.arriba), parrafo(tr.arriba.slice(2))) },
      { celda: asig, nuevo: escribir(asig, fechaS13(fecha), formato(asig, tr.abajo), parrafo(tr.abajo.slice(tr.desplaz))) },
    ]);
  }
  throw Object.assign(new Error(`La fila del territorio ${numero} está llena en el S-13 del Drive.`), { codigo: "llena" });
}
/** Apunta una devolución: la fecha en «Fecha en que se completó» de la última entrega sin devolver de ese territorio
 *  (mejor la de ese hermano). */
export function apuntarDevolucion(xml, numero, hermano, fecha) {
  const F = filas(xml), tr = territorio(F, numero);
  if (!tr) throw Object.assign(new Error(`El territorio ${numero} no está en el S-13 del Drive.`), { codigo: "no-esta" });
  let elegido = -1;
  for (let k = 0; k < tr.huecos; k++) {
    const nom = tr.arriba[2 + k], asig = tr.abajo[tr.desplaz + 2 * k], comp = tr.abajo[tr.desplaz + 2 * k + 1];
    if (!nom || !comp) break;
    if ((nom.txt || (asig && asig.txt)) && !comp.txt) {
      if (elegido < 0 || clave(nom.txt) === clave(hermano)) elegido = k;
    }
  }
  if (elegido < 0) throw Object.assign(new Error(`No hay ninguna entrega sin devolver del ${numero} en el S-13 del Drive.`), { codigo: "sin-abierta" });
  const comp = tr.abajo[tr.desplaz + 2 * elegido + 1];
  return aplicar(xml, [{ celda: comp, nuevo: escribir(comp, fechaS13(fecha), formato(comp, tr.abajo), parrafo(tr.abajo.slice(tr.desplaz))) }]);
}

// ---------------------------------------------------------------- volver a montar el .docx con el document.xml nuevo
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
async function desinflar(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
/** El mismo .zip con un archivo cambiado (los demás se copian tal cual, byte a byte). */
export async function cambiarEnZip(u8, nombre, nuevo) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let fin = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error("no es un archivo .zip");
  const total = dv.getUint16(fin + 10, true);
  let p = dv.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  const partes = [], centrales = [];
  let off = 0;
  const comprimido = await desinflar(nuevo), crc = crc32(nuevo);
  for (let k = 0; k < total; k++) {
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true);
    const n = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    const central = u8.slice(p, p + 46 + ln + le + lc);
    const local = dv.getUint32(p + 42, true);
    const lnL = dv.getUint16(local + 26, true), leL = dv.getUint16(local + 28, true);
    const tam = dv.getUint32(p + 20, true);
    const cd = new DataView(central.buffer);
    if (n === nombre) {
      const cab = u8.slice(local, local + 30 + lnL + leL), cv = new DataView(cab.buffer);
      cv.setUint16(6, cv.getUint16(6, true) & ~0x0008, true);   // sin «data descriptor»
      cv.setUint16(8, 8, true); cv.setUint32(14, crc, true); cv.setUint32(18, comprimido.length, true); cv.setUint32(22, nuevo.length, true);
      cd.setUint16(8, cd.getUint16(8, true) & ~0x0008, true);
      cd.setUint16(10, 8, true); cd.setUint32(16, crc, true); cd.setUint32(20, comprimido.length, true); cd.setUint32(24, nuevo.length, true);
      cd.setUint32(42, off, true);
      partes.push(cab, comprimido); off += cab.length + comprimido.length;
    } else {
      // la cabecera local, los datos y, si lo lleva, el «data descriptor» (se copia todo hasta el siguiente archivo)
      let fin2 = local + 30 + lnL + leL + tam;
      if (dv.getUint16(local + 6, true) & 0x0008) fin2 += dv.getUint32(fin2, true) === 0x08074b50 ? 16 : 12;
      const trozo = u8.subarray(local, fin2);
      cd.setUint32(42, off, true);
      partes.push(trozo); off += trozo.length;
    }
    centrales.push(central);
    p += 46 + ln + le + lc;
  }
  const inicioCentral = off;
  let tamCentral = 0;
  for (const c of centrales) { partes.push(c); tamCentral += c.length; }
  const eocd = u8.slice(fin, fin + 22 + dv.getUint16(fin + 20, true)), ev = new DataView(eocd.buffer);
  ev.setUint32(12, tamCentral, true); ev.setUint32(16, inicioCentral, true);
  partes.push(eocd);
  const out = new Uint8Array(partes.reduce((a, x) => a + x.length, 0));
  let i = 0; for (const x of partes) { out.set(x, i); i += x.length; }
  return out;
}
/** Abre el .docx, aplica el cambio al document.xml y devuelve el .docx nuevo. */
export async function cambiarDocx(u8, fn) {
  const doc = leerZip(u8).find((f) => f.nombre === "word/document.xml");
  if (!doc) throw new Error("no es un documento de Word (.docx)");
  const xml = new TextDecoder().decode(await doc.bytes());
  const nuevo = fn(xml);
  return cambiarEnZip(u8, "word/document.xml", new TextEncoder().encode(nuevo));
}

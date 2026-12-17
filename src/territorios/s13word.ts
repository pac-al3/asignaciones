// El S-13 en Word (.docx), con la misma forma que el impreso: para descargarlo y subirlo al Drive cuando haga falta.
// Sin pantalla: se prueba con node (pruebas/territorios.test.mjs).

const esc = (s: any) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ANCHO = { num: 620, ult: 960, fecha: 1078 };          // en veinteavos de punto (twips); total ≈ 10200 (A4 con márgenes de 1,5 cm)

/** @param {string | number} txt @param {{ ancho?: number, span?: number, vmerge?: string, negrita?: boolean, tam?: number, fondo?: string, centro?: boolean, junto?: boolean }} [opciones] */
function celda(txt: string | number, { ancho, span = 1, vmerge = "", negrita = false, tam = 16, fondo = "", centro = true, junto = false }: { ancho?: number; span?: number; vmerge?: string; negrita?: boolean; tam?: number; fondo?: string; centro?: boolean; junto?: boolean; } = {}) {
  const pr = [`<w:tcW w:w="${ancho}" w:type="dxa"/>`];
  if (span > 1) pr.push(`<w:gridSpan w:val="${span}"/>`);
  if (vmerge) pr.push(vmerge === "inicio" ? `<w:vMerge w:val="restart"/>` : `<w:vMerge/>`);
  if (fondo) pr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${fondo}"/>`);
  pr.push(`<w:vAlign w:val="center"/>`);
  const rpr = `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${negrita ? "<w:b/>" : ""}<w:sz w:val="${tam}"/><w:szCs w:val="${tam}"/></w:rPr>`;
  const run = txt ? `<w:r>${rpr}<w:t xml:space="preserve">${esc(txt)}</w:t></w:r>` : "";
  return `<w:tc><w:tcPr>${pr.join("")}</w:tcPr><w:p><w:pPr>${junto ? "<w:keepNext/>" : ""}<w:spacing w:before="0" w:after="0"/>${centro ? '<w:jc w:val="center"/>' : ""}${rpr}</w:pPr>${run}</w:p></w:tc>`;
}
const fila = (celdas: any, { cabecera = false, alto = 300 }: { cabecera?: boolean; alto?: number; } = {}) =>
  `<w:tr><w:trPr><w:cantSplit/>${cabecera ? "<w:tblHeader/>" : ""}<w:trHeight w:val="${alto}"/></w:trPr>${celdas.join("")}</w:tr>`;
const parrafo = (txt: any, { negrita = false, tam = 20, centro = false, antes = 0, despues = 120 }: { negrita?: boolean; tam?: number; centro?: boolean; antes?: number; despues?: number; } = {}) =>
  `<w:p><w:pPr><w:spacing w:before="${antes}" w:after="${despues}"/>${centro ? '<w:jc w:val="center"/>' : ""}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${negrita ? "<w:b/>" : ""}<w:sz w:val="${tam}"/><w:szCs w:val="${tam}"/></w:rPr><w:t xml:space="preserve">${esc(txt)}</w:t></w:r></w:p>`;

/** El document.xml del S-13. filas: de terr.filasS13 · fechaTxt: «2026-08-03» → «03-08-26». */
export function documentoS13(filas: any, anio: any, { fechaTxt = (x: any) => x || "", congregacion = "" }: { fechaTxt?: (x: any) => any; congregacion?: string; } = {}) {
  const gris = "EDEDED", F = ANCHO.fecha;
  const cab = [
    fila([celda("Núm. de terr.", { ancho: ANCHO.num, vmerge: "inicio", negrita: true, tam: 14, fondo: gris }),
      celda("Última fecha en que se completó*", { ancho: ANCHO.ult, vmerge: "inicio", negrita: true, tam: 14, fondo: gris }),
      ...[0, 1, 2, 3].map(() => celda("Asignado a", { ancho: 2 * F, span: 2, negrita: true, tam: 16, fondo: gris }))], { cabecera: true }),
    fila([celda("", { ancho: ANCHO.num, vmerge: "sigue", fondo: gris }), celda("", { ancho: ANCHO.ult, vmerge: "sigue", fondo: gris }),
      ...[0, 1, 2, 3].flatMap(() => [celda("Fecha en que se asignó", { ancho: F, negrita: true, tam: 12, fondo: gris }),
        celda("Fecha en que se completó", { ancho: F, negrita: true, tam: 12, fondo: gris })])], { cabecera: true }),
  ];
  const cuerpo = filas.flatMap((f: any) => {
    const a = [0, 1, 2, 3].map((k) => f.asigs[k] || null);
    return [
      fila([celda(String(f.numero).padStart(2, "0"), { ancho: ANCHO.num, vmerge: "inicio", negrita: true, tam: 20, junto: true }),
        celda(fechaTxt(f.ultima), { ancho: ANCHO.ult, vmerge: "inicio", tam: 17, junto: true }),
        ...a.map((r) => celda(r ? r.hermano : "", { ancho: 2 * F, span: 2, tam: 17, junto: true }))]),
      fila([celda("", { ancho: ANCHO.num, vmerge: "sigue" }), celda("", { ancho: ANCHO.ult, vmerge: "sigue" }),
        ...a.flatMap((r) => [celda(r ? fechaTxt(r.asignado) : "", { ancho: F, tam: 17 }), celda(r ? fechaTxt(r.completado) : "", { ancho: F, tam: 17 })])]),
    ];
  });
  const grid = [ANCHO.num, ANCHO.ult, ...Array(8).fill(F)].map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const borde = (n: any) => `<w:${n} w:val="single" w:sz="6" w:space="0" w:color="000000"/>`;
  const tabla = `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:jc w:val="center"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(borde).join("")}</w:tblBorders>
    <w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="40" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${cab.join("")}${cuerpo.join("")}</w:tbl>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
${parrafo("REGISTRO DE ASIGNACIÓN DE TERRITORIO", { negrita: true, tam: 26, centro: true })}
${parrafo(`Año de servicio: ${anio}-${anio + 1}${congregacion ? "        Congregación " + congregacion : ""}`, { tam: 20, despues: 160 })}
${tabla}
${parrafo("*Cuando comience una nueva hoja, anote en esta columna la última fecha en que cada territorio se completó.", { tam: 14, antes: 80 })}
${parrafo("S-13-S", { tam: 14 })}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>
</w:body></w:document>`;
}

// ---------------------------------------------------------------- un .zip sencillo (sin comprimir: Word lo abre igual)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8: any) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function zip(archivos: any) {
  const enc = new TextEncoder(), locales = [], centrales = [];
  let off = 0;
  for (const [nombre, contenido] of archivos) {
    const n = enc.encode(nombre), d = typeof contenido === "string" ? enc.encode(contenido) : contenido, crc = crc32(d);
    const l = new Uint8Array(30 + n.length), lv = new DataView(l.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, d.length, true); lv.setUint32(22, d.length, true); lv.setUint16(26, n.length, true);
    l.set(n, 30);
    const c = new Uint8Array(46 + n.length), cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, d.length, true); cv.setUint32(24, d.length, true); cv.setUint16(28, n.length, true);
    cv.setUint32(42, off, true); c.set(n, 46);
    locales.push(l, d); centrales.push(c); off += l.length + d.length;
  }
  const tamC = centrales.reduce((a, x) => a + x.length, 0);
  const e = new Uint8Array(22), ev = new DataView(e.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, archivos.length, true); ev.setUint16(10, archivos.length, true);
  ev.setUint32(12, tamC, true); ev.setUint32(16, off, true);
  const partes = [...locales, ...centrales, e], out = new Uint8Array(partes.reduce((a, x) => a + x.length, 0));
  let i = 0; for (const x of partes) { out.set(x, i); i += x.length; }
  return out;
}
/** El S-13 en Word, listo para descargar. */
export function generarS13Word(filas: any, anio: any, opciones: {} = {}) {
  return zip([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/document.xml", documentoS13(filas, anio, opciones)],
  ]);
}

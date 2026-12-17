// 1.0.98 Abrir un archivo con una lista (Excel, LibreOffice, CSV, Word, PDF, RTF, texto o foto) y sacar sus tablas
// o su texto. Todo se lee dentro del dispositivo: el archivo no sale de él.
import * as T from "./tablas.js";
import { leerZip, tablasDeWord } from "../territorios/terr.js";
import { textoDocx, textoRtf } from "../discursos/discursos-datos.js";
export const ACEPTA = ".xlsx,.xlsm,.ods,.csv,.tsv,.txt,.docx,.odt,.pdf,.rtf,.xls,.doc,.jpg,.jpeg,.png,.webp,image/*";
/** Texto de un PDF, una línea por renglón y un tabulador donde hay un hueco grande (columnas de una tabla). */
export async function textoPdf(u8) {
    const { pdfjs } = await import("./pdfs.js");
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: u8.slice(0) }).promise;
    let out = "";
    for (let i = 1; i <= doc.numPages; i++) {
        const c = await (await doc.getPage(i)).getTextContent();
        let y = null, finX = null;
        for (const it of c.items) {
            const yy = it.transform ? Math.round(it.transform[5]) : y;
            const x = it.transform ? it.transform[4] : null;
            const alto = Math.abs((it.transform || [])[3] || it.height || 10) || 10;
            if (y !== null && yy !== null && Math.abs(yy - y) > 2)
                out += "\n";
            else if (y !== null && out && !/[\s\t]$/.test(out))
                out += x !== null && finX !== null && x - finX > alto * 1.6 ? "\t" : (it.str.startsWith(" ") ? "" : " ");
            out += it.str;
            y = yy;
            if (x !== null && it.str)
                finX = x + (it.width || 0);
            if (it.hasEOL) {
                out += "\n";
                y = null;
                finX = null;
            }
        }
        out += "\f";
    }
    return out;
}
async function pdfEscaneado(u8, progreso) {
    const { renderizar } = await import("./pdfs.js");
    const O = await import("./ocr.js");
    const hojas = (await renderizar(u8, 1800)).slice(0, 6);
    let txt = "";
    for (const [i, cv] of hojas.entries())
        txt += (await O.textoDeImagen(cv, (p) => progreso && progreso((i + p) / hojas.length))) + "\n";
    return txt;
}
/**
 * Lee un archivo y devuelve { hojas: [[fila, …]], texto } (las tablas que tenga y su texto).
 * Lanza un Error con .motivo = "xls" | "doc" | "vacio" si no se puede leer.
 */
export async function leerLista(archivo, progreso) {
    const nombre = archivo.name || "";
    const ext = (nombre.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || "";
    const u8 = new Uint8Array(await archivo.arrayBuffer());
    const esZip = u8[0] === 0x50 && u8[1] === 0x4b;
    const fallo = (motivo) => Object.assign(new Error(motivo), { motivo });
    let hojas = [], texto = "";
    if (esZip) {
        const z = leerZip(u8);
        const leer = async (n) => { const f = z.find((x) => x.nombre === n); return f ? T.decodificar(await f.bytes()) : ""; };
        if (z.some((x) => x.nombre === "xl/workbook.xml"))
            hojas = await T.hojasXlsx(leer);
        else if (z.some((x) => x.nombre === "word/document.xml")) {
            const xml = await leer("word/document.xml");
            hojas = tablasDeWord(xml).filter((t) => t.length > 1);
            texto = textoDocx(xml);
        }
        else if (z.some((x) => x.nombre === "content.xml")) {
            const xml = await leer("content.xml");
            hojas = T.hojasOds(xml);
            texto = T.desXml(xml.replace(/<\/text:(p|h)>/g, "\n").replace(/<text:tab\/>/g, "\t").replace(/<[^>]+>/g, ""));
        }
    }
    else if (u8[0] === 0xd0 && u8[1] === 0xcf)
        throw fallo(ext === "doc" ? "doc" : "xls"); // Excel 97 / Word 97
    else if (ext === "pdf" || (u8[0] === 0x25 && u8[1] === 0x50)) {
        texto = await textoPdf(u8);
        if (texto.replace(/\s/g, "").length < 20)
            texto = await pdfEscaneado(u8, progreso);
    }
    else if ((archivo.type || "").startsWith("image/") || /^(jpe?g|png|webp|heic|gif|bmp)$/.test(ext)) {
        const O = await import("./ocr.js");
        texto = await O.textoDeImagen(archivo, progreso);
    }
    else {
        const s = T.decodificar(u8);
        if (ext === "rtf" || s.startsWith("{\\rtf"))
            texto = textoRtf(s);
        else if (ext === "csv" || ext === "tsv" || /[;\t,]/.test(s.split(/\r?\n/)[0] || "")) {
            hojas = [T.filasCsv(s)];
            texto = s;
        }
        else
            texto = s;
    }
    if (!hojas.length && !texto.trim())
        throw fallo("vacio");
    return { hojas, texto };
}

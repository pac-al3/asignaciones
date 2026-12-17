// 1.0.98 Leer tablas y listas de archivos (Excel, LibreOffice, CSV, Word, PDF, texto) sin DOM, para poder probarlo en Node.
// Lo usan Discursos (oradores) y Hermanos (añadir hermanos desde un archivo).
import { clave } from "./logica.js";
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const desXml = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === "#"
    ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m));
/** Bytes de un archivo de texto → texto. Excel guarda los CSV en Windows-1252 (las ñ y tildes salían rotas). */
export function decodificar(u8) {
    if (u8[0] === 0xff && u8[1] === 0xfe)
        return new TextDecoder("utf-16le").decode(u8.subarray(2));
    if (u8[0] === 0xfe && u8[1] === 0xff)
        return new TextDecoder("utf-16be").decode(u8.subarray(2));
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(u8).replace(/^\uFEFF/, "");
    }
    catch {
        return new TextDecoder("windows-1252").decode(u8);
    }
}
/** Filas de un .csv o texto separado por ; , o tabulador (el separador se mira en las primeras líneas, no solo en la primera). */
export function filasCsv(txt) {
    const l = String(txt).replace(/^\uFEFF/, "").split(/\r?\n/).filter((x) => x.trim());
    const cuenta = (x, s) => { let n = 0, q = false; for (const c of x) {
        if (c === '"')
            q = !q;
        else if (c === s && !q)
            n++;
    } return n; };
    const muestra = l.slice(0, 15);
    const sep = [";", "\t", ","].map((s) => /** @type {[string, number]} */ [s, muestra.filter((x) => cuenta(x, s) > 0).length * 1000 + muestra.reduce((a, x) => a + cuenta(x, s), 0)])
        .sort((a, b) => b[1] - a[1])[0][0];
    return l.map((x) => {
        const r = [];
        let cur = "", q = false;
        for (let i = 0; i < x.length; i++) {
            const c = x[i];
            if (c === '"') {
                if (q && x[i + 1] === '"') {
                    cur += '"';
                    i++;
                }
                else
                    q = !q;
            }
            else if (c === sep && !q) {
                r.push(cur);
                cur = "";
            }
            else
                cur += c;
        }
        r.push(cur);
        return r.map((s) => s.trim());
    });
}
/** Un número de Excel sin decimales de más («17.000000000000004» → «17»). */
const numLimpio = (v) => (/^-?\d+\.\d+(e-?\d+)?$/i.test(v) && Math.abs(Number(v) - Math.round(Number(v))) < 1e-9 ? String(Math.round(Number(v))) : v);
/** Filas de una hoja de un .xlsx (con los archivos de dentro ya leídos: la hoja y sharedStrings). */
export function filasXlsx(hojaXml, compartidasXml = "") {
    const compartidas = [...String(compartidasXml).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => desXml([...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("")));
    const filas = [];
    // ojo: las filas vacías pueden venir como <row r="5"/>
    for (const fm of String(hojaXml).matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const fila = [];
        for (const cm of (fm[1] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
            const at = cm[1], dentro = cm[2] || "";
            const ref = (at.match(/r="([A-Z]+)\d+"/) || [])[1];
            const col = ref ? [...ref].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) - 1 : fila.length;
            const tipo = (at.match(/t="(\w+)"/) || [])[1];
            const v = (dentro.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
            let x = "";
            if (tipo === "s")
                x = compartidas[Number(v)] ?? "";
            else if (tipo === "inlineStr")
                x = desXml([...dentro.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((y) => y[1]).join(""));
            else if (tipo === "b")
                x = v === "1" ? "sí" : "";
            else
                x = v != null ? numLimpio(desXml(v)) : "";
            fila[col] = String(x).trim();
        }
        filas.push(Array.from(fila, (x) => x ?? ""));
    }
    return filas;
}
/** Las hojas de un .xlsx en el orden del libro. leer(nombre) devuelve el texto de un archivo de dentro (o ""). */
export async function hojasXlsx(leer) {
    const libro = await leer("xl/workbook.xml"), rels = await leer("xl/_rels/workbook.xml.rels");
    const compartidas = await leer("xl/sharedStrings.xml");
    const destino = Object.fromEntries([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [(m[0].match(/Id="([^"]+)"/) || [])[1], (m[0].match(/Target="([^"]+)"/) || [])[1]]));
    let rutas = [...libro.matchAll(/<sheet\b[^>]*>/g)].map((m) => destino[(m[0].match(/r:id="([^"]+)"/) || [])[1]])
        .filter(Boolean).map((r) => r.replace(/^\/?(xl\/)?/, "xl/"));
    if (!rutas.length)
        rutas = ["xl/worksheets/sheet1.xml"];
    const hojas = [];
    for (const r of rutas) {
        const xml = await leer(r);
        if (xml)
            hojas.push(filasXlsx(xml, compartidas));
    }
    return hojas.filter((h) => h.some((f) => f.some((c) => c)));
}
/** Las hojas de un .ods (LibreOffice): content.xml → [[filas]]. */
export function hojasOds(xml) {
    const hojas = [];
    const txt = (s) => desXml((s.match(/<text:p\b[^>]*?(?:\/>|>[\s\S]*?<\/text:p>)/g) || [])
        .map((p) => p.replace(/<text:s\b[^>]*\/>/g, " ").replace(/<text:tab\/>/g, " ").replace(/<[^>]+>/g, "")).join(" ")).trim();
    for (const tm of String(xml).matchAll(/<table:table\b[^>]*>([\s\S]*?)<\/table:table>/g)) {
        const filas = [];
        for (const fm of tm[1].matchAll(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g)) {
            const fila = [];
            for (const cm of (fm[2] || "").matchAll(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
                const rep = Math.min(Number((cm[1].match(/number-columns-repeated="(\d+)"/) || [])[1] || 1), 60);
                const val = (cm[1].match(/office:value="([^"]+)"/) || [])[1];
                const x = cm[2] ? txt(cm[2]) : "";
                for (let i = 0; i < rep && fila.length < 200; i++)
                    fila.push(x || (val ? numLimpio(val) : ""));
            }
            while (fila.length && !fila[fila.length - 1])
                fila.pop();
            const rep = fila.length ? Math.min(Number((fm[1].match(/number-rows-repeated="(\d+)"/) || [])[1] || 1), 500) : 1;
            for (let i = 0; i < rep; i++)
                filas.push(fila.slice());
        }
        if (filas.some((f) => f.some((c) => c)))
            hojas.push(filas);
    }
    return hojas;
}
// ---------------------------------------------------------------- cabeceras
/** Texto de cabecera sin tildes ni mayúsculas. */
export const cabNorm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[:*]+$/, "").replace(/\s+/g, " ").trim();
/** Qué es cada columna por su cabecera (castellano, valenciano e inglés). */
export function rolCab(c) {
    const s = cabNorm(c);
    if (!s || s.length > 40)
        return "";
    if (/^(apellidos?|cognoms?|last ?name|surname|family name|primer apellido|segundo apellido)$/.test(s))
        return "apellidos";
    if (/^(nombre|nom|name|first ?name|given name|nombre de pila)$/.test(s))
        return "nombre";
    if (/^(nombre|nom|name)\b|nombre completo|full name|^hermanos?$|^germans?$|^hermano\/a$|^oradore?s?$|^ponentes?$|^speakers?$|^publicador(es|as?)?$|^persona$/.test(s))
        return "nombre";
    if (/congrega/.test(s))
        return "cong";
    if (/tel[eè]?f|^tlf|^tfno|movil|mobil|phone|whatsapp|celular/.test(s))
        return "tel";
    if (/correo|e-?mail|^mail/.test(s))
        return "correo";
    if (/^(sexo|sex|genero|gender|h ?\/ ?m|m ?\/ ?f)$/.test(s))
        return "sexo";
    if (/^(anciano|ancianos|elder|elders|ancia)$/.test(s))
        return "anciano";
    if (/^(siervo|siervos|siervo ministerial|siervos ministeriales|sm|ms|ministerial servant|servent ministerial)$/.test(s))
        return "siervo";
    if (/bautiz|bateig|batejat|baptiz|baptis/.test(s))
        return "bautizado";
    if (/privilegio|nombramiento|cargo|appointment|privilege|^tipo$|categoria|^estado$/.test(s))
        return "privilegio";
    if (/t[ií]tulo|^titol|^tema$|^title$/.test(s))
        return "titulo";
    if (/fecha|^ultima|^ultimo|cuando|^date$|^data$|last given/.test(s))
        return "fecha";
    if (/bosquejo|discurs|outline|talk|esquema|preparad/.test(s))
        return /^(n[ºo°.]* ?(de )?)?(bosquejo|discurso|outline|talk)$/.test(s) ? "bosq1" : "bosq";
    if (/^(n[ºo°.]*|num(ero)?\.?|#|no\.?|n\.?º|orden|numero de orden)$/.test(s))
        return "num";
    if (/nota|observ|comentario|direcci|edad|grupo|precursor|pioneer|address|notes|age/.test(s))
        return "otro";
    return "";
}
/** La fila de cabecera (de las 10 primeras): la que tiene más cabeceras conocidas (al menos 2, o una de nombre). */
export function filaCabecera(filas) {
    let mejor = -1, puntos = 0;
    filas.slice(0, 10).forEach((f, i) => {
        const roles = f.map(rolCab).filter(Boolean);
        const p = roles.length + (roles.includes("nombre") ? 1 : 0);
        const vale = roles.length >= 2 || (roles.includes("nombre") && f.filter((c) => String(c).trim()).length >= 1);
        if (vale && p > puntos) {
            mejor = i;
            puntos = p;
        }
    });
    return mejor;
}
// ---------------------------------------------------------------- nombres
const SIN = /[\p{L}]{2,}/u;
/** «PÉREZ GARCÍA, Juan» → «Juan Pérez García»; quita «Hno.», «Hna.»; mayúsculas → normales. */
export function limpiarNombre(s) {
    let x = String(s || "").replace(/\s+/g, " ").trim().replace(/^\d{1,4}\s*[.)\-–]\s*|^\d{1,3}\s+(?=\p{L})/u, "");
    x = x.replace(/^(hno|hna|hermano|hermana|herm|sr|sra|srta|bro|sis|germ[aà]|germana)\.?\s+/i, "");
    const m = x.match(/^([^,]+),\s*([^,]+)$/);
    if (m && SIN.test(m[1]) && SIN.test(m[2]))
        x = `${m[2]} ${m[1]}`;
    return x.split(" ").map((w) => (w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase()
        ? w[0] + w.slice(1).toLowerCase() : w)).join(" ").replace(/\s+/g, " ").trim();
}
/** ¿Parece un nombre de persona? (letras, de 1 a 6 palabras, sin @ ni muchas cifras). */
export function pareceNombre(s) {
    const x = String(s || "").trim();
    if (!SIN.test(x) || /@|https?:|www\./i.test(x) || /\d{3,}/.test(x))
        return false;
    const w = x.split(/\s+/);
    return w.length <= 7 && w.filter((p) => SIN.test(p)).length >= 1;
}
const HERMANAS_NO_A = new Set(["carmen", "isabel", "pilar", "raquel", "mercedes", "dolores", "rocio", "consuelo", "ines", "beatriz", "ruth", "rut",
    "esther", "ester", "noemi", "belen", "rosario", "abigail", "miriam", "lourdes", "nieves", "montserrat", "sol", "luz", "angeles", "remedios",
    "amparo", "asuncion", "concepcion", "encarnacion", "soledad", "trinidad", "maribel", "mabel", "araceli", "milagros", "inmaculada", "carol",
    "raquel", "judith", "edith", "ivonne", "noelia", "nuria", "jasmin", "yasmin", "lidia", "elisabet", "elizabeth", "isabel", "sarai", "sara",
    "sharon", "karen", "evelyn", "lilian", "marisol", "maite", "iris", "abril", "flor", "estel", "merce", "rosel", "anabel", "cristel", "chloe", "naomi", "mari", "pili", "loli", "conchi", "encarni"]);
const HERMANOS_EN_A = new Set(["bautista", "elias", "jeremias", "isaias", "josua", "joshua", "luca", "borja", "nicola",
    "jonas", "tomas", "matias", "zacarias", "nehemias", "mattia", "ezra", "kaleb", "josep", "jordi"]);
/** Hermano («H») o hermana («M») según el primer nombre (es una suposición: se revisa antes de guardar). */
export function sexoPorNombre(nombre) {
    const p = clave(String(nombre || "").split(/\s+/)[0] || "");
    if (!p)
        return "";
    if (/^(maria|mª|ma)$/.test(p))
        return "M";
    if (HERMANAS_NO_A.has(p))
        return "M";
    if (HERMANOS_EN_A.has(p))
        return "H";
    return /a$/.test(p) ? "M" : "H";
}
// ---------------------------------------------------------------- hermanos desde una tabla o un texto
const SI = (s) => /^(s[ií]|si|x|✓|✔|yes|y|true|verdadero|1|vertader)$/i.test(String(s || "").trim());
/** Qué privilegio y sexo dice un texto («Anciano», «Siervo ministerial», «Publicadora bautizada», «Estudiante»…). */
export function privilegioDe(s) {
    const x = cabNorm(s);
    const r = { privilegio: "", sexo: "" };
    if (!x)
        return r;
    if (/^anciano|\belder\b|^ancia/.test(x))
        return { privilegio: "anciano", sexo: "H" };
    if (/siervo|^sm$|^ms$|ministerial servant|servent/.test(x))
        return { privilegio: "siervo", sexo: "H" };
    if (/estudiante|bible student|estudiant/.test(x))
        r.privilegio = "estudiante";
    else if (/no bautiz|sin bautiz|unbaptiz|no batejat|^npnb|^pnb$/.test(x))
        r.privilegio = "no_bautizado";
    else if (/bautiz|baptiz|batejat|^pb$|precursor|pioneer|publicador|publisher/.test(x))
        r.privilegio = "bautizado";
    if (/hermanas?\b|publicadoras?|bautizadas|precursoras|\bmujer|female|germana|batejada/.test(x))
        r.sexo = "M";
    else if (/hermanos?\b|publicadores?\b|bautizados|precursores|\bvaron|hombre|\bmale\b|germans?\b|batejats?/.test(x))
        r.sexo = "H";
    return r;
}
const sexoCelda = (s, ingles) => {
    const x = cabNorm(s);
    if (/^(h|hermano|varon|hombre|masculino|male|home|germa|v)$/.test(x))
        return "H";
    if (/^(f|hermana|mujer|femenino|female|dona|germana)$/.test(x))
        return "M";
    if (x === "m")
        return ingles ? "H" : "M";
    return "";
};
const telDe = (s) => { const x = String(s || "").replace(/[^\d+]/g, ""); return x.replace(/\D/g, "").length >= 6 ? x : ""; };
/** Un título de apartado de una lista («Ancianos», «Hermanas», «Grupo 2»…): qué se sabe de los que vienen debajo, o null. */
export function apartadoDe(linea) {
    const x = cabNorm(linea).replace(/[\s:.\-–—()0-9]+$/, "");
    if (!x || x.split(" ").length > 5)
        return null;
    if (/^(ancianos|elders|ancians)$/.test(x))
        return { privilegio: "anciano", sexo: "H" };
    if (/^(siervos( ministeriales)?|ministerial servants|servents ministerials)$/.test(x))
        return { privilegio: "siervo", sexo: "H" };
    if (/^(publicador[ae]s|precursor[ae]s|estudiantes?)( (regulares|auxiliares|no bautizad[oa]s|bautizad[oa]s|de la biblia))*$|^(hermanos|hermanas|varones|mujeres|germans|germanes)$/.test(x)) {
        const r = privilegioDe(x);
        if (/^(hermanas|mujeres|germanes)$/.test(x))
            r.sexo = "M";
        if (/^(hermanos|varones|germans)$/.test(x))
            r.sexo = "H";
        return r;
    }
    if (/^(grupo|grup|group)\b/.test(x))
        return { privilegio: "", sexo: "" };
    return null;
}
/**
 * Hermanos de una tabla (Excel, CSV, tabla de Word): una fila por persona. Entiende columnas de nombre (o nombre y
 * apellidos por separado), sexo, privilegio (o columnas «Anciano», «Siervo», «Bautizado» con una marca) y teléfono.
 * Devuelve [{ nombre, sexo, privilegio, telefono }] (sexo y privilegio vacíos si no se sabe).
 */
export function hermanosDeTabla(filas) {
    filas = filas.map((f) => f.map((c) => String(c ?? "").trim())).filter((f) => f.some(Boolean));
    const out = [];
    if (!filas.length)
        return out;
    const ci = filaCabecera(filas);
    const roles = ci >= 0 ? filas[ci].map(rolCab) : [];
    const ingles = filas.slice(ci + 1).some((f) => roles.some((r, i) => r === "sexo" && /^f$/i.test(f[i])));
    let cNom = roles.indexOf("nombre");
    const cApe = roles.map((r, i) => (r === "apellidos" ? i : -1)).filter((i) => i >= 0);
    if (cNom < 0) {
        // sin cabecera: la columna con más celdas que parecen nombres
        const n = Math.max(...filas.map((f) => f.length));
        let mejor = -1, cuantas = 0;
        for (let i = 0; i < n; i++) {
            const k = filas.filter((f) => pareceNombre(f[i]) && !apartadoDe(f[i])).length;
            if (k > cuantas) {
                cuantas = k;
                mejor = i;
            }
        }
        cNom = mejor;
    }
    if (cNom < 0)
        return out;
    let ctx = { privilegio: "", sexo: "" };
    for (const f of filas.slice(ci + 1)) {
        const llenas = f.filter(Boolean);
        if (llenas.length === 1 && apartadoDe(llenas[0])) {
            ctx = apartadoDe(llenas[0]);
            continue;
        }
        if (ci >= 0 && f.every((c, i) => !c || rolCab(c) === roles[i]))
            continue; // la cabecera repetida (otra página)
        let bruto = f[cNom] || "";
        const ape = cApe.map((i) => f[i]).filter(Boolean).join(" ");
        if (ape)
            bruto = `${bruto} ${ape}`;
        if (!pareceNombre(bruto) || apartadoDe(bruto))
            continue;
        const pre = privilegioDe(bruto.match(/^(hno|hna|hermano|hermana)\.?\s/i)?.[1] || "");
        const nombre = limpiarNombre(bruto);
        if (!nombre)
            continue;
        const h = { nombre, sexo: pre.sexo || ctx.sexo, privilegio: ctx.privilegio, telefono: "" };
        roles.forEach((r, i) => {
            const v = f[i];
            if (!v)
                return;
            if (r === "sexo")
                h.sexo = sexoCelda(v, ingles) || h.sexo;
            else if (r === "privilegio") {
                const p = privilegioDe(v);
                h.privilegio = p.privilegio || h.privilegio;
                h.sexo = p.sexo || h.sexo;
            }
            else if (r === "anciano" && SI(v)) {
                h.privilegio = "anciano";
                h.sexo = "H";
            }
            else if (r === "siervo" && SI(v) && h.privilegio !== "anciano") {
                h.privilegio = "siervo";
                h.sexo = "H";
            }
            else if (r === "bautizado" && !["anciano", "siervo"].includes(h.privilegio)) {
                if (SI(v) || /\d{1,4}[/.-]\d{1,2}|\d{4}/.test(v))
                    h.privilegio = "bautizado";
                else if (/^(no|n|false|falso)$/i.test(v))
                    h.privilegio = "no_bautizado";
            }
            else if (r === "tel" && !h.telefono)
                h.telefono = telDe(v);
        });
        if (!h.telefono)
            for (const c of f)
                if (/^\+?[\d\s().-]{9,}$/.test(c) && !/^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(c) && telDe(c)) {
                    h.telefono = telDe(c);
                    break;
                }
        out.push(h);
    }
    return quitarRepetidos(out);
}
/** Hermanos de un texto (PDF, Word, lista pegada): una persona por línea, con apartados («Ancianos», «Hermanas»…). */
export function hermanosDeTexto(txt) {
    const lineas = String(txt || "").split(/\r?\n|\f/).map((l) => l.replace(/\u00a0/g, " ").trim()).filter(Boolean);
    // si es una tabla (columnas con tabulador o ;), se lee como el Excel
    const filas = lineas.map((l) => l.split(/\t|;|\s{3,}|\s\|\s/).map((c) => c.trim()));
    const conCols = filas.filter((f) => f.filter(Boolean).length >= 2).length;
    if (conCols >= lineas.length * 0.6 && filaCabecera(filas) >= 0)
        return hermanosDeTabla(filas);
    const out = [];
    let ctx = { privilegio: "", sexo: "" };
    for (const l of lineas) {
        const ap = apartadoDe(l);
        if (ap) {
            ctx = ap;
            continue;
        }
        // una línea puede traer varios nombres separados por tabulador o por muchos espacios (listas en columnas)
        for (let trozo of l.split(/\t|\s{3,}/)) {
            trozo = trozo.replace(/\+?\d[\d\s().-]{7,}\d/g, " ").replace(/\S+@\S+/g, " ").replace(/\(([^)]*)\)/g, (m, d) => (privilegioDe(d).privilegio ? ` [${d}] ` : " ")).trim();
            const marca = (trozo.match(/\[([^\]]+)\]/) || [])[1] || "";
            trozo = trozo.replace(/\[[^\]]*\]/g, " ").replace(/[–—|•·*]+/g, " ").replace(/\s+/g, " ").trim();
            if (!pareceNombre(trozo) || /\d/.test(trozo.replace(/^\d{1,4}\s*[.)\-–]?\s*/, "")))
                continue;
            if (/\b(congregaci[oó]n|p[aá]gina|lista|grupo|actualizad|fecha|total|reuni[oó]n|programa|page)\b/i.test(trozo))
                continue;
            const pre = privilegioDe(trozo.match(/^(hno|hna|hermano|hermana)\.?\s/i)?.[1] || "");
            const nombre = limpiarNombre(trozo);
            if (!nombre || nombre.split(" ").length > 6)
                continue;
            const p = privilegioDe(marca);
            out.push({ nombre, sexo: p.sexo || pre.sexo || ctx.sexo, privilegio: p.privilegio || ctx.privilegio, telefono: telDe((l.match(/\+?\d[\d\s().-]{7,}\d/) || [])[0]) });
        }
    }
    return quitarRepetidos(out);
}
function quitarRepetidos(lista) {
    const vistos = new Map();
    for (const h of lista) {
        const k = clave(h.nombre);
        if (!vistos.has(k))
            vistos.set(k, h);
        else {
            const y = vistos.get(k);
            y.sexo ||= h.sexo;
            y.privilegio ||= h.privilegio;
            y.telefono ||= h.telefono;
        }
    }
    return [...vistos.values()];
}

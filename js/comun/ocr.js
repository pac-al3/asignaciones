// Leer una tabla de servicios hecha (foto o captura): se buscan las líneas de la tabla, se lee el texto
// (Tesseract, dentro del propio móvil u ordenador: la imagen no sale del dispositivo) y se casan los nombres
// con los hermanos guardados.
import * as L from "./logica.js";
import * as Sem from "../reunion/semanas.js";
const base = new URL("../../", import.meta.url).href;
/** @type {LectorOCR | null} */
let _worker = null;
function cargarScript(src) {
    return new Promise((ok, mal) => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = ok;
        s.onerror = () => mal(new Error("no se ha podido cargar " + src));
        document.head.appendChild(s);
    });
}
async function lector(progreso) {
    if (!_worker) {
        if (!window.Tesseract)
            await cargarScript(base + "vendor/ocr/tesseract.min.js");
        _worker = await window.Tesseract.createWorker("spa", 1, {
            workerPath: base + "vendor/ocr/worker.min.js",
            corePath: base + "vendor/ocr/",
            langPath: base + "vendor/ocr/",
            workerBlobURL: false,
            logger: (m) => progreso && m.status === "recognizing text" && progreso(m.progress),
        });
        await _worker.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1" });
    }
    return _worker;
}
// ---------------------------------------------------------------- la imagen y sus líneas
export async function imagenDe(archivo) {
    const url = URL.createObjectURL(archivo);
    try {
        const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
        return img;
    }
    finally {
        setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
}
function lienzo(img, ancho) {
    const k = ancho / img.naturalWidth;
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c;
}
function lineas(perfil, umbral) {
    const grupos = [];
    perfil.forEach((v, i) => {
        if (v <= umbral)
            return;
        const g = grupos.at(-1);
        if (g && i - g.at(-1) <= 2)
            g.push(i);
        else
            grupos.push([i]);
    });
    return grupos.map((g) => Math.round((g[0] + g.at(-1)) / 2));
}
/** @typedef {{ t: string, y: number, x: number, alto: number, conf?: number }} PalabraCasilla */
/** @typedef {{ c: number, x0: number, x1: number, y0: number, y1: number, palabras: PalabraCasilla[], lineasY?: { y: number, t: string }[], lineas?: string[], texto: string }} CasillaOCR */
/** Las casillas de la tabla siguiendo sus líneas. @param {HTMLCanvasElement} cv @returns {CasillaOCR[]} */
function casillas(cv) {
    const { width: w, height: h } = cv;
    const d = cv.getContext("2d").getImageData(0, 0, w, h).data;
    const oscuro = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
        const g = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
        oscuro[i] = g < 90 ? 1 : 0;
    }
    const perfX = new Array(w).fill(0);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
            perfX[x] += oscuro[y * w + x];
    const cols = lineas(perfX.map((v) => v / h), 0.45);
    if (cols.length < 3)
        throw new Error("No encuentro las líneas de la tabla.");
    const res = [];
    for (let c = 0; c < cols.length - 1; c++) {
        const x0 = cols[c], x1 = cols[c + 1];
        if (x1 - x0 < 20)
            continue;
        const perfY = [];
        for (let y = 0; y < h; y++) {
            let n = 0;
            for (let x = x0 + 3; x < x1 - 3; x++)
                n += oscuro[y * w + x];
            perfY.push(n / Math.max(1, x1 - x0 - 6));
        }
        const filas = lineas(perfY, 0.75);
        if (!filas.length || filas[0] > 15)
            filas.unshift(0);
        if (h - filas.at(-1) > 15)
            filas.push(h);
        for (let r = 0; r < filas.length - 1; r++) {
            const y0 = filas[r], y1 = filas[r + 1];
            if (y1 - y0 >= 12)
                res.push({ c, x0, x1, y0, y1, palabras: [], texto: "" });
        }
    }
    return res;
}
/** La imagen en blanco y negro, para leer mejor (los colores de fondo molestan). */
function paraLeer(cv) {
    const c = document.createElement("canvas");
    c.width = cv.width;
    c.height = cv.height;
    const x = c.getContext("2d");
    x.drawImage(cv, 0, 0);
    const im = x.getImageData(0, 0, c.width, c.height);
    const d = im.data;
    for (let i = 0; i < d.length; i += 4) {
        // solo lo casi negro es texto (los fondos de color, aunque sean oscuros, tienen algún canal alto)
        const v = Math.max(d[i], d[i + 1], d[i + 2]) < 125 ? 0 : 255;
        d[i] = d[i + 1] = d[i + 2] = v;
    }
    x.putImageData(im, 0, 0);
    return c;
}
/** Borra los restos de las líneas de la tabla que quedan en el borde de una casilla recortada. */
function limpiarBordes(cv) {
    const x = cv.getContext("2d");
    const { width: w, height: h } = cv;
    const im = x.getImageData(0, 0, w, h), d = im.data;
    const negro = (px, py) => d[(py * w + px) * 4] < 128;
    const borrarFila = (py) => { for (let px = 0; px < w; px++)
        d[(py * w + px) * 4] = d[(py * w + px) * 4 + 1] = d[(py * w + px) * 4 + 2] = 255; };
    const borrarCol = (px) => { for (let py = 0; py < h; py++)
        d[(py * w + px) * 4] = d[(py * w + px) * 4 + 1] = d[(py * w + px) * 4 + 2] = 255; };
    for (let py = 0; py < h; py++) {
        let n = 0;
        for (let px = 0; px < w; px++)
            if (negro(px, py))
                n++;
        if (n > w * 0.6)
            borrarFila(py);
    }
    for (let px = 0; px < w; px++) {
        let n = 0;
        for (let py = 0; py < h; py++)
            if (negro(px, py))
                n++;
        if (n > h * 0.6)
            borrarCol(px);
    }
    x.putImageData(im, 0, 0);
}
// ---------------------------------------------------------------- qué dice cada casilla
/** @type {[RegExp, string][]} */
const COLUMNAS = [
    [/ORAC/i, "oracion"], [/ACOMOD/i, "acomodador"], [/MICRO/i, "micros"], [/V[IÍ]DEO|AUDIO|SONIDO/i, "audio"],
    [/PLATAF/i, "plataforma"], [/ATALA|TALAIA|LEC/i, "atalaya"], [/LIMPIE|NETEJA/i, "limpieza"],
];
const MESES_RE = L.MESES.map((m) => L.sinAcentos(m).toLowerCase());
function mesDeTexto(t) {
    const s = L.sinAcentos(t).toLowerCase();
    for (let i = 0; i < 12; i++)
        if (s.includes(MESES_RE[i]))
            return i + 1;
    return null;
}
const DIA_RE = /(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge)\s*(\d{1,2})/i;
const DIA_N = { lunes: 0, martes: 1, miercoles: 2, jueves: 3, viernes: 4, sabado: 5, domingo: 6,
    dilluns: 0, dimarts: 1, dimecres: 2, dijous: 3, divendres: 4, dissabte: 5, diumenge: 6 };
/** Casa un nombre de la tabla («D. López», «J.M. Renovell», «Daniel Prieto») con un hermano guardado. */
export function casarNombre(txt, hs) {
    const limpio = (txt || "").replace(/^\s*[\]|!]\s*\./, "J.").replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ.\s'-]/g, " ").replace(/\s+/g, " ").trim();
    if (limpio.replace(/[.\s]/g, "").length < 3)
        return null;
    const toks = limpio.split(" ");
    const iniciales = [], resto = [];
    for (const tk of toks) {
        if (/^([A-Za-zÁÉÍÓÚÑ]\.)+$/.test(tk))
            iniciales.push(...tk.split(".").filter(Boolean));
        else if (/^[A-ZÁÉÍÓÚÑ]$/.test(tk))
            iniciales.push(tk);
        else
            resto.push(tk);
    }
    const k = (x) => L.clave(x);
    if (iniciales.length && resto.length) {
        const ape = k(resto.join(" "));
        const cands = hs.lista.filter((h) => {
            if (L.deCasada(limpio) !== L.deCasada(h.nombre))
                return false;
            const ps = h.nombre.split(" ");
            if (k(ps[0])[0] !== k(iniciales[0])[0])
                return false;
            const apellidos = k(ps.slice(1).join(" "));
            return apellidos.includes(ape) || ape.split(" ").every((a) => apellidos.split(" ").some((b) => L.ratio(a, b) >= 0.8));
        });
        const hombres = cands.filter((h) => h.sexo === "H");
        const lista = hombres.length ? hombres : cands;
        if (lista.length === 1)
            return lista[0].nombre;
        if (lista.length > 1 && iniciales[1]) {
            const segunda = lista.filter((h) => { const ps = h.nombre.split(" "); return ps[1] && k(ps[1])[0] === k(iniciales[1])[0]; });
            if (segunda.length === 1)
                return segunda[0].nombre;
        }
        if (lista.length)
            return lista[0].nombre;
    }
    // solo el apellido (la inicial no se ha leído): vale si hay un solo hermano con ese apellido
    if (!iniciales.length && resto.length === 1) {
        const ape = k(resto[0]);
        const cands = hs.lista.filter((h) => h.sexo === "H" && k(h.nombre).split(" ").slice(1).includes(ape));
        if (cands.length === 1)
            return cands[0].nombre;
    }
    const [c, como] = L.corregir(hs, limpio);
    return como === "nuevo" ? null : c;
}
/**
 * Lee la tabla. Devuelve {semanas: {miércoles: {oracion, finde:{oracion}, acomodador, micros, audio, plataforma, atalaya}},
 * asambleas: [miércoles], dudas: [texto leído sin casar], meses: [[año, mes]]}.
 * @param {Blob} archivo
 * @param {import("../tipos/dominio.js").Hermanos} hs
 * @param {{ progreso?: (porcentaje: number) => void, hoy?: string, diaFinde?: number, alias?: Record<string, string> }} [opciones]
 */
export async function leerTablaServicios(archivo, hs, { progreso, hoy = L.hoyIso(), diaFinde = 5, alias = {} } = {}) {
    const img = await imagenDe(archivo);
    const cv = lienzo(img, Math.min(2000, Math.max(1400, img.naturalWidth * 1.6)));
    const cajas = casillas(cv);
    const w = await lector(progreso);
    const { data } = await w.recognize(paraLeer(cv));
    for (const p of data.words || []) {
        const cx = (p.bbox.x0 + p.bbox.x1) / 2, cy = (p.bbox.y0 + p.bbox.y1) / 2;
        const caja = cajas.find((c) => cx >= c.x0 && cx <= c.x1 && cy >= c.y0 && cy <= c.y1);
        if (caja && p.text.trim())
            caja.palabras.push({ t: p.text.trim(), y: cy, x: p.bbox.x0, alto: p.bbox.y1 - p.bbox.y0, conf: p.confidence });
    }
    // cada casilla: sus líneas de texto
    for (const c of cajas) {
        const ps = c.palabras.sort((a, b) => a.y - b.y || a.x - b.x);
        const lin = [];
        for (const p of ps) {
            const l = lin.find((x) => Math.abs(x.y - p.y) < Math.max(8, p.alto * 0.6));
            if (l)
                l.p.push(p);
            else
                lin.push({ y: p.y, p: [p] });
        }
        c.lineasY = lin.map((l) => ({ t: l.p.sort((a, b) => a.x - b.x).map((p) => p.t).join(" ").trim(), y: l.y })).filter((l) => l.t);
        c.lineas = c.lineasY.map((l) => l.t);
        c.texto = c.lineas.join(" ");
    }
    // segunda lectura, casilla a casilla y más grande: así no se pierden nombres pequeños o pegados a las líneas
    const nombresCasillas = cajas.filter((c) => c.c > 0 && !COLUMNAS.some(([re]) => re.test(c.texto)) && !/ASAMBLEA|ASSEMBLEA/i.test(c.texto));
    if (nombresCasillas.length) {
        await w.setParameters({ tessedit_pageseg_mode: "6" });
        const bn = paraLeer(cv);
        try {
            for (const [i, c] of nombresCasillas.entries()) {
                if (progreso)
                    progreso(i / nombresCasillas.length);
                const m = 4, k = 2.5;
                const cw = c.x1 - c.x0 - 2 * m, ch = c.y1 - c.y0 - 2 * m;
                if (cw < 10 || ch < 10)
                    continue;
                const r = document.createElement("canvas");
                r.width = Math.round(cw * k) + 20;
                r.height = Math.round(ch * k) + 20;
                const x = r.getContext("2d");
                x.fillStyle = "#fff";
                x.fillRect(0, 0, r.width, r.height);
                x.imageSmoothingQuality = "high";
                x.drawImage(bn, c.x0 + m, c.y0 + m, cw, ch, 10, 10, cw * k, ch * k);
                limpiarBordes(r);
                const { data: dd } = await w.recognize(r);
                const lin = (dd.lines || []).map((l) => ({ t: l.text.replace(/\s+/g, " ").trim(), y: c.y0 + m + ((l.bbox.y0 + l.bbox.y1) / 2 - 10) / k }))
                    .filter((l) => l.t.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñ]/g, "").length >= 2);
                if (lin.length >= c.lineasY.length) {
                    c.lineasY = lin;
                    c.lineas = lin.map((l) => l.t);
                    c.texto = c.lineas.join(" ");
                }
            }
        }
        finally {
            await w.setParameters({ tessedit_pageseg_mode: "11" });
        }
    }
    // qué es cada columna (por su cabecera)
    const colPuesto = {};
    for (const c of cajas) {
        for (const [re, pu] of COLUMNAS)
            if (re.test(c.texto) && !(c.c in colPuesto) && c.c > 0)
                colPuesto[c.c] = pu;
    }
    // las filas: cada casilla de la primera columna con un día; las de mes marcan el mes
    const primera = cajas.filter((c) => c.c === 0).sort((a, b) => a.y0 - b.y0);
    const anioHoy = L.partes(hoy).a;
    let mesActual = null;
    const filas = [];
    const meses = [];
    // una casilla de la primera columna puede tener dos días (si la línea entre ellos es fina): se parte
    const dias = [];
    for (const c of primera) {
        const conDia = c.lineasY.filter((l) => DIA_RE.test(L.sinAcentos(l.t).toLowerCase().replace(/[^a-z0-9\s]/g, " ")));
        if (!conDia.length) {
            dias.push({ c, texto: c.texto, y0: c.y0, y1: c.y1 });
            continue;
        }
        // cada día ocupa desde la mitad con el anterior hasta la mitad con el siguiente
        conDia.forEach((l, i) => dias.push({ c, texto: l.t,
            y0: i === 0 ? c.y0 : (conDia[i - 1].y + l.y) / 2, y1: i === conDia.length - 1 ? c.y1 : (l.y + conDia[i + 1].y) / 2 }));
    }
    for (const c of dias) {
        const m = DIA_RE.exec(L.sinAcentos(c.texto).toLowerCase().replace(/[^a-z0-9\s]/g, " "));
        if (!m) {
            const mm = mesDeTexto(c.texto);
            if (mm) {
                mesActual = mm;
                continue;
            }
            // casilla de día sin leer justo debajo de un miércoles: es el fin de semana de esa semana
            const ant = filas.at(-1);
            if (ant && ant.cual === "entre" && Math.abs(c.y0 - ant.y1) < 6 && (c.y1 - c.y0) > (ant.y1 - ant.y0) * 0.6) {
                filas.push({ y0: c.y0, y1: c.y1, fecha: L.diaFinde(ant.mier, diaFinde), mier: ant.mier, cual: "finde" });
            }
            continue;
        }
        if (!mesActual)
            continue;
        const dow = DIA_N[L.sinAcentos(m[1]).toLowerCase()];
        const dia = Number(m[2]);
        let mes = mesActual;
        const otro = mesDeTexto(c.texto.replace(DIA_RE, ""));
        if (otro)
            mes = otro;
        // el año: el que hace que el día de la semana coincida, el más cercano a hoy
        // si no cuadra con el mes que se lleva (p. ej., no se ha leído «DICIEMBRE»), se prueba con el siguiente
        let fecha = null;
        for (const mesP of otro ? [mes] : [mes, (mes % 12) + 1]) {
            for (const a of [anioHoy, anioHoy + 1, anioHoy - 1]) {
                const f = `${a}-${String(mesP).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
                if (L.partes(f).d === dia && L.partes(f).m === mesP && L.diaSemana(f) === dow) {
                    fecha = f;
                    break;
                }
            }
            if (fecha) {
                if (!otro)
                    mesActual = mesP;
                break;
            }
        }
        if (!fecha)
            continue;
        const mier = Sem.miercolesDe(fecha);
        filas.push({ y0: c.y0, y1: c.y1, fecha, mier, cual: dow >= 5 ? "finde" : "entre" });
        const [am, mm] = [L.partes(mier).a, L.partes(mier).m];
        if (!meses.some(([x, y]) => x === am && y === mm))
            meses.push([am, mm]);
    }
    // los nombres de cada fila
    const semanas = {}, asambleas = new Set(), dudas = new Set();
    const nombre = (txt) => {
        if (/circuit/i.test(txt))
            return txt.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñ.\s]/g, "").trim();
        const limpio = txt.replace(/^[^A-Za-zÁÉÍÓÚáéíóúÑñ]+/, "").trim();
        if (alias[L.clave(limpio)])
            return alias[L.clave(limpio)];
        const n = casarNombre(txt, hs);
        if (!n && limpio.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñ]/g, "").length >= 3) {
            dudas.add(limpio);
            return "?" + limpio;
        }
        return n;
    };
    for (const f of filas) {
        const sv = (semanas[f.mier] ||= { finde: {} });
        const enFila = cajas.filter((c) => c.c > 0 && Math.min(c.y1, f.y1) > Math.max(c.y0, f.y0));
        if (enFila.some((c) => /ASAMBLEA|ASSEMBLEA/i.test(c.texto))) {
            asambleas.add(f.mier);
            continue;
        }
        for (const c of enFila) {
            const pu = colPuesto[c.c];
            if (!pu || pu === "limpieza")
                continue;
            // las líneas de texto que caen en esta fila (una casilla puede abarcar las dos reuniones)
            const deFilaY = c.lineasY.filter((l) => l.y >= f.y0 && l.y < f.y1);
            const ns = deFilaY.map((l) => nombre(l.t)).filter(Boolean);
            if (!ns.length)
                continue;
            if (pu === "audio") {
                // vídeo arriba, sonido abajo (en la app: [sonido, vídeo])
                const mitad = (c.y0 + c.y1) / 2;
                const lista = (sv._audio ||= []);
                deFilaY.forEach((l) => { const n = nombre(l.t); if (n && !lista.some((x) => L.clave(x.n) === L.clave(n)))
                    lista.push({ n, y: l.y, arriba: l.y < mitad }); });
                continue;
            }
            if (pu === "oracion") {
                const r = f.cual === "finde" ? sv.finde : sv;
                r.oracion = ns.slice(0, 2);
            }
            else {
                const lista = (sv[pu] ||= []);
                for (const n of ns)
                    if (!lista.some((x) => L.clave(x) === L.clave(n)))
                        lista.push(n);
            }
        }
    }
    for (const sv of Object.values(semanas)) {
        if (sv._audio) {
            const a = sv._audio.sort((x, y) => x.y - y.y);
            if (a.length >= 2)
                sv.audio = [a[1].n, a[0].n];
            else
                sv.audio = a[0].arriba ? ["", a[0].n] : [a[0].n, ""];
            delete sv._audio;
        }
        for (const pu of ["acomodador", "micros", "audio"])
            if (sv[pu])
                sv[pu] = sv[pu].slice(0, 2);
        for (const pu of ["plataforma", "atalaya"])
            if (sv[pu])
                sv[pu] = sv[pu].slice(0, 1);
    }
    return { semanas, asambleas: [...asambleas], dudas: [...dudas], meses, filas: filas.length };
}
/** Una copia pequeña de la imagen para guardarla y compararla (JPEG, como mucho 1400 px). */
export async function imagenPequena(archivo) {
    const img = await imagenDe(archivo);
    const cv = lienzo(img, Math.min(1400, img.naturalWidth));
    return cv.toDataURL("image/jpeg", 0.72);
}
// ---------------------------------------------------------------- 1.0.98 texto de una foto o de un PDF escaneado (listas de hermanos)
/** Texto de una imagen o de un lienzo, línea a línea. */
export async function textoDeImagen(fuente, progreso) {
    let cv = fuente;
    if (!(fuente instanceof HTMLCanvasElement)) {
        const img = await imagenDe(fuente);
        cv = lienzo(img, Math.min(2400, Math.max(1400, img.naturalWidth)));
    }
    const w = await lector(progreso);
    await w.setParameters({ tessedit_pageseg_mode: "4" });
    try {
        const { data } = await w.recognize(cv);
        return data.text || "";
    }
    finally {
        await w.setParameters({ tessedit_pageseg_mode: "11" });
    }
}

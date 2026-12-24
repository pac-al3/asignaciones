// Plantillas de los PDF (1.0.69): para cada apartado (programa de la reunión, hojitas, servicios y S-13),
// la de ejemplo (la que dibuja la app) o una propia: la hoja que ya usaba la congregación (PDF o foto)
// o una nueva hecha aquí, y encima, dónde va cada dato.
//
// Una plantilla propia (cfg.plantillas[tipo]):
//   { modo: "propia" | "ejemplo", fondo: "<jpeg en base64>" | "", pag: [ancho, alto] (en puntos),
//     els: [{ id, que: "campo"|"texto"|"linea"|"caja"|"icono", k, txt, x, y, w, h, tam, b, al, col, rep }],
//     rep: { n, dx, dy, n2, dx2, dy2 } }
// x, y, w, h van de 0 a 1 (fracción de la hoja, desde arriba a la izquierda). «rep»: el elemento se repite
// en cada bloque (cada semana, cada hojita, cada reunión o cada fila del S-13).
import * as S from "../datos/store.js";
import * as L from "./logica.js";
import * as PDF from "./pdfs.js";
import { t } from "../idiomas/i18n.js";
import { b64 } from "./ui.js";
import { dibujarIcono } from "./iconos-reunion.js";
// ---------------------------------------------------------------- qué datos hay en cada una
const parte = (pre, n, nombre, conAux = false) => [
    { k: `${pre}${n}_tit`, t: `${nombre} ${n}: título`, ej: "Título de la parte" },
    { k: `${pre}${n}_nom`, t: `${nombre} ${n}: quién`, ej: "Nombre Apellido" },
    { k: `${pre}${n}_hora`, t: `${nombre} ${n}: hora`, ej: "19:36–19:46", opcional: true },
    ...(conAux ? [{ k: `${pre}${n}_aux`, t: `${nombre} ${n}: sala auxiliar`, ej: "Nombre Apellido" }] : []),
];
export const TIPOS = {
    reunion: {
        titulo: "Programa de la reunión", para: "el programa de la reunión", bloque: "semana", bloques: "semanas", icono: "reunion", color: "#2c5aa0",
        ejemplo: "El programa de Vida y Ministerio que hace la app (2 semanas por hoja).",
        campos: [
            { k: "mes", t: "Mes y año", hoja: true, ej: "Diciembre 2026" },
            { k: "cong", t: "Congregación", hoja: true, ej: "Congregación" },
            { k: "fecha", t: "Fechas de la semana", ej: "7-13 de diciembre" },
            { k: "lectura", t: "Lectura de la Biblia de la semana", ej: "Isaías 1, 2" },
            { k: "nota", t: "Aviso (asamblea, visita…)", ej: "Visita del superintendente" },
            { k: "presidente", t: "Presidente", ej: "Nombre Apellido" },
            { k: "consejero", t: "Consejero de la sala auxiliar", ej: "Nombre Apellido" },
            { k: "cancion1", t: "Canción del principio", ej: "12" },
            { k: "cancion1_nom", t: "Canción del principio: nombre y texto", ej: "Nombre de la canción (Salmo 145:12)", opcional: true },
            { k: "oracion1", t: "Oración del principio", ej: "Nombre Apellido" },
            ...parte("t", 1, "Tesoros"), ...parte("t", 2, "Tesoros"), ...parte("t", 3, "Tesoros", true),
            ...parte("m", 1, "Maestros", true), ...parte("m", 2, "Maestros", true), ...parte("m", 3, "Maestros", true), ...parte("m", 4, "Maestros", true),
            { k: "cancion2", t: "Canción de en medio", ej: "34" },
            { k: "cancion2_nom", t: "Canción de en medio: nombre y texto", ej: "Nombre de la canción (Salmo 26)", opcional: true },
            ...parte("v", 1, "Nuestra vida"), ...parte("v", 2, "Nuestra vida"), ...parte("v", 3, "Nuestra vida"),
            { k: "est_tit", t: "Estudio bíblico: título", ej: "Estudio bíblico de la congregación" },
            { k: "est_hora", t: "Estudio bíblico: hora", ej: "20:37–21:07", opcional: true },
            { k: "est_cond", t: "Estudio bíblico: conductor", ej: "Nombre Apellido" },
            { k: "est_lector", t: "Estudio bíblico: lector", ej: "Nombre Apellido" },
            { k: "cancion3", t: "Canción del final", ej: "56" },
            { k: "cancion3_nom", t: "Canción del final: nombre y texto", ej: "Nombre de la canción (Proverbios 3:1, 2)", opcional: true },
            { k: "oracion2", t: "Oración del final", ej: "Nombre Apellido" },
            { k: "limpieza", t: "Grupos de limpieza", ej: "3 y 4" },
        ],
    },
    hojitas: {
        titulo: "Hojitas", para: "las hojitas", bloque: "hojita", bloques: "hojitas", icono: "hojitas", color: "#2c7a4b",
        ejemplo: "La hojita S-89 de siempre (4 por hoja).",
        campos: [
            { k: "nombre", t: "Nombre", ej: "Nombre Apellido" },
            { k: "ayudante", t: "Ayudante", ej: "Nombre Apellido" },
            { k: "fecha", t: "Fecha", ej: "Miércoles 9 de diciembre" },
            { k: "parte", t: "Intervención (número y título)", ej: "4. Empiece conversaciones" },
            { k: "sala_p", t: "Marca: sala principal", ej: "X" },
            { k: "sala_a", t: "Marca: sala auxiliar", ej: "" },
            { k: "sala", t: "Sala (escrita)", ej: "Sala principal" },
        ],
    },
    servicios: {
        titulo: "Servicios", para: "los servicios", bloque: "reunión", bloques: "reuniones", icono: "servicios", color: "#a8770f",
        ejemplo: "La tabla de colores de la app (dos meses por hoja).",
        // 1.0.99: tantos acomodadores, micros y plataformas como se hayan elegido en «Diseño de la tabla»
        get campos() {
            const n = L.cuantos(S.datos.cfg || {});
            const varios = (k, txt, cuantos, min) => [...Array(Math.max(min, Math.min(6, cuantos || 0))).keys()]
                .map((i) => ({ k: `${k}${i + 1}`, t: `${txt} ${i + 1}`, ej: i < (cuantos || 0) ? "Nombre Apellido" : "" }));
            return [
                { k: "meses", t: "Meses", hoja: true, ej: "Diciembre y enero" },
                { k: "cong", t: "Congregación", hoja: true, ej: "Congregación" },
                { k: "fecha", t: "Día", ej: "Miércoles 9" },
                { k: "nota", t: "Aviso (asamblea, sin reunión…)", ej: "" },
                ...varios("acom", "Acomodador", n.acomodador, 3),
                ...varios("micro", "Micros", n.micros, 2),
                { k: "sonido", t: "Sonido", ej: "Nombre Apellido" },
                { k: "video", t: "Vídeo", ej: "Nombre Apellido" },
                { k: "plataforma", t: "Plataforma", ej: "Nombre Apellido" },
                ...varios("plataforma", "Plataforma", n.plataforma, 1).slice(1),
                { k: "oracion1", t: "Oración del principio", ej: "Nombre Apellido" },
                { k: "oracion2", t: "Oración del final", ej: "Nombre Apellido" },
                { k: "atalaya", t: "Lector de La Atalaya", ej: "Nombre Apellido" },
                { k: "limpieza", t: "Grupos de limpieza", ej: "3 y 4" },
            ];
        },
    },
    territorios: {
        titulo: "S-13 de territorios", para: "el S-13", bloque: "fila", bloques: "filas", icono: "mapa", color: "#8a5a2b",
        ejemplo: "El S-13 como el impreso (20 territorios por hoja).",
        campos: [
            { k: "anio", t: "Año de servicio", hoja: true, ej: "2026" },
            { k: "cong", t: "Congregación", hoja: true, ej: "Congregación" },
            { k: "numero", t: "Número de territorio", ej: "12" },
            { k: "ultima", t: "Última fecha en que se completó", ej: "03-08-26" },
            ...[1, 2, 3, 4].flatMap((i) => [
                { k: `h${i}`, t: `Asignado ${i}: a quién`, ej: "Nombre Apellido" },
                { k: `e${i}`, t: `Asignado ${i}: fecha en que se asignó`, ej: "01-09-26" },
                { k: `c${i}`, t: `Asignado ${i}: fecha en que se completó`, ej: "15-10-26" },
            ]),
        ],
    },
};
export const campoDe = (tipo, k) => TIPOS[tipo].campos.find((c) => c.k === k);
// ---------------------------------------------------------------- guardar y leer
const todas = () => (S.datos.cfg.plantillas ||= {});
export const plantilla = (tipo) => todas()[tipo] || null;
/** ¿Hay que usar la propia? */
export const propia = (tipo) => { const p = plantilla(tipo); return p && p.modo === "propia" && (p.els || []).length ? p : null; };
/** ¿Ya ha elegido qué plantilla usa (la de ejemplo o la suya)? */
export const elegida = (tipo) => !!plantilla(tipo);
export function guardarPlantilla(tipo, p) {
    todas()[tipo] = p;
    S.guardar("cfg");
}
export function usarEjemplo(tipo) {
    const p = plantilla(tipo);
    todas()[tipo] = p ? { ...p, modo: "ejemplo" } : { modo: "ejemplo" };
    S.guardar("cfg");
}
export const tieneDisenoPropio = (tipo) => !!(plantilla(tipo) && (plantilla(tipo).els || []).length);
// ---------------------------------------------------------------- el PDF con una plantilla propia
const hexA = (h = "#111111") => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const porHoja = (p) => Math.max(1, (p.rep?.n || 1) * (p.rep?.n2 || 1));
/** Lo que se mueve el bloque j (en fracción de la hoja). */
export function desplazamiento(p, j) {
    const r = p.rep || {};
    const n = Math.max(1, r.n || 1);
    const a = j % n, b = Math.floor(j / n);
    return [a * (r.dx || 0) + b * (r.dx2 || 0), a * (r.dy || 0) + b * (r.dy2 || 0)];
}
/** El texto que lleva cada elemento (dato o texto fijo). */
const valor = (e, datos) => (e.que === "texto" ? e.txt || "" : datos?.[e.k] ?? "");
/** Genera el PDF. datos: { hoja: {clave: valor}, bloques: [{clave: valor}] }. */
export async function generar(tipo, datos, p = propia(tipo), titulo = "") {
    const { lib, doc, F } = await PDF.prepararDoc(titulo || t(TIPOS[tipo].titulo));
    const [W, H] = p.pag || [595, 842];
    let fondo = null;
    if (p.fondo)
        fondo = await doc.embedJpg(b64.a(p.fondo));
    const cuantos = porHoja(p);
    const bloques = datos.bloques.length ? datos.bloques : [{}];
    for (let i = 0; i < bloques.length; i += cuantos) {
        const pg = doc.addPage([W, H]);
        if (fondo)
            pg.drawImage(fondo, { x: 0, y: 0, width: W, height: H });
        const dibujar = (e, d, ox = 0, oy = 0) => {
            const x = (e.x + ox) * W, yTop = (e.y + oy) * H;
            const color = lib.rgb(...hexA(e.col || "#111111"));
            if (e.que === "linea") {
                pg.drawLine({ start: { x, y: H - yTop }, end: { x: x + (e.w || 0) * W, y: H - yTop - (e.h || 0) * H }, thickness: e.g || 1, color });
                return;
            }
            if (e.que === "caja") {
                pg.drawRectangle({ x, y: H - yTop - e.h * H, width: e.w * W, height: e.h * H,
                    ...(e.relleno ? { color: lib.rgb(...hexA(e.relleno)) } : {}), ...(e.g === 0 ? {} : { borderColor: color, borderWidth: e.g || 1 }) });
                return;
            }
            if (e.que === "icono") {
                const lado = (e.w || 0.03) * W;
                dibujarIcono(pg, e.k, x, H - yTop - lado, lado, color, lib.rgb(1, 1, 1));
                return;
            }
            const txt = String(valor(e, d) ?? "");
            if (!txt)
                return;
            const f = e.b ? F.B : F.N;
            let tam = e.tam || 10;
            const max = (e.w || 0.3) * W;
            while (tam > 5 && f.widthOfTextAtSize(txt, tam) > max)
                tam -= 0.25;
            const ancho = f.widthOfTextAtSize(txt, tam);
            const xx = e.al === "c" ? x + (max - ancho) / 2 : e.al === "d" ? x + max - ancho : x;
            pg.drawText(txt, { x: xx, y: H - yTop - (e.tam || 10) * 0.86, size: tam, font: f, color });
        };
        for (const e of p.els)
            if (!e.rep)
                dibujar(e, datos.hoja);
        for (let j = 0; j < cuantos; j++) {
            const d = bloques[i + j];
            if (!d)
                break;
            const [ox, oy] = desplazamiento(p, j);
            for (const e of p.els)
                if (e.rep)
                    dibujar(e, d, ox, oy);
        }
    }
    return await doc.save();
}
/** Datos de ejemplo para ver cómo queda. */
export function datosEjemplo(tipo, p = plantilla(tipo)) {
    const hoja = {}, b = {};
    for (const c of TIPOS[tipo].campos)
        (c.hoja ? hoja : b)[c.k] = c.ej;
    return { hoja, bloques: Array.from({ length: p ? porHoja(p) : 1 }, () => ({ ...b })) };
}
/** El recuadro (en fracción) del primer bloque: para recortar una hojita y mandarla sola. */
export function zonaBloque(p) {
    const r = p.rep || {};
    const paso = (d1, d2) => Math.min(1, d1 > 0 ? d1 : d2 > 0 ? d2 : 1);
    const w = paso(r.dx, r.dx2), h = paso(r.dy, r.dy2);
    const de = p.els.filter((e) => e.rep && e.que === "campo");
    if (!de.length)
        return { x: 0, y: 0, w, h };
    // el recuadro, del tamaño de un bloque, centrado en sus datos
    const x0 = Math.min(...de.map((e) => e.x)), x1 = Math.max(...de.map((e) => e.x + (e.w || 0)));
    const y0 = Math.min(...de.map((e) => e.y)), y1 = Math.max(...de.map((e) => e.y + (e.tam || 10) / (p.pag?.[1] || 842)));
    const cx = Math.max(0, Math.min(1 - w, (x0 + x1) / 2 - w / 2)), cy = Math.max(0, Math.min(1 - h, (y0 + y1) / 2 - h / 2));
    return { x: cx, y: cy, w, h };
}
/** La primera hojita de la hoja, recortada (imagen). */
export async function recorteBloque(bytes, p) {
    const [c] = await PDF.renderizar(bytes, 1700, [1]);
    const z = zonaBloque(p);
    const W = c.width, H = c.height;
    let cx = z.x * W, cy = z.y * H, cw = z.w * W, ch = z.h * H;
    const img = c.getContext("2d").getImageData(cx, cy, cw, ch).data;
    let x0 = cw, y0 = ch, x1 = 0, y1 = 0;
    for (let yy = 0; yy < ch; yy += 2)
        for (let xx = 0; xx < cw; xx += 2) {
            const o = (Math.floor(yy) * Math.floor(cw) + Math.floor(xx)) * 4;
            if (img[o] < 215 || img[o + 1] < 215 || img[o + 2] < 215) {
                if (xx < x0)
                    x0 = xx;
                if (xx > x1)
                    x1 = xx;
                if (yy < y0)
                    y0 = yy;
                if (yy > y1)
                    y1 = yy;
            }
        }
    if (x1 > x0) {
        const pad = Math.round(0.03 * cw);
        cx += Math.max(0, x0 - pad);
        cy += Math.max(0, y0 - pad);
        cw = Math.min(cw, x1 - x0 + 2 * pad);
        ch = Math.min(ch, y1 - y0 + 2 * pad);
    }
    const out = document.createElement("canvas");
    out.width = Math.round(cw);
    out.height = Math.round(ch);
    out.getContext("2d").drawImage(c, cx, cy, cw, ch, 0, 0, cw, ch);
    return out;
}
// ---------------------------------------------------------------- la hoja de fondo (subir la suya)
/** Un PDF (su primera hoja) o una foto → { fondo: jpeg base64, pag: [ancho, alto] en puntos }. */
export async function fondoDe(archivo, bytes) {
    const esPdf = /pdf$/i.test(archivo.type) || /\.pdf$/i.test(archivo.name);
    let lienzo, pag;
    if (esPdf) {
        const lib = await PDF.pdfjs();
        const d = await lib.getDocument({ data: bytes.slice(0) }).promise;
        const pp = await d.getPage(1);
        const v1 = pp.getViewport({ scale: 1 });
        pag = [Math.round(v1.width), Math.round(v1.height)];
        [lienzo] = await PDF.renderizar(bytes, Math.min(1500, Math.max(1100, v1.width * 2)), [1]);
    }
    else {
        const img = await new Promise((ok, mal) => {
            const i = new Image();
            i.onload = () => ok(i);
            i.onerror = mal;
            i.src = URL.createObjectURL(new Blob([bytes], { type: archivo.type || "image/jpeg" }));
        });
        const esc = Math.min(1, 1500 / Math.max(img.width, img.height));
        lienzo = document.createElement("canvas");
        lienzo.width = Math.round(img.width * esc);
        lienzo.height = Math.round(img.height * esc);
        const ctx = lienzo.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, lienzo.width, lienzo.height);
        ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
        // tamaño A4 (vertical o apaisado según la foto)
        pag = img.width > img.height ? [842, Math.round(842 * img.height / img.width)] : [595, Math.round(595 * img.height / img.width)];
    }
    const url = lienzo.toDataURL("image/jpeg", 0.82);
    return { fondo: url.split(",")[1], pag };
}
// ---------------------------------------------------------------- hacer una nueva: una sencilla para empezar
let nId = 0;
const id = () => `e${Date.now().toString(36)}${(nId++).toString(36)}`;
const C = (k, x, y, w, tam = 10, extra = {}) => ({ id: id(), que: "campo", k, x, y, w, tam, rep: true, ...extra });
const T = (txt, x, y, w, tam = 10, extra = {}) => ({ id: id(), que: "texto", txt, x, y, w, tam, rep: true, ...extra });
const Ln = (x, y, w, h = 0, extra = {}) => ({ id: id(), que: "linea", x, y, w, h, g: 0.8, col: "#555555", rep: true, ...extra });
const Cj = (x, y, w, h, extra = {}) => ({ id: id(), que: "caja", x, y, w, h, g: 1, col: "#333333", rep: true, ...extra });
const Ic = (k, x, y, w, col = "#222222") => ({ id: id(), que: "icono", k, x, y, w, col, rep: true });
/** @typedef {ReturnType<typeof C> | ReturnType<typeof T> | ReturnType<typeof Ln> | ReturnType<typeof Cj>} ElementoPlantilla */
export function nueva(tipo) {
    if (tipo === "hojitas") {
        // 4 por hoja, como la S-89
        /** @type {ElementoPlantilla[]} */
        const els = [Cj(0.03, 0.025, 0.44, 0.45), T(t("ASIGNACIÓN PARA LA REUNIÓN VIDA Y MINISTERIO CRISTIANOS"), 0.05, 0.05, 0.40, 8.5, { b: true, al: "c" })];
        const filas = [["Nombre:", "nombre"], ["Ayudante:", "ayudante"], ["Fecha:", "fecha"], ["Intervención:", "parte"]];
        filas.forEach(([e, k], i) => {
            const y = 0.11 + i * 0.065;
            els.push(T(t(e), 0.05, y, 0.11, 10, { b: true }), C(k, 0.155, y, 0.29, 10.5), Ln(0.155, y + 0.022, 0.29));
        });
        els.push(T(t("Se presentará en:"), 0.05, 0.38, 0.2, 9.5, { b: true }), Cj(0.06, 0.407, 0.014, 0.01), C("sala_p", 0.0615, 0.405, 0.012, 8, { b: true, al: "c" }), T(t("Sala principal"), 0.08, 0.404, 0.15, 9.5), Cj(0.25, 0.407, 0.014, 0.01), C("sala_a", 0.2515, 0.405, 0.012, 8, { b: true, al: "c" }), T(t("Sala auxiliar"), 0.27, 0.404, 0.15, 9.5));
        return { modo: "propia", fondo: "", pag: [595, 842], els, rep: { n: 2, dx: 0.47, dy: 0, n2: 2, dx2: 0, dy2: 0.475 } };
    }
    if (tipo === "servicios") {
        const cols = [["fecha", t("Día"), 0.13], ["acom1", t("Acomodadores"), 0.18], ["micro1", t("Micros"), 0.17], ["sonido", t("Sonido / vídeo"), 0.17], ["plataforma", t("Plataforma"), 0.15], ["oracion1", t("Oración"), 0.15]];
        /** @type {ElementoPlantilla[]} */
        const els = [C("meses", 0.035, 0.03, 0.6, 18, { rep: false, b: true }), C("cong", 0.6, 0.035, 0.365, 10, { rep: false, al: "d", col: "#555555" })];
        let x = 0.035;
        const y0 = 0.085, alto = 0.07;
        els.push(Cj(0.035, y0, 0.93, 0.03, { rep: false, relleno: "#e8edf6", g: 0.8 }));
        for (const [k, tit, w] of cols) {
            els.push(T(tit, x + 0.005, y0 + 0.008, w - 0.01, 8.5, { rep: false, b: true, al: "c" }));
            const y = y0 + 0.04;
            if (k === "fecha")
                els.push(C("fecha", x + 0.006, y + 0.012, w - 0.012, 10, { b: true }), C("nota", x + 0.006, y + 0.038, w - 0.012, 7, { col: "#a86b00", b: true }));
            else if (k === "acom1" || k === "micro1") {
                // 1.0.99: un hueco por cada uno de los elegidos (como mínimo 3 acomodadores y 2 micros, como antes)
                const pre = k.slice(0, -1), cuantos = Math.max(k === "acom1" ? 3 : 2, Math.min(6, L.cuantos(S.datos.cfg || {})[k === "acom1" ? "acomodador" : "micros"] || 0));
                const paso = (alto - 0.012) / cuantos, tam = Math.min(9.5, 9.5 * 3 / cuantos + 2);
                for (let i = 0; i < cuantos; i++)
                    els.push(C(`${pre}${i + 1}`, x + 0.005, y + 0.006 + i * paso, w - 0.01, tam, { al: "c" }));
            }
            else if (k === "sonido")
                els.push(C("sonido", x + 0.005, y + 0.015, w - 0.01, 9.5, { al: "c" }), C("video", x + 0.005, y + 0.04, w - 0.01, 9.5, { al: "c" }));
            else if (k === "oracion1")
                els.push(C("oracion1", x + 0.005, y + 0.015, w - 0.01, 9.5, { al: "c" }), C("oracion2", x + 0.005, y + 0.04, w - 0.01, 9.5, { al: "c" }));
            else
                els.push(C(k, x + 0.005, y + 0.027, w - 0.01, 9.5, { al: "c" }));
            els.push(Ln(x, y0 + 0.03, 0, alto + 0.01));
            x += w;
        }
        els.push(Ln(x, y0 + 0.03, 0, alto + 0.01), Ln(0.035, y0 + 0.04 + alto, 0.93));
        return { modo: "propia", fondo: "", pag: [595, 842], els, rep: { n: 1, dx: 0, dy: 0, n2: 12, dx2: 0, dy2: alto } };
    }
    if (tipo === "territorios") {
        /** @type {ElementoPlantilla[]} */
        const els = [T(t("REGISTRO DE ASIGNACIÓN DE TERRITORIO"), 0.03, 0.025, 0.94, 13, { rep: false, b: true, al: "c" }),
            T(t("Año de servicio:"), 0.03, 0.055, 0.15, 10, { rep: false, b: true }), C("anio", 0.17, 0.055, 0.1, 10, { rep: false }),
            C("cong", 0.5, 0.055, 0.47, 10, { rep: false, al: "d" })];
        const y0 = 0.085;
        els.push(Cj(0.03, y0, 0.94, 0.03, { rep: false, relleno: "#eeeeee", g: 0.8 }), T(t("Terr."), 0.032, y0 + 0.009, 0.05, 7.5, { rep: false, b: true, al: "c" }), T(t("Última vez"), 0.082, y0 + 0.009, 0.08, 7.5, { rep: false, b: true, al: "c" }));
        for (let i = 0; i < 4; i++)
            els.push(T(t("Asignado a · entregado · completado"), 0.165 + i * 0.2, y0 + 0.009, 0.2, 6.5, { rep: false, b: true, al: "c" }));
        const yr = y0 + 0.035, alto = 0.042;
        els.push(C("numero", 0.032, yr + 0.012, 0.05, 10, { b: true, al: "c" }), C("ultima", 0.082, yr + 0.012, 0.08, 8.5, { al: "c" }));
        for (let i = 1; i <= 4; i++) {
            const x = 0.165 + (i - 1) * 0.2;
            els.push(C(`h${i}`, x + 0.005, yr + 0.003, 0.19, 8.5, { al: "c" }), C(`e${i}`, x + 0.005, yr + 0.022, 0.09, 7.5, { al: "c" }), C(`c${i}`, x + 0.105, yr + 0.022, 0.09, 7.5, { al: "c" }), Ln(x, yr - 0.003, 0, alto));
        }
        els.push(Ln(0.03, yr - 0.003, 0, alto), Ln(0.97, yr - 0.003, 0, alto), Ln(0.03, yr - 0.003 + alto, 0.94));
        return { modo: "propia", fondo: "", pag: [595, 842], els, rep: { n: 1, dx: 0, dy: 0, n2: 20, dx2: 0, dy2: alto } };
    }
    // programa de la reunión: 2 semanas por hoja
    const els = [C("cong", 0.04, 0.03, 0.4, 11, { rep: false, b: true }), T(t("Programa para la reunión Vida y Ministerio"), 0.45, 0.028, 0.51, 13, { rep: false, b: true, al: "d" }),
        C("mes", 0.45, 0.05, 0.51, 10, { rep: false, al: "d", col: "#555555" }), Ln(0.04, 0.07, 0.92, 0, { rep: false, g: 1.2, col: "#222222" })];
    const nombre = (k, x, yy, w) => C(`cancion${k}_nom`, x, yy + 0.0005, w, 8.5, { col: "#555555" });
    let y = 0.085;
    els.push(C("fecha", 0.04, y, 0.3, 11, { b: true }), C("lectura", 0.33, y, 0.3, 10), T(t("Presidente:"), 0.64, y, 0.1, 9, { b: true }), C("presidente", 0.74, y, 0.22, 10));
    y += 0.02;
    els.push(C("nota", 0.04, y, 0.5, 9, { b: true, col: "#a86b00" }), T(t("Consejero sala aux.:"), 0.6, y, 0.14, 8.5, { b: true }), C("consejero", 0.74, y, 0.22, 9.5));
    y += 0.02;
    els.push(Ic("cancion", 0.036, y - 0.0015, 0.0205), T(t("Canción"), 0.0615, y, 0.06, 9), C("cancion1", 0.121, y, 0.04, 9.5), nombre(1, 0.165, y, 0.37), T(t("Oración:"), 0.55, y, 0.07, 9), C("oracion1", 0.62, y, 0.34, 9.5));
    y += 0.022;
    const hora = (k) => C(`${k}_hora`, 0.445, y + 0.001, 0.09, 8.5, { al: "d", col: "#555555" });
    const cabecera = (titulo, icono, color) => els.push(Ic(icono, 0.04, y, 0.0336, color), Cj(0.078, y, 0.882, 0.0238, { relleno: color, g: 0 }), T(titulo, 0.088, y + 0.0062, 0.6, 9, { b: true, col: "#ffffff" }));
    const seccion = (titulo, icono, color, pre, n, aux) => {
        cabecera(titulo, icono, color);
        y += 0.029;
        for (let i = 1; i <= n; i++) {
            els.push(C(`${pre}${i}_tit`, 0.05, y, 0.39, 9.5), hora(`${pre}${i}`), C(`${pre}${i}_nom`, 0.55, y, 0.2, 9.5));
            if (aux && campoDe(tipo, `${pre}${i}_aux`))
                els.push(C(`${pre}${i}_aux`, 0.77, y, 0.19, 9.5));
            y += 0.0175;
        }
        y += 0.004;
    };
    seccion(t("TESOROS DE LA BIBLIA"), "tesoros", "#4b6b73", "t", 3, true);
    seccion(t("SEAMOS MEJORES MAESTROS"), "maestros", "#b7860b", "m", 4, true);
    cabecera(t("NUESTRA VIDA CRISTIANA"), "vida", "#8b2824");
    y += 0.029;
    els.push(Ic("cancion", 0.045, y - 0.0015, 0.0205), T(t("Canción"), 0.0705, y, 0.06, 9), C("cancion2", 0.13, y, 0.05, 9.5), nombre(2, 0.18, y, 0.6));
    y += 0.0175;
    for (let i = 1; i <= 3; i++) {
        els.push(C(`v${i}_tit`, 0.05, y, 0.39, 9.5), hora(`v${i}`), C(`v${i}_nom`, 0.55, y, 0.41, 9.5));
        y += 0.0175;
    }
    els.push(C("est_tit", 0.05, y, 0.39, 9.5), hora("est"), T(t("Conductor:"), 0.55, y, 0.09, 8.5, { b: true }), C("est_cond", 0.64, y, 0.32, 9.5));
    y += 0.0175;
    els.push(T(t("Lector:"), 0.55, y, 0.09, 8.5, { b: true }), C("est_lector", 0.64, y, 0.32, 9.5));
    y += 0.0175;
    els.push(Ic("cancion", 0.045, y - 0.0015, 0.0205), T(t("Canción"), 0.0705, y, 0.06, 9), C("cancion3", 0.13, y, 0.04, 9.5), nombre(3, 0.18, y, 0.45), T(t("Oración:"), 0.0705, y + 0.0175, 0.07, 9), C("oracion2", 0.14, y + 0.0175, 0.3, 9.5), T(t("Limpieza:"), 0.64, y, 0.09, 8.5, { b: true }), C("limpieza", 0.73, y, 0.23, 9.5));
    y += 0.0425;
    els.push(Ln(0.04, y - 0.006, 0.92, 0, { g: 0.6, col: "#999999" }));
    return { modo: "propia", fondo: "", pag: [595, 842], els, rep: { n: 1, dx: 0, dy: 0, n2: 2, dx2: 0, dy2: Math.min(0.46, y - 0.085) } };
}

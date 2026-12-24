// Todo lo de PDF: leer la Guía, dibujar el programa (diseño de siempre y diseño de la Guía),
// rellenar las hojitas S-89 y sacar imágenes para enseñarlas o mandarlas.
import * as L from "./logica.js";
import { nombreYTexto } from "./canciones.js";
import { horario, textoRango } from "./horario.js";
import { dibujarIcono } from "./iconos-reunion.js";
const base = new URL("../../", import.meta.url).href;
let _pdfjs = null, _lib = null;
export async function pdfjs() {
    if (!_pdfjs) {
        _pdfjs = await import(base + "vendor/pdf.min.mjs");
        _pdfjs.GlobalWorkerOptions.workerSrc = base + "vendor/pdf.worker.min.mjs";
    }
    return _pdfjs;
}
function cargarScript(src) {
    return new Promise((ok, mal) => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = ok;
        s.onerror = () => mal(new Error("no se ha podido cargar " + src));
        document.head.appendChild(s);
    });
}
export async function pdflib() {
    if (!_lib) {
        if (!window.PDFLib)
            await cargarScript(base + "vendor/pdf-lib.min.js");
        if (!window.fontkit)
            await cargarScript(base + "vendor/fontkit.umd.min.js");
        _lib = { ...window.PDFLib, fontkit: window.fontkit };
    }
    return _lib;
}
const fuentes = {};
async function bytesFuente(n) {
    if (!fuentes[n])
        fuentes[n] = await (await fetch(base + "fuentes/" + n)).arrayBuffer();
    return fuentes[n];
}
// ---------------------------------------------------------------- leer texto
export async function textoDePdf(bytes) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: bytes.slice(0) }).promise;
    const paginas = [];
    for (let i = 1; i <= doc.numPages; i++) {
        const out = [];
        const tc = await (await doc.getPage(i)).getTextContent();
        let linea = "", lastX = null, lastY = null;
        for (const it of tc.items) {
            const x = it.transform[4], y = it.transform[5];
            // el número de página va en la misma línea que la fecha: si el texto salta hacia atrás, es otra línea
            if (it.str && linea && lastX !== null && x < lastX - 40 && Math.abs(y - lastY) < 3) {
                out.push(linea);
                linea = "";
            }
            linea += it.str;
            if (it.str) {
                lastX = x + (it.width || 0);
                lastY = y;
            }
            if (it.hasEOL) {
                out.push(linea);
                linea = "";
                lastX = null;
            }
        }
        if (linea)
            out.push(linea);
        paginas.push(out.join("\n"));
    }
    const meta = await doc.getMetadata().catch(() => ({}));
    return { texto: paginas.join("\n\f\n"), titulo: (meta && meta.info && meta.info.Title) || "" };
}
export async function leerGuia(bytes, nombre = "") {
    const { texto: bruto, titulo } = await textoDePdf(bytes);
    const texto = L.limpiarTextoGuia(bruto);
    const [a, m] = L.mesesDeLaGuia(texto, nombre, titulo);
    const hoy = new Date();
    const semanas = L.leerGuia(texto, a || hoy.getFullYear(), m || hoy.getMonth() + 1);
    return { semanas, idioma: L.idiomaDeTexto(texto) };
}
// ---------------------------------------------------------------- dibujar
const COL = {
    negro: [0, 0, 0], blanco: [1, 1, 1], gris: [0.341, 0.353, 0.365], mostaza: [0.745, 0.537, 0], granate: [0.494, 0, 0.141],
    tes: [0.18, 0.42, 0.47], mae: [0.722, 0.533, 0.11], vida: [0.545, 0.157, 0.141], cita: [0.267, 0.447, 0.769],
    tit: [0.36, 0.36, 0.36],
};
const TXT = {
    es: { titulo: "Programa para la reunión de entre semana", lectura: "LECTURA SEMANAL DE LA BIBLIA", presidente: "Presidente",
        consejero: "Consejero de la sala auxiliar", cancion: "Canción", oracion: "Oración", limpieza: "Limpieza",
        intro: "Palabras de introducción", tesoros: "TESOROS DE LA BIBLIA", maestros: "SEAMOS MEJORES MAESTROS",
        vida: "NUESTRA VIDA CRISTIANA", aud: "Auditorio principal", aux: "Sala auxiliar", est: "Estudiante:", est2: "Estudiante/",
        ayu: "Ayudante:", sup: "Discurso del superintendente de circuito", conductor: "Conductor", lector: "Lector",
        conclusion: "Palabras de conclusión", doc: "Vida y ministerio", gtitulo: "PROGRAMA VIDA Y MINISTERIO CRISTIANOS",
        presi: "Presidente", i_oracio: "y oración" },
    va: { titulo: "Programa per a la reunió entre setmana", lectura: "LECTURA SETMANAL DE LA BÍBLIA", presidente: "President",
        consejero: "Conseller de la sala auxiliar", cancion: "Càntic", oracion: "Oració", limpieza: "Neteja",
        intro: "Paraules d’introducció", tesoros: "TRESORS DE LA PARAULA DE DÉU", maestros: "MILLORA EN LA PREDICACIÓ",
        vida: "VISQUEM COM A CRISTIANS", aud: "Auditori principal", aux: "Sala auxiliar", est: "Estudiant:", est2: "Estudiant/",
        ayu: "Ajudant:", sup: "Discurs del superintendent de circuit", conductor: "Conductor", lector: "Lector",
        conclusion: "Paraules de conclusió", doc: "Vida i ministeri", gtitulo: "PROGRAMA EL VIURE CRISTIÀ I LA PREDICACIÓ",
        presi: "Presidència", i_oracio: "i oració" },
};
const minTxt = (n, idioma) => (idioma === "va" ? `(${n} min)` : (Number(n) === 1 ? `(${n} min.)` : `(${n} mins.)`));
/** Lienzo sobre una página de pdf-lib (o «de prueba»: solo mide, no dibuja). */
function lienzo(lib, pagina, F) {
    const rgb = (c) => lib.rgb(...c);
    const L_ = {
        ancho: (t, f, tam) => F[f].widthOfTextAtSize(String(t || ""), tam),
        texto(x, y, t, f = "N", tam = 11, color = COL.negro) {
            t = String(t || "");
            if (pagina && t)
                pagina.drawText(t, { x, y, size: tam, font: F[f], color: rgb(color) });
            return L_.ancho(t, f, tam);
        },
        textoMax(x, y, t, f = "N", tam = 11, color = COL.negro, max = null) {
            t = String(t || "");
            if (max)
                while (tam > 6.5 && L_.ancho(t, f, tam) > max)
                    tam -= 0.5;
            return L_.texto(x, y, t, f, tam, color);
        },
        derecha(x, y, t, f, tam, color) {
            return L_.texto(x - L_.ancho(t, f, tam), y, t, f, tam, color);
        },
        centro(x, y, t, f, tam, color) {
            return L_.texto(x - L_.ancho(t, f, tam) / 2, y, t, f, tam, color);
        },
        rect(x, y, w, h, color) { if (pagina)
            pagina.drawRectangle({ x, y, width: w, height: h, color: rgb(color) }); },
        circulo(x, y, r, color) { if (pagina)
            pagina.drawCircle({ x, y, size: r, color: rgb(color) }); },
        linea(x1, y1, x2, y2, grosor, color, guiones) {
            if (pagina)
                pagina.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: grosor, color: rgb(color), dashArray: guiones });
        },
        elipse(x1, y1, x2, y2, borde, relleno, grosor = 0.9) {
            if (!pagina)
                return;
            pagina.drawEllipse({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, xScale: Math.abs(x2 - x1) / 2, yScale: Math.abs(y2 - y1) / 2,
                borderColor: borde ? rgb(borde) : undefined, borderWidth: borde ? grosor : 0, color: relleno ? rgb(relleno) : undefined });
        },
        camino(svg, x, y, borde, grosor = 0.9) {
            if (pagina)
                pagina.drawSvgPath(svg, { x, y, borderColor: rgb(borde), borderWidth: grosor });
        },
        /** Icono de la reunión: (x, y), abajo a la izquierda. */
        icono(k, x, y, lado, color = COL.negro) {
            if (pagina)
                dibujarIcono(pagina, k, x, y, lado, rgb(color), rgb(COL.blanco));
        },
        inclinado(x, y, t, f, tam, color) {
            if (!pagina || !t)
                return;
            const o = lib;
            pagina.pushOperators(o.pushGraphicsState(), o.concatTransformationMatrix(1, 0, Math.tan(12 * Math.PI / 180), 1, x, y));
            pagina.drawText(t, { x: 0, y: 0, size: tam, font: F[f], color: rgb(color) });
            pagina.pushOperators(o.popGraphicsState());
        },
        transformar(a, b, c, d, e, f) { if (pagina)
            pagina.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(a, b, c, d, e, f)); },
        restaurar() { if (pagina)
            pagina.pushOperators(lib.popGraphicsState()); },
    };
    return L_;
}
export async function prepararDoc(titulo) {
    const lib = await pdflib();
    const doc = await lib.PDFDocument.create();
    doc.registerFontkit(lib.fontkit);
    const F = {
        N: await doc.embedFont(await bytesFuente("AsignacionesSans-Regular.ttf"), { subset: false }),
        B: await doc.embedFont(await bytesFuente("AsignacionesSans-Bold.ttf"), { subset: false }),
        S: await doc.embedFont(await bytesFuente("AsignacionesSans-Semibold.ttf"), { subset: false }),
    };
    F.T = F.B;
    doc.setTitle(titulo);
    doc.setCreator("Atril");
    return { lib, doc, F };
}
function alturaSemana(s) {
    if (s.asamblea)
        return 56;
    let h = 14 + 15 + 15 + 15 + 6;
    h += 18; // las barras de sección, con sitio para el icono
    h += 16 + 14.5 * s.tesoros.length;
    h += 16 + 26 * s.maestros.length;
    h += 16 + 14.5 + 14.5 * s.vida.length + (s.visita ? 16 : 28);
    h += 14 + 14 + (s.oracion_final ? 14 : 0) + 20;
    if (s.oracion_inicial && nombreYTexto(s.canciones[0], "es"))
        h += 14; // con el nombre de la canción, la oración va debajo
    return h;
}
/** El programa del mes en PDF. En castellano, el diseño de siempre; en valenciano, el de la Guía. */
export async function generarPrograma(prog, { congregacion = "", porHoja = 2, logo = null, diaNormal = 2, hora = "" } = {}) {
    const idioma = prog.idioma || "es";
    const T = TXT[idioma] || TXT.es;
    const { lib, doc, F } = await prepararDoc(`${T.doc} ${L.may(L.mesTxt(prog.mes, idioma))} ${prog.anio}`);
    if (idioma === "va")
        await disenoGuia(prog, { lib, doc, F, T, idioma, congregacion, porHoja, logo, diaNormal, hora });
    else
        disenoClasico(prog, { lib, doc, F, T, idioma, congregacion, porHoja, hora });
    return await doc.save();
}
const FINDE = { alto: 792, ancho: 612, x0: 33, x1: 579, nombre: 392 };
/** El mes de reuniones de fin de semana, en una hoja (o en más, si no caben). Los textos llegan ya traducidos. */
export async function generarFinde({ titulo, congregacion, mes, idioma, semanas }) {
    const { lib, doc, F } = await prepararDoc(`${titulo} · ${mes}`);
    const { alto: H, ancho: W, x0, x1, nombre: XQ } = FINDE;
    const conHoras = semanas.some((s) => s.partes.some((p) => p.hora)), xt = conHoras ? x0 + 62 : x0 + 8;
    /** En uno o dos renglones, los que hagan falta. */
    const renglones = (c, txt, f, tam, max) => {
        const res = [""];
        for (const p of txt.split(/\s+/)) {
            const junto = `${res[res.length - 1]} ${p}`.trim();
            if (c.ancho(junto, f, tam) <= max || !res[res.length - 1])
                res[res.length - 1] = junto;
            else
                res.push(p);
        }
        return res;
    };
    const semana = (c, s, y) => {
        c.rect(x0, y - 6, x1 - x0, 20, COL.gris);
        c.textoMax(x0 + 8, y, s.fecha, "B", 11.5, COL.blanco, 220);
        const max = x1 - x0 - 250, tam = Math.min(11, 11 * max / Math.max(max, c.ancho(s.derecha, "B", 11)));
        c.derecha(x1 - 8, y, s.derecha, "B", tam, COL.blanco);
        y -= 25;
        if (s.sin) {
            c.textoMax(x0 + 8, y, s.sin, "S", 11, COL.negro, x1 - x0 - 16);
            return y - 24;
        }
        for (const p of s.partes) {
            if (p.seccion) {
                c.texto(xt, y, p.seccion.toUpperCase(), "B", 8.5, p.color);
                y -= 14;
            }
            if (p.hora)
                c.texto(x0 + 4, y, p.hora, "S", 8.5, COL.gris);
            if (p.cancion) {
                c.icono("cancion", xt, y - 3, 13);
                c.textoMax(xt + 17, y, p.titulo, "N", 10.5, COL.negro, XQ - xt - 27);
                c.textoMax(XQ, y, p.quien, "N", 10.5, COL.negro, x1 - XQ);
                if (p.sub) {
                    y -= 12;
                    c.textoMax(xt + 17, y, p.sub, "N", 9.5, COL.gris, x1 - xt - 17);
                }
                y -= 17;
                continue;
            }
            const m = minTxt(p.min, idioma), lineas = renglones(c, p.titulo, "B", 11, XQ - xt - 14 - c.ancho(m, "N", 9.5) - 4);
            c.textoMax(XQ, y, p.quien, "B", 11, COL.negro, x1 - XQ);
            if (p.debajo)
                c.textoMax(XQ, y - 13, p.debajo, "N", 10, COL.negro, x1 - XQ);
            let yy = y;
            lineas.forEach((l, i) => {
                const w = c.texto(xt, yy, l, "B", 11);
                if (i === lineas.length - 1)
                    c.texto(xt + w + 5, yy, m, "N", 9.5, COL.gris);
                yy -= 13;
            });
            if (p.sub) {
                c.textoMax(xt, yy, p.sub, "N", 9.5, COL.gris, XQ - xt - 14);
                yy -= 13;
            }
            y = Math.min(yy, p.debajo ? y - 26 : y - 13) - 5;
        }
        return y - 12;
    };
    const medir = lienzo(lib, null, F), arriba = H - 74, abajo = 30;
    let c = null, y = 0;
    for (const s of semanas) {
        const alto = -semana(medir, s, 0);
        if (!c || y - alto < abajo) {
            c = lienzo(lib, doc.addPage([W, H]), F);
            c.texto(x0, H - 40, titulo, "B", 16.5);
            c.derecha(x1, H - 40, mes, "B", 13, COL.gris);
            c.textoMax(x0, H - 53, congregacion, "N", 10, COL.gris, x1 - x0);
            y = arriba;
        }
        y = semana(c, s, y);
    }
    return doc.save();
}
/** Lo que ocupa la columna de las horas, a la izquierda del programa. */
const ANCHO_HORAS = 53;
function disenoClasico(prog, { lib, doc, F, T, idioma, congregacion, porHoja, hora }) {
    const W = 612, H = 792, X0 = 33, XB = 361, XN = 367, XA = 471, XL = 298;
    const disponible = H - 60 - 26;
    const hojas = [];
    let actual = [], alto = 0;
    for (const s of prog.semanas) {
        let a = alturaSemana(s) + (actual.length ? 12 : 0);
        const lleno = porHoja ? actual.length >= porHoja : alto + a > disponible;
        if (actual.length && lleno) {
            hojas.push(actual);
            actual = [];
            alto = 0;
            a = alturaSemana(s);
        }
        actual.push(s);
        alto += a;
    }
    if (actual.length)
        hojas.push(actual);
    for (const hoja of hojas) {
        const pag = doc.addPage([W, H]);
        const c = lienzo(lib, pag, F);
        // cabecera de la página
        c.centro(133, H - 33, congregacion, "B", 11);
        c.rect(X0, H - 39, 200, 2, COL.gris);
        c.rect(X0, H - 42, 200, 1, COL.gris);
        c.texto(245, H - 33, T.titulo, "T", 16.5);
        let y0 = H - 60;
        const total = hoja.reduce((t, s) => t + alturaSemana(s), 0) + 12 * (hoja.length - 1);
        // con las horas hace falta una columna más a la izquierda: se encoge un poco todo
        const f = Math.min(hora ? 0.92 : 1, disponible / total);
        if (f < 1) {
            const arriba = y0 + 14;
            c.transformar(f, 0, 0, f, hora ? (W - f * (576 + X0 - ANCHO_HORAS)) / 2 : W * (1 - f) / 2, arriba * (1 - f));
        }
        const est = { y: y0 };
        hoja.forEach((s, k) => semanaClasica(c, s, k === 0, est, { T, idioma, X0, XB, XN, XA, XL, hora }));
        if (f < 1)
            c.restaurar();
    }
}
function semanaClasica(c, s, primera, est, { T, idioma, X0, XB, XN, XA, XL, hora }) {
    if (!primera) {
        c.rect(X0, est.y + 4, 576 - X0, 12, COL.negro);
        est.y -= 12;
    }
    let y = est.y;
    if (s.asamblea) { // semana de asamblea: no hay reunión
        c.texto(38, y, L.rangoSemana(s.fecha, idioma), "B", 10);
        c.rect(X0, y - 34, 576 - X0, 24, [0.93, 0.91, 0.97]);
        c.centro((X0 + 576) / 2, y - 26, s.asamblea, "B", 12.5);
        est.y = y - 56;
        return;
    }
    const horas = horario(s, hora);
    const ponHora = (id, yy) => c.texto(X0 - ANCHO_HORAS, yy, textoRango(horas[id]), "S", 8.5, COL.gris);
    const cancion = (id, yy) => { ponHora(id, yy); c.icono("cancion", 36, yy - 3, 13); };
    const nombre = (x, yy, t, ancho = 96, tam = 11) => c.textoMax(x, yy, t, "N", tam, COL.negro, ancho);
    const punto = (x, yy, color) => c.circulo(x, yy + 3.2, 1.5, color);
    const barra = (yy, titulo, tipo, color, ancho = XB, columnas = true) => {
        c.icono(tipo, X0, yy - 6, 20, color);
        c.rect(X0 + 22.5, yy - 6, ancho - X0 - 22.5, 20, color);
        c.texto(62, yy + 0.4, titulo, "B", 10, COL.blanco);
        if (columnas) {
            c.texto(XN, yy - 2, T.aud, "B", 8, COL.gris);
            c.texto(XA, yy - 2, T.aux, "B", 8, COL.gris);
        }
    };
    const lineaParte = (yy, num, titulo, minutos, hasta = XL - 6) => {
        c.texto(44, yy, `${num}.`);
        const m = minTxt(minutos, idioma);
        const wm = c.ancho(m, "N", 10);
        const ancho = c.textoMax(55, yy, titulo, "N", 11, COL.negro, hasta - 55 - wm - 8);
        c.texto(Math.min(Math.max(238, 55 + ancho + 8), hasta - wm), yy, m, "N", 10);
    };
    const w = c.texto(38, y, L.rangoSemana(s.fecha, idioma), "B", 10);
    c.textoMax(38 + w + 3, y, `| ${T.lectura}: ${s.lectura_semanal || ""}`, "B", 11, COL.negro, 310 - w);
    c.textoMax(XN, y, `${T.presidente}: ${s.presidente || ""}`, "B", 11, COL.negro, 576 - XN);
    y -= 15;
    c.textoMax(XN, y, `${T.consejero}: ${s.consejero || ""}`, "B", 10, COL.negro, 576 - XN);
    y -= 15;
    cancion("cancion1", y);
    /** «Canción 12» y, más pequeño, su nombre y el texto bíblico. */
    const lineaCancion = (k, hasta) => {
        const w = c.texto(52, y, s.canciones[k] ? `${T.cancion} ${s.canciones[k]}` : T.cancion);
        const nom = nombreYTexto(s.canciones[k], idioma);
        if (nom)
            c.textoMax(52 + w + 7, y, nom, "N", 9.5, COL.gris, hasta - 59 - w);
        return nom ? 0 : w;
    };
    const anchoCan = lineaCancion(0, XN - 8);
    if (s.oracion_inicial && anchoCan)
        c.texto(52 + anchoCan, y, `   ·   ${T.oracion}: ${s.oracion_inicial}`);
    if (s.limpieza) {
        const t = `${T.limpieza} ${s.limpieza}`;
        c.rect(XN - 1, y - 2, c.ancho(t, "B", 8) + 3, 10, [0.66, 0.94, 0.94]);
        c.texto(XN, y, t, "B", 8);
    }
    if (s.oracion_inicial && !anchoCan) {
        y -= 14;
        c.texto(52, y, `${T.oracion}: ${s.oracion_inicial}`);
    }
    y -= 15;
    punto(46, y, COL.gris);
    ponHora("intro", y);
    const wi = c.texto(52, y, T.intro);
    c.texto(52 + wi + 8, y, minTxt(1, idioma), "N", 10);
    y -= 25;
    barra(y, T.tesoros, "tesoros", COL.gris);
    y -= 19;
    s.tesoros.forEach((p, i) => {
        const esLectura = L.sinAcentos(p.titulo).toLowerCase().includes("lectura");
        ponHora(`tesoros:${i}`, y);
        lineaParte(y, i + 1, p.titulo, p.min, esLectura ? XL - 6 : XN - 8);
        if (i === s.tesoros.length - 1 && esLectura)
            c.texto(XL, y, T.est, "B", 8, COL.gris);
        nombre(XN - (i < 2 ? 2 : 0), y, p.p, 96, i < 2 ? 10 : 11);
        if (p.a)
            nombre(XA, y, p.a, 576 - XA);
        y -= 14.5;
    });
    y -= 7;
    barra(y, T.maestros, "maestros", COL.mostaza);
    y -= 19;
    const base = s.tesoros.length;
    s.maestros.forEach((p, i) => {
        const ayu = L.conAyudante(p);
        const yy = y - 6;
        ponHora(`maestros:${i}`, yy);
        lineaParte(yy, base + i + 1, p.titulo, p.min);
        if (ayu) {
            c.texto(XL, y + 2, T.est2, "B", 8, COL.gris);
            c.texto(XL, y - 8, T.ayu, "B", 8, COL.gris);
            nombre(XN, y + 1, p.p);
            nombre(XN + 12, y - 12, p.p2, 84);
            nombre(XA, y + 1, p.a, 576 - XA);
            nombre(XA + 12, y - 12, p.a2, 576 - XA - 12);
        }
        else {
            c.texto(XL, yy, T.est, "B", 8, COL.gris);
            nombre(XN, yy, p.p);
            nombre(XA, yy, p.a, 576 - XA);
        }
        y -= 26;
    });
    y -= 5;
    barra(y, T.vida, "vida", COL.granate, 412, false);
    y -= 19;
    cancion("cancion2", y);
    lineaCancion(1, 576);
    y -= 14.5;
    let num = base + s.maestros.length;
    for (const [i, p] of s.vida.entries()) {
        num += 1;
        ponHora(`vida:${i}`, y);
        lineaParte(y, num, p.titulo, p.min, 398);
        nombre(406, y, p.p, 576 - 406);
        y -= 14.5;
    }
    num += 1;
    ponHora("estudio", s.visita ? y : y - 6.5);
    if (s.visita) {
        lineaParte(y, num, T.sup, 30);
        y -= 16;
    }
    else {
        const e = s.estudio;
        c.textoMax(406, y, `${T.conductor}: ${e.conductor || ""}`, "B", 11, COL.negro, 576 - 406);
        c.textoMax(406, y - 13, `${T.lector}: ${e.lector || ""}`, "B", 11, COL.negro, 576 - 406);
        lineaParte(y - 6.5, num, e.titulo, e.min, 398);
        y -= 28;
    }
    y -= 4;
    punto(46, y, COL.granate);
    ponHora("conclusion", y);
    c.texto(52, y, T.conclusion);
    c.texto(190, y, minTxt(3, idioma), "N", 10);
    y -= 14;
    cancion("cancion3", y);
    lineaCancion(2, 576);
    y -= 14;
    if (s.oracion_final) {
        c.texto(52, y, `${T.oracion}: ${s.oracion_final}`);
        y -= 14;
    }
    est.y = y - 6;
}
async function disenoGuia(prog, { lib, doc, F, T, idioma, congregacion, porHoja, logo, diaNormal, hora }) {
    const W = 792, H = 612, X0 = 40, XR = 505, XFIN = W - 30;
    let imgLogo = null;
    if (logo) {
        try {
            imgLogo = logo.tipo === "image/png" ? await doc.embedPng(logo.bytes) : await doc.embedJpg(logo.bytes);
        }
        catch {
            imgLogo = null;
        }
    }
    const partir = (c, t, tam, max) => {
        const res = [];
        let act = "";
        for (const p of t.split(/\s+/)) {
            const prueba = (act + " " + p).trim();
            if (c.ancho(prueba, "B", tam) <= max || !act)
                act = prueba;
            else {
                res.push(act);
                act = p;
            }
        }
        if (act)
            res.push(act);
        return res.length ? res : [""];
    };
    const espaciado = (c, x, y, t, f, tam, sep, color) => {
        for (const ch of t) {
            c.texto(x, y, ch, f, tam, color);
            x += c.ancho(ch, f, tam) + sep;
        }
        return x;
    };
    const cursiva = (c, x, y, t, tam = 12.5, color = [0.15, 0.15, 0.15], max = null) => {
        if (!t)
            return;
        while (max && c.ancho(t, "N", tam) > max && tam > 8)
            tam -= 0.5;
        c.inclinado(x, y, t, "N", tam, color);
    };
    const HUECO = hora ? 66 : 0; // la columna de las horas, delante de los nombres
    const dibujar = (c, s, ajuste = 0) => {
        const horas = horario(s, hora);
        const ponHora = (ini, fin = ini) => { if (horas[ini])
            c.derecha(XR - 14, y, textoRango({ ini: horas[ini].ini, fin: horas[fin].fin }), "S", tam - 3, COL.tit); };
        const filas = 3 + s.tesoros.length + 1 + s.maestros.length + 1 + s.vida.length + 3;
        const extra = s.tesoros.filter((p) => p.a).length + s.maestros.filter((p) => p.a).length
            + s.canciones.filter((x, k) => nombreYTexto(x, idioma) || (k === 0 && s.oracion_inicial)).length;
        const paso = Math.max(14, Math.min(33, (H - 150 - extra * 13) / filas) - ajuste);
        const tam = paso >= 30 ? 14.5 : paso >= 26 ? 13.5 : paso >= 23 ? 12.5 : 11.5;
        /** El nombre de la canción y su texto bíblico, en pequeño debajo del número. */
        const nombreDebajo = (k, x) => {
            // en la del principio, quien preside está en su línea y la oración va debajo
            const nom = nombreYTexto(s.canciones[k], idioma), reza = k === 0 ? s.oracion_inicial : "";
            if (!nom && !reza)
                return;
            y -= 13;
            if (nom)
                c.textoMax(x, y, k === 1 ? nom : `${T.cancion}: ${nom}`, "N", 9.5, COL.cita, XR - 14 - x);
            if (reza)
                cursiva(c, XR, y, `${T.oracion}: ${reza}`, 9.5, [0.4, 0.4, 0.4], XFIN - XR);
        };
        let y = H - 62, xt = X0;
        if (imgLogo) {
            const al = 38, an = al * imgLogo.width / imgLogo.height;
            if (c.pagina)
                c.pagina.drawImage(imgLogo, { x: X0, y: y - 12, width: an, height: al });
            xt = X0 + an + 14;
        }
        espaciado(c, xt, y, T.gtitulo, "B", 14.5, 1.1, COL.tit);
        y -= 34;
        const d = L.partes(L.diaReunion(s.fecha, s.visita, diaNormal));
        const dia = `${L.nombreDia(!!s.visita, idioma, diaNormal)} ${d.d} ${L.mesTxt(d.m, idioma)}`.toUpperCase();
        espaciado(c, X0 + 2, y, dia, "N", 8, 1.2, [0.25, 0.25, 0.25]);
        const x = espaciado(c, X0 + 210, y - 1, "|", "B", 13, 0, COL.tit) + 8;
        const lect = (s.lectura_semanal || "").toUpperCase().replace(/\s*,\s*/g, " - ").replace(/\s+/g, " ");
        espaciado(c, x, y - 1, lect, "B", 12, 1.4, COL.tit);
        y -= 10;
        c.linea(X0, y, XFIN, y, 2.4, [0.42, 0.42, 0.42]);
        y -= paso + 6;
        c.icono("cancion", X0 + 8, y - 5, 21);
        const w = c.texto(X0 + 45, y, `${T.cancion} ${s.canciones[0] || ""} ${T.i_oracio} | ${T.intro}`, "B", tam);
        c.texto(X0 + 45 + w + 3, y, minTxt(1, idioma), "N", tam - 2.5);
        ponHora("cancion1", "intro");
        cursiva(c, XR, y, `${T.presi}: ${s.presidente || ""}`, tam, undefined, XFIN - XR);
        nombreDebajo(0, X0 + 45);
        y -= paso + 2;
        let num = 0;
        const seccion = (titulo, tipo, color) => {
            c.icono(tipo, X0 + 3, y - 6, 24, color);
            c.texto(X0 + 45, y, titulo, "B", tam, color);
            y -= paso;
        };
        const lineaParte = (id, titulo, minutos, color, derecha = "", cita = "", derecha2 = "") => {
            num += 1;
            const lineas = partir(c, `${num}.  ${titulo}`, tam, XR - X0 - 70 - HUECO);
            ponHora(id);
            lineas.forEach((l, k) => {
                const ww = c.texto(X0 + 10, y, l, "B", tam, color);
                if (k === lineas.length - 1) {
                    let xx = X0 + 10 + ww + 5;
                    if (cita)
                        xx += c.texto(xx, y, cita, "B", tam - 3, COL.cita) + 4;
                    c.texto(xx, y, minTxt(minutos, idioma), "N", tam - 2.5);
                }
                if (k < lineas.length - 1)
                    y -= tam + 3;
            });
            const alto = (lineas.length - 1) * (tam + 3);
            cursiva(c, XR, y + alto / 2, derecha, tam, undefined, XFIN - XR);
            if (derecha2) {
                y -= 13;
                cursiva(c, XR, y + alto / 2, derecha2, 9.5, [0.4, 0.4, 0.4], XFIN - XR);
            }
            y -= paso;
        };
        const pareja = (p, sala) => L.nombresParte(p, sala).join(" / ");
        seccion(T.tesoros, "tesoros", COL.tes);
        for (const [i, p] of s.tesoros.entries()) {
            let titulo = p.titulo, cita = "";
            const m = titulo.match(/^\s*(lectura de la b[ií]blia)\s*[:.\-–]?\s*(.*)$/i);
            if (m) {
                titulo = m[1];
                cita = m[2].trim();
            }
            const esLec = L.sinAcentos(titulo).toLowerCase().includes("lectura");
            lineaParte(`tesoros:${i}`, titulo, p.min, COL.tes, p.p || "", cita, esLec && p.a ? `${T.aux}: ${p.a}` : "");
        }
        seccion(T.maestros, "maestros", COL.mae);
        for (const [i, p] of s.maestros.entries())
            lineaParte(`maestros:${i}`, p.titulo, p.min, COL.mae, pareja(p, "P"), "", p.a ? `${T.aux}: ${pareja(p, "A")}` : "");
        seccion(T.vida, "vida", COL.vida);
        c.icono("cancion", X0 + 8, y - 5, 21);
        ponHora("cancion2");
        c.texto(X0 + 45, y, `${T.cancion} ${s.canciones[1] || ""}`, "B", tam);
        nombreDebajo(1, X0 + 45);
        y -= paso;
        for (const [i, p] of s.vida.entries())
            lineaParte(`vida:${i}`, p.titulo, p.min, COL.vida, p.p || "");
        const e = s.estudio;
        if (s.visita)
            lineaParte("estudio", T.sup, 30, COL.vida);
        else {
            const der = [e.conductor || "", e.lector ? `${T.lector}: ${e.lector}` : ""].filter(Boolean).join(" / ");
            lineaParte("estudio", e.titulo || "Estudi bíblic de congregació", e.min || 30, COL.vida, der);
            if (e.material) {
                const yy = y + paso;
                const xx = X0 + 10 + c.ancho(`${num}.  ${e.titulo || ""}`, "B", tam) + 5 + c.ancho(minTxt(e.min || 30, idioma), "N", tam - 2.5) + 6;
                cursiva(c, xx, yy, e.material, tam - 1, COL.cita, XR - xx - 10 - HUECO);
            }
        }
        ponHora("conclusion", "cancion3");
        const wc = c.texto(X0 + 12, y, T.conclusion, "B", tam);
        let xx = X0 + 12 + wc + 3;
        xx += c.texto(xx, y, minTxt(3, idioma), "N", tam - 2.5) + 5;
        xx += c.texto(xx, y, "|", "B", tam) + 6;
        c.icono("cancion", xx - 2, y - 3, 17);
        c.texto(xx + 18, y, `${T.cancion} ${s.canciones[2] || ""} ${T.i_oracio}`, "B", tam);
        cursiva(c, XR, y, s.oracion_final ? `${T.oracion}: ${s.oracion_final}` : "", tam, undefined, XFIN - XR);
        nombreDebajo(2, xx + 18);
        c.derecha(XFIN, 24, congregacion, "N", 8, [0.55, 0.55, 0.55]);
        return y;
    };
    const ajusteDe = (s) => {
        const medir = lienzo(lib, null, F);
        for (const a of [0, 1.5, 3, 4.5, 6, 8, 10, 12])
            if (dibujar(medir, s, a) >= 34)
                return a;
        return 12;
    };
    const semanas = prog.semanas.filter((s) => !s.asamblea && [...s.tesoros, ...s.maestros, ...s.vida].some((p) => p.titulo));
    if (porHoja === 2) {
        const PW = 612, PH = 792, esc = Math.min(PW / W, (PH / 2) / H);
        for (let i = 0; i < semanas.length; i += 2) {
            const pag = doc.addPage([PW, PH]);
            semanas.slice(i, i + 2).forEach((s, k) => {
                const c = lienzo(lib, pag, F);
                c.pagina = pag;
                c.transformar(esc, 0, 0, esc, (PW - W * esc) / 2, (k === 0 ? PH / 2 : 0) + (PH / 2 - H * esc) / 2);
                dibujar(c, s, ajusteDe(s));
                c.restaurar();
            });
            lienzo(lib, pag, F).linea(30, PH / 2, PW - 30, PH / 2, 0.6, [0.75, 0.75, 0.75], [3, 3]);
        }
    }
    else {
        for (const s of semanas) {
            const pag = doc.addPage([W, H]);
            const c = lienzo(lib, pag, F);
            c.pagina = pag;
            dibujar(c, s, ajusteDe(s));
        }
    }
}
// ---------------------------------------------------------------- hojitas S-89
const BASES = [1, 8, 15, 22];
export function agruparEnHojas(asigs) {
    const hojas = [];
    const fechas = [...new Set(asigs.filter((a) => a.incluir !== false).map((a) => a.fecha))].sort();
    for (const f of fechas) {
        const sem = asigs.filter((a) => a.fecha === f && a.incluir !== false);
        const p = sem.filter((a) => a.sala === "P"), x = sem.filter((a) => a.sala === "A");
        const n = sem[0].semana;
        const resto = [...p.slice(4), ...x.slice(4)];
        if (p.length)
            hojas.push({ fecha: f, semana: n, salas: "P", grupo: p.slice(0, 4) });
        if (x.length)
            hojas.push({ fecha: f, semana: n, salas: "A", grupo: x.slice(0, 4) });
        for (let i = 0; i < resto.length; i += 4)
            hojas.push({ fecha: f, semana: n, salas: "PA", grupo: resto.slice(i, i + 4) });
    }
    return hojas;
}
export function nombreHoja(h) {
    return { P: `${h.semana}-P`, A: `${h.semana}-A`, PA: `${h.semana}-P y A` }[h.salas];
}
/** Rellena la plantilla S-89 (4 hojitas por página) con hasta 4 asignaciones. */
export async function rellenarHojita(plantilla, grupo, idioma = "es", diaNormal = 2) {
    const lib = await pdflib();
    const doc = await lib.PDFDocument.load(plantilla);
    const form = doc.getForm();
    doc.registerFontkit(lib.fontkit);
    const fuente = await doc.embedFont(await bytesFuente("AsignacionesSans-Regular.ttf"), { subset: false });
    BASES.forEach((b, i) => {
        const a = grupo[i];
        const poner = (n, v) => {
            try {
                const campo = form.getTextField(`900_${n}_Text_SanSerif`);
                campo.setFontSize(10.5);
                campo.setText(v || "");
            }
            catch { }
        };
        const marcar = (n, v) => { try {
            const cb = form.getCheckBox(`900_${n}_CheckBox`);
            v ? cb.check() : cb.uncheck();
        }
        catch { } };
        if (a) {
            poner(b, a.estudiante);
            poner(b + 1, L.TIPOS[a.tipo][2] ? a.ayudante : "");
            poner(b + 2, L.fechaLarga(L.diaReunion(a.fecha, a.visita, diaNormal), idioma));
            poner(b + 3, a.intervencion);
            marcar(b + 4, a.sala === "P");
            marcar(b + 5, a.sala === "A");
        }
        else {
            for (let k = 0; k < 4; k++)
                poner(b + k, "");
        }
    });
    try {
        form.updateFieldAppearances(fuente);
    }
    catch { }
    // se «aplana» para que se vea igual en cualquier móvil o impresora (y no se pueda cambiar sin querer)
    try {
        form.flatten();
    }
    catch { }
    return await doc.save();
}
// ---------------------------------------------------------------- imágenes (vista previa y recortes)
export async function renderizar(bytes, ancho = 900, paginas = null) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: bytes.slice(0) }).promise;
    const res = [];
    for (let i = 1; i <= doc.numPages; i++) {
        if (paginas && !paginas.includes(i))
            continue;
        const pag = await doc.getPage(i);
        const v1 = pag.getViewport({ scale: 1 });
        const vp = pag.getViewport({ scale: ancho / v1.width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pag.render({ canvasContext: ctx, viewport: vp, annotationMode: lib.AnnotationMode.ENABLE_FORMS }).promise;
        res.push(canvas);
    }
    return res;
}
/** Las 4 hojitas de la página como imágenes recortadas (para mandar cada una por WhatsApp). */
export async function recortes(bytes) {
    const [lienzoPag] = await renderizar(bytes, 1700, [1]);
    const W = lienzoPag.width, H = lienzoPag.height;
    const cuadrantes = [[0, 0], [W / 2, 0], [0, H / 2], [W / 2, H / 2]];
    return cuadrantes.map(([x, y]) => {
        const m = Math.round(0.04 * W / 2);
        let cx = x + m, cy = y + m, cw = W / 2 - 2 * m, ch = H / 2 - 2 * m;
        // se ajusta al contenido (sin márgenes blancos)
        const ctx = lienzoPag.getContext("2d");
        const img = ctx.getImageData(cx, cy, cw, ch).data;
        let x0 = cw, y0 = ch, x1 = 0, y1 = 0;
        for (let yy = 0; yy < ch; yy += 2) {
            for (let xx = 0; xx < cw; xx += 2) {
                const o = (yy * cw + xx) * 4;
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
        out.getContext("2d").drawImage(lienzoPag, cx, cy, cw, ch, 0, 0, cw, ch);
        return out;
    });
}
export const aBlob = (canvas, tipo = "image/png") => new Promise((ok) => canvas.toBlob(ok, tipo, 0.92));
// ---------------------------------------------------------------- asistencia a las reuniones de un año de servicio
/** Una hoja A4 con la asistencia de cada mes (lo que pide el S-88). Los textos llegan ya traducidos. */
export async function generarAsistencia({ titulo, subtitulo, grupos, columnas, mes, filas, media }) {
    const { lib, doc, F } = await prepararDoc(`${titulo} ${subtitulo}`);
    const negro = lib.rgb(0, 0, 0), gris = lib.rgb(0.93, 0.93, 0.93), W = 595.28, M = 40;
    const pg = doc.addPage([W, 841.89]);
    const cMes = 110, c = (W - 2 * M - cMes) / 6, h = 24;
    const celda = (txt, x, y, w, { f = F.N, fondo = null, izq = false } = {}) => {
        pg.drawRectangle({ x, y, width: w, height: h, borderColor: negro, borderWidth: 0.6, color: fondo || undefined });
        let tam = 10;
        while (tam > 6 && f.widthOfTextAtSize(txt, tam) > w - 8)
            tam -= 0.25;
        pg.drawText(txt, { x: izq ? x + 6 : x + (w - f.widthOfTextAtSize(txt, tam)) / 2, y: y + 8, size: tam, font: f, color: negro });
    };
    let y = 841.89 - M - 14;
    pg.drawText(titulo, { x: M, y, size: 15, font: F.B, color: negro });
    y -= 20;
    pg.drawText(subtitulo, { x: M, y, size: 10.5, font: F.N, color: negro });
    y -= 18 + h;
    celda("", M, y, cMes, { fondo: gris });
    grupos.forEach((g, i) => celda(g, M + cMes + i * 3 * c, y, 3 * c, { f: F.B, fondo: gris }));
    y -= h;
    celda(mes, M, y, cMes, { f: F.S, fondo: gris, izq: true });
    for (let i = 0; i < 6; i++)
        celda(columnas[i % 3], M + cMes + i * c, y, c, { f: F.S, fondo: gris });
    for (const fila of filas) {
        y -= h;
        fila.forEach((txt, i) => celda(txt, i ? M + cMes + (i - 1) * c : M, y, i ? c : cMes, { izq: !i, f: i % 3 === 0 && i ? F.B : F.N }));
    }
    y -= h;
    celda(media[0], M, y, cMes, { f: F.B, fondo: gris, izq: true });
    [1, 2].forEach((i) => {
        const x = M + cMes + (i - 1) * 3 * c;
        celda("", x, y, 2 * c, { fondo: gris });
        celda(media[i], x + 2 * c, y, c, { f: F.B, fondo: gris });
    });
    return doc.save();
}
// ---------------------------------------------------------------- S-13: Registro de asignación de territorio
/** El S-13 de un año de servicio con el diseño del impreso: 20 territorios por hoja, 4 asignaciones por fila. */
export async function generarS13(filas, anio, { fechaTxt = (x) => x || "", congregacion = "" } = {}) {
    const { lib, doc, F } = await prepararDoc(`S-13 ${anio}-${anio + 1}`);
    const negro = lib.rgb(0, 0, 0), gris = lib.rgb(0.93, 0.93, 0.93);
    const W = 595.28, H = 841.89, M = 30;
    const cNum = 36, cUlt = 58, cAsig = (W - 2 * M - cNum - cUlt) / 4;
    const POR_HOJA = 20, hFila = 15, hCab = 24;
    const ajustar = (txt, f, tam, ancho) => {
        let t = String(txt || "");
        while (tam > 5.5 && f.widthOfTextAtSize(t, tam) > ancho)
            tam -= 0.25;
        while (t.length > 1 && f.widthOfTextAtSize(t, tam) > ancho)
            t = t.slice(0, -2) + "…";
        return [t, tam];
    };
    const texto = (pg, txt, x, y, ancho, { f = F.N, tam = 8, centro = true } = {}) => {
        const [t, s] = ajustar(txt, f, tam, ancho - 4);
        const w = f.widthOfTextAtSize(t, s);
        pg.drawText(t, { x: centro ? x + (ancho - w) / 2 : x + 3, y, size: s, font: f, color: negro });
    };
    const caja = (pg, x, y, w, h, fondo = null) => pg.drawRectangle({ x, y, width: w, height: h, borderColor: negro, borderWidth: 0.6, color: fondo || undefined });
    const paginas = Math.max(1, Math.ceil(filas.length / POR_HOJA));
    for (let p = 0; p < paginas; p++) {
        const pg = doc.addPage([W, H]);
        let y = H - M - 14;
        const tit = "REGISTRO DE ASIGNACIÓN DE TERRITORIO";
        pg.drawText(tit, { x: (W - F.B.widthOfTextAtSize(tit, 13)) / 2, y, size: 13, font: F.B, color: negro });
        y -= 24;
        const anioTxt = `${anio}-${anio + 1}`;
        pg.drawText("Año de servicio:", { x: M, y, size: 10, font: F.S, color: negro });
        pg.drawText(anioTxt, { x: M + 86, y, size: 10, font: F.N, color: negro });
        pg.drawLine({ start: { x: M + 82, y: y - 3 }, end: { x: M + 170, y: y - 3 }, thickness: 0.6, color: negro });
        if (congregacion) {
            const c = `Congregación ${congregacion}`;
            pg.drawText(c, { x: W - M - F.N.widthOfTextAtSize(c, 10), y, size: 10, font: F.N, color: negro });
        }
        y -= 16;
        // cabecera: dos filas
        const yc = y - 2 * hCab;
        caja(pg, M, yc, cNum, 2 * hCab, gris);
        caja(pg, M + cNum, yc, cUlt, 2 * hCab, gris);
        texto(pg, "Núm. de", M, yc + hCab + 4, cNum, { f: F.S, tam: 7.5 });
        texto(pg, "terr.", M, yc + hCab - 6, cNum, { f: F.S, tam: 7.5 });
        ["Última fecha", "en que se", "completó*"].forEach((l, i) => texto(pg, l, M + cNum, yc + hCab + 9 - i * 9, cUlt, { f: F.S, tam: 7.5 }));
        for (let k = 0; k < 4; k++) {
            const x = M + cNum + cUlt + k * cAsig;
            caja(pg, x, yc + hCab, cAsig, hCab, gris);
            texto(pg, "Asignado a", x, yc + hCab + 8, cAsig, { f: F.S, tam: 8.5 });
            for (let j = 0; j < 2; j++) {
                caja(pg, x + j * cAsig / 2, yc, cAsig / 2, hCab, gris);
                const l = j ? ["Fecha en que", "se completó"] : ["Fecha en que", "se asignó"];
                texto(pg, l[0], x + j * cAsig / 2, yc + 13, cAsig / 2, { f: F.S, tam: 6.5 });
                texto(pg, l[1], x + j * cAsig / 2, yc + 5, cAsig / 2, { f: F.S, tam: 6.5 });
            }
        }
        y = yc;
        for (const fila of filas.slice(p * POR_HOJA, (p + 1) * POR_HOJA)) {
            const y0 = y - 2 * hFila;
            caja(pg, M, y0, cNum, 2 * hFila);
            caja(pg, M + cNum, y0, cUlt, 2 * hFila);
            texto(pg, String(fila.numero).padStart(2, "0"), M, y0 + hFila - 3, cNum, { f: F.B, tam: 10 });
            texto(pg, fechaTxt(fila.ultima), M + cNum, y0 + hFila - 3, cUlt, { tam: 8.5 });
            for (let k = 0; k < 4; k++) {
                const x = M + cNum + cUlt + k * cAsig, r = fila.asigs[k];
                caja(pg, x, y0 + hFila, cAsig, hFila);
                caja(pg, x, y0, cAsig / 2, hFila);
                caja(pg, x + cAsig / 2, y0, cAsig / 2, hFila);
                if (!r)
                    continue;
                texto(pg, r.hermano, x, y0 + hFila + 4.5, cAsig, { tam: 8.5 });
                texto(pg, fechaTxt(r.asignado), x, y0 + 4.5, cAsig / 2, { tam: 8.5 });
                texto(pg, fechaTxt(r.completado), x + cAsig / 2, y0 + 4.5, cAsig / 2, { tam: 8.5 });
            }
            y = y0;
        }
        const nota = "*Cuando comience una nueva hoja, anote en esta columna la última fecha en que cada territorio se completó.";
        pg.drawText(nota, { x: M, y: y - 14, size: 7.5, font: F.N, color: negro });
        pg.drawText("S-13-S", { x: M, y: M - 8, size: 7.5, font: F.N, color: negro });
        const np = `${p + 1}/${paginas}`;
        pg.drawText(np, { x: W - M - F.N.widthOfTextAtSize(np, 7.5), y: M - 8, size: 7.5, font: F.N, color: negro });
    }
    return doc.save();
}

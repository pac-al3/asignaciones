// Documentos y datos para las plantillas de Servicios.
import * as L from "../comun/logica.js";
import * as PDF from "../comun/pdfs.js";
import { sinColumnas } from "../comun/plantillas-columnas.js";
import * as S from "../datos/store.js";
import { idiomaActual, t } from "../idiomas/i18n.js";
import * as Sem from "../reunion/semanas.js";
import { cfg, COLORES, conLimpieza, dividido, etiquetaHueco, mesesVisibles, nombreMeses, nombres, PT, textoFecha, TURNOS_REUNION } from "./servicios-base.js";
const hex = (lib, h) => lib.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
/** El PDF: cada mes en una hoja apaisada, como la tabla de la pantalla, con los nombres completos. */
/** Los datos de los servicios para una plantilla propia (1.0.69): una reunión por bloque. */
export function datosServicios() {
    const bloques = [];
    for (const [aa, mm] of mesesVisibles()) {
        for (const mier of L.miercolesServicios(aa, mm)) {
            const asam = Sem.asamblea(mier);
            for (const cual of TURNOS_REUNION) {
                const d = { fecha: textoFecha(mier, cual, mm) };
                const evs = cual === "entre" ? Sem.eventosSemana(mier).map(Sem.nombreEvento) : [];
                const sin = asam || Sem.sinReunion(mier, cual);
                d.nota = sin || evs.join(" · ");
                if (!sin) {
                    const sem = (pu) => nombres(mier, dividido(pu) ? cual : "semana", pu); // 1.0.100: o los de esa reunión
                    const au = sem("audio");
                    Object.assign(d, { sonido: au[0] || "", video: au[1] || "", plataforma: sem("plataforma")[0] || "" });
                    // 1.0.99: tantos como se hayan elegido (acom1…acom6, micro1…micro6, plataforma2…)
                    for (let i = 0; i < 6; i++) {
                        d[`acom${i + 1}`] = sem("acomodador")[i] || "";
                        d[`micro${i + 1}`] = sem("micros")[i] || "";
                    }
                    for (let i = 1; i < 3; i++)
                        d[`plataforma${i + 1}`] = sem("plataforma")[i] || "";
                    const or = nombres(mier, cual, "oracion");
                    d.oracion1 = or[0] || "";
                    d.oracion2 = or[1] || "";
                    if (cual === "finde" && !(S.datos.servicios[mier] || {}).sin_atalaya)
                        d.atalaya = sem("atalaya")[0] || "";
                    if (cual === "entre") {
                        const g = Sem.limpiezaDe(mier);
                        if (g)
                            d.limpieza = `${g[0]} ${t("y")} ${g[1]}`;
                    }
                }
                bloques.push(d);
            }
        }
    }
    return { hoja: { meses: nombreMeses(), cong: cfg().congregacion ? t("Congregación {c}", { c: cfg().congregacion }) : "" }, bloques };
}
/** 1.0.137: la plantilla propia sin las columnas quitadas en «Diseño de la tabla» (la guardada no cambia). */
const DATOS_DE = { oracion: /^oracion\d$/, acomodador: /^acom\d$/, micros: /^micro\d$/, audio: /^(sonido|video)$/, plataforma: /^plataforma\d*$/, atalaya: /^atalaya$/ };
const TITULOS_DE = { acomodador: ["Acomodadores"], audio: ["Sonido / vídeo", "Vídeo / sonido", "Sonido", "Vídeo"], oracion: ["Oración"], atalaya: ["Lector de La Atalaya"] };
function plantillaAjustada(p) {
    const quitadas = L.columnasQuitadas(cfg());
    if (!quitadas.length)
        return p;
    const titulos = quitadas.flatMap((pu) => [PT(pu), ...["es", "va"].flatMap((id) => [L.puestoTxt(pu, id), L.puestoTxt(pu, id, true)]), ...(TITULOS_DE[pu] || []).flatMap((x) => [x, t(x)])]);
    return sinColumnas(p, (k) => quitadas.some((pu) => DATOS_DE[pu].test(k)), titulos);
}
export async function pdfServicios() {
    const P = await import("../comun/plantillas.js");
    if (P.propia("servicios"))
        return await P.generar("servicios", datosServicios(), plantillaAjustada(P.propia("servicios")), `${t("Servicios")} ${nombreMeses()}`);
    const meses = mesesVisibles();
    const { lib, doc, F } = await PDF.prepararDoc(`${t("Servicios")} ${nombreMeses()}`);
    const W = 595, H = 842, M = 22; // en vertical, como la hoja del tablón
    const cols = [...L.ordenPuestos(cfg()), ...(conLimpieza() ? ["limpieza"] : [])];
    const conOracion = cols.includes("oracion"); // 1.0.136: se puede quitar cualquier columna
    const anchoF = 84, pesos = { oracion: 1.25, acomodador: 1, micros: 1, audio: 1.05, plataforma: 0.95, atalaya: 0.95, limpieza: 0.7 };
    const base = (W - 2 * M - anchoF) / cols.reduce((x, c) => x + pesos[c], 0);
    const ancho = Object.fromEntries(cols.map((pu) => [pu, base * pesos[pu]]));
    const xDe = {};
    let xx = M + anchoF;
    for (const pu of cols) {
        xDe[pu] = xx;
        xx += ancho[pu];
    }
    const negro = lib.rgb(0.1, 0.1, 0.1), blanco = lib.rgb(1, 1, 1), gris = lib.rgb(0.42, 0.42, 0.42);
    const anchoTxt = (txt, f, tam) => f.widthOfTextAtSize(txt, tam);
    const caja = (pg, x, y, w, h, color) => pg.drawRectangle({ x, y, width: w, height: h, color: color ? hex(lib, color) : blanco });
    const texto = (pg, txt, f, tam, x, y, w, color = negro) => pg.drawText(txt, { x: x + (w - anchoTxt(txt, f, tam)) / 2, y, size: tam, font: f, color });
    const linea = (pg, x1, y1, x2, y2, grosor = 1, color = negro, discontinua = false) => pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: grosor, color, ...(discontinua ? { dashArray: [3, 2.5] } : {}) });
    // el nombre completo si cabe; si no, se acorta («S. Guillem») sin cambiarlo
    const ajustar = (nn, tam, w) => {
        for (const f of L.formasCortas(nn))
            if (anchoTxt(f, F.N, tam) <= w)
                return [f, tam];
        const f = L.formasCortas(nn).at(-1);
        let ts = tam;
        while (ts > 8 && anchoTxt(f, F.N, ts) > w)
            ts -= 0.25;
        return [f, ts];
    };
    /** Varios nombres en una casilla, cada uno en su línea; con etiqueta pequeña encima si se da (Sonido, Vídeo). */
    const nombresEn = (pg, ns, x, y, w, h, { separar = true, etiquetas = null, detras = null } = {}) => {
        const lista = ns.length ? ns : [""];
        if (!lista.some(Boolean))
            return;
        const paso = h / lista.length;
        lista.forEach((nn, k) => {
            const yy = y + h - paso * (k + 1);
            if (separar && k > 0)
                linea(pg, x + 6, yy + paso, x + w - 6, yy + paso, 0.6, gris);
            const etq = etiquetas && etiquetas[k];
            const tam = Math.min(11.5, paso * (etq ? 0.42 : 0.5));
            if (etq)
                texto(pg, etq.toUpperCase(), F.B, Math.min(7.5, tam * 0.62), x, yy + paso / 2 + tam * 0.55, w, gris);
            if (!nn)
                return;
            if (detras && detras[k]) {
                // el nombre y, detrás, en pequeño y gris: «inicio» / «conclusión»
                const tt = Math.max(5.5, Math.min(7, tam * 0.62));
                const wd = anchoTxt(detras[k], F.N, tt) + 3;
                const [f, ts] = ajustar(nn, tam, w - 10 - wd);
                const wn = anchoTxt(f, F.N, ts);
                const x0 = x + (w - wn - wd) / 2, yb = yy + paso / 2 - ts * 0.35;
                pg.drawText(f, { x: x0, y: yb, size: ts, font: F.N, color: negro });
                pg.drawText(detras[k], { x: x0 + wn + 3, y: yb, size: tt, font: F.N, color: gris });
                return;
            }
            const [f, ts] = ajustar(nn, tam, w - 10);
            texto(pg, f, F.N, ts, x, yy + paso / 2 - ts * (etq ? 0.75 : 0.35), w);
        });
    };
    const cong = cfg().congregacion ? t("Congregación {c}", { c: cfg().congregacion }) : "";
    // dos meses por hoja (como la del tablón) o uno
    const hojas = [];
    for (let i = 0; i < meses.length; i += 2)
        hojas.push(meses.slice(i, i + 2));
    for (const grupo of hojas) {
        const pg = doc.addPage([W, H]);
        const tit = grupo.map(([a, m]) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`).join(" – ");
        pg.drawText(`${t("Servicios")} · ${tit}`, { x: M, y: H - M - 16, size: 17, font: F.B, color: negro });
        if (cong)
            pg.drawText(cong, { x: W - M - anchoTxt(cong, F.N, 10), y: H - M - 14, size: 10, font: F.N, color: gris });
        const cabH = 26, hueco = 14;
        let y = H - M - 32;
        const filasTot = grupo.reduce((n, [a, m]) => n + L.miercolesServicios(a, m).length * 2, 0);
        const filaH = Math.min(46, Math.floor((y - M - grupo.length * (cabH + hueco)) / filasTot));
        for (const [aa, mm] of grupo) {
            const mierc = L.miercolesServicios(aa, mm);
            caja(pg, M, y - cabH, anchoF, cabH, null);
            texto(pg, L.mesTxt(mm, idiomaActual()).toUpperCase(), F.B, 11, M, y - cabH / 2 - 4, anchoF);
            for (const pu of cols) {
                caja(pg, xDe[pu], y - cabH, ancho[pu], cabH, COLORES[pu]);
                const tt = (pu === "limpieza" ? t("Limpieza") : PT(pu)).toUpperCase();
                let tam = 9.5;
                while (tam > 6 && anchoTxt(tt, F.B, tam) > ancho[pu] - 6)
                    tam -= 0.5;
                texto(pg, tt, F.B, tam, xDe[pu], y - cabH / 2 - tam * 0.35, ancho[pu]);
            }
            for (const x of [M, ...cols.map((c) => xDe[c]), W - M])
                linea(pg, x, y, x, y - cabH, 1);
            linea(pg, M, y, W - M, y, 1.5);
            y -= cabH;
            linea(pg, M, y, W - M, y, 2);
            for (const mier of mierc) {
                const asam = Sem.asamblea(mier);
                const yTop = y, yBase = yTop - 2 * filaH;
                for (const pu of cols)
                    caja(pg, xDe[pu], yBase, ancho[pu], 2 * filaH, asam ? null : COLORES[pu]);
                TURNOS_REUNION.forEach((cual, k) => {
                    const yy = yTop - (k + 1) * filaH;
                    const ft = textoFecha(mier, cual, mm);
                    const f = cual === "entre" ? F.B : F.N;
                    let tam = 11;
                    while (tam > 7 && anchoTxt(ft, f, tam) > anchoF - 10)
                        tam -= 0.5;
                    const evs = cual === "entre" && !asam ? Sem.eventosSemana(mier).map(Sem.nombreEvento) : [];
                    const sin = asam ? "" : Sem.sinReunion(mier, cual);
                    if (sin && cual === "finde" && !conOracion)
                        evs.push(sin);
                    pg.drawText(ft, { x: M + 7, y: yy + filaH / 2 - tam * 0.35 + (evs.length ? 5 : 0), size: tam, font: f, color: negro });
                    if (evs.length) {
                        let te = 7.5;
                        const tx = evs.join(" · ").toUpperCase();
                        while (te > 5.5 && anchoTxt(tx, F.B, te) > anchoF - 12)
                            te -= 0.25;
                        pg.drawText(tx, { x: M + 7, y: yy + filaH / 2 - 9, size: te, font: F.B, color: lib.rgb(0.66, 0.42, 0) });
                    }
                    if (asam)
                        return;
                    if (!conOracion)
                        return;
                    if (sin)
                        texto(pg, sin, F.B, 10.5, xDe.oracion, yy + filaH / 2 - 3.5, ancho.oracion);
                    else
                        nombresEn(pg, nombres(mier, cual, "oracion"), xDe.oracion, yy, ancho.oracion, filaH, { separar: false, detras: [cual === "finde" ? t("presidente") : t("inicio"), t("conclusión")] });
                });
                if (asam) {
                    const x0 = M + anchoF, wt = W - M - x0;
                    texto(pg, asam, F.B, 13, x0, yTop - filaH + 1, wt);
                    texto(pg, t("No hay reuniones esta semana"), F.N, 10.5, x0, yTop - filaH - 15, wt, gris);
                    for (const x of [M, x0, W - M])
                        linea(pg, x, yTop, x, yBase, x === M || x === W - M ? 2 : 1);
                }
                else {
                    // la raya entre las dos reuniones: en la fecha y en la oración (que es de cada reunión)
                    linea(pg, M, yTop - filaH, M + anchoF, yTop - filaH, 0.9, negro, true);
                    if (conOracion)
                        linea(pg, xDe.oracion, yTop - filaH, xDe.oracion + ancho.oracion, yTop - filaH, 0.9, negro, true);
                    // 1.0.100: cada puesto en su casilla (de la semana, o una por reunión); los acomodadores con su sitio
                    const sitios = L.sitiosAcomodador(cfg());
                    const enCasilla = (pu, cual, y0, h) => {
                        const ns = nombres(mier, cual, pu);
                        if (pu === "audio") {
                            if (L.cuantos(cfg()).audio === 1 && !ns[1])
                                nombresEn(pg, [ns[0] || ""], xDe.audio, y0, ancho.audio, h, { etiquetas: [PT("sonido")] });
                            else
                                nombresEn(pg, [ns[1] || "", ns[0] || ""], xDe.audio, y0, ancho.audio, h, { etiquetas: [PT("video"), PT("sonido")] });
                        }
                        else if (pu === "acomodador" && sitios) {
                            const lista = [...Array(Math.max(sitios.length, ns.filter(Boolean).length)).keys()].map((i) => ns[i] || "");
                            nombresEn(pg, lista, xDe[pu], y0, ancho[pu], h, { etiquetas: lista.map((_, i) => etiquetaHueco("acomodador", i)) });
                        }
                        else
                            nombresEn(pg, ns, xDe[pu], y0, ancho[pu], h);
                    };
                    for (const pu of L.PUESTOS_SEMANA.filter((x) => cols.includes(x))) {
                        if (dividido(pu)) {
                            TURNOS_REUNION.forEach((cual, k) => { if (!Sem.sinReunion(mier, cual))
                                enCasilla(pu, cual, yTop - (k + 1) * filaH, filaH); });
                            linea(pg, xDe[pu], yTop - filaH, xDe[pu] + ancho[pu], yTop - filaH, 0.9, negro, true);
                        }
                        else if (!(pu === "atalaya" && (S.datos.servicios[mier] || {}).sin_atalaya))
                            enCasilla(pu, "semana", yBase, 2 * filaH);
                    }
                    if (cols.includes("atalaya") && (S.datos.servicios[mier] || {}).sin_atalaya) {
                        const tx = t("Sin lectura (visita)");
                        let ts = 9;
                        while (ts > 5.5 && anchoTxt(tx, F.N, ts) > ancho.atalaya - 6)
                            ts -= 0.25;
                        texto(pg, tx, F.N, ts, xDe.atalaya, yTop - filaH - 3, ancho.atalaya, gris);
                    }
                    if (conLimpieza()) {
                        const g = Sem.limpiezaDe(mier);
                        if (g) {
                            texto(pg, t("Grupos"), F.N, 10, xDe.limpieza, yTop - filaH + 4, ancho.limpieza);
                            texto(pg, `${g[0]} ${t("y")} ${g[1]}`, F.B, 11, xDe.limpieza, yTop - filaH - 13, ancho.limpieza);
                        }
                    }
                    for (const x of [M, ...cols.map((c) => xDe[c]), W - M])
                        linea(pg, x, yTop, x, yBase, x === M || x === W - M ? 2 : 1);
                }
                linea(pg, M, yBase, W - M, yBase, 2);
                y = yBase;
            }
            y -= hueco;
        }
    }
    return await doc.save();
}

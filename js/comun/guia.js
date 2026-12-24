import { perfilDeParte } from "./hermanos-reglas.js";
import { hastaLaLeccion, parrafosDeRenglones } from "./guia-info.js";
import { parte, semanaVacia } from "./modelo.js";
import { MESES, MESES_EN, MESES_VA, diaSemana, fechaValida, masDias, may, sinAcentos } from "./texto-fechas.js";
// ---------------------------------------------------------------- Guía de actividades (texto del PDF)
const COMBINAR = { "´": "́", "`": "̀", "¨": "̈", "ˆ": "̂", "˜": "̃", "¸": "̧" };
export function juntarTildes(t) {
    // el PDF guarda la tilde suelta antes de la letra: «oraci ´\no» -> «oració»
    t = t.replace(/ ?([´`¨ˆ˜¸]) ?\n? ?([\p{L}\p{N}_ı])/gu, (_, marca, letra) => {
        if (letra === "ı")
            letra = "i";
        if (letra.normalize("NFD").length > 1 || !/\p{L}/u.test(letra))
            return letra; // ya llevaba tilde
        return (letra + COMBINAR[marca]).normalize("NFC");
    });
    t = t.replace(/ ?[´˜¨`ˆ˘˙]\s*\n/g, "");
    t = t.replace(/ ?[´˜¨`ˆ˙](?=\S)/g, "");
    return t.replace(/ı/g, "i").replace(RE_PEGADAS, "$1 $2");
}
// al juntar la tilde se pierde el espacio de delante si la palabra empieza por ella: «por ´el» -> «porél»
const RE_PEGADAS = new RegExp("(?<!\\p{L})(al?|del?|el|las?|los|una?|en|con|por|para|sin|que|y|sus?|tus?|mis?|es|son|como|sobre|entre|adoran)"
    + "(él|ídolos?|ángel(?:es)?|últim[oa]s?|únic[oa]s?|épocas?|éxito|ánimo|árbol(?:es)?|íntim[oa]s?|áreas?|útil(?:es)?)(?!\\p{L})", "gu");
// en valenciano, «Jesús és» o «què és» salen como «Jesúsés»: ninguna palabra lleva dos tildes
const RE_ES_PEGADA = /(?<!\p{L})(\p{L}*[àèéíòóú]\p{L}*|qu[ei]|quina|no|\p{L}+-se|veritat|versicle|(?:l’)?esperança)(és)(?!\p{L})/giu;
export function limpiarTextoGuia(t) {
    t = juntarTildes(t.replace(/\r/g, ""));
    t = t.replace(/(?<=[a-zñ])\n(?=[áéíóúüñ])/g, "");
    t = t.replace(/(?<=[A-ZÑ])\n(?=[ÁÉÍÓÚÜÑ])/g, "");
    t = t.replace(RE_ES_PEGADA, "$1 $2").replace(/(?<=\p{L}[cs]ión)(?=[áéíóú])/gu, " ");
    return t.replace(/￾|­/g, "").replace(/ /g, " ");
}
export function idiomaDeTexto(t) {
    return /\bSETMANA\b|C[aà]ntic|TRESORS DE|QUADERN D/i.test(t.slice(0, 6000)) ? "va" : "es";
}
export function mesDeNombre(nombre) {
    const n = sinAcentos(nombre || "").toLowerCase().slice(0, 3);
    if (!n)
        return null;
    for (const lista of [MESES, MESES_EN, MESES_VA]) {
        const i = lista.findIndex((m) => sinAcentos(m).slice(0, 3) === n);
        if (i >= 0)
            return i + 1;
    }
    return null;
}
const L = "A-Za-zÁÉÍÓÚáéíóúÀ-Úà-úçÇñÑ";
const RE_FECHA = new RegExp(`^\\s*(\\d{1,2})(?:\\s*(?:de\\s+)?([${L}]+)\\.?)?(?:\\s+de\\s+\\d{4})?\\s*(?:-|–|—|\\ba\\b|\\bal\\b)\\s*(\\d{1,2})\\s+(?:de\\s+)?([${L}]+)`, "i");
const RE_FECHA_EN = /^\s*([A-Za-z]+)\s+(\d{1,2})\s*[-–]\s*(?:([A-Za-z]+)\s+)?(\d{1,2})\b/;
const RE_FECHA_VA = /^\s*SETMANA\s+(?:DEL|DE\s+L[’']|DE)\s*(\d{1,2})(?:\s+(?:DE\s+|D[’'])\s*([A-ZÀ-Úa-zà-úç]+))?\s+(?:AL|A\s+L[’']|A)\s*(\d{1,2})\s+(?:DE\s+|D[’'])\s*([A-ZÀ-Úa-zà-úç]+)/i;
const lletraSeparada = (s) => [...s].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*");
const MES_VA_SEPARAT = `(?:${MESES_VA.map(lletraSeparada).join("|")})`;
// 1.0.182 también con apòstrof: «AL 2 D ’AG OST», «DE L’ 1 AL 7», «A L’ 11 D ’OCTUB RE»
const DE_VA = "D\\s*(?:E|[’'])", AL_VA = "A\\s*L\\s*[’']?", DEL_VA = "D\\s*E\\s*L\\s*[’']?";
const RE_FECHA_VA_SEPARADA = new RegExp(`^\\s*${lletraSeparada("SETMANA")}\\s+${DEL_VA}\\s*(\\d(?:\\s*\\d)?)\\s*` +
    `(?:${DE_VA}\\s*(${MES_VA_SEPARAT}))?\\s*${AL_VA}\\s*(\\d(?:\\s*\\d)?)\\s*` +
    `${DE_VA}\\s*(${MES_VA_SEPARAT})`, "i");
// 1.0.131 lo mismo en castellano: «1 4 -2 0 D E D ICI E M B RE» o «3 0 D E N OVI E M B RE A 6 D E D ICI E M B RE»
const MES_ES_SEPARADO = `(?:${MESES.map(lletraSeparada).join("|")})`;
const RE_FECHA_ES_SEPARADA = new RegExp(`^\\s*(\\d(?:\\s*\\d)?)\\s*(?:(?:${lletraSeparada("DE")}\\s*)?(${MES_ES_SEPARADO})\\s*)?(?:[-‐‑‒–—−]|A\\s*L|A)\\s*(\\d(?:\\s*\\d)?)\\s*` +
    `${lletraSeparada("DE")}\\s*(${MES_ES_SEPARADO})`, "i");
const RE_PARTE = /^\s*(\d{1,2})\s*[.)]\s*(.+?)\s*\((\d+)\s*min[s]?\.?\)\s*[:.]?\s*(.*)$/i;
const RE_CANCION = /\b(?:canci[oó]n|c[aà]ntic|song)\s+(\d{1,3})/gi;
const RE_CITA = /([1-3]?\s?[A-ZÁÉÍÓÚ][a-záéíóúñ]{1,5}\.?\s*\d{1,3}:\d{1,3}(?:[-–]\d{1,3}(?::\d{1,3})?)?(?:[,;]\s*\d{1,3}(?::\d{1,3})?(?:[-–]\d{1,3}(?::\d{1,3})?)?)*)/;
function fechaDeLinea(linea, anio, mesRef) {
    let diaIni, mesIni;
    const m = linea.match(RE_FECHA_VA_SEPARADA) || linea.match(RE_FECHA_VA) || linea.match(RE_FECHA_ES_SEPARADA) || linea.match(RE_FECHA);
    if (m) {
        const mesFin = mesDeNombre(m[4]?.replace(/\s/g, ""));
        diaIni = m[1].replace(/\s/g, "");
        mesIni = m[2] ? mesDeNombre(m[2].replace(/\s/g, "")) : mesFin;
    }
    else {
        const e = linea.match(RE_FECHA_EN);
        if (!e || !mesDeNombre(e[1]))
            return null;
        diaIni = e[2];
        mesIni = mesDeNombre(e[1]);
    }
    if (!mesIni)
        return null;
    let a = anio;
    if (mesIni === 12 && mesRef === 1)
        a -= 1;
    else if (mesIni === 1 && mesRef === 12)
        a += 1;
    const lunes = fechaValida(a, mesIni, Number(diaIni));
    if (!lunes)
        return null;
    return masDias(lunes, (2 - diaSemana(lunes) + 7) % 7);
}
function limpiarTitulo(t) {
    t = t.replace(/\s+/g, " ").replace(/(?<=\p{Ll})- (?=\p{Ll})/gu, "").replace(/^[ :.\-–]+|[ :.\-–]+$/g, "");
    if (t.length > 3 && t === t.toUpperCase() && t !== t.toLowerCase())
        t = t[0] + t.slice(1).toLowerCase();
    return t;
}
const capPalabras = (s) => s.split(/\s+/).map((w) => (/^\p{L}+$/u.test(w) ? may(w.toLowerCase()) : /^\(\p{L}{4,}$/u.test(w) ? `(${may(w.slice(1).toLowerCase())}` : w)).join(" ");
// «J E R E MÍAS 5 1 , 5 2» -> «JEREMÍAS 51, 52»
function juntarLectura(t) {
    return t.replace(/\s+/g, "")
        .replace(/CANTARDELOSCANTARES/i, "CANTAR DE LOS CANTARES").replace(/C[ÀA]NTICDELSC[ÀA]NTICS/i, "CÀNTIC DELS CÀNTICS")
        .replace(/(?<=\p{L})(?=\d)|(?<=\d)(?=[\p{L}(])|(?<=[,;])/gu, " ").trim();
}
export function leerGuia(texto, anio, mes) {
    const idioma = idiomaDeTexto(texto);
    const lineas = texto.split("\f").map((pagina) => {
        const paginaLineas = pagina.replace(/\r/g, "").split("\n");
        const indiceFecha = paginaLineas.findIndex((l) => fechaDeLinea(l, anio, mes) !== null);
        if (indiceFecha > 0)
            paginaLineas.unshift(...paginaLineas.splice(indiceFecha, 1));
        return paginaLineas.join("\n");
    }).join("\n").split("\n").map((l) => l.trim()).filter(Boolean);
    const unidas = [];
    // 1.0.182 un título puede ocupar tres renglones: «7. Del pasado al presente: El Cuerpo Go-», «bernante…», «(15 mins.)»
    const cierraEnElSiguiente = (i) => /\(\d+\s*min/i.test((lineas[i + 1] || "").slice(0, 90))
        && !/^\d{1,2}\s*[.)]/.test(lineas[i + 1]) && lineas[i].length <= 90 && fechaDeLinea(lineas[i], anio, mes) === null && !new RegExp(RE_CANCION.source, "i").test(lineas[i]);
    for (const [i, l] of lineas.entries()) {
        const previa = unidas.length ? unidas[unidas.length - 1] : "";
        if (/^\d{1,2}\s*[.)]$/.test(previa))
            unidas[unidas.length - 1] += " " + l;
        else if (/^\d{1,2}\s*[.)]/.test(previa) && !/\(\d+\s*min/i.test(previa) && !/^\d{1,2}\s*[.)]/.test(l)
            && (/\(\d+\s*min/i.test(l.slice(0, 90)) || cierraEnElSiguiente(i)))
            unidas[unidas.length - 1] += " " + l;
        else
            unidas.push(l);
    }
    const semanas = [];
    const fechasVistas = new Set();
    let s = null, seccion = null;
    let vistas = [], abierta = null; // abierta: la parte cuyo texto se está leyendo
    let canciones = [], ultima = null;
    const cerrar = () => {
        if (!s)
            return;
        if (canciones.length)
            s.canciones = [...canciones, "", "", ""].slice(0, 3);
        repartir(s, vistas);
        // Los apéndices pueden repetir una fecha de reunión; se conserva el programa principal.
        if (!fechasVistas.has(s.fecha)) {
            fechasVistas.add(s.fecha);
            semanas.push(s);
        }
    };
    unidas.forEach((l, i) => {
        const f = fechaDeLinea(l, anio, mes);
        if (f && !RE_PARTE.test(l)) {
            cerrar();
            s = semanaVacia(f, idioma);
            s.idioma = idioma;
            seccion = null;
            vistas = [];
            canciones = [];
            ultima = abierta = null;
            const m = l.match(/LECTURA SEMANAL DE LA BIBLIA\s*:?\s*(.+)$/i);
            if (m)
                s.lectura_semanal = m[1].trim();
            else {
                const fm = l.match(RE_FECHA_VA_SEPARADA) || l.match(RE_FECHA_VA) || l.match(RE_FECHA_ES_SEPARADA) || l.match(RE_FECHA);
                let resto = fm ? l.slice((fm.index ?? 0) + fm[0].length).replace(/^[ |]+|[ |]+$/g, "") : "";
                if (/\bD (?:E\b|[’'])/i.test(l))
                    resto = juntarLectura(resto);
                else
                    resto = resto.replace(/(?<=\d)\s+\d{1,3}$/, "");
                if (/^[0-9]?\s?[A-ZÀ-Ý][A-ZÀ-Ýa-zà-ÿ ]+\s+\d/.test(resto))
                    s.lectura_semanal = capPalabras(resto);
            }
            const sig = unidas[i + 1];
            if (sig && fechaDeLinea(sig, anio, mes) === null && /^[0-9]?\s?[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]+\s+\d/.test(sig) && !new RegExp(RE_CANCION.source, "i").test(sig)) {
                s.lectura_semanal = capPalabras(sig);
            }
            return;
        }
        if (!s)
            return;
        const m = l.match(/LECTURA SEMANAL DE LA BIBLIA\s*:?\s*(.+)$/i);
        if (m && !s.lectura_semanal)
            s.lectura_semanal = m[1].trim();
        for (const c of l.matchAll(RE_CANCION))
            canciones.push(c[1]);
        const u = sinAcentos(l).toUpperCase().replace(/[^A-Z ]/g, "").trim();
        if (u === "TESOROS" || u.includes("TESOROS DE LA BIBLIA") || u.includes("TREASURES FROM") || u.startsWith("TRESORS")) {
            seccion = "tesoros";
            abierta = null;
            return;
        }
        if (u === "SEAMOS" || u.includes("SEAMOS MEJORES MAESTROS") || u.includes("APPLY YOURSELF") || u === "MILLORA" || u.startsWith("MILLORA EN")) {
            seccion = "maestros";
            abierta = null;
            return;
        }
        if (u === "NUESTRA" || u.includes("NUESTRA VIDA CRISTIANA") || u.includes("LIVING AS CHRISTIANS") || u.startsWith("VISQUEM")) {
            seccion = "vida";
            abierta = null;
            return;
        }
        const p = l.match(RE_PARTE);
        if (p) {
            ultima = { num: Number(p[1]), titulo: limpiarTitulo(p[2]), min: Number(p[3]),
                resto: p[4] + " " + (unidas[i + 1] || ""), seccion, cancionesAntes: canciones.length, tema: p[4] || "", renglones: [p[4] || ""] };
            vistas.push(ultima);
            abierta = ultima;
            return;
        }
        // 1.0.142 el texto entero de la parte, hasta la canción o las palabras de conclusión
        if (/^[^\p{L}\d]*(?:canci[oó]n|c[aà]ntic|song)\s+\d|^(?:palabras|paraules|concluding|introducci)/iu.test(l))
            abierta = null;
        abierta?.renglones.push(l);
        if (ultima && !new RegExp(RE_CANCION.source, "i").test(l) && ultima.tema.length < 600) {
            ultima.tema = (ultima.tema + " " + l).trim(); // 1.0.88 de qué trata la parte (para saber a quién dársela)
        }
    });
    cerrar();
    return semanas;
}
function repartir(s, vistas) {
    if (!vistas.length)
        return;
    const tes = [], mae = [], vida = [];
    let estudio = null;
    for (const p of vistas) {
        const t = sinAcentos(p.titulo).toLowerCase();
        if (t.includes("estudio biblico de la congregacion") || t.includes("congregation bible study") || t.includes("estudi biblic de")) {
            estudio = p;
            continue;
        }
        let sec = p.seccion;
        if (!sec)
            sec = p.num <= 3 ? "tesoros" : (p.cancionesAntes >= 2 ? "vida" : "maestros");
        ({ tesoros: tes, maestros: mae, vida })[sec].push(p);
    }
    const conInfo = (p) => {
        const info = parrafosDeRenglones(p.renglones, s.idioma === "va");
        return info ? { info: vida.includes(p) ? info : hastaLaLeccion(info) } : {};
    };
    if (tes.length) {
        s.tesoros = tes.map((p) => {
            let titulo = p.titulo;
            if (sinAcentos(titulo).toLowerCase().includes("lectura de la biblia") || titulo.toLowerCase().includes("bible reading")) {
                const cita = (p.resto || "").match(RE_CITA);
                const base = titulo.includes("Bíblia") ? "Lectura de la Bíblia" : "Lectura de la Biblia";
                titulo = base + (cita && !titulo.includes(":") ? `: ${cita[1].trim()}` : "");
            }
            return parte(titulo, p.min, conInfo(p));
        });
    }
    const conTema = (p) => parte(p.titulo, p.min, { ...conInfo(p), ...(p.tema ? { tema: p.tema.replace(/\s+/g, " ").trim().slice(0, 400) } : {}) });
    if (mae.length)
        s.maestros = mae.map(conTema);
    if (vida.length)
        s.vida = vida.map(conTema);
    if (estudio) {
        s.estudio.min = estudio.min;
        s.estudio.titulo = limpiarTitulo(estudio.titulo) || s.estudio.titulo;
        let mat = (estudio.resto || "").replace(/˚/g, "¶").replace(/\s+/g, " ").trim();
        mat = mat.split(/(?:Paraules de conclusi|Palabras de conclusi|Concluding|C[aà]ntic|Canci[oó]n)/)[0];
        if (mat.length > 2 && mat.length <= 70)
            s.estudio.material = mat.replace(/^[ .]+|[ .]+$/g, "");
    }
}
export function mesesDeLaGuia(texto, nombreArchivo = "", tituloPdf = "") {
    let m = (nombreArchivo || "").match(/mwb_?[A-Z]*_?(20\d\d)(\d\d)/i);
    if (m && +m[2] >= 1 && +m[2] <= 12)
        return [+m[1], +m[2]];
    m = (tituloPdf || "").match(/mwb(\d\d)\.(\d\d)/i);
    if (m && +m[2] >= 1 && +m[2] <= 12)
        return [2000 + +m[1], +m[2]];
    const portada = sinAcentos(texto.slice(0, 1500)).toUpperCase().replace(/\s+/g, "");
    m = portada.match(/([A-Z]+?)Y[A-Z]+?DE(\d{4})/);
    if (m) {
        for (let i = 0; i < 12; i++)
            if (m[1].endsWith(sinAcentos(MESES[i]).toUpperCase()))
                return [+m[2], i + 1];
    }
    const sa = sinAcentos(texto.slice(0, 3000)).toUpperCase();
    m = sa.match(/([A-Z]+)\s+Y\s+[A-Z]+\s+DE\s+(\d{4})/);
    if (m) {
        const mes = mesDeNombre(m[1]);
        if (mes)
            return [+m[2], mes];
    }
    m = sa.match(/([A-Z]+)\s+DE\s+(\d{4})/);
    if (m) {
        const mes = mesDeNombre(m[1]);
        if (mes)
            return [+m[2], mes];
    }
    return [null, null];
}
// copia títulos, minutos, canciones y lectura sin borrar los nombres ya puestos
export function aplicarGuia(prog, leidas) {
    const hechas = [];
    const porFecha = Object.fromEntries(prog.semanas.map((s) => [s.fecha, s]));
    for (const n of leidas) {
        const s = porFecha[n.fecha];
        if (!s)
            continue;
        if (n.lectura_semanal)
            s.lectura_semanal = n.lectura_semanal;
        if (n.canciones.some(Boolean))
            s.canciones = n.canciones;
        for (const sec of ["tesoros", "maestros", "vida"]) {
            s[sec] = n[sec].map((p, i) => {
                const x = { ...(s[sec][i] ? JSON.parse(JSON.stringify(s[sec][i])) : parte()), titulo: p.titulo, min: p.min };
                if (p.tema)
                    x.tema = p.tema;
                if (p.info)
                    x.info = p.info;
                else
                    delete x.info;
                // 1.0.88 según de qué trata la parte, para quién es (padres, jóvenes, ancianos o siervos…); lo elegido a mano no se toca
                if (sec !== "tesoros" && !x.perfil_mano) {
                    const d = perfilDeParte(sec, x.titulo, x.tema || "");
                    if (d) {
                        x.perfil = d.perfil;
                        x.perfil_motivo = d.motivo;
                    }
                    else {
                        delete x.perfil;
                        delete x.perfil_motivo;
                    }
                }
                return x;
            });
        }
        s.estudio.min = n.estudio.min;
        s.estudio.titulo = n.estudio.titulo || s.estudio.titulo;
        if (n.estudio.material)
            s.estudio.material = n.estudio.material;
        hechas.push(n.fecha);
    }
    return hechas;
}

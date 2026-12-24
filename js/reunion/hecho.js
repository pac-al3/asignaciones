// Programas ya hechos (el PDF del mes con los nombres puestos): se leen y se meten en Reunión,
// para sacar las hojitas directamente. Es el mismo lector que la app de escritorio.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { acceso } from "../hermanos/permisos-hermanos.js";
import { pdfjs } from "../comun/pdfs.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, $, dialogo, mensaje, elegirArchivo, leerBytes, cargando } from "../comun/ui.js";
// ---------------------------------------------------------------- palabras con su posición (como pdfplumber)
async function paginasConPalabras(bytes) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: bytes.slice(0) }).promise;
    const paginas = [];
    for (let i = 1; i <= doc.numPages; i++) {
        const pg = await doc.getPage(i);
        const alto = pg.view[3] - pg.view[1];
        const tc = await pg.getTextContent();
        const letras = [];
        for (const it of tc.items) {
            const s = it.str || "";
            if (!s)
                continue;
            const tr = it.transform, fs = Math.hypot(tr[2], tr[3]) || it.height || 10;
            const x = tr[4], top = alto - tr[5] - fs * 0.8;
            const w = (it.width || s.length * fs * 0.5) / s.length;
            [...s].forEach((c, k) => letras.push({ c, x0: x + k * w, x1: x + (k + 1) * w, top }));
        }
        // líneas de letras y palabras (hueco de más de 1,5 o un espacio separa palabras)
        letras.sort((a, b) => Math.round(a.top) - Math.round(b.top) || a.x0 - b.x0);
        const filas = [];
        for (const l of letras) {
            let f = filas.find((f) => Math.abs(f.top - l.top) <= 2);
            if (!f)
                filas.push((f = { top: l.top, l: [] }));
            f.l.push(l);
        }
        const palabras = [];
        for (const f of filas) {
            f.l.sort((a, b) => a.x0 - b.x0);
            let p = null;
            for (const l of f.l) {
                if (/\s/.test(l.c)) {
                    p = null;
                    continue;
                }
                if (p && l.x0 - p.x1 <= 1.5) {
                    p.text += l.c;
                    p.x1 = l.x1;
                    continue;
                }
                p = { text: l.c, x0: l.x0, x1: l.x1, top: l.top };
                palabras.push(p);
            }
        }
        paginas.push({ alto, palabras });
    }
    return paginas;
}
/** @typedef {{ text: string, top: number, x0: number, x1: number }} PalabraPDF */
/** @param {PalabraPDF[]} palabras */
function agruparLineas(palabras, tol = 3) {
    /** @type {{ top: number, w: PalabraPDF[], texto?: string }[]} */
    const lineas = [];
    const orden = [...palabras].sort((a, b) => Math.round(a.top) - Math.round(b.top) || a.x0 - b.x0);
    for (const w of orden) {
        const ln = lineas.find((ln) => Math.abs(ln.top - w.top) <= tol);
        if (ln)
            ln.w.push(w);
        else
            lineas.push({ top: w.top, w: [w] });
    }
    for (const ln of lineas) {
        ln.w.sort((a, b) => a.x0 - b.x0);
        ln.texto = ln.w.map((w) => w.text).join(" ");
    }
    return lineas.sort((a, b) => a.top - b.top);
}
const ETIQUETAS = new Set(["auditorio", "principal", "sala", "auxiliar", "conductor", "lector", "presidente", "consejero",
    "estudiante", "ayudante", "limpieza"]);
/** @param {PalabraPDF[]} palabras @param {number} xMin */
function trozosNombre(palabras, xMin) {
    const ws = palabras.filter((w) => w.x0 >= xMin - 4).sort((a, b) => Math.round(a.top) - Math.round(b.top) || a.x0 - b.x0);
    /** @type {{ top: number, x0: number, x1: number, w: PalabraPDF[], texto?: string, sala?: "P" | "A" }[]} */
    const trozos = [];
    for (const w of ws) {
        const t_ = trozos.find((t_) => Math.abs(t_.top - w.top) <= 2.5 && w.x0 - t_.x1 >= 0 && w.x0 - t_.x1 <= 14);
        if (t_) {
            t_.w.push(w);
            t_.x1 = w.x1;
        }
        else
            trozos.push({ top: w.top, x0: w.x0, x1: w.x1, w: [w] });
    }
    for (const t_ of trozos)
        t_.texto = t_.w.map((w) => w.text).join(" ");
    return trozos;
}
// ---------------------------------------------------------------- fechas
export function mesAnioDeNombre(nombre) {
    const n = L.sinAcentos(nombre || "").toLowerCase();
    let mes = null;
    L.MESES.forEach((m, i) => { if (n.includes(L.sinAcentos(m)))
        mes = i + 1; });
    if (!mes)
        L.MESES_VA.forEach((m, i) => { if (m.length > 4 && n.includes(L.sinAcentos(m)))
            mes = i + 1; });
    const a = n.match(/(20\d\d)/);
    return [mes, a ? Number(a[1]) : null];
}
function mesDeToken(tok) {
    const s = L.sinAcentos(tok).toLowerCase().replace(/[^a-z]/g, "");
    return s.length >= 3 ? L.mesDeNombre(s) : null;
}
function miercolesDeCabecera(texto, mesPdf, anioPdf) {
    texto = texto.split("|")[0].split(/LECTURA/i)[0];
    const m = texto.match(/^\s*(\d{1,2})/);
    if (!m)
        return null;
    const diaIni = Number(m[1]);
    const meses = (texto.match(/[A-Za-zÁÉÍÓÚáéíóúñÑ]+/g) || []).map(mesDeToken).filter(Boolean);
    const nums = (texto.match(/\d{1,2}/g) || []).map(Number);
    let mesIni;
    if (meses.length >= 2)
        mesIni = meses[0];
    else if (meses.length === 1) {
        mesIni = meses[0];
        if (nums.length >= 2 && diaIni > nums[1])
            mesIni = meses[0] === 1 ? 12 : meses[0] - 1;
    }
    else
        mesIni = mesPdf;
    let anio = anioPdf;
    if (mesIni === 12 && mesPdf === 1)
        anio -= 1;
    else if (mesIni === 1 && mesPdf === 12)
        anio += 1;
    const f = new Date(Date.UTC(anio, mesIni - 1, diaIni));
    if (f.getUTCMonth() !== mesIni - 1)
        return null;
    const lunes = L.aIso(f);
    return L.masDias(lunes, (2 - L.diaSemana(lunes) + 7) % 7);
}
// ---------------------------------------------------------------- estudiantes (columnas de las salas)
function leerEstudiantes(ws, miercoles) {
    const lineas = agruparLineas(ws);
    let xAud = null, xSala = null;
    for (const l of lineas) {
        if (l.texto.includes("Auditori") && l.texto.includes("auxiliar")) {
            l.w.forEach((w, j) => {
                if (w.text.startsWith("Auditori"))
                    xAud = w.x0;
                if (w.text === "Sala" && l.w[j + 1] && l.w[j + 1].text.startsWith("auxiliar"))
                    xSala = w.x0;
            });
            if (xAud && xSala)
                break;
        }
    }
    if (!(xAud && xSala))
        return [];
    const lNuestra = lineas.find((l) => /^(NUESTRA VIDA|VISQUEM)/.test(l.texto.toUpperCase()));
    if (!lNuestra)
        return [];
    const yNuestra = lNuestra.top;
    const anclas = [];
    for (const l of lineas) {
        const w0 = l.w[0], m = w0.text.match(/^(\d)\./);
        if (m && w0.x0 < xAud - 150) {
            anclas.push({ n: Number(m[1]), top: l.top, titulo: l.w.filter((w) => w.x0 < xAud - 60).map((w) => w.text).join(" ") });
        }
    }
    if (!anclas.length)
        return [];
    const porParte = {};
    for (const tr of trozosNombre(ws, xAud)) {
        if (ETIQUETAS.has(L.sinAcentos(tr.w[0].text).toLowerCase().replace(/^[:/]+|[:/]+$/g, "")))
            continue;
        if (tr.top >= yNuestra)
            continue;
        tr.sala = tr.x0 < xSala - 25 ? "P" : "A";
        let anc = anclas[0];
        for (const a of anclas)
            if (Math.abs(a.top - tr.top) < Math.abs(anc.top - tr.top))
                anc = a;
        ((porParte[anc.n] ||= { P: [], A: [] })[tr.sala]).push(tr);
    }
    const res = [];
    for (const anc of anclas) {
        if (anc.n < 3 || anc.top >= yNuestra)
            continue;
        const tipo = L.detectarTipo(anc.titulo);
        if (!tipo)
            continue;
        for (const sala of ["P", "A"]) {
            const ts = ((porParte[anc.n] || {})[sala] || []).sort((a, b) => a.top - b.top);
            if (!ts.length)
                continue;
            res.push({ fecha: miercoles, sala, parte: anc.n, tipo, estudiante: L.capitalizar(ts[0].texto),
                ayudante: ts.length > 1 && L.TIPOS[tipo][2] ? L.capitalizar(ts[1].texto) : "" });
        }
    }
    return res;
}
// ---------------------------------------------------------------- toda la semana
function limpiarNombre(s) {
    s = s.replace(/\(.*?\)/g, " ");
    s = s.replace(/\b(Estudiante?|Ayudante|Ajudant|Conductor|Lector)\s*[:/]/gi, " ");
    s = s.replace(/[^A-Za-zÁÉÍÓÚÜáéíóúüÑñªº.\s'-]/g, " ");
    return s.replace(/\s+/g, " ").trim().replace(/^[ .-]+|[ .-]+$/g, "");
}
function nombreLimpio(s) {
    const l = limpiarNombre(s || "");
    return l ? L.capitalizar(l) : "";
}
function leerSemanaCompleta(ls, fecha, cab) {
    const s = L.semanaVacia(fecha);
    s.tesoros = [];
    s.maestros = [];
    s.vida = [];
    const m = cab.texto.match(/B[IÍ]BLIA\s*:?\s*(.+?)(?:Presiden|$)/i);
    if (m)
        s.lectura_semanal = m[1].trim().replace(/^\|+|\|+$/g, "").trim();
    let seccion = "";
    const canciones = [];
    ls.forEach((l, j) => {
        const tx = l.texto, u = L.sinAcentos(tx).toUpperCase().trimStart();
        const mp = tx.match(/Presiden(?:te|t)\s*:\s*(.*)$/i);
        if (mp)
            s.presidente = nombreLimpio(mp[1]);
        const mc = tx.match(/(?:Consejero|Conseller) de la sala auxiliar\s*:\s*(.*)$/i);
        if (mc) {
            let nombre = mc[1];
            const w0 = l.w.find((w) => w.text.toLowerCase().startsWith("consejero"));
            const x0 = w0 ? w0.x0 : 0, sig = ls[j + 1];
            if (sig && sig.w.length <= 3 && sig.w.every((w) => w.x0 >= x0 - 5) && !sig.texto.includes(":")
                && !/Limpieza|Canci/i.test(sig.texto))
                nombre += " " + sig.texto;
            s.consejero = nombreLimpio(nombre);
        }
        for (const c of tx.matchAll(/Canci[oó]n\s*(\d{1,3})/gi))
            canciones.push(String(Number(c[1])));
        if (u.startsWith("TESOROS") || u.startsWith("TRESORS"))
            seccion = "tesoros";
        else if (u.startsWith("SEAMOS") || u.startsWith("MILLORA"))
            seccion = "maestros";
        else if (u.startsWith("NUESTRA VIDA") || u.startsWith("VISQUEM"))
            seccion = "vida";
        const mcond = tx.match(/Conductor\s*:\s*(.*)$/i);
        if (mcond)
            s.estudio.conductor = nombreLimpio(mcond[1]);
        const mlec = tx.match(/Lector\s*:\s*(.*)$/i);
        if (mlec)
            s.estudio.lector = nombreLimpio(mlec[1]);
        const mn = tx.match(/^\s*(\d{1,2})\s*\.\s*(.+)$/);
        if (!mn || (seccion !== "tesoros" && seccion !== "vida")) {
            if (mn && seccion === "maestros") {
                let titulo = mn[2].split(/\(\s*\d+\s*m/)[0];
                titulo = titulo.replace(/\b(Estudiante|Ayudante).*$/, "").trim();
                const mins = tx.match(/\(\s*(\d+)\s*m/);
                s.maestros.push(L.parte(titulo, mins ? Number(mins[1]) : 0));
            }
            return;
        }
        const resto = mn[2];
        const mins = resto.match(/\(\s*(\d+)\s*m[ií]n/i);
        const titulo = mins ? resto.slice(0, mins.index).trim() : resto;
        const tt = L.sinAcentos(titulo).toLowerCase();
        if (tt.includes("estudio b") || tt.includes("estudi b")) {
            if (mins)
                s.estudio.min = Number(mins[1]);
            return;
        }
        let nombre = "";
        if (mins) {
            let xMin = null;
            for (const w of l.w) {
                if (/^\(?\d+\)?$/.test(w.text) || /^m[ií]ns?\.?\)?$/.test(w.text) || /^\(\d+/.test(w.text))
                    xMin = w.x1;
            }
            if (xMin)
                nombre = l.w.filter((w) => w.x0 > xMin).map((w) => w.text).join(" ");
        }
        nombre = nombreLimpio(nombre.replace(/\bEstudiante\s*:.*$/, ""));
        const p = L.parte(titulo, mins ? Number(mins[1]) : 0);
        if (seccion === "tesoros") {
            if (!tt.includes("lectura"))
                p.p = nombre;
            s.tesoros.push(p);
        }
        else {
            p.p = nombre;
            s.vida.push(p);
        }
    });
    if (!s.tesoros.length && !s.vida.length && !s.presidente)
        return null; // asamblea u otra semana sin reunión
    s.vida = s.vida.filter((p) => {
        if (/superintenden|sup\.? de circuit/i.test(L.sinAcentos(p.titulo))) {
            s.visita = true;
            return false;
        }
        return true;
    });
    if (canciones.length >= 3)
        s.canciones = [canciones[0], canciones[1], canciones[canciones.length - 1]];
    if (!s.tesoros.some((p) => L.sinAcentos(p.titulo).toLowerCase().includes("lectura")))
        s.tesoros.push(L.parte("Lectura de la Biblia", 4));
    return s;
}
// Lee un PDF del programa ya rellenado y devuelve las semanas con todos los nombres.
export async function leerProgramaHecho(bytes, mes, anio) {
    const paginas = await paginasConPalabras(bytes);
    const semanas = {}, estudiantes = [];
    let texto = "";
    for (const pg of paginas) {
        const lineas = agruparLineas(pg.palabras);
        texto += lineas.map((l) => l.texto).join("\n") + "\n";
        const cabs = lineas.filter((l) => /LECTURA\s*SE[MT]{1,2}ANAL/i.test(l.texto || ""));
        cabs.forEach((cab, i) => {
            const y0 = cab.top - 2, y1 = i + 1 < cabs.length ? cabs[i + 1].top - 2 : pg.alto + 10;
            const miercoles = miercolesDeCabecera(cab.texto, mes, anio);
            if (!miercoles)
                return;
            estudiantes.push(...leerEstudiantes(pg.palabras.filter((w) => w.top >= y0 && w.top < y1), miercoles));
            const s = leerSemanaCompleta(lineas.filter((l) => l.top >= y0 && l.top < y1), miercoles, cab);
            if (s)
                semanas[s.fecha] = s;
        });
    }
    for (const a of estudiantes) {
        const s = semanas[a.fecha];
        if (!s)
            continue;
        const nTes = s.tesoros.length;
        let p;
        if (a.tipo === "lectura" || a.parte === nTes)
            p = s.tesoros[nTes - 1];
        else {
            const k = a.parte - nTes - 1;
            while (s.maestros.length <= k)
                s.maestros.push(L.parte(L.may(L.TIPOS[a.tipo][1].replace("el ", "")), 0));
            p = s.maestros[k];
            if (!p.titulo)
                p.titulo = L.TIPOS[a.tipo][1];
        }
        if (a.sala === "P") {
            p.p = a.estudiante;
            p.p2 = a.ayudante;
        }
        else {
            p.a = a.estudiante;
            p.a2 = a.ayudante;
        }
    }
    return { semanas: Object.keys(semanas).sort().map((f) => semanas[f]), idioma: L.idiomaDeTexto(texto) };
}
// ---------------------------------------------------------------- nombres: los que ya conozco y los nuevos
const NOMBRES_HERMANA = new Set(["ruth", "rut", "pilar", "caridad", "lesley", "socorro", "luz", "nuria", "carmen", "isabel",
    "desiree", "elba", "ines", "raquel", "esther", "ester", "beatriz", "mercedes", "dolores", "loli", "susi", "betty", "gaby",
    "vicen", "janet", "begona", "yarel", "nicole", "rosario", "consuelo", "abigail", "noemi", "maribel", "mª", "ma"]);
const NOMBRES_HERMANO = new Set(["borys", "boris", "kevin", "kike", "jose", "jesus", "isaac", "natan", "eduardo", "gerardo",
    "daniel", "antonio", "sebastian", "gabriel", "fernando", "marcos", "luca", "andrea"]);
function adivinarSexo(nombre) {
    const pila = L.sinAcentos(nombre.split(" ")[0]).toLowerCase();
    if (nombre.includes(" de ") || NOMBRES_HERMANA.has(pila))
        return "M";
    if (NOMBRES_HERMANO.has(pila))
        return "H";
    return pila.endsWith("a") ? "M" : "H";
}
// Unifica los nombres con los de Hermanos y prepara los nuevos.
export function unificarNombres(semanas, hs) {
    const brutos = [];
    for (const s of semanas)
        brutos.push(...L.nombresSemana(s));
    const final = {}, sueltos = [];
    for (const n of new Set(brutos)) {
        const [c, como] = L.corregir(hs, n);
        if (como !== "nuevo")
            final[n] = c;
        else
            sueltos.push(n);
    }
    const grupos = [];
    for (const n of sueltos) {
        const g = grupos.find((g) => g.some((x) => L.clave(n) === L.clave(x) || L.mismoNombre(n, x)));
        if (g)
            g.push(n);
        else
            grupos.push([n]);
    }
    const acentos = (x) => (x.match(/[áéíóúñÁÉÍÓÚÑ]/g) || []).length;
    const cuenta = (x) => brutos.filter((b) => b === x).length;
    const roles = {};
    for (const g of grupos) {
        const m = [...g].sort((a, b) => (b.includes(".") ? 0 : 1) - (a.includes(".") ? 0 : 1) || acentos(b) - acentos(a)
            || cuenta(b) - cuenta(a) || b.length - a.length)[0];
        for (const n of g)
            final[n] = m;
    }
    for (const s of semanas) {
        for (const [dic, k, rol] of L.huecos(s, true)) {
            const n = (dic[k] || "").trim();
            if (!n)
                continue;
            dic[k] = final[n] || n;
            (roles[dic[k]] ||= new Set()).add(rol);
        }
    }
    const nuevos = grupos.map((g) => final[g[0]]).filter((v, i, a) => a.indexOf(v) === i).map((nombre) => {
        const rs = roles[nombre] || new Set();
        const hombre = [...rs].some((r) => L.ROLES_REUNION.includes(r) || r === "lectura" || r === "discurso");
        const sexo = hombre ? "H" : adivinarSexo(nombre);
        let privilegio = "";
        if (["presidente", "consejero", "necesidades"].some((r) => rs.has(r)))
            privilegio = "anciano";
        else if (["tesoros", "perlas", "vida", "conductor"].some((r) => rs.has(r)))
            privilegio = "siervo";
        return L.nuevoHermano(nombre, { sexo, privilegio, lectura: sexo === "H", discurso: sexo === "H" });
    });
    return { nuevos, cambiados: Object.entries(final).filter(([a, b]) => a !== b) };
}
// Mete una semana leída en el programa del mes sin pisar lo que ya hay.
function fusionarSemana(prog, s) {
    const i = prog.semanas.findIndex((x) => x.fecha === s.fecha);
    if (i < 0) {
        prog.semanas.push(s);
        prog.semanas.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
        return;
    }
    const actual = prog.semanas[i];
    if (!L.nombresSemana(actual).length) {
        prog.semanas[i] = s;
        return;
    }
    for (const k of ["presidente", "consejero", "oracion_inicial", "oracion_final", "lectura_semanal"])
        if (!actual[k] && s[k])
            actual[k] = s[k];
    for (const k of ["conductor", "lector"])
        if (!actual.estudio[k] && s.estudio[k])
            actual.estudio[k] = s.estudio[k];
    for (const sec of ["tesoros", "maestros", "vida"]) {
        actual[sec].forEach((pa, j) => {
            const pb = s[sec][j];
            if (pb)
                for (const k of ["p", "p2", "a", "a2"])
                    if (!pa[k] && pb[k])
                        pa[k] = pb[k];
        });
    }
}
// ---------------------------------------------------------------- pantalla
function preguntarMes(nombre) {
    return new Promise((ok) => {
        const hoy = L.partes(L.hoyIso());
        const cuerpo = el(`<div><p style="margin-top:0">${esc(t("¿De qué mes es «{n}»?", { n: nombre }))}</p>
      <div class="rejilla"><label class="campo"><span>${esc(t("Mes"))}</span><select></select></label>
      <label class="campo"><span>${esc(t("Año"))}</span><input type="number" value="${hoy.a}"></label></div></div>`);
        const sel = $("select", cuerpo);
        for (let m = 1; m <= 12; m++)
            sel.appendChild(el(`<option value="${m}" ${m === hoy.m ? "selected" : ""}>${esc(L.may(L.mesTxt(m, idiomaActual())))}</option>`));
        dialogo({ titulo: t("Programa ya hecho"), cuerpo, alCerrar: (v) => ok(v || null),
            pie: [{ texto: t("Saltar") }, { texto: t("Seguir"), clase: "acento",
                    accion: (d) => d.cerrar([Number(sel.value), Number($("input", cuerpo).value)]) }] });
    });
}
// Elige uno o varios PDF ya hechos, los lee y los guarda. Devuelve [[año, mes], …] importados.
export async function importarHecho() {
    const archivos = await elegirArchivo("application/pdf,.pdf", true);
    if (!archivos || !archivos.length)
        return [];
    const leidas = [], errores = [];
    let idioma = "es";
    for (const f of archivos) {
        let [m, a] = mesAnioDeNombre(f.name);
        if (!m || !a) {
            const r = await preguntarMes(f.name);
            if (!r)
                continue;
            [m, a] = r;
        }
        const fin = cargando(t("Leyendo «{n}»…", { n: f.name }));
        try {
            const r = await leerProgramaHecho(await leerBytes(f), m, a);
            if (!r.semanas.length)
                errores.push(f.name);
            leidas.push(...r.semanas);
            idioma = r.idioma || idioma;
        }
        catch (e) {
            S.registrarError(e, "leer programa hecho");
            errores.push(f.name);
        }
        finally {
            fin();
        }
    }
    if (!leidas.length) {
        mensaje(t("Programa ya hecho"), t("No he encontrado ninguna semana con nombres. Tiene que ser el PDF del programa del mes (el que se reparte), con «LECTURA SEMANAL DE LA BIBLIA» en cada semana."));
        return [];
    }
    const { nuevos } = unificarNombres(leidas, S.datos.hermanos);
    const porMes = {};
    for (const s of leidas) {
        const [a, m] = L.mesDeSemana(s.fecha);
        (porMes[`${a}-${m}`] ||= []).push(s);
    }
    const meses = Object.keys(porMes).sort().map((k) => k.split("-").map(Number));
    const nEst = leidas.reduce((n, s) => n + L.huecos(s, true).filter(([d, k, r]) => d[k] && L.GRUPO_ROL[r] === "estudiante").length, 0);
    const lista = meses.map(([a, m]) => `<li><b>${esc(L.may(L.mesTxt(m, idiomaActual())))} ${a}</b>: ${esc(t("{n} semanas", { n: porMes[`${a}-${m}`].length }))}${S.programa(a, m) ? ` <span class="suave">${esc(t("(se juntan con lo que ya tenías)"))}</span>` : ""}</li>`).join("");
    const cuerpo = el(`<div><ul style="margin:0 0 10px;padding-left:20px">${lista}</ul>
    <p class="suave" style="margin:0 0 10px">${esc(t("{n} partes de estudiantes con nombre.", { n: nEst }))}</p>
    ${errores.length ? `<p class="aviso-txt">${esc(t("No he podido leer: {n}", { n: errores.join(", ") }))}</p>` : ""}
    ${nuevos.length ? `<div class="carta" style="margin:0;padding:12px"><b>${esc(t("{n} nombres no están en Hermanos", { n: nuevos.length }))}</b>
      <p class="suave peq" style="margin:4px 0 8px">${esc(nuevos.map((h) => h.nombre).join(", "))}</p>
      ${acceso().todo ? `<label class="check"><input type="checkbox" checked> ${esc(t("Añadirlos a Hermanos (luego puedes revisar su ficha)"))}</label>`
        : `<p class="peq" style="margin:0">${esc(t("Quien lleva las fichas de los hermanos los puede añadir."))}</p>`}</div>` : ""}</div>`);
    const ok = await new Promise((fin) => dialogo({ titulo: t("Programa ya hecho"), cuerpo, alCerrar: (v) => fin(!!v),
        pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => d.cerrar(true) }] }));
    if (!ok)
        return [];
    const anadir = !!nuevos.length && acceso().todo && $("input[type=checkbox]", cuerpo).checked;
    if (anadir)
        S.datos.hermanos.lista.push(...nuevos);
    for (const [a, m] of meses) {
        let p = S.programa(a, m);
        if (!p)
            p = { anio: a, mes: m, idioma, semanas: [] };
        for (const s of porMes[`${a}-${m}`])
            fusionarSemana(p, s);
        S.guardarPrograma(p);
    }
    if (anadir)
        S.guardar("hermanos");
    return meses;
}

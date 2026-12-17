// Lógica de Asignaciones (igual que la app de Windows): fechas, reglas de quién puede hacer qué,
// lectura de la Guía de actividades, reparto automático y avisos.
// Funciona en el navegador y en Node (para las pruebas).
import { PUESTOS_SEMANA, PUESTOS_DIVIDIBLES, cadaReunion, cuantos, unirTurnosServicios } from "../servicios/turnos-servicios.js";
export { CUANTOS, PUESTOS_SEMANA, PUESTOS_DIVIDIBLES, cadaReunion, cualesPuesto, cuantos } from "../servicios/turnos-servicios.js";
// ---------------------------------------------------------------- textos base
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
    "octubre", "noviembre", "diciembre"];
export const MESES_VA = ["gener", "febrer", "març", "abril", "maig", "juny", "juliol", "agost", "setembre", "octubre",
    "novembre", "desembre"];
const MESES_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
    "november", "december"];
export const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const DIAS_VA = ["dilluns", "dimarts", "dimecres", "dijous", "divendres", "dissabte", "diumenge"];
// tipo -> [abreviatura en la hojita, nombre largo, ¿lleva ayudante?]
export const TIPOS = {
    lectura: ["Lectura de la Biblia", "la Lectura de la Biblia", false],
    empiece: ["Empiece conv.", "Empecemos conversaciones", true],
    revisitas: ["Haga revisitas", "Hagamos revisitas", true],
    discipulos: ["Haga discípulos", "Hagamos discípulos", true],
    creencias: ["Explique sus creen.", "Expliquemos nuestras creencias", true],
    diria: ["¿Qué diría?", "¿Qué dirías?", false],
    discurso: ["Discurso", "el Discurso", false],
};
export const TIPOS_VA = {
    lectura: ["Lectura de la Bíblia", "la Lectura de la Bíblia", false],
    empiece: ["Inicia conv.", "Inicia una conversació", true],
    revisitas: ["Fes revisita", "Fes una revisita", true],
    discipulos: ["Fes deixebles", "Fes deixebles", true],
    creencias: ["Explica creences", "Explica les teues creences", true],
    diria: ["Què diries?", "Què diries?", false],
    discurso: ["Discurs", "el Discurs", false],
};
export function tipoTxt(tipo, i, idioma = "es") {
    return (idioma === "va" ? TIPOS_VA : TIPOS)[tipo][i];
}
// ---------------------------------------------------------------- texto
export function sinAcentos(s) {
    return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
}
const cacheClave = new Map(); // 1.0.79: se llama miles de veces con los mismos nombres
export function clave(s) {
    s = s || "";
    let r = cacheClave.get(s);
    if (r === undefined) {
        r = sinAcentos(s).toLowerCase().replace(/[^a-z]/g, "");
        if (cacheClave.size > 20000)
            cacheClave.clear();
        cacheClave.set(s, r);
    }
    return r;
}
export function mesTxt(n, idioma = "es") {
    return (idioma === "va" ? MESES_VA : MESES)[n - 1];
}
export function deMes(n, idioma = "es") {
    const m = mesTxt(n, idioma);
    return idioma === "va" && "aeiou".includes(m[0]) ? `d’${m}` : `de ${m}`;
}
export const may = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y"]);
export function capitalizar(nombre) {
    return nombre.trim().replace(/\s+/g, " ").split(" ").map((p, i) => {
        if (i > 0 && PARTICULAS.has(p.toLowerCase()))
            return p.toLowerCase();
        if (p[0] && p[0] === p[0].toLowerCase() && p[0] !== p[0].toUpperCase())
            return p[0].toUpperCase() + p.slice(1);
        return p;
    }).join(" ");
}
export function detectarTipo(titulo) {
    const t = sinAcentos(titulo).toLowerCase();
    if (t.includes("lectura"))
        return "lectura";
    if (/empec|empiece|inicia|conversac/.test(t))
        return "empiece";
    if (t.includes("revisita"))
        return "revisitas";
    if (t.includes("discipulo") || t.includes("deixeble"))
        return "discipulos";
    if (/creencia|expliq|creences|explica/.test(t))
        return "creencias";
    if (/dirias|diria|diries/.test(t))
        return "diria";
    if (t.includes("discurs"))
        return "discurso";
    return null;
}
// ---------------------------------------------------------------- fechas (siempre «AAAA-MM-DD», sin horas)
export function aFecha(iso) {
    const [a, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(a, m - 1, d));
}
export function aIso(f) {
    return f.toISOString().slice(0, 10);
}
const cacheDia = new Map(), cacheIso = new Map();
/** Días desde 1970 (para restar fechas sin crear objetos Date cada vez). */
function numDia(iso) {
    let n = cacheDia.get(iso);
    if (n === undefined) {
        n = Math.round(aFecha(iso).getTime() / 86400000);
        if (cacheDia.size > 20000)
            cacheDia.clear();
        cacheDia.set(iso, n);
    }
    return n;
}
function isoDeNum(n) {
    let s = cacheIso.get(n);
    if (s === undefined) {
        s = aIso(new Date(n * 86400000));
        if (cacheIso.size > 20000)
            cacheIso.clear();
        cacheIso.set(n, s);
    }
    return s;
}
export function masDias(iso, n) {
    return isoDeNum(numDia(iso) + n);
}
export function diaSemana(iso) {
    return (((numDia(iso) + 3) % 7) + 7) % 7; // el 1-1-1970 fue jueves
}
export function diasEntre(a, b) {
    return numDia(b) - numDia(a);
}
export function hoyIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function partes(iso) {
    const [a, m, d] = iso.split("-").map(Number);
    return { a, m, d };
}
function fechaValida(a, m, d) {
    const f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? aIso(f) : null;
}
// día de la reunión de esa semana (con visita del superintendente, el martes)
export function diaReunion(miercoles, visita, diaNormal = 2) {
    const lunes = masDias(miercoles, -diaSemana(miercoles));
    return masDias(lunes, visita ? 1 : diaNormal);
}
export function nombreDia(visita, idioma = "es", diaNormal = 2) {
    return (idioma === "va" ? DIAS_VA : DIAS)[visita ? 1 : diaNormal];
}
export function textoDia(miercoles, visita, { idioma = "es", mayuscula = false, mes = true, diaNormal = 2 } = {}) {
    const d = partes(diaReunion(miercoles, visita, diaNormal));
    const t = `${nombreDia(visita, idioma, diaNormal)} ${d.d}` + (mes ? ` ${deMes(d.m, idioma)}` : "");
    return mayuscula ? may(t) : t;
}
export function fechaLarga(iso, idioma = "es") {
    const d = partes(iso);
    return `${d.d} ${deMes(d.m, idioma)} de ${d.a}`;
}
export function fechaCorta(iso, idioma = "es") {
    const d = partes(iso);
    return `${d.d} ${mesTxt(d.m, idioma).slice(0, 3)} ${d.a}`;
}
// ---------------------------------------------------------------- modelo del programa
/** @param {string} [titulo] @param {number} [min] @param {Partial<import("../tipos/dominio.js").Parte>} [extra] @returns {import("../tipos/dominio.js").Parte} */
export function parte(titulo = "", min = 0, extra = {}) {
    return { titulo, min, p: "", p2: "", a: "", a2: "", ...extra };
}
/** @param {import("../tipos/dominio.js").FechaISO} fecha @returns {import("../tipos/dominio.js").SemanaPrograma} */
export function semanaVacia(fecha, idioma = "es") {
    const va = idioma === "va";
    return {
        fecha, visita: false, lectura_semanal: "", presidente: "", consejero: "", limpieza: "",
        oracion_inicial: "", oracion_final: "", canciones: ["", "", ""],
        tesoros: [parte("", 10), parte(va ? "Joies espirituals" : "Busquemos perlas escondidas", 10),
            parte(va ? "Lectura de la Bíblia" : "Lectura de la Biblia", 4)],
        maestros: [parte(va ? "Inicia una conversació" : "Empiece conversaciones", 3), parte("", 4), parte("", 5)],
        vida: [parte("", 15)],
        estudio: { titulo: va ? "Estudi bíblic de congregació" : "Estudio bíblico de la congregación", min: 30,
            conductor: "", lector: "" },
    };
}
export function completarSemana(s) {
    const base = semanaVacia(s.fecha);
    for (const k of Object.keys(base))
        if (!(k in s))
            s[k] = base[k];
    return s;
}
export function miercolesDelMes(anio, mes) {
    // semanas cuyo lunes cae en ese mes
    let lunes = `${anio}-${String(mes).padStart(2, "0")}-01`;
    lunes = masDias(lunes, (7 - diaSemana(lunes)) % 7);
    const res = [];
    while (partes(lunes).m === mes) {
        res.push(masDias(lunes, 2));
        lunes = masDias(lunes, 7);
    }
    return res;
}
/** @param {number} anio @param {number} mes @returns {import("../tipos/dominio.js").Programa} */
export function programaVacio(anio, mes, idioma = "es") {
    return { anio, mes, idioma, semanas: miercolesDelMes(anio, mes).map((f) => semanaVacia(f, idioma)) };
}
export function mesDeSemana(miercoles) {
    const l = partes(masDias(miercoles, -2));
    return [l.a, l.m];
}
export function rangoSemana(miercoles, idioma = "es") {
    const l = partes(masDias(miercoles, -2)), d = partes(masDias(miercoles, 4));
    const m = (n) => may(mesTxt(n, idioma));
    return l.m === d.m ? `${l.d} – ${d.d} ${m(d.m)}` : `${l.d} ${m(l.m)} – ${d.d} ${m(d.m)}`;
}
export function esPerlas(titulo) {
    const t = sinAcentos(titulo).toLowerCase();
    return t.includes("perlas") || t.includes("joies") || t.includes("gems");
}
export function esNecesidades(titulo) {
    const t = sinAcentos(titulo).toLowerCase();
    return t.includes("necesidades") || t.includes("necessitats");
}
export function conAyudante(titulo) {
    const tipo = detectarTipo(titulo);
    return tipo ? TIPOS[tipo][2] : true;
}
// ---------------------------------------------------------------- hermanos y privilegios
export const CAMPOS_HERMANO = {
    nombre: "", sexo: "M", lectura: false, discurso: false, demostracion: true, ayudante: true, contacto: "",
    telefono: "", privilegio: "", lector: false, solo_auxiliar: false, solo_ayudante: false, puede: {},
    situacion: "", activo: true, notas: "", sin_app: false,
};
export function nuevoHermano(nombre, extra = {}) {
    return { ...CAMPOS_HERMANO, puede: {}, nombre, ...extra };
}
export const GRUPOS = ["Ancianos", "Siervos ministeriales", "Publicadores bautizados", "Publicadores no bautizados",
    "Hermanos sin clasificar", "Publicadoras bautizadas", "Publicadoras no bautizadas", "Hermanas sin clasificar",
    "Estudiantes de la Biblia", "De momento sin asignaciones", "Se han ido de la congregación", "Censurados",
    "Sacados de la congregación"];
export const SITUACIONES = [["", "En la congregación"], ["se_fue", "Se ha ido"], ["censurado", "Censurado"],
    ["sacado", "Sacado"]];
export function grupo(h) {
    const sit = h.situacion || "";
    if (sit)
        return { se_fue: GRUPOS[10], censurado: GRUPOS[11], sacado: GRUPOS[12] }[sit] || GRUPOS[10];
    if (h.activo === false)
        return GRUPOS[9];
    const p = h.privilegio || "";
    if (p === "estudiante")
        return GRUPOS[8];
    if (h.sexo === "H")
        return { anciano: GRUPOS[0], siervo: GRUPOS[1], bautizado: GRUPOS[2], no_bautizado: GRUPOS[3] }[p] || GRUPOS[4];
    return { bautizado: GRUPOS[5], no_bautizado: GRUPOS[6] }[p] || GRUPOS[7];
}
export const PARTES = [
    ["presidente", "Presidente"], ["consejero", "Consejero de la sala auxiliar"], ["oracion", "Oración"],
    ["tesoros", "Discurso de Tesoros"], ["perlas", "Busquemos perlas escondidas"], ["vida", "Partes de Vida cristiana"],
    ["necesidades", "Necesidades de la congregación"], ["conductor", "Conductor del estudio"],
    ["lector", "Lector del estudio"], ["lectura", "Lectura de la Biblia"], ["demostracion", "Demostraciones"],
    ["discurso", "Discurso de estudiante"], ["diria", "¿Qué dirías?"], ["ayudante", "Ayudante"],
];
export const PARTES_VA = {
    presidente: "President", consejero: "Conseller de la sala auxiliar", oracion: "Oració",
    tesoros: "Discurs de Tresors", perlas: "Joies espirituals", vida: "Parts de Visquem com a cristians",
    necesidades: "Necessitats de la congregació", conductor: "Conductor de l'estudi", lector: "Lector de l'estudi",
    lectura: "Lectura de la Bíblia", demostracion: "Demostracions", discurso: "Discurs d'estudiant",
    diria: "Què diries?", ayudante: "Ajudant",
};
export const ROLES = Object.fromEntries(PARTES);
export function rolTxt(rol, idioma = "es") {
    return idioma === "va" ? (PARTES_VA[rol] || rol) : (ROLES[rol] || rol);
}
export const ROLES_REUNION = ["presidente", "consejero", "oracion", "tesoros", "perlas", "vida", "necesidades",
    "conductor", "lector"];
export const ROLES_ESTUDIANTE = ["lectura", "demostracion", "discurso", "diria", "ayudante"];
export function permitido(h, rol) {
    const hombre = h.sexo === "H", p = h.privilegio || "";
    // 1.0.100: en «Equilibrio» se puede decir que los siervos o los demás (bautizados) también presiden entre semana,
    // o que algún grupo no lo hace
    if (rol === "presidente") {
        const r = reglaGrupo(h, "presidente_entre");
        if (r === false)
            return false;
        return hombre && (p === "anciano" || (r === true && ["siervo", "bautizado"].includes(p)));
    }
    if (["consejero", "necesidades"].includes(rol))
        return hombre && p === "anciano";
    if (["tesoros", "perlas", "vida", "conductor"].includes(rol))
        return hombre && ["anciano", "siervo"].includes(p);
    if (rol === "oracion" || rol === "lector")
        return hombre && ["anciano", "siervo", "bautizado"].includes(p);
    // los ancianos pueden hacer «¿Qué dirías?» y demostraciones (también de ayudante en ellas)
    if (p === "anciano")
        return hombre && ["diria", "demostracion", "ayudante"].includes(rol);
    if (rol === "diria")
        return hombre && p === "siervo";
    if (rol === "lectura" || rol === "discurso")
        return hombre;
    return true;
}
export function porDefecto(h, rol) {
    const p = h.privilegio || "";
    if (ROLES_REUNION.includes(rol)) {
        if (rol === "lector")
            return !!h.lector || ["siervo", "bautizado"].includes(p);
        if (p === "anciano")
            return true;
        if (p === "siervo")
            return ["oracion", "tesoros", "perlas", "vida"].includes(rol);
        return rol === "oracion" && p === "bautizado";
    }
    if (rol === "diria")
        return ["anciano", "siervo"].includes(p);
    if (rol === "demostracion" && p === "anciano" && h.demostracion === undefined)
        return true;
    if (rol === "discurso" && p === "siervo")
        return true;
    return !!h[rol];
}
export function marcado(h, rol) {
    if (!permitido(h, rol))
        return false;
    const v = (h.puede || {})[rol];
    if ((v === undefined || v === null) && rol === "presidente" && reglaGrupo(h, "presidente_entre") === true)
        return true;
    return v === undefined || v === null ? porDefecto(h, rol) : !!v;
}
/** «Estará fuera» (vacaciones, viaje…): h.fuera = [[desde, hasta], …]. ¿Coincide con esos días? */
export function fueraEntre(h, desde, hasta = desde) {
    return ((h && h.fuera) || []).some(([a, b]) => a && b && a <= hasta && b >= desde);
}
/** 1.0.84 Nombre corto para el PDF: sin el segundo apellido («Juan García Pérez» → «Juan García»,
 *  «José Luis García Pérez» → «José Luis García»). Con tres palabras, si la segunda es un nombre de pila, no se toca. */
const NOMBRES_DE_PILA = new Set(["jose", "luis", "maria", "antonio", "manuel", "carlos", "angel", "miguel", "carmen", "isabel", "pilar", "luisa",
    "teresa", "elena", "jesus", "ramon", "javier", "pablo", "andres", "alberto", "ignacio", "francisco", "juan", "pedro", "vicente", "enrique",
    "fernando", "dolores", "rosa", "mercedes", "victoria", "cristina", "eugenia", "alejandro", "daniel", "emilio", "rafael", "jaime", "joaquin",
    "ana", "lucia", "paula", "sofia", "mar", "angeles", "eva", "jorge", "martin", "felix", "mariano", "esteban", "julio", "ines", "belen", "ester"]);
export function nombreCorto(n) {
    const w = String(n || "").trim().split(/\s+/).filter(Boolean);
    if (w.length < 3)
        return w.join(" ");
    if (w.length === 3 && NOMBRES_DE_PILA.has(clave(w[1])))
        return w.join(" ");
    const enlace = ["de", "del", "la", "las", "los", "y", "i"];
    // fuera la última palabra (y «de», «del»… que quede colgando)
    let fin = w.length - 1;
    while (fin > 2 && enlace.includes(w[fin - 1].toLowerCase()))
        fin--;
    return w.slice(0, fin).join(" ");
}
/** 1.0.82 Poca disponibilidad: h.semanas_mes = [1, 3] → solo puede la 1.ª y la 3.ª semana de cada mes
 *  (cuenta el miércoles de esa semana: la 1.ª es la del día 1 al 7). */
export function semanaDelMes(iso) {
    const d = new Date(iso + "T12:00:00Z");
    const mier = new Date(d.getTime() + (2 - ((d.getUTCDay() + 6) % 7)) * 864e5);
    return Math.ceil(mier.getUTCDate() / 7);
}
export const semanaDisponible = (h, fecha) => !(h && Array.isArray(h.semanas_mes) && h.semanas_mes.length) || h.semanas_mes.includes(semanaDelMes(fecha));
/** Los días de la reunión de entre semana (el martes de la visita incluido). */
export const fueraReunion = (h, fecha) => fueraEntre(h, masDias(fecha, -1), masDias(fecha, 1)) || !semanaDisponible(h, fecha);
/** Las ausencias de hoy en adelante, ordenadas. */
export const ausencias = (h, hoy = hoyIso()) => ((h && h.fuera) || []).filter(([, b]) => b >= hoy).sort((x, y) => (x[0] < y[0] ? -1 : 1));
export function puede(h, rol, sala = "P") {
    if (!h || h.activo === false || h.situacion || !marcado(h, rol))
        return false;
    if (ROLES_ESTUDIANTE.includes(rol)) {
        if (sala === "P" && h.solo_auxiliar)
            return false;
        if (rol !== "ayudante" && h.solo_ayudante)
            return false;
    }
    return true;
}
// ---------------------------------------------------------------- 1.0.88 etiquetas de cada hermano y partes con un perfil
/** Etiquetas que se ponen en la ficha (las define la app): [clave, como hermano, como hermana, en plural]. */
export const ETIQUETAS = [
    ["padres", "Padre", "Madre", "Padres y madres"],
    ["casado", "Casado", "Casada", "Matrimonios"],
    ["joven", "Joven", "Joven", "Jóvenes"],
    ["mayor", "Mayor", "Mayor", "Personas mayores"],
    ["precursor", "Precursor", "Precursora", "Precursores"],
];
/** Para quién puede ser una parte: las etiquetas y, además, «ancianos o siervos» (temas delicados). */
export const PERFILES_PARTE = [...ETIQUETAS.map(([k, , , pl]) => [k, pl]), ["nombrados", "Ancianos o siervos"]];
export const perfilTxt = (k) => (PERFILES_PARTE.find(([x]) => x === k) || [k, ""])[1];
export function etiquetaTxt(h, k) {
    const e = ETIQUETAS.find(([x]) => x === k);
    return e ? (h && h.sexo === "M" ? e[2] : e[1]) : k;
}
export const etiquetas = (h) => (Array.isArray(h && h.etiquetas) ? h.etiquetas : []);
export function cumplePerfil(h, perfil) {
    if (!perfil)
        return true;
    if (perfil === "nombrados")
        return !!h && h.sexo === "H" && ["anciano", "siervo"].includes(h.privilegio);
    return etiquetas(h).includes(perfil);
}
// palabras que dicen de qué trata la parte (castellano y valenciano), en orden: lo delicado primero
const TEMAS = [
    ["nombrados", /\b(sangre|transfusi\w*|hemoderivad\w*|fracciones de la sangre|comites? judicial\w*|comite de|expulsad\w*|expulsi\w*|desasociad\w*|desasociaci\w*|excomulga\w*|ya no pertenec\w*|ya no son testigos|dejado de ser testigos?|disciplina\w*|inmoralidad|sexual\w*|pornografi\w*|abusos?|suicidi\w*|apostat\w*|espiritismo|ocultismo|sang|transfusio)\b/],
    ["padres", /\b(hij[oa]s?|nin[oa]s?|bebes?|crianza|criar|madres?|padres|mama|papa|fills?|filles|xiquets?|xiquetes?|mare|pares)\b|\bpadre\b/],
    ["joven", /\b(joven|jovenes|adolescentes?|companer[oa]s? de clase|escuela|colegio|instituto|universidad|jove|joves|escola|institut|universitat)\b/],
    ["mayor", /\b(persona mayor|personas mayores|edad avanzada|tercera edad|jubilad[oa]s?|residencia|abuel[oa]s?|viud[oa]s?|gent gran|jubilat\w*|iaio|iaia)\b/],
    ["casado", /\b(matrimonios?|espos[oa]s?|conyuges?|casad[oa]s?|marido|matrimoni|marit)\b/],
    ["precursor", /\b(precursor\w*|precursorado)\b/],
];
/** De qué trata una parte de «Seamos mejores maestros» o «Nuestra vida cristiana» → {perfil, motivo} o null.
 *  «Padre» con mayúscula es Jehová: no cuenta. Las necesidades de la congregación ya son de ancianos. */
export function perfilDeParte(seccion, titulo = "", tema = "") {
    if (seccion === "tesoros" || esNecesidades(titulo))
        return null;
    const orig = `${titulo} . ${tema}`.replace(/\([^)]*\b(lmd|th|lff|be|w|g|ijwyp|lfb)\b[^)]*\)/gi, " ");
    const txt = sinAcentos(orig.replace(/\bPadres?\b(?!\s+y\b)/g, (m, i) => (m === "Padres" || i === 0 ? m : "Él"))).toLowerCase();
    for (const [perfil, re] of TEMAS) {
        if (perfil === "precursor" && seccion !== "vida")
            continue;
        const m = txt.match(re);
        if (m) {
            // la palabra tal como sale en la Guía (con sus tildes)
            const ac = { a: "aáà", e: "eéè", i: "iíï", o: "oóò", u: "uúü", n: "nñ", c: "cç" };
            const re2 = new RegExp(m[0].replace(/[aeiounc]/g, (c) => `[${ac[c]}]`), "i");
            const o = orig.match(re2);
            return { perfil, motivo: (o ? o[0] : m[0]).toLowerCase() };
        }
    }
    return null;
}
export function ponerRol(h, rol, valor) {
    if (ROLES_ESTUDIANTE.includes(rol))
        h[rol] = valor;
    if (rol === "lector")
        h.lector = false;
    if ([...ROLES_REUNION, "diria", "discurso"].includes(rol)) {
        const pu = { ...(h.puede || {}) };
        delete pu[rol];
        h.puede = pu;
        if (valor !== porDefecto(h, rol))
            pu[rol] = valor;
    }
}
export function cambiarPrivilegio(h, privilegio) {
    h.privilegio = privilegio;
    const quitar = [...ROLES_REUNION, "diria", "discurso"];
    h.puede = Object.fromEntries(Object.entries(h.puede || {}).filter(([k]) => !quitar.includes(k)));
}
// ---------------------------------------------------------------- nombres escritos de varias formas
export function ratio(a, b) {
    if (!a.length && !b.length)
        return 1;
    const bloques = (a1, a2, b1, b2) => {
        let mejor = [a1, b1, 0];
        for (let i = a1; i < a2; i++) {
            for (let j = b1; j < b2; j++) {
                let k = 0;
                while (i + k < a2 && j + k < b2 && a[i + k] === b[j + k])
                    k++;
                if (k > mejor[2])
                    mejor = [i, j, k];
            }
        }
        if (!mejor[2])
            return 0;
        const [i, j, k] = mejor;
        return k + bloques(a1, i, b1, j) + bloques(i + k, a2, j + k, b2);
    };
    return (2 * bloques(0, a.length, 0, b.length)) / (a.length + b.length);
}
/** «Ana de Carretero» (la esposa) no es «Ana Carretero» (otra persona): el «de» del apellido de casada cuenta. */
export function deCasada(n) {
    return /\s(de|del)\s+\S/i.test(` ${sinAcentos(n || "").replace(/\./g, ". ").trim().split(/\s+/).slice(1).join(" ")}`);
}
export function mismoNombre(a, b) {
    if (deCasada(a) !== deCasada(b))
        return false;
    const tok = (x) => sinAcentos(x).toLowerCase().split(/[\s.]+/).filter((t) => t && t !== "de");
    const ta = tok(a), tb = tok(b);
    if (!ta.length || !tb.length || ta.at(-1) !== tb.at(-1))
        return false;
    if (ta.join(" ") === tb.join(" "))
        return true;
    if (!(a.includes(".") || b.includes(".")))
        return false;
    const ia = ta.slice(0, -1), ib = tb.slice(0, -1);
    if (!ia.length || !ib.length || ia[0][0] !== ib[0][0])
        return false;
    if (ia.length === ib.length) {
        return ia.every((x, i) => { const y = ib[i]; return x === y || (x.length === 1 && y.startsWith(x)) || (y.length === 1 && x.startsWith(y)); });
    }
    const [corto, largo] = ia.length < ib.length ? [ia, ib] : [ib, ia];
    return corto[0].length === 1 || largo[0].length === 1 || corto[0] === largo[0];
}
// datos de hermanos: { lista: [...], correcciones: {mal: bien}, dudosos: [...] }
export function buscarHermano(hs, nombre) {
    const k = clave(nombre);
    return hs.lista.find((h) => clave(h.nombre) === k) || null;
}
export function corregir(hs, bruto) {
    if (!bruto || !bruto.trim())
        return ["", ""];
    const nombre = capitalizar(bruto), k = clave(nombre);
    for (const [mal, bien] of Object.entries(hs.correcciones || {})) {
        if (deCasada(mal) !== deCasada(bien))
            continue; // una corrección vieja que mezclaba a dos personas
        if (clave(mal) === k)
            return [bien, bien === nombre ? "" : "corregido"];
    }
    for (const h of hs.lista)
        if (clave(h.nombre) === k)
            return [h.nombre, h.nombre === nombre ? "" : "corregido"];
    for (const d of hs.dudosos || [])
        if (clave(d) === k)
            return [nombre, "revisar"];
    const pila = clave(nombre.split(" ")[0]);
    let mejor = null;
    for (const h of hs.lista) {
        if (deCasada(nombre) !== deCasada(h.nombre))
            continue;
        const total = ratio(k, clave(h.nombre)), p = ratio(pila, clave(h.nombre.split(" ")[0]));
        if (total >= 0.86 && p >= 0.75 && (!mejor || total > mejor[0]))
            mejor = [total, h.nombre];
    }
    if (mejor)
        return [mejor[1], "corregido"];
    for (const h of hs.lista)
        if (mismoNombre(nombre, h.nombre))
            return [h.nombre, "corregido"];
    return [nombre, "nuevo"];
}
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
    return t.replace(/ı/g, "i");
}
export function limpiarTextoGuia(t) {
    t = juntarTildes(t.replace(/\r/g, ""));
    t = t.replace(/(?<=[a-zñ])\n(?=[áéíóúüñ])/g, "");
    t = t.replace(/(?<=[A-ZÑ])\n(?=[ÁÉÍÓÚÜÑ])/g, "");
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
const RE_PARTE = /^\s*(\d{1,2})\s*[.)]\s*(.+?)\s*\((\d+)\s*min[s]?\.?\)\s*[:.]?\s*(.*)$/i;
const RE_CANCION = /\b(?:canci[oó]n|c[aà]ntic|song)\s+(\d{1,3})/gi;
const RE_CITA = /([1-3]?\s?[A-ZÁÉÍÓÚ][a-záéíóúñ]{1,5}\.?\s*\d{1,3}:\d{1,3}(?:[-–]\d{1,3})?(?:,\s*\d{1,3})*)/;
function fechaDeLinea(linea, anio, mesRef) {
    let diaIni, mesIni;
    const m = linea.match(RE_FECHA_VA) || linea.match(RE_FECHA);
    if (m) {
        const mesFin = mesDeNombre(m[4]);
        diaIni = m[1];
        mesIni = m[2] ? mesDeNombre(m[2]) : mesFin;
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
    t = t.replace(/\s+/g, " ").replace(/^[ :.\-–]+|[ :.\-–]+$/g, "");
    if (t.length > 3 && t === t.toUpperCase() && t !== t.toLowerCase())
        t = t[0] + t.slice(1).toLowerCase();
    return t;
}
const capPalabras = (s) => s.split(/\s+/).map((w) => (/^\p{L}+$/u.test(w) ? may(w.toLowerCase()) : w)).join(" ");
export function leerGuia(texto, anio, mes) {
    const idioma = idiomaDeTexto(texto);
    const lineas = texto.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
    const unidas = [];
    for (const l of lineas) {
        const previa = unidas.length ? unidas[unidas.length - 1] : "";
        if (/^\d{1,2}\s*[.)]$/.test(previa))
            unidas[unidas.length - 1] += " " + l;
        else if (/^\d{1,2}\s*[.)]/.test(previa) && !/\(\d+\s*min/i.test(previa) && !/^\d{1,2}\s*[.)]/.test(l)
            && /\(\d+\s*min/i.test(l.slice(0, 90)))
            unidas[unidas.length - 1] += " " + l;
        else
            unidas.push(l);
    }
    const semanas = [];
    let s = null, seccion = null, vistas = [], canciones = [], ultima = null;
    const cerrar = () => {
        if (!s)
            return;
        if (canciones.length)
            s.canciones = [...canciones, "", "", ""].slice(0, 3);
        repartir(s, vistas);
        semanas.push(s);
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
            ultima = null;
            const m = l.match(/LECTURA SEMANAL DE LA BIBLIA\s*:?\s*(.+)$/i);
            if (m)
                s.lectura_semanal = m[1].trim();
            else {
                const fm = l.match(RE_FECHA_VA) || l.match(RE_FECHA);
                let resto = fm ? l.slice(fm.index + fm[0].length).replace(/^[ |]+|[ |]+$/g, "") : "";
                resto = resto.replace(/(?<=\d)\s+\d{1,3}$/, "");
                if (/^[0-9]?\s?[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ ]+\s+\d/.test(resto))
                    s.lectura_semanal = capPalabras(resto);
            }
            const sig = unidas[i + 1];
            if (sig && /^[0-9]?\s?[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]+\s+\d/.test(sig) && !new RegExp(RE_CANCION.source, "i").test(sig)) {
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
            return;
        }
        if (u === "SEAMOS" || u.includes("SEAMOS MEJORES MAESTROS") || u.includes("APPLY YOURSELF") || u.startsWith("MILLORA EN")) {
            seccion = "maestros";
            return;
        }
        if (u === "NUESTRA" || u.includes("NUESTRA VIDA CRISTIANA") || u.includes("LIVING AS CHRISTIANS") || u.startsWith("VISQUEM")) {
            seccion = "vida";
            return;
        }
        const p = l.match(RE_PARTE);
        if (p) {
            ultima = { num: Number(p[1]), titulo: limpiarTitulo(p[2]), min: Number(p[3]),
                resto: p[4] + " " + (unidas[i + 1] || ""), seccion, cancionesAntes: canciones.length, tema: p[4] || "" };
            vistas.push(ultima);
        }
        else if (ultima && !new RegExp(RE_CANCION.source, "i").test(l) && ultima.tema.length < 600) {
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
        ({ tesoros: tes, maestros: mae, vida }[sec]).push(p);
    }
    if (tes.length) {
        s.tesoros = tes.map((p) => {
            let titulo = p.titulo;
            if (sinAcentos(titulo).toLowerCase().includes("lectura de la biblia") || titulo.toLowerCase().includes("bible reading")) {
                const cita = (p.resto || "").match(RE_CITA);
                const base = titulo.includes("Bíblia") ? "Lectura de la Bíblia" : "Lectura de la Biblia";
                titulo = base + (cita && !titulo.includes(":") ? `: ${cita[1].trim()}` : "");
            }
            return parte(titulo, p.min);
        });
    }
    const conTema = (p) => parte(p.titulo, p.min, p.tema ? { tema: p.tema.replace(/\s+/g, " ").trim().slice(0, 400) } : {});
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
    if (m && mesDeNombre(m[1]))
        return [+m[2], mesDeNombre(m[1])];
    m = sa.match(/([A-Z]+)\s+DE\s+(\d{4})/);
    if (m && mesDeNombre(m[1]))
        return [+m[2], mesDeNombre(m[1])];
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
// ---------------------------------------------------------------- del programa a las hojitas
export function aAsignaciones(prog, idioma = prog.idioma || "es") {
    const res = [];
    for (const s of prog.semanas) {
        if (s.asamblea)
            continue; // semana de asamblea: no hay reunión
        const num = s.tesoros.length;
        const lista = s.tesoros.length ? [[s.tesoros.at(-1), num]] : [];
        s.maestros.forEach((p, i) => lista.push([p, num + 1 + i]));
        for (const [p, n] of lista) {
            const tipo = detectarTipo(p.titulo);
            if (!tipo)
                continue;
            for (const [sala, est, ayu] of [["P", p.p, p.p2], ["A", p.a, p.a2]]) {
                if (!est)
                    continue;
                const lect = sinAcentos(p.titulo).toLowerCase().includes("lectura") && s.tesoros.includes(p);
                const rol = lect ? "lectura" : conAyudante(p.titulo) ? "demostracion" : (tipo === "diria" ? "diria" : "discurso");
                const a = { fecha: s.fecha, semana: Math.floor((partes(s.fecha).d - 1) / 7) + 1, sala, parte: n, tipo,
                    estudiante: est, ayudante: TIPOS[tipo][2] ? (ayu || "") : "", visita: !!s.visita, incluir: true };
                // para poder cambiar a la persona desde Hojitas (no se copian al PDF)
                Object.defineProperty(a, "ref", { value: { s, p, k: sala === "P" ? "p" : "a", k2: sala === "P" ? "p2" : "a2", rol }, enumerable: false });
                res.push(a);
            }
        }
    }
    for (const a of res) {
        const abrev = tipoTxt(a.tipo, 0, idioma);
        const mismas = new Set(res.filter((b) => b.fecha === a.fecha && b.tipo === a.tipo).map((b) => b.parte));
        a.intervencion = mismas.size > 1 ? `${abrev} ${a.parte}` : abrev;
    }
    res.sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : Number(x.sala !== "P") - Number(y.sala !== "P") || x.parte - y.parte));
    return res;
}
// ---------------------------------------------------------------- reparto automático
export function huecos(s, conAux = true) {
    const res = [[s, "presidente", "presidente", "", null]];
    if (conAux)
        res.push([s, "consejero", "consejero", "", null]);
    if (!s.visita)
        res.push([s.estudio, "conductor", "conductor", "", null]);
    for (const p of s.tesoros) {
        const t = sinAcentos(p.titulo).toLowerCase();
        if (!t.includes("lectura"))
            res.push([p, "p", esPerlas(t) ? "perlas" : "tesoros", "", null]);
    }
    for (const p of s.vida)
        res.push([p, "p", esNecesidades(p.titulo) ? "necesidades" : "vida", "", null]);
    res.push([s, "oracion_inicial", "oracion", "", null], [s, "oracion_final", "oracion", "", null]);
    if (!s.visita)
        res.push([s.estudio, "lector", "lector", "", null]);
    const salas = conAux ? [["P", "p", "p2"], ["A", "a", "a2"]] : [["P", "p", "p2"]];
    for (const p of s.tesoros) {
        if (sinAcentos(p.titulo).toLowerCase().includes("lectura"))
            for (const [sala, k] of salas)
                res.push([p, k, "lectura", sala, null]);
    }
    for (const p of s.maestros) {
        const tipo = detectarTipo(p.titulo), ayud = conAyudante(p.titulo);
        const rol = ayud ? "demostracion" : (tipo === "diria" ? "diria" : "discurso");
        for (const [sala, k, k2] of salas) {
            res.push([p, k, rol, sala, null]);
            if (ayud)
                res.push([p, k2, "ayudante", sala, k]);
        }
    }
    return res;
}
export function nombresSemana(s) {
    const n = ["presidente", "consejero", "oracion_inicial", "oracion_final"].map((k) => s[k] || "");
    n.push(s.estudio.conductor || "", s.estudio.lector || "");
    for (const sec of ["tesoros", "maestros", "vida"])
        for (const p of s[sec])
            n.push(p.p, p.a, p.p2, p.a2);
    return n.filter(Boolean);
}
export const GRUPO_ROL = { presidente: "presidir", consejero: "presidir", tesoros: "discurso_reunion",
    perlas: "discurso_reunion", vida: "discurso_reunion", necesidades: "discurso_reunion", conductor: "estudio",
    lector: "estudio", oracion: "oracion", lectura: "estudiante", discurso: "estudiante", demostracion: "estudiante",
    diria: "estudiante", ayudante: "ayudante" };
function claveAsig(dic, rol) {
    return ["demostracion", "discurso", "diria"].includes(rol) ? (detectarTipo(dic.titulo || "") || rol) : rol;
}
function anotarSet(obj, k, v) {
    (obj[k] ||= new Map()).set(JSON.stringify(v), v);
}
function cerrarSets(obj) {
    return Object.fromEntries(Object.entries(obj).map(([k, m]) => [k, [...m.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : String(a[1]) < String(b[1]) ? -1 : 1))]));
}
// historial: [{fecha, estudiante, ayudante, tipo, …}]
export function usoPorPersona(programas, historial = []) {
    const uso = {};
    const anotar = (n, f, g) => n && anotarSet(uso, clave(n), [f, g]);
    for (const x of historial) {
        anotar(x.estudiante, x.fecha, "estudiante");
        anotar(x.ayudante, x.fecha, "ayudante");
    }
    for (const prog of programas)
        for (const s of prog.semanas)
            for (const [dic, k, rol] of huecos(s, true))
                anotar(dic[k], s.fecha, GRUPO_ROL[rol]);
    return cerrarSets(uso);
}
export function rolesPorPersona(programas, historial = []) {
    const res = {};
    const anotar = (n, f, r) => n && anotarSet(res, clave(n), [f, r]);
    for (const x of historial) {
        const t = x.tipo || "";
        anotar(x.estudiante, x.fecha, ["lectura", "diria", "discurso"].includes(t) ? t : "demostracion");
        anotar(x.ayudante, x.fecha, "ayudante");
    }
    for (const prog of programas)
        for (const s of prog.semanas)
            for (const [dic, k, rol] of huecos(s, true))
                anotar(dic[k], s.fecha, rol);
    return cerrarSets(res);
}
export function detallePorPersona(programas, historial = []) {
    const res = {};
    const anotar = (n, f, asig, otro = "") => n && anotarSet(res, clave(n), [f, asig, otro ? clave(otro) : ""]);
    for (const x of historial) {
        anotar(x.estudiante, x.fecha, x.tipo || "demostracion", x.ayudante || "");
        anotar(x.ayudante, x.fecha, "ayudante", x.estudiante || "");
    }
    for (const prog of programas) {
        for (const s of prog.semanas) {
            for (const [dic, k, rol, , comp] of huecos(s, true)) {
                const n = dic[k];
                if (!n)
                    continue;
                if (comp)
                    anotar(n, s.fecha, "ayudante", dic[comp] || "");
                else {
                    const pareja = { p: "p2", a: "a2" }[k];
                    anotar(n, s.fecha, claveAsig(dic, rol), pareja ? (dic[pareja] || "") : "");
                }
            }
        }
    }
    return cerrarSets(res);
}
// servicios de una reunión: {oracion:[], acomodador:[], micros:[], audio:[], plataforma:[]}
export const COLUMNAS_SERVICIO = { oracion: "Oración", acomodador: "Acomodador", micros: "Micros",
    audio: "Vídeo / sonido", plataforma: "Plataforma" };
export const BLOQUEAN = ["audio", "plataforma"];
// Los micrófonos se usan en Perlas, «¿Qué dirías?», el Estudio y las partes de Vida cristiana con el auditorio
// (cada parte de Vida cristiana se puede marcar sin micrófonos). Quien lleva micros no puede hacer esas partes.
export const ROLES_CON_MICROS = ["presidente", "consejero", "perlas", "diria", "conductor", "lector"];
export function usaMicros(rol, dic = null) {
    if (ROLES_CON_MICROS.includes(rol))
        return true;
    if (rol === "vida")
        return !dic || dic.micro !== false; // por defecto, sí (análisis con el auditorio)
    if (rol === "necesidades")
        return !!dic && dic.micro === true; // por defecto, no (suele ser un discurso)
    return false;
}
export function limitesServicio(serv = {}) {
    const nada = new Set(BLOQUEAN.flatMap((k) => (serv[k] || []).filter(Boolean).map(clave)));
    const micros = new Set((serv.micros || []).filter(Boolean).map(clave).filter((k) => !nada.has(k)));
    return [nada, micros];
}
export function permiteServicio(serv, nombre, rol, dic = null) {
    const [nada, micros] = limitesServicio(serv);
    const k = clave(nombre);
    if (nada.has(k))
        return false;
    // el lector de La Atalaya no tiene nada más esa semana
    if ([...(serv.atalaya || []), ...((serv.finde || {}).atalaya || [])].some((n) => n && clave(n) === k))
        return false;
    if (micros.has(k))
        return !usaMicros(rol, dic);
    return true;
}
// ---------------------------------------------------------------- planificación de servicios
// servicios["AAAA-MM-DD" (miércoles)] = {
//   oracion:[2], acomodador:[], micros:[], audio:[],      ← reunión de entre semana
//   plataforma:[],                                         ← toda la semana (las dos reuniones)
//   finde: {oracion:[2], acomodador:[], micros:[], audio:[], atalaya:[]},
//   asamblea: "" | "ASAMBLEA DE CIRCUITO" }               ← semana sin reuniones
export const PUESTOS = { oracion: "Oración", acomodador: "Acomodador", micros: "Micros", audio: "Vídeo / sonido",
    plataforma: "Plataforma", atalaya: "Lec. Atalaya", sonido: "Sonido", video: "Vídeo", presidente: "Presidente" };
export const PUESTOS_VA = { oracion: "Oració", acomodador: "Acomodador", micros: "Micros", audio: "Vídeo / so",
    plataforma: "Plataforma", atalaya: "Lec. Talaia", sonido: "So", video: "Vídeo", presidente: "President" };
export const PUESTOS_LARGO = { oracion: "Oración", acomodador: "Acomodador", micros: "Micrófonos", audio: "Vídeo y sonido",
    plataforma: "Plataforma", atalaya: "Lector de La Atalaya", sonido: "Sonido", video: "Vídeo", presidente: "Presidente de la reunión" };
export const PUESTOS_LARGO_VA = { oracion: "Oració", acomodador: "Acomodador", micros: "Micròfons", audio: "Vídeo i so",
    plataforma: "Plataforma", atalaya: "Lector de La Talaia", sonido: "So", video: "Vídeo", presidente: "President de la reunió" };
// Lo que cada hermano puede hacer (la columna Vídeo/audio son dos: uno al sonido y otro al vídeo)
export const CAPACIDADES = ["oracion", "acomodador", "micros", "sonido", "video", "plataforma", "atalaya"];
/** Qué capacidad hace falta para el hueco i de un puesto. */
export const capacidad = (pu, i) => (pu === "audio" ? (i === 0 ? "sonido" : "video") : pu);
export const ORDEN_PUESTOS = ["oracion", "acomodador", "micros", "audio", "plataforma", "atalaya"];
// La oración es de cada reunión; lo demás lo hacen los mismos hermanos el miércoles y el sábado.
export const PUESTOS_REUNION = { entre: ["oracion"], finde: ["oracion"] };
// ---------------------------------------------------------------- 1.0.100 «Cada reunión, otros hermanos»
// Con cfg.serv_cada_reunion, acomodadores, micros, vídeo/sonido y plataforma van aparte el miércoles (sv[pu]) y el
// sábado (sv.finde[pu]), y quien sirve en una reunión no repite en la siguiente (miércoles → sábado → miércoles…).
/** Los nombres de los servicios (sin la oración) de una semana: de una reunión ("entre"/"finde") o de las dos ("semana"). */
export function nombresServicio(sv, cual = "semana") {
    sv = sv || {};
    const fin = sv.finde || {};
    const de = (r, pus) => pus.flatMap((x) => (r[x] || []).filter(Boolean));
    if (cual === "semana")
        return [...de(sv, PUESTOS_SEMANA), ...de(fin, PUESTOS_DIVIDIBLES)];
    if (cual === "entre")
        return de(sv, PUESTOS_DIVIDIBLES);
    return [...de(fin, PUESTOS_DIVIDIBLES), ...de(sv, ["atalaya"])];
}
/** Las reuniones de al lado (la de antes y la de después): [[miércoles, "entre"|"finde"], …]. */
export function reunionesVecinas(mier, cual) {
    return cual === "finde" ? [[mier, "entre"], [masDias(mier, 7), "entre"]] : [[masDias(mier, -7), "finde"], [mier, "finde"]];
}
/** ¿Sirve (o hace la oración) en la reunión de antes o en la de después? Devuelve esa reunión o null.
 *  `uso` es la lista de usoServicios; lo de toda la semana cuenta en las dos reuniones (La Atalaya, el sábado). */
export function enReunionVecina(uso, kk, mier, cual, soloAntes = false) {
    for (const [m, c] of reunionesVecinas(mier, cual).slice(0, soloAntes ? 1 : 2)) {
        if (uso.some((u) => u[2] === kk && u[3] === m && (u[4] === c || (u[4] === "semana" && (u[1] !== "atalaya" || c === "finde")))))
            return [m, c];
    }
    return null;
}
/** Pasa los servicios guardados por reunión (antes) a servicios de toda la semana. Devuelve si cambió algo.
 *  Con «Cada reunión, otros hermanos» (1.0.100) no se toca: el sábado va aparte. */
export function migrarServicios(servicios, cfg = {}) {
    return unirTurnosServicios(servicios, cfg, clave);
}
export function puestoTxt(k, idioma = "es", largo = false) {
    return (largo ? (idioma === "va" ? PUESTOS_LARGO_VA : PUESTOS_LARGO) : (idioma === "va" ? PUESTOS_VA : PUESTOS))[k] || k;
}
/** 1.0.100: dónde va cada acomodador («entrada» o «auditorio»), si se ha pedido (cfg.acom_sitios: true o la lista).
 *  Se adapta a cuántos haya: la mitad (al menos uno) a la entrada y el resto al auditorio, salvo que se elija otra cosa. */
export function sitiosAcomodador(cfg = {}) {
    if (!cfg || !cfg.acom_sitios)
        return null;
    const n = cuantos(cfg).acomodador || 0;
    const elegidos = Array.isArray(cfg.acom_sitios) ? cfg.acom_sitios : [];
    const entradas = Math.max(1, Math.floor(n / 2));
    return [...Array(n).keys()].map((i) => (["entrada", "auditorio"].includes(elegidos[i]) ? elegidos[i] : i < entradas ? "entrada" : "auditorio"));
}
/** 1.0.99 «Diseño de la tabla»: cuántos puede haber de cada puesto como mucho. */
export const MAX_PUESTOS = { acomodador: 6, micros: 6, audio: 2, plataforma: 3, atalaya: 1 };
/** Las columnas de Servicios en el orden elegido (cfg.serv_orden), sin las que están a 0. La oración siempre está. */
export function ordenPuestos(cfg = {}) {
    const n = cuantos(cfg);
    const elegido = (Array.isArray(cfg.serv_orden) ? cfg.serv_orden : []).filter((x) => ORDEN_PUESTOS.includes(x));
    const orden = [...new Set([...elegido, ...ORDEN_PUESTOS])];
    return orden.filter((pu) => pu === "oracion" || (n[pu] ?? 1) > 0);
}
export function puestoPorDefecto(h, puesto) {
    if (h.sexo !== "H" || h.activo === false || h.situacion)
        return false;
    if (puesto === "oracion")
        return marcado(h, "oracion");
    if (puesto === "acomodador")
        return ["anciano", "siervo", "bautizado"].includes(h.privilegio || "");
    if (!["anciano", "siervo", "bautizado"].includes(h.privilegio || ""))
        return false;
    if (puesto === "atalaya")
        return ["anciano", "siervo"].includes(h.privilegio || ""); // leen ancianos y siervos ministeriales
    return ["plataforma", "micros"].includes(puesto);
}
/** Los acomodadores: varones bautizados, siervos ministeriales o ancianos. */
export function puedeSerPuesto(h, puesto) {
    if (puesto === "acomodador")
        return h.sexo === "H" && ["anciano", "siervo", "bautizado"].includes(h.privilegio || "");
    return true;
}
export function puedePuesto(h, puesto, conReglas = true) {
    if (h.activo === false || h.situacion)
        return false;
    if (puesto === "presidente_finde" || puesto === "presidente_entre")
        return puedePresidir(h, puesto.slice(11), conReglas);
    if (puesto === "audio")
        return puedePuesto(h, "sonido", conReglas) || puedePuesto(h, "video", conReglas);
    if (!puedeSerPuesto(h, puesto))
        return false;
    const r = conReglas ? reglaGrupo(h, puesto) : undefined;
    if (r === false)
        return false; // «Equilibrio»: ese grupo no lo hace
    const sv = h.servicios || {};
    let v = sv[puesto];
    if ((v === undefined || v === null) && (puesto === "sonido" || puesto === "video"))
        v = sv.audio; // antes era uno solo
    if (v !== undefined && v !== null)
        return !!v;
    return puestoPorDefecto(h, puesto) || (r === true && esVaronPublicador(h));
}
// ---------------------------------------------------------------- 1.0.99 «Equilibrio»: qué hace cada grupo
// cfg.puede_grupos = { area: { anciano|siervo|otros: true (sí lo hace) | false (no lo hace) } }.
// Lo lee de donde diga store.js (así las pruebas de lógica funcionan sin datos).
let fuenteReglas = () => null;
export function usarReglasGrupos(f) { fuenteReglas = f; }
export const reglaGrupo = (h, area) => ((fuenteReglas() || {})[area] || {})[grupoFrec(h)];
const esVaronPublicador = (h) => h.sexo === "H" && ["anciano", "siervo", "bautizado", "no_bautizado"].includes(h.privilegio || "");
/** Quien ya aparece haciendo un puesto en los servicios guardados, queda marcado como que puede (si no se había decidido). */
export function aprenderPuestos(hs, servicios) {
    let n = 0;
    for (const sv of Object.values(servicios || {})) {
        if (!sv)
            continue;
        const marcar = (nom, cap) => {
            const h = nom && buscarHermano(hs, nom);
            if (h && ((h.servicios || {})[cap] === undefined) && puedeSerPuesto(h, cap) && !puedePuesto(h, cap)) {
                ponerPuesto(h, cap, true);
                n++;
            }
        };
        const ver = (r, lista) => {
            for (const pu of lista) {
                const ns = (r || {})[pu] || [];
                // en las tablas antiguas, uno solo llevaba vídeo y audio: sabe hacer las dos cosas
                if (pu === "audio" && ns.filter(Boolean).length === 1) {
                    const u = ns.find(Boolean);
                    marcar(u, "sonido");
                    marcar(u, "video");
                    continue;
                }
                ns.forEach((nom, i) => marcar(nom, capacidad(pu, i)));
            }
        };
        ver(sv, [...PUESTOS_REUNION.entre, ...PUESTOS_SEMANA]);
        ver(sv.finde, [...PUESTOS_REUNION.finde, ...PUESTOS_DIVIDIBLES]);
    }
    return n;
}
export function ponerPuesto(h, puesto, si) {
    h.servicios = { ...(h.servicios || {}), [puesto]: !!si };
}
/** Formas cada vez más cortas de un nombre, sin cambiarlo: «Sebastian Guillem» → «S. Guillem». */
export function formasCortas(nombre) {
    const ps = (nombre || "").trim().split(/\s+/);
    if (ps.length < 2)
        return [nombre];
    const ini = (w) => (w.endsWith(".") ? w : w[0].toUpperCase() + ".");
    const formas = [ps.join(" ")];
    // el nombre de pila (y las iniciales que ya hay) se acortan; los apellidos se quedan
    let k = 1;
    while (k < ps.length - 1 && ps[k].endsWith("."))
        k++;
    const nombrePila = ps.slice(0, k), apellidos = ps.slice(k);
    const iniciales = nombrePila.map(ini).join("");
    formas.push(`${iniciales} ${apellidos.join(" ")}`);
    const sinPreps = apellidos.filter((w) => !/^(de|del|la|y)$/i.test(w));
    if (sinPreps.length > 1)
        formas.push(`${iniciales} ${sinPreps[0]}`);
    return [...new Set(formas)];
}
// ---------------------------------------------------------------- limpieza: siempre 2 grupos por semana, rotando
// cfg.limpieza = {grupos: N, desde: "miércoles", grupo: G}  →  esa semana, grupos G y G+1; la siguiente, G+2 y G+3…
// Las semanas de asamblea no cuentan.
/** @param {string} mier @param {{ grupos: number, desde: string, grupo?: number }} cfgL @param {(fecha: string) => boolean} [esAsamblea] */
export function gruposLimpieza(mier, cfgL, esAsamblea = () => false) {
    if (!cfgL || !cfgL.desde || !cfgL.grupos || mier < cfgL.desde || esAsamblea(mier))
        return null;
    const N = Math.max(2, Number(cfgL.grupos));
    let k = 0;
    for (let f = cfgL.desde; f < mier; f = masDias(f, 7))
        if (!esAsamblea(f))
            k++;
    const g0 = ((Number(cfgL.grupo || 1) - 1 + 2 * k) % N + N) % N + 1;
    const g1 = (g0 % N) + 1;
    return [g0, g1];
}
export function textoLimpieza(gs, idioma = "es") {
    if (!gs)
        return "";
    return idioma === "va" ? `Grups ${gs[0]} i ${gs[1]}` : `Grupos ${gs[0]} y ${gs[1]}`;
}
export function diaFinde(miercoles, dia = 5) {
    return masDias(miercoles, dia - 2);
}
export function reunionServicio(serv, cual) {
    if (cual === "entre")
        return serv || {};
    return (serv && serv.finde) || {};
}
/** Los miércoles cuyo día cae en ese mes (así se agrupan las tablas de servicios). */
export function miercolesServicios(anio, mes) {
    let f = `${anio}-${String(mes).padStart(2, "0")}-01`;
    f = masDias(f, (2 - diaSemana(f) + 7) % 7);
    const res = [];
    while (partes(f).m === mes) {
        res.push(f);
        f = masDias(f, 7);
    }
    return res;
}
// ¿Choca este puesto con lo que tiene en la reunión de entre semana? → null | {duro, rol}
export function choqueConReunion(nombre, s, puesto) {
    if (!s || !nombre || puesto === "oracion")
        return null;
    const kk = clave(nombre);
    let blando = null;
    if (puesto === "atalaya") { // el lector de La Atalaya no tiene ninguna parte esa semana
        for (const [dic, k, rol] of huecos(s, true))
            if (clave(dic[k] || "") === kk)
                return { duro: true, rol };
        return null;
    }
    for (const [dic, k, rol] of huecos(s, true)) {
        if (clave(dic[k] || "") !== kk || rol === "oracion")
            continue;
        if (puesto === "audio" || puesto === "plataforma")
            return { duro: true, rol };
        if (puesto === "micros") {
            if (usaMicros(rol, dic))
                return { duro: true, rol };
            blando = blando || { duro: false, rol };
        }
        else
            blando = blando || { duro: false, rol };
    }
    return blando;
}
/** La oración de inicio del sábado la hace el presidente de la reunión: se elige aparte (no la pone «Rellenar»). */
/** La oración y la presidencia no cuentan como «servicio» (no cansan ni impiden otro puesto). */
export const esOracionCap = (c) => c === "oracion" || c === "presidente_finde";
export const esPresidente = (cual, pu, i) => cual === "finde" && pu === "oracion" && i === 0;
/** Quién puede presidir: el miércoles, solo ancianos; el sábado, ancianos y siervos ministeriales. */
export function puedePresidir(h, dia = "finde", conReglas = true) {
    if (!h || h.sexo !== "H" || h.activo === false || h.situacion)
        return false;
    const r = conReglas ? reglaGrupo(h, "presidente_" + dia) : undefined;
    if (r === false)
        return false;
    if (dia === "entre")
        return h.privilegio === "anciano" || (r === true && ["siervo", "bautizado"].includes(h.privilegio || ""));
    if (r === true && esVaronPublicador(h))
        return true;
    return ["anciano", "siervo"].includes(h.privilegio || "");
}
// Lista de [fecha real, puesto, clave, miércoles, reunión] con todos los servicios guardados.
export function usoServicios(servicios, diaF = 5, diaE = 2, cada = false) {
    const res = [];
    for (const [mier, sv] of Object.entries(servicios || {})) {
        if (!sv || sv.asamblea)
            continue;
        for (const cual of ["entre", "finde"]) {
            const r = reunionServicio(sv, cual);
            const f = cual === "entre" ? masDias(mier, diaE - 2) : diaFinde(mier, diaF);
            for (const pu of PUESTOS_REUNION[cual])
                (r[pu] || []).forEach((n, i) => { if (n)
                    res.push([f, esPresidente(cual, pu, i) ? "presidente_finde" : capacidad(pu, i), clave(n), mier, cual]); });
        }
        for (const pu of PUESTOS_SEMANA) {
            // 1.0.100: el miércoles y el sábado por separado
            if (PUESTOS_DIVIDIBLES.includes(pu) && (cada || Array.isArray((sv.finde || {})[pu]))) {
                (sv[pu] || []).forEach((n, i) => { if (n)
                    res.push([masDias(mier, diaE - 2), capacidad(pu, i), clave(n), mier, "entre"]); });
                ((sv.finde || {})[pu] || []).forEach((n, i) => { if (n)
                    res.push([diaFinde(mier, diaF), capacidad(pu, i), clave(n), mier, "finde"]); });
                continue;
            }
            (sv[pu] || []).forEach((n, i) => { if (n)
                res.push([mier, capacidad(pu, i), clave(n), mier, "semana"]); });
        }
    }
    return res;
}
/**
 * Rellena los huecos vacíos de servicios de las semanas `miercoles`. No toca lo ya puesto.
 * Evita: que choque con su parte en la reunión, dos puestos en la misma reunión (salvo la oración),
 * repetir el mismo puesto seguido, servir las dos reuniones de la misma semana o semanas seguidas,
 * y cargar a uno solo en el mes. La oración de entre semana es la del programa de la reunión.
 */
export function rellenarServicios(miercoles, servicios, semanaDe, hs, cfg = {}, azar = Math.random) {
    const n = cuantos(cfg);
    const diaF = Number(cfg.dia_finde ?? 5), diaE = Number(cfg.dia_reunion ?? 2);
    const cada = cadaReunion(cfg);
    const uso = usoServicios(servicios, diaF, diaE, cada);
    // «Equilibrio» por grupos (ancianos, siervos, los demás): qué parte de cada puesto le toca a cada grupo,
    // para que cada mes haya de todos (más del que está en «Más», pero no solo de ese)
    const grupoDe = new Map(hs.lista.map((h) => [clave(h.nombre), grupoFrec(h)]));
    const partes = {};
    // solo donde se ha ajustado algún grupo (y siempre en La Atalaya); en lo demás manda la rueda entre puestos
    const gruposAjustados = (cap) => cap === "atalaya" || Object.values((cfg.frec_grupos || FREC_DEFECTO)[cap] || {}).some((v) => Number(v) > 0 && Number(v) !== 1);
    const parteDe = (cap) => (partes[cap] ||= gruposAjustados(cap) ? repartoGrupos(hs, cap, cfg) : {});
    let puestos = 0;
    for (const mier of miercoles) {
        const sv = (servicios[mier] ||= {});
        if (sv.asamblea)
            continue;
        sv.finde ||= {};
        const s = semanaDe(mier);
        if (s) { // la oración de entre semana viene del programa
            const ors = [s.oracion_inicial || "", s.oracion_final || ""];
            if (ors.some(Boolean))
                sv.oracion = ors.map((x, i) => x || (sv.oracion || [])[i] || "");
        }
        const tareas = [];
        // primero la lectura de La Atalaya (la pueden hacer menos: ancianos y siervos) y luego lo demás
        // con «Cada reunión, otros hermanos», primero vídeo/sonido (lo pueden hacer pocos) y luego lo demás
        /** @type {import("./turnos-servicios.js").PuestoServicio[]} */
        const ordenT = cada ? ["atalaya", "audio", "plataforma", "micros", "acomodador"] : ["atalaya", ...PUESTOS_SEMANA.filter((x) => x !== "atalaya")];
        for (const pu of ordenT) {
            if (cada && PUESTOS_DIVIDIBLES.includes(pu)) { // 1.0.100: cada reunión, otros hermanos
                if (!sv.sin_entre)
                    tareas.push(["entre", pu, sv, masDias(mier, diaE - 2)]);
                if (!sv.sin_finde)
                    tareas.push(["finde", pu, (sv.finde ||= {}), diaFinde(mier, diaF)]);
            }
            else
                tareas.push(["semana", pu, sv, mier]);
        }
        for (const cual of ["entre", "finde"]) {
            const r = reunionServicio(sv, cual);
            const fecha = cual === "entre" ? masDias(mier, diaE - 2) : diaFinde(mier, diaF);
            if (sv["sin_" + cual])
                continue; // ese día no hay reunión (p. ej., Conmemoración)
            for (const pu of PUESTOS_REUNION[cual])
                tareas.push([cual, pu, r, fecha]);
        }
        for (const [cual, pu, r, fecha] of tareas) {
            if (pu === "atalaya" && sv.sin_atalaya)
                continue; // visita del superintendente: no hay lectura de La Atalaya
            const lista = (r[pu] ||= []);
            while (lista.length < n[pu])
                lista.push("");
            for (let i = 0; i < n[pu]; i++) {
                if ((lista[i] || "").trim())
                    continue;
                if (esPresidente(cual, pu, i))
                    continue; // el presidente del sábado se elige aparte
                const enReunion = (c) => (c === "semana" ? [] : PUESTOS_REUNION[c].filter((x) => x !== "oracion")
                    .flatMap((x) => (reunionServicio(sv, c)[x] || []).filter(Boolean).map(clave)));
                // nadie con dos puestos la misma semana (la oración aparte)
                const yaAqui = new Set(pu === "oracion" ? (r.oracion || []).filter(Boolean).map(clave)
                    : nombresServicio(sv, cual).map(clave));
                let mejor = null, mejorP = null;
                const cap = capacidad(pu, i);
                for (const h of hs.lista) {
                    if (!puedePuesto(h, cap))
                        continue;
                    if (cual === "semana" ? fueraEntre(h, masDias(fecha, -2), masDias(fecha, 4)) : fueraEntre(h, fecha))
                        continue; // estará fuera
                    if (!semanaDisponible(h, fecha))
                        continue; // 1.0.82 solo puede algunas semanas
                    const kk = clave(h.nombre);
                    if (yaAqui.has(kk))
                        continue;
                    let p = 0;
                    const w = frecuencia(h, cap === "oracion" ? "oracion" : cap, cfg); // «Equilibrio»: cuánto debe salir
                    if ((cual !== "finde" || pu === "atalaya") && pu !== "oracion") {
                        const c = choqueConReunion(h.nombre, s, pu);
                        if (c && c.duro)
                            continue;
                        if (c)
                            p -= 30000;
                    }
                    const suyos = uso.filter((u) => u[2] === kk);
                    // el lector de La Atalaya no hace nada más esa semana (ni los que ya sirven, leen)
                    if (pu === "atalaya" && suyos.some((u) => u[3] === mier))
                        continue;
                    if (pu !== "atalaya" && suyos.some((u) => u[3] === mier && u[1] === "atalaya"))
                        continue;
                    // 1.0.100: quien sirve (u ora) en una reunión no repite en la siguiente (salvo que no haya nadie más)
                    if (cada) {
                        const cualR = cual === "semana" ? (pu === "atalaya" ? "finde" : null) : cual;
                        if (cualR && enReunionVecina(suyos, kk, mier, cualR))
                            p -= 5e7;
                    }
                    // la rueda: primero quien hace más tiempo que no hace ESTE puesto (y quien menos lo ha hecho),
                    // sin pasarse de servicios y sin servir semanas seguidas (salvo la lectura de La Atalaya)
                    const otros = suyos.filter((u) => !esOracionCap(u[1]));
                    const mismoAntes = suyos.filter((u) => u[1] === cap && u[0] <= fecha);
                    const ultMismo = mismoAntes.length ? Math.min(...mismoAntes.map((u) => diasEntre(u[0], fecha))) : 9999;
                    const cercaMismo = suyos.filter((u) => u[1] === cap).some((u) => Math.abs(diasEntre(fecha, u[0])) < 21);
                    const vecesMismo = suyos.filter((u) => u[1] === cap && Math.abs(diasEntre(fecha, u[0])) < 240).length;
                    // el turno «justo»: quien, contando cuánto debe salir, va más atrasado (con «Más» cuenta la mitad cada vez)
                    p += Math.min(ultMismo * w, 400) * 1000 - ((vecesMismo + 1) / w) * 4e5 + azar() * 500;
                    // la rueda entre puestos: vídeo/sonido → plataforma → micros → vídeo/sonido…
                    const ultimo = otros.filter((u) => u[0] < fecha).sort((a, b) => (a[0] < b[0] ? 1 : -1))[0];
                    if (ultimo && (SIGUIENTE_PUESTO[ultimo[1]] || []).includes(cap))
                        p += 3.5e5;
                    if (cercaMismo)
                        p -= 1e7; // el mismo puesto, seguido
                    // el grupo que va por detrás de lo que le toca (en las últimas y próximas 5 semanas) pasa delante
                    const reparto = parteDe(cap);
                    if (Object.keys(reparto).length > 1) {
                        const cerca = uso.filter((u) => u[1] === cap && Math.abs(diasEntre(fecha, u[0])) < 35);
                        const g = grupoFrec(h);
                        const hechos = cerca.filter((u) => grupoDe.get(u[2]) === g).length;
                        p += ((reparto[g] || 0) * (cerca.length + 1) - hechos) * 1.2e6;
                    }
                    if (pu !== "oracion") {
                        const mes = fecha.slice(0, 7);
                        const enMes = otros.filter((u) => u[0].slice(0, 7) === mes).length;
                        const en4 = otros.filter((u) => Math.abs(diasEntre(fecha, u[0])) < 28).length;
                        const en90 = otros.filter((u) => Math.abs(diasEntre(fecha, u[0])) < 90).length;
                        // para La Atalaya cuenta sobre todo la rueda (que lea cada vez uno distinto), no los otros servicios
                        p -= ((pu === "atalaya" ? 0.2 : 1) * (2.5e5 * enMes + 2e5 * en4 + 6e4 * en90)) / w;
                        if (pu !== "atalaya" && otros.some((u) => Math.abs(diasEntre(fecha, u[0])) < 7 && u[3] !== mier))
                            p -= 3e5; // semana seguida
                        if (s && nombresSemana(s).some((x) => clave(x) === kk))
                            p -= 3e5; // ya tiene parte esa semana
                    }
                    else {
                        const orMes = suyos.filter((u) => u[1] === "oracion" && u[0].slice(0, 7) === fecha.slice(0, 7)).length;
                        p -= (1e6 * orMes) / w;
                        if (suyos.some((u) => u[3] === mier))
                            p -= 2e5;
                    }
                    if (mejorP === null || p > mejorP) {
                        mejor = h;
                        mejorP = p;
                    }
                }
                if (!mejor)
                    continue;
                lista[i] = mejor.nombre;
                uso.push([fecha, cap, clave(mejor.nombre), mier, cual]);
                puestos += 1;
                if (cual === "entre" && pu === "oracion" && s) {
                    if (i === 0 && !s.oracion_inicial)
                        s.oracion_inicial = mejor.nombre;
                    if (i === 1 && !s.oracion_final)
                        s.oracion_final = mejor.nombre;
                }
            }
        }
    }
    return puestos;
}
// ---------------------------------------------------------------- equilibrio: cuánto sale cada uno
/** Niveles: la mitad, lo normal, el doble, el triple. */
export const NIVELES_FREC = [[0.5, "Menos"], [1, "Normal"], [2, "Más"], [3, "Mucho más"]];
/** Dónde se puede ajustar. */
export const AREAS_FREC = ["atalaya", "acomodador", "micros", "plataforma", "video", "sonido", "oracion", "presidente_entre", "presidente_finde", "reunion"];
/** Lo que viene ajustado de serie: en La Atalaya leen más los siervos que los ancianos. */
export const FREC_DEFECTO = { atalaya: { siervo: 2 } };
export const grupoFrec = (h) => (["anciano", "siervo"].includes(h.privilegio) ? h.privilegio : "otros");
/** Qué parte de un puesto le toca a cada grupo: {anciano: 0.4, siervo: 0.6, …} (solo grupos con alguien que pueda). */
export function repartoGrupos(hs, cap, cfg = {}) {
    const suma = {};
    for (const h of hs.lista) {
        if (h.activo === false || h.situacion || !puedePuesto(h, cap))
            continue;
        const g = grupoFrec(h);
        suma[g] = (suma[g] || 0) + frecuencia(h, cap, cfg);
    }
    const total = Object.values(suma).reduce((a, b) => a + b, 0);
    return total ? Object.fromEntries(Object.entries(suma).map(([g, v]) => [g, v / total])) : {};
}
/** Cuánto debe salir esa persona en ese sitio (1 = lo normal; 2 = el doble…). */
export function frecuencia(h, area, cfg = {}) {
    const g = ((cfg.frec_grupos || FREC_DEFECTO)[area] || {})[grupoFrec(h)];
    const f = h.frec || {};
    const n = (v) => (Number(v) > 0 ? Number(v) : 1);
    return n(g) * n(f.todo) * n(f[area]);
}
/** Después de un puesto, cuál toca (para que cada uno vaya pasando por todos). */
export const SIGUIENTE_PUESTO = { video: ["plataforma"], sonido: ["plataforma"], plataforma: ["micros"], micros: ["video", "sonido"] };
/** Un número al azar repetible (para poder volver a hacer el mejor intento). */
function azarSemilla(a) {
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Lo «mal repartido» que queda: quien sirve mucho, semanas seguidas, el mismo puesto seguido, huecos sin nadie. */
export function notaReparto(miercoles, servicios, cfg = {}, hs = null) {
    const diaF = Number(cfg.dia_finde ?? 5), diaE = Number(cfg.dia_reunion ?? 2);
    const desde = masDias(miercoles[0], -120), hasta = masDias(miercoles.at(-1), 7);
    const uso = usoServicios(servicios, diaF, diaE, cadaReunion(cfg)).filter((u) => !esOracionCap(u[1]) && u[0] >= desde && u[0] <= hasta);
    const porP = {};
    for (const u of uso)
        (porP[u[2]] ||= []).push(u);
    let nota = 0;
    const dentro = new Set(miercoles);
    for (const us of Object.values(porP)) {
        const enRango = us.filter((u) => dentro.has(u[3]));
        // quien debe salir más (o menos) cuenta como si hubiera salido menos (o más)
        const h = hs ? hs.lista.find((x) => clave(x.nombre) === us[0][2]) : null;
        const peso = enRango.reduce((k, u) => k + (h ? 1 / frecuencia(h, u[1], cfg) : 1), 0);
        nota += peso ** 2 * 3;
        const meses = {};
        for (const u of enRango)
            meses[u[0].slice(0, 7)] = (meses[u[0].slice(0, 7)] || 0) + 1;
        for (const v of Object.values(meses))
            nota += v * v * 4;
        const ws = new Set(us.map((u) => u[3]));
        for (const w of ws)
            if (dentro.has(masDias(w, 7)) && ws.has(masDias(w, 7)))
                nota += 25;
        for (const u of enRango)
            if (us.some((x) => x[1] === u[1] && x[3] === masDias(u[3], 7)))
                nota += 60;
        const caps = {};
        for (const u of enRango)
            caps[u[1]] = (caps[u[1]] || 0) + 1;
        for (const v of Object.values(caps))
            nota += v * v * 2; // mejor que vaya pasando por puestos distintos
    }
    return nota;
}
/** Prueba muchos repartos y se queda con el más variado. */
export function rellenarServiciosVariado(miercoles, servicios, semanaDe, hs, cfg = {}, intentos = 12) {
    let mejor = null, mejorNota = Infinity;
    const vacios = (r, pus) => pus.reduce((k, pu) => k + ((r || {})[pu] || []).filter((x) => !(x || "").trim()).length, 0);
    const huecosQuedan = (sv) => miercoles.reduce((n, m) => n + vacios(sv[m], PUESTOS_SEMANA) + vacios((sv[m] || {}).finde, PUESTOS_DIVIDIBLES), 0);
    for (let i = 0; i < intentos; i++) {
        const semilla = 1000 + i * 7919;
        const copia = JSON.parse(JSON.stringify(servicios));
        const cache = {};
        const sd = (m) => (m in cache ? cache[m] : (cache[m] = semanaDe(m) ? JSON.parse(JSON.stringify(semanaDe(m))) : null));
        rellenarServicios(miercoles, copia, sd, hs, cfg, azarSemilla(semilla));
        const nota = notaReparto(miercoles, copia, cfg, hs) + huecosQuedan(copia) * 500;
        if (nota < mejorNota) {
            mejorNota = nota;
            mejor = semilla;
        }
    }
    const r = rellenarServicios(miercoles, servicios, semanaDe, hs, cfg, azarSemilla(mejor ?? 1));
    return r;
}
/** 1.0.77: «Nunca con»: a no quiere que le pongan con b (h.no_con = [nombres]). */
export function nuncaCon(a, b) {
    if (!a || !b)
        return false;
    return (a.no_con || []).some((n) => clave(n) === clave(b.nombre));
}
export function ponerOraciones(s, serv) {
    const ors = ((serv || {}).oracion || []).filter((n) => n && !n.toLowerCase().includes("circuito"));
    ["oracion_inicial", "oracion_final"].forEach((k, i) => { if (ors[i] && !s[k])
        s[k] = ors[i]; });
}
const mesDe = (iso) => iso.slice(0, 7);
function mesAnterior(iso) {
    const { a, m } = partes(iso);
    return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}
/**
 * Pone hermanos en los huecos vacíos de las semanas `indices`. No toca lo ya puesto.
 * Prioridad: 1.º quien lleva más tiempo sin ninguna parte; 2.º quien lleva más sin esa asignación.
 * Se evita (y solo se salta si no queda nadie): dos cosas la misma semana, la semana de antes o después,
 * pasarse en el mes, repetir la misma asignación o la misma pareja.
 */
/** 1.0.82 Nuevo en la congregación o que vuelve: h.nuevo_desde. Lo es hasta que tiene 2 partes de estudiante desde esa fecha (o pasan 6 meses). */
export function esNuevo(h, fecha, suyas) {
    if (!h || !h.nuevo_desde || fecha < h.nuevo_desde || diasEntre(h.nuevo_desde, fecha) > 183)
        return false;
    return (suyas || []).filter(([f, g]) => f >= h.nuevo_desde && f < fecha && (g === "estudiante" || g === "ayudante")).length < 2;
}
export function rellenar(prog, indices, hs, uso, { conAux = true, servicios = {}, roles = null, detalle = null, azar = Math.random, frec = null } = {}) {
    const hechos = [];
    for (const i of indices) {
        const s = prog.semanas[i];
        const fecha = s.fecha;
        const serv = servicios[s.fecha] || {};
        if (s.asamblea || serv.asamblea)
            continue; // semana de asamblea: no hay reunión
        ponerOraciones(s, serv);
        const enSemana = new Set(nombresSemana(s).map(clave));
        for (const [dic, k, rol, sala, comp] of huecos(s, conAux)) {
            if (rol === "oracion")
                continue; // las oraciones se ponen en Servicios
            if ((dic[k] || "").trim())
                continue;
            const g = GRUPO_ROL[rol];
            let sexo = null;
            if (comp) {
                if (!dic[comp])
                    continue;
                sexo = (buscarHermano(hs, dic[comp]) || {}).sexo;
            }
            const estudiante = g === "estudiante" || g === "ayudante";
            const asig = comp ? "ayudante" : claveAsig(dic, rol);
            const companero = comp && dic[comp] ? clave(dic[comp]) : "";
            let mejor = null, mejorP = null;
            for (const h of hs.lista) {
                if (!puede(h, rol, sala || "P"))
                    continue;
                if (fueraReunion(h, fecha))
                    continue; // estará fuera esos días
                if (Object.keys(serv).length && rol !== "oracion" && !permiteServicio(serv, h.nombre, rol, dic))
                    continue;
                if (sexo && h.sexo !== sexo)
                    continue;
                const kk = clave(h.nombre);
                const ocupado = enSemana.has(kk);
                if (ocupado && estudiante)
                    continue;
                const suyas = uso[kk] || [];
                const parecidos = estudiante ? ["estudiante", "ayudante"] : [g];
                const mismo = suyas.filter(([, gg]) => parecidos.includes(gg)).map(([f]) => Math.abs(diasEntre(fecha, f)));
                const dMismo = mismo.length ? Math.min(...mismo) : 400;
                const mes = mesDe(fecha), mesAnt = mesAnterior(fecha);
                const nMes = suyas.filter(([f, gg]) => mesDe(f) === mes && f !== s.fecha && parecidos.includes(gg)).length;
                const nAnt = suyas.filter(([f, gg]) => mesDe(f) === mesAnt && parecidos.includes(gg)).length;
                const antes = suyas.filter(([f]) => f < s.fecha).map(([f]) => diasEntre(f, fecha));
                let dCual = antes.length ? Math.min(...antes) : 400;
                const antesRol = ((roles || {})[kk] || []).filter(([f, rr]) => rr === rol && f < s.fecha).map(([f]) => diasEntre(f, fecha));
                const dRol = antesRol.length ? Math.min(...antesRol) : (roles ? 400 : dMismo);
                const cerca = suyas.filter(([f]) => f > s.fecha).map(([f]) => Math.abs(diasEntre(fecha, f)));
                if (cerca.length && Math.min(...cerca) < 21)
                    dCual = Math.min(dCual, Math.min(...cerca));
                const anciano = h.privilegio === "anciano";
                // un anciano en una demostración se mide solo con sus partes de estudiante (las de anciano las tiene casi cada semana);
                // así entran en el reparto y quedan equilibrados entre ellos
                if (estudiante && anciano)
                    dCual = dMismo;
                const w = frec ? frec(h, rol) : 1; // «Equilibrio»: cuánto debe salir
                // 1.0.82 la lectura de la Biblia y el consejero de la sala auxiliar van por turno: primero quien hace más que no la tiene
                const porTurno = rol === "lectura" || rol === "consejero";
                let p = porTurno ? Math.floor(Math.min(dRol * w, 400) / 7) * 1000 + Math.min(dCual * w, 400) + azar()
                    : Math.floor(Math.min(dCual * w, 400) / 7) * 1000 + Math.min(dRol * w, 400) + azar();
                // 1.0.82 nuevo o que vuelve: pronto una parte sencilla (lectura o demostración), no un discurso
                if (estudiante && esNuevo(h, fecha, suyas))
                    p += asig === "discurso" || rol === "discurso" ? -5e5 : 5e6;
                if (estudiante && !anciano) {
                    if (nMes >= Math.max(1, Math.round(w)))
                        p -= 1e6;
                    if (nAnt >= Math.max(2, Math.round(2 * w)))
                        p -= 1e6;
                }
                else if (!estudiante) {
                    const todoMes = suyas.filter(([f]) => mesDe(f) === mes && f !== s.fecha).length;
                    const limite = Math.max(1, Math.round((anciano ? 4 : 2) * Math.min(w, 1.5)));
                    if (todoMes >= limite)
                        p -= 1e6 * (todoMes - limite + 1);
                }
                if (suyas.some(([f, gg]) => { const d = Math.abs(diasEntre(fecha, f)); return d > 0 && d <= 7 && !(estudiante && anciano && !parecidos.includes(gg)); }))
                    p -= 1e7;
                if (detalle) {
                    const previas = (detalle[kk] || []).filter((x) => x[0] < s.fecha);
                    if (previas.length) {
                        const ultima = previas.reduce((a, b) => (JSON.stringify(b) > JSON.stringify(a) ? b : a));
                        if (ultima[1] === asig)
                            p -= 1e5;
                        // 1.0.82 la misma clase de parte otra vez: cuenta también las dos anteriores
                        const tres = [...previas].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(1, 3);
                        p -= tres.filter((x) => x[1] === asig).length * 4e4;
                        if (companero && ultima[2] === companero)
                            p -= 1e5;
                    }
                    if (companero) {
                        const hacePoco = masDias(fecha, -183);
                        if (previas.some((x) => x[2] === companero && x[0] >= hacePoco))
                            p -= 3000;
                    }
                }
                if (ocupado)
                    p -= 1e8;
                // 1.0.88 la parte es para un perfil (padres, jóvenes, ancianos o siervos…): primero quien lo cumple; los demás solo si no hay nadie
                const perf = dic.perfil && !(comp && dic.perfil === "nombrados") ? dic.perfil : "";
                if (perf && !cumplePerfil(h, perf))
                    p -= 1e9;
                // 1.0.77 parejas: «mejor con» (si puede, va con esa persona) y «nunca con»
                if (companero) {
                    const est = buscarHermano(hs, dic[comp]);
                    if (nuncaCon(est, h) || nuncaCon(h, est))
                        continue;
                    if ((est && est.pareja && clave(est.pareja) === kk) || (h.pareja && clave(h.pareja) === companero))
                        p += 5e7;
                }
                if (mejorP === null || p > mejorP) {
                    mejor = h;
                    mejorP = p;
                }
            }
            if (!mejor)
                continue;
            dic[k] = mejor.nombre;
            const kk = clave(mejor.nombre);
            enSemana.add(kk);
            (uso[kk] ||= []).push([s.fecha, g]);
            if (roles)
                (roles[kk] ||= []).push([s.fecha, rol]);
            if (detalle) {
                (detalle[kk] ||= []).push([s.fecha, asig, companero]);
                if (companero)
                    (detalle[companero] ||= []).push([s.fecha, claveAsig(dic, "demostracion"), kk]);
            }
            hechos.push([s.fecha, rol, sala, mejor.nombre]);
        }
    }
    return hechos;
}
// ---------------------------------------------------------------- avisos de una semana
const AV = {
    es: {
        servicio: "está en vídeo/sonido o plataforma esta semana",
        micros: "está en micrófonos esta semana y en esta parte se usan",
        noQuiere: "de momento no quiere asignaciones",
        fuera: "estará fuera esos días",
        algunas: (l) => `solo puede la ${l.map((x) => x + ".ª").join(" y la ")} semana del mes`,
        sobra: (n, max) => `es lo que suman las partes, y caben ${max} (sin canciones ni palabras de introducción)`,
        noMarcado: (r, aux) => `no tiene marcado «${r}»` + (aux ? " en la sala principal" : ""),
        repite: (r, f, c) => `ya tiene «${r}» el ${f} (${c})`,
        tambien: (r, f, c) => `también tiene «${r}» el ${f} (${c})`,
        parte: (f, c) => `también tiene parte el ${f} (${c})`,
        doble: (n, lista) => `tiene ${n} cosas esta semana: ${lista}`,
        y: " y ", aux: " (sala auxiliar)",
        semAnt: "la semana anterior", semSig: "la semana siguiente",
        semanas: (n, antes) => `${n} semanas ${antes ? "antes" : "después"}`,
        fecha: (d) => `${d.d} de ${MESES[d.m - 1]}`,
    },
    va: {
        servicio: "està en vídeo/so o plataforma esta setmana",
        micros: "està en micròfons esta setmana i en esta part es fan servir",
        noQuiere: "de moment no vol assignacions",
        fuera: "estarà fora eixos dies",
        algunas: (l) => `només pot la ${l.map((x) => x + "a").join(" i la ")} setmana del mes`,
        sobra: (n, max) => `és el que sumen les parts, i caben ${max} (sense càntics ni paraules d'introducció)`,
        noMarcado: (r, aux) => `no té marcat «${r}»` + (aux ? " en la sala principal" : ""),
        repite: (r, f, c) => `ja té «${r}» el ${f} (${c})`,
        tambien: (r, f, c) => `també té «${r}» el ${f} (${c})`,
        parte: (f, c) => `també té part el ${f} (${c})`,
        doble: (n, lista) => `té ${n} coses esta setmana: ${lista}`,
        y: " i ", aux: " (sala auxiliar)",
        semAnt: "la setmana anterior", semSig: "la setmana següent",
        semanas: (n, antes) => `${n} setmanes ${antes ? "abans" : "després"}`,
        fecha: (d) => `${d.d} ${deMes(d.m, "va")}`,
    },
};
/** Minutos de las partes (Tesoros + Maestros + Vida cristiana + Estudio) en una reunión de 1 h 45 min. */
export const MINUTOS_PARTES = 84;
export function avisosSemana(s, uso, hs, { dias = 27, serv = {}, roles = null, idioma = "es" } = {}) {
    const T = AV[idioma] || AV.es;
    const [nada, micros] = limitesServicio(serv);
    const res = [];
    const fecha = s.fecha;
    const estaSemana = new Map();
    const cuando = (f) => {
        const sem = Math.floor(Math.abs(diasEntre(fecha, f)) / 7);
        if (sem === 1)
            return f < fecha ? T.semAnt : T.semSig;
        return T.semanas(sem, f < fecha);
    };
    for (const [dic, k, rol, sala] of huecos(s, true)) {
        const n = (dic[k] || "").trim();
        if (!n)
            continue;
        const kk = clave(n);
        if (!estaSemana.has(kk))
            estaSemana.set(kk, [n, []]);
        estaSemana.get(kk)[1].push([rol, sala]);
        if (rol !== "oracion") {
            if (nada.has(kk))
                res.push(["servicio", n, T.servicio]);
            else if (micros.has(kk) && usaMicros(rol, dic))
                res.push(["servicio", n, T.micros]);
        }
        const h = hs ? buscarHermano(hs, n) : null;
        if (h && fueraReunion(h, s.fecha))
            res.push(["ficha", n, semanaDisponible(h, s.fecha) ? T.fuera : T.algunas(h.semanas_mes)]);
        if (h && !puede(h, rol, sala || "P")) {
            if (h.activo === false)
                res.push(["ficha", n, T.noQuiere]);
            else
                res.push(["ficha", n, T.noMarcado(rolTxt(rol, idioma), sala === "P" && h.solo_auxiliar)]);
        }
        let avisado = false;
        if (roles && rol !== "oracion") {
            const otras = ((roles[kk] || []).filter(([f]) => f !== s.fecha)).map(([f, r]) => [Math.abs(diasEntre(fecha, f)), f, r]);
            const misma = otras.filter((x) => x[2] === rol && x[0] <= dias).sort((a, b) => a[0] - b[0]);
            if (misma.length) {
                res.push(["repite", n, T.repite(rolTxt(rol, idioma), T.fecha(partes(misma[0][1])), cuando(misma[0][1]))]);
                avisado = true;
            }
            else {
                const junto = otras.filter((x) => x[0] <= 7 && x[2] !== "oracion").sort((a, b) => a[0] - b[0]);
                if (junto.length) {
                    res.push(["seguido", n, T.tambien(rolTxt(junto[0][2], idioma), T.fecha(partes(junto[0][1])), cuando(junto[0][1]))]);
                    avisado = true;
                }
            }
        }
        if (avisado || !["estudiante", "ayudante"].includes(GRUPO_ROL[rol]))
            continue;
        const cerca = (uso[kk] || []).filter(([f, g]) => ["estudiante", "ayudante"].includes(g) && f !== s.fecha)
            .map(([f]) => [Math.abs(diasEntre(fecha, f)), f]).sort((a, b) => a[0] - b[0]);
        if (cerca.length && cerca[0][0] <= dias)
            res.push(["seguido", n, T.parte(T.fecha(partes(cerca[0][1])), cuando(cerca[0][1]))]);
    }
    // 1.0.82 las partes no caben en el tiempo de la reunión
    const mins = (l) => (l || []).reduce((a, x) => a + (Number(x && x.min) || 0), 0);
    const total = mins(s.tesoros) + mins(s.maestros) + mins(s.vida) + (Number(s.estudio && s.estudio.min) || 0);
    if (s.tesoros && s.tesoros.length && total > MINUTOS_PARTES)
        res.push(["tiempo", `${total} min`, T.sobra(total, MINUTOS_PARTES)]);
    for (const [n, rs] of estaSemana.values()) {
        if (rs.length > 1) {
            const nombres = rs.map(([r, sala]) => rolTxt(r, idioma) + (sala === "A" ? T.aux : ""));
            res.push(["doble", n, T.doble(rs.length, nombres.slice(0, -1).join(", ") + T.y + nombres.at(-1))]);
        }
    }
    const orden = { tiempo: 0, doble: 0, servicio: 1, ficha: 2, repite: 3, seguido: 4 };
    const vistos = new Set();
    return res.filter((x) => { const k = x.join("|"); if (vistos.has(k))
        return false; vistos.add(k); return true; })
        .sort((a, b) => orden[a[0]] - orden[b[0]]);
}
// estado de un hermano respecto a una semana (para los símbolos al elegir)
export function estadoPersona(nombre, s, roles, serv = {}, { dic = null, k = null } = {}) {
    const kk = clave(nombre);
    const aqui = huecos(s, true).filter(([d, kx]) => clave(d[kx] || "") === kk && !(d === dic && kx === k)).map((x) => x[2]);
    const enServ = Object.keys(COLUMNAS_SERVICIO).filter((c) => (serv[c] || []).some((n) => clave(n) === kk));
    const todas = (roles[kk] || []).filter(([f]) => f !== s.fecha);
    const antes = todas.filter(([f]) => f < s.fecha);
    const despues = todas.filter(([f]) => f > s.fecha);
    const bloquea = enServ.some((c) => BLOQUEAN.includes(c));
    const cerca = todas.some(([f]) => Math.abs(diasEntre(s.fecha, f)) <= 14);
    const estado = aqui.length || bloquea ? "ocupado" : cerca ? "cerca" : "libre";
    const hace365 = masDias(s.fecha, -365);
    return { estado, aqui, enServ, ultima: antes.at(-1) || null, proxima: despues[0] || null,
        n12: antes.filter(([f]) => f >= hace365).length };
}

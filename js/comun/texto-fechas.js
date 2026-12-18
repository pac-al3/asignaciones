// ---------------------------------------------------------------- textos base
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
    "octubre", "noviembre", "diciembre"];
export const MESES_VA = ["gener", "febrer", "març", "abril", "maig", "juny", "juliol", "agost", "setembre", "octubre",
    "novembre", "desembre"];
export const MESES_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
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
export function fechaValida(a, m, d) {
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

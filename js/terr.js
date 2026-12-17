// Territorios: la lógica (sin pantalla). Quién tiene cada territorio, el registro S-13, los nombres de los mapas
// y leer el S-13 en Word (.docx) que ya se llevaba a mano.
//
// Datos (S.datos.territorios):
//   lista:     [{ numero: 30, nombre: "", notas: "", ultima: "AAAA-MM-DD", recorte: {x,y,w,h} (0-1), oculto: true,
//                 zona: [[lat,lng]…], punto: [lat,lng] }]      (oculto: no sale en la lista, sí en el S-13)
//   registros: [{ id, numero, hermano, asignado: "AAAA-MM-DD", completado: "AAAA-MM-DD" | "" }]
//   mapas:     { "28,29,30-1.png": [28, 29, 30] }   (las imágenes, en el dispositivo: js/mapas.js). La posición es el
//              hueco de la imagen (1.º, 2.º, 3.º); un 0 es un hueco que ya no es de ningún territorio.
export const vacio = () => ({ lista: [], registros: [], mapas: {}, etiquetas: [] });
// ---------------------------------------------------------------- etiquetas («Cerca del centro», «Cerca del Salón del Reino»…)
export const ETIQUETAS_EJEMPLO = ["Cerca de la Rambleta", "Cerca de Tráfico", "Cerca del centro", "Cerca del Salón del Reino", "Ciudad Bella"];
/** Todas las etiquetas: las creadas y las que ya lleva algún territorio. */
export function etiquetas(T) {
    const l = [...(T.etiquetas || [])];
    for (const x of T.lista)
        for (const e of x.etiquetas || [])
            if (!l.includes(e))
                l.push(e);
    return l;
}
export function crearEtiqueta(T, nombre) {
    const n = String(nombre || "").trim().replace(/\s+/g, " ");
    if (!n)
        return "";
    const ya = etiquetas(T).find((e) => e.toLowerCase() === n.toLowerCase());
    if (ya)
        return ya;
    (T.etiquetas ||= []).push(n);
    return n;
}
export function ponerEtiqueta(T, numero, nombre, si = true) {
    const x = territorio(T, numero), n = crearEtiqueta(T, nombre);
    const l = new Set(x.etiquetas || []);
    if (si)
        l.add(n);
    else
        l.delete(n);
    x.etiquetas = [...l];
    if (!x.etiquetas.length)
        delete x.etiquetas;
}
export function renombrarEtiqueta(T, vieja, nueva) {
    nueva = String(nueva || "").trim();
    if (!nueva)
        return;
    T.etiquetas = [...new Set((T.etiquetas || []).map((e) => (e === vieja ? nueva : e)))];
    for (const x of T.lista)
        if (x.etiquetas)
            x.etiquetas = [...new Set(x.etiquetas.map((e) => (e === vieja ? nueva : e)))];
}
export function borrarEtiqueta(T, nombre) {
    T.etiquetas = (T.etiquetas || []).filter((e) => e !== nombre);
    for (const x of T.lista)
        if (x.etiquetas) {
            x.etiquetas = x.etiquetas.filter((e) => e !== nombre);
            if (!x.etiquetas.length)
                delete x.etiquetas;
        }
}
// ---------------------------------------------------------------- cómo es cada territorio: tamaño y distancia
// Las pone la app (no hay etiquetas libres): el tamaño, por la zona dibujada; la distancia, desde el Salón del Reino
// (o desde el centro de todos). Si no se puede calcular, se elige en su ficha entre las mismas opciones.
//   x.tam: "p" | "m" | "g" (elegido a mano)   x.dist: "c" | "n" | "l" (elegido a mano)
export const TAMANOS = { p: "Pequeño", m: "Mediano", g: "Grande" };
export const DISTANCIAS = { c: "Cerca", n: "Normal", l: "Lejos" };
/** Superficie de una zona dibujada, en m² (aproximada; vale para comparar). */
export function areaZona(zona) {
    if (!zona || zona.length < 3)
        return 0;
    const [la0] = centroDe(zona);
    const kx = 111320 * Math.cos((la0 * Math.PI) / 180), ky = 110540;
    let s = 0;
    for (let i = 0; i < zona.length; i++) {
        const [a1, b1] = zona[i], [a2, b2] = zona[(i + 1) % zona.length];
        s += b1 * kx * (a2 * ky) - b2 * kx * (a1 * ky);
    }
    return Math.abs(s) / 2;
}
/** Distancia en km entre dos puntos [lat, lng]. */
export function km(a, b) {
    const r = (g) => (g * Math.PI) / 180, R = 6371;
    const dLa = r(b[0] - a[0]), dLn = r(b[1] - a[1]);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}
const puntoDe = (x) => x.punto || centroDe(x.zona);
/** En tres grupos iguales (el tercio de abajo, el del medio y el de arriba). */
function tercios(valores) {
    const v = [...valores].sort((a, b) => a - b);
    if (v.length < 3)
        return null;
    return [v[Math.floor(v.length / 3)], v[Math.floor((2 * v.length) / 3)]];
}
/** Cómo es cada territorio: Map(numero → {tam, dist, tamAuto, distAuto, area, km}). «salon» = [lat, lng] o null. */
export function caracteristicas(T, salon = null) {
    const lista = T.lista;
    const areas = lista.map((x) => areaZona(x.zona)).filter((a) => a > 0);
    const ta = tercios(areas);
    const pts = lista.map(puntoDe).filter(Boolean);
    const origen = salon || (pts.length ? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length] : null);
    const dists = origen ? lista.map((x) => (puntoDe(x) ? km(origen, puntoDe(x)) : null)).filter((d) => d != null) : [];
    const td = tercios(dists);
    const r = new Map();
    for (const x of lista) {
        const area = areaZona(x.zona), p = puntoDe(x), d = origen && p ? km(origen, p) : null;
        const tamAuto = ta && area > 0 ? (area <= ta[0] ? "p" : area >= ta[1] ? "g" : "m") : null;
        const distAuto = td && d != null ? (d <= td[0] ? "c" : d >= td[1] ? "l" : "n") : null;
        r.set(x.numero, { tam: x.tam || tamAuto, dist: x.dist || distAuto, tamAuto, distAuto, area, km: d });
    }
    return r;
}
const PESO = { p: 0, m: 0.5, g: 1, c: 0, n: 0.5, l: 1 };
/** Los libres que mejor van para la visita del superintendente (para él y su esposa): los que menos se hacen,
 *  lejos y grandes. Devuelve los números, del mejor al peor. */
export function paraLaVisita(T, hoy, carac, cuantos = 2) {
    const hace2 = new Date(Date.parse(hoy) - 730 * 86400000).toISOString().slice(0, 10);
    return T.lista.filter((x) => !x.oculto).map((x) => ({ x, e: estado(T, x.numero, hoy) })).filter((o) => o.e.libre)
        .map(({ x, e }) => {
        const c = carac.get(x.numero) || {};
        const veces = registrosDe(T, x.numero).filter((r) => r.asignado >= hace2).length;
        const sin = e.sinTrabajar == null ? 1000 : Math.min(e.sinTrabajar, 1000);
        return { n: x.numero, p: sin / 365 + (PESO[c.tam] ?? 0.5) + (PESO[c.dist] ?? 0.5) - 0.2 * veces };
    })
        .sort((a, b) => b.p - a.p || a.n - b.n).slice(0, cuantos).map((o) => o.n);
}
/** Los registros apartados para una visita del superintendente (por el id del evento). */
export const reservasVisita = (T, id) => T.registros.filter((r) => r.visita === id);
// ---------------------------------------------------------------- fechas
const dos = (n) => String(n).padStart(2, "0");
/** «03-08-26», «1/11/26», «03-08-2026» o «2026-08-03» → «2026-08-03» (o "" si no es una fecha). */
export function fechaDeTxt(txt) {
    const s = String(txt || "").trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m)
        return valida(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2}|\d{4})$/);
    if (!m)
        return "";
    const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return valida(a, +m[2], +m[1]);
}
function valida(a, m, d) {
    const f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? `${a}-${dos(m)}-${dos(d)}` : "";
}
/** «2026-08-03» → «03-08-26» (como en el S-13). */
export const fechaS13 = (iso) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(2, 4)}` : "");
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** Año de servicio (septiembre a agosto): el del 3 de agosto de 2026 es el 2025 (2025-2026). */
export const anioServicio = (iso) => (Number(iso.slice(5, 7)) >= 9 ? Number(iso.slice(0, 4)) : Number(iso.slice(0, 4)) - 1);
export const textoAnio = (a) => `${a}-${a + 1}`;
export const numTxt = (n) => dos(n);
// ---------------------------------------------------------------- territorios y registros
const nuevoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export function territorio(T, numero) {
    numero = Number(numero);
    let x = T.lista.find((y) => y.numero === numero);
    if (!x) {
        x = { numero, nombre: "", notas: "", ultima: "" };
        T.lista.push(x);
        T.lista.sort((a, b) => a.numero - b.numero);
    }
    return x;
}
export const registrosDe = (T, numero) => T.registros.filter((r) => r.numero === Number(numero)).sort((a, b) => (a.asignado < b.asignado ? -1 : a.asignado > b.asignado ? 1 : 0));
/** El registro abierto (sin devolver) de un territorio, o null. */
export const abierto = (T, numero) => registrosDe(T, numero).filter((r) => !r.completado).pop() || null;
/** La última vez que se completó (por los registros o por lo apuntado a mano). */
export function ultimaVez(T, numero) {
    const fs = registrosDe(T, numero).map((r) => r.completado).filter(Boolean);
    const x = T.lista.find((y) => y.numero === Number(numero));
    if (x && x.ultima)
        fs.push(x.ultima);
    return fs.sort().pop() || "";
}
/** Dejado a otra congregación («Congregación …»): no cuenta como «lleva mucho tiempo». */
export const esPrestado = (n) => /^\s*(congregaci[oó]n|congregaci[oó])\b/i.test(String(n || ""));
/** Cómo está cada territorio: libre o con quién, desde cuándo y si lleva demasiado tiempo. */
export function estado(T, numero, hoy, meses = 4) {
    const r = abierto(T, numero);
    const ultima = ultimaVez(T, numero);
    if (r) {
        const d = dias(r.asignado, hoy);
        const prestado = esPrestado(r.hermano);
        return { libre: false, registro: r, hermano: r.hermano, desde: r.asignado, dias: d, prestado, tarde: !prestado && meses > 0 && d > meses * 30.5, ultima };
    }
    return { libre: true, registro: null, ultima, sinTrabajar: ultima ? dias(ultima, hoy) : null };
}
export function entregar(T, numero, hermano, fecha) {
    territorio(T, numero);
    const r = { id: nuevoId(), numero: Number(numero), hermano: String(hermano || "").trim(), asignado: fecha, completado: "" };
    T.registros.push(r);
    return r;
}
export function devolver(T, numero, fecha) {
    const r = abierto(T, numero);
    if (r)
        r.completado = fecha < r.asignado ? r.asignado : fecha;
    return r;
}
/** Renovado: se cierra lo que tenía y se le vuelve a apuntar a la misma persona ese día (así sale en el S-13). */
export function renovar(T, numero, fecha) {
    const r = abierto(T, numero);
    if (!r)
        return null;
    devolver(T, numero, fecha);
    return entregar(T, numero, r.hermano, fecha < r.asignado ? r.asignado : fecha);
}
const PALABRAS = {
    es: { entregado: "Entregado", devuelto: "Devuelto", renovado: "Renovado" },
    va: { entregado: "Lliurat", devuelto: "Tornat", renovado: "Renovat" },
};
/** El aviso para el grupo de territorios de WhatsApp: nombre, número, fecha (como en el S-13) y qué ha pasado.
 *  «Juliana Laserna\n81\n03-12-26\nEntregado» */
export function avisoGrupo(hermano, numero, fecha, que, idioma = "es") {
    const p = (PALABRAS[idioma] || PALABRAS.es)[que] || que;
    return [String(hermano || "").trim(), numTxt(numero), fechaS13(fecha), p].filter(Boolean).join("\n");
}
/** Los libres primero, empezando por el que lleva más tiempo sin trabajarse (los nunca trabajados, antes). */
export function sugeridos(T, hoy) {
    return T.lista.filter((x) => !x.oculto).map((x) => ({ x, e: estado(T, x.numero, hoy) })).filter((o) => o.e.libre)
        .sort((a, b) => (a.e.ultima || "") < (b.e.ultima || "") ? -1 : (a.e.ultima || "") > (b.e.ultima || "") ? 1 : a.x.numero - b.x.numero)
        .map((o) => o.x.numero);
}
// ---------------------------------------------------------------- S-13
/** Las filas del S-13 de un año de servicio: cada territorio con sus asignaciones de ese año (4 por fila; si hay más,
 *  sigue en otra fila con el mismo número). Entra también la que venía abierta del año anterior. */
export function filasS13(T, anio) {
    const ini = `${anio}-09-01`, fin = `${anio + 1}-08-31`;
    const filas = [];
    for (const x of [...T.lista].sort((a, b) => a.numero - b.numero)) {
        const regs = registrosDe(T, x.numero).filter((r) => (r.asignado >= ini && r.asignado <= fin) || (r.asignado < ini && (!r.completado || r.completado >= ini)));
        // «Última fecha en que se completó»: la última vez que se terminó (hasta el final de ese año de servicio),
        // también si fue una de las entregas de la hoja (1.0.70: antes solo contaba lo de antes y salía en blanco)
        const fechas = registrosDe(T, x.numero).filter((r) => r.completado && r.completado <= fin).map((r) => r.completado);
        if (x.ultima && x.ultima <= fin)
            fechas.push(x.ultima);
        const ultima = fechas.sort().pop() || "";
        if (!regs.length) {
            filas.push({ numero: x.numero, ultima, asigs: [] });
            continue;
        }
        for (let i = 0; i < regs.length; i += 4)
            filas.push({ numero: x.numero, ultima: i ? "" : ultima, asigs: regs.slice(i, i + 4) });
    }
    return filas;
}
// ---------------------------------------------------------------- mapas: qué territorios hay en cada imagen
/** «28,29,30-1.png» → [28,29,30] · «79-81-1.png» → [79,80,81] · «111-113 1-1.png» → [111,112,113] · «1,2,3.png» → [1,2,3]. */
export function numerosDeArchivo(nombre) {
    let s = String(nombre || "").split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/i, "").trim();
    s = s.replace(/^(territorios?|terr\.?|t)\s*/i, "");
    s = s.replace(/\s*\(\d+\)$/, ""); // «… (1)» de las copias
    s = s.replace(/\s+\d+\s*-\s*\d+$/, ""); // « 1-1» (página)
    let nums = s.split(/[^0-9]+/).filter(Boolean).map(Number);
    const seps = s.match(/[^0-9]+/g) || [];
    // el último «-1» es la página si es más pequeño que el número de antes
    if (nums.length >= 2 && /-\s*$/.test(seps[seps.length - 1] || "") && nums[nums.length - 1] < nums[nums.length - 2]) {
        nums = nums.slice(0, -1);
        seps.pop();
    }
    if (nums.length === 2 && /^\s*-\s*$/.test(seps[0] || "") && nums[1] > nums[0] && nums[1] - nums[0] < 10) {
        const r = [];
        for (let n = nums[0]; n <= nums[1]; n++)
            r.push(n);
        return r;
    }
    return [...new Set(nums)].filter((n) => n > 0 && n < 10000);
}
/** El hueco (0, 1, 2…) que ocupa un territorio en su imagen. */
export function huecoDe(T, numero) {
    const a = mapaDe(T, numero);
    return a ? T.mapas[a].indexOf(Number(numero)) : -1;
}
/** Pone una imagen solo para un territorio (lo quita de la que tuviera, dejando su hueco vacío). */
export function ponerMapaPropio(T, numero, archivo) {
    numero = Number(numero);
    for (const [k, ns] of Object.entries(T.mapas))
        if (ns.includes(numero))
            T.mapas[k] = ns.map((n) => (n === numero ? 0 : n));
    T.mapas[archivo] = [numero];
    delete territorio(T, numero).recorte;
}
// ---------------------------------------------------------------- cambiar números
const usado = (T, n) => T.lista.some((x) => x.numero === n);
/** Cambia el número de un territorio (con su historial y su mapa). No deja pisar otro que ya exista. */
export function cambiarNumero(T, de, a) {
    de = Number(de);
    a = Number(a);
    if (!a || a < 1 || de === a)
        return false;
    if (usado(T, a))
        return false;
    renumerar(T, (n) => (n === de ? a : n));
    return true;
}
/** Quita un territorio (con su historial) y corre los siguientes un número hacia abajo: el 31 pasa a ser el 30… */
export function quitarYCorrer(T, numero) {
    numero = Number(numero);
    T.lista = T.lista.filter((x) => x.numero !== numero);
    T.registros = T.registros.filter((r) => r.numero !== numero);
    for (const [k, ns] of Object.entries(T.mapas))
        T.mapas[k] = ns.map((n) => (n === numero ? 0 : n));
    renumerar(T, (n) => (n > numero ? n - 1 : n));
}
/** Hace hueco en un número: ese y los siguientes suben uno (para meter uno nuevo en medio). */
export function hacerHueco(T, numero) {
    numero = Number(numero);
    renumerar(T, (n) => (n >= numero ? n + 1 : n));
    territorio(T, numero);
}
function renumerar(T, f) {
    for (const x of T.lista)
        x.numero = f(x.numero);
    for (const r of T.registros)
        r.numero = f(r.numero);
    for (const [k, ns] of Object.entries(T.mapas))
        T.mapas[k] = ns.map((n) => (n ? f(n) : 0));
    T.lista.sort((a, b) => a.numero - b.numero);
}
export const siguienteNumero = (T) => T.lista.reduce((m, x) => Math.max(m, x.numero), 0) + 1;
/** Enlace de Google Maps a un punto. */
export const enlaceMaps = (p) => (p ? `https://www.google.com/maps/search/?api=1&query=${p[0].toFixed(6)},${p[1].toFixed(6)}` : "");
/** El punto que se pone por defecto: el centro de la zona dibujada. */
export function centroDe(zona) {
    if (!zona || !zona.length)
        return null;
    const s = zona.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]);
    return [s[0] / zona.length, s[1] / zona.length];
}
/** «39.4699, -0.3763», un enlace de Google Maps con @lat,lng o ?q=lat,lng → [lat, lng] (o null). */
export function puntoDeTexto(txt) {
    const s = String(txt || "");
    const m = s.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/)
        || s.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/) || s.match(/geo:(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
    if (!m)
        return null;
    const p = [Number(m[1]), Number(m[2])];
    return Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 ? p : null;
}
/** El archivo de mapa en el que sale un territorio (o ""). */
export function mapaDe(T, numero) {
    numero = Number(numero);
    const e = Object.entries(T.mapas || {}).find(([, ns]) => ns.includes(numero));
    return e ? e[0] : "";
}
// ---------------------------------------------------------------- leer un .zip (el .docx es un zip; Drive baja las carpetas en .zip)
async function inflar(u8) {
    const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
}
/** Los archivos de un .zip: [{nombre, bytes()}] (se descomprimen al pedirlos). */
export function leerZip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let fin = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--)
        if (dv.getUint32(i, true) === 0x06054b50) {
            fin = i;
            break;
        }
    if (fin < 0)
        throw new Error("no es un archivo .zip");
    const total = dv.getUint16(fin + 10, true);
    let p = dv.getUint32(fin + 16, true);
    const dec = new TextDecoder();
    const out = [];
    for (let k = 0; k < total; k++) {
        if (dv.getUint32(p, true) !== 0x02014b50)
            break;
        const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true);
        const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true);
        const local = dv.getUint32(p + 42, true);
        const nombre = dec.decode(u8.subarray(p + 46, p + 46 + ln));
        p += 46 + ln + le + lc;
        if (nombre.endsWith("/"))
            continue;
        out.push({ nombre, async bytes() {
                const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
                const datos = u8.subarray(inicio, inicio + tam);
                if (metodo === 0)
                    return datos.slice();
                if (metodo === 8)
                    return inflar(datos);
                throw new Error("compresión no admitida");
            } });
    }
    return out;
}
// ---------------------------------------------------------------- leer el S-13 en Word
const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const textoCelda = (c) => (c.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, "")).join("")
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => ENT[m]).replace(/\s+/g, " ").trim();
/** Las tablas de un document.xml de Word: [[ [celda, …], … ]]. */
export function tablasDeWord(xml) {
    return (xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []).map((tb) => (tb.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((tr) => (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map(textoCelda)));
}
/** Del S-13 (document.xml): año, territorios y asignaciones. Cada territorio son dos filas: arriba número, última fecha
 *  y los nombres; abajo, por cada nombre, la fecha en que se asignó y la fecha en que se completó. */
export function leerS13Xml(xml) {
    const lista = [], registros = [];
    let anio = null;
    for (const filas of tablasDeWord(xml)) {
        for (const f of filas)
            for (const c of f) {
                const m = c.match(/^(\d{4})\s*[-/]\s*\d{2,4}$/);
                if (m && !anio)
                    anio = Number(m[1]);
            }
        for (let i = 0; i < filas.length; i++) {
            const arr = filas[i];
            if (!arr.length || !/^\d{1,4}$/.test(arr[0]) || i + 1 >= filas.length)
                continue;
            const abajo = filas[i + 1];
            const numero = Number(arr[0]);
            const desplaz = abajo.length - (arr.length - 2) * 2; // celdas de la izquierda que siguen (núm. y última fecha)
            let x = lista.find((y) => y.numero === numero);
            if (!x) {
                x = { numero, nombre: "", notas: "", ultima: "" };
                lista.push(x);
            }
            const u = fechaDeTxt(arr[1]);
            if (u && u > (x.ultima || ""))
                x.ultima = u;
            arr.slice(2).forEach((nombre, k) => {
                const asignado = fechaDeTxt(abajo[desplaz + 2 * k] || ""), completado = fechaDeTxt(abajo[desplaz + 2 * k + 1] || "");
                if (!nombre && !asignado)
                    return;
                registros.push({ id: nuevoId(), numero, hermano: nombre, asignado: asignado || completado || "", completado: completado && completado >= asignado ? completado : "" });
            });
            i++;
        }
    }
    if (!anio) {
        const m = xml.replace(/<[^>]+>/g, "").match(/servicio:?\s*(\d{4})\s*[-/]\s*\d{2,4}/i);
        if (m)
            anio = Number(m[1]);
    }
    lista.sort((a, b) => a.numero - b.numero);
    return { anio, lista, registros };
}
export async function leerS13Docx(u8) {
    const doc = leerZip(u8).find((f) => f.nombre === "word/document.xml");
    if (!doc)
        throw new Error("no es un documento de Word (.docx)");
    return leerS13Xml(new TextDecoder().decode(await doc.bytes()));
}
/** Junta lo leído del S-13 con lo que ya hay (sin repetir asignaciones). */
export function juntarS13(T, leido) {
    for (const y of leido.lista) {
        const x = territorio(T, y.numero);
        if (y.ultima && y.ultima > (x.ultima || ""))
            x.ultima = y.ultima;
    }
    let nuevos = 0;
    const k = (r) => `${r.numero}|${r.asignado}|${(r.hermano || "").toLowerCase().replace(/\s+/g, " ").trim()}`;
    const hay = new Map(T.registros.map((r) => [k(r), r]));
    for (const r of leido.registros) {
        const ya = hay.get(k(r));
        if (ya) {
            if (!ya.completado && r.completado)
                ya.completado = r.completado;
            continue;
        }
        T.registros.push(r);
        hay.set(k(r), r);
        nuevos++;
    }
    return nuevos;
}
// ---------------------------------------------------------------- importar una lista de territorios (CSV / DSV)
// Sirve para la hoja de cálculo exportada de Excel, Google Sheets, Hourglass…: separada por «;», «,», tabulador o «|».
// Columnas que entiende (por su título, en castellano, valenciano o inglés): número, nombre/zona, notas, etiquetas,
// oculto, coordenadas (o latitud y longitud), última vez completado y, si trae historial, hermano, asignado y completado.
// Sin títulos: 1.ª columna el número, 2.ª el nombre y 3.ª las notas.
/** Los bytes de un .csv → texto (UTF-8 o, si no lo es, el de Excel en Windows). */
export function textoDeBytes(u8) {
    let t;
    try {
        t = new TextDecoder("utf-8", { fatal: true }).decode(u8);
    }
    catch {
        t = new TextDecoder("windows-1252").decode(u8);
    }
    return t.replace(/^﻿/, "");
}
/** El separador más probable mirando las primeras líneas (fuera de comillas). */
function separadorDe(texto) {
    const lineas = texto.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
    let mejor = ",", puntos = -1;
    for (const s of [";", ",", "\t", "|"]) {
        const cuentas = lineas.map((l) => l.replace(/"[^"]*"/g, "").split(s).length - 1);
        const p = cuentas.filter((c) => c > 0).length * 100 + Math.min(...cuentas.concat(99));
        if (cuentas.some((c) => c > 0) && p > puntos) {
            puntos = p;
            mejor = s;
        }
    }
    return mejor;
}
/** Texto separado → filas de celdas (con comillas "…" y "" dentro, como Excel). */
export function filasDsv(texto, sep = separadorDe(texto)) {
    const filas = [];
    let fila = [], celda = "", comillas = false;
    for (let i = 0; i < texto.length; i++) {
        const c = texto[i];
        if (comillas) {
            if (c === '"') {
                if (texto[i + 1] === '"') {
                    celda += '"';
                    i++;
                }
                else
                    comillas = false;
            }
            else
                celda += c;
        }
        else if (c === '"' && !celda.trim()) {
            comillas = true;
            celda = "";
        }
        else if (c === sep) {
            fila.push(celda.trim());
            celda = "";
        }
        else if (c === "\n" || c === "\r") {
            if (c === "\r" && texto[i + 1] === "\n")
                i++;
            fila.push(celda.trim());
            celda = "";
            if (fila.some((x) => x))
                filas.push(fila);
            fila = [];
        }
        else
            celda += c;
    }
    fila.push(celda.trim());
    if (fila.some((x) => x))
        filas.push(fila);
    return filas;
}
const norma = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/º|ª/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const COLUMNAS = {
    numero: ["numero", "num", "n", "no", "nr", "numero de territorio", "num territorio", "n territorio", "territorio", "territori", "numero territorio", "terr", "number", "territory", "territory number", "territory no", "card", "card number"],
    nombre: ["nombre", "nom", "zona", "barrio", "barri", "localidad", "localitat", "descripcion", "descripcio", "nombre o zona", "calle", "calles", "direccion", "name", "description", "locality", "area", "address"],
    notas: ["notas", "nota", "notes", "observaciones", "observacions", "comentarios", "comments"],
    etiquetas: ["etiquetas", "etiqueta", "etiquetes", "tipo", "tipus", "grupo", "grup", "categoria", "tags", "tag", "type", "category", "group"],
    oculto: ["oculto", "oculta", "ocultar", "amagat", "hidden", "otra congregacion"],
    punto: ["coordenadas", "coordenades", "coordenada", "ubicacion", "ubicacio", "google maps", "maps", "enlace", "enllac", "link", "gps", "coordinates", "location", "url"],
    lat: ["lat", "latitud", "latitude"],
    lng: ["lng", "lon", "long", "longitud", "longitude"],
    ultima: ["ultima", "ultima vez", "ultima fecha", "ultima vegada", "ultima vez completado", "fecha ultima vez", "completado por ultima vez", "last completed", "last worked", "last", "date last worked"],
    hermano: ["hermano", "hermana", "germa", "publicador", "asignado a", "persona", "quien", "publisher", "assigned to", "name of publisher"],
    asignado: ["asignado", "fecha asignado", "fecha de asignacion", "fecha asignacion", "se asigno", "entregado", "fecha de entrega", "fecha entrega", "assignat", "date assigned", "assigned", "checked out", "check out"],
    completado: ["completado", "fecha completado", "se completo", "devuelto", "fecha de devolucion", "fecha devolucion", "completat", "tornat", "date completed", "completed", "checked in", "check in", "returned"],
};
/** Qué es cada columna por su título (o null si no se reconoce). */
function tipoColumna(titulo) {
    const n = norma(titulo);
    if (!n)
        return null;
    // la zona dibujada (Hourglass la exporta como «Boundary»)
    if (/boundar|limite|contorno|poligono|polygon|perimetr|zona dibujada|area dibujada|kml|geometr/.test(n))
        return "zona";
    for (const [k, l] of Object.entries(COLUMNAS))
        if (l.includes(n))
            return k;
    if (/\b(ultima|last)\b/.test(n))
        return "ultima";
    if (/\b(lat|latitud|latitude)\b/.test(n))
        return "lat";
    if (/\b(lng|lon|longitud|longitude)\b/.test(n))
        return "lng";
    if (/coorden|maps|ubicaci/.test(n))
        return "punto";
    if (/complet|devuel|tornat|checked in/.test(n))
        return "completado";
    if (/asign|entreg|checked out/.test(n))
        return "asignado";
    if (/\b(numero|num|number)\b/.test(n))
        return "numero";
    if (/\b(nombre|zona|descrip|name)\b/.test(n))
        return "nombre";
    if (/\b(nota|observ|coment|note)/.test(n))
        return "notas";
    if (/\b(hermano|publicador|publisher)\b/.test(n))
        return "hermano";
    return null;
}
const siNo = (s) => /^(s|si|sí|x|1|true|yes|y|oculto|oculta|amagat)$/i.test(String(s || "").trim());
/** Fecha de una celda: la del S-13, y también «2026-08-03 10:00» o «2026-08-03T10:00:00». */
const fechaCelda = (s) => fechaDeTxt(String(s || "").trim().split(/[ T]/)[0]);
/** Del texto de un CSV: territorios (y su historial, si lo trae). */
export function leerCsvTerritorios(texto) {
    const filas = filasDsv(String(texto || ""));
    const lista = [], registros = [];
    let col = null, desde = 0, sinNumero = 0;
    for (let i = 0; i < Math.min(filas.length, 6); i++) {
        const tipos = filas[i].map(tipoColumna);
        if (tipos.includes("numero")) {
            // Si hay varias columnas que parecen el número («Territorio» y «Nº»), la de números es el número y la otra, el nombre.
            const cand = tipos.map((k, j) => (k === "numero" ? j : -1)).filter((j) => j >= 0);
            const numericas = (j) => filas.slice(i + 1, i + 30).filter((f) => /^\D{0,3}\d{1,4}\D{0,2}$/.test(String(f[j] || "").trim())).length;
            const elegida = cand.sort((a, b) => numericas(b) - numericas(a))[0];
            cand.forEach((j) => { if (j !== elegida)
                tipos[j] = tipos.includes("nombre") ? null : "nombre"; });
            col = {};
            tipos.forEach((k, j) => { if (k && col[k] == null)
                col[k] = j; });
            desde = i + 1;
            break;
        }
    }
    const conTitulos = !!col;
    if (!col)
        col = { numero: 0, nombre: 1, notas: 2 };
    const celda = (f, k) => (col[k] == null ? "" : String(f[col[k]] ?? "").trim());
    for (const f of filas.slice(desde)) {
        const m = celda(f, "numero").match(/\d{1,4}/);
        if (!m || Number(m[0]) < 1) {
            if (f.some((c) => c))
                sinNumero++;
            continue;
        }
        const numero = Number(m[0]);
        let x = lista.find((y) => y.numero === numero);
        if (!x) {
            x = { numero, nombre: "", notas: "", ultima: "" };
            lista.push(x);
        }
        const nombre = celda(f, "nombre"), notas = celda(f, "notas");
        if (nombre && !x.nombre)
            x.nombre = nombre;
        if (notas && !x.notas)
            x.notas = notas;
        const et = celda(f, "etiquetas").split(/\s*[|;,/]\s*/).filter(Boolean);
        if (et.length)
            x.etiquetas = [...new Set([...(x.etiquetas || []), ...et])];
        if (siNo(celda(f, "oculto")))
            x.oculto = true;
        const p = puntoDeTexto(celda(f, "punto")) || (celda(f, "lat") && puntoDeTexto(celda(f, "lat") + "," + celda(f, "lng")));
        if (p && !x.punto)
            x.punto = p;
        const z = zonaDeTexto(celda(f, "zona"));
        if (z && !x.zona)
            x.zona = z;
        const u = fechaCelda(celda(f, "ultima"));
        if (u && u > (x.ultima || ""))
            x.ultima = u;
        const hermano = celda(f, "hermano"), asignado = fechaCelda(celda(f, "asignado")), completado = fechaCelda(celda(f, "completado"));
        if (hermano && (asignado || completado))
            registros.push({ id: nuevoId(), numero, hermano, asignado: asignado || completado, completado: completado && completado >= (asignado || completado) ? completado : "" });
    }
    lista.sort((a, b) => a.numero - b.numero);
    return { lista, registros, sinNumero, conTitulos };
}
/** Una zona escrita en una celda: [[lng,lat],…] (GeoJSON, Hourglass), «lng,lat,0 lng,lat,0» (KML),
 *  «POLYGON((lng lat, …))» o con nombres {"lat":…,"lng":…}. Devuelve [[lat,lng]…] o null. */
export function zonaDeTexto(txt) {
    const s = String(txt || "");
    if (!s.trim())
        return null;
    let z = [];
    const conNombre = [...s.matchAll(/lat(?:itude)?["']?\s*[:=]\s*(-?\d+(?:\.\d+)?)[\s\S]*?(?:lng|lon|longitude)["']?\s*[:=]\s*(-?\d+(?:\.\d+)?)/gi)];
    if (conNombre.length >= 3)
        z = conNombre.map((m) => [Number(m[1]), Number(m[2])]);
    else {
        const nums = (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
        const tres = /-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s+-?\d/.test(s); // «lng,lat,alt lng,lat,alt» (KML)
        const paso = tres ? 3 : 2;
        for (let i = 0; i + 1 < nums.length; i += paso)
            z.push([nums[i + 1], nums[i]]); // lng primero
    }
    z = z.filter(([a, b]) => Math.abs(a) <= 90 && Math.abs(b) <= 180);
    if (z.length > 1 && z[0][0] === z[z.length - 1][0] && z[0][1] === z[z.length - 1][1])
        z.pop();
    return z.length >= 3 ? simplificarZona(z) : null;
}
/** Si la zona cae fuera del territorio de la congregación pero al revés (lat y lng cambiados) cae dentro, la da la vuelta. */
function ordenarZona(T, z) {
    const lim = T.limite;
    if (!lim || lim.length < 3)
        return z;
    if (dentroDe(centroDe(z), lim))
        return z;
    const v = z.map(([a, b]) => [b, a]);
    return dentroDe(centroDe(v), lim) ? v : z;
}
/** Junta una lista de territorios leída (CSV) con lo que ya hay: añade los que faltan, completa nombre, notas,
 *  etiquetas, ocultos y coordenadas (lo que trae el archivo manda) y añade el historial sin repetir. */
export function juntarLista(T, leido) {
    let nuevos = 0, cambiados = 0;
    for (const y of leido.lista) {
        const esNuevo = !T.lista.some((z) => z.numero === y.numero);
        if (esNuevo)
            nuevos++;
        const x = territorio(T, y.numero);
        const antes = JSON.stringify(x);
        if (y.nombre)
            x.nombre = y.nombre;
        if (y.notas)
            x.notas = y.notas;
        for (const e of y.etiquetas || [])
            ponerEtiqueta(T, y.numero, e);
        if (y.oculto)
            x.oculto = true;
        if (y.punto)
            x.punto = y.punto;
        if (y.zona)
            x.zona = ordenarZona(T, y.zona);
        if (y.ultima && y.ultima > (x.ultima || ""))
            x.ultima = y.ultima;
        if (!esNuevo && JSON.stringify(x) !== antes)
            cambiados++;
    }
    const entregas = juntarS13(T, { lista: [], registros: leido.registros });
    return { nuevos, cambiados, entregas };
}
// ---------------------------------------------------------------- el plano de la congregación (KML/KMZ de Google Earth)
// 1.0.70. Cada territorio dibujado en Google Earth pasa a ser la «zona» de ese territorio (la misma que se dibuja en el
// editor del mapa). El número se saca del nombre («19», «Territorio 19», «T-19 Calle Mayor»…). Lo que no tiene número
// y abarca a los demás es el límite de la congregación (T.limite).
const textoXml = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const RX = (tag) => new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>`, "g");
const primero = (txt, tag) => { const m = RX(tag).exec(txt); return m ? m[1] : ""; };
const todos = (txt, tag) => [...txt.matchAll(RX(tag))].map((m) => m[1]);
const numeroValido = (x) => { const n = Number(x); return n > 0 && n < 10000 ? n : null; };
/** El número de un sitio: del nombre («19», «Territorio 19», «T-19 Calle Mayor»); si no, de sus datos (Número,
 *  Territorio…) o del principio de la descripción. */
function numeroDe(m, nombre) {
    const n = (nombre.match(/\d+/) || [])[0];
    if (n)
        return numeroValido(n);
    for (const d of m.match(/<(?:\w+:)?(?:Data|SimpleData)\b[^>]*name="[^"]*"[^>]*>[\s\S]*?<\/(?:\w+:)?(?:Data|SimpleData)>/g) || []) {
        const clave = ((d.match(/name="([^"]*)"/) || [])[1] || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (!/num|n[ºo°]|terr|^id$|name|nombre/i.test(clave))
            continue;
        const v = textoXml(/<(?:\w+:)?value>/.test(d) ? primero(d, "value") : d.replace(/^<[^>]*>|<[^>]*>$/g, ""));
        const k = (v.match(/^\D{0,15}?(\d+)\b/) || [])[1];
        if (k)
            return numeroValido(k);
    }
    const k = (textoXml(primero(m, "description")).match(/^\s*(?:territorio|territori|terr\.?|t-?|n[ºo°.]*)?\s*(\d+)\b/i) || [])[1];
    return k ? numeroValido(k) : null;
}
const aZona = (c) => {
    const z = c.trim().split(/\s+/).map((p) => p.split(",").map(Number)).filter((p) => p.length >= 2 && isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[1]) <= 90)
        .map(([lng, lat]) => [lat, lng]);
    if (z.length > 1 && z[0][0] === z[z.length - 1][0] && z[0][1] === z[z.length - 1][1])
        z.pop();
    return z;
};
/** Todo lo que trae un KML: { zonas: [{ nombre, numero, zona }], puntos: [{ nombre, numero, punto }], imagenes, enlaces }.
 *  Si un sitio sin número trae varias zonas (todos los territorios juntos), sale cada una aparte; y a las zonas sin
 *  número se les pone el de la marca con número que tengan dentro (los números puestos como chinchetas). */
export function leerKmlTodo(texto) {
    const xml = String(texto || "");
    const zonas = [], puntos = [];
    for (const m of xml.match(/<(?:\w+:)?Placemark\b[\s\S]*?<\/(?:\w+:)?Placemark>/g) || []) {
        const nombre = textoXml(primero(m, "name"));
        const numero = numeroDe(m, nombre);
        // de cada polígono, su borde de fuera (o una línea, que también se usa para marcar zonas)
        let bordes = todos(m, "Polygon").map((p) => primero(primero(p, "outerBoundaryIs") || p, "coordinates")).filter(Boolean);
        if (!bordes.length)
            bordes = todos(m, "(?:LineString|LinearRing)").map((l) => primero(l, "coordinates")).filter(Boolean);
        const zs = bordes.map(aZona).filter((z) => z.length >= 3);
        if (!zs.length) {
            const p = todos(m, "Point").map((x) => aZona(primero(x, "coordinates"))[0]).find(Boolean);
            if (p)
                puntos.push({ nombre, numero, punto: p });
            continue;
        }
        if (numero != null || zs.length === 1)
            zonas.push({ nombre, numero, zona: simplificarZona(zs.reduce((a, b) => (areaZona(b) > areaZona(a) ? b : a))) });
        else
            zs.forEach((z) => zonas.push({ nombre, numero: null, zona: simplificarZona(z), grupo: true }));
    }
    // números puestos como marcas encima de cada zona
    const conNum = puntos.filter((p) => p.numero != null);
    for (const z of zonas) {
        if (z.numero != null)
            continue;
        const dentro = conNum.filter((p) => dentroDe(p.punto, z.zona));
        if (dentro.length === 1) {
            z.numero = dentro[0].numero;
            z.nombre = dentro[0].nombre;
        }
    }
    const imagenes = (xml.match(/<(?:\w+:)?GroundOverlay\b/g) || []).length, enlaces = (xml.match(/<(?:\w+:)?NetworkLink\b/g) || []).length;
    return { zonas, puntos, imagenes, enlaces };
}
/** Las zonas de un KML: [{ nombre, numero (o null), zona: [[lat,lng]…] }]. */
export const leerKml = (texto) => leerKmlTodo(texto).zonas;
/** Menos puntos (Douglas-Peucker) para que no pese: como mucho unos 400, sin que se note. */
export function simplificarZona(zona, max = 400) {
    const r = (p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];
    if (zona.length <= max)
        return zona.map(r);
    const dp = (pts, tol) => {
        const keep = new Uint8Array(pts.length);
        keep[0] = keep[pts.length - 1] = 1;
        const pila = [[0, pts.length - 1]];
        while (pila.length) {
            const [a, b] = pila.pop();
            let dmax = 0, k = -1;
            const [ay, ax] = pts[a], [by, bx] = pts[b], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
            for (let i = a + 1; i < b; i++) {
                const [py, px] = pts[i];
                let u = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
                u = Math.max(0, Math.min(1, u));
                const d = Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
                if (d > dmax) {
                    dmax = d;
                    k = i;
                }
            }
            if (k > 0 && dmax > tol) {
                keep[k] = 1;
                pila.push([a, k], [k, b]);
            }
        }
        return pts.filter((_, i) => keep[i]);
    };
    let tol = 0.000005, z = zona;
    while (z.length > max && tol < 0.01) {
        z = dp(zona, tol);
        tol *= 2;
    }
    return z.map(r);
}
/** ¿Está el punto [lat,lng] dentro de la zona? */
export function dentroDe(p, zona) {
    let dentro = false;
    for (let i = 0, j = zona.length - 1; i < zona.length; j = i++) {
        const [yi, xi] = zona[i], [yj, xj] = zona[j];
        if ((yi > p[0]) !== (yj > p[0]) && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi)
            dentro = !dentro;
    }
    return dentro;
}
/** Dónde poner el número: el punto de dentro más alejado de los bordes (en zonas con forma de L o de U, el centro
 *  cae fuera; por eso el número salía torcido o fuera). */
export function puntoEtiqueta(zona) {
    if (!zona || zona.length < 3)
        return null;
    const lats = zona.map((p) => p[0]), lngs = zona.map((p) => p[1]);
    const la0 = Math.min(...lats), la1 = Math.max(...lats), lo0 = Math.min(...lngs), lo1 = Math.max(...lngs);
    const k = Math.cos(((la0 + la1) / 2) * Math.PI / 180); // un grado de longitud es más corto
    const distBorde = (p) => {
        let m = Infinity;
        for (let i = 0, j = zona.length - 1; i < zona.length; j = i++) {
            const ay = zona[j][0], ax = zona[j][1] * k, by = zona[i][0], bx = zona[i][1] * k, py = p[0], px = p[1] * k;
            const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
            let u = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
            u = Math.max(0, Math.min(1, u));
            m = Math.min(m, Math.hypot(px - (ax + u * dx), py - (ay + u * dy)));
        }
        return m;
    };
    let mejor = centroDe(zona), md = dentroDe(mejor, zona) ? distBorde(mejor) : -1;
    // rejilla y luego afinar alrededor del mejor
    let paso = [(la1 - la0) / 24, (lo1 - lo0) / 24], c0 = [la0, lo0], n = 25;
    for (let vuelta = 0; vuelta < 3; vuelta++) {
        for (let i = 0; i < n; i++)
            for (let j = 0; j < n; j++) {
                const p = [c0[0] + i * paso[0], c0[1] + j * paso[1]];
                if (!dentroDe(p, zona))
                    continue;
                const d = distBorde(p);
                if (d > md) {
                    md = d;
                    mejor = p;
                }
            }
        c0 = [mejor[0] - paso[0], mejor[1] - paso[1]];
        paso = [paso[0] / 12, paso[1] / 12];
    }
    return mejor;
}
/** Pone las zonas leídas del KML en los territorios. Devuelve qué ha hecho:
 *  { puestos: [n], cambiados: [n] (ya tenían zona), noEstan: [n], sinNumero: [nombre], limite: true/false } */
export function aplicarKml(T, marcas, { cambiar = true } = {}) {
    const r = { puestos: [], cambiados: [], noEstan: [], sinNumero: [], limite: false };
    const nums = new Set(T.lista.map((x) => x.numero));
    const vistos = new Set();
    for (const m of marcas) {
        if (m.numero == null || !nums.has(m.numero))
            continue;
        if (vistos.has(m.numero))
            continue; // si sale dos veces, vale el primero
        vistos.add(m.numero);
        const x = territorio(T, m.numero);
        const tenia = x.zona && x.zona.length >= 3;
        if (tenia && !cambiar)
            continue;
        if (tenia)
            r.cambiados.push(m.numero);
        x.zona = m.zona;
        r.puestos.push(m.numero);
    }
    r.noEstan = [...new Set(marcas.filter((m) => m.numero != null && !nums.has(m.numero)).map((m) => m.numero))].sort((a, b) => a - b);
    // el límite: lo más grande sin número (si abarca el centro de casi todos los territorios)
    const sin = marcas.filter((m) => m.numero == null).sort((a, b) => areaZona(b.zona) - areaZona(a.zona));
    const zonas = T.lista.filter((x) => x.zona && x.zona.length >= 3);
    if (sin.length && zonas.length) {
        const dentro = zonas.filter((x) => dentroDe(centroDe(x.zona), sin[0].zona)).length;
        if (dentro >= zonas.length * 0.6) {
            T.limite = sin[0].zona;
            r.limite = true;
            sin.shift();
        }
    }
    const veces = new Map();
    for (const m of sin)
        veces.set(m.nombre || "?", (veces.get(m.nombre || "?") || 0) + 1);
    r.sinNumero = [...veces].map(([n, k]) => (k > 1 ? `${n} (×${k})` : n));
    return r;
}
// ---------------------------------------------------------------- campañas (Conmemoración, asamblea…) — 1.0.70
// T.campanas: [{ id, nombre, desde: "AAAA-MM-DD", hasta: "" | "AAAA-MM-DD", hechos: { "19": "AAAA-MM-DD" } }]
// Un territorio está hecho en la campaña si se marcó a mano o si se devolvió completado entre «desde» y «hasta».
export const campanaActiva = (T) => (T.campanas || []).find((c) => !c.hasta) || null;
export function empezarCampana(T, nombre, desde) {
    if (campanaActiva(T))
        return campanaActiva(T);
    const c = { id: nuevoId(), nombre: String(nombre || "").trim() || "Campaña", desde, hasta: "", hechos: {} };
    (T.campanas ||= []).push(c);
    return c;
}
export function terminarCampana(T, hasta) {
    const c = campanaActiva(T);
    if (c)
        c.hasta = hasta < c.desde ? c.desde : hasta;
    return c;
}
/** La fecha en que se hizo el territorio en la campaña ("" si todavía no). */
export function hechoEnCampana(T, c, numero) {
    if (!c)
        return "";
    const manual = (c.hechos || {})[numero];
    if (manual)
        return manual;
    const fin = c.hasta || "9999-12-31";
    const r = registrosDe(T, numero).filter((r) => r.completado && r.completado >= c.desde && r.completado <= fin).map((r) => r.completado).sort();
    return r[0] || "";
}
export function marcarCampana(T, c, numero, fecha) {
    c.hechos ||= {};
    if (fecha)
        c.hechos[numero] = fecha;
    else
        delete c.hechos[numero];
}
/** Cómo va: { hechos: [n], pendientes: [n], total, porcentaje } (solo los territorios que se ven en la lista). */
export function progresoCampana(T, c) {
    const nums = T.lista.filter((x) => !x.oculto).map((x) => x.numero).sort((a, b) => a - b);
    const hechos = nums.filter((n) => hechoEnCampana(T, c, n)), pendientes = nums.filter((n) => !hechoEnCampana(T, c, n));
    return { hechos, pendientes, total: nums.length, porcentaje: nums.length ? Math.round((hechos.length * 100) / nums.length) : 0 };
}
/** 1.0.73: los mejores para hacer en la campaña. `libres`: los que faltan y están libres, primero los que nunca se han
 *  hecho y luego los que llevan más tiempo sin hacerse (a igualdad, los pequeños y cercanos: se terminan antes).
 *  `preguntar`: los que faltan y alguien tiene desde antes de la campaña (para preguntarle si lo puede terminar). */
export function paraLaCampana(T, c, hoy, carac = null) {
    const V = { p: 0, m: 1, g: 2, c: 0, n: 1, l: 2 };
    const libres = [], preguntar = [];
    for (const x of T.lista) {
        if (x.oculto || (c && hechoEnCampana(T, c, x.numero)))
            continue;
        const e = estado(T, x.numero, hoy);
        if (e.libre) {
            const k = (carac && carac.get(x.numero)) || {};
            libres.push({ numero: x.numero, dias: e.sinTrabajar, ultima: e.ultima, desempate: (V[k.tam] ?? 1) + (V[k.dist] ?? 1) });
        }
        else if (!e.prestado && (!c || e.desde < c.desde))
            preguntar.push({ numero: x.numero, hermano: e.hermano, desde: e.desde, dias: e.dias });
    }
    const sin = (o) => (o.dias == null ? 1e9 : o.dias);
    libres.sort((a, b) => sin(b) - sin(a) || a.desempate - b.desempate || a.numero - b.numero);
    preguntar.sort((a, b) => (b.dias ?? 0) - (a.dias ?? 0) || a.numero - b.numero);
    return { libres, preguntar };
}

// Datos de la app: se guardan en este dispositivo (navegador). Copia de seguridad en un archivo.
import * as L from "../comun/logica.js";
import * as T from "../territorios/terr.js";
import * as H from "../horas/horas-logica.js";
import { fusion, igual } from "./nube-fusion.js";
const PREFIJO = "asig.";
/** @type {(keyof typeof datos)[]} */
const CLAVES = ["cfg", "hermanos", "programas", "historial", "servicios", "archivos", "territorios", "horas"];
export const datos = {
    cfg: { congregacion: "", idioma: "es", dia_reunion: 2, sala_auxiliar: true, por_hoja: 2, ultima_copia: "" },
    hermanos: { lista: [], correcciones: {}, dudosos: [] },
    programas: {}, // "AAAA-MM": programa
    historial: [], // asignaciones de estudiante ya repartidas (de la app de Windows)
    servicios: {}, // "AAAA-MM-DD" (miércoles): {oracion, acomodador, micros, audio, plataforma}
    archivos: {}, // plantilla_es, plantilla_va, logo: {nombre, b64}
    territorios: T.vacio(), // lista, registros (S-13) y qué territorios hay en cada mapa (js/terr.js)
    horas: H.vaciasCongregacion(), // 1.0.156: los informes de los publicadores (src/horas)
};
// 1.0.99 «Equilibrio»: qué grupos hacen (o no) cada servicio
L.usarReglasGrupos(() => datos.cfg.puede_grupos);
function leer(clave) {
    try {
        const v = localStorage.getItem(PREFIJO + clave);
        return v ? JSON.parse(v) : null;
    }
    catch {
        return null;
    }
}
export function cargar() {
    for (const k of CLAVES) {
        const v = leer(k);
        if (v !== null)
            datos[k] = k === "cfg" ? { ...datos.cfg, ...v } : v;
    }
    datos.hermanos.lista = (datos.hermanos.lista || []).map((h) => ({ ...L.CAMPOS_HERMANO, puede: {}, ...h }));
    if (!localStorage.getItem("asig.nube") && L.quitarSituacionesViejas(datos.hermanos.lista))
        guardar("hermanos"); // en línea: corregirSituaciones (nube.ts)
    datos.hermanos.correcciones ||= {};
    datos.hermanos.dudosos ||= [];
    datos.territorios = { ...T.vacio(), ...(datos.territorios || {}) };
    datos.horas = H.normalizarCongregacion(datos.horas);
    for (const p of Object.values(datos.programas))
        p.semanas.forEach(L.completarSemana);
    ultimo = foto();
    // que el navegador no borre los datos si el móvil va justo de espacio
    if (navigator.storage && navigator.storage.persist)
        navigator.storage.persist().catch(() => { });
}
const pendientes = new Set();
let temporizador = null;
// ---------------------------------------------------------------- modo ejemplo (tutorial): no se guarda nada
let respaldo = null;
export const enEjemplo = () => respaldo !== null;
export function entrarEjemplo(ejemplo) {
    guardarYa();
    respaldo = {};
    for (const k of ["hermanos", "programas", "historial", "servicios", "territorios", "horas"]) {
        respaldo[k] = datos[k];
        datos[k] = ejemplo[k] || (k === "territorios" ? T.vacio() : k === "horas" ? H.vaciasCongregacion() : ejemplo[k]);
    }
}
export function salirEjemplo() {
    if (!respaldo)
        return;
    for (const [k, v] of Object.entries(respaldo))
        datos[k] = v;
    respaldo = null;
    pendientes.clear();
}
// ---------------------------------------------------------------- deshacer (lo último que se cambió: programa, servicios, marcas)
const CFG_DESHACER = ["hojitas_hechas", "recordados", "rec_si", "sustituciones", "eventos", "serv_lista", "limpieza", "ppoc", "ppoc_lugares", "ppoc_extras", "finde"];
const foto = () => JSON.stringify({ programas: datos.programas, servicios: datos.servicios,
    cfg: Object.fromEntries(CFG_DESHACER.map((k) => [k, datos.cfg[k]])) });
let ultimo = null;
const pila = [];
let revisando = false;
function anotarCambio() {
    if (revisando || respaldo)
        return;
    revisando = true;
    setTimeout(() => {
        revisando = false;
        const f = foto();
        if (ultimo !== null && f !== ultimo) {
            pila.push(ultimo);
            if (pila.length > 20)
                pila.shift();
        }
        ultimo = f;
    }, 0);
}
export function puedeDeshacer() {
    if (respaldo || ultimo === null)
        return false;
    return pila.length > 0 || foto() !== ultimo;
}
export function deshacer() {
    if (!puedeDeshacer())
        return false;
    const actual = foto();
    const volver = actual !== ultimo ? ultimo : pila.pop();
    const o = JSON.parse(volver);
    datos.programas = o.programas;
    datos.servicios = o.servicios;
    for (const k of CFG_DESHACER) {
        if (o.cfg[k] === undefined)
            delete datos.cfg[k];
        else
            datos.cfg[k] = o.cfg[k];
    }
    ultimo = volver;
    for (const k of ["programas", "servicios", "cfg"])
        pendientes.add(k);
    guardarYa();
    return true;
}
export function guardar(...claves) {
    anotarCambio();
    if (respaldo) {
        if (claves.includes("cfg")) {
            pendientes.add("cfg");
            clearTimeout(temporizador);
            temporizador = setTimeout(guardarYa, 250);
        }
        return;
    }
    for (const k of claves.length ? claves : CLAVES)
        pendientes.add(k);
    clearTimeout(temporizador);
    temporizador = setTimeout(guardarYa, 250);
}
export function guardarYa() {
    clearTimeout(temporizador);
    for (const k of pendientes) {
        if (respaldo && k !== "cfg")
            continue;
        try {
            localStorage.setItem(PREFIJO + k, JSON.stringify(datos[k]));
        }
        catch (e) {
            registrarError(e, "guardar " + k);
            window.dispatchEvent(new CustomEvent("sin-espacio"));
        }
    }
    const hubo = [...pendientes].filter((k) => k !== "archivos");
    pendientes.clear();
    if (hubo.length && !respaldo)
        window.dispatchEvent(new CustomEvent("datos-guardados", { detail: hubo }));
}
/** Lo que llega de otros (en línea): se guarda sin contar como un cambio propio para «Deshacer». */
export function guardarRemoto(...claves) {
    for (const k of claves)
        pendientes.add(k);
    const r = respaldo;
    guardarYaSinAviso();
    ultimo = foto();
    return r;
}
/** 1.0.165 Pone un cambio que llega de otro. Lo suyo entra también en lo que guarda «Deshacer»: así solo se deshace lo
 *  mío. Y si aquí había algo a medio guardar, se avisa igual para que se suba. */
export function aplicarRemoto(poner) {
    const antes = foto(), mios = [...pendientes];
    const clave = poner();
    if (!clave)
        return undefined;
    pendientes.add(clave);
    guardarYaSinAviso();
    const despues = foto();
    if (antes !== despues) {
        const A = JSON.parse(antes), D = JSON.parse(despues), cambiado = [];
        for (const parte of ["programas", "servicios", "cfg"])
            for (const k of new Set([...Object.keys(A[parte]), ...Object.keys(D[parte])]))
                if (!igual(A[parte][k], D[parte][k]))
                    cambiado.push([parte, k]);
        const sumar = (f) => {
            const o = JSON.parse(f);
            for (const [parte, k] of cambiado) {
                const v = fusion(A[parte][k], D[parte][k], o[parte][k]); // si los dos tocaron lo mismo, manda lo que llegó
                if (v === undefined)
                    delete o[parte][k];
                else
                    o[parte][k] = v;
            }
            return o;
        };
        ultimo = ultimo === antes || ultimo === null ? despues : JSON.stringify(sumar(ultimo));
        // lo que ya no cambiaría nada, fuera: «Deshacer» no puede quedarse sin hacer nada
        let sig = JSON.parse(ultimo);
        for (let i = pila.length - 1; i >= 0; i--) {
            const o = sumar(pila[i]);
            if (igual(o, sig))
                pila.splice(i, 1);
            else {
                pila[i] = JSON.stringify(o);
                sig = o;
            }
        }
        if (baseCambios)
            baseCambios = JSON.stringify(sumar(baseCambios)); // y no se apunta como un cambio mío
    }
    if (mios.length && !respaldo)
        window.dispatchEvent(new CustomEvent("datos-guardados", { detail: mios }));
    return clave;
}
/** Al cambiar de congregación: lo de antes no se puede recuperar con «Deshacer». */
export function olvidarDeshacer() { pila.length = 0; ultimo = foto(); baseCambios = null; }
function guardarYaSinAviso() {
    clearTimeout(temporizador);
    for (const k of pendientes) {
        if (respaldo && k !== "cfg")
            continue;
        try {
            localStorage.setItem(PREFIJO + k, JSON.stringify(datos[k]));
        }
        catch (e) {
            registrarError(e, "guardar " + k);
        }
    }
    pendientes.clear();
}
window.addEventListener("pagehide", guardarYa);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && guardarYa());
// ---------------------------------------------------------------- programas
export const claveMes = (a, m) => `${a}-${String(m).padStart(2, "0")}`;
export function meses() {
    return Object.keys(datos.programas).sort().map((k) => { const [a, m] = k.split("-").map(Number); return [a, m]; });
}
export function programa(a, m) {
    return datos.programas[claveMes(a, m)] || null;
}
export function guardarPrograma(p) {
    if (!respaldo && ultimo && !baseCambios)
        baseCambios = ultimo; // 1.0.78: para el historial de cambios
    datos.programas[claveMes(p.anio, p.mes)] = p;
    guardar("programas");
    clearTimeout(tCambios);
    tCambios = setTimeout(anotarCambiosNombres, 900);
}
// ---------------------------------------------------------------- 1.0.78 historial de cambios (quién cambió qué nombre y cuándo)
let baseCambios = null, tCambios = null;
const quienEdita = () => { try {
    return JSON.parse(localStorage.getItem("asig.nube") || "{}").yo || "";
}
catch {
    return "";
} };
export function anotarCambiosNombres() {
    clearTimeout(tCambios);
    if (!baseCambios || respaldo) {
        baseCambios = null;
        return;
    }
    let antes;
    try {
        antes = JSON.parse(baseCambios).programas || {};
    }
    catch {
        antes = {};
    }
    baseCambios = null;
    const nuevos = [];
    for (const [mes, p] of Object.entries(datos.programas)) {
        const v = antes[mes];
        if (!v)
            continue;
        for (const s of p.semanas) {
            const sv = v.semanas.find((x) => x.fecha === s.fecha);
            if (!sv)
                continue;
            L.completarSemana(sv);
            const hn = L.huecos(s, true), hv = L.huecos(sv, true);
            if (hn.length !== hv.length)
                continue;
            hn.forEach(([dic, k, rol, sala], i) => {
                const a = ((hv[i][0] || {})[hv[i][1]] || "").trim(), b = (dic[k] || "").trim();
                if (a === b)
                    return;
                const que = (["tesoros", "perlas", "vida", "necesidades", "demostracion", "discurso", "diria", "lectura"].includes(rol) && dic.titulo ? dic.titulo.replace(/^\d+\.\s*/, "") : L.rolTxt(rol, datos.cfg.idioma || "es")) + (sala === "A" ? " (A)" : "");
                nuevos.push({ ts: new Date().toISOString(), mes, fecha: s.fecha, i, que, antes: a, despues: b, quien: quienEdita() });
            });
        }
    }
    if (!nuevos.length)
        return;
    avisosDeCambio(nuevos);
    const l = (datos.cfg.cambios ||= []);
    // muchos a la vez (Rellenar, Limpiar…): una sola línea
    if (nuevos.length > 8)
        l.push({ ts: nuevos[0].ts, mes: nuevos[0].mes, fecha: nuevos[0].fecha, masivo: nuevos.length, puestos: nuevos.filter((x) => x.despues).length, quien: quienEdita() });
    else
        l.push(...nuevos);
    if (l.length > 150)
        l.splice(0, l.length - 150);
    guardar("cfg");
}
// ---------------------------------------------------------------- 1.0.80 avisar del cambio y meses con visto bueno
/** Si se cambia a alguien que ya tenía su hojita o su recordatorio, hay que avisarle (y al nuevo). */
function avisosDeCambio(nuevos) {
    const hoy = L.hoyIso();
    const hechas = datos.cfg.hojitas_hechas || {}, rec = datos.cfg.recordados || {};
    const av = (datos.cfg.avisar_cambio ||= []);
    const tocados = new Set();
    for (const x of nuevos) {
        if (!x.antes || x.fecha < L.masDias(hoy, -6))
            continue;
        const k = L.clave(x.antes);
        const hojita = Object.keys(hechas).some((h) => h.startsWith(x.fecha + "|") && h.endsWith("|" + k));
        const recordado = (rec[x.fecha] || []).some((id) => id.split("|").length < 4 || id.endsWith("|" + k));
        if (hojita || recordado)
            av.push({ ts: x.ts, fecha: x.fecha, que: x.que, antes: x.antes, despues: x.despues });
        // un mes con visto bueno que se cambia después: queda apuntado en la revisión
        const p = datos.programas[x.mes];
        if (p && p.revision && p.revision.estado === "aprobado") {
            const l = (p.revision.despues ||= []);
            l.push({ fecha: x.fecha, que: x.que, antes: x.antes, despues: x.despues, quien: x.quien, ts: x.ts });
            if (l.length > 30)
                l.splice(0, l.length - 30);
            tocados.add(x.mes);
        }
    }
    if (av.length > 40)
        av.splice(0, av.length - 40);
    if (tocados.size)
        guardar("programas");
}
// ---------------------------------------------------------------- 1.0.80 papelera (solo en este dispositivo, 30 días)
const CLAVE_PAPELERA = "asig.papelera";
export function papelera() {
    let l;
    try {
        l = JSON.parse(localStorage.getItem(CLAVE_PAPELERA) || "[]");
    }
    catch {
        l = [];
    }
    const lim = Date.now() - 30 * 86400000;
    if (L.quitarSituacionesViejas(l.filter((x) => x.tipo === "hermano").map((x) => x.datos)))
        guardarPapelera(l);
    return l.filter((x) => x.ts > lim);
}
function guardarPapelera(l) {
    try {
        localStorage.setItem(CLAVE_PAPELERA, JSON.stringify(l.slice(-40)));
    }
    catch {
        try {
            localStorage.setItem(CLAVE_PAPELERA, JSON.stringify(l.slice(-5)));
        }
        catch { /* sin espacio: no se guarda */ }
    }
}
/** tipo: "mes" | "hermano" | "territorio". */
export function aPapelera(tipo, titulo, contenido) {
    if (respaldo)
        return;
    const l = papelera();
    l.push({ id: Math.random().toString(36).slice(2, 10), ts: Date.now(), tipo, titulo, datos: JSON.parse(JSON.stringify(contenido)) });
    guardarPapelera(l);
}
export function sacarDePapelera(id) {
    guardarPapelera(papelera().filter((x) => x.id !== id));
}
export function borrarPrograma(a, m) {
    const p = datos.programas[claveMes(a, m)];
    if (p)
        aPapelera("mes", `${L.mesTxt(m, datos.cfg.idioma || "es")} ${a}`, p);
    delete datos.programas[claveMes(a, m)];
    guardar("programas");
}
export function todosLosProgramas() {
    return Object.values(datos.programas);
}
// ---------------------------------------------------------------- copia de seguridad
export function copia() {
    guardarYa();
    const contenido = /** @type {typeof datos} */ Object.fromEntries(CLAVES.map((k) => [k, datos[k]]));
    return { app: "Asignaciones", formato: 1, fecha: new Date().toISOString(),
        ...contenido };
}
/** Acepta una copia de esta app o el archivo «Pasar a la app web» de la app de Windows. */
export function restaurar(obj) {
    if (!obj || typeof obj !== "object")
        throw new Error("archivo no válido");
    if (obj.app !== "Asignaciones")
        throw new Error("no es una copia de Asignaciones");
    const cfgVieja = datos.cfg;
    if (obj.hermanos) {
        const h = obj.hermanos;
        datos.hermanos = { lista: (h.lista || h.hermanos || []).map((x) => ({ ...L.CAMPOS_HERMANO, puede: {}, ...x })),
            correcciones: h.correcciones || {}, dudosos: h.dudosos || [] };
        L.quitarSituacionesViejas(datos.hermanos.lista);
    }
    if (obj.programas) {
        datos.programas = {};
        const lista = Array.isArray(obj.programas) ? obj.programas : Object.values(obj.programas);
        for (const p of lista) {
            p.semanas.forEach(L.completarSemana);
            datos.programas[claveMes(p.anio, p.mes)] = p;
        }
    }
    if (obj.historial)
        datos.historial = obj.historial;
    if (obj.servicios)
        datos.servicios = obj.servicios;
    if (obj.territorios)
        datos.territorios = { ...T.vacio(), ...obj.territorios };
    if (obj.horas)
        datos.horas = H.normalizarCongregacion(obj.horas);
    if (obj.archivos)
        datos.archivos = { ...datos.archivos, ...obj.archivos };
    if (obj.visitas) {
        for (const p of Object.values(datos.programas))
            for (const s of p.semanas)
                if (obj.visitas.includes(s.fecha))
                    s.visita = true;
    }
    if (obj.cfg)
        datos.cfg = { ...cfgVieja, ...obj.cfg };
    guardar();
    guardarYa();
}
// ---------------------------------------------------------------- errores (para el informe)
export const errores = [];
export function registrarError(e, donde = "") {
    const txt = e && e.stack ? e.stack : String(e && e.message ? e.message : e);
    errores.push({ cuando: new Date().toISOString(), donde, txt: txt.slice(0, 1200) });
    if (errores.length > 8)
        errores.shift();
}

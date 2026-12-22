import { PUESTOS_DIVIDIBLES, PUESTOS_SEMANA, cadaReunion, cuantos, unirTurnosServicios } from "../servicios/turnos-servicios.js";
import { huecos, usaMicros } from "./asignaciones.js";
import { fueraEntre, grupoFrec, marcado, reglaGrupo, semanaDisponible } from "./hermanos-reglas.js";
import { buscarHermano } from "./nombres.js";
import { ocupadoFinde } from "./finde.js";
import { clave, diaSemana, diasEntre, masDias, partes } from "./texto-fechas.js";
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
/** 1.0.136: las columnas quitadas de la tabla (cfg.serv_ocultas). Solo se esconden: se siguen repartiendo y contando.
 *  No cuentan las que ya están a 0. Siempre queda alguna a la vista: si faltaran todas, no se quita ninguna. */
export function columnasQuitadas(cfg = {}) {
    const elegidas = cfg.serv_ocultas;
    if (!Array.isArray(elegidas))
        return [];
    const todas = columnasConPlazas(cfg), quitadas = todas.filter((pu) => elegidas.includes(pu));
    return quitadas.length < todas.length ? quitadas : [];
}
/** Las columnas de Servicios en el orden elegido (cfg.serv_orden), sin las que están a 0 ni las quitadas. */
export function ordenPuestos(cfg = {}) {
    const quitadas = columnasQuitadas(cfg);
    return columnasConPlazas(cfg).filter((pu) => !quitadas.includes(pu));
}
function columnasConPlazas(cfg) {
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
/** Quién puede presidir: el miércoles, ancianos y los siervos que lo tengan marcado; el sábado, ancianos y siervos ministeriales. */
export function puedePresidir(h, dia = "finde", conReglas = true) {
    if (!h || h.sexo !== "H" || h.activo === false || h.situacion)
        return false;
    const r = conReglas ? reglaGrupo(h, "presidente_" + dia) : undefined;
    if (r === false)
        return false;
    // 1.0.148: los siervos, solo si se les marca «Presidente» en su ficha (o a todos, en «Equilibrio»)
    if (dia === "entre")
        return h.privilegio === "anciano" || (r === true && ["siervo", "bautizado"].includes(h.privilegio || "")) || (h.privilegio === "siervo" && marcado(h, "presidente"));
    if ((h.servicios || {}).presidente_finde === false)
        return false; // 1.0.148: quitado en su ficha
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
    const oracionFinalEnReunion = !!cfg.oracion_final_en_reunion;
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
        if (s && oracionFinalEnReunion) {
            s.oracion_inicial = s.presidente || "";
            sv.oracion = [s.oracion_inicial, s.oracion_final || ""];
        }
        else if (s) { // la oración de entre semana viene del programa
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
            if (cual === "entre" && oracionFinalEnReunion)
                continue;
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
                    if (pu === "atalaya" && ocupadoFinde(cfg, mier, h.nombre))
                        continue; // 1.0.143: la conduce o da el discurso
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
                        // 1.0.148 una sola tarea: si ya tiene parte entre semana, solo si no hay nadie más (la oración no cuenta). Menos que repetir en la reunión siguiente
                        if (cual !== "finde" && s && huecos(s, true).some(([d, k, rol]) => rol !== "oracion" && clave(d[k] || "") === kk))
                            p -= cada ? 1.5e7 : 3e7;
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

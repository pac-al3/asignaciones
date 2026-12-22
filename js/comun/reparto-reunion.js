import { GRUPO_ROL, claveAsig, huecos, nombresSemana, permiteServicio } from "./asignaciones.js";
import { cumplePerfil, fueraReunion, puede } from "./hermanos-reglas.js";
import { buscarHermano } from "./nombres.js";
import { clave, diasEntre, masDias, partes } from "./texto-fechas.js";
/** 1.0.77: «Nunca con»: a no quiere que le pongan con b (h.no_con = [nombres]). */
export function nuncaCon(a, b) {
    if (!a || !b)
        return false;
    return (a.no_con || []).some((n) => clave(n) === clave(b.nombre));
}
export function sincronizarOracionInicial(s, cfg = {}) {
    if (!cfg.oracion_final_en_reunion)
        return false;
    const inicial = s.presidente || "";
    if (s.oracion_inicial === inicial)
        return false;
    s.oracion_inicial = inicial;
    return true;
}
export function migrarOracionFinal(s, serv) {
    if ((s.oracion_final || "").trim())
        return false;
    const final = String(serv?.oracion?.[1] || "").trim();
    if (!final || /circuit/i.test(final))
        return false;
    s.oracion_final = final;
    return true;
}
export function ponerOraciones(s, serv, cfg = {}) {
    if (cfg.oracion_final_en_reunion) {
        sincronizarOracionInicial(s, cfg);
        return;
    }
    const ors = ((serv || {}).oracion || []).filter((n) => n && !n.toLowerCase().includes("circuito"));
    ["oracion_inicial", "oracion_final"].forEach((k, i) => { if (ors[i] && !s[k])
        s[k] = ors[i]; });
}
/** 1.0.148: quien esa semana está de acomodador o de micros. Puede tener una parte, pero mejor que no: una sola tarea. */
export function tareasSuaves(serv) {
    const m = new Map();
    for (const pu of ["acomodador", "micros"])
        for (const n of (serv || {})[pu] || [])
            if (n)
                m.set(clave(n), pu);
    return m;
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
export function rellenar(prog, indices, hs, uso, { conAux = true, servicios = {}, roles = null, detalle = null, azar = Math.random, frec = null, cfg = {} } = {}) {
    const hechos = [];
    for (const i of indices) {
        const s = prog.semanas[i];
        const fecha = s.fecha;
        const serv = servicios[s.fecha] || {};
        if (s.asamblea || serv.asamblea)
            continue; // semana de asamblea: no hay reunión
        ponerOraciones(s, serv, cfg);
        const enSemana = new Set(nombresSemana(s).map(clave)), suaves = tareasSuaves(serv);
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
                if (suaves.has(kk))
                    p -= 6e7; // 1.0.148 una sola tarea: ya sirve esa semana (solo si no hay nadie más)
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
        sincronizarOracionInicial(s, cfg);
    }
    return hechos;
}

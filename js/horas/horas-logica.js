import * as L from "../comun/logica.js";
export const HORAS = { pub: 0, aux15: 15, aux30: 30, reg: 50 };
export const SERVICIOS = ["pub", "aux15", "aux30", "reg"];
export const TIPOS_SALIDA = ["predicar", "ppam", "ppoc", "revisitas", "curso"];
/** 1.0.159 Los cuatro turnos de la PPAM. */
export const TURNOS_PPAM = [["09:00", "12:00"], ["12:00", "15:00"], ["15:00", "18:00"], ["18:00", "21:00"]];
/** «T1»…«T4» si es un turno entero de la PPAM. */
export function turnoPpam(x) {
    const i = x.tipo === "ppam" ? TURNOS_PPAM.findIndex(([a, b]) => a === x.ini && b === x.fin) : -1;
    return i < 0 ? "" : `T${i + 1}`;
}
/** Un precursor regular hace 600 horas en el año de servicio (de septiembre a agosto). */
export const HORAS_ANIO = 600;
export const vacias = () => ({ desde: {}, solo: {}, fijas: [], sueltas: [], registros: [], cursos: {}, dias: { ppam: 0, ppoc: 0 }, sinPpoc: [], enviados: {} });
export const vaciasCongregacion = () => ({ tipos: {}, meses: {} });
export function normalizar(x) {
    const o = (x && typeof x === "object" ? x : {}), v = vacias();
    return { ...v, ...o, dias: { ...v.dias, ...(o.dias || {}) } };
}
export const normalizarCongregacion = (x) => ({ ...vaciasCongregacion(), ...(x && typeof x === "object" ? x : {}) });
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const contado = (c, ahora) => c.suma + (c.desde === null ? 0 : Math.max(0, ahora - c.desde));
export const pausar = (c, ahora) => ({ ...c, suma: contado(c, ahora), desde: null });
export const seguir = (c, ahora) => (c.desde === null ? { ...c, desde: ahora } : c);
/** 3 725 000 → «1:02:05». */
export function relojTxt(ms) {
    const s = Math.floor(ms / 1000), d = (n) => String(n).padStart(2, "0");
    return `${Math.floor(s / 3600)}:${d(Math.floor(s / 60) % 60)}:${d(s % 60)}`;
}
// ---------------------------------------------------------------- horas y meses
export const aMin = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ""); return m ? (Number(m[1]) % 24) * 60 + Number(m[2]) : 0; };
export const aHora = (m) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
/** Lo que dura (si acaba «antes» de empezar, pasa de medianoche; si es la misma hora, nada). */
export const dura = (ini, fin) => ((aMin(fin) - aMin(ini)) % 1440 + 1440) % 1440;
/** 90 → «1,5». */
export const enHoras = (min) => String(Math.round(min / 6) / 10).replace(".", ",");
/** 90 → «1 h 30 min». */
export const durTxt = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" "); };
export const mesDe = (f) => f.slice(0, 7);
export function sumaMes(mes, n) {
    const [a, m] = mes.split("-").map(Number), x = a * 12 + m - 1 + n;
    return `${Math.floor(x / 12)}-${String((x % 12) + 1).padStart(2, "0")}`;
}
export function diasDelMes(mes) {
    const [a, m] = mes.split("-").map(Number), n = new Date(Date.UTC(a, m, 0)).getUTCDate();
    return Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
}
/** Los 12 meses del año de servicio (septiembre a agosto) en el que cae ese mes. */
export function anioServicio(mes) {
    const [a, m] = mes.split("-").map(Number), a0 = m >= 9 ? a : a - 1;
    return { a0, meses: Array.from({ length: 12 }, (_, i) => sumaMes(`${a0}-09`, i)) };
}
const vigente = (desde, mes) => {
    const k = Object.keys(desde || {}).filter((x) => x <= mes).sort().at(-1);
    return k ? desde[k] : undefined;
};
// ---------------------------------------------------------------- mis horas
export const planDe = (d, mes) => d.solo[mes] || vigente(d.desde, mes) || { t: "pub", h: 0 };
/** Cambia lo que hago: solo ese mes, o de ese mes en adelante. */
export function ponerPlan(d, mes, p, soloEseMes) {
    if (soloEseMes) {
        d.solo[mes] = p;
        return;
    }
    delete d.solo[mes];
    for (const k of Object.keys(d.desde))
        if (k > mes)
            delete d.desde[k];
    d.desde[mes] = p;
}
export const metaDe = (p) => (p.h ? p.h + (p.margen || 0) : 0);
/** Los turnos de Predicación pública en los que está puesto (de encargado, en el carrito o dirigiendo la salida). */
export function turnosPpoc(P, nombre, mes, sin = []) {
    const yo = L.clave(nombre), soy = (n) => !!n && L.clave(n) === yo;
    if (!yo || !P?.meses?.[mes])
        return [];
    const suya = (s) => soy(s.enc) || (s.hs || []).some(soy) || (s.sitios || []).some((x) => soy(x.enc));
    return (P.meses[mes].salidas || []).filter((s) => suya(s) && s.ini && !sin.includes(s.id)).map((s) => {
        // la salida de la congregación no dice cuándo acaba: se cuentan dos horas
        const salida = s.tipo === "salida_congregacion";
        return { id: s.id, f: s.f, ini: s.ini, fin: s.fin || aHora(aMin(s.ini) + 120), tipo: salida ? "predicar" : "ppoc", origen: "ppoc",
            zona: s.sitios?.find((x) => soy(x.enc))?.lugar || s.zona || "", dirige: salida };
    });
}
const pisa = (a, b) => {
    const a0 = aMin(a.ini), b0 = aMin(b.ini);
    return a0 < b0 + dura(b.ini, b.fin) && b0 < a0 + dura(a.ini, a.fin);
};
export const tocaFija = (x, f) => x.dia === L.diaSemana(f) && !(x.sin || []).includes(f)
    && !(x.semanas?.length && !x.semanas.includes(Math.ceil(Number(f.slice(8)) / 7)));
/** Lo que hay un día. Un turno de Predicación pública ocupa el sitio de lo fijo que coincide a esa hora. */
export function turnosDia(d, f, ppoc) {
    const p = ppoc.filter((x) => x.f === f);
    return [...p,
        ...d.fijas.filter((x) => tocaFija(x, f) && !p.some((y) => pisa(x, y))).map((x) => ({ id: x.id, f, ini: x.ini, fin: x.fin, tipo: x.tipo, origen: "fija" })),
        ...d.sueltas.filter((x) => x.f === f).map((x) => ({ ...x, origen: "suelta" })),
    ].sort((a, b) => a.ini.localeCompare(b.ini));
}
/** Minutos de varios turnos sin contar dos veces lo que coincide. */
export function minutos(ts) {
    let total = 0, hasta = -1;
    for (const [a, b] of ts.map((x) => [aMin(x.ini), aMin(x.ini) + dura(x.ini, x.fin)]).sort((x, y) => x[0] - y[0])) {
        total += Math.max(0, b - Math.max(a, hasta));
        hasta = Math.max(hasta, b);
    }
    return total;
}
export const hechoEn = (d, mes) => d.registros.filter((r) => mesDe(r.f) === mes).reduce((s, r) => s + r.min, 0);
/** El mes entero: cada día, lo hecho, lo planificado que queda y lo que falta por apuntar. */
export function resumenMes(d, mes, ppoc, hoy) {
    const hechos = {};
    for (const r of d.registros)
        if (mesDe(r.f) === mes)
            hechos[r.f] = (hechos[r.f] || 0) + r.min;
    let plan = 0;
    const dias = diasDelMes(mes).map((f) => {
        const turnos = turnosDia(d, f, ppoc), min = minutos(turnos), hecho = hechos[f] || 0;
        if (f >= hoy && !hecho)
            plan += min;
        return { f, turnos, min, hecho };
    });
    const hecho = hechoEn(d, mes), cuenta = (t) => dias.filter((x) => x.turnos.some((y) => y.tipo === t)).length;
    return { dias, hecho, plan, total: hecho + plan, ppam: cuenta("ppam"), ppoc: cuenta("ppoc"),
        // solo desde que usa el apartado: lo de antes no se le pide
        sinApuntar: d.hecho ? dias.filter((x) => x.f < hoy && x.f >= (d.empece || hoy) && x.min && !x.hecho) : [] };
}
/** Minutos a la semana de lo fijo (lo que es solo algunas semanas del mes, en proporción). */
export const porSemana = (fijas) => fijas.reduce((s, x) => s + dura(x.ini, x.fin) * (x.semanas?.length ? x.semanas.length * 12 / 52 : 1), 0);
export const hechoAnio = (d, mes) => anioServicio(mes).meses.reduce((s, m) => s + hechoEn(d, m), 0);
/** Lo que se manda: participó, cursos y, solo si es precursor ese mes, las horas enteras. */
export function informeDe(d, mes) {
    const min = hechoEn(d, mes), t = planDe(d, mes).t, c = d.cursos[mes] || 0;
    return { p: min > 0 || c > 0, c, t, ...(t === "pub" ? {} : { h: Math.floor(min / 60) }) };
}
// ---------------------------------------------------------------- la congregación
/** El mes que se está recogiendo: hasta el día 20, el anterior. */
export const mesInforme = (hoy) => (Number(hoy.slice(8)) <= 20 ? sumaMes(mesDe(hoy), -1) : mesDe(hoy));
export const servicioDe = (H, nombre, mes) => {
    const k = L.clave(nombre), e = H.meses[mes]?.[k];
    return (e && e.t) || vigente(H.tipos[k]?.desde || {}, mes) || "pub";
};
export function ponerServicio(H, nombre, mes, t, soloEseMes) {
    const k = L.clave(nombre), x = (H.tipos[k] ||= { desde: {} });
    if (soloEseMes) {
        informe(H, nombre, mes).t = t;
        return;
    }
    for (const m of Object.keys(x.desde))
        if (m > mes)
            delete x.desde[m];
    x.desde[mes] = t;
    if (H.meses[mes]?.[k])
        delete H.meses[mes][k].t;
}
export const informe = (H, nombre, mes) => ((H.meses[mes] ||= {})[L.clave(nombre)] ||= {});
/** Apunta lo que cambia (con la hora, para saber qué es lo último si también llega desde su Atril). */
export function apuntar(H, nombre, mes, cambio, ts = new Date().toISOString()) {
    Object.assign(informe(H, nombre, mes), { de: "mano" }, cambio, { ts });
}
/** Un informe que ha mandado el propio hermano: vale si es más nuevo que lo que hay. */
export function recibirInforme(H, nombre, mes, x) {
    const e = H.meses[mes]?.[L.clave(nombre)];
    if (!x.ts || (e?.ts && e.ts >= x.ts))
        return false;
    const t = x.t && x.t !== servicioDe(H, nombre, mes) ? { t: x.t } : {};
    const n = informe(H, nombre, mes);
    delete n.h;
    Object.assign(n, { p: !!x.p, c: x.c || 0, ...(x.h === undefined ? {} : { h: x.h }), ...t, de: "suyo", ts: x.ts });
    return true;
}
export const esPublicador = (h) => !!h.nombre && !h.situacion && h.privilegio !== "estudiante";
export function totales(H, nombres, mes) {
    const fila = () => ({ n: 0, cursos: 0, horas: 0 }), r = { pub: fila(), aux: fila(), reg: fila() };
    let informados = 0;
    for (const n of nombres) {
        const e = H.meses[mes]?.[L.clave(n)];
        if (e?.p !== undefined)
            informados++; // «no participó» también es un informe
        if (!e?.p)
            continue;
        const s = servicioDe(H, n, mes), x = s === "reg" ? r.reg : s === "pub" ? r.pub : r.aux;
        x.n++;
        x.cursos += e.c || 0;
        if (s !== "pub")
            x.horas += e.h || 0;
    }
    return { ...r, informados, total: nombres.length };
}
/** Las horas de un precursor en el año de servicio y las que tocarían hasta ese mes. */
export function anioDe(H, nombre, mes) {
    const k = L.clave(nombre), ms = anioServicio(mes).meses.filter((m) => m <= mes);
    const suyos = ms.filter((m) => servicioDe(H, nombre, m) === "reg");
    return { horas: ms.reduce((s, m) => s + (H.meses[m]?.[k]?.h || 0), 0), toca: suyos.length * HORAS.reg, meses: suyos.length };
}
/** Al cambiar el nombre de un hermano, sus horas le siguen. */
export function renombrarEnHoras(H, viejo, nuevo) {
    const a = L.clave(viejo), b = L.clave(nuevo);
    if (!H || a === b)
        return;
    for (const g of [H.tipos, ...Object.values(H.meses)])
        if (g[a] !== undefined) {
            if (g[b] === undefined)
                g[b] = g[a];
            delete g[a];
        }
}

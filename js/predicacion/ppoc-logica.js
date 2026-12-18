// 1.0.101 Predicación pública (PPOC): datos y reparto del mes (sin pantalla, para poder probarlo).
// cfg.ppoc = { zonas: ["…"], turnos: [{id, dia, ini, fin, zona, plazas, grupo}], juntos: false, notas: "…",
//              meses: { "2026-12": { salidas: [{id, f, ini, fin, zona, enc, hs: [], plazas, grupo, turno}], festivos: ["2026-12-08"] } } }
// cfg.grupos_campo = { n: 8, resp: { "1": "Nombre" } }   ·   hermano: h.grupo_campo = 3, h.ppoc = ["1m", "3t"], h.ppoc_enc = true/false
import * as L from "../logica.js";
/** Lunes (0) … domingo (6), como L.diaSemana. */
export const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export const DIAS_CORTOS_VA = ["Dl", "Dt", "Dc", "Dj", "Dv", "Ds", "Dg"];
export function normalizar(p) {
    const x = (p && typeof p === "object" ? p : {});
    return {
        zonas: Array.isArray(x.zonas) ? x.zonas.filter(Boolean) : [],
        turnos: Array.isArray(x.turnos) ? x.turnos.map((tu) => ({ plazas: 2, zona: "", ini: "10:00", fin: "12:30", grupo: false, ...tu })) : [],
        juntos: !!x.juntos,
        notas: typeof x.notas === "string" ? x.notas : "",
        carritos: Array.isArray(x.carritos) ? x.carritos : [],
        meses: x.meses && typeof x.meses === "object" ? x.meses : {},
    };
}
export const id = () => Math.random().toString(36).slice(2, 9);
/** Mañana o tarde, según la hora de empezar. */
export const franja = (ini) => (String(ini || "") < "14:00" ? "m" : "t");
/** La clave de disponibilidad de un turno: «1m» = martes por la mañana. */
export const claveTurno = (dia, ini) => `${dia}${franja(ini)}`;
export const claveMes = (a, m) => `${a}-${String(m).padStart(2, "0")}`;
export function mesDe(P, a, m) {
    const k = claveMes(a, m);
    const x = (P.meses[k] ||= { salidas: [], festivos: [] });
    x.salidas ||= [];
    x.festivos ||= [];
    return x;
}
/** Todos los días del mes (iso). */
export function diasDelMes(a, m) {
    const r = [];
    for (let d = 1; d <= 31; d++) {
        const f = `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        if (new Date(a, m - 1, d).getMonth() !== m - 1)
            break;
        r.push(f);
    }
    return r;
}
/** Las semanas del mes para la tabla: filas de 7 (lunes a domingo), con null fuera del mes. */
export function semanasDelMes(a, m) {
    const dias = diasDelMes(a, m);
    const filas = [];
    let fila = Array(L.diaSemana(dias[0])).fill(null);
    for (const f of dias) {
        fila.push(f);
        if (fila.length === 7) {
            filas.push(fila);
            fila = [];
        }
    }
    if (fila.length)
        filas.push([...fila, ...Array(7 - fila.length).fill(null)]);
    return filas;
}
export const ordenSalidas = (a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : String(a.ini).localeCompare(String(b.ini)));
/** Cuenta personas distintas, incluido el encargado si participa en el turno. */
export const participantes = (s) => new Set([s.enc, ...(s.hs || [])].filter(Boolean).map(L.clave)).size;
// ---------------------------------------------------------------- grupos
export function grupos(cfg) {
    const g = (cfg.grupos_campo && typeof cfg.grupos_campo === "object" ? cfg.grupos_campo : {});
    return { n: Math.max(0, Math.min(30, Number(g.n) || 0)), resp: g.resp && typeof g.resp === "object" ? g.resp : {} };
}
export const grupoDe = (h) => Number(h && h.grupo_campo) || 0;
/** El responsable (o encargado) de un grupo: el elegido; si no hay, el primer anciano o siervo del grupo. */
export function responsable(cfg, hermanos, n) {
    const r = grupos(cfg).resp[n];
    if (r)
        return r;
    const hs = hermanos.filter((h) => grupoDe(h) === n && !h.situacion && h.sexo === "H");
    const h = hs.find((x) => x.privilegio === "anciano") || hs.find((x) => x.privilegio === "siervo");
    return h ? h.nombre : "";
}
/** Parejas de grupos que salen juntos (todos contra todos, va cambiando cada sábado). */
export function parejasGrupos(n, k) {
    if (n < 2)
        return [];
    const l = [...Array(n).keys()].map((i) => i + 1);
    if (l.length % 2)
        l.push(0);
    const N = l.length, fijo = l[0], resto = l.slice(1);
    const r = ((k % (N - 1)) + (N - 1)) % (N - 1);
    const rot = [...resto.slice(N - 1 - r), ...resto.slice(0, N - 1 - r)];
    const ronda = [fijo, ...rot];
    const pares = [];
    for (let i = 0; i < N / 2; i++) {
        const a = ronda[i], b = ronda[N - 1 - i];
        if (a && b)
            pares.push([Math.min(a, b), Math.max(a, b)]);
    }
    return pares.sort((x, y) => x[0] - y[0]);
}
// ---------------------------------------------------------------- quién puede
const dentro = (h) => h && h.nombre && !h.situacion && h.activo !== false && h.privilegio !== "estudiante";
/** Pueden dirigir la salida los hermanos varones. */
export function puedeEncargarse(h) {
    return !!dentro(h) && h.sexo === "H";
}
export const disponibilidad = (h) => Array.isArray(h.ppoc) ? h.ppoc : [];
/** Conserva la configuración anterior hasta que se elijan días de dirección. */
export const diasEncargado = (h, franjas) => {
    if (Array.isArray(h.ppoc_dias_enc))
        return h.ppoc_dias_enc;
    const antesPodia = h.ppoc_enc === true || (h.ppoc_enc !== false && ["anciano", "siervo"].includes(h.privilegio || ""));
    return antesPodia ? (disponibilidad(h).length ? disponibilidad(h) : franjas) : [];
};
export const quiereEncargarse = (h, dia, ini) => {
    if (!puedeEncargarse(h) || !quiere(h, dia, ini))
        return false;
    const clave = claveTurno(dia, ini);
    return diasEncargado(h, [clave]).includes(clave);
};
/** Quiere salir ese día (y a esa hora) a los carritos. */
export const quiere = (h, dia, ini) => !!dentro(h) && disponibilidad(h).includes(claveTurno(dia, ini));
const fuera = (h, f) => L.fueraEntre(h, f);
const lunes = (f) => L.masDias(f, -L.diaSemana(f));
// ---------------------------------------------------------------- reparto
/**
 * Pone las salidas del mes según los turnos y reparte encargados y hermanos.
 * soloHuecos: deja lo que ya hay y solo rellena lo vacío. Si no, vuelve a hacer el mes desde «desde».
 * Reglas: nadie dos veces el mismo día ni la misma semana (si se puede); en el mes, nadie repite hasta que
 * hayan salido todos los que quieren ese turno; primero quien lleva más tiempo sin salir.
 */
export function repartirMes(P0, hermanos, cfg, a, m, { soloHuecos = true, desde = "" } = {}) {
    const P = normalizar(P0);
    const mes = mesDe(P, a, m);
    const dias = diasDelMes(a, m);
    const fest = new Set(mes.festivos);
    // 1) las salidas según los turnos (las que falten)
    if (!soloHuecos)
        mes.salidas = mes.salidas.filter((s) => desde && s.f < desde);
    for (const f of dias) {
        if (fest.has(f) || (desde && f < desde))
            continue;
        for (const tu of P.turnos.filter((x) => Number(x.dia) === L.diaSemana(f))) {
            if (mes.salidas.some((s) => s.f === f && s.turno === tu.id))
                continue;
            if (soloHuecos && mes.quitadas && mes.quitadas.includes(`${f}|${tu.id}`))
                continue;
            mes.salidas.push({ id: id(), turno: tu.id, f, ini: tu.ini, fin: tu.fin, zona: tu.zona || "", plazas: Number(tu.plazas) || 0, grupo: !!tu.grupo, reunionEnZona: !!tu.reunionEnZona, enc: "", hs: [] });
        }
    }
    mes.salidas.sort(ordenSalidas);
    // 2) lo que cada uno ya lleva (este mes y los anteriores) para repartir por igual
    const usos = {}; // clave → {n: en el mes, ult: última fecha, nEnc, ultEnc}
    const u = (n) => (usos[L.clave(n)] ||= { n: 0, ult: "", nEnc: 0, ultEnc: "", dias: new Set(), semanas: new Set() });
    for (const [k, ms] of Object.entries(P.meses)) {
        for (const s of ms.salidas || []) {
            const esteMes = k === claveMes(a, m);
            if (esteMes && desde && s.f >= desde && !soloHuecos)
                continue;
            const apunta = (nombre, enc) => {
                if (!nombre)
                    return;
                const x = u(nombre);
                if (enc) {
                    if (esteMes)
                        x.nEnc++;
                    if (s.f > x.ultEnc)
                        x.ultEnc = s.f;
                }
                else {
                    if (esteMes)
                        x.n++;
                    if (s.f > x.ult)
                        x.ult = s.f;
                }
                x.dias.add(s.f);
                x.semanas.add(lunes(s.f));
            };
            apunta(s.enc, !!s.grupo || !!s.reunionEnZona);
            for (const n of s.hs || [])
                apunta(n, false);
        }
    }
    const hs = hermanos.filter(dentro);
    // 3) los sábados (o turnos «de grupo»): el responsable del grupo al que le toca, por turnos
    const G = grupos(cfg);
    const turnoGrupo = ultimoGrupo(P, a, m);
    let sig = turnoGrupo.siguiente, k = turnoGrupo.k;
    for (const s of mes.salidas) {
        if (!s.grupo || (desde && s.f < desde))
            continue;
        if (!s.n_grupo && G.n) {
            s.n_grupo = sig;
            sig = sig % G.n + 1;
        }
        else if (s.n_grupo)
            sig = s.n_grupo % (G.n || 1) + 1;
        if (!s.enc && s.n_grupo)
            s.enc = responsable(cfg, hermanos, s.n_grupo);
        if (P.juntos && G.n >= 2 && !s.juntos)
            s.juntos = parejasGrupos(G.n, k);
        k++;
    }
    // 4) encargados y hermanos de los carritos
    const elegir = (cands, f, enc) => cands
        .filter((h) => !fuera(h, f) && !u(h.nombre).dias.has(f))
        .map((h) => ({ h, x: u(h.nombre) }))
        .sort((p, q) => {
        const sp = p.x.semanas.has(lunes(f)) ? 1 : 0, sq = q.x.semanas.has(lunes(f)) ? 1 : 0;
        if (sp !== sq)
            return sp - sq;
        const np = enc ? p.x.nEnc : p.x.n, nq = enc ? q.x.nEnc : q.x.n;
        if (np !== nq)
            return np - nq;
        const up = enc ? p.x.ultEnc : p.x.ult, uq = enc ? q.x.ultEnc : q.x.ult;
        if (up !== uq)
            return up < uq ? -1 : 1;
        return p.h.nombre.localeCompare(q.h.nombre);
    }).map((p) => p.h);
    for (const s of mes.salidas) {
        if (desde && s.f < desde)
            continue;
        const dia = L.diaSemana(s.f);
        if (!s.grupo && s.reunionEnZona && !s.enc) {
            const h = elegir(hs.filter((x) => quiereEncargarse(x, dia, s.ini)), s.f, true)[0];
            if (h) {
                s.enc = h.nombre;
                const x = u(h.nombre);
                x.nEnc++;
                x.ultEnc = s.f;
                x.dias.add(s.f);
                x.semanas.add(lunes(s.f));
            }
        }
        if (s.grupo)
            continue;
        s.hs = (s.hs || []).filter(Boolean);
        while (participantes(s) < (Number(s.plazas) || 0)) {
            const h = elegir(hs.filter((x) => quiere(x, dia, s.ini) && L.clave(x.nombre) !== L.clave(s.enc || "")), s.f, false)[0];
            if (!h)
                break;
            s.hs.push(h.nombre);
            const x = u(h.nombre);
            x.n++;
            x.ult = s.f;
            x.dias.add(s.f);
            x.semanas.add(lunes(s.f));
        }
    }
    return P;
}
/** El grupo al que le toca el primer turno «de grupo» del mes, siguiendo al último que se puso antes. */
export function ultimoGrupo(P, a, m) {
    const antes = Object.keys(P.meses).filter((k) => k < claveMes(a, m)).sort();
    let ult = 0, k = 0;
    for (const km of antes)
        for (const s of (P.meses[km].salidas || []).filter((x) => x.grupo)) {
            if (s.n_grupo)
                ult = s.n_grupo;
            k++;
        }
    return { siguiente: ult + 1, k };
}
/** Avisos: alguien que sale dos veces el mismo día o la misma semana, o salidas sin encargado. */
export function avisos(P, a, m) {
    const mes = mesDe(normalizar(P), a, m);
    const r = [];
    const vistos = {};
    for (const s of mes.salidas) {
        if (!s.enc && !s.grupo && s.reunionEnZona)
            r.push({ f: s.f, tipo: "sin_enc", s });
        if (!s.grupo && (s.plazas || 0) > participantes(s))
            r.push({ f: s.f, tipo: "faltan", s, n: s.plazas - participantes(s) });
        for (const n of [s.enc, ...(s.hs || [])].filter(Boolean)) {
            const kk = L.clave(n);
            for (const f of vistos[kk] || []) {
                if (f === s.f)
                    r.push({ f: s.f, tipo: "mismo_dia", nombre: n });
                else if (lunes(f) === lunes(s.f) && !s.grupo)
                    r.push({ f: s.f, tipo: "misma_semana", nombre: n });
            }
            (vistos[kk] ||= []).push(s.f);
        }
    }
    return r;
}
/** Cuántas veces ha salido cada uno en el mes (para la lista). */
export function cuentas(P, a, m) {
    const mes = mesDe(normalizar(P), a, m);
    const c = {};
    for (const s of mes.salidas) {
        if (s.enc)
            (c[L.clave(s.enc)] ||= { enc: 0, hs: 0 })[s.grupo || s.reunionEnZona ? "enc" : "hs"]++;
        for (const n of s.hs || [])
            if (n)
                (c[L.clave(n)] ||= { enc: 0, hs: 0 }).hs++;
    }
    return c;
}

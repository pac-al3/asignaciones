// Actualizar Territorios con el S-13 en Word: qué ha cambiado y aplicar solo lo elegido (sin pantalla).
import { clave } from "../comun/texto-fechas.js";
import { anioServicio, territorio, ultimaVez } from "./terr.js";
const UN_MES = 31;
const mismo = (a, b) => clave(a) === clave(b);
const diasEntre = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
/** ¿Tiene que salir esta entrega en la hoja de ese año? (como en filasS13) */
const enLaHoja = (r, anio) => r.asignado <= `${anio + 1}-08-31` && (r.asignado >= `${anio}-09-01` || !r.completado || r.completado >= `${anio}-09-01`);
/** Compara el S-13 leído con lo que hay. No cambia nada. */
export function compararS13(T, leido) {
    const cambios = [], solo = [];
    const hay = new Set(T.lista.map((x) => x.numero));
    const numeros = leido.lista.map((x) => x.numero).filter((n) => !hay.has(n));
    if (numeros.length)
        cambios.push({ tipo: "territorios", numeros });
    const fechas = leido.registros.map((r) => r.asignado).filter(Boolean).sort();
    const anio = leido.anio ?? (fechas.length ? anioServicio(fechas[fechas.length - 1]) : null);
    for (const { numero, ultima } of leido.lista) {
        const suyos = [];
        for (const r of leido.registros) {
            if (r.numero === numero && !suyos.some((y) => y.asignado === r.asignado && mismo(y.hermano, r.hermano)))
                suyos.push(r);
        }
        const mios = T.registros.filter((r) => r.numero === numero);
        const pareja = new Map();
        const usados = new Set();
        // primero lo que es igual; después, lo que solo cambia en la fecha o en el nombre
        const emparejar = (vale) => {
            for (const s of suyos) {
                if (pareja.has(s))
                    continue;
                const m = mios.find((x) => !usados.has(x) && vale(s, x));
                if (m) {
                    pareja.set(s, m);
                    usados.add(m);
                }
            }
        };
        emparejar((s, m) => s.asignado === m.asignado && mismo(s.hermano, m.hermano));
        emparejar((s, m) => !!s.asignado && s.asignado === m.asignado);
        emparejar((s, m) => mismo(s.hermano, m.hermano) && (!s.asignado || !m.asignado || (!s.completado && !m.completado) || diasEntre(s.asignado, m.asignado) <= UN_MES));
        const loTiene = suyos.filter((s) => s.asignado && !s.completado).pop()?.hermano || "";
        for (const s of suyos) {
            const m = pareja.get(s);
            if (!m) {
                cambios.push({ tipo: "nuevo", numero, registro: s });
                continue;
            }
            const datos = {};
            if (s.hermano && !mismo(s.hermano, m.hermano))
                datos.hermano = s.hermano;
            if (s.asignado && s.asignado !== m.asignado)
                datos.asignado = s.asignado;
            if (s.completado && s.completado !== m.completado)
                datos.completado = s.completado;
            const soloDevuelto = !!datos.completado && !m.completado && !datos.hermano && !datos.asignado;
            if (Object.keys(datos).length)
                cambios.push({ tipo: soloDevuelto ? "devuelto" : "corregido", numero, registro: m, datos });
            if (m.completado && !s.completado)
                solo.push({ registro: m, sinDevolver: true });
        }
        for (const m of mios) {
            if (usados.has(m) || anio == null || !enLaHoja(m, anio))
                continue;
            solo.push({ registro: m, ...(!m.completado && loTiene && !mismo(loTiene, m.hermano) ? { loTiene } : {}) });
        }
        const conocida = [ultimaVez(T, numero), ...suyos.map((r) => r.completado)].sort().pop() || "";
        if (ultima && ultima > conocida)
            cambios.push({ tipo: "ultima", numero, fecha: ultima });
    }
    return { cambios, solo };
}
/** Guarda los cambios elegidos. Busca cada entrega por su id: mientras se revisa pueden llegar cambios de En línea. */
export function aplicarS13(T, cambios) {
    for (const c of cambios) {
        if (c.tipo === "territorios")
            c.numeros.forEach((n) => territorio(T, n));
        else if (c.tipo === "ultima")
            territorio(T, c.numero).ultima = c.fecha;
        else if (c.tipo === "nuevo") {
            territorio(T, c.numero);
            const ya = T.registros.some((r) => r.numero === c.numero && r.asignado === c.registro.asignado && mismo(r.hermano, c.registro.hermano));
            if (!ya)
                T.registros.push({ ...c.registro });
        }
        else {
            const r = T.registros.find((x) => x.id === c.registro.id);
            if (r)
                Object.assign(r, c.datos);
        }
    }
}

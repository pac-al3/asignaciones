// comparar sin que importe el orden de las claves
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((q) => [q, v[q]])) : v));
export const igual = (a, b) => canon(a) === canon(b);
const esObj = (x) => x && typeof x === "object" && !Array.isArray(x);
function llave(x, i) {
    if (!esObj(x))
        return null;
    if (x.id != null && x.id !== "")
        return "id:" + x.id;
    if (x.ts)
        return `ts:${x.ts}|${x.fecha || ""}|${x.i ?? ""}|${x.que || ""}`; // 1.0.165 cambios y avisos: varios por fecha
    if (x.fecha && x.antes != null)
        return `s:${x.fecha}|${x.que || ""}|${x.antes}|${x.despues || ""}`; // sustituciones
    if (x.fecha && x.parte != null)
        return `h:${x.fecha}|${x.sala || ""}|${x.parte}`; // historial
    for (const k of ["fecha", "clave", "numero", "nombre"])
        if (x[k] != null && x[k] !== "")
            return k + ":" + x[k];
    return null;
}
/** Cada cosa de la lista por su llave; si hay dos iguales (dos hermanos con el mismo nombre), la segunda es otra. */
function porLlave(a) {
    const m = new Map();
    for (const x of a) {
        let k = llave(x);
        for (let n = 2; m.has(k); n++)
            k = `${llave(x)}#${n}`;
        m.set(k, x);
    }
    return m;
}
export function fusion(b, l, r) {
    if (igual(l, r))
        return l;
    if (igual(b, l))
        return r;
    if (igual(b, r))
        return l;
    if (esObj(l) && esObj(r)) {
        const bo = esObj(b) ? b : {}, out = {};
        for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) {
            const v = fusion(bo[k], l[k], r[k]);
            if (v !== undefined)
                out[k] = v;
        }
        return out;
    }
    if (Array.isArray(l) && Array.isArray(r)) {
        const bb = Array.isArray(b) ? b : [];
        const todos = [...bb, ...l, ...r];
        const conLlave = todos.length && todos.every((x) => llave(x) !== null);
        if (conLlave) {
            const mb = porLlave(bb), ml = porLlave(l), mr = porLlave(r);
            const orden = [...mr.keys(), ...[...ml.keys()].filter((k) => !mr.has(k))];
            const out = [];
            for (const k of orden) {
                const v = fusion(mb.get(k), ml.get(k), mr.get(k));
                if (v !== undefined)
                    out.push(v);
            }
            return out;
        }
        // mismo largo: cada hueco por su lado (acomodadores, micros…)
        if (l.length === r.length && bb.length === l.length)
            return l.map((x, i) => fusion(bb[i], x, r[i]));
        if (!conLlave && todos.every((x) => !esObj(x) && !Array.isArray(x))) {
            // listas sencillas (marcas, fechas…): lo que cada uno añadió o quitó
            const fuera = new Set([...bb.filter((x) => !l.includes(x)), ...bb.filter((x) => !r.includes(x))]);
            return [...new Set([...r, ...l])].filter((x) => !fuera.has(x));
        }
    }
    return l; // los dos cambiaron lo mismo: se queda lo de este dispositivo
}
/** 1.0.165 Pone en `destino` lo que hay en `nuevo` sin cambiar de objeto: una ventana abierta sigue mirando
 *  a la misma ficha o a la misma semana, y lo que se cambie en ella no se pierde ni pisa lo que llegó de otro. */
export function volcar(destino, nuevo) {
    if (Array.isArray(destino) && Array.isArray(nuevo)) {
        const conLlave = [...destino, ...nuevo].every((x) => llave(x) !== null);
        const antes = conLlave ? porLlave(destino) : null;
        const lista = antes ? [...porLlave(nuevo)].map(([k, x]) => volcar(antes.get(k), x)) : nuevo.map((x, i) => volcar(destino[i], x));
        destino.splice(0, destino.length, ...lista);
        return destino;
    }
    if (esObj(destino) && esObj(nuevo)) {
        for (const k of Object.keys(destino))
            if (!(k in nuevo))
                delete destino[k];
        for (const [k, v] of Object.entries(nuevo))
            destino[k] = volcar(destino[k], v);
        return destino;
    }
    return nuevo;
}

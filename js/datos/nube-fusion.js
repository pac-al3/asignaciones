// comparar sin que importe el orden de las claves
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((q) => [q, v[q]])) : v));
export const igual = (a, b) => canon(a) === canon(b);
const esObj = (x) => x && typeof x === "object" && !Array.isArray(x);
function llave(x, i) {
    if (!esObj(x))
        return null;
    if (x.id != null && x.id !== "")
        return "id:" + x.id;
    if (x.fecha && x.parte != null)
        return `h:${x.fecha}|${x.sala || ""}|${x.parte}`; // historial
    for (const k of ["fecha", "clave", "numero", "nombre"])
        if (x[k] != null && x[k] !== "")
            return k + ":" + x[k];
    return null;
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
            const mapa = (a) => new Map(a.map((x) => [llave(x), x]));
            const mb = mapa(bb), ml = mapa(l), mr = mapa(r);
            if (mb.size === bb.length && ml.size === l.length && mr.size === r.length) {
                const orden = [...mr.keys(), ...[...ml.keys()].filter((k) => !mr.has(k))];
                const out = [];
                for (const k of orden) {
                    const v = fusion(mb.get(k), ml.get(k), mr.get(k));
                    if (v !== undefined)
                        out.push(v);
                }
                return out;
            }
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

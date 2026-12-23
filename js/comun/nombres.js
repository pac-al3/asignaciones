import { capitalizar, clave, sinAcentos } from "./texto-fechas.js";
// ---------------------------------------------------------------- nombres escritos de varias formas
export function ratio(a, b) {
    if (!a.length && !b.length)
        return 1;
    const bloques = (a1, a2, b1, b2) => {
        let mejor = [a1, b1, 0];
        for (let i = a1; i < a2; i++) {
            for (let j = b1; j < b2; j++) {
                let k = 0;
                while (i + k < a2 && j + k < b2 && a[i + k] === b[j + k])
                    k++;
                if (k > mejor[2])
                    mejor = [i, j, k];
            }
        }
        if (!mejor[2])
            return 0;
        const [i, j, k] = mejor;
        return k + bloques(a1, i, b1, j) + bloques(i + k, a2, j + k, b2);
    };
    return (2 * bloques(0, a.length, 0, b.length)) / (a.length + b.length);
}
/** «Ana de Carretero» (la esposa) no es «Ana Carretero» (otra persona): el «de» del apellido de casada cuenta. */
export function deCasada(n) {
    return /\s(de|del)\s+\S/i.test(` ${sinAcentos(n || "").replace(/\./g, ". ").trim().split(/\s+/).slice(1).join(" ")}`);
}
export function mismoNombre(a, b) {
    if (deCasada(a) !== deCasada(b))
        return false;
    const tok = (x) => sinAcentos(x).toLowerCase().split(/[\s.]+/).filter((t) => t && t !== "de");
    const ta = tok(a), tb = tok(b);
    if (!ta.length || !tb.length || ta.at(-1) !== tb.at(-1))
        return false;
    if (ta.join(" ") === tb.join(" "))
        return true;
    if (!(a.includes(".") || b.includes(".")))
        return false;
    const ia = ta.slice(0, -1), ib = tb.slice(0, -1);
    if (!ia.length || !ib.length || ia[0][0] !== ib[0][0])
        return false;
    if (ia.length === ib.length) {
        return ia.every((x, i) => { const y = ib[i]; return x === y || (x.length === 1 && y.startsWith(x)) || (y.length === 1 && x.startsWith(y)); });
    }
    const [corto, largo] = ia.length < ib.length ? [ia, ib] : [ib, ia];
    return corto[0].length === 1 || largo[0].length === 1 || corto[0] === largo[0];
}
// datos de hermanos: { lista: [...], correcciones: {mal: bien}, dudosos: [...] }
export function buscarHermano(hs, nombre) {
    const k = clave(nombre);
    return hs.lista.find((h) => clave(h.nombre) === k) || null;
}
export function corregir(hs, bruto) {
    if (!bruto || !bruto.trim())
        return ["", ""];
    const nombre = capitalizar(bruto), k = clave(nombre);
    // 1.0.165 quien está en la lista con ese mismo nombre es él, aunque antes otro se llamara así
    const exacto = hs.lista.find((h) => clave(h.nombre) === k);
    if (exacto)
        return [exacto.nombre, exacto.nombre === nombre ? "" : "corregido"];
    for (const [mal, bien] of Object.entries(hs.correcciones || {})) {
        if (deCasada(mal) !== deCasada(bien))
            continue; // una corrección vieja que mezclaba a dos personas
        if (clave(mal) === k)
            return [bien, bien === nombre ? "" : "corregido"];
    }
    for (const d of hs.dudosos || [])
        if (clave(d) === k)
            return [nombre, "revisar"];
    const pila = clave(nombre.split(" ")[0]);
    let mejor = null;
    for (const h of hs.lista) {
        if (deCasada(nombre) !== deCasada(h.nombre))
            continue;
        const total = ratio(k, clave(h.nombre)), p = ratio(pila, clave(h.nombre.split(" ")[0]));
        if (total >= 0.86 && p >= 0.75 && (!mejor || total > mejor[0]))
            mejor = [total, h.nombre];
    }
    if (mejor)
        return [mejor[1], "corregido"];
    for (const h of hs.lista)
        if (mismoNombre(nombre, h.nombre))
            return [h.nombre, "corregido"];
    return [nombre, "nuevo"];
}

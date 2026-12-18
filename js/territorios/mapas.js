// Las imágenes de los mapas de los territorios: se guardan en este dispositivo (IndexedDB), no en el navegador
// normal (no caben). Con En línea se suben cifradas aparte (nube.js), solo para quien lleva los territorios.
const BD = "atril-mapas", ALMACEN = "mapas";
let abierta = null;
function bd() {
    if (abierta)
        return abierta;
    abierta = new Promise((ok, mal) => {
        const r = indexedDB.open(BD, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => { abierta = null; mal(r.error); };
    });
    return abierta;
}
async function hacer(modo, fn) {
    const db = await bd();
    return new Promise((ok, mal) => {
        const tx = db.transaction(ALMACEN, modo);
        const r = fn(tx.objectStore(ALMACEN));
        tx.oncomplete = () => ok(r && "result" in r ? r.result : undefined);
        tx.onerror = () => mal(tx.error);
    });
}
/** Guarda solo aquí (lo usa En línea al bajar un mapa de los demás). */
export const guardarLocal = (nombre, blob) => hacer("readwrite", (s) => s.put(blob, nombre));
/** Guarda aquí y, si está En línea, lo sube para los demás que llevan los territorios. */
export async function guardar(nombre, blob) {
    await guardarLocal(nombre, blob);
    window.dispatchEvent(new CustomEvent("mapa-guardado", { detail: { nombre } }));
}
export const leer = (nombre) => hacer("readonly", (s) => s.get(nombre)).then((b) => b || null);
export const nombres = () => hacer("readonly", (s) => s.getAllKeys()).then((l) => l || []);
export const borrar = (nombre) => hacer("readwrite", (s) => s.delete(nombre));
export const borrarTodos = () => hacer("readwrite", (s) => s.clear());
/** Imágenes guardadas en este dispositivo para incluirlas en una copia manual. */
export async function imagenesParaCopia(referencias) {
    const imagenes = [];
    const guardadas = new Set(await nombres());
    for (const nombre of referencias) {
        if (!guardadas.has(nombre))
            continue;
        const blob = await leer(nombre);
        if (!(blob instanceof Blob))
            throw new Error("No se ha podido leer un mapa");
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binario = "";
        for (let i = 0; i < bytes.length; i += 0x8000)
            binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        imagenes.push({ nombre, tipo: blob.type || "image/png", datos: btoa(binario) });
    }
    return imagenes;
}
/** Recupera las imágenes de una copia sin borrar las demás imágenes locales. */
export async function recuperarImagenes(lista) {
    if (!Array.isArray(lista))
        throw new Error("Imágenes de la copia no válidas");
    const imagenes = lista.map((item) => {
        if (!item || typeof item.nombre !== "string" || !item.nombre || typeof item.tipo !== "string" ||
            typeof item.datos !== "string")
            throw new Error("Imagen de la copia no válida");
        const binario = atob(item.datos);
        const bytes = Uint8Array.from(binario, (c) => c.charCodeAt(0));
        return { nombre: item.nombre, blob: new Blob([bytes], { type: item.tipo }) };
    });
    await hacer("readwrite", (s) => { for (const imagen of imagenes)
        s.put(imagen.blob, imagen.nombre); });
    for (const imagen of imagenes)
        window.dispatchEvent(new CustomEvent("mapa-guardado", { detail: { nombre: imagen.nombre } }));
}
/** Carga una imagen (Blob) para dibujarla. */
export function imagen(blob) {
    return new Promise((ok, mal) => {
        const url = URL.createObjectURL(blob);
        const i = new Image();
        i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(url), 1000); };
        i.onerror = () => { URL.revokeObjectURL(url); mal(new Error("imagen no válida")); };
        i.src = url;
    });
}
/** El trozo de la imagen (recorte en fracciones 0-1) como PNG, con el número del territorio en una esquina. */
export async function recortar(blob, recorte = null) {
    const img = await imagen(blob);
    const r = recorte && recorte.w > 0.02 && recorte.h > 0.02 ? recorte : { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.round(r.x * img.naturalWidth), sy = Math.round(r.y * img.naturalHeight);
    const sw = Math.max(1, Math.round(r.w * img.naturalWidth)), sh = Math.max(1, Math.round(r.h * img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = sw;
    c.height = sh;
    c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return new Promise((ok) => c.toBlob(ok, "image/png"));
}
/** Los huecos de una hoja de mapas (la plantilla de siempre: 3 tarjetas una al lado de otra con la franja azul abajo).
 *  Devuelve un recorte (fracciones 0-1) por hueco, o null si la imagen no tiene esa forma. */
export async function huecos(blob, cuantos = 3) {
    const img = await imagen(blob);
    const W = 600, H = Math.max(1, Math.round((img.naturalHeight * W) / img.naturalWidth));
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    const azul = (x, y) => { const i = (y * W + x) * 4; return Math.abs(d[i] - 77) < 32 && Math.abs(d[i + 1] - 110) < 32 && Math.abs(d[i + 2] - 168) < 32; };
    const filas = [];
    for (let y = 0; y < H; y++) {
        let n = 0;
        for (let x = 0; x < W; x += 3)
            if (azul(x, y))
                n++;
        if (n > W / 3 / 2)
            filas.push(y);
    }
    const blanco = (x, y) => { const i = (y * W + x) * 4; return d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245; };
    let x0, x1, abajo;
    if (filas.length >= 3) {
        abajo = filas[filas.length - 1] + 1;
        const ym = filas[Math.floor(filas.length / 2)];
        x0 = 0;
        while (x0 < W && !azul(x0, ym))
            x0++;
        x1 = W - 1;
        while (x1 > 0 && !azul(x1, ym))
            x1--;
        if (x1 - x0 < W / 3)
            return null;
        cuantos = 3; // la plantilla siempre tiene 3 huecos (aunque alguno esté vacío)
    }
    else {
        // sin franja azul: lo que no es blanco, partido a partes iguales
        abajo = H;
        while (abajo > 1 && [...Array(60)].every((_, k) => blanco(Math.floor((k * W) / 60), abajo - 1)))
            abajo--;
        x0 = 0;
        x1 = W - 1;
        if (cuantos < 2)
            return null;
    }
    const ancho = (x1 - x0 + 1) / cuantos;
    const r = (v) => Math.round(v * 10000) / 10000;
    return [...Array(cuantos)].map((_, i) => ({ x: r((x0 + i * ancho + 1) / W), y: 0, w: r((ancho - 2) / W), h: r(Math.min(abajo, H) / H) }));
}
/** Busca en una tarjeta (ya recortada) el recuadro blanco del número, abajo a la derecha. Devuelve lo blanco de dentro
 *  {x,y,w,h} en píxeles (si no lo encuentra, uno nuevo donde suele estar, con nuevo: true). 1.0.70: busca el rectángulo de verdad (sus cuatro lados negros) en toda la
 *  esquina, no solo en una fila y una columna fijas; así no se equivoca si la tarjeta está un poco movida o si el
 *  número de antes es grande. */
export function recuadroNumero(g, W, H) {
    const d = g.getImageData(0, 0, W, H).data;
    const oscuro = (x, y) => { const i = (y * W + x) * 4; return d[i] + d[i + 1] + d[i + 2] < 260; };
    // lo de siempre (plantilla y tarjetas de Atril): x 76–92 %, y 78–87 %
    const porDefecto = { x: Math.round(W * 0.762), y: Math.round(H * 0.784), w: Math.round(W * 0.156), h: Math.round(H * 0.084), nuevo: true };
    const blanco = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H)
        return false; const i = (y * W + x) * 4; return d[i] > 232 && d[i + 1] > 232 && d[i + 2] > 232; };
    // un lado del recuadro: línea oscura con blanco justo por dentro (así no se confunde con lo oscuro del mapa)
    const dentro = (x, y, sx, sy) => { for (let k = 1; k <= 3; k++)
        if (blanco(x + sx * k, y + sy * k))
            return true; return false; };
    const x0 = Math.round(W * 0.45), y0 = Math.round(H * 0.55), y1 = Math.round(H * 0.97);
    const minL = W * 0.07, maxL = W * 0.4;
    // 1. los trozos de lado de arriba (blanco debajo) y de abajo (blanco encima)
    const arriba = [], abajo = [];
    /** @type {Array<[{ y: number, a: number, b: number }[], number]>} */
    const lados = [[arriba, 1], [abajo, -1]];
    for (const [lista, sy] of lados)
        for (let y = y0; y < y1; y++) {
            let ini = -1;
            for (let x = x0; x <= W; x++) {
                const o = x < W && oscuro(x, y) && dentro(x, y, 0, sy);
                if (o && ini < 0)
                    ini = x;
                else if (!o && ini >= 0) {
                    const l = x - ini;
                    if (l >= minL && l <= maxL && lista.length < 3000)
                        lista.push({ y, a: ini, b: x - 1 });
                    ini = -1;
                }
            }
        }
    const columna = (x, ya, yb, sx) => {
        let n = 0;
        for (let y = ya; y <= yb; y++) {
            let o = false;
            for (let k = -3; k <= 3 && !o; k++) {
                const xx = x + k;
                if (xx >= 0 && xx < W && oscuro(xx, y) && dentro(xx, y, sx, 0))
                    o = true;
            }
            if (o)
                n++;
        }
        return n >= (yb - ya - 1) * 0.6;
    };
    // 2. uno de arriba y otro de abajo iguales, con los lados verticales: un recuadro
    const cx = W * 0.84, cy = H * 0.822;
    let mejor = null;
    for (const t of arriba)
        for (const u of abajo) {
            const alto = u.y - t.y;
            if (alto < H * 0.035 || alto > H * 0.2)
                continue;
            const tol = Math.max(4, W * 0.015);
            if (Math.abs(t.a - u.a) > tol || Math.abs(t.b - u.b) > tol)
                continue;
            const ancho = t.b - t.a;
            if (alto > ancho * 1.6 || ancho > alto * 4)
                continue;
            const dist = Math.hypot((t.a + t.b) / 2 - cx, (t.y + u.y) / 2 - cy);
            if (mejor && dist >= mejor.dist)
                continue;
            if (!columna(Math.min(t.a, u.a), t.y, u.y, 1) || !columna(Math.max(t.b, u.b), t.y, u.y, -1))
                continue;
            mejor = { t, u, dist };
        }
    if (!mejor)
        return porDefecto;
    // 3. lo blanco de dentro del recuadro (justo entre las líneas)
    const { t, u } = mejor;
    const izq = Math.min(t.a, u.a), der = Math.max(t.b, u.b);
    return { x: izq, y: t.y + 1, w: der - izq + 1, h: u.y - t.y - 1 };
}
/** La tarjeta del territorio con otro número en su recuadro (para cuando cambia el número). Devuelve un PNG. */
export async function cambiarNumero(blob, recorte, numero) {
    const img = await imagen(await recortar(blob, recorte));
    const W = img.naturalWidth, H = img.naturalHeight;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const k = recuadroNumero(g, W, H);
    // se borra todo lo de dentro del recuadro (también restos del número de antes) y se escribe el nuevo, centrado
    const iw = k.w, ih = k.h;
    g.fillStyle = "#fff";
    g.fillRect(k.x, k.y, iw, ih);
    if (k.nuevo) {
        const gr = Math.max(2, Math.round(W * 0.003));
        g.lineWidth = gr;
        g.strokeStyle = "#111";
        g.strokeRect(k.x + gr / 2, k.y + gr / 2, iw - gr, ih - gr);
    }
    const txt = String(numero).padStart(2, "0");
    let tam = Math.round(ih * 0.48);
    g.font = `bold ${tam}px Arial, Helvetica, sans-serif`;
    const medida = g.measureText(txt).width;
    if (medida > iw * 0.8) {
        tam = Math.floor((tam * iw * 0.8) / medida);
        g.font = `bold ${tam}px Arial, Helvetica, sans-serif`;
    }
    g.fillStyle = "#111";
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    // centrado de verdad: con lo que mide la cifra por arriba y por abajo (no con «middle», que la deja baja o alta)
    const m = g.measureText(txt), arriba = m.actualBoundingBoxAscent || tam * 0.72, abajo = m.actualBoundingBoxDescent || 0;
    g.fillText(txt, k.x + k.w / 2, k.y + k.h / 2 + (arriba - abajo) / 2);
    return new Promise((ok) => c.toBlob(ok, "image/png"));
}
// ---------------------------------------------------------------- el QR de la tarjeta (1.0.72)
// Las tarjetas llevan un QR que abre Google Maps en el territorio: de ahí se saca dónde está, para el plano.
const base = new URL("../../", import.meta.url).href;
let libJsQr = null;
function jsQr() {
    if (window.jsQR)
        return Promise.resolve(window.jsQR);
    libJsQr ||= new Promise((ok, mal) => {
        const s = document.createElement("script");
        s.src = base + "vendor/jsQR.js";
        s.onload = () => ok(window.jsQR);
        s.onerror = () => { libJsQr = null; mal(new Error("jsQR")); };
        document.head.appendChild(s);
    });
    return libJsQr;
}
/** El texto del QR de una imagen (o ""). Mira la imagen entera y, si no, cada esquina ampliada. */
export async function leerQr(blob) {
    const img = await imagen(blob);
    const W = img.naturalWidth, H = img.naturalHeight;
    // 1. lo que trae el navegador (Android, Mac), que es rápido
    if ("BarcodeDetector" in window) {
        try {
            const r = await new window.BarcodeDetector({ formats: ["qr_code"] }).detect(img);
            if (r && r[0] && r[0].rawValue)
                return r[0].rawValue;
        }
        catch (e) { /* sigue con jsQR */ }
    }
    const leer = await jsQr();
    const probar = (sx, sy, sw, sh, max) => {
        const k = Math.min(1, max / Math.max(sw, sh)) || 1;
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(sw * k));
        c.height = Math.max(1, Math.round(sh * k));
        const g = c.getContext("2d", { willReadFrequently: true });
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height);
        const r = leer(d.data, c.width, c.height, { inversionAttempts: "dontInvert" });
        return r && r.data ? r.data : "";
    };
    // la imagen entera; luego abajo a la izquierda (donde va en las tarjetas) y las demás esquinas
    const trozos = [[0, 0, W, H, 1400], [0, H * 0.5, W * 0.55, H * 0.5, 900], [W * 0.45, H * 0.5, W * 0.55, H * 0.5, 900], [0, 0, W * 0.55, H * 0.55, 900], [W * 0.45, 0, W * 0.55, H * 0.55, 900]];
    for (const [x, y, w, h, m] of trozos) {
        const s = probar(x, y, w, h, m);
        if (s)
            return s;
    }
    return "";
}

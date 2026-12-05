// Las imágenes de los mapas de los territorios: se guardan en este dispositivo (IndexedDB), no en el navegador
// normal (no caben). Con En línea se suben cifradas aparte (nube.js), solo para quien lleva los territorios.
const BD = "atril-mapas", ALMACEN = "mapas";
let abierta = null;
function bd() {
  if (abierta) return abierta;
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
  c.width = sw; c.height = sh;
  c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}

/** Los huecos de una hoja de mapas (la plantilla de siempre: 3 tarjetas una al lado de otra con la franja azul abajo).
 *  Devuelve un recorte (fracciones 0-1) por hueco, o null si la imagen no tiene esa forma. */
export async function huecos(blob, cuantos = 3) {
  const img = await imagen(blob);
  const W = 600, H = Math.max(1, Math.round((img.naturalHeight * W) / img.naturalWidth));
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const azul = (x, y) => { const i = (y * W + x) * 4; return Math.abs(d[i] - 77) < 32 && Math.abs(d[i + 1] - 110) < 32 && Math.abs(d[i + 2] - 168) < 32; };
  const filas = [];
  for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x += 3) if (azul(x, y)) n++; if (n > W / 3 / 2) filas.push(y); }
  const blanco = (x, y) => { const i = (y * W + x) * 4; return d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245; };
  let x0, x1, abajo;
  if (filas.length >= 3) {
    abajo = filas[filas.length - 1] + 1;
    const ym = filas[Math.floor(filas.length / 2)];
    x0 = 0; while (x0 < W && !azul(x0, ym)) x0++;
    x1 = W - 1; while (x1 > 0 && !azul(x1, ym)) x1--;
    if (x1 - x0 < W / 3) return null;
    cuantos = 3;                           // la plantilla siempre tiene 3 huecos (aunque alguno esté vacío)
  } else {
    // sin franja azul: lo que no es blanco, partido a partes iguales
    abajo = H; while (abajo > 1 && [...Array(60)].every((_, k) => blanco(Math.floor((k * W) / 60), abajo - 1))) abajo--;
    x0 = 0; x1 = W - 1;
    if (cuantos < 2) return null;
  }
  const ancho = (x1 - x0 + 1) / cuantos;
  const r = (v) => Math.round(v * 10000) / 10000;
  return [...Array(cuantos)].map((_, i) => ({ x: r((x0 + i * ancho + 1) / W), y: 0, w: r((ancho - 2) / W), h: r(Math.min(abajo, H) / H) }));
}

/** Busca en una tarjeta (ya recortada) el recuadro blanco del número, abajo a la derecha. Devuelve {x,y,w,h} en píxeles. */
function recuadroNumero(g, W, H) {
  const d = g.getImageData(0, 0, W, H).data;
  const oscuro = (x, y) => { const i = (y * W + x) * 4; return d[i] + d[i + 1] + d[i + 2] < 200; };
  const blanco = (x, y) => { const i = (y * W + x) * 4; return d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235; };
  // lo de siempre (plantilla y tarjetas de Atril): x 76–92 %, y 78–87 %
  let caja = { x: Math.round(W * 0.762), y: Math.round(H * 0.784), w: Math.round(W * 0.156), h: Math.round(H * 0.084) };
  // afinarlo buscando el borde negro en la fila y la columna del centro de esa zona
  // (por encima de las cifras y a la izquierda de ellas, para no tropezar con el número que ya hay)
  const cy = Math.round(H * 0.80), cx = Math.round(W * 0.84), vx = Math.round(W * 0.775);
  if (blanco(cx, cy) && blanco(vx, cy)) {
    let l = cx; while (l > W * 0.6 && !oscuro(l, cy)) l--;
    let r = cx; while (r < W - 1 && !oscuro(r, cy)) r++;
    let t = cy; while (t > H * 0.6 && !oscuro(vx, t)) t--;
    let b = cy; while (b < H - 1 && !oscuro(vx, b)) b++;
    if (r - l > W * 0.08 && r - l < W * 0.3 && b - t > H * 0.04 && b - t < H * 0.2) caja = { x: l, y: t, w: r - l, h: b - t };
  }
  return caja;
}
/** La tarjeta del territorio con otro número en su recuadro (para cuando cambia el número). Devuelve un PNG. */
export async function cambiarNumero(blob, recorte, numero) {
  const img = await imagen(await recortar(blob, recorte));
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const k = recuadroNumero(g, W, H);
  const borde = Math.max(2, Math.round(k.w * 0.03));
  g.fillStyle = "#fff";
  g.fillRect(k.x + borde, k.y + borde, k.w - 2 * borde, k.h - 2 * borde);
  g.fillStyle = "#111";
  g.font = `bold ${Math.round(k.h * 0.44)}px Arial, Helvetica, sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(String(numero).padStart(2, "0"), k.x + k.w / 2, k.y + k.h / 2 + 1);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}

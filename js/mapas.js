// Las imágenes de los mapas de los territorios: se guardan en este dispositivo (IndexedDB), no en el navegador
// normal (no caben) ni en En línea. Qué territorios hay en cada imagen sí se comparte (S.datos.territorios.mapas).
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
export const guardar = (nombre, blob) => hacer("readwrite", (s) => s.put(blob, nombre));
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

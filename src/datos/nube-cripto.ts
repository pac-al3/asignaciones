// Operaciones criptográficas de En línea. Los formatos p1, r1, z1 y j1 se conservan.
const ALFA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // sin letras que se confunden (I, L, O, 0, 1)
export function nuevoCodigo() {
  const r = crypto.getRandomValues(new Uint8Array(20));
  const c = [...r].map((x) => ALFA[x % ALFA.length]).join("");
  return c!.match(/.{4}/g)!.join("-");
}
export const limpiarCodigo = (c: string | null | undefined) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
export const codigoValido = (c: string | null | undefined) => limpiarCodigo(c).length === 20;
const enc = new TextEncoder(), dec = new TextDecoder();
export async function huella(codigo: string) {
  const h = await crypto.subtle.digest("SHA-256", enc.encode("atril-id:" + limpiarCodigo(codigo)));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function claveDe(codigo: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(limpiarCodigo(codigo)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode("atril-clave-v1"), iterations: 150000, hash: "SHA-256" },
    k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export const b64 = (u8: Uint8Array) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
export const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function comprimir(u8: Uint8Array<ArrayBuffer>, como: "c" | "d") {
  const s = new Blob([u8]).stream().pipeThrough(como === "c" ? new CompressionStream("gzip") : new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export async function cifrarConClave(valor: unknown, key: CryptoKey) {
  let datos = enc.encode(JSON.stringify(valor ?? null));
  const z = typeof CompressionStream !== "undefined";
  if (z) datos = await comprimir(datos, "c");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, datos));
  const todo = new Uint8Array(12 + ct.length); todo.set(iv); todo.set(ct, 12);
  return (z ? "z1:" : "j1:") + b64(todo);
}
export async function descifrarConClave(txt: string, key: CryptoKey) {
  const [tipo, resto] = [txt.slice(0, 3), txt.slice(3)];
  const todo = deB64(resto);
  let datos = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: todo.subarray(0, 12) }, key, todo.subarray(12)));
  if (tipo === "z1:") datos = await comprimir(datos, "d");
  return JSON.parse(dec.decode(datos));
}


export async function claveDeContrasena(contrasena: string, sal: Uint8Array<ArrayBuffer>) {
  const k = await crypto.subtle.importKey("raw", enc.encode(String(contrasena)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sal, iterations: 310000, hash: "SHA-256" },
    k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const RSA = { name: "RSA-OAEP", hash: "SHA-256" };
export async function nuevasLlaves() {
  const k = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["encrypt", "decrypt"]);
  return { pub: b64(new Uint8Array(await crypto.subtle.exportKey("spki", k.publicKey))),
    priv: b64(new Uint8Array(await crypto.subtle.exportKey("pkcs8", k.privateKey))) };
}
/** La llave pública que corresponde a una privada (1.0.196: al recuperar la cuenta en un dispositivo que aún tiene la suya). */
export async function publicaDe(priv: string) {
  const k = await crypto.subtle.importKey("pkcs8", deB64(priv), RSA, true, ["decrypt"]);
  const { kty, n, e } = await crypto.subtle.exportKey("jwk", k);
  const p = await crypto.subtle.importKey("jwk", { kty, n, e } as JsonWebKey, RSA, true, ["encrypt"]);
  return b64(new Uint8Array(await crypto.subtle.exportKey("spki", p)));
}
/** Cierra un texto para quien tiene esa llave pública (solo lo abre su llave privada). */
export async function cerrarPara(pub: string, texto: string) {
  const k = await crypto.subtle.importKey("spki", deB64(pub), RSA, false, ["encrypt"]);
  return "r1:" + b64(new Uint8Array(await crypto.subtle.encrypt(RSA, k, enc.encode(texto))));
}
export async function abrirCon(priv: string, datos: string) {
  const k = await crypto.subtle.importKey("pkcs8", deB64(priv), RSA, false, ["decrypt"]);
  return dec.decode(await crypto.subtle.decrypt(RSA, k, deB64(String(datos).replace(/^r1:/, ""))));
}

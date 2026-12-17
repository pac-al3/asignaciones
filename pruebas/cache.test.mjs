// @ts-check
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";

const raiz = new URL("../", import.meta.url);

async function modulosEn(carpeta, prefijo = "js/") {
  const entradas = await readdir(carpeta, { withFileTypes: true });
  const encontrados = await Promise.all(entradas.map(async (entrada) => {
    const ruta = prefijo + entrada.name;
    if (entrada.isDirectory()) return modulosEn(new URL(entrada.name + "/", carpeta), ruta + "/");
    return entrada.isFile() && entrada.name.endsWith(".js") ? [ruta] : [];
  }));
  return encontrados.flat();
}

test("la caché sin conexión incluye los módulos y todos sus archivos existen", async () => {
  const sw = await readFile(new URL("sw.js", raiz), "utf8");
  const lista = sw.match(/const ARCHIVOS = \[([\s\S]*?)\];/);
  assert.ok(lista, "Falta la lista de archivos del service worker");
  const archivos = Array.from(lista[1].matchAll(/"([^"]+)"/g), (m) => m[1]);
  const modulos = await modulosEn(new URL("js/", raiz));
  for (const modulo of modulos) assert.ok(archivos.includes(modulo), `Falta ${modulo} en la caché`);
  for (const archivo of archivos) await access(new URL(archivo, raiz));
});

test("la versión de la app coincide con la de la caché", async () => {
  const config = await readFile(new URL("js/config.js", raiz), "utf8");
  const sw = await readFile(new URL("sw.js", raiz), "utf8");
  const version = config.match(/export const VERSION = "([^"]+)";/)?.[1];
  assert.ok(version);
  assert.equal(sw.match(/const VERSION = "([^"]+)";/)?.[1], version);
});

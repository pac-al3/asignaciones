// GitHub pasa las pruebas del navegador en grupos a la vez: que no se quede ninguna fuera ni se repita.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const web = readFileSync(new URL("./web_test.py", import.meta.url), "utf8").replace(/\r\n/g, "\n");
/** @type {Record<string, string[]>} */
const grupos = JSON.parse(readFileSync(new URL("./grupos.json", import.meta.url), "utf8"));
const lista = web.slice(web.indexOf("\nPRUEBAS = {"), web.indexOf("\n}\nGRUPOS"));
const pruebas = [...lista.matchAll(/^ {4}"(\w+)": (\w+),$/gm)];

test("grupos: cada prueba del navegador está en un grupo y solo en uno", () => {
  assert.ok(pruebas.length > 40);
  assert.deepEqual(Object.values(grupos).flat().sort(), pruebas.map((m) => m[1]).sort());
});

test("grupos: cada función de prueba de web_test.py está en la lista", () => {
  const funciones = [...web.matchAll(/^async def (\w+)\(b\):/gm)].map((m) => m[1]);
  assert.deepEqual(funciones.filter((f) => !pruebas.some((m) => m[2] === f)), []);
});

test("grupos: las pruebas que necesitan En línea van en sus grupos (los que empiezan por «enlinea»)", () => {
  const funciones = web.split(/^(?=async def |def )/m).filter((f) => /if not mock_listo\(\):\n\s+print\(.*SALTADO/.test(f)).map((f) => f.match(/def (\w+)/)?.[1]);
  assert.deepEqual(pruebas.filter((m) => funciones.includes(m[2])).map((m) => m[1]).sort(), Object.keys(grupos).filter((g) => g.startsWith("enlinea")).flatMap((g) => grupos[g]).sort());
});

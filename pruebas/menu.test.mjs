// 1.0.111 El orden del menú y los permisos por tareas (se lee el código, sin navegador).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const mas = readFileSync(new URL("../js/aplicacion/mas.js", import.meta.url), "utf8");
const nube = readFileSync(new URL("../js/datos/nube.js", import.meta.url), "utf8");
const esquema = readFileSync(new URL("../nube/esquema.sql", import.meta.url), "utf8");

const claves = (txt, desde, hasta) => {
  const trozo = txt.slice(txt.indexOf(desde), txt.indexOf(hasta, txt.indexOf(desde)));
  return [...trozo.matchAll(/^\s*\[?"?(\w+)"?[:,]/gm)].map((m) => m[1]);
};

test("Coordinación y Estadísticas van las últimas, justo encima de «Más» (menú)", () => {
  const l = claves(app, "const PAGINAS = {", "\n};");
  const i = l.indexOf("mas");
  assert.deepEqual(l.slice(i - 2, i + 1), ["coordinacion", "estadisticas", "mas"]);
  assert.equal(l[i + 1], "mishoras", "«Mis horas», abajo del todo (1.0.166)");
});

test("…y también en «Todos los apartados»", () => {
  const l = claves(mas, "function apartados", "export function abrirApartados");
  // 1.0.166: después solo va lo personal, en su propio grupo
  assert.deepEqual(l.slice(-3), ["coordinacion", "estadisticas", "mishoras"]);
});

test("todos los apartados de Preparar tienen sus opciones en el lateral", () => {
  for (const f of ["reunion/hojitas", "servicios/servicios", "territorios/territorios", "discursos/discursos", "predicacion/ppoc"]) {
    const txt = readFileSync(new URL(`../js/${f}.js`, import.meta.url), "utf8");
    assert.match(txt, /cont = conLateral\(cont, opciones\w+\(/, `${f} no tiene lateral`);
  }
});

test("Discursos y Predicación pública son permisos aparte, también en el servidor", () => {
  const m = nube.match(/export const TAREAS = (\[[^\]]+\])/);
  const tareas = JSON.parse(m[1]);
  assert.ok(tareas.includes("discursos") && tareas.includes("ppoc"));
  for (const k of tareas) assert.match(app, new RegExp(`\\n\\s*${k}: \\{ titulo:`), `falta el perfil ${k}`);
  const reglas = [...esquema.matchAll(/p_perfil !~ '([^']+)'/g)].map((x) => new RegExp(x[1]));
  assert.ok(reglas.length >= 3);
  for (const r of reglas) {
    assert.ok(r.test("discursos"), r.source);
    assert.ok(r.test("reunion+discursos"), r.source);
    assert.ok(r.test("ppoc"), r.source);
    assert.ok(r.test("horas") && r.test("ppoc+horas"), r.source);
    assert.ok(!r.test("reunion+otra"), r.source);
  }
});

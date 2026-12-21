// 1.0.111 El orden del menú y los permisos por tareas (se lee el código, sin navegador).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const mas = readFileSync(new URL("../js/aplicacion/mas.js", import.meta.url), "utf8");
const nube = readFileSync(new URL("../js/datos/nube.js", import.meta.url), "utf8");
const ppoc = readFileSync(new URL("../js/predicacion/ppoc.js", import.meta.url), "utf8");
const ui = readFileSync(new URL("../js/comun/ui.js", import.meta.url), "utf8");
const esquema = readFileSync(new URL("../nube/esquema.sql", import.meta.url), "utf8");

const claves = (txt, desde, hasta) => {
  const trozo = txt.slice(txt.indexOf(desde), txt.indexOf(hasta, txt.indexOf(desde)));
  return [...trozo.matchAll(/^\s*\[?"?(\w+)"?[:,]/gm)].map((m) => m[1]);
};

test("Coordinación y Estadísticas van las últimas, justo encima de «Más» (menú)", () => {
  const l = claves(app, "const PAGINAS = {", "\n};");
  const i = l.indexOf("mas");
  assert.deepEqual(l.slice(i - 2, i + 1), ["coordinacion", "estadisticas", "mas"]);
});

test("…y también en «Todos los apartados»", () => {
  const l = claves(mas, "function apartados", "export function abrirApartados");
  assert.deepEqual(l.slice(-2), ["coordinacion", "estadisticas"]);
});

test("Predicación pública integra su menú con las opciones de la barra", () => {
  const accion = ppoc.match(/class="btn icono-solo" data-a="([^"]+)" title="\$\{esc\(t\("Más opciones"\)/)?.[1];
  assert.ok(accion, "no se encuentra el botón «Más opciones» de Predicación pública");
  assert.ok(ui.includes(`b.dataset.a === "${accion}"`), `el menú común no recoge la acción «${accion}»`);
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
    assert.ok(!r.test("reunion+otra"), r.source);
  }
});

// @ts-check
// 1.0.143 Reunión fin de semana (sin navegador). Datos inventados.
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const F = await import("../js/comun/finde.js");

test("finde: el número de La Atalaya de cada mes es el de dos meses antes", () => {
  assert.equal(F.numeroAtalaya(2026, 12), "202610");
  assert.equal(F.numeroAtalaya(2027, 1), "202611");
  assert.equal(F.numeroAtalaya(2027, 2), "202612");
});

test("finde: los temas de jw.org se leen con su semana, en castellano y valenciano", () => {
  const de = (/** @type {string[]} */ ...titulos) => ({ files: { X: { MP3: titulos.map((title, i) => ({ title, docid: 100 + i })) } } });
  assert.deepEqual(F.temasDeNumero(de("Uno (7-13 de diciembre)", "Dos (28 de diciembre de 2026-3 de enero de 2027)", "Tres (30 de noviembre-6 de diciembre)", "Biografía sin semana"), "202610"),
    { "2026-12-09": { t: "Uno", d: 100 }, "2026-12-02": { t: "Tres", d: 102 }, "2026-12-30": { t: "Dos", d: 101 } });
  assert.deepEqual(F.temasDeNumero(de("Un (del 7 al 13 de desembre)", "Dos (de l'11 al 17 de gener de 2027)"), "202610"),
    { "2026-12-09": { t: "Un", d: 100 }, "2027-01-13": { t: "Dos", d: 101 } });
  for (const malo of [null, {}, { files: null }, { files: { S: { MP3: "x" } } }, de("Raro (31-6 de febrero)")]) assert.deepEqual(F.temasDeNumero(malo, "202610"), {});
});

test("finde: el conductor de siempre vale desde su semana; un día suelto manda", () => {
  /** @type {any} */ const cfg = {};
  F.ponerConductorFijo(cfg, "Pepe Prueba", "2026-12-02");
  F.ponerConductorFijo(cfg, "Luis Ejemplo", "2026-12-16");
  assert.equal(F.conductorAtalaya(cfg, "2026-11-25"), "");
  assert.equal(F.conductorAtalaya(cfg, "2026-12-09"), "Pepe Prueba");
  assert.equal(F.conductorAtalaya(cfg, "2027-01-06"), "Luis Ejemplo");
  F.ponerFinde(cfg, "2026-12-09", "conductor", "Otro Hermano");
  assert.equal(F.conductorAtalaya(cfg, "2026-12-09"), "Otro Hermano");
  F.ponerFinde(cfg, "2026-12-09", "conductor", "");
  assert.deepEqual(cfg.finde.semanas, {});
  F.ponerConductorFijo(cfg, "", "2026-12-23");
  assert.equal(F.conductorAtalaya(cfg, "2026-12-30"), "");
});

test("finde: el discurso sale de Discursos, el del día de la reunión primero", () => {
  /** @type {any} */ const cfg = { dia_finde: 6, discursos: { dados: [{ id: "a", f: "2026-12-12", n: 1, o: "A" }, { id: "b", f: "2026-12-13", n: 2, o: "B" }, { id: "c", f: "2026-12-19", n: 3, o: "C" }] } };
  assert.equal(F.discursoFinde(cfg, "2026-12-09")?.id, "b");
  assert.equal(F.discursoFinde(cfg, "2026-12-16")?.id, "c");
  assert.equal(F.discursoFinde(cfg, "2026-12-23"), null);
  assert.equal(F.discursoFinde({}, "2026-12-23"), null);
});

test("finde: quien conduce o da el discurso no puede leer; al cambiar un nombre, cambia aquí", () => {
  /** @type {any} */ const cfg = { discursos: { dados: [{ id: "a", f: "2026-12-12", n: 1, o: "Ana Orador" }] } };
  F.ponerConductorFijo(cfg, "José Pérez", "2026-12-02");
  assert.ok(F.ocupadoFinde(cfg, "2026-12-09", "Jose Perez") && F.ocupadoFinde(cfg, "2026-12-09", "Ana Orador"));
  assert.ok(!F.ocupadoFinde(cfg, "2026-12-09", "Luis Ejemplo"));
  F.renombrarFinde(cfg, "José Pérez", "José Pérez Gil");
  assert.equal(F.conductorAtalaya(cfg, "2026-12-09"), "José Pérez Gil");
});

// @ts-check
// 1.0.199 «La reunión va en hora» (sin navegador). Datos inventados.
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const H = await import("../js/comun/en-hora.js");
const { horario } = await import("../js/comun/horario.js");

const semana = { tesoros: [{ titulo: "1. Discurso", min: 10 }, { titulo: "2. Busquemos perlas escondidas", min: 10 }, { titulo: "3. Lectura de la Biblia", min: 4 }],
  maestros: [{ titulo: "4. Empiece conversaciones", min: 3 }, { titulo: "5. Haga revisitas", min: 4 }], vida: [{ titulo: "7. Necesidades", min: 15 }], estudio: { titulo: "8. Estudio", min: 30 } };
const parte = (/** @type {string} */ id, /** @type {string} */ tit, sec = "") => ({ id, tit, sec, min: 1 });
const items = [parte("cancion1", "Canción 1"), parte("intro", "Introducción"), ...semana.tesoros.map((p, i) => parte(`tesoros:${i}`, p.titulo)),
  ...semana.maestros.map((p, i) => parte(`maestros:${i}`, p.titulo)), parte("cancion2", "Canción 2"), parte("vida:0", "Necesidades"), parte("estudio", "Estudio"), parte("conclusion", "Conclusión"), parte("cancion3", "Canción 3")];
const ts = H.tramos(items, horario(semana, "00:00"));
const n = (/** @type {string} */ id) => ts.findIndex((x) => x.id === id);

test("en hora: el minuto de consejo cuenta como parte del estudiante", () => {
  const x = ts[n("tesoros:2")];
  assert.equal(x.tipo, "lectura"); assert.equal(x.dura, 300);
  assert.equal(H.retraso(x, x.ini + 280, 280), 0);
  assert.equal(H.retraso(x, x.ini + 420, 420), 120);
});
test("en hora: empezar tarde, pasarse e ir por delante", () => {
  const x = ts[n("tesoros:0")];
  assert.equal(H.retraso(x, x.ini + 180, 0), 180);          // la parte empieza 3 minutos tarde
  assert.equal(H.retraso(x, x.ini + 180 + 700, 700), 280);  // y además se pasa 100 segundos
  assert.equal(H.retraso(x, x.ini - 120, 0), -120);
  assert.equal(H.enMinutos(59), 0); assert.equal(H.enMinutos(-59), 0); assert.equal(H.enMinutos(185), 3);
});
test("en hora: se propone acortar una sola parte y, si no basta, varias; nunca a los estudiantes", () => {
  assert.deepEqual(H.recortes(ts, n("tesoros:0"), 0, 3), { partes: [{ id: "estudio", tit: "Estudio", min: 3 }], faltan: 0 });
  assert.deepEqual(H.recortes(ts, n("cancion2"), 0, 7).partes.map((x) => [x.id, x.min]), [["vida:0", 2], ["estudio", 5]]);
  const todo = H.recortes(ts, n("intro"), 0, 20);
  assert.deepEqual(todo.partes.map((x) => x.id), ["tesoros:1", "vida:0", "estudio", "conclusion"]); assert.equal(todo.faltan, 9);
  // en el estudio, a falta de 3 minutos, solo se pueden quitar 2
  assert.deepEqual(H.recortes(ts, n("estudio"), 27 * 60, 3).partes.map((x) => [x.id, x.min]), [["estudio", 2], ["conclusion", 1]]);
  assert.deepEqual(H.recortes(ts, n("cancion3"), 0, 3), { partes: [], faltan: 3 });
});
test("en hora: qué partes suelen pasarse, sin contar un toque de más, y sin crecer sin fin", () => {
  /** @type {any} */ let t;
  const hechos = new Map([["tesoros:1", 780], ["vida:0", 900], ["intro", 2], ["maestros:0", 400], ["cancion3", 5000]]);
  const m = H.medir(ts, hechos, 200);
  assert.deepEqual(m.p, { perlas: [180], maestros: [160], vida: [0] });
  t = H.guardarMedida(t, "2026-12-02", "entre", m); t = H.guardarMedida(t, "2026-12-09", "entre", m);
  assert.deepEqual(H.suelenPasarse(t, "entre").partes, []);  // con dos reuniones aún no se dice
  t = H.guardarMedida(t, "2026-12-16", "entre", { r: 0, p: { perlas: [10], maestros: [0], vida: [0] } });
  const r = H.suelenPasarse(t, "entre");
  assert.deepEqual([r.reuniones, r.tarde], [3, 2]);
  assert.deepEqual(r.partes, [{ tipo: "perlas", veces: 2, de: 3, min: 3 }, { tipo: "maestros", veces: 2, de: 3, min: 3 }]);
  assert.equal(H.suelenPasarse(t, "finde").reuniones, 0); assert.deepEqual(H.suelenPasarse(undefined, "entre").partes, []);
  for (let i = 10; i < 40; i++) t = H.guardarMedida(t, `2027-01-${i}`, "finde", m);
  assert.equal(Object.keys(t).length, 20); assert.ok(t["2027-01-39"] && !t["2026-12-02"]);
  assert.deepEqual(H.pasadas(ts, hechos).map((x) => x.min), [3, 2, 78]);
});

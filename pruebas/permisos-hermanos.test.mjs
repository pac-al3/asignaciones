// @ts-check
// 1.0.164 Qué ve de los hermanos cada tarea (sin navegador).
import "./entorno.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const N = await import("../js/datos/nube.js");
const P = await import("../js/hermanos/permisos-hermanos.js");

test("sin límites (responsable, «todo» o por su cuenta) se ve la ficha entera", () => {
  for (const x of [null, [...N.TAREAS]]) {
    const a = P.accesoDe(x);
    assert.ok(a.todo && a.privilegios && a.partes);
    assert.equal(a.secciones.length, 8);
  }
});
test("quien lleva solo la predicación pública: disponibilidad y días de salida", () => {
  const a = P.accesoDe(["ppoc"]);
  assert.deepEqual(a.secciones, ["ppoc"]);
  assert.equal(a.asignaciones, false);
  for (const k of ["reunion", "hojitas", "servicios", "discursos"]) assert.equal(P.accesoDe(["ppoc", k]).asignaciones, true, k);
  assert.equal(P.conLoMio(a).asignaciones, false);
  assert.ok(!a.todo && !a.privilegios && !a.partes);
});
test("«Quién es» (privilegio, situación) no se abre con ninguna tarea suelta, y cada tarea tiene su texto", () => {
  for (const k of N.TAREAS) {
    const a = P.accesoDe([k]);
    assert.ok(!a.todo && !a.secciones.includes("quien"), k);
    assert.ok(P.TEXTO_HERMANOS[k], k);
  }
  assert.ok(!P.accesoDe(N.TAREAS.slice(1)).secciones.includes("quien"));
});
test("dos tareas suman lo de las dos", () => {
  assert.deepEqual(P.accesoDe(["territorios", "ppoc"]).secciones, ["contacto", "ppoc"]);
});
test("en su propia ficha, cada uno pone su disponibilidad y sus días de predicación, y nada más", () => {
  assert.deepEqual(P.accesoDe(["servicios"]).cambia, []);
  assert.deepEqual(P.accesoDe(["servicios", "discursos"]).cambia, ["cuando", "finde"]);
  assert.deepEqual(P.conLoMio(P.accesoDe(["servicios"])).cambia, ["cuando", "ppoc"]);
  assert.deepEqual(P.conLoMio(P.accesoDe(["horas"])).secciones, ["cuando", "ppoc"]);
  assert.deepEqual(P.conLoMio(P.accesoDe(["territorios"])).secciones, ["cuando", "contacto", "ppoc"]);
});

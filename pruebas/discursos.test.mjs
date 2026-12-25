// @ts-check
// 1.0.90 Discursos: leer bosquejos y oradores, y qué bosquejo conviene. node --test pruebas/
import "./entorno.mjs";
import * as X from "../js/discursos/discursos-datos.js";
import test from "node:test";
import assert from "node:assert/strict";
const D = await import("../js/discursos-datos.js");

test("discursos: una lista de bosquejos en texto", () => {
  const txt = "Lista de bosquejos\n1. Primer tema de prueba\n2 Segundo tema de prueba\nNº 3 – Tercer tema\n4) Cuarto tema\n";
  assert.deepEqual(D.bosquejosDeTexto(txt).map((x) => x.n), [1, 2, 3, 4]);
  assert.equal(D.bosquejosDeTexto(txt)[2].t, "Tercer tema");
});
test("discursos: un solo bosquejo toma el número del archivo y el título de la primera línea", () => {
  const txt = "TEMA INVENTADO PARA LA PRUEBA\nI. Introducción\nA. Punto uno\n1. Algo\n2. Otra cosa\nmás texto del bosquejo largo para que no parezca lista\nmás texto\nmás texto\n";
  assert.deepEqual(D.bosquejosDeTexto(txt, "S-34_S_012_r24.pdf"), [{ n: 12, t: "TEMA INVENTADO PARA LA PRUEBA" }]);
  assert.equal(D.numeroDeNombre("045 Tema.docx"), 45);
});
test("discursos: rtf, docx y braille pasan a texto", () => {
  assert.match(D.textoRtf("{\\rtf1{\\fonttbl{\\f0 Arial;}}\\f0 7. T\\'edtulo de prueba\\par 8. Otro\\par}"), /7\. Título de prueba\n8\. Otro/);
  assert.equal(D.textoDocx("<w:p><w:r><w:t>9. Uno</w:t></w:r></w:p><w:p><w:r><w:t>10. Dos &amp; tres</w:t></w:r></w:p>").trim(), "9. Uno\n10. Dos & tres");
  assert.equal(D.textoBrl("#ab .tema"), "12 Tema");
});
test("discursos: tablas de la congregación (tres formas)", () => {
  const a = D.leerTabla([["Nº", "Título", "Hermanos", "Última vez"], ["5", "Tema cinco", "Ana Prueba, Luis Prueba", "14/03/2025"], ["6", "Tema seis", "Luis Prueba", ""]]);
  assert.deepEqual(a.bosquejos, [{ n: 5, t: "Tema cinco" }, { n: 6, t: "Tema seis" }]);
  assert.deepEqual(a.oradores.find((o) => o.nombre === "Luis Prueba").nums, [5, 6]);
  assert.deepEqual(a.dados, [{ f: "2025-03-14", n: 5, o: "" }]);
  const b = D.leerTabla([["Nombre", "Teléfono", "Bosquejos"], ["Pedro Prueba", "600 11 22 33", "3, 17, 120"]]);
  assert.deepEqual(b.oradores, [{ nombre: "Pedro Prueba", cong: "", nums: [3, 17, 120] }]);
  const c = D.leerTabla([["", "1", "2", "3", "4", "5"], ["Juan Prueba", "x", "", "x", "", "01/02/2024"]]);
  assert.deepEqual(c.oradores[0].nums, [1, 3, 5]);
  assert.deepEqual(c.dados, [{ f: "2024-02-01", n: 5, o: "Juan Prueba" }]);
});
test("discursos: recomienda los que hace más tiempo que no se dan y avisa", () => {
  const d = D.vacio();
  D.anadirBosquejos(d, [1, 2, 3, 4].map((n) => ({ n, t: "Tema " + n })));
  D.anadirOradores(d, [{ nombre: "Juan Prueba", nums: [1, 2, 3] }, { nombre: "Pedro Prueba", nums: [2] }]);
  D.anadirDados(d, [{ f: "2026-06-01", n: 1, o: "Pedro Prueba" }, { f: "2024-01-01", n: 2, o: "Juan Prueba" }, { f: "2027-01-10", n: 3, o: "Pedro Prueba" }]);
  const r = D.recomendar(d, "Juan Prueba", { hoy: "2026-12-16" });
  assert.deepEqual(r.map((x) => x.n), [2, 1]);       // el 3 ya está programado; el 2 hace más que no se da
  assert.equal(r[0].yaLoDio, true);
  const av = D.avisos(d, { n: 1, o: "Juan Prueba", f: "2026-12-20" }, "2026-12-16");
  assert.ok(av.some((a) => a.nivel === "rojo" && /hace \{m\} meses/.test(a.k)));
  const av3 = D.avisos(d, { n: 3, o: "Juan Prueba", f: "2026-12-20" }, "2026-12-16");
  assert.ok(av3.some((a) => /Ya está programado/.test(a.k)));
  assert.ok(D.avisos(d, { n: 4, o: "Pedro Prueba", f: "2026-12-20" }, "2026-12-16").some((a) => /no tiene apuntado/.test(a.k)));
  assert.deepEqual(D.quienLoTiene(d, 2, "2026-12-16").map((x) => x.o.nombre), ["Pedro Prueba", "Juan Prueba"]);
});
test("discursos: oradores pegados o de un PDF/Word", () => {
  const a = D.oradoresDeTexto("Ana Prueba Uno: 3, 17, 40\nLuis Prueba Dos\nPedro Prueba Tres - 5");
  assert.deepEqual(a.oradores.map((o) => o.nombre), ["Ana Prueba Uno", "Luis Prueba Dos", "Pedro Prueba Tres"]);
  assert.deepEqual(a.oradores[0].nums, [3, 17, 40]);
  const d = D.vacio();
  D.sumarHermanos(d, [{ nombre: "Juan Prueba", discursos: "fuera" }, { nombre: "Otro Prueba", discursos: "" }]);
  assert.deepEqual(d.oradores.map((o) => o.nombre), ["Juan Prueba"]);
});
test("discursos: los oradores, por congregaciones (1.0.189)", () => {
  const d = D.normalizar({ oradores: [{ id: "1", nombre: "Uno Prueba", cong: "" }, { id: "2", nombre: "Dos Prueba", cong: "norte" }, { id: "3", nombre: "Tres Prueba", cong: "Sur" }],
    dados: [{ id: "a", f: "2026-01-10", n: 1, o: "Dos Prueba" }, { id: "b", f: "2025-01-10", n: 2, o: "Uno Prueba" }, { id: "c", f: "2027-02-06", n: 3, o: "Tres Prueba" }] });
  assert.deepEqual(d.congs, []);                                  // los datos de antes no las tienen
  assert.equal(D.anadirCong(d, { nombre: "Norte", idioma: "es" }), true);
  assert.equal(D.anadirCong(d, { nombre: "norte", lugar: "Villa" }), false);
  D.anadirCong(d, { nombre: "Alba", idioma: "va" });
  assert.deepEqual(D.congregaciones(d, "es").map((c) => [c.nombre, c.lugar, c.oradores.length]), [["Norte", "Villa", 1], ["Sur", "", 1], ["Alba", "", 0]]);
  assert.equal(D.congregaciones(d, "va")[0].nombre, "Alba");
  const op = { hoy: "2026-12-24" };
  assert.deepEqual(D.paraElegir(d, op).map((x) => x.o.nombre), ["Uno Prueba", "Dos Prueba", "Tres Prueba"]);   // quien ya tiene uno puesto, al final
  assert.equal(D.vecesDe(d, "Dos Prueba", { ...op, antesDe: "2026-01-10" }).ultimo, null);
  D.cambiarCong(d, "Norte", { nombre: "Norte Dos", idioma: "es", lugar: "" });
  assert.equal(d.oradores[1].cong, "Norte Dos");
  D.cambiarCong(d, "Sur", { nombre: "Sur Uno", idioma: "es", lugar: "" });       // la que solo salía en un orador
  assert.equal(d.oradores[2].cong, "Sur Uno");
  D.quitarCong(d, "Norte Dos");
  assert.deepEqual([d.oradores.length, d.dados.length, d.congs.map((c) => c.nombre)], [2, 3, ["Alba", "Sur Uno"]]);
});

test("1.0.196: el texto de la invitación lleva solo lo que se sabe, en castellano y en valenciano", () => {
  const x = { nombre: "Orador Prueba", cong: "Ejemplo", f: "2027-01-17" };
  const corto = X.textoInvitacion(x);
  assert.match(corto, /^Querido hermano Orador Prueba:/);
  assert.match(corto, /Día: domingo 17 de enero/);
  assert.match(corto, /Bosquejo: el que prefieras/);
  assert.doesNotMatch(corto, /Hora:|Lugar:|\[|undefined|\n\n\n/);
  const largo = X.textoInvitacion({ ...x, hora: "18:00", lugar: "Calle Inventada, 1", n: 12, titulo: "Tema 12" });
  assert.match(largo, /Hora: 18:00\nLugar: Calle Inventada, 1\nBosquejo: 12, «Tema 12»/);
  assert.doesNotMatch(largo, /prefieres/);
  assert.match(X.textoInvitacion({ ...x, idioma: "va" }), /^Benvolgut germà Orador Prueba:[\s\S]*Dia: diumenge 17 de gener/);
});
test("1.0.196: la congregación puede guardar su propio mensaje de invitación", () => {
  const x = { nombre: "Orador Prueba", cong: "", f: "2027-01-17" };
  assert.equal(D.textoInvitacion({ ...x, plantilla: "Hola, [NOMBRE].\nHora: [hora]\n¿Vienes el [dia] a las [hora]? [otra cosa]" }), "Hola, Orador Prueba.\n¿Vienes el domingo 17 de enero a las ? [otra cosa]");
  assert.match(D.textoInvitacion(x), /en nuestra congregación\./, "sin nombre de congregación no queda la coma");
  assert.equal(D.textoInvitacion({ ...x, plantilla: "  " }), D.textoInvitacion(x));
});
test("1.0.196: avisa si ese día el orador da un discurso en otra congregación", () => {
  const D = X.normalizar({ salidas: [{ id: "s", f: "2027-01-17", o: "Orador Prueba", cong: "Vecina", n: 0 }] });
  assert.equal(X.salidaDe(D, "orador prueba", "2027-01-17").cong, "Vecina");
  assert.equal(X.salidaDe(D, "Orador Prueba", "2027-01-24"), null);
  assert.equal(X.avisos(D, { n: 0, o: "Orador Prueba", f: "2027-01-17" }, "2026-12-25")[0].nivel, "rojo");
  assert.deepEqual(X.avisos(D, { n: 0, o: "Orador Prueba", f: "2027-01-24" }, "2026-12-25"), []);
});

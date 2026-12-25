// @ts-check
// 1.0.190 La lista de reuniones de JW Hub guardada en PDF (datos inventados, con su misma forma).
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { congregacionesDeHub, calleDe } = await import("../js/discursos/jw-hub.js");
const X = await import("../js/discursos/discursos-datos.js");
const TEXTO = `1/1/27, 0:43\tReuniones :: JW Hub\nReuniones\nResultados: 3 de 3\nVillaprueba - Torre, La\tEspañol\nMiércoles, 19:30\nDomingo, 10:00\nCarrer Inventat, 4, bajo 1
46999 Villaprueba\nVALÈNCIA\nTeléfono: 600000000\n0.6 km (0.4 mi)\nhttps://hub.jw.org/meetings/es\t1/2\n\f1/1/27, 0:43\tReuniones :: JW Hub
Vila-prova\tValencià\nDijous, 19:30\nDissabte, 12:00\nCarrer Fals, 23\n(acceso por la plaza, 7)\n46998 Vila-prova\n3 km (2 milles)\nVila-prova\tValencià\nDijous, 19:30\nDissabte, 12:00`;

test("JW Hub: nombre, idioma, dirección y horario; ni teléfonos ni repetidas", () => {
  const r = congregacionesDeHub(TEXTO);
  assert.deepEqual(r, [
    { nombre: "Villaprueba - La Torre", idioma: "es", lugar: "Villaprueba", pais: "ES", dir: "Carrer Inventat, 4, bajo 1", cp: "46999", horario: "Miércoles, 19:30 · Domingo, 10:00" },
    { nombre: "Vila-prova", idioma: "va", lugar: "Vila-prova", pais: "ES", dir: "Carrer Fals, 23 (acceso por la plaza, 7)", cp: "46998", horario: "Dijous, 19:30 · Dissabte, 12:00" }]);
  assert.doesNotMatch(JSON.stringify(r), /600000000/);
  assert.deepEqual(congregacionesDeHub("Hola\nesto no es"), []);
});
test("la calle para el mapa va sin el bajo ni las aclaraciones", () => {
  assert.equal(calleDe("Carrer Fals, 23 (acceso por la plaza, 7)"), "Carrer Fals 23");
  assert.equal(calleDe("Calle Falsa, 39 bajo 3"), "Calle Falsa 39");
  assert.equal(calleDe("Calle Falsa, 7A"), "Calle Falsa 7A");
});
test("al volver a cargarla se pone al día sin perder el punto, salvo si se han mudado", () => {
  const D = X.vacio(), [c] = congregacionesDeHub(TEXTO);
  assert.equal(X.anadirCong(D, /** @type {any} */ (c)), true);
  Object.assign(/** @type {any} */ (D.congs[0]), { lat: 1, lon: 2 });
  assert.equal(X.anadirCong(D, { .../** @type {any} */ (c), horario: "Lunes, 20:00" }), false);
  assert.deepEqual([D.congs[0]?.horario, D.congs[0]?.lat], ["Lunes, 20:00", 1]);
  X.anadirCong(D, { .../** @type {any} */ (c), dir: "Otra, 1" });
  assert.equal(D.congs[0]?.lat, undefined);
});

// @ts-check
// 1.0.191 Congregaciones por municipio, la propia y las que ya conoce Atril.
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const C = await import("../js/comun/catalogo-cong.js");
const X = await import("../js/discursos/discursos-datos.js");

test("municipio y localidad salen del nombre", () => {
  assert.deepEqual(C.partes({ nombre: "Villa - Barrio Alto" }), { municipio: "Villa", localidad: "Barrio Alto" });
  assert.deepEqual(C.partes({ nombre: "Villa", lugar: "Otra", dir: "Calle Falsa, 1" }), { municipio: "Villa", localidad: "" });
  assert.deepEqual(C.partes({ nombre: "Norte", lugar: "Villa" }), { municipio: "Villa", localidad: "Norte" });
  const g = C.porMunicipio([{ nombre: "Zeta" }, { nombre: "Villa - Sur" }, { nombre: "Alba" }, { nombre: "Villa - Norte" }], "Villa");
  assert.deepEqual(g.map((x) => [x.municipio, x.l.map((c) => c.localidad)]), [["Villa", ["Norte", "Sur"]], ["Alba", [""]], ["Zeta", [""]]]);
});
test("cada congregación de la lista tiene su municipio en el mapa", () => {
  for (const c of C.catalogo()) assert.ok(C.puntoDe(C.partes(c).municipio), c.nombre);
});
test("la propia se reconoce aunque se haya escrito más corta", () => {
  assert.ok(C.esLaPropia("valencia cabanyal", "va", { nombre: "València - Cabanyal", idioma: "va" }));
  assert.ok(C.esLaPropia("Cabanyal", "va", { nombre: "València - Cabanyal", idioma: "va" }));
  assert.ok(C.esLaPropia("Sueca", "va", { nombre: "Sueca - Xúquer", idioma: "va" }));
  assert.ok(!C.esLaPropia("Sueca", "va", { nombre: "Sueca - Centro", idioma: "es" }));
  assert.ok(!C.esLaPropia("València", "es", { nombre: "València - Sur", idioma: "es" }));
  assert.ok(!C.esLaPropia("Norte", "es", { nombre: "València - Norte", idioma: "es" }));
  assert.ok(!C.esLaPropia("", "es", { nombre: "Alberic", idioma: "es" }));
});
test("las creadas en Atril salen en la lista, sin repetirse", () => {
  const n = C.catalogo().length;
  assert.equal(C.recordarDeAtril([{ nombre: "Lugar Inventado", idioma: "es", lugar: "Lugar Inventado", pais: "ES" }, { nombre: "alberic", idioma: "es", lugar: "", pais: "ES" }]), true);
  assert.equal(C.catalogo().length, n + 1);
  C.recordarDeAtril([]);
});
test("la que se quita no vuelve a salir hasta que se añade otra vez", () => {
  const D = X.vacio(); X.anadirCong(D, { nombre: "Alberic" }); X.quitarCong(D, "Alberic");
  assert.deepEqual(D.ocultas, ["alberic"]); X.anadirCong(D, { nombre: "Alberic" }); assert.deepEqual(D.ocultas, []);
});

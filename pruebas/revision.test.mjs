// @ts-check
// 1.0.165 Lo que se arregló en la revisión: cambios de dos a la vez, Deshacer con cambios de otro, nombres cambiados y ausencias.
import "./entorno.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const { fusion, volcar } = await import("../js/datos/nube-fusion.js");
const S = await import("../js/datos/store.js");
const L = await import("../js/logica.js");
const C = await import("../js/hermanos/cambiar-nombre.js");
const { partesSinNadie } = await import("../js/reunion/semanas.js");

/** @param {string} nombre @param {object} [mas] @returns {any} */
const h = (nombre, mas = {}) => L.nuevoHermano(nombre, { sexo: "H", privilegio: "anciano", ...mas });
/** @returns {any} */
const D = () => S.datos;
/** @param {string} fecha @returns {any} */
const semana = (fecha) => L.completarSemana({ fecha, tesoros: [], maestros: [], vida: [], estudio: {} });

test("fusión: dos hermanos con el mismo nombre no se pierden ni se juntan", () => {
  const base = [{ nombre: "Ana", tel: "1" }, { nombre: "Ana", tel: "2" }];
  const r = fusion(base, [...base, { nombre: "Luis" }], [{ nombre: "Ana", tel: "1" }, { nombre: "Ana", tel: "3" }]);
  assert.deepEqual(r, [{ nombre: "Ana", tel: "1" }, { nombre: "Ana", tel: "3" }, { nombre: "Luis" }]);
});
test("fusión: dos cambios apuntados el mismo día por dos personas se quedan los dos", () => {
  const de = (/** @type {string} */ ts, /** @type {string} */ que) => ({ ts, fecha: "2027-01-06", que, i: 1, antes: "", despues: "X" });
  assert.equal(fusion([], [de("a", "Lectura")], [de("b", "Perlas")]).length, 2);
});
test("volcar: deja lo nuevo sin cambiar de objeto", () => {
  const luis = { nombre: "Luis", tel: "1", viejo: true }, d = { lista: [{ nombre: "Ana" }, luis] }, lista = d.lista;
  volcar(d, { lista: [{ nombre: "Luis", tel: "2" }, { nombre: "Eva" }] });
  assert.equal(d.lista, lista);
  assert.equal(d.lista[0], luis);
  assert.deepEqual(d, { lista: [{ nombre: "Luis", tel: "2" }, { nombre: "Eva" }] });
});
test("Deshacer: quita lo mío y respeta lo que acaba de llegar de otro", () => {
  D().servicios = { "2027-01-06": { micros: ["", ""] }, "2027-01-13": { micros: ["", ""] } };
  S.olvidarDeshacer();
  D().servicios["2027-01-06"].micros[0] = "Mío";
  S.guardar("servicios"); S.guardarYa();
  S.aplicarRemoto(() => { D().servicios["2027-01-13"].micros[0] = "Suyo"; return "servicios"; });
  assert.ok(S.puedeDeshacer());
  S.deshacer();
  assert.deepEqual([D().servicios["2027-01-06"].micros[0], D().servicios["2027-01-13"].micros[0]], ["", "Suyo"]);
});
test("Deshacer: lo que llega de otro, por sí solo, no se puede deshacer", () => {
  S.olvidarDeshacer();
  S.aplicarRemoto(() => { D().servicios["2027-01-13"].micros[1] = "Otro"; return "servicios"; });
  assert.ok(!S.puedeDeshacer());
});
test("cambiar un nombre: cambia en todas partes", () => {
  const s = semana("2027-01-06");
  s.presidente = "Luis Gil"; s.suplentes = { 0: "Luis Gil" };
  D().programas = { "2027-01": { anio: 2027, mes: 1, idioma: "es", semanas: [s] } };
  D().servicios = { "2027-01-06": { micros: ["Luis Gil", "Pau Mir"], finde: { oracion: ["Luis Gil", ""] } } };
  D().historial = [{ fecha: "2026-12-02", estudiante: "Luis Gil", ayudante: "", parte: 3, sala: "P" }];
  D().territorios.registros = [{ id: "r", numero: 1, hermano: "Luis Gil" }];
  D().hermanos = { lista: [h("Luis Gil"), h("Eva Mir", { sexo: "M", privilegio: "bautizado", pareja: "Luis Gil", no_con: ["Luis Gil"] })], correcciones: {}, dudosos: [] };
  D().cfg.ppoc = { meses: { "2027-01": { salidas: [{ id: "x", enc: "Luis Gil", hs: ["Luis Gil", "Pau Mir"], sitios: [{ enc: "Luis Gil" }] }] } } };
  D().cfg.discursos = { oradores: [{ nombre: "Luis Gil", nums: [4] }, { nombre: "Luis Gil", cong: "Otra", nums: [5] }], dados: [{ o: "Luis Gil" }] };
  D().cfg.recordados = { "2027-01-06": ["e|3|P|" + L.clave("Luis Gil")] };
  D().hermanos.lista[0].nombre = "Luis Gil Mora";
  C.cambiarNombreEnTodo("Luis Gil", "Luis Gil Mora");
  const { correcciones, ...hermanos } = D().hermanos;
  assert.deepEqual(correcciones, { "Luis Gil": "Luis Gil Mora" });
  const txt = JSON.stringify([D().programas, D().servicios, D().historial, D().territorios, hermanos, D().cfg.ppoc]);
  assert.ok(!/Luis Gil(?! Mora)/.test(txt), txt);
  assert.deepEqual(D().cfg.discursos.oradores.map((/** @type {any} */ o) => o.nombre), ["Luis Gil Mora", "Luis Gil"]);   // el de otra congregación es otro
  assert.deepEqual(D().cfg.recordados["2027-01-06"], ["e|3|P|" + L.clave("Luis Gil Mora")]);
});
test("cambiar un nombre y volver al de antes no deja una corrección al revés", () => {
  const hs = { lista: [h("Luis Gil")], correcciones: {}, dudosos: [] };
  C.apuntarCorreccion(hs, "Luis Gil", "Lluís Gil");
  C.apuntarCorreccion(hs, "Lluís Gil", "Luis Gil");
  assert.equal(L.corregir(hs, "Luis Gil")[0], "Luis Gil");
});
test("un nombre que está en la lista gana a una corrección antigua", () => {
  const hs = { lista: [h("Luis Gil"), h("Luis Gil Mora")], correcciones: { "Luis Gil": "Luis Gil Mora" }, dudosos: [] };
  assert.equal(L.corregir(hs, "luis gil")[0], "Luis Gil");
});
test("partes sin nadie: ni la sala auxiliar si no se usa, ni las semanas sin reunión", () => {
  const s = semana("2027-01-06");
  s.maestros = [{ titulo: "4. Discurso", p: "", a: "" }];
  /** @type {any} */
  const cfg = { congregacion: "", dia_reunion: 2, dia_finde: 5, idioma: "es", eventos: [] };
  const con = partesSinNadie(s, { ...cfg, sala_auxiliar: true }), sin = partesSinNadie(s, { ...cfg, sala_auxiliar: false });
  assert.equal(con - sin, 2);                       // el consejero y el estudiante de la auxiliar
  assert.equal(partesSinNadie({ ...s, asamblea: "circuito" }, cfg), 0);
});

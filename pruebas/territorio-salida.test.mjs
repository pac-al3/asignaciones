// 1.0.200 Un territorio para cada salida de la congregación. Solo datos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../js/territorios/terr.js";
import * as Z from "../js/predicacion/territorio-salida.js";
import { partirAjustes, leeTrozo } from "../js/datos/nube-trozos.js";

const HOY = "2027-03-01", PLAZA = [39.5, -0.4];
/** Un territorio a tantos km al norte de la plaza, hecho por última vez ese día. */
const terr = (...l) => {
  const D = T.vacio();
  for (const [n, km, ultima] of l) Object.assign(T.territorio(D, n), { ultima, ...(km == null ? {} : { punto: [PLAZA[0] + km / 111.195, PLAZA[1]] }) });
  return D;
};
const salida = (f, x = {}) => ({ id: "x" + f, turno: "s", tipo: "salida_congregacion", f, ini: "10:00", fin: "", zona: "Plaza 1", plazas: 0, grupo: false, enc: "Juan", hs: [], ...x });
const P = (...salidas) => ({ meses: { "2027-03": { salidas, festivos: [] } } });
const dias = (...l) => Z.destinos(P(...l), HOY, "2027-03-31");
const lugares = { [Z.claveLugar("Plaza 1")]: PLAZA };
const primeros = (r) => r.map((p) => p.opciones[0]?.n);

test("territorio para la salida: entre dos que llevan lo mismo, el cercano; y se dice que está cerca", () => {
  const D = terr([1, 5, "2026-06-01"], [2, 0.6, "2026-06-01"], [3, 4, "2026-06-01"]);
  const [p] = Z.proponer(D, dias(salida("2027-03-06")), HOY, { lugares });
  assert.equal(p.opciones[0].n, 2); assert.equal(p.opciones[0].cerca, true); assert.ok(Math.abs(p.opciones[0].km - 0.6) < 0.01);
  assert.equal(p.opciones[1].cerca, false);
});
test("a la misma distancia, el que lleva más tiempo; y el recién hecho no sale por estar al lado", () => {
  assert.deepEqual(primeros(Z.proponer(terr([1, 1, "2026-12-01"], [2, 1, "2026-02-01"]), dias(salida("2027-03-06")), HOY, { lugares })), [2]);
  assert.deepEqual(primeros(Z.proponer(terr([1, 0.1, "2027-02-20"], [2, 1, "2025-02-01"], [3, 1.2, "2026-02-01"]), dias(salida("2027-03-06")), HOY, { lugares })), [2]);
});
test("si no se sabe dónde se reúnen, solo cuenta el tiempo y no se dice que esté cerca", () => {
  const [p] = Z.proponer(terr([1, 0.1, "2026-12-01"], [2, 9, "2026-02-01"]), dias(salida("2027-03-06")), HOY);
  assert.equal(p.opciones[0].n, 2); assert.equal(p.opciones[0].km, null); assert.equal(p.opciones[0].cerca, false);
});
test("el Salón del Reino usa su ubicación; «Plaza 1» y «Plaza 2» son dos sitios", () => {
  assert.deepEqual(Z.puntoDeLugar("Salón del Reino", {}, PLAZA), PLAZA); assert.deepEqual(Z.puntoDeLugar("Saló del Regne", {}, PLAZA), PLAZA);
  assert.equal(Z.puntoDeLugar("Plaza 2", lugares, PLAZA), null); assert.deepEqual(Z.puntoDeLugar(" plaza 1 ", lugares, null), PLAZA);
});
test("no se propone el mismo en dos salidas, ni uno entregado, oculto o apartado", () => {
  const D = terr([1, 1, ""], [2, 1, "2026-01-01"], [3, 1, "2026-02-01"], [4, 1, "2026-03-01"]);
  T.territorio(D, 1).oculto = true; T.entregar(D, 2, "Ana", "2027-02-01");
  assert.deepEqual(primeros(Z.proponer(D, dias(salida("2027-03-06"), salida("2027-03-13"), salida("2027-03-20")), HOY, { lugares })), [3, 4, undefined]);
});
test("cada grupo en su sitio: un territorio para cada uno; los carritos y lo pasado no cuentan", () => {
  const l = dias(salida("2027-02-27"), { ...salida("2027-03-05"), tipo: undefined }, salida("2027-03-06", { sitios: [{ g: 1, lugar: "Plaza 1", enc: "Juan" }, { g: 2, con: [3], lugar: "Parque", enc: "Luis" }] }));
  assert.deepEqual(l.map((d) => [d.clave, d.lugar, d.enc, d.grupos]), [["2027-03-06|s|1", "Plaza 1", "Juan", [1]], ["2027-03-06|s|2", "Parque", "Luis", [2, 3]]]);
});
test("el entregado para una salida se queda con ella aunque se reparta el mes de nuevo, y no cambia las demás", () => {
  const D = terr([1, 1, "2026-01-01"], [2, 1, "2026-02-01"]);
  T.entregar(D, 2, "Juan", "2027-03-06").salida = "2027-03-06|s";
  const r = Z.proponer(D, dias(salida("2027-03-06", { id: "otro" }), salida("2027-03-13")), HOY, { lugares });
  assert.deepEqual(r[0].dado, { n: 2, hermano: "Juan", hecho: false }); assert.equal(r[1].opciones[0].n, 1);
  T.devolver(D, 2, "2027-03-07");
  assert.equal(Z.proponer(D, dias(salida("2027-03-06")), "2027-03-06", { lugares })[0].dado.hecho, true);
});
test("dónde está cada lugar solo lo recibe quien lleva los territorios", () => {
  const r = partirAjustes({ terr_lugares: lugares, ppoc: P() });
  assert.deepEqual(r["cfg:terr"], { terr_lugares: lugares });
  assert.equal(leeTrozo("cfg:terr", "ppoc"), false); assert.equal(leeTrozo("cfg:terr", "territorios+ppoc"), true);
});

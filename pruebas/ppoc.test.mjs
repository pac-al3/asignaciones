// 1.0.101 Predicación pública: reparto del mes de las salidas con los carritos. node --test pruebas/
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const X = await import("../js/ppoc-logica.js");

const h = (nombre, extra = {}) => ({ nombre, sexo: "H", privilegio: "bautizado", ...extra });
const hermanos = () => [
  h("Anciano Uno", { privilegio: "anciano", grupo_campo: 1, ppoc: ["1m"] }),
  h("Siervo Dos", { privilegio: "siervo", grupo_campo: 2, ppoc: ["1m", "3t"] }),
  h("Hermano Tres", { ppoc_enc: true, grupo_campo: 3, ppoc: ["3t"] }),
  ...["Ana", "Berta", "Carla", "Diana", "Elena", "Fina"].map((n, i) => ({ nombre: `Hermana ${n}`, sexo: "M", privilegio: "bautizado", grupo_campo: (i % 3) + 1, ppoc: i % 2 ? ["1m", "3t"] : ["1m"] })),
  h("Hermano Fuera", { ppoc: ["1m"], situacion: "se_fue" }),
];
const turnos = [
  { id: "mar", dia: 1, ini: "10:00", fin: "12:30", zona: "Plaza", plazas: 2 },
  { id: "jue", dia: 3, ini: "18:00", fin: "20:00", zona: "Mercado", plazas: 2 },
  { id: "sab", dia: 5, ini: "10:00", fin: "12:30", zona: "Plaza", plazas: 0, grupo: true },
];
const cfg = { grupos_campo: { n: 3, resp: { 2: "Siervo Dos" } } };

test("ppoc: las semanas del mes empiezan en lunes", () => {
  const s = X.semanasDelMes(2026, 12);
  assert.equal(s[0][0], null, "el 1 de diciembre de 2026 es martes");
  assert.equal(s[0][1], "2026-12-01");
  assert.equal(s.flat().filter(Boolean).length, 31);
});
test("ppoc: rellena el mes con encargado arriba y hermanos de los carritos, sin repetir", () => {
  const P = X.repartirMes({ turnos, zonas: ["Plaza", "Mercado"] }, hermanos(), cfg, 2026, 12);
  const mes = P.meses["2026-12"];
  const martes = mes.salidas.filter((s) => s.turno === "mar");
  assert.equal(martes.length, 5, "5 martes en diciembre de 2026");
  for (const s of martes) {
    assert.ok(["Anciano Uno", "Siervo Dos"].includes(s.enc), "lleva la salida quien puede y quiere el martes");
    assert.equal(s.hs.length, 2);
    assert.ok(!s.hs.includes(s.enc));
    assert.ok(!s.hs.includes("Hermano Fuera"), "quien se ha ido no sale");
  }
  // los del martes: nadie repite hasta que hayan salido todos (6 hermanas para 10 plazas: como mucho 2 cada una)
  const veces = {};
  for (const s of martes) for (const n of s.hs) veces[n] = (veces[n] || 0) + 1;
  assert.ok(Math.max(...Object.values(veces)) - Math.min(...Object.values(veces)) <= 1, JSON.stringify(veces));
  assert.equal(Object.keys(veces).length, 6, "salen todas");
  // nadie dos veces el mismo día
  for (const f of new Set(mes.salidas.map((s) => s.f))) {
    const ns = mes.salidas.filter((s) => s.f === f).flatMap((s) => [s.enc, ...s.hs]).filter(Boolean);
    assert.equal(new Set(ns).size, ns.length, f);
  }
});
test("ppoc: los sábados, solo el responsable del grupo al que le toca, por turnos", () => {
  const P = X.repartirMes({ turnos, juntos: true }, hermanos(), cfg, 2026, 12);
  const sab = P.meses["2026-12"].salidas.filter((s) => s.grupo);
  assert.deepEqual(sab.map((s) => s.n_grupo), [1, 2, 3, 1]);
  assert.deepEqual(sab.map((s) => s.enc), ["Anciano Uno", "Siervo Dos", "", "Anciano Uno"], "el grupo 3 no tiene anciano ni siervo: se elige a mano");
  assert.equal(sab[1].enc, "Siervo Dos", "el responsable elegido");
  assert.equal(sab[0].hs.length, 0);
  assert.ok(sab[0].juntos.length >= 1);
  // enero sigue por el grupo 2
  const E = X.repartirMes(P, hermanos(), cfg, 2027, 1);
  assert.equal(E.meses["2027-01"].salidas.find((s) => s.grupo).n_grupo, 2);
});
test("ppoc: los festivos no tienen salida y rellenar no borra lo puesto a mano", () => {
  const P0 = { turnos, meses: { "2026-12": { festivos: ["2026-12-08"], salidas: [] } } };
  const P = X.repartirMes(P0, hermanos(), cfg, 2026, 12);
  const mes = P.meses["2026-12"];
  assert.ok(!mes.salidas.some((s) => s.f === "2026-12-08"));
  const s = mes.salidas.find((x) => x.turno === "mar");
  s.hs = ["Hermana Ana", ""]; s.enc = "Siervo Dos";
  const R = X.repartirMes(P, hermanos(), cfg, 2026, 12);
  const s2 = R.meses["2026-12"].salidas.find((x) => x.id === s.id);
  assert.equal(s2.enc, "Siervo Dos");
  assert.equal(s2.hs[0], "Hermana Ana");
  assert.equal(s2.hs.length, 2, "rellena el hueco");
});
test("ppoc: grupos que salen juntos, todos contra todos", () => {
  const vistos = new Set();
  for (let k = 0; k < 7; k++) {
    const p = X.parejasGrupos(8, k);
    assert.equal(p.length, 4);
    assert.equal(new Set(p.flat()).size, 8);
    for (const [a, b] of p) vistos.add(`${a}-${b}`);
  }
  assert.equal(vistos.size, 28, "en 7 sábados, cada grupo con todos los demás");
});

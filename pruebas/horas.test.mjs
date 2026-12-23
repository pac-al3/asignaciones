// 1.0.156 Mis horas y Horas de la congregación (sin navegador).
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const H = await import("../js/horas/horas-logica.js");

const mias = (x = {}) => H.normalizar({ hecho: true, empece: "2026-12-01", ...x });
const P = { meses: { "2026-12": { festivos: [], salidas: [
  { id: "a", f: "2026-12-08", ini: "10:00", fin: "12:30", zona: "Plaza", enc: "Hugo Navarro", hs: ["Ana Gómez"] },
  { id: "b", f: "2026-12-15", ini: "17:00", fin: "19:00", zona: "Mercado", enc: "Otro Hermano", hs: ["hugo navarro", "Sergio Blasco"] },
  { id: "c", tipo: "salida_congregacion", f: "2026-12-19", ini: "10:00", fin: "", enc: "Hugo Navarro", hs: [] },
  { id: "d", f: "2026-12-20", ini: "10:00", fin: "12:00", enc: "Otro Hermano", hs: [] },
] } } };

test("mis turnos de Predicación pública: de encargado, en el carrito o dirigiendo", () => {
  const l = H.turnosPpoc(P, "Hugo Navarro", "2026-12");
  assert.deepEqual(l.map((x) => [x.id, x.fin, x.tipo]), [["a", "12:30", "ppoc"], ["b", "19:00", "ppoc"], ["c", "12:00", "predicar"]]);
  assert.deepEqual(H.turnosPpoc(P, "Hugo Navarro", "2026-12", ["a"]).map((x) => x.id), ["b", "c"]);
  assert.deepEqual(H.turnosPpoc(P, "", "2026-12"), []);
  assert.deepEqual(H.turnosPpoc(undefined, "Hugo Navarro", "2026-12"), []);
});

test("un turno de PPOC ocupa el sitio del día fijo a la misma hora, y no se cuenta dos veces", () => {
  const d = mias({ fijas: [{ id: "m", dia: 1, ini: "10:00", fin: "12:00", tipo: "predicar" }, { id: "t", dia: 1, ini: "17:00", fin: "19:00", tipo: "predicar" }] });
  const ppoc = H.turnosPpoc(P, "Hugo Navarro", "2026-12");
  assert.deepEqual(H.turnosDia(d, "2026-12-08", ppoc).map((x) => x.id), ["a", "t"]);
  assert.deepEqual(H.turnosDia(d, "2026-12-15", ppoc).map((x) => x.id), ["m", "b"]);
  assert.equal(H.minutos([{ ini: "10:00", fin: "12:00" }, { ini: "11:00", fin: "13:00" }]), 180);
});

test("el mes: lo hecho, lo planificado que queda y lo que falta por apuntar", () => {
  const d = mias({ fijas: [{ id: "m", dia: 1, ini: "10:00", fin: "12:00", tipo: "ppam", semanas: [1, 3] }], registros: [{ id: "r", f: "2026-12-01", min: 90 }] });
  const r = H.resumenMes(d, "2026-12", [], "2026-12-20");
  assert.equal(r.hecho, 90); assert.equal(r.plan, 0); assert.equal(r.ppam, 2);
  assert.deepEqual(r.sinApuntar.map((x) => x.f), ["2026-12-15"]);
  assert.equal(H.resumenMes(d, "2026-12", [], "2026-12-15").plan, 120);
  assert.equal(H.resumenMes({ ...d, empece: "2026-12-16" }, "2026-12", [], "2026-12-20").sinApuntar.length, 0, "lo de antes de empezar no se pide");
});

test("precursorado: solo un mes o de ese mes en adelante", () => {
  const d = mias();
  H.ponerPlan(d, "2026-09", { t: "reg", h: 50 }, false);
  H.ponerPlan(d, "2026-12", { t: "aux15", h: 15 }, true);
  assert.deepEqual(["2026-08", "2026-10", "2026-12", "2027-01"].map((m) => H.planDe(d, m).t), ["pub", "reg", "aux15", "reg"]);
});

test("el informe: un publicador no manda horas; un precursor, las enteras", () => {
  const d = mias({ registros: [{ id: "r", f: "2026-12-01", min: 170 }], cursos: { "2026-12": 2 } });
  assert.deepEqual(H.informeDe(d, "2026-12"), { p: true, c: 2, t: "pub" });
  H.ponerPlan(d, "2026-12", { t: "aux30", h: 30 }, true);
  assert.equal(H.informeDe(d, "2026-12").h, 2);
  assert.equal(H.informeDe(d, "2026-11").p, false);
});

test("la congregación: totales, quién falta y el informe que manda cada uno", () => {
  const C = H.vaciasCongregacion(), ns = ["Ana", "Berta", "Carla", "Diana"];
  H.ponerServicio(C, "Ana", "2026-09", "reg", false);
  H.apuntar(C, "Ana", "2026-12", { p: true, h: 52, c: 3 }, "2027-01-02T10:00:00Z");
  H.apuntar(C, "Berta", "2026-12", { p: false }, "2027-01-02T10:00:00Z");
  assert.ok(H.recibirInforme(C, "Carla", "2026-12", { p: true, c: 1, h: 16, t: "aux15", ts: "2027-01-03T10:00:00Z" }));
  const t = H.totales(C, ns, "2026-12");
  assert.equal(t.informados, 3); assert.equal(t.total, 4);
  assert.deepEqual(t.reg, { n: 1, cursos: 3, horas: 52 }); assert.deepEqual(t.aux, { n: 1, cursos: 1, horas: 16 }); assert.equal(t.pub.n, 0);
  assert.equal(H.servicioDe(C, "Carla", "2027-01"), "pub", "auxiliar solo ese mes");
  assert.ok(!H.recibirInforme(C, "Ana", "2026-12", { p: true, h: 1, ts: "2027-01-01T10:00:00Z" }), "lo más nuevo manda");
  assert.equal(H.anioDe(C, "Ana", "2026-12").toca, 200);
  H.renombrarEnHoras(C, "Ana", "Ana María");
  assert.equal(C.meses["2026-12"][Object.keys(C.meses["2026-12"]).find((k) => /maria/.test(k))].h, 52);
});

test("meses, año de servicio y mes que se recoge", () => {
  assert.equal(H.sumaMes("2026-12", 1), "2027-01"); assert.equal(H.sumaMes("2026-01", -1), "2025-12");
  assert.deepEqual(H.anioServicio("2026-08").a0, 2025); assert.equal(H.anioServicio("2026-09").meses.at(-1), "2027-08");
  assert.equal(H.mesInforme("2027-01-05"), "2026-12"); assert.equal(H.mesInforme("2027-01-25"), "2027-01");
  assert.equal(H.dura("23:00", "01:00"), 120); assert.equal(H.durTxt(90), "1 h 30 min"); assert.equal(H.enHoras(90), "1,5");
});

test("1.0.157 los turnos de la PPAM y el margen", () => {
  assert.deepEqual(H.TURNOS_PPAM.map(([ini, fin]) => H.turnoPpam({ tipo: "ppam", ini, fin })), ["T1", "T2", "T3", "T4"]);
  assert.ok(H.TURNOS_PPAM.every(([a, b]) => H.dura(a, b) === 180));
  assert.equal(H.turnoPpam({ tipo: "predicar", ini: "09:00", fin: "12:00" }), "");
  assert.equal(H.metaDe({ t: "aux30", h: 30, margen: 5 }), 35);
});

test("1.0.157 el cronómetro: cuenta, se pausa y sigue", () => {
  let c = { f: "2026-12-23", desde: 1000, suma: 0 };
  assert.equal(H.contado(c, 61000), 60000);
  c = H.pausar(c, 61000);
  assert.equal(H.contado(c, 999000), 60000, "en pausa no cuenta");
  c = H.seguir(c, 100000);
  assert.equal(H.contado(c, 130000), 90000);
  assert.equal(H.relojTxt(3725000), "1:02:05");
});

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
  { id: "mar", dia: 1, ini: "10:00", fin: "12:30", zona: "Plaza", plazas: 2, reunionEnZona: true },
  { id: "jue", dia: 3, ini: "18:00", fin: "20:00", zona: "Mercado", plazas: 2 },
  { id: "sab", dia: 5, ini: "10:00", fin: "12:30", zona: "Plaza", plazas: 0, grupo: true },
];
const cfg = { grupos_campo: { n: 3, resp: { 2: "Siervo Dos" } } };

test("ppoc: separa los turnos de carrito de las salidas de cada persona", () => {
  const P = X.normalizar({ meses: {
    "2026-12": { festivos: [], salidas: [
      { tipo: "salida_congregacion", enc: "Ana", hs: [] },
      { enc: "Ana", hs: ["Ana", "Luis"], salidaCongregacion: "vinculada" },
      { enc: "Luis", hs: [] },
    ] },
    "2027-01": { festivos: [], salidas: [{ enc: "Ana", hs: [] }] },
  } });
  assert.deepEqual(X.cuentasPorTipo(P, 2026, 12), {
    ana: { turnos: 1, salidas: 1 }, luis: { turnos: 2, salidas: 0 },
  });
  assert.deepEqual(X.cuentasPorTipo(P, 2027, 1).ana, { turnos: 1, salidas: 0 });
});

test("ppoc: una salida de congregación sin carrito se dirige con su propia disponibilidad", () => {
  const persona = h("Director", { ppoc: [], ppoc_dias_enc: ["1m"] });
  const P = X.repartirMes({ salidasCongregacion: [{ id: "salida", dia: 1, hora: "10:00", lugar: "Salón" }] }, [persona], {}, 2026, 12);
  const mes = P.meses["2026-12"];
  assert.equal(mes.salidas.length, 5);
  assert.ok(mes.salidas.every((s) => s.tipo === "salida_congregacion" && s.enc === "Director" && s.zona === "Salón"));
  assert.equal(X.quiereEncargarse(persona, 1, "10:00"), false, "la regla antigua para carritos se conserva");
  assert.equal(X.quiereDirigirSalida(persona, 1, "10:00"), true);
  assert.equal(X.repartirMes(P, [persona], {}, 2026, 12).meses["2026-12"].salidas.length, 5, "rellenar no duplica salidas");
  assert.deepEqual(X.normalizar({}).salidasCongregacion, [], "la configuración nueva es opcional");
});

test("ppoc: el carrito vinculado al mismo lugar muestra al director y solo lo cuenta si participa", () => {
  const salida = { id: "salida", dia: 1, hora: "10:00", lugar: "Plaza" };
  const turno = { id: "carro", dia: 1, ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 2, salidaCongregacion: "salida" };
  const director = h("Director", { ppoc: ["1m"], ppoc_dias_enc: ["1m"] });
  const otra = { nombre: "Participante", sexo: "M", privilegio: "bautizado", ppoc: ["1m"] };
  const P = X.repartirMes({ salidasCongregacion: [salida], turnos: [turno] }, [director, otra], {}, 2026, 12);
  const mes = P.meses["2026-12"];
  const reunion = mes.salidas.find((s) => s.tipo === "salida_congregacion");
  const carrito = mes.salidas.find((s) => s.turno === "carro");
  assert.equal(reunion.enc, "Director");
  assert.equal(X.salidaVinculada(mes, carrito), reunion);
  assert.deepEqual(carrito.hs.sort(), ["Director", "Participante"]);
  assert.equal(X.participantes(carrito), 2);
  assert.ok(!X.avisos(P, 2026, 12).some((a) => a.f === reunion.f && a.tipo === "mismo_dia"));
  assert.equal(X.cuentas(P, 2026, 12)["director"].enc, 5);
  assert.equal(X.cuentas(P, 2026, 12)["director"].hs, 0, "no cuenta dos veces la misma salida");
  carrito.zona = "Mercado";
  assert.equal(X.salidaVinculada(mes, carrito), undefined, "otro lugar no se muestra como vinculado");
  const soloDirige = { ...director, ppoc: [] };
  const Q = X.repartirMes({ salidasCongregacion: [salida], turnos: [turno] }, [soloDirige, otra], {}, 2026, 12);
  const carro2 = Q.meses["2026-12"].salidas.find((s) => s.turno === "carro");
  assert.equal(X.salidaVinculada(Q.meses["2026-12"], carro2).enc, "Director");
  assert.deepEqual(carro2.hs, ["Participante"]);
  assert.equal(X.avisos(Q, 2026, 12).find((a) => a.s?.id === carro2.id && a.tipo === "faltan").n, 1);
});

test("ppoc: una salida vinculada al turno de grupo puede compartir responsable sin duplicar avisos", () => {
  const persona = h("Responsable", { privilegio: "anciano", grupo_campo: 1, ppoc_dias_enc: ["5m"], ppoc: [] });
  const salida = { id: "salida", dia: 5, hora: "10:00", lugar: "Plaza" };
  const turno = { id: "grupo", dia: 5, ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 0, grupo: true, salidaCongregacion: "salida" };
  const P = X.repartirMes({ salidasCongregacion: [salida], turnos: [turno] }, [persona], { grupos_campo: { n: 1, resp: { 1: "Responsable" } } }, 2026, 12);
  const mes = P.meses["2026-12"];
  const reunion = mes.salidas.find((s) => s.tipo === "salida_congregacion");
  const grupo = mes.salidas.find((s) => s.grupo);
  assert.equal(reunion.enc, "Responsable");
  assert.equal(grupo.enc, "Responsable");
  assert.equal(X.salidaVinculada(mes, grupo), reunion);
  assert.ok(!X.avisos(P, 2026, 12).some((a) => a.f === reunion.f && a.tipo === "mismo_dia"));
  assert.equal(X.cuentas(P, 2026, 12)["responsable"].enc, 4);
});

test("ppoc: las semanas del mes empiezan en lunes", () => {
  const s = X.semanasDelMes(2026, 12);
  assert.equal(s[0][0], null, "el 1 de diciembre de 2026 es martes");
  assert.equal(s[0][1], "2026-12-01");
  assert.equal(s.flat().filter(Boolean).length, 31);
});
test("ppoc: conserva el cartel y las publicaciones de cada banda al rellenar el mes", () => {
  const carro = { id: "carro1", nombre: "Carro 1", cartel: "Lectura", bandas: [
    [{ nombre: "Libro A", idioma: "es" }, { nombre: "Libro B", idioma: "otro", idiomaOtro: "Inglés" }],
    [{ nombre: "Revista", idioma: "va" }], [],
  ] };
  const P = X.normalizar({ turnos, carritos: [carro] });
  const R = X.repartirMes(P, hermanos(), cfg, 2026, 12);
  assert.deepEqual(X.normalizar(R).carritos, [carro]);
  assert.deepEqual(X.normalizar({}).carritos, [], "los datos anteriores no requieren carritos");
});
test("ppoc: la reunión en la zona se copia del turno sin cambiar salidas existentes", () => {
  const P = X.repartirMes({ turnos: [{ ...turnos[0], reunionEnZona: true }, turnos[1]] }, hermanos(), cfg, 2026, 12);
  const mes = P.meses["2026-12"];
  assert.ok(mes.salidas.filter((s) => s.turno === "mar").every((s) => s.reunionEnZona));
  assert.ok(mes.salidas.filter((s) => s.turno === "jue").every((s) => !s.reunionEnZona));
  const salida = mes.salidas.find((s) => s.turno === "mar");
  salida.reunionEnZona = false;
  const R = X.repartirMes(P, hermanos(), cfg, 2026, 12);
  assert.equal(R.meses["2026-12"].salidas.find((s) => s.id === salida.id).reunionEnZona, false);
});
test("ppoc: el encargado cuenta entre las plazas y solo se requiere si hay reunión", () => {
  const P = X.normalizar({ meses: { "2026-12": { festivos: [], salidas: [
    { id: "a", f: "2026-12-01", plazas: 2, enc: "Anciano Uno", hs: [], reunionEnZona: true },
    { id: "b", f: "2026-12-03", plazas: 2, enc: "", hs: [], reunionEnZona: false },
  ] } } });
  let avisos = X.avisos(P, 2026, 12);
  assert.equal(avisos.find((a) => a.s.id === "a" && a.tipo === "faltan").n, 1);
  assert.ok(!avisos.some((a) => a.s?.id === "b" && a.tipo === "sin_enc"));
  P.meses["2026-12"].salidas[0].hs.push("Hermana Ana");
  avisos = X.avisos(P, 2026, 12);
  assert.ok(!avisos.some((a) => a.s?.id === "a" && a.tipo === "faltan"));
  const R = X.repartirMes(P, hermanos(), cfg, 2026, 12);
  assert.equal(R.meses["2026-12"].salidas.find((s) => s.id === "b").enc, "");
});
test("ppoc: para dirigir se necesitan las dos disponibilidades el mismo día", () => {
  const hs = [
    h("Encargado Martes", { privilegio: "anciano", ppoc: ["1m"], ppoc_dias_enc: ["1m"] }),
    h("Encargado Jueves", { privilegio: "siervo", ppoc: ["3t"], ppoc_dias_enc: ["3t"] }),
    h("Días distintos", { ppoc: ["3t"], ppoc_dias_enc: ["1m"] }),
    h("Sin días para dirigir", { privilegio: "anciano", ppoc: ["1m", "3t"], ppoc_dias_enc: [] }),
  ];
  const t = [turnos[0], { ...turnos[1], reunionEnZona: true }];
  const P = X.repartirMes({ turnos: t }, hs, {}, 2026, 12);
  for (const s of P.meses["2026-12"].salidas) {
    assert.equal(s.enc, s.turno === "mar" ? "Encargado Martes" : "Encargado Jueves");
    assert.equal(s.hs.length, 1);
    assert.ok(hs.find((h) => h.nombre === s.hs[0]).ppoc.includes(s.turno === "mar" ? "1m" : "3t"));
  }
  assert.equal(X.quiereEncargarse(hs[2], 1, "10:00"), false, "dirigir no basta sin disponibilidad de carritos el mismo día");
  assert.equal(X.quiereEncargarse(hs[3], 1, "10:00"), false, "una lista vacía no permite dirigir ningún día");
  assert.equal(X.quiereEncargarse(h("Anterior", { privilegio: "anciano" }), 1, "10:00"), false, "sin disponibilidad de carritos no se asigna encargado");
  assert.equal(X.quiereEncargarse(h("Anterior", { privilegio: "anciano", ppoc: ["3t"] }), 1, "10:00"), false);
  assert.equal(X.quiereEncargarse(h("Varón", { ppoc_enc: false, ppoc: ["1m"], ppoc_dias_enc: ["1m"] }), 1, "10:00"), true, "los días marcados prevalecen sobre el antiguo selector");
});
test("ppoc: rellena el mes con encargado arriba y hermanos de los carritos, sin repetir", () => {
  const P = X.repartirMes({ turnos, zonas: ["Plaza", "Mercado"] }, hermanos(), cfg, 2026, 12);
  const mes = P.meses["2026-12"];
  const martes = mes.salidas.filter((s) => s.turno === "mar");
  assert.equal(martes.length, 5, "5 martes en diciembre de 2026");
  for (const s of martes) {
    assert.ok(["Anciano Uno", "Siervo Dos"].includes(s.enc), "lleva la salida quien puede y quiere el martes");
    assert.equal(s.hs.length, 1);
    assert.ok(!s.hs.includes(s.enc));
    assert.ok(!s.hs.includes("Hermano Fuera"), "quien se ha ido no sale");
  }
  // los del martes: nadie repite hasta que hayan salido todos
  const veces = {};
  for (const s of martes) for (const n of s.hs) veces[n] = (veces[n] || 0) + 1;
  assert.ok(Math.max(...Object.values(veces)) - Math.min(...Object.values(veces)) <= 1, JSON.stringify(veces));
  assert.equal(Object.values(veces).reduce((a, b) => a + b, 0), 5, "se cubre una plaza adicional cada martes");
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
  assert.equal(s2.hs.length, 1, "el encargado cubre la otra plaza");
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

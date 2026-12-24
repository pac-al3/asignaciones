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

test("ppoc: cada turno se lee con el día entero y sus horas", () => {
  const P = X.normalizar({ turnos: [{ id: "c", dia: 1, ini: "12:30", fin: "13:30" }, ...turnos], salidasCongregacion: [
    { id: "s", dia: 1, hora: "10:00", lugar: "Salón" }, { id: "u", dia: 5, hora: "09:30", lugar: "Salón" }, { id: "w", dia: 5, hora: "11:00", lugar: "Salón" }, { id: "v", dia: 2, hora: "17:00", lugar: "Salón" }] });
  assert.deepEqual(X.diaYHoras(P, "3t", "es"), { dia: "Jueves", horas: "de 18:00 a 20:00" });
  assert.deepEqual(X.diaYHoras(P, "1m", "es", true), { dia: "Martes", horas: "de 10:00 a 12:30 y de 12:30 a 13:30" });
  assert.equal(X.diaYHoras(P, "5m", "es").horas, "de 10:00 a 12:30");
  assert.equal(X.diaYHoras(P, "5m", "va", true).horas, "a les 09:30 i de 10:00 a 12:30");
  assert.deepEqual(X.diaYHoras(P, "2t", "es", true), { dia: "Miércoles", horas: "a las 17:00" });
});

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
  const otra = { nombre: "Participante", sexo: "H", privilegio: "bautizado", ppoc: ["1m"] };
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
  delete carrito.otroLugar; carrito.zona = "Mercado";
  assert.equal(X.salidaVinculada(mes, carrito), undefined, "lo preparado antes de la 1.0.139 en otro lugar sigue suelto");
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
test("ppoc: una salida semanal se quita también del mes desde un día, sin tocar los carritos, y se puede devolver", () => {
  const salida = { id: "salida", dia: 1, hora: "10:00", lugar: "Salón" };
  const carro = { id: "carro", dia: 1, ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 2, salidaCongregacion: "salida" };
  const P = X.repartirMes({ salidasCongregacion: [salida], turnos: [carro] }, hermanos(), {}, 2026, 12);
  const antes = structuredClone(P);
  const mes = () => P.meses["2026-12"].salidas;
  assert.equal(X.puestasDesde(P, "salida", "2026-12-08").length, 4);
  const fuera = X.quitarPuestas(P, "salida", "2026-12-08");
  assert.equal(fuera.length, 4);
  assert.deepEqual(mes().filter((s) => s.tipo === "salida_congregacion").map((s) => s.f), ["2026-12-01"], "la pasada se queda");
  assert.equal(mes().filter((s) => s.turno === "carro").length, 5, "los carritos se quedan");
  X.devolverPuestas(P, fuera); X.devolverPuestas(P, fuera);
  const porId = (p) => p.meses["2026-12"].salidas.slice().sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(porId(P), porId(antes), "al deshacer vuelven, sin repetirse");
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

// ---------------------------------------------------------------- 1.0.138 matrimonios y turnos de dos
const L = await import("../js/logica.js");
const { fusion } = await import("../js/datos/nube-fusion.js");
const gente = (H, M, extra = {}) => [...H.map((n) => h(n, { ppoc: ["1m"], ...extra })), ...M.map((n) => h(n, { sexo: "M", ppoc: ["1m"], ...extra }))];
const de = (hs, n) => hs.find((x) => x.nombre === n);
const turno = (plazas, extra = {}) => ({ id: "t", dia: 1, ini: "10:00", fin: "12:00", zona: "Plaza", plazas, ...extra });
const reparte = (hs, plazas, salidas = [], extra = {}) => X.repartirMes({ zonas: ["Plaza"], turnos: [turno(plazas, extra)], meses: { "2027-03": { salidas, festivos: [] } } }, hs, {}, 2027, 3).meses["2027-03"].salidas;
const quienes = (s) => [s.enc, ...s.hs].filter(Boolean).sort();
const van = (ss, a, b) => ss.filter((s) => quienes(s).includes(a) && quienes(s).includes(b)).length;
const juntosSiempre = (ss, a, b) => { assert.equal(con(ss, a), van(ss, a, b), JSON.stringify(ss.map(quienes))); assert.equal(con(ss, b), van(ss, a, b), JSON.stringify(ss.map(quienes))); };
const con = (ss, a) => ss.filter((s) => quienes(s).includes(a)).length;

test("casado con: vale para los dos, se cambia y se quita en los dos, y conserva las etiquetas", () => {
  const hs = gente(["Juan", "Luis"], ["Eva", "Sara"]);
  de(hs, "Eva").etiquetas = ["precursor"];
  L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  assert.equal(L.conyuge(hs, de(hs, "Eva")).nombre, "Juan");
  assert.equal(L.vanJuntos(hs, de(hs, "Juan")).nombre, "Eva");
  assert.deepEqual(de(hs, "Eva").etiquetas, ["precursor", "casado"]);
  L.ponerJuntos(hs, de(hs, "Eva"), false);
  assert.equal(L.vanJuntos(hs, de(hs, "Juan")), null, "la casilla es de los dos");
  L.casar(hs, de(hs, "Juan"), de(hs, "Sara"));
  assert.equal(L.conyuge(hs, de(hs, "Eva")), null);
  assert.equal(de(hs, "Eva").conyuge, undefined);
  assert.equal(L.vanJuntos(hs, de(hs, "Sara")).nombre, "Juan", "un vínculo nuevo empieza marcado");
  L.casar(hs, de(hs, "Sara"), null);
  assert.ok(hs.every((x) => !("conyuge" in x) && !("juntos_ppoc" in x)));
  assert.deepEqual(de(hs, "Eva").etiquetas, ["precursor", "casado"], "las etiquetas no se borran");
  // un vínculo a medias (solo en una ficha) no cuenta
  de(hs, "Luis").conyuge = "Eva";
  assert.equal(L.conyuge(hs, de(hs, "Luis")), null);
});
test("casado con: se fusiona con lo que cambie otro dispositivo", () => {
  const base = gente(["Juan"], ["Eva"]), aqui = structuredClone(base), alli = structuredClone(base);
  L.casar(aqui, aqui[0], aqui[1]); alli[1].telefono = "600"; alli[0].ppoc = ["1m", "3t"];
  const r = fusion(base, aqui, alli);
  assert.equal(L.conyuge(r, r[0]).nombre, "Eva"); assert.equal(de(r, "Eva").telefono, "600"); assert.deepEqual(de(r, "Juan").ppoc, ["1m", "3t"]);
  const quitado = structuredClone(r); L.casar(quitado, quitado[0], null);
  const r2 = fusion(r, quitado, structuredClone(r));
  assert.ok(r2.every((x) => !x.conyuge));
});
test("ppoc: un matrimonio que puede sale junto y todos salen por igual", () => {
  const hs = gente(["Juan", "Luis", "Pedro"], ["Eva", "Sara", "Rut"]);
  L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  const ss = reparte(hs, 2);
  assert.equal(con(ss, "Juan"), van(ss, "Juan", "Eva")); assert.equal(con(ss, "Eva"), van(ss, "Juan", "Eva"));
  assert.ok(van(ss, "Juan", "Eva") >= 1);
  for (const s of ss) assert.equal(quienes(s).length, 2);
  const ns = hs.map((x) => con(ss, x.nombre)); assert.ok(Math.max(...ns) - Math.min(...ns) <= 1, String(ns));
  // sin la casilla, siguen pudiendo ir juntos, pero no se busca
  L.ponerJuntos(hs, de(hs, "Juan"), false);
  assert.equal(reparte(hs, 2).length, 5);
});
test("ppoc: en un turno de dos, hermano y hermana solo si son matrimonio; si no hay nadie más, hueco con motivo", () => {
  const hs = gente(["Juan"], ["Eva", "Sara"]);
  for (const s of reparte(hs, 2)) assert.deepEqual(quienes(s).filter((n) => n !== "Juan").length === 2 || quienes(s).length === 1, true, quienes(s).join());
  const dos = gente(["Juan"], ["Eva"]);
  const P = X.repartirMes({ turnos: [turno(2)], meses: {} }, dos, {}, 2027, 3), ss = P.meses["2027-03"].salidas;
  assert.ok(ss.every((s) => quienes(s).length === 1));
  const av = X.avisos(P, 2027, 3, dos).filter((a) => a.tipo === "faltan");
  assert.ok(av.length === 5 && av.every((a) => a.motivo === "H" || a.motivo === "M"));
  L.casar(dos, dos[0], dos[1]);
  assert.ok(reparte(dos, 2).every((s) => quienes(s).length === 2));
  // de otro tamaño, sin cambios
  assert.ok(reparte(gente(["Juan"], ["Eva", "Sara"]), 3).every((s) => quienes(s).length === 3));
});
test("ppoc: con una plaza va otra persona, y uno de los dos si no hay nadie más", () => {
  const hs = gente(["Juan", "Luis"], ["Eva", "Sara", "Rut", "Lia", "Noa"]);
  L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  const ss = reparte(hs, 1); assert.equal(con(ss, "Juan") + con(ss, "Eva"), 0);
  const solos = gente(["Juan"], ["Eva"]); L.casar(solos, solos[0], solos[1]);
  assert.ok(reparte(solos, 1).every((s) => quienes(s).length === 1));
});
test("ppoc: si solo puede uno sale como siempre; si pueden los dos, van juntos aunque uno lleve más", () => {
  const hs = gente(["Juan", "Luis"], ["Eva"]); de(hs, "Eva").ppoc = ["3t"];
  L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  assert.ok(reparte(hs, 2).every((s) => quienes(s).join() === "Juan,Luis"));
  const b = gente(["Juan"], ["Eva"]); L.casar(b, b[0], b[1]);
  const puestas = [1, 3].map((d, i) => ({ id: "m" + i, turno: "otro", f: `2027-03-0${d}`, ini: "18:00", fin: "19:00", zona: "", plazas: 1, enc: "", hs: ["Juan"] }));
  const ss = reparte(b, 2, puestas).filter((s) => s.turno === "t");
  assert.ok(ss.every((s) => quienes(s).join() === "Eva,Juan"), JSON.stringify(ss.map(quienes)));
});
test("ppoc: lo puesto a mano no se toca; si es uno de los dos, se añade el otro", () => {
  const hs = gente(["Juan", "Luis"], ["Eva", "Sara"]); L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  const mano = (id, f, ns, plazas = 2) => ({ id, turno: "t", f, ini: "10:00", fin: "12:00", zona: "Plaza", plazas, enc: "", hs: ns });
  const ss = reparte(hs, 2, [mano("a", "2027-03-02", ["Eva"]), mano("b", "2027-03-09", ["Luis", "Sara"])]);
  assert.deepEqual(ss[0].hs, ["Eva", "Juan"]); assert.deepEqual(ss[1].hs, ["Luis", "Sara"]);
  const av = X.avisos({ meses: { "2027-03": { salidas: ss, festivos: [] } } }, 2027, 3, hs);
  assert.deepEqual(av.filter((a) => a.tipo === "mixto").map((a) => a.f), ["2027-03-09"]);
});
test("ppoc: quien dirige también cumple la regla, con su esposa o con otro hermano", () => {
  const hs = gente(["Juan", "Luis"], ["Eva", "Sara", "Rut"]); de(hs, "Juan").ppoc_dias_enc = ["1m"];
  assert.ok(reparte(hs, 2, [], { reunionEnZona: true }).every((s) => s.enc === "Juan" && s.hs.join() === "Luis"));
  L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  const ss = reparte(hs, 2, [], { reunionEnZona: true });
  assert.equal(van(ss, "Juan", "Eva"), 5, "siempre con Eva");
});
test("ppoc: si la ficha no dice si es hermano o hermana, no se adivina y se avisa", () => {
  const hs = gente(["Juan"], ["Eva"]); delete hs[1].sexo;
  const P = X.repartirMes({ turnos: [turno(2)], meses: {} }, hs, {}, 2027, 3);
  assert.ok(P.meses["2027-03"].salidas.every((s) => quienes(s).length === 2));
  assert.deepEqual(X.avisos(P, 2027, 3, hs).filter((a) => a.tipo === "sin_sexo").map((a) => a.nombre), ["Eva"]);
});

test("ppoc 1.0.160: un matrimonio no se separa para acompañar a otra persona", () => {
  const hs = gente(["Juan", "Luis", "Pedro"], ["Eva", "Sara"]); L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  const ss = reparte(hs, 2);
  juntosSiempre(ss, "Juan", "Eva");
  assert.ok(ss.every((s) => quienes(s).length === 2)); assert.ok(van(ss, "Juan", "Eva") >= 1);
});
test("ppoc 1.0.160: en un turno de tres, si va uno del matrimonio va también el otro, sin dejar huecos si hay gente", () => {
  const hs = gente(["Juan", "Luis"], ["Eva", "Sara"]); L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  let ss = reparte(hs, 3);
  juntosSiempre(ss, "Juan", "Eva"); assert.ok(ss.every((s) => quienes(s).length === 3), JSON.stringify(ss.map(quienes)));
  assert.ok(con(ss, "Luis") >= 2 && con(ss, "Sara") >= 2);
  // dos matrimonios y nadie más: antes un hueco que medio matrimonio
  const dos = gente(["Juan", "Luis"], ["Eva", "Sara"]); L.casar(dos, dos[0], dos[2]); L.casar(dos, dos[1], dos[3]);
  ss = reparte(dos, 3); juntosSiempre(ss, "Juan", "Eva"); juntosSiempre(ss, "Luis", "Sara");
  assert.ok(ss.every((s) => quienes(s).length === 2));
  assert.ok(reparte(dos, 4).every((s) => quienes(s).length === 4));
});
test("ppoc 1.0.160: si uno del matrimonio no puede ese día, el otro puede ir con otra persona", () => {
  const hs = gente(["Juan", "Luis"], ["Eva"]); L.casar(hs, hs[0], hs[2]); de(hs, "Eva").ppoc = ["3t"];
  assert.ok(reparte(hs, 3).every((s) => quienes(s).join() === "Juan,Luis"));
});
test("ppoc 1.0.160: quien prefiere a otra persona en un turno de tres lleva también a su cónyuge", () => {
  const hs = gente(["Juan", "Luis", "Pedro"], ["Eva", "Sara"]); L.casar(hs, de(hs, "Juan"), de(hs, "Eva")); prefiere(hs, "Juan", "Luis");
  const ss = reparte(hs, 3); assert.ok(ss.filter((s) => quienes(s).includes("Juan")).length >= 1);
  assert.ok(ss.filter((s) => quienes(s).includes("Juan")).every((s) => quienes(s).includes("Eva")), JSON.stringify(ss.map(quienes)));
});
test("ppoc 1.0.160: quien ha ido la semana anterior deja paso a los demás, también al empezar el mes", () => {
  const hs = gente(["Juan", "Luis", "Pedro", "Tomás"], []);
  const ya = (f, ns) => ({ id: f, turno: "otro", f, ini: "18:00", fin: "19:00", zona: "", plazas: 2, enc: "", hs: ns });
  // Pedro y Tomás llevan más este mes, pero la semana pasada fueron Juan y Luis
  const otros = (f) => ({ ...ya(f, ["Otro", "Otra"]), turno: "t" });
  const ss = reparte(hs, 2, [otros("2027-03-02"), otros("2027-03-09"), ya("2027-03-01", ["Pedro", "Tomás"]), ya("2027-03-03", ["Pedro", "Tomás"]), ya("2027-03-10", ["Juan", "Luis"])]);
  assert.deepEqual(quienes(ss.find((s) => s.f === "2027-03-16")), ["Pedro", "Tomás"]);
  // el 23 de febrero fueron Juan y Luis: el 2 de marzo, los otros dos
  const P = X.repartirMes({ turnos: [turno(2)], meses: { "2027-02": { salidas: [ya("2027-02-23", ["Juan", "Luis"])], festivos: [] } } }, hs, {}, 2027, 3);
  assert.deepEqual(quienes(P.meses["2027-03"].salidas[0]), ["Pedro", "Tomás"]);
  // si no hay nadie más, se repite antes que dejar el hueco
  assert.ok(reparte(gente(["Juan", "Luis"], []), 2).every((s) => quienes(s).length === 2));
});
test("ppoc 1.0.160: el mes siguiente van antes quienes no fueron, y luego quienes fueron menos", () => {
  const hs = gente(["Ana", "Beto", "Caio", "Dani"], []);
  const ya = (f, ns) => ({ id: f, turno: "otro", f, ini: "18:00", fin: "19:00", zona: "", plazas: 2, enc: "", hs: ns });
  // Ana y Beto fueron tres veces en febrero; Caio, una y después; Dani, ninguna
  const antes = [ya("2027-02-01", ["Ana", "Beto"]), ya("2027-02-04", ["Ana", "Beto"]), ya("2027-02-09", ["Ana", "Beto"]), ya("2027-02-16", ["Caio"])];
  const P = X.repartirMes({ turnos: [turno(2)], meses: { "2027-02": { salidas: antes, festivos: [] } } }, hs, {}, 2027, 3);
  assert.deepEqual(quienes(P.meses["2027-03"].salidas[0]), ["Caio", "Dani"]);
});

// ---------------------------------------------------------------- 1.0.139 lugares de salida aparte y vínculo con otro lugar
test("ppoc: los lugares de salida empiezan con los que ya se usan, sin repetir, y no tocan las zonas", () => {
  const P = X.normalizar({ zonas: ["Plaza", "Mercado"], salidasCongregacion: [{ id: "a", dia: 1, hora: "10:00", lugar: "Salón" }, { id: "b", dia: 2, hora: "10:00", lugar: "salón " }, { id: "c", dia: 3, hora: "10:00", lugar: "" }, { id: "d", dia: 4, hora: "10:00", lugar: "Plaza" }] });
  const antes = structuredClone(P);
  assert.deepEqual(X.lugaresSalida(undefined, P), ["Salón", "Plaza"]);
  assert.deepEqual(X.lugaresSalida(X.lugaresSalida(undefined, P), P), ["Salón", "Plaza"], "repetirlo no cambia nada");
  assert.deepEqual(X.lugaresSalida([], P), [], "si se han quitado todos, no vuelven");
  assert.deepEqual(P, antes);
});
test("ppoc: los lugares de salida se fusionan, y un dispositivo antiguo que guarda la predicación no los borra", () => {
  const base = { ppoc: { zonas: ["Plaza"] }, ppoc_lugares: ["Salón"] };
  const r = fusion(base, { ...base, ppoc_lugares: ["Salón", "Parque"] }, { ...base, ppoc: { zonas: ["Plaza", "Mercado"] } });
  assert.deepEqual(r, { ppoc: { zonas: ["Plaza", "Mercado"] }, ppoc_lugares: ["Salón", "Parque"] });
  assert.deepEqual(fusion({}, { ppoc_lugares: ["Salón", "Norte"] }, { ppoc_lugares: ["Salón"] }).ppoc_lugares.sort(), ["Norte", "Salón"]);
});
test("ppoc: salida y turno unidos con lugares distintos: cada uno conserva el suyo y quien dirige también puede ir al carrito", () => {
  const salida = { id: "salida", dia: 1, hora: "10:00", lugar: "Salón" };
  const carro = { id: "carro", dia: 1, ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 2, salidaCongregacion: "salida" };
  const hs = [h("Director", { ppoc: ["1m"], ppoc_dias_enc: ["1m"] }), h("Uno", { ppoc: ["1m"], ppoc_dias_enc: [] }), h("Dos", { ppoc: ["1m"], ppoc_dias_enc: [] })];
  const P = X.repartirMes({ salidasCongregacion: [salida], turnos: [carro] }, hs, {}, 2026, 12), mes = P.meses["2026-12"];
  for (const c of mes.salidas.filter((s) => s.turno === "carro")) {
    const v = X.salidaVinculada(mes, c);
    assert.equal(v.zona, "Salón"); assert.equal(c.zona, "Plaza"); assert.equal(v.enc, "Director");
    assert.equal(X.mismoLugar(c, v), false);
    assert.ok(c.hs.includes("Director") && c.hs.length === 2, "quien dirige va también al carrito");
  }
  assert.equal(X.cuentas(P, 2026, 12)["director"].hs, 0, "es la misma salida: no cuenta dos veces");
  assert.equal(X.cuentas(P, 2026, 12)["director"].enc, 5);
  assert.ok(!X.avisos(P, 2026, 12, hs).some((x) => x.tipo === "mismo_dia"));
  // si no quiere carritos ese día, solo dirige
  const Q = X.repartirMes({ salidasCongregacion: [salida], turnos: [carro] }, [{ ...hs[0], ppoc: [] }, hs[1], hs[2]], {}, 2026, 12);
  assert.ok(Q.meses["2026-12"].salidas.filter((s) => s.turno === "carro").every((c) => [...c.hs].sort().join() === "Dos,Uno"));
  // sin unir también puede, pero antes van los que esa semana no salen
  const R = X.repartirMes({ salidasCongregacion: [salida], turnos: [{ ...carro, salidaCongregacion: undefined }] }, hs, {}, 2026, 12);
  assert.ok(R.meses["2026-12"].salidas.filter((s) => s.turno === "carro").every((c) => !c.hs.includes("Director")));
  for (const hora of ["10:00", "09:30"]) {
    const T = X.repartirMes({ salidasCongregacion: [{ ...salida, hora }], turnos: [{ ...carro, salidaCongregacion: undefined }] }, [hs[0], hs[1]], {}, 2026, 12);
    assert.ok(T.meses["2026-12"].salidas.filter((s) => s.turno === "carro").every((c) => [...c.hs].sort().join() === "Director,Uno"), "si falta gente, va quien dirige");
    assert.ok(!X.avisos(T, 2026, 12, hs).some((x) => ["mismo_dia", "misma_semana"].includes(x.tipo)), "sin aviso de choque");
    const V = X.repartirMes({ salidasCongregacion: [{ ...salida, hora }], turnos: [carro] }, hs, {}, 2026, 12);
    assert.ok(V.meses["2026-12"].salidas.filter((s) => s.turno === "carro").every((c) => c.hs.includes("Director")));
    assert.ok(!X.avisos(V, 2026, 12, hs).some((x) => ["mismo_dia", "misma_semana"].includes(x.tipo)));
  }
  // quien ya está en un carrito puesto a mano también puede dirigir la salida de ese día
  const mano = { id: "m", turno: "carro", f: "2026-12-01", ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 1, enc: "", hs: ["Director"] };
  const W = X.repartirMes({ salidasCongregacion: [salida], turnos: [], meses: { "2026-12": { salidas: [mano], festivos: [] } } }, hs, {}, 2026, 12);
  assert.equal(W.meses["2026-12"].salidas.find((s) => s.tipo && s.f === "2026-12-01").enc, "Director");
  // dos carritos el mismo día, no
  const Z = X.repartirMes({ turnos: [{ ...carro, salidaCongregacion: undefined, plazas: 1 }, { ...carro, id: "c2", salidaCongregacion: undefined, plazas: 1 }] }, [hs[1]], {}, 2026, 12);
  assert.ok(Z.meses["2026-12"].salidas.filter((s) => s.f === "2026-12-01").flatMap((s) => s.hs).length === 1);
});
test("ppoc 1.0.146: quién sale cada sábado, veces al mes", () => {
  const cfg = { grupos_campo: { n: 4, resp: {} } };
  const regla = (id, quien, grupos, veces, cuando) => ({ id, quien, grupos, veces, cuando });
  const conReglas = (reglas, meses = {}) => X.normalizar({ salidasCongregacion: [{ id: "s", dia: 5, hora: "10:00", lugar: "Salón", reglas }], meses });
  const ver = (P, a, m, op) => X.planGrupos(P, cfg, P.salidasCongregacion[0], a, m, op).plan.map((p) => p.grupos ? p.grupos.join("+") || "todos" : "-");
  const tres = [regla("a", "todos", [], 1, 1), regla("b", "grupos", [1, 2], 2, 0), regla("c", "grupos", [3, 4], 1, "resto")];
  // enero de 2027 tiene cinco sábados; febrero, cuatro
  assert.deepEqual(ver(conReglas(tres), 2027, 1), ["todos", "1+2", "3+4", "1+2", "3+4"]);
  assert.deepEqual(ver(conReglas(tres), 2027, 2).sort(), ["1+2", "1+2", "3+4", "todos"]);
  assert.deepEqual(ver(conReglas([regla("a", "grupos", [2], 4, 0)]), 2027, 2), ["2", "2", "2", "2"]);
  assert.equal(ver(conReglas([regla("a", "grupos", [2], 4, 0)]), 2027, 1).filter((x) => x === "-").length, 1, "lo que sobra queda sin elegir");
  assert.equal(ver(conReglas([regla("a", "todos", [], 1, -1)]), 2027, 1).at(-1), "todos");
  // no caben todas: se dice
  const muchas = conReglas([regla("a", "grupos", [1], 3, 0), regla("b", "grupos", [2], 3, 0)]);
  assert.equal(X.planGrupos(muchas, cfg, muchas.salidasCongregacion[0], 2027, 2).sinSitio, 2);
  // incompletas o de un grupo que ya no existe: no ponen nada (y nunca «toda la congregación»)
  assert.deepEqual(ver(conReglas([regla("a", "grupos", [], 4, 0), regla("b", "grupos", [9], 1, 0)]), 2027, 2), ["-", "-", "-", "-"]);
  // por turno: sigue el mes siguiente donde se quedó
  const T = conReglas([regla("t", "turno", [], 1, "resto")]);
  X.repartirMes(T, [], cfg, 2027, 1);
  const T2 = X.repartirMes(T, [], cfg, 2027, 1);
  assert.deepEqual(T2.meses["2027-01"].salidas.map((s) => s.grupos[0]), [1, 2, 3, 4, 1]);
  assert.deepEqual(ver(T2, 2027, 2), ["2", "3", "4", "1"]);
  // rellenar respeta lo puesto a mano y lo cuenta; un festivo no gasta turno
  const M = conReglas(tres, { "2027-01": { festivos: ["2027-01-02"], salidas: [{ id: "x", turno: "s", tipo: "salida_congregacion", f: "2027-01-23", ini: "10:00", fin: "", zona: "Salón", plazas: 0, grupo: false, enc: "", hs: [], grupos: [1, 2] }] } });
  const R = X.repartirMes(M, [], cfg, 2027, 1).meses["2027-01"].salidas;
  assert.deepEqual(R.map((s) => s.f.slice(8)), ["09", "16", "23", "30"]);
  assert.deepEqual(R.map((s) => s.grupos.join("+") || "todos").sort(), ["1+2", "1+2", "3+4", "todos"]);
  assert.equal(R[2].grupos.join("+"), "1+2"); assert.equal(R[0].grupos.length, 0);
  // volver a rellenar no cambia nada; sin reglas, no se dice
  assert.deepEqual(X.repartirMes(M, [], cfg, 2027, 1).meses["2027-01"].salidas.map((s) => s.grupos), R.map((s) => s.grupos));
  assert.ok(X.repartirMes(conReglas([]), [], cfg, 2027, 1).meses["2027-01"].salidas.every((s) => s.grupos === undefined));
});
test("ppoc 1.0.149: extras de las salidas, apagados si no se activan", () => {
  const hs = ["Abel", "Bruno", "Carlos", "David"].map((n, i) => [n, i + 1]).map(([n, g]) => h(n, { privilegio: "anciano", grupo_campo: g, ppoc: [], ppoc_dias_enc: [] })).concat(h("Otro", { ppoc: [], ppoc_dias_enc: ["5m"] }));
  const base = { grupos_campo: { n: 4, resp: { 1: "Abel", 2: "Bruno", 3: "Carlos", 4: "David" } },
    eventos: [{ id: "w", dia: 5, hora: "11:00", lugar: "Salón" }, { id: "v", tipo: "visita", fecha: "2027-01-12" }, { id: "a", tipo: "circuito", fecha: "2027-01-23" }] };
  const salida = (reglas, mas = {}) => ({ salidasCongregacion: [{ id: "s", dia: 5, hora: "10:00", lugar: "Salón", reglas, ...mas }] });
  const mes = (P, cfg) => X.repartirMes(P, hs, cfg, 2027, 1).meses["2027-01"].salidas;
  const turno = [{ id: "t", quien: "turno", grupos: [], veces: 1, cuando: "resto" }];
  // apagados: cinco sábados, dirige quien puede ese día
  const A = mes(salida(turno), base);
  assert.equal(A.length, 5); assert.ok(A.every((s) => s.enc === "Otro"));
  // encargado del grupo
  assert.deepEqual(mes(salida(turno), { ...base, ppoc_extras: { encGrupo: true } }).map((s) => s.enc), ["Abel", "Bruno", "Carlos", "David", "Abel"]);
  // si el responsable está fuera, dirige quien pueda
  const fuera = hs.map((x) => x.nombre === "Bruno" ? { ...x, fuera: [["2027-01-01", "2027-01-31"]] } : x);
  const F = X.repartirMes(salida(turno), fuera, { ...base, ppoc_extras: { encGrupo: true } }, 2027, 1).meses["2027-01"].salidas[1];
  assert.deepEqual([F.grupos, F.enc], [[2], "Otro"]);
  // semanas especiales: visita, todos juntos; asamblea, ese sábado no hay salida; el turno no se salta a nadie
  const E = mes(salida(turno), { ...base, ppoc_extras: { especiales: true } });
  assert.deepEqual(E.map((s) => [s.f.slice(8), s.grupos.join()]), [["02", "1"], ["09", "2"], ["16", ""], ["30", "3"]]);
  assert.deepEqual(mes(salida([]), { ...base, ppoc_extras: { especiales: true } }).map((s) => s.grupos), [undefined, undefined, [], undefined]);
  // 1.0.155: esos días tampoco hay carritos; en la regional, desde el viernes. Lo puesto a mano se queda
  const conCarros = (tipo, extras, meses = {}) => mes({ ...salida([]), meses, turnos: [3, 4, 5, 6].map((dia) => ({ id: `c${dia}`, dia, ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 2, grupo: dia === 5 })) },
    { ...base, eventos: [{ id: "a", tipo, fecha: "2027-01-23" }], ppoc_extras: extras }).filter((s) => s.f >= "2027-01-18" && s.f <= "2027-01-24").map((s) => s.f.slice(8) + (s.tipo ? "s" : "c"));
  assert.deepEqual(conCarros("circuito", { especiales: true }), ["21c", "22c"]);
  assert.deepEqual(conCarros("regional", { especiales: true }), ["21c"]);
  assert.equal(conCarros("circuito", {}).length, 5, "sin activarlo, todo sigue igual");
  const puesto = { id: "p", turno: "c6", f: "2027-01-24", ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 2, enc: "", hs: ["Abel", "Bruno"] };
  assert.deepEqual(conCarros("circuito", { especiales: true }, { "2027-01": { salidas: [puesto], festivos: [] } }), ["21c", "22c", "24c"]);
  // cada grupo en su sitio
  const C = X.repartirMes(salida([{ id: "c", quien: "cada", grupos: [], veces: 1, cuando: 1 }], { lugaresGrupo: { 2: "Parque" } }), hs, base, 2027, 1), c = C.meses["2027-01"].salidas[0];
  assert.deepEqual(c.sitios.map((x) => [x.g, x.lugar, x.enc]), [[1, "Salón", "Abel"], [2, "Parque", "Bruno"], [3, "Salón", "Carlos"], [4, "Salón", "David"]]);
  assert.equal(c.enc, "");
  assert.ok(!X.avisos(C, 2027, 1, hs).some((x) => x.s === c), "no falta encargado");
  assert.equal(X.cuentas(C, 2027, 1)["bruno"].enc, 1);
  assert.deepEqual(X.vecesPorGrupo(C.meses["2027-01"], 4), [1, 1, 1, 1]);
  assert.equal(X.vecesPorGrupo({ salidas: A.map(({ grupos, ...s }) => s), festivos: [] }, 4), null);
  assert.deepEqual(X.vecesPorGrupo({ salidas: A, festivos: [] }, 4), [2, 1, 1, 1]);
  // rellenar otra vez no cambia nada
  const otra = JSON.stringify(C.meses); X.repartirMes(C, hs, base, 2027, 1); assert.equal(JSON.stringify(C.meses), otra);
});

test("ppoc 1.0.158: el mes repartido, con los grupos de dos en dos", () => {
  const ns = ["Abel", "Bruno", "Carlos", "David"], hs = ns.map((n, i) => h(n, { privilegio: "anciano", grupo_campo: i + 1, ppoc: [], ppoc_dias_enc: [] }));
  const cfg = { grupos_campo: { n: 4, resp: Object.fromEntries(ns.map((n, i) => [i + 1, n])) } };
  const reglas = (parejas) => [{ id: "a", quien: "todos", grupos: [], veces: 1, cuando: 0 }, { id: "b", quien: "cada", grupos: [], veces: 1, cuando: 0 }, { id: "c", quien: "parejas", grupos: [], veces: 1, cuando: "resto", ...(parejas ? { parejas } : {}) }];
  const P0 = (r, mas = {}) => X.normalizar({ salidasCongregacion: [{ id: "s", dia: 5, hora: "10:00", lugar: "Salón", reglas: r, ...mas }] });
  const juntos = (s) => s.sitios.map((x) => X.gruposSitio(x).join("+")).join(" ");
  const ver = (P, k) => P.meses[k].salidas.map((s) => s.sitios ? juntos(s) : s.grupos.length ? "?" : "todos");
  // febrero de 2027 tiene cuatro sábados: uno todos, uno separados y dos de dos en dos, con las mismas parejas todo el mes
  const P = X.repartirMes(P0(reglas(), { lugaresGrupo: { 2: "Parque" } }), hs, cfg, 2027, 2), f = ver(P, "2027-02");
  assert.equal(f.filter((x) => x === "todos").length, 1); assert.equal(f.filter((x) => x === "1 2 3 4").length, 1);
  const dos = f.filter((x) => x.includes("+")); assert.deepEqual(dos, ["1+2 3+4", "1+2 3+4"]);
  // la pareja se reúne donde tenga sitio uno de los dos y dirige uno de sus responsables; nadie dirige siempre
  for (const s of P.meses["2027-02"].salidas.filter((s) => s.sitios?.some((x) => x.con))) for (const x of s.sitios) {
    assert.equal(x.lugar, X.gruposSitio(x).includes(2) ? "Parque" : "Salón"); assert.ok(X.gruposSitio(x).map((g) => ns[g - 1]).includes(x.enc));
  }
  assert.deepEqual(X.vecesPorGrupo(P.meses["2027-02"], 4), [4, 4, 4, 4]);
  const antes = JSON.stringify(P.meses); X.repartirMes(P, hs, cfg, 2027, 2); assert.equal(JSON.stringify(P.meses), antes, "rellenar otra vez no cambia nada");
  // cada mes, otra pareja; al acabar la rueda, vuelve a empezar
  const mesDe = (m) => { X.repartirMes(P, hs, cfg, 2027, m); return [...new Set(ver(P, `2027-0${m}`).filter((x) => x.includes("+")))]; };
  assert.deepEqual([3, 4, 5].map(mesDe), [["1+3 2+4"], ["1+4 2+3"], ["1+2 3+4"]]);
  // rehacer el mes desde la mitad conserva sus parejas
  const sab = P.meses["2027-03"].salidas.filter((s) => s.sitios?.some((x) => x.con)).map((s) => s.f);
  const re = X.planGrupos(P, cfg, P.salidasCongregacion[0], 2027, 3, { rehacerDesde: sab[0].slice(0, 8) + String(Number(sab[0].slice(8)) + 1).padStart(2, "0") }).plan;
  assert.ok(re.filter((p) => p.sitios?.some((x) => x.con)).every((p) => juntos(p) === "1+3 2+4"));
  // una cambiada a mano no rompe la rueda, y un grupo impar sale solo
  assert.deepEqual(X.parejasSiguientes(4, [X.parejasSiguientes(4), [[1], [2], [3, 4]]]), X.parejasSiguientes(4, [X.parejasSiguientes(4)]));
  const cinco = [1, 2, 3, 4, 5].reduce((l) => [...l, X.parejasSiguientes(5, l)], []);
  assert.equal(new Set(cinco.flat().filter((p) => p.length === 2).map(String)).size, 10, "cada grupo con todos los demás");
  assert.ok(cinco.every((r) => r.filter((p) => p.length === 1).length === 1));
  // parejas fijas; un grupo que ya no existe se quita
  const F = X.repartirMes(P0(reglas([[1, 4], [2, 9]])), hs, cfg, 2027, 2);
  assert.deepEqual(ver(F, "2027-02").filter((x) => x.includes("+")), ["1+4 2 3", "1+4 2 3"]);
});

test("ppoc 1.0.158: el lugar por decidir, y no se pierde al ponerlo", () => {
  const cfg = { grupos_campo: { n: 4, resp: {} } }, dos = [[1, 2], [3, 4]], uno = [[1], [2], [3], [4]];
  const lug = (p, l) => X.sitiosDe(p, l, "Salón").map((x) => x.lugar);
  assert.deepEqual(lug(uno, { 2: "", 3: "Parque" }), ["Salón", "", "Parque", "Salón"]);
  assert.deepEqual(lug(dos, { 2: "", 3: "Parque", 4: "" }), ["", "Parque"]);
  assert.deepEqual(lug(dos, { 3: "Parque", parejas: "" }), ["", ""], "de dos en dos, por decidir");
  assert.deepEqual(lug(uno, { 3: "Parque", parejas: "" }), ["Salón", "Salón", "Parque", "Salón"]);
  assert.deepEqual(lug(dos, undefined), ["Salón", "Salón"]);
  const P = X.normalizar({ salidasCongregacion: [{ id: "s", dia: 5, hora: "10:00", lugar: "Salón", lugaresGrupo: { parejas: "" }, reglas: [{ id: "c", quien: "parejas", grupos: [], veces: 1, cuando: "resto" }] }] });
  const Q = X.repartirMes(P, [], cfg, 2027, 2), mes = Q.meses["2027-02"], s = mes.salidas[0], sal = Q.salidasCongregacion[0];
  const plan = () => X.planGrupos(Q, cfg, sal, 2027, 2, { rehacerDesde: "2027-02-01" }).plan;
  assert.deepEqual(s.sitios.map((x) => x.lugar), ["", ""]);
  // se pone el lugar ese día: volver a repartir no lo quita, y no dice que haya cambios
  Object.assign(s.sitios[0], { lugar: "Plaza", decidido: true });
  assert.ok(X.igualPlan(s, plan()[0]));
  s.sitios[1].enc = "Abel"; sal.lugaresGrupo = { parejas: "", 1: "Parque" };
  X.ponerPlan(mes, sal, plan()); assert.equal(s.sitios[0].lugar, "Plaza");
  // si estaba puesto por Atril y ahora está por decidir, sí cambia
  sal.lugaresGrupo = {}; X.ponerPlan(mes, sal, plan()); assert.equal(s.sitios[1].lugar, "Salón");
  sal.lugaresGrupo = { parejas: "" }; assert.ok(!X.igualPlan(s, plan()[0])); X.ponerPlan(mes, sal, plan()); assert.equal(s.sitios[1].lugar, "");
});

test("ppoc 1.0.161: una regla por semana, sin mover nada de sitio", () => {
  const cfg = { grupos_campo: { n: 4, resp: {} } }, cfgE = { ...cfg, ppoc_extras: { especiales: true }, eventos: [{ id: "a", tipo: "circuito", fecha: "2027-02-06" }] };
  const R = (id, quien, cuando, mas = {}) => ({ id, quien, grupos: [], veces: 1, cuando, ...mas });
  const con = (reglas, mas = {}) => X.normalizar({ salidasCongregacion: [{ id: "s", dia: 5, hora: "10:00", lugar: "Salón", reglas, ...mas }] });
  const juntos = (s) => s.sitios.map((x) => X.gruposSitio(x).join("+")).join(" ");
  const ver = (P, k) => P.meses[k].salidas.map((s) => s.sitios ? juntos(s) : s.grupos ? s.grupos.join("+") || "todos" : "-");
  const cinco = [R("a", "todos", 1), R("b", "parejas", 2), R("c", "cada", 3), R("d", "parejas", 4), R("e", "parejas", 5)];
  const P = X.repartirMes(con(cinco), [], cfg, 2027, 1);
  assert.deepEqual(ver(P, "2027-01"), ["todos", "1+2 3+4", "1 2 3 4", "1+2 3+4", "1+2 3+4"]);
  // todas las semanas llevan la misma pareja y cambian a la vez, también si un mes no tiene cinco sábados
  assert.deepEqual([2, 3, 4, 5].map((m) => { X.repartirMes(P, [], cfg, 2027, m); return [...new Set(ver(P, `2027-0${m}`).filter((x) => x.includes("+")))].join("/"); }), ["1+3 2+4", "1+4 2+3", "1+2 3+4", "1+3 2+4"]);
  assert.equal(X.planGrupos(P, cfg, P.salidasCongregacion[0], 2027, 2).sinSitio, 0);
  // las de este mes y las del que viene
  const Q = con(cinco), sq = Q.salidasCongregacion[0], antes = JSON.stringify(Q);
  assert.deepEqual(X.parejasDosMeses(Q, cfg, sq, 2027, 12, X.planGrupos(Q, cfg, sq, 2027, 12).plan), [[[1, 2], [3, 4]], [[1, 3], [2, 4]]]);
  assert.equal(JSON.stringify(Q), antes, "mirar no cambia nada");
  // si el primer sábado hay asamblea, los demás no se corren
  assert.deepEqual(ver(X.repartirMes(con(cinco), [], cfgE, 2027, 2), "2027-02"), ["1+2 3+4", "1 2 3 4", "1+2 3+4"]);
  // una semana sin elegir se queda así
  assert.deepEqual(ver(X.repartirMes(con([cinco[0], cinco[2]]), [], cfg, 2027, 2), "2027-02"), ["todos", "-", "1 2 3 4", "-"]);
  // «por turno» en varias semanas: sigue la cuenta, y también el mes siguiente
  const T = X.repartirMes(con([R("a", "turno", 1), R("b", "todos", 2), R("c", "turno", 3), R("d", "turno", 4)]), [], cfg, 2027, 2);
  X.repartirMes(T, [], cfg, 2027, 3);
  assert.deepEqual([ver(T, "2027-02"), ver(T, "2027-03")], [["1", "todos", "2", "3"], ["4", "todos", "1", "2"]]);

  // lo configurado antes de la 1.0.161: se ve por semanas y, al fijarlo, el mes sale igual y la rueda sigue
  const V = X.repartirMes(con([R("a", "todos", 0), R("b", "cada", 0), R("c", "parejas", "resto")]), [], cfg, 2027, 1), sv = V.salidasCongregacion[0];
  const sem = X.semanasDe(V, cfg, sv, 2027, 2).map((x) => x.regla), previo = X.planGrupos(V, cfg, sv, 2027, 2).plan;
  assert.equal(sem.length, 5); assert.equal(sem[4].id, "c");
  X.fijarSemanas(sv, sem);
  assert.deepEqual(sv.reglas.map((r) => r.cuando), [1, 2, 3, 4, 5]); assert.equal(new Set(sv.reglas.map((r) => r.id)).size, 5);
  const luego = X.planGrupos(V, cfg, sv, 2027, 2).plan;
  assert.deepEqual(luego.map((p) => [p.grupos, p.sitios]), previo.map((p) => [p.grupos, p.sitios]));
  assert.ok(luego.some((p) => p.sitios && juntos(p) === "1+3 2+4"), "enero fue 1 y 2");
  // enero, ya puesto, no se toca
  const enero = JSON.stringify(V.meses["2027-01"]); X.repartirMes(V, [], cfg, 2027, 1); assert.equal(JSON.stringify(V.meses["2027-01"]), enero);
  // por turno, lo mismo
  const W = X.repartirMes(con([R("t", "turno", "resto")]), [], cfg, 2027, 1), sw = W.salidasCongregacion[0];
  X.fijarSemanas(sw, X.semanasDe(W, cfg, sw, 2027, 2).map((x) => x.regla)); X.repartirMes(W, [], cfg, 2027, 2);
  assert.deepEqual(ver(W, "2027-02"), ["2", "3", "4", "1"]);
});
test("ppoc 1.0.161: cada semana puede tener su lugar, sin pisar el que se puso a mano", () => {
  const cfg = { grupos_campo: { n: 4, resp: {} } }, reglas = [1, 2, 3].map((n) => ({ id: `r${n}`, quien: "todos", grupos: [], veces: 1, cuando: n, ...(n === 2 ? { lugar: "Parque" } : {}) }));
  const P = X.repartirMes({ salidasCongregacion: [{ id: "s", dia: 5, hora: "10:00", lugar: "Salón", reglas }] }, [], cfg, 2027, 2), mes = P.meses["2027-02"], sal = P.salidasCongregacion[0];
  const plan = () => X.planGrupos(P, cfg, sal, 2027, 2, { rehacerDesde: "2027-02-01" }).plan, zonas = () => mes.salidas.map((s) => s.zona);
  assert.deepEqual(zonas(), ["Salón", "Parque", "Salón", "Salón"]);
  mes.salidas[0].zona = "Plaza";
  sal.reglas[0].lugar = "Parque"; sal.reglas[2].lugar = "Parque"; delete sal.reglas[1].lugar;
  assert.deepEqual(mes.salidas.map((s, i) => X.igualPlan(s, plan()[i], sal)), [true, false, false, true]);
  X.repartirMes(P, [], cfg, 2027, 2); assert.deepEqual(zonas(), ["Plaza", "Parque", "Salón", "Salón"], "rellenar no cambia lo ya puesto");
  X.ponerPlan(mes, sal, plan()); assert.deepEqual(zonas(), ["Plaza", "Salón", "Parque", "Salón"]);
  assert.ok(mes.salidas.every((s, i) => X.igualPlan(s, plan()[i], sal)));
});

// ---------------------------------------------------------------- 1.0.151 preferencias
const prefiere = (hs, a, b) => { de(hs, a).ppoc_con = b; };
test("preferencias: quien prefiere a alguien sale con esa persona, y todos salen por igual", () => {
  const hs = gente(["Juan", "Luis", "Pedro", "Tomás", "Raúl", "Saúl"], []);
  prefiere(hs, "Saúl", "Juan");
  const ss = reparte(hs, 2);
  assert.ok(van(ss, "Saúl", "Juan") >= 1);
  assert.equal(con(ss, "Saúl"), van(ss, "Saúl", "Juan")); assert.equal(con(ss, "Juan"), van(ss, "Saúl", "Juan"));
  const ns = hs.map((x) => con(ss, x.nombre)); assert.ok(Math.max(...ns) - Math.min(...ns) <= 1, String(ns));
});
test("preferencias: van antes que el matrimonio, pero la de otro no separa a un matrimonio", () => {
  const hs = gente(["Juan", "Luis", "Pedro"], ["Eva", "Sara", "Rut"]); L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  prefiere(hs, "Sara", "Eva");
  let ss = reparte(hs, 2); assert.equal(van(ss, "Sara", "Eva"), 0); assert.ok(van(ss, "Juan", "Eva") >= 1);
  prefiere(hs, "Eva", "Sara");
  ss = reparte(hs, 2); assert.ok(van(ss, "Sara", "Eva") >= 1); assert.equal(van(ss, "Juan", "Eva"), 0);
});
test("preferencias: si varios prefieren a la misma persona, se turnan; y si se prefieren los dos, van primero", () => {
  const hs = gente(["Ana", "Berta", "Carla", "Diana"].map((n) => "H" + n), []);
  prefiere(hs, "HAna", "HDiana"); prefiere(hs, "HBerta", "HDiana");
  const seguidos = reparte(hs, 2);
  assert.ok(van(seguidos, "HAna", "HDiana") >= 1 && van(seguidos, "HBerta", "HDiana") >= 1, JSON.stringify(seguidos.map(quienes)));
  prefiere(hs, "HDiana", "HBerta");
  const ss = reparte(hs, 2); assert.equal(van(ss, "HAna", "HDiana"), 0); assert.equal(con(ss, "HDiana"), van(ss, "HBerta", "HDiana"));
});
test("preferencias: en un turno de dos no saltan la regla de hermano y hermana; en uno de tres sí van juntos", () => {
  const hs = gente(["Juan", "Luis", "Pedro"], ["Eva", "Sara", "Rut"]); prefiere(hs, "Rut", "Juan");
  assert.equal(van(reparte(hs, 2), "Rut", "Juan"), 0);
  const ss = reparte(hs, 3); assert.ok(van(ss, "Rut", "Juan") >= 2);
  assert.ok(ss.every((s) => quienes(s).length === 3));
  const P = X.normalizar({ turnos: [turno(2)] });
  assert.equal(X.pegaPreferencia(P, hs, de(hs, "Rut")), "mixto");
  assert.equal(X.pegaPreferencia(X.normalizar({ turnos: [turno(3)] }), hs, de(hs, "Rut")), "");
  de(hs, "Juan").ppoc = ["3t"];
  assert.equal(X.pegaPreferencia(P, hs, de(hs, "Rut")), "dias");
});
test("preferencias: acompaña a quien se pone a mano o dirige", () => {
  const hs = gente(["Juan", "Luis", "Pedro", "Tomás"], []); prefiere(hs, "Juan", "Tomás");
  const mano = { id: "a", turno: "t", f: "2027-03-02", ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 2, enc: "", hs: ["Juan"] };
  assert.deepEqual(reparte(hs, 2, [mano])[0].hs, ["Juan", "Tomás"]);
  assert.deepEqual(reparte(hs, 2, [{ ...mano, hs: ["Tomás"] }])[0].hs, ["Tomás", "Juan"]);
  de(hs, "Juan").ppoc_dias_enc = ["1m"];
  assert.deepEqual(quienes(reparte(hs, 2, [], { reunionEnZona: true })[0]), ["Juan", "Tomás"]);
});
test("preferencias: siguen al cambiar el nombre, y no cuentan si la persona ya no está o es ella misma", () => {
  const hs = gente(["Juan", "Luis"], []); prefiere(hs, "Juan", "Luis");
  X.renombrarPreferencias(hs, "Luis", "Luis Nuevo"); de(hs, "Luis").nombre = "Luis Nuevo";
  assert.equal(X.gustaCon(hs, hs[0]), hs[1]);
  assert.equal(X.gustaCon([hs[0]], hs[0]), null);
  prefiere(hs, "Juan", "Juan"); assert.equal(X.gustaCon(hs, hs[0]), null);
  assert.ok(reparte(hs, 2).every((s) => quienes(s).length === 2));
});
// ---------------------------------------------------------------- 1.0.154 dirigir la salida no separa a la pareja
const conSalida = (hs, { dirige = 1, salidas = [] } = {}) => X.repartirMes({ zonas: ["Plaza"], turnos: [turno(2)],
  salidasCongregacion: [{ id: "s", dia: dirige, hora: "10:00", lugar: "Salón" }], meses: { "2027-03": { salidas, festivos: [] } } }, hs, {}, 2027, 3).meses["2027-03"].salidas;
const carritos = (ss) => ss.filter((s) => s.tipo !== "salida_congregacion");
const matrimonioYDos = () => {
  const hs = gente(["Juan"], ["Eva", "Sara", "Rut"]);
  L.casar(hs, de(hs, "Juan"), de(hs, "Eva"));
  de(hs, "Juan").ppoc_dias_enc = ["1m", "2m"];
  return hs;
};
test("ppoc: dirigir la salida ese día no separa al matrimonio en el carrito, aunque no estén vinculados", () => {
  const hs = matrimonioYDos(), ss = conSalida(hs), cs = carritos(ss);
  assert.ok(ss.filter((s) => s.tipo === "salida_congregacion").every((s) => s.enc === "Juan"));
  assert.ok(van(cs, "Juan", "Eva") >= 2, JSON.stringify(cs.map(quienes)));
  assert.equal(con(cs, "Eva"), van(cs, "Juan", "Eva")); assert.equal(con(cs, "Juan"), van(cs, "Juan", "Eva"));
  assert.ok(van(cs, "Sara", "Rut") >= 2, "los demás también salen");
  assert.equal(X.avisos({ meses: { "2027-03": { salidas: ss, festivos: [] } } }, 2027, 3, hs).length, 0);
});
test("ppoc 1.0.160: el matrimonio va junto aunque el hermano dirija la salida otro día de la semana, sin aviso", () => {
  const hs = matrimonioYDos(), ss = conSalida(hs, { dirige: 2 }), cs = carritos(ss);
  juntosSiempre(cs, "Juan", "Eva"); assert.ok(van(cs, "Juan", "Eva") >= 2, JSON.stringify(cs.map(quienes)));
  assert.equal(X.avisos({ meses: { "2027-03": { salidas: ss, festivos: [] } } }, 2027, 3, hs).length, 0);
});
test("ppoc: a quien no va con su cónyuge, dirigir la salida otro día le sigue contando esa semana", () => {
  const hs = gente(["Juan", "Luis", "Pedro"], []); de(hs, "Juan").ppoc_dias_enc = ["2m"]; for (const n of ["Luis", "Pedro"]) de(hs, n).ppoc_dias_enc = [];
  assert.equal(con(carritos(conSalida(hs, { dirige: 2 })), "Juan"), 0);
});
test("ppoc 1.0.160: quien dirige con el turno unido va al carrito con su esposa, no solo", () => {
  const hs = matrimonioYDos();
  const cs = carritos(X.repartirMes({ turnos: [turno(3, { salidaCongregacion: "s" })], salidasCongregacion: [{ id: "s", dia: 1, hora: "10:00", lugar: "Salón" }], meses: {} }, hs, {}, 2027, 3).meses["2027-03"].salidas);
  assert.equal(van(cs, "Juan", "Eva"), 5); assert.ok(cs.every((s) => quienes(s).length === 3));
  assert.ok(con(cs, "Sara") >= 2 && con(cs, "Rut") >= 2);
});
test("ppoc: quien ya ha ido a un carrito esa semana no vuelve a salir por dirigir ese día", () => {
  const antes = { id: "x", f: "2027-03-01", ini: "10:00", fin: "12:00", zona: "Plaza", plazas: 2, enc: "", hs: ["Juan", "Otro"] };
  const cs = carritos(conSalida(matrimonioYDos(), { salidas: [antes] })).filter((s) => s.f === "2027-03-02");
  assert.equal(con(cs, "Juan"), 0, JSON.stringify(cs.map(quienes)));
});
test("preferencias: dirigir la salida ese día tampoco separa a quienes prefieren ir juntos", () => {
  const hs = gente(["Juan", "Luis", "Pedro", "Tomás"], []); prefiere(hs, "Juan", "Luis");
  de(hs, "Juan").ppoc_dias_enc = ["1m"]; for (const n of ["Luis", "Pedro", "Tomás"]) de(hs, n).ppoc_dias_enc = [];
  const cs = carritos(conSalida(hs));
  assert.ok(van(cs, "Juan", "Luis") >= 2, JSON.stringify(cs.map(quienes)));
});

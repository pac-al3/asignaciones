// @ts-check
// Pruebas de la lógica (sin navegador). node --test pruebas/
import { sinColumnas } from "../js/comun/plantillas-columnas.js";
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { datosPrueba } from "./datos.mjs";
import { huecosServiciosSemana } from "../js/turnos-servicios.js";
const L = await import("../js/logica.js");
const { fusion } = await import("../js/nube.js");

test("al unir los turnos se conservan las cuatro plazas de acomodador y se completa el hueco", () => {
  const semana = {
    acomodador: ["Ana", "", "Carla", "David"],
    finde: { acomodador: ["Carla", "Eva", "Félix", "Gabriel"], oracion: ["Hugo", "Iván"] },
  };
  const servicios = { "2027-01-06": semana };
  const cfg = { puestos2: { acomodador: 4 } };

  assert.equal(L.migrarServicios(servicios, { ...cfg, serv_cada_reunion: true }), false);
  assert.deepEqual(semana.acomodador, ["Ana", "", "Carla", "David"]);
  assert.equal(L.migrarServicios(servicios, cfg), true);
  assert.deepEqual(semana.acomodador, ["Ana", "Eva", "Carla", "David"]);
  assert.deepEqual(semana.finde, { oracion: ["Hugo", "Iván"] });
  assert.equal(L.migrarServicios(servicios, cfg), false);
});

test("Preparar cuenta sonido y vídeo en las plazas configuradas de cada reunión", () => {
  const cfg = { puestos2: { acomodador: 0, micros: 0, audio: 2, plataforma: 0, atalaya: 0 } };
  const semana = { audio: [" ", "", "Ana"], finde: { audio: ["Berta", ""] } };

  assert.equal(huecosServiciosSemana(semana, cfg), 2);
  assert.equal(huecosServiciosSemana(semana, { ...cfg, serv_cada_reunion: true }), 3);
  assert.equal(huecosServiciosSemana(
    { ...semana, sin_entre: "Conmemoración" },
    { ...cfg, serv_cada_reunion: true },
  ), 1);
});

test("Preparar omite las asambleas y la lectura de La Atalaya cuando se suspende", () => {
  const cfg = { puestos2: { acomodador: 0, micros: 0, audio: 0, plataforma: 0 } };

  assert.equal(huecosServiciosSemana({}, cfg), 1);
  assert.equal(huecosServiciosSemana({ sin_atalaya: "Visita" }, cfg), 0);
  assert.equal(huecosServiciosSemana({ asamblea: "Circuito" }, cfg), 0);
  assert.equal(huecosServiciosSemana({ sin_finde: "Conmemoración" }, cfg), 0);
});

test("en línea: conserva cambios distintos en una misma ficha y una baja independiente", () => {
  const base = [{ id: 1, nombre: "Ana", telefono: "111" }, { id: 2, nombre: "Berta" }];
  const local = [{ id: 1, nombre: "Ana", telefono: "222" }, base[1]];
  const remoto = [{ id: 1, nombre: "Ana María", telefono: "111" }];
  assert.deepEqual(fusion(base, local, remoto), [{ id: 1, nombre: "Ana María", telefono: "222" }]);
});

const semanasDe = (d) => Object.values(d.programas).flatMap((p) => p.semanas);
function rellenarAnio(d, cfg = {}, azar = Math.random) {
  const sem = semanasDe(d), mier = sem.map((s) => s.fecha).sort();
  const serv = {};
  L.rellenarServicios(mier, serv, (f) => sem.find((s) => s.fecha === f) || null, d.hermanos, cfg, azar);
  const mas = [];
  for (let k = 1; k <= 2; k++) for (const m of mier) mas.push(L.masDias(m, 7 * mier.length * k));
  L.rellenarServicios(mas, serv, () => null, d.hermanos, cfg, azar);
  return { serv, mier, todas: [...mier, ...mas] };
}

test("servicios: nadie con dos puestos la misma semana ni choques con la reunión", () => {
  const d = datosPrueba();
  const { serv, mier } = rellenarAnio(d);
  const sem = semanasDe(d);
  for (const m of mier) {
    const sv = serv[m];
    const nombres = L.PUESTOS_SEMANA.flatMap((p) => (sv[p] || []).filter(Boolean));
    assert.equal(new Set(nombres).size, nombres.length, `repetido en ${m}`);
    const s = sem.find((x) => x.fecha === m);
    for (const p of L.PUESTOS_SEMANA) for (const n of (sv[p] || []).filter(Boolean)) {
      const c = L.choqueConReunion(n, s, p);
      assert.ok(!(c && c.duro), `${n} en ${p} choca con la reunión el ${m}`);
    }
  }
});

test("La Atalaya: con siervos en «Más», cada mes leen de los dos grupos y los siervos más", () => {
  const d = datosPrueba();
  const { serv, todas } = rellenarAnio(d);
  const priv = (n) => d.hermanos.lista.find((h) => h.nombre === n)?.privilegio;
  const porMes = {};
  for (const m of todas) { const n = (serv[m].atalaya || [])[0]; if (n) (porMes[m.slice(0, 7)] ||= []).push(priv(n)); }
  let s = 0, a = 0;
  for (const [mes, v] of Object.entries(porMes)) {
    if (v.length >= 4) {
      assert.ok(v.includes("siervo") && v.includes("anciano"), `${mes}: solo un grupo (${v.join(",")})`);
    }
    s += v.filter((x) => x === "siervo").length; a += v.filter((x) => x === "anciano").length;
  }
  const ns = d.hermanos.lista.filter((h) => h.privilegio === "siervo").length, na = d.hermanos.lista.filter((h) => h.privilegio === "anciano").length;
  assert.ok(s / ns > 1.4 * (a / na), `cada siervo debería leer bastante más que cada anciano (${s}/${ns} vs ${a}/${na})`);
});

test("rueda: cada uno pasa por varios puestos", () => {
  const d = datosPrueba();
  const { serv } = rellenarAnio(d);
  const porP = {};
  for (const u of L.usoServicios(serv)) if (u[1] !== "oracion") (porP[u[2]] ||= new Set()).add(u[1]);
  const media = Object.values(porP).reduce((k, x) => k + x.size, 0) / Object.keys(porP).length;
  assert.ok(media >= 3, `media de puestos distintos por persona: ${media.toFixed(1)}`);
});

test("Equilibrio: «Mucho más» en micros sale más que la media", () => {
  const d = datosPrueba();
  const fav = d.hermanos.lista.find((h) => L.puedePuesto(h, "micros"));
  fav.frec = { micros: 3 };
  const { serv } = rellenarAnio(d);
  const mic = L.usoServicios(serv).filter((u) => u[1] === "micros");
  const suyas = mic.filter((u) => u[2] === L.clave(fav.nombre)).length;
  const media = mic.length / new Set(mic.map((u) => u[2])).size;
  assert.ok(suyas > media * 1.5, `${suyas} vs media ${media.toFixed(1)}`);
});

test("En línea: juntar cambios de dos personas", () => {
  const base = { "2027-01-06": { micros: ["A", "B"] }, "2027-01-13": { micros: ["C", "D"] } };
  assert.deepEqual(fusion(base, { ...base, "2027-01-06": { micros: ["X", "B"] } }, { ...base, "2027-01-13": { micros: ["C", "Y"] } }),
    { "2027-01-06": { micros: ["X", "B"] }, "2027-01-13": { micros: ["C", "Y"] } });
  const h = { lista: [{ nombre: "Ana", tel: "1" }, { nombre: "Luis", tel: "2" }] };
  assert.deepEqual(fusion(h, { lista: [...h.lista, { nombre: "Nuevo" }] }, { lista: [{ nombre: "Ana", tel: "9" }, h.lista[1]] }).lista,
    [{ nombre: "Ana", tel: "9" }, { nombre: "Luis", tel: "2" }, { nombre: "Nuevo" }]);
  assert.deepEqual(fusion(["a"], ["a", "b"], ["a", "c"]).sort(), ["a", "b", "c"]);
  assert.deepEqual(fusion({ x: 1 }, { x: 2 }, { x: 3 }), { x: 2 });          // choque: se queda lo de aquí
  const hi = [{ fecha: "a", sala: "A", parte: 3 }, { fecha: "a", sala: "A", parte: 4 }];
  assert.equal(fusion(hi, [...hi, { fecha: "b", sala: "A", parte: 3 }], [...hi, { fecha: "b", sala: "A", parte: 4 }]).length, 4);
});

test("presidente del sábado: «Rellenar» no lo pone; solo ancianos y siervos pueden presidir", () => {
  const d = datosPrueba();
  const { serv, todas } = rellenarAnio(d);
  for (const m of todas) {
    const f = (serv[m] || {}).finde || {};
    assert.ok(!((f.oracion || [])[0] || "").trim(), `el ${m} se ha puesto presidente solo`);
  }
  // la oración de conclusión del sábado sí se rellena
  assert.ok(todas.some((m) => (((serv[m] || {}).finde || {}).oracion || [])[1]));
  for (const h of d.hermanos.lista) {
    const activo = h.activo !== false && !h.situacion && h.sexo === "H";
    assert.equal(L.puedePresidir(h, "entre"), activo && h.privilegio === "anciano", h.nombre);
    assert.equal(L.puedePresidir(h, "finde"), activo && ["anciano", "siervo"].includes(h.privilegio), h.nombre);
  }
  // el presidente puesto a mano cuenta como «presidente_finde», no como oración
  const m = todas[0];
  serv[m].finde.oracion[0] = "Presidente Inventado";
  assert.ok(L.usoServicios(serv).some((u) => u[1] === "presidente_finde" && u[3] === m));
});

test("parejas (1.0.77): «nunca con» no se juntan y «mejor con» van juntos si se puede", () => {
  const d = datosPrueba();
  const sem = semanasDe(d);
  // vaciar los ayudantes y elegir dos estudiantes con reglas
  const demos = [];
  for (const s of sem) for (const p of s.maestros) for (const [k, k2] of [["p", "p2"], ["a", "a2"]]) if (p[k] && p[k2]) { demos.push([s, p, k, k2]); }
  assert.ok(demos.length > 4);
  const [, p0, k0] = demos[0];
  const est = L.buscarHermano(d.hermanos, p0[k0]);
  const mismos = d.hermanos.lista.filter((h) => h !== est && h.sexo === est.sexo && L.puede(h, "ayudante", "P"));
  est.no_con = mismos.slice(0, Math.floor(mismos.length / 2)).map((h) => h.nombre);
  for (const [, p, , k2] of demos) p[k2] = "";
  const progs = Object.values(d.programas);
  for (const prog of progs) L.rellenar(prog, prog.semanas.map((_, i) => i), d.hermanos, L.usoPorPersona(progs, []), {});
  for (const [, p, k, k2] of demos) if (L.clave(p[k]) === L.clave(est.nombre))
    assert.ok(!est.no_con.some((n) => L.clave(n) === L.clave(p[k2])), `${est.nombre} con ${p[k2]}`);
  // «mejor con»
  // (alguien libre las semanas en que el estudiante tiene su parte; si no, ese día no se puede juntar)
  for (const [, p, , k2] of demos) p[k2] = "";
  const semEst = demos.filter(([, p, k]) => L.clave(p[k]) === L.clave(est.nombre)).map(([s]) => s);
  const libre = (h) => semEst.some((s) => !L.huecos(s, true).some(([dic, k]) => L.clave(dic[k] || "") === L.clave(h.nombre)));
  const pareja = mismos.filter(libre).at(-1) || mismos.at(-1);
  est.no_con = []; est.pareja = pareja.nombre;
  for (const prog of progs) L.rellenar(prog, prog.semanas.map((_, i) => i), d.hermanos, L.usoPorPersona(progs, []), {});
  const suyas = demos.filter(([, p, k]) => L.clave(p[k]) === L.clave(est.nombre));
  assert.ok(suyas.some(([, p, , k2]) => L.clave(p[k2]) === L.clave(pareja.nombre)), "con su pareja al menos una vez");
});

test("reparto justo (1.0.82): solo algunas semanas, nuevos, lecturas por turno y tiempo", () => {
  assert.equal(L.semanaDelMes("2026-12-02"), 1);
  assert.equal(L.semanaDelMes("2026-12-09"), 2);
  assert.equal(L.semanaDelMes("2026-12-12"), 2);            // el sábado cuenta como la semana de su miércoles
  assert.equal(L.semanaDelMes("2026-12-30"), 5);
  const d = datosPrueba();
  const progs = Object.values(d.programas);
  const sem = semanasDe(d);
  const vaciar = () => { for (const s of sem) for (const [dic, k, rol] of L.huecos(s, true)) if (!["presidente", "oracion"].includes(rol)) dic[k] = ""; };
  // solo la 1.ª semana: nunca sale en las demás
  vaciar();
  const h1 = d.hermanos.lista.find((h) => L.puede(h, "demostracion", "P") && h.privilegio === "bautizado");
  h1.semanas_mes = [1];
  for (const prog of progs) L.rellenar(prog, prog.semanas.map((_, i) => i), d.hermanos, L.usoPorPersona(progs, []), {});
  for (const s of sem) for (const [dic, k] of L.huecos(s, true)) if (L.clave(dic[k] || "") === L.clave(h1.nombre)) assert.equal(L.semanaDelMes(s.fecha), 1, s.fecha);
  delete h1.semanas_mes;
  // nuevo: tiene una parte sencilla en el primer mes
  vaciar();
  const h2 = d.hermanos.lista.filter((h) => L.puede(h, "demostracion", "P") && h !== h1).at(-1);
  h2.nuevo_desde = sem[0].fecha;
  L.rellenar(progs[0], progs[0].semanas.map((_, i) => i), d.hermanos, L.usoPorPersona(progs, []), {});
  const suyas = progs[0].semanas.flatMap((s) => L.huecos(s, true).filter(([dic, k]) => L.clave(dic[k] || "") === L.clave(h2.nombre)).map((x) => x[2]));
  assert.ok(suyas.length >= 1 && !suyas.includes("discurso"), "parte sencilla: " + suyas.join(","));
  // tiempo: una parte de más hace saltar el aviso
  const s0 = sem[0];
  assert.ok(!L.avisosSemana(s0, {}, d.hermanos).some((x) => x[0] === "tiempo"));
  s0.vida[0].min = 40;
  assert.ok(L.avisosSemana(s0, {}, d.hermanos).some((x) => x[0] === "tiempo"));
});

test("nombres cortos en el PDF (1.0.84)", () => {
  assert.equal(L.nombreCorto("Juan García Pérez"), "Juan García");
  assert.equal(L.nombreCorto("José Luis García"), "José Luis García");
  assert.equal(L.nombreCorto("José Luis García Pérez"), "José Luis García");
  assert.equal(L.nombreCorto("Pedro Gómez de la Torre"), "Pedro Gómez");
  assert.equal(L.nombreCorto("Marta Ruiz"), "Marta Ruiz");
});

test("partes de la Guía para un perfil (1.0.88): padres, jóvenes, ancianos o siervos", () => {
  const texto = [
    "7-13 DE DICIEMBRE | SALMOS 1-4",
    "Canción 2 y oración",
    "TESOROS DE LA BIBLIA",
    "1. Confía en Jehová (10 mins.)",
    "2. Busquemos perlas escondidas (10 mins.)",
    "3. Lectura de la Biblia (4 mins.) Sl 1:1-6 (th lección 5).",
    "SEAMOS MEJORES MAESTROS",
    "4. Empecemos conversaciones (3 mins.) PREDICACIÓN INFORMAL. Habla con un compañero de clase. (lmd lección 2 punto 3)",
    "5. Hagamos revisitas (4 mins.) DE CASA EN CASA. La persona le dijo que le preocupa",
    "cómo educar a sus hijos. (lmd lección 9 punto 4)",
    "6. Discurso (5 mins.) ijwbv artículo 3: Acerquémonos a nuestro Padre celestial. (th lección 14)",
    "NUESTRA VIDA CRISTIANA",
    "Canción 12",
    "7. Respetemos la santidad de la sangre (15 mins.) Análisis con el auditorio.",
    "8. Estudio bíblico de la congregación (30 mins.) lfb historia 3",
  ].join("\n");
  const leidas = L.leerGuia(texto, 2026, 12);
  assert.equal(leidas.length, 1);
  const p = L.programaVacio(2026, 12, "es");
  L.aplicarGuia(p, leidas);
  const s = p.semanas.find((x) => x.fecha === leidas[0].fecha);
  assert.deepEqual(s.maestros.map((x) => x.perfil || ""), ["joven", "padres", ""]);
  assert.equal(s.vida[0].perfil, "nombrados");
  assert.equal(s.maestros[1].perfil_motivo, "hijos");
  // al rellenar, solo quien tiene la etiqueta (si hay alguien)
  const d = datosPrueba();
  d.hermanos.lista.forEach((h, i) => { h.etiquetas = h.privilegio === "anciano" ? [] : [i % 2 ? "joven" : "padres"]; });
  L.rellenar(p, [p.semanas.indexOf(s)], d.hermanos, {}, { conAux: true, roles: {}, detalle: {}, azar: () => 0.5 });
  const h = (n) => L.buscarHermano(d.hermanos, n);
  for (const k of ["p", "p2", "a", "a2"]) {
    assert.ok(L.cumplePerfil(h(s.maestros[1][k]), "padres"), `revisitas (${k}): ${s.maestros[1][k]}`);
    assert.ok(L.cumplePerfil(h(s.maestros[0][k]), "joven"), `conversaciones (${k}): ${s.maestros[0][k]}`);
  }
  assert.ok(["anciano", "siervo"].includes(h(s.vida[0].p).privilegio));
  // si nadie tiene la etiqueta, se pone igualmente a alguien
  for (const x of d.hermanos.lista) x.etiquetas = [];
  s.maestros[1].p = s.maestros[1].p2 = "";
  L.rellenar(p, [p.semanas.indexOf(s)], d.hermanos, {}, { conAux: true, roles: {}, detalle: {}, azar: () => 0.5 });
  assert.ok(s.maestros[1].p && s.maestros[1].p2);
  // lo elegido a mano se respeta al volver a leer la Guía
  s.maestros[2].perfil = "mayor"; s.maestros[2].perfil_mano = true;
  L.aplicarGuia(p, L.leerGuia(texto, 2026, 12));
  assert.equal(s.maestros[2].perfil, "mayor");
});

test("Guía de verdad (1.0.89): lee lo que tiene que hacer cada uno, no solo el título", () => {
  const texto = "7-13 DE DICIEMBRE | SALMOS 1-4\nCanción 2 y oración | Palabras de introducción (1 min.)\nTESOROS DE LA BIBLIA\n1. Confía en Jehová\n(10 mins.)\n2. Busquemos perlas escondidas (10 mins.)\n3. Lectura de la Biblia (4 mins.) Sl 1:1-6 (th lección 5).\nSEAMOS MEJORES MAESTROS\n4. Empecemos conversaciones (3 mins.)\nPREDICACIÓN INFORMAL. Muéstrale una\nverdad bíblica a una persona que ves en\ntu día a día (lmd lección 1 punto 3).\n5. Hagamos revisitas (4 mins.)\nPREDICACIÓN INFORMAL. Responde a una\npregunta que surgió en una conversación\nanterior (lmd lección 9 punto 5).\n6. Expliquemos nuestras creencias (5 mins.)\nEscenificación. ijwfq artículo 66. Tema:\n¿Cómo tratan los testigos de Jehová a quienes\nya no pertenecen a su religión? (th lección 4).\nNUESTRA\nVIDA CRISTIANA\nCanción 56\n7. Joven, siéntete orgulloso de ser testigo de Jehová\n(15 mins.) Análisis con el auditorio.\n¿Te sientes orgulloso de ser testigo de Jehová? Si desde\nque eres joven sabes quién eres y en qué crees, te será\nmás fácil defender tus creencias y mantenerte fiel a Jeho-\nvá en los momentos difíciles (Ro 12:2). ¿Cómo puedes\nestar seguro de lo que crees?\nLee Gálatas 6:4. Luego pregunta:\nPara mantenerte fiel en el futuro, ¿por qué es bueno\nque ahora examines tus creencias y tus puntos fuertes\ny débiles?\nPon el VIDEO Cuando eres adolescente: ¿Quién soy\nen realidad? Luego pregunta:\n¿Qué hicieron Alex y Tainara para tener claro por qué\nservían a Jehová?\n8. Estudio bíblico de la congregación (30 mins.) lfb historia 3\nPalabras de conclusión (3 mins.) | Canción 12 y oración";
  const [s] = L.leerGuia(texto, 2026, 12);
  const p = L.programaVacio(2026, 12, "es");
  L.aplicarGuia(p, [s]);
  const w = p.semanas.find((x) => x.fecha === s.fecha);
  assert.deepEqual(w.maestros.map((x) => x.perfil || ""), ["", "", "nombrados"]);
  assert.match(w.maestros[2].tema, /ya no pertenecen/);
  assert.equal(w.vida[0].perfil, "joven");
});

test("Guía valenciana de jw.org: encuentra las semanas aunque el PDF separe letras y cifras", () => {
  const texto = [
    "SETMANA D EL 2 AL 8 D E N OVEMB RE J E R E M I E S 49, 5 0",
    "SETMANA D EL 3 0 D E N OVEMB RE AL 6 D E D ESEMB RE E Z EQ U I E L 1 , 2",
  ].join("\n");
  const semanas = L.leerGuia(texto, 2026, 11);

  assert.deepEqual(semanas.map((s) => s.fecha), ["2026-11-04", "2026-12-02"]);
});

test("Guía valenciana de jw.org (1.0.182): meses y días con apóstrofo, «MILLORA» sola y títulos de tres renglones", () => {
  const semanas = L.leerGuia([
    "SETMANA D EL 2 5 AL 3 1 D E MAI G ISAÏ E S 6 5 , 66",
    "SETMANA D E L’ 1 AL 7 D E J UNY J E R E M I E S 1 – 3",
    "SETMANA D EL 1 5 AL 2 1 D E J UNY J E R E M I E S 7: 1 – 8 : 2 2 (J E R E M I E S 7, 8 TN M )",
    "SETMANA D EL 2 7 D E J ULI OL AL 2 D ’AG OST J E R E M I E S 20 , 2 1",
    "SETMANA D EL 3 AL 9 D ’AG OST J E R E M I E S 2 2 , 2 3",
    "TRESORS DE", "3. Lectura de la Bíblia (4 min)",
    "MILLORA", "EN LA PREDICACIÓ", "4. Inicia una conversació (2 min)", "5. Fes una revisita (3 min)",
    "VISQUEM", "7. Un recorregut per la nostra història:", "La Junta Directiva promou la unitat", "(Part 1) (15 min)", "8. Estudi bíblic de congregació (30 min)",
    "SETMANA D EL 5 A L’ 11 D ’OCTUB RE J E R E M I E S 4 0 , 4 1",
  ].join("\n"), 2026, 5);
  assert.deepEqual(semanas.map((s) => [s.fecha, s.lectura_semanal]), [["2026-05-27", "Isaïes 65, 66"], ["2026-06-03", "Jeremies 1–3"],
    ["2026-06-17", "Jeremies 7:1–8:22 (Jeremies 7, 8 TNM)"], ["2026-07-29", "Jeremies 20, 21"], ["2026-08-05", "Jeremies 22, 23"], ["2026-10-07", "Jeremies 40, 41"]]);
  const s = semanas[4];
  assert.deepEqual([s.tesoros.length, s.maestros.map((p) => p.titulo), s.vida.map((p) => p.titulo), s.estudio.min],
    [1, ["Inicia una conversació", "Fes una revisita"], ["Un recorregut per la nostra història: La Junta Directiva promou la unitat (Part 1)"], 30]);
});

test("Guía (1.0.132): una palabra que empieza por tilde no se pega a la de delante", () => {
  assert.equal(L.limpiarTextoGuia("lo que hacemos por ´\nel, los que adoran ´ıdolos y un disc ´ıpulo sin des ´\nanimo"), "lo que hacemos por él, los que adoran ídolos y un discípulo sin desánimo");
});

test("Guía en castellano de jw.org (1.0.131): encuentra las semanas aunque el PDF separe letras y cifras", () => {
  const texto = L.limpiarTextoGuia([
    "2 - 8 D E N OVI EMB RE J E R E M ´IAS 49, 5 0",
    "9 -1 5 D E N OVI EMB RE J E R E M ´IAS 5 1 , 5 2",
    "2 3 - 2 9 D E N OVI EMB RE LAM E NTAC I O N E S 3 - 5",
    "3 0 D E N OVI EMB RE A 6 D E D I C I EMB RE E Z EQ U I E L 1 , 2",
    "7-1 3 D E D I C I EMB RE E Z EQ U I E L 3 , 4",
    "1. Tenemos motivos para predicar sin mie-",
    "do (10 mins.)",
    "28 D E D I C I EMB RE A 3 D E EN ERO E Z EQ U I E L 9, 10",
  ].join("\n"));
  const semanas = L.leerGuia(texto, 2026, 11);

  assert.deepEqual(semanas.map((s) => [s.fecha, s.lectura_semanal]), [
    ["2026-11-04", "Jeremías 49, 50"], ["2026-11-11", "Jeremías 51, 52"], ["2026-11-25", "Lamentaciones 3-5"],
    ["2026-12-02", "Ezequiel 1, 2"], ["2026-12-09", "Ezequiel 3, 4"], ["2026-12-30", "Ezequiel 9, 10"],
  ]);
  assert.equal(semanas[4].tesoros[0].titulo, "Tenemos motivos para predicar sin miedo");
});

test("Guía valenciana de jw.org: una semana repetida en los apéndices no reemplaza el programa", () => {
  const texto = [
    "SETMANA D EL 9 AL 1 5 D E N OVEMB RE",
    "TRESORS DE LA PARAULA DE DÉU",
    "1. Part de tresors u (10 min)",
    "2. Part de tresors dos (10 min)",
    "3. Lectura de la Bíblia (4 min)",
    "MILLORA EN LA PREDICACIÓ",
    "4. Part de predicació u (3 min)",
    "5. Part de predicació dos (4 min)",
    "6. Discurs (5 min)",
    "VISQUEM COM A CRISTIANS",
    "7. Part de vida cristiana (15 min)",
    "SETMANA D EL 9 AL 1 5 D E N OVEMB RE",
    "1. Fragment de referència (15 min)",
  ].join("\n");
  const semanas = L.leerGuia(texto, 2026, 11);

  assert.equal(semanas.length, 1);
  assert.deepEqual(
    [semanas[0].tesoros.length, semanas[0].maestros.length, semanas[0].vida.length],
    [3, 3, 1],
  );
});

test("Guía valenciana de jw.org: una fecha al final de página se aplica a su propio programa", () => {
  const texto = [
    "TRESORS DE LA PARAULA DE DÉU",
    "1. Primera setmana (10 min)",
    "SETMANA D EL 2 AL 8 D E N OVEMB RE",
    "\f",
    "TRESORS DE LA PARAULA DE DÉU",
    "1. Segona setmana (10 min)",
    "SETMANA D EL 9 AL 1 5 D E N OVEMB RE",
  ].join("\n");
  const semanas = L.leerGuia(texto, 2026, 11);

  assert.deepEqual(semanas.map((s) => [s.fecha, s.tesoros[0]?.titulo]), [
    ["2026-11-04", "Primera setmana"],
    ["2026-11-11", "Segona setmana"],
  ]);
});

test("1.0.100 cada reunión, otros hermanos: el sábado van otros y nadie repite en la reunión siguiente", () => {
  let semilla = 1;
  const azar = () => { semilla = (Math.imul(1664525, semilla) + 1013904223) >>> 0; return semilla / 4294967296; };
  const d = datosPrueba(azar, "2026-12-17");
  const cfg = { serv_cada_reunion: true };
  const { serv, mier } = rellenarAnio(d, cfg, azar);
  const sem = semanasDe(d);
  const de = (r) => L.PUESTOS_DIVIDIBLES.flatMap((p) => ((r || {})[p] || []).filter(Boolean));
  let repes = 0, total = 0;
  mier.forEach((m, k) => {
    const sv = serv[m];
    const entre = de(sv), finde = [...de(sv.finde), ...(sv.atalaya || []).filter(Boolean)];
    assert.ok(entre.length && de(sv.finde).length, `sin servicios el sábado ${m}`);
    assert.equal(new Set(entre).size, entre.length, `repetido el miércoles ${m}`);
    assert.equal(new Set(finde).size, finde.length, `repetido el sábado ${m}`);
    const s = sem.find((x) => x.fecha === m);
    for (const p of L.PUESTOS_DIVIDIBLES) for (const n of (sv[p] || []).filter(Boolean)) {
      const c = L.choqueConReunion(n, s, p);
      assert.ok(!(c && c.duro), `${n} en ${p} choca con la reunión el ${m}`);
    }
    // miércoles → sábado y sábado → miércoles siguiente
    total += finde.length;
    repes += finde.filter((n) => entre.includes(n)).length;
    const sig = serv[mier[k + 1]];
    if (sig) { total += de(sig).length; repes += de(sig).filter((n) => finde.includes(n)).length; }
  });
  // casi nadie repite: solo cuando no queda nadie más (en los datos de prueba, vídeo y sonido lo hacen pocos)
  // 1.0.148: con «una sola tarea» a veces es él o alguien que ya tiene parte (de media, 5,7 % en vez de 5,0 %)
  assert.ok(repes / total < 0.06, `repiten en la reunión siguiente ${repes} de ${total}`);
});

test("1.0.100 sin la opción, el sábado no se guarda aparte", () => {
  const d = datosPrueba();
  const { serv, mier } = rellenarAnio(d);
  for (const m of mier) for (const p of L.PUESTOS_DIVIDIBLES) assert.ok(!(serv[m].finde || {})[p], `${p} aparte el ${m}`);
});

test("1.0.100 sitio de los acomodadores: se adapta a cuántos hay", () => {
  assert.equal(L.sitiosAcomodador({}), null);
  assert.deepEqual(L.sitiosAcomodador({ acom_sitios: true }), ["entrada", "auditorio"]);
  assert.deepEqual(L.sitiosAcomodador({ acom_sitios: true, puestos2: { acomodador: 3 } }), ["entrada", "auditorio", "auditorio"]);
  assert.deepEqual(L.sitiosAcomodador({ acom_sitios: true, puestos2: { acomodador: 4 } }), ["entrada", "entrada", "auditorio", "auditorio"]);
  assert.deepEqual(L.sitiosAcomodador({ acom_sitios: ["auditorio", "entrada"], puestos2: { acomodador: 3 } }), ["auditorio", "entrada", "auditorio"]);
});

test("1.0.100 Equilibrio: los siervos pueden presidir entre semana si se elige, y los ancianos pueden estar en «No hace»", () => {
  const d = datosPrueba();
  const siervo = d.hermanos.lista.find((h) => h.privilegio === "siervo" && h.sexo === "H");
  const anciano = d.hermanos.lista.find((h) => h.privilegio === "anciano");
  let reglas = {};
  L.usarReglasGrupos(() => reglas);
  try {
    assert.equal(L.puede(siervo, "presidente"), false);
    assert.equal(L.puede(anciano, "presidente"), true);
    reglas = { presidente_entre: { siervo: true, anciano: false } };
    assert.equal(L.puede(siervo, "presidente"), true);
    assert.equal(L.puedePresidir(siervo, "entre"), true);
    assert.equal(L.puede(anciano, "presidente"), false);
  } finally { L.usarReglasGrupos(() => null); }
});

test("1.0.148 un siervo puede presidir entre semana y un anciano leer o dar el discurso de estudiante, si se marca", () => {
  const siervo = L.nuevoHermano("Siervo Uno", { sexo: "H", privilegio: "siervo", lectura: true, discurso: true });
  const anciano = L.nuevoHermano("Anciano Uno", { sexo: "H", privilegio: "anciano", lectura: true, discurso: true });
  assert.equal(L.puede(siervo, "presidente"), false, "de serie no: nadie cambia sin querer");
  assert.equal(L.puedePresidir(siervo, "entre"), false);
  L.ponerRol(siervo, "presidente", true);
  assert.equal(L.puede(siervo, "presidente"), true);
  assert.equal(L.puedePresidir(siervo, "entre"), true);
  for (const rol of ["lectura", "discurso"]) {
    assert.equal(L.permitido(anciano, rol), true);
    assert.equal(L.puede(anciano, rol), false, `${rol}: de serie no`);
    L.ponerRol(anciano, rol, true);
    assert.equal(L.puede(anciano, rol), true, rol);
    L.ponerRol(anciano, rol, false);
    assert.equal(L.puede(anciano, rol), false, rol);
  }
  L.ponerRol(anciano, "lectura", true);
  L.cambiarPrivilegio(anciano, "siervo");
  assert.equal(L.puede(anciano, "lectura"), true);
  assert.equal(anciano.puede.lectura, undefined);
});

test("1.0.148 repetir solo se avisa si otro podía hacerla, y dice quién", () => {
  const mk = (n, extra = {}) => L.nuevoHermano(n, { sexo: "H", privilegio: "anciano", ...extra });
  const uno = mk("Ana Uno"), dos = mk("Beto Dos");
  const p = L.programaVacio(2027, 3, "es"), [a, b] = p.semanas;
  a.presidente = b.presidente = uno.nombre;
  const avisos = (lista, serv = {}) => L.avisosSemana(b, L.usoPorPersona([p], []), { lista, correcciones: {}, dudosos: [] }, { roles: L.rolesPorPersona([p], []), serv });
  const rep = (l) => l.filter((x) => x[0] === "repite" || x[0] === "seguido");
  assert.equal(rep(avisos([uno])).length, 0, "solo él puede: no se avisa");
  assert.match(rep(avisos([uno, dos]))[0][2], /Beto Dos/);
  assert.equal(rep(avisos([uno, mk("Beto Dos", { fuera: [[b.fecha, b.fecha]] })])).length, 0, "el otro está fuera");
  assert.equal(rep(avisos([uno, dos], { plataforma: [dos.nombre] })).length, 0, "el otro está en plataforma");
  assert.equal(rep(avisos([uno, dos], { acomodador: [dos.nombre] })).length, 0, "el otro ya tiene tarea");
  const ad = avisos([uno, dos], { acomodador: [uno.nombre] }).filter((x) => x[0] === "ademas");
  assert.match(ad[0][2], /acomodador.*Beto Dos/);
});

test("1.0.148 una sola tarea por hermano, si se puede", () => {
  const lista = ["Ana Uno", "Beto Dos", "Ciro Tres"].map((n) => L.nuevoHermano(n, { sexo: "H", privilegio: "anciano" }));
  const hs = { lista, correcciones: {}, dudosos: [] };
  for (let k = 0; k < 10; k++) {
    const p = L.programaVacio(2027, 3, "es"), s = p.semanas[0];
    const serv = { [s.fecha]: { acomodador: ["Ana Uno", "Beto Dos"] } };
    L.rellenar(p, [0], hs, {}, { conAux: false, roles: {}, detalle: {}, servicios: serv });
    assert.equal(s.presidente, "Ciro Tres", "el que no sirve va primero");
    assert.ok(L.huecos(s, false).filter(([, , rol]) => rol === "tesoros").every(([d, c]) => d[c]), "pero no deja huecos");
  }
});

test("Diseño de la tabla (1.0.136): quitar columnas las esconde sin cambiar el reparto", () => {
  assert.deepEqual(L.ordenPuestos({}), L.ORDEN_PUESTOS);
  const cfg = { serv_orden: ["micros"], serv_ocultas: ["oracion", "plataforma", "inventada"] };
  assert.deepEqual(L.ordenPuestos(cfg), ["micros", "acomodador", "audio", "atalaya"]);
  assert.deepEqual(L.columnasQuitadas(cfg), ["oracion", "plataforma"]);
  assert.deepEqual(L.cuantos(cfg), L.cuantos({}));
  assert.equal(huecosServiciosSemana({}, cfg), huecosServiciosSemana({}, {}));
  // una columna con 0 no sale, pero no cuenta como quitada
  assert.deepEqual(L.columnasQuitadas({ puestos2: { micros: 0 }, serv_ocultas: ["micros"] }), []);
  // siempre queda alguna: si vinieran todas quitadas, se ven todas
  assert.deepEqual(L.ordenPuestos({ serv_ocultas: [...L.ORDEN_PUESTOS] }), L.ORDEN_PUESTOS);
  assert.deepEqual(L.columnasQuitadas({ serv_ocultas: [...L.ORDEN_PUESTOS] }), []);
});

test("Plantilla propia (1.0.137): quitar una columna junta las demás y no toca la guardada", () => {
  const raya = (x) => ({ que: "linea", x, y: 0.1, w: 0, h: 0.08, rep: true });
  const p = { els: [{ que: "caja", x: 0, y: 0.07, w: 0.9, h: 0.03 }, { que: "campo", k: "meses", x: 0.35, y: 0.02, w: 0.2 },
    ...["Día", "Plataforma", "Micros"].map((txt, i) => ({ que: "texto", txt, x: i * 0.3, y: 0.08, w: 0.3, al: "c" })),
    ...["fecha", "plataforma", "micro1"].map((k, i) => ({ que: "campo", k, x: i * 0.3, y: 0.12, w: 0.3, al: "c", rep: true })),
    ...[0, 0.3, 0.6, 0.9].map(raya), { que: "linea", x: 0, y: 0.18, w: 0.9, h: 0, rep: true }] };
  const antes = JSON.stringify(p), quitado = (k) => k === "plataforma";
  const q = sinColumnas(p, quitado, ["Plataforma"]);
  assert.equal(JSON.stringify(p), antes);
  const de = (f) => q.els.filter(f).map((e) => [e.x, e.w].map((v) => Math.round(v * 1000) / 1000));
  assert.deepEqual(de((e) => e.k === "fecha" || e.txt === "Día"), [[0, 0.45], [0, 0.45]]);
  assert.deepEqual(de((e) => e.k === "micro1" || e.txt === "Micros"), [[0.45, 0.45], [0.45, 0.45]]);
  assert.deepEqual(de((e) => e.que === "linea"), [[0, 0], [0.45, 0], [0.9, 0], [0, 0.9]]);
  assert.deepEqual(de((e) => e.k === "meses"), [[0.35, 0.2]]);
  assert.ok(!q.els.some((e) => e.k === "plataforma" || e.txt === "Plataforma"));
  // con una hoja de fondo solo se quitan los nombres: lo demás se queda en su sitio
  const f = sinColumnas({ ...p, fondo: "x" }, quitado, []);
  assert.deepEqual(f.els, p.els.filter((e) => !("k" in e) || e.k !== "plataforma"));
  assert.equal(sinColumnas(p, () => false), p);
});

test("Guía (1.0.142): guarda de qué trata cada parte, por párrafos, sin pies de foto ni números de página", async () => {
  const { infoDeParte } = await import("../js/comun/guia-info.js");
  const texto = L.limpiarTextoGuia(["7-13 DE DICIEMBRE | SALMOS 1-4", "Canción 2 y oración", "TESOROS DE LA BIBLIA", "1. Título de prueba", "(10 mins.)", "Primera idea del dis-", "curso (Sl 1:1).",
    "Segunda idea (Sl 2:1).", "2. Busquemos perlas escondidas (10 mins.)", "Sl 1:3. ¿Qué enseña?", "3. Lectura de la Biblia (4 mins.)", "Sl 1:1-6 (th lección 5).",
    "SEAMOS", "MEJORES MAESTROS", "____________", "4. Hagamos revisitas (4 mins.)", "DE CASA EN CASA. La persona no está en", "casa (lmd lección 9", "punto 3).", "Pie de una foto cualquiera.", "12", "13",
    "\u0004 NUESTRA", "VIDA CRISTIANA", "\u0004 Canción 56", "5. Una parte (15 mins.) Análisis con", "el auditorio.", "Pon el VIDEO Un ejemplo. Luego pregunta:", "˙ ¿Qué has", "aprendido?",
    "6. Estudio bíblico de la congregación (30 mins.) lfb historia 3", "Palabras de conclusión (3 mins.) Canción 12 y oración"].join("\n"));
  const p = L.programaVacio(2026, 12, "es");
  const leidas = L.leerGuia(texto, 2026, 12);
  L.aplicarGuia(p, leidas);
  const s = p.semanas.find((x) => x.fecha === leidas[0].fecha);
  assert.equal(s.tesoros[0].info, "Primera idea del discurso (Sl 1:1).\nSegunda idea (Sl 2:1).");
  assert.deepEqual(infoDeParte(s.tesoros[2]), { chips: [{ tipo: "leccion", texto: "th lección 5" }], parrafos: [] });
  assert.deepEqual(infoDeParte(s.maestros[0]), { chips: [{ tipo: "lugar", texto: "De casa en casa" }, { tipo: "leccion", texto: "lmd lección 9 punto 3" }],
    parrafos: [{ texto: "La persona no está en casa.", punto: false }] });
  assert.deepEqual(infoDeParte(s.vida[0]), { chips: [{ tipo: "lugar", texto: "Análisis con el auditorio" }, { tipo: "video", texto: "Un ejemplo" }],
    parrafos: [{ texto: "Pon el VIDEO Un ejemplo. Luego pregunta:", punto: false }, { texto: "¿Qué has aprendido?", punto: true }] });
  // un mes de antes solo tiene «tema»; sin nada que contar, no hay botón
  assert.deepEqual(infoDeParte({ tema: "DE CASA EN CASA. Habla con otro miem- bro (lmd lección 1 punto 4). Pie de foto. ______" }).parrafos, [{ texto: "Habla con otro miembro.", punto: false }]);
  assert.equal(infoDeParte({ titulo: "Necesidades" }), null);
});

test("Guía valenciana (1.0.142): conserva el guion de los pronombres y separa «és»", async () => {
  const { parrafosDeRenglones } = await import("../js/comun/guia-info.js");
  assert.equal(parrafosDeRenglones(["Vols compartir-", "la amb una perso-", "na?"], true), "Vols compartir-la amb una persona?");
  assert.equal(L.limpiarTextoGuia("Jesúsés el camí, i desprésés només interés"), "Jesús és el camí, i després és només interés");
});

test("Horas de cada parte (1.0.162): seguidas, con el consejo tras cada estudiante, y 1 h 45 min en total", async () => {
  const { horario, horaEnPdf, horaPuesta } = await import("../js/comun/horario.js");
  const s = { tesoros: [{ min: 10 }, { min: 10 }, { titulo: "Lectura de la Biblia", min: 4 }], maestros: [{ min: 3 }, { min: 4 }, { min: 5 }], vida: [{ min: 15 }], estudio: { min: 30 } };
  const h = horario(s, "19:30");
  assert.deepEqual(h["tesoros:0"], { ini: "19:36", fin: "19:46" });
  assert.deepEqual(h["tesoros:2"], { ini: "19:56", fin: "20:00" });
  assert.deepEqual(h["maestros:0"], { ini: "20:01", fin: "20:04" });
  assert.deepEqual(h.estudio, { ini: "20:34", fin: "21:04" });
  assert.equal(h.cancion3.fin, "21:12");
  assert.equal(horario({ ...s, visita: true, estudio: {} }, "19:30").cancion3.fin, "21:12");
  assert.equal(horario(s, "23:30").cancion3.fin, "01:12");
  assert.deepEqual(horario(s, ""), {});
  // 1.0.178: la casilla es solo del PDF; en la planificación salen siempre que se sepa a qué hora empieza
  assert.equal(horaPuesta({ hora_reunion: "19:30", horas_partes: false }), "19:30");
  assert.equal(horaEnPdf({ hora_reunion: "19:30", horas_partes: false }), "");
  assert.equal(horaEnPdf({ hora_reunion: "19:30", horas_partes: true }), "19:30");
  assert.equal(horaEnPdf({ horas_partes: true }), "");
});
test("la lectura de la Biblia: el texto entero y aparte del título; y las horas del fin de semana (1.0.163)", async () => {
  const { partirLectura } = await import("../js/comun/guia-info.js");
  const { horarioSeguido, horaPuesta } = await import("../js/comun/horario.js");
  assert.deepEqual(partirLectura("Lectura de la Biblia: 1 Sam 2:1–3:5"), { titulo: "Lectura de la Biblia", texto: "1 Sam 2:1–3:5" });
  assert.deepEqual(partirLectura("Lectura de la Bíblia: Jr 50:24-40"), { titulo: "Lectura de la Bíblia", texto: "Jr 50:24-40" });
  assert.deepEqual(partirLectura("Discurso: una idea"), { titulo: "Discurso: una idea", texto: "" });
  for (const cita of ["Jer 1:1-10, 15-19", "1 Sam 2:1–3:5", "Eze 8:7-18"]) {
    const [s] = L.leerGuia(`3-9 DE MARZO\nSALMOS 1, 2\nTESOROS DE LA BIBLIA\n1. Una parte (10 mins.)\n2. Busquemos perlas escondidas (10 mins.)\n3. Lectura de la Biblia (4 mins.) ${cita} (th lección 2).`, 2031, 3);
    assert.equal(s.tesoros[2].titulo, `Lectura de la Biblia: ${cita}`);
  }
  assert.deepEqual(horarioSeguido([{ id: "a", min: 5 }, { id: "b", min: 30 }], "11:00"), { a: { ini: "11:00", fin: "11:05" }, b: { ini: "11:05", fin: "11:35" } });
  assert.equal(horaPuesta({ horas_partes: true, hora_reunion: "19:30" }, "finde"), "");
});

test("«Explique sus creencias»: discurso de un varón o escenificación de dos, según la Guía (1.0.178)", () => {
  const disc = L.parte("Explique sus creencias", 4, { tema: "Discurso. ijwbq artículo 44. Título: ¿Qué dice la Biblia?" });
  const esc = L.parte("Expliquemos nuestras creencias", 5, { tema: "Escenificación. ijwfq artículo 66. Tema: Una pregunta (lmd lección 1)" });
  const va = L.parte("Explica les teues creences", 5, { info: "Discurs. ijwbq article 195." });
  assert.deepEqual([disc, esc, va].map(L.esDiscursoCreencias), [true, false, true]);
  assert.deepEqual([disc, esc, va].map(L.conAyudante), [false, true, false]);
  assert.equal(L.esDiscursoCreencias(L.parte("Discurso", 5, { tema: "Discurso." })), false);
  const d = datosPrueba(() => 0.5), s = Object.values(d.programas).at(-1).semanas[0];
  s.maestros = [disc, esc];
  const roles = L.huecos(s, false).filter(([dic]) => s.maestros.includes(dic)).map(([, k, rol]) => [k, rol]);
  assert.deepEqual(roles, [["p", "discurso"], ["p", "demostracion"], ["p2", "ayudante"]]);
  // al rellenar, un varón; y si no hay ninguno que pueda, no propone a una hermana
  L.rellenar({ semanas: [s] }, [0], d.hermanos, {}, { conAux: false });
  assert.equal(L.buscarHermano(d.hermanos, disc.p)?.sexo, "H");
  assert.equal(disc.p2, "");
  const hermana = d.hermanos.lista.find((h) => h.sexo === "M").nombre;
  disc.p = hermana; disc.p2 = "Ayudante De Antes";
  const deFicha = () => L.avisosSemana(s, {}, d.hermanos).filter(([tipo, n]) => tipo === "ficha" && n === hermana).length;
  assert.equal(deFicha(), 1);
  assert.deepEqual(L.nombresParte(disc), [hermana]);        // el ayudante que tuviera de antes no sale
  assert.equal(L.aAsignaciones({ semanas: [s] }, "es").find((a) => a.estudiante === hermana).ayudante, "");
  const sinVarones = { ...d.hermanos, lista: d.hermanos.lista.filter((h) => h.sexo === "M") };
  assert.equal(L.hayVaronParaDiscurso(d.hermanos.lista, "P", s.fecha), true);
  assert.equal(L.hayVaronParaDiscurso(sinVarones.lista, "P", s.fecha), false);
  assert.equal(L.avisosSemana(s, {}, sinVarones).filter(([tipo, n]) => tipo === "ficha" && n === hermana).length, 0);
  disc.p = "";
  L.rellenar({ semanas: [s] }, [0], sinVarones, {}, { conAux: false });
  assert.equal(disc.p, "");
});

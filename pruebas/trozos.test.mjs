// @ts-check
// 1.0.173 Los datos de los hermanos y los ajustes, en trozos (sin navegador ni servidor).
import "./entorno.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const T = await import("../js/datos/nube-trozos.js");
const N = await import("../js/datos/nube.js");
const { fusion } = await import("../js/datos/nube-fusion.js");
const { CAMPOS_HERMANO, nuevoHermano } = await import("../js/comun/hermanos-reglas.js");
/** @type {any} */
const nada = () => null;
const copia = (/** @type {any} */ x) => structuredClone(x);
/** @returns {any} */
const gente = () => ({ correcciones: { "Ana X": "Ana Prueba" }, dudosos: ["Pepe"], lista: [
  nuevoHermano("Ana Prueba", { sexo: "M", privilegio: "bautizada", telefono: "600000001", notas: "nota de Ana", no_con: ["Luis Prueba"], fuera: [["2027-01-01", "2027-01-05"]], conyuge: "Luis Prueba" }),
  nuevoHermano("Luis Prueba", { sexo: "H", privilegio: "anciano", telefono: "600000002", servicios: { audio: true }, puede: { presidente: false }, ppoc: ["1m"], ppoc_enc: false, discursos: "fuera", ayudante: false, etiquetas: ["azul"], grupo_campo: 3 }),
  nuevoHermano("Eva Prueba", { sexo: "M", situacion: "se_fue", telefono: "600000003", notas: "nota de Eva", activo: false }),
] });
/** Como un dispositivo: la base común y sus fichas. */
function dispositivo(/** @type {string} */ perfil) {
  /** @type {any} */ const base = {};
  /** @type {any} */ const H = { lista: [], correcciones: {}, dudosos: [] };
  const previo = (/** @type {string} */ k) => (base[k] ? copia(base[k]) : null);
  return { H, base, locales: () => T.partirHermanos(H, previo, T.guardaTrozo("her:base", perfil)),
    /** Lo que sube (el servidor lo acepta y pasa a ser la base común). */
    subir() { const l = copia(this.locales()); for (const k of HER) if (T.leeTrozo(k, perfil)) base[k] = l[k]; return l; },
    recibir(/** @type {string} */ k, /** @type {any} */ v) {
      if (!T.leeTrozo(k, perfil)) return;
      if (k === "her:base" || k === "her:priv") T.casarIds(H.lista, v.lista);
      const local = this.locales()[k], junto = T.guardaTrozo(k, perfil) ? fusion(base[k] || null, local, copia(v)) : copia(v);
      base[k] = copia(v); T.ponerHermanos(H, k, junto, previo);
    } };
}
const HER = T.ORDEN.filter((k) => k.startsWith("her:"));
const llenar = (/** @type {any} */ d, /** @type {any} */ trozos, orden = HER) => { for (const k of orden) d.recibir(k, trozos[k]); return d; };
const nombre = (/** @type {any} */ d, /** @type {string} */ n) => d.H.lista.find((/** @type {any} */ h) => h.nombre === n);
const porNombre = (/** @type {any} */ l) => copia(l).sort((/** @type {any} */ a, /** @type {any} */ b) => a.nombre.localeCompare(b.nombre));

test("cada campo de la ficha tiene su trozo", () => {
  const dts = fs.readFileSync(new URL("../tipos/dominio.d.ts", import.meta.url), "utf8");
  const cuerpo = /export interface Hermano \{([\s\S]*?)\n\}/.exec(dts)?.[1] || "";
  const campos = [...cuerpo.matchAll(/^ {2}(\w+)\??:/gm)].map((m) => m[1]);
  /** @type {string[]} */ const puestos = Object.values(T.CAMPOS_TROZO).flat();
  assert.equal(new Set(puestos).size, puestos.length);
  assert.deepEqual(campos.filter((c) => !puestos.includes(c)).sort(), ["id", "notas", "situacion"]);   // los dos últimos, solo quien lo lleva todo
  for (const c of Object.keys(CAMPOS_HERMANO)) assert.ok(campos.includes(c), c);
});
test("las reglas de aquí y las del servidor dicen lo mismo", () => {
  const sql = fs.readFileSync(new URL("../nube/esquema.sql", import.meta.url), "utf8");
  for (const [fn, dice] of /** @type {const} */ ([["puedo_leer", T.leeTrozo], ["puedo_guardar", T.guardaTrozo]])) {
    const cuerpo = new RegExp(`function public\\.${fn}\\(c uuid[\\s\\S]*?\\$\\$;`).exec(sql)?.[0] || "";
    /** @type {string[]} */ const todos = (/p_clave in \(([^)]*)\)\s*\n/.exec(cuerpo)?.[1] || "").match(/[a-z:]+/g) || [];
    for (const k of T.TROZOS) for (const tarea of N.TAREAS) {
      const l = cuerpo.split("\n").find((x) => x.includes(`'${k}'`) && x.includes("m.perfil ~"));
      const re = l && /~ '([^']+)'/.exec(l)?.[1];
      assert.equal(dice(k, tarea), todos.includes(k) || (!!re && new RegExp(re).test(tarea)), `${fn} ${k} ${tarea}`);
    }
  }
  const lista = /trozos_clave check \(clave in \(([\s\S]*?)\)\)/.exec(sql)?.[1]?.match(/[a-z]+:[a-z]+/g) || [];
  assert.deepEqual([...lista].sort(), [...T.TROZOS].sort());
  assert.ok(sql.includes(`<> ${T.TROZOS.length} then raise exception 'faltan trozos'`));
});
test("partir y volver a juntar no pierde nada, llegue en el orden que llegue", () => {
  const H = gente(), trozos = T.partirHermanos(H, nada, true);
  for (const orden of [HER, [...HER].reverse()]) {
    const d = llenar(dispositivo("todo"), trozos, orden);
    assert.deepEqual(porNombre(d.H.lista), porNombre(H.lista));
    assert.deepEqual(d.H.correcciones, H.correcciones);
    assert.deepEqual(d.locales(), trozos);                      // y no hay nada que volver a subir
  }
});
test("solo territorios: teléfonos sí; notas, situación, privado y lo de las reuniones, no", () => {
  const d = llenar(dispositivo("territorios"), T.partirHermanos(gente(), nada, true));
  assert.deepEqual(d.H.lista.map((/** @type {any} */ h) => h.nombre), ["Ana Prueba", "Luis Prueba"]);
  assert.equal(nombre(d, "Ana Prueba").telefono, "600000001");
  const txt = JSON.stringify([d.H, d.base]);
  for (const x of ["nota de", "Eva", "se_fue", "600000003", "azul", "audio", "no_con", "fuera\":\"", "presidente"]) assert.ok(!txt.includes(x), x);
});
test("quien no lleva los teléfonos no los recibe", () => {
  for (const p of ["reunion", "servicios", "discursos", "ppoc", "horas"]) assert.ok(!JSON.stringify(llenar(dispositivo(p), T.partirHermanos(gente(), nada, true)).base).includes("60000000"), p);
});
test("lo que cambia quien tiene una tarea sube solo en su trozo", () => {
  const trozos = T.partirHermanos(gente(), nada, true), d = llenar(dispositivo("territorios"), trozos);
  nombre(d, "Ana Prueba").telefono = "611";
  const l = d.locales();
  assert.deepEqual(HER.filter((k) => d.base[k] && JSON.stringify(l[k]) !== JSON.stringify(d.base[k])), ["her:tel"]);
  const todo = llenar(dispositivo("todo"), trozos); todo.recibir("her:tel", l["her:tel"]);
  assert.equal(nombre(todo, "Ana Prueba").telefono, "611");
  assert.equal(nombre(todo, "Ana Prueba").notas, "nota de Ana");
});
test("los teléfonos de alguien que aún no ha llegado no se borran", () => {
  const trozos = T.partirHermanos(gente(), nada, true), d = llenar(dispositivo("territorios"), trozos);
  d.recibir("her:tel", { ...trozos["her:tel"], nuevo: { telefono: "622" } });
  assert.equal(d.locales()["her:tel"].nuevo.telefono, "622");
  d.recibir("her:base", { ...trozos["her:base"], lista: [...trozos["her:base"].lista, { id: "nuevo", nombre: "Nuevo Prueba", sexo: "H" }] });
  assert.equal(nombre(d, "Nuevo Prueba").telefono, "622");
});
test("eliminar, y apuntar que ya no está: desaparece de todos los trozos menos del privado", () => {
  for (const orden of [HER, [...HER].reverse()]) {
    const trozos = T.partirHermanos(gente(), nada, true), d = llenar(dispositivo("todo"), trozos), o = llenar(dispositivo("todo"), trozos), s = llenar(dispositivo("servicios"), trozos);
    const ana = nombre(d, "Ana Prueba").id, luis = nombre(d, "Luis Prueba").id;
    d.H.lista = d.H.lista.filter((/** @type {any} */ h) => h.id !== ana);
    nombre(d, "Luis Prueba").situacion = "se_fue";
    const l = d.subir(), txt = JSON.stringify({ ...l, "her:priv": 0 });
    assert.ok(!txt.includes(ana) && !txt.includes(luis) && !JSON.stringify(l).includes(ana));
    assert.equal(l["her:priv"].lista.length, 2);
    // otro responsable y quien hace los servicios lo reciben por partes y acaban igual, sin nada que volver a subir
    llenar(o, l, orden); llenar(s, l, orden);
    assert.deepEqual(porNombre(o.H.lista), porNombre(d.H.lista));
    assert.deepEqual(o.locales(), l);
    assert.deepEqual(s.H.lista, []);
    // y si vuelve a la congregación, con todo lo suyo
    nombre(o, "Luis Prueba").situacion = "";
    const v = o.subir(); llenar(d, v, orden); llenar(s, v, orden);
    assert.equal(nombre(d, "Luis Prueba").telefono, "600000002");
    assert.deepEqual(nombre(s, "Luis Prueba").servicios, { audio: true });
    assert.deepEqual(porNombre(o.H.lista), porNombre(d.H.lista));
    assert.deepEqual(d.locales(), v);
  }
});
test("los dos cambian la misma ficha a la vez: se quedan los dos cambios", () => {
  const trozos = T.partirHermanos(gente(), nada, true), a = llenar(dispositivo("todo"), trozos), b = llenar(dispositivo("servicios"), trozos);
  nombre(a, "Luis Prueba").nombre = "Luis Cambiado";
  nombre(b, "Luis Prueba").servicios = { audio: false };
  const la = a.locales(), lb = b.locales();
  llenar(b, la); a.recibir("her:serv", lb["her:serv"]);
  assert.deepEqual(nombre(a, "Luis Cambiado").servicios, { audio: false });
  assert.deepEqual(nombre(b, "Luis Cambiado").servicios, { audio: false });
});
test("una copia antigua (sin id) se junta por el nombre, sin duplicar a nadie", () => {
  const trozos = T.partirHermanos(gente(), nada, true), d = dispositivo("todo");
  d.H.lista = gente().lista; llenar(d, trozos);
  assert.equal(d.H.lista.length, 3);
  assert.deepEqual(d.locales()["her:base"], trozos["her:base"]);
});
test("una ventana abierta sigue mirando a la misma ficha", () => {
  const trozos = T.partirHermanos(gente(), nada, true), d = llenar(dispositivo("todo"), trozos), ficha = nombre(d, "Ana Prueba");
  llenar(d, { ...trozos, "her:tel": {} });
  assert.equal(nombre(d, "Ana Prueba"), ficha);
  assert.equal(ficha.telefono, "");
});
test("los ajustes: partir y juntar, y sin tocar los de este dispositivo", () => {
  const cfg = { dia_reunion: 3, terr_salon: { a: 1 }, plano_fondo: "x", serv_lista: [1], limpieza: {}, ppoc: { zonas: [] }, finde: { fijos: [] },
    discursos: { lista: [{ n: 1, t: "T" }], dados: [{ f: "2027-01-02", n: 1, o: "Luis" }], oradores: [{ nombre: "Orador", cong: "Otra" }] } };
  const trozos = T.partirAjustes(cfg);
  assert.deepEqual(Object.keys(trozos).sort(), T.TROZOS.filter((k) => k.startsWith("cfg:")).sort());
  assert.deepEqual(trozos["cfg:orad"], { oradores: cfg.discursos.oradores });
  assert.ok(!JSON.stringify(trozos["cfg:disc"]).includes("Orador"));
  const claves = Object.keys(trozos);
  for (const orden of [claves, [...claves].reverse()]) {
    /** @type {any} */ const otro = { perfil: "todo", sobra: 1 };
    for (const k of orden) T.ponerAjustes(otro, k, trozos[k], (x) => x === "perfil");
    assert.deepEqual(otro, { perfil: "todo", ...cfg });
  }
});

test("1.0.192 «Censurado» y «Sacado» desaparecen, también si llegan de un dispositivo sin poner al día", async () => {
  const { quitarSituacionesViejas, GRUPOS, SITUACIONES } = await import("../js/comun/hermanos-reglas.js");
  assert.deepEqual(SITUACIONES.map(([k]) => k), ["", "se_fue"]);
  assert.equal(GRUPOS.length, 11);
  const lista = [nuevoHermano("Ana", { situacion: "censurado" }), nuevoHermano("Luis", { situacion: "sacado" }), nuevoHermano("Eva", { situacion: "se_fue" }), nuevoHermano("Pau")];
  assert.equal(quitarSituacionesViejas(lista), true);
  assert.deepEqual(lista.map((h) => [h.situacion, h.activo]), [["", false], ["se_fue", true], ["se_fue", true], ["", true]]);
  assert.equal(quitarSituacionesViejas(lista), false);
  // su dispositivo, después de cambiarlo, sube a Ana con los demás y no deja la palabra en ningún trozo
  /** @type {any} */ const H = { lista, correcciones: {}, dudosos: [] };
  const trozos = T.partirHermanos(H, nada, true);
  assert.ok(!/censurado|sacado/.test(JSON.stringify(trozos)));
  assert.ok(trozos["her:base"].lista.some((/** @type {any} */ x) => x.nombre === "Ana"));
});

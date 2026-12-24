// @ts-check
// 1.0.179 El nombre y el texto bíblico de cada canción (sin navegador).
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const C = await import("../js/comun/canciones.js");
const { LISTA } = await import("../js/comun/canciones-lista.js");

test("canciones: están todas, con nombre y texto en los dos idiomas", () => {
  assert.ok(LISTA.length >= 164);
  LISTA.forEach((f, i) => {
    assert.ok(f.every((x) => x.trim()), `la ${i + 1} está completa`);
    for (const cita of [f[1], f[3]]) assert.match(cita, /^(?:[123] )?\p{Lu}[\p{L} ]+ \d+(?::\d+(?:-\d+|, \d+)?)?(?:; .+)?$/u, `${i + 1}: ${cita}`);
  });
});
test("canciones: el nombre y el texto, como en el cancionero", () => {
  assert.equal(C.nombreYTexto("2", "es"), "Tu nombre es Jehová (Salmo 83:18)");
  assert.equal(C.nombreYTexto("4", "es"), "“Jehová es mi Pastor” (Salmo 23)");
  assert.equal(C.cancion(22, "es")?.texto, "Apocalipsis 11:15; 12:10");
  assert.equal(C.cancion(52, "es")?.texto, "Hebreos 10:7, 9");
  assert.equal(C.cancion(19, "es")?.texto, "Mateo 26:26-30");
  assert.equal(C.nombreYTexto("2", "va"), "El teu nom és Jehovà (Salm 83:19)");       // en valenciano, su numeración de los salmos
  assert.equal(C.cancion("12 y oración", "es")?.texto, "Éxodo 34:6, 7");
  for (const x of ["", null, undefined, "0", "999", "1234", "por decidir"]) assert.equal(C.nombreYTexto(x, "es"), "");
});
test("canciones: de jw.org se añaden solo las que no están, sin las de audiodescripción", () => {
  const n = LISTA.length + 1;
  const mp3 = [{ track: 1, title: "1. Otra cosa" }, { track: n, title: `${n}. Canción\u00a0nueva` }, { track: 500 + n, title: `${n}. Canción nueva (con audiodescripciones)` }, { track: 0, title: "Todas" }];
  const r = C.nuevasDeRespuesta({ files: { S: { MP3: mp3 } } });
  assert.deepEqual(r, { [n]: "Canción nueva" });
  C.ponerNuevas({ es: r });
  assert.equal(C.nombreYTexto(n, "es"), "Canción nueva");
  assert.equal(C.nombreYTexto(n, "va"), "Canción nueva");
  assert.deepEqual(C.nuevasDeRespuesta(null), {});
  C.ponerNuevas({});
});

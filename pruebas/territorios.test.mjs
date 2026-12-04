// Pruebas de Territorios (sin navegador). Datos inventados.
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const T = await import("../js/terr.js");

test("territorios: número de los mapas por el nombre del archivo", () => {
  const casos = { "79-81-1.png": [79, 80, 81], "1,2,3.png": [1, 2, 3], "120-121-1.png": [120, 121], "99-100-101-1.png": [99, 100, 101],
    "111-113 1-1.png": [111, 112, 113], "97-98-1.png": [97, 98], "carpeta/22,23,24-1.png": [22, 23, 24], "7.png": [7] };
  for (const [n, v] of Object.entries(casos)) assert.deepEqual(T.numerosDeArchivo(n), v, n);
});

test("territorios: fechas del S-13", () => {
  assert.equal(T.fechaDeTxt("03-08-26"), "2026-08-03");
  assert.equal(T.fechaDeTxt("1/11/26"), "2026-11-01");
  assert.equal(T.fechaDeTxt("31-02-26"), "");
  assert.equal(T.fechaS13("2026-08-03"), "03-08-26");
  assert.equal(T.anioServicio("2026-08-31"), 2025);
  assert.equal(T.anioServicio("2026-09-01"), 2026);
});

test("territorios: entregar, devolver y avisos", () => {
  const D = T.vacio();
  T.entregar(D, 5, "Hermano Prueba", "2026-01-10");
  assert.equal(T.estado(D, 5, "2026-03-01").libre, false);
  assert.equal(T.estado(D, 5, "2026-06-01").tarde, true);
  T.devolver(D, 5, "2026-06-02");
  const e = T.estado(D, 5, "2026-06-03");
  assert.equal(e.libre, true);
  assert.equal(e.ultima, "2026-06-02");
  T.entregar(D, 6, "Congregación Vecina", "2024-01-01");
  assert.equal(T.estado(D, 6, "2026-06-03").tarde, false, "los prestados no avisan");
  T.territorio(D, 7);
  assert.deepEqual(T.sugeridos(D, "2026-06-03"), [7, 5], "primero el nunca trabajado");
});

test("territorios: leer el S-13 de Word y sacar sus filas", () => {
  const c = (t, extra = "") => `<w:tc>${extra}<w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  const fila = (...cs) => `<w:tr>${cs.join("")}</w:tr>`;
  const xml = `<w:tbl>${fila(c("Año de servicio:"), c("2026-2027"))}</w:tbl><w:tbl>
    ${fila(c("Núm. de terr."), c("Última fecha"), c("Asignado a"), c("Asignado a"), c("Asignado a"), c("Asignado a"))}
    ${fila(c(""), c(""), ...Array(8).fill(c("Fecha")))}
    ${fila(c("03"), c("12-05-26"), c("Persona Uno"), c("Persona Uno"), c(""), c(""))}
    ${fila(c(""), c(""), c("03-08-26"), c("01-12-26"), c("01-12-26"), c(""), c(""), c(""), c(""), c(""))}
    ${fila(c("04"), c(""), c(""), c(""), c(""), c(""))}
    ${fila(c(""), c(""), ...Array(8).fill(c("")))}</w:tbl>`;
  const r = T.leerS13Xml(xml);
  assert.equal(r.anio, 2026);
  assert.deepEqual(r.lista.map((x) => x.numero), [3, 4]);
  assert.equal(r.registros.length, 2);
  const D = T.vacio();
  assert.equal(T.juntarS13(D, r), 2);
  assert.equal(T.juntarS13(D, T.leerS13Xml(xml)), 0, "importar dos veces no repite");
  assert.equal(T.abierto(D, 3).asignado, "2026-12-01");
  const f = T.filasS13(D, 2026);
  assert.equal(f.find((x) => x.numero === 3).asigs.length, 2);
  assert.equal(f.find((x) => x.numero === 3).ultima, "2026-05-12");
  for (let i = 0; i < 5; i++) { T.entregar(D, 4, "P" + i, `2026-10-${10 + 2 * i}`); T.devolver(D, 4, `2026-10-${11 + 2 * i}`); }
  assert.equal(f.length, 2);
  assert.equal(T.filasS13(D, 2026).filter((x) => x.numero === 4).length, 2, "más de 4: sigue en otra fila");
});

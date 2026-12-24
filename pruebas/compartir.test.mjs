// @ts-check
// Lo que se pega de «Compartir» en la búsqueda de reuniones de jw.org (textos inventados, con las formas que puede tener).
import "./entorno.mjs";
import test from "node:test"; import assert from "node:assert/strict";
const { leerCompartido } = await import("../js/comun/buscar-congregacion.js");
const casos = /** @type {[string, any][]} */ ([
  ["Villaprueba - Norte\nEspañol\nMiércoles, 19:30\nDomingo, 10:00\nCalle Inventada 1, 46000 Villaprueba\nhttps://hub.jw.org/x", { nombre: "Villaprueba - Norte", lugar: "Villaprueba", idioma: "es" }],
  ["Congregación: Vila-prova - Sud (Valenciano)\nDimarts 19:30", { nombre: "Vila-prova - Sud", lugar: "Vila-prova", idioma: "va" }],
  ["València - Ruta\nValencià", { nombre: "València - Ruta", lugar: "València", idioma: "va" }],
  ["Sur - València", { nombre: "Sur - València", lugar: "Sur", idioma: "" }],
  ["Reuniones de los testigos de Jehová\nVillaprueba https://hub.jw.org/x", { nombre: "Villaprueba", lugar: "Villaprueba", idioma: "" }],
  ["https://hub.jw.org/meetings/es?q=1", null], ["", null],
]);
for (const [texto, sale] of casos) test("compartir: " + (texto.split("\n")[0] || "vacío"), () => assert.deepEqual(leerCompartido(texto), sale));

import test from "node:test";
import assert from "node:assert/strict";
import * as anterior from "../js/logica.js";
import * as fechas from "../js/comun/texto-fechas.js";
import * as guia from "../js/comun/guia.js";
import * as asignaciones from "../js/comun/asignaciones.js";
import * as planificacion from "../js/comun/planificacion.js";

test("las rutas anteriores conservan las mismas funciones de lógica", () => {
  assert.equal(anterior.masDias, fechas.masDias);
  assert.equal(anterior.leerGuia, guia.leerGuia);
  assert.equal(anterior.aAsignaciones, asignaciones.aAsignaciones);
  assert.equal(anterior.rellenarServicios, planificacion.rellenarServicios);
  assert.equal(anterior.rellenar, planificacion.rellenar);
});

test("las asignaciones conservan la referencia editable fuera del JSON", () => {
  const programa = anterior.programaVacio(2027, 1);
  const parte = programa.semanas[0].maestros[0];
  parte.titulo = "Empiece conversaciones";
  parte.p = "Persona de prueba";
  parte.p2 = "Ayudante de prueba";
  const [asignacion] = anterior.aAsignaciones(programa);
  assert.equal(asignacion.estudiante, parte.p);
  assert.equal(asignacion.ayudante, parte.p2);
  assert.equal(asignacion.ref.p, parte);
  assert.equal(Object.keys(asignacion).includes("ref"), false);
  assert.equal(typeof asignacion.intervencion, "string");
});

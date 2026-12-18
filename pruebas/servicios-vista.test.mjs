// @ts-check
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../js/datos/store.js";
import * as L from "../js/comun/logica.js";
import { nombres, poner } from "../js/servicios/servicios-base.js";

test("los servicios de cada reunión conservan sus nombres y la oración del programa", () => {
  const programa = L.programaVacio(2099, 3, "es");
  const semana = programa.semanas[0];
  const mier = semana.fecha;
  S.datos.programas = { "2099-03": programa };
  S.datos.servicios = {};
  S.datos.hermanos = { lista: [], correcciones: {}, dudosos: [] };
  poner(mier, "entre", "oracion", 0, "Persona ficticia A");
  poner(mier, "finde", "oracion", 0, "Persona ficticia B");
  assert.equal(semana.oracion_inicial, "Persona ficticia A");
  assert.equal(nombres(mier, "entre", "oracion")[0], "Persona ficticia A");
  assert.equal(nombres(mier, "finde", "oracion")[0], "Persona ficticia B");
  S.guardarYa();
});

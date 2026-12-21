// @ts-check
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../js/datos/store.js";
import * as L from "../js/comun/logica.js";
import { nombres, poner } from "../js/servicios/servicios-base.js";
import * as R from "../js/comun/reparto-reunion.js";

test("los servicios de cada reunión conservan sus nombres y la oración del programa", () => {
  const programa = L.programaVacio(2099, 3, "es");
  const semana = programa.semanas[0];
  const mier = semana.fecha;
  S.datos.programas = { "2099-03": programa };
  S.datos.servicios = {};
  S.datos.cfg.oracion_final_en_reunion = false;
  S.datos.hermanos = { lista: [], correcciones: {}, dudosos: [] };
  poner(mier, "entre", "oracion", 0, "Persona ficticia A");
  poner(mier, "finde", "oracion", 0, "Persona ficticia B");
  assert.equal(semana.oracion_inicial, "Persona ficticia A");
  assert.equal(nombres(mier, "entre", "oracion")[0], "Persona ficticia A");
  assert.equal(nombres(mier, "finde", "oracion")[0], "Persona ficticia B");
  S.guardarYa();
});

test("en modo Reunión, las oraciones entre semana salen del presidente y del programa", () => {
  const programa = L.programaVacio(2099, 4, "es");
  const semana = programa.semanas[0];
  S.datos.programas = { "2099-04": programa };
  S.datos.cfg.oracion_final_en_reunion = true;
  semana.presidente = "Presidente ficticio";
  semana.oracion_inicial = "Oración inicial antigua";
  semana.oracion_final = "Oración final del programa";
  S.datos.servicios = { [semana.fecha]: { oracion: ["Oración antigua de Servicios", "Cierre antiguo de Servicios"] } };

  assert.deepEqual(nombres(semana.fecha, "entre", "oracion"), ["Presidente ficticio", "Oración final del programa"]);
  S.guardarYa();
});

test("sincronizar la oración inicial con el presidente solo en modo Reunión", () => {
  assert.equal(typeof R.sincronizarOracionInicial, "function");
  const semana = { presidente: "Presidente ficticio", oracion_inicial: "Oración anterior" };
  assert.equal(R.sincronizarOracionInicial(semana, { oracion_final_en_reunion: false }), false);
  assert.equal(semana.oracion_inicial, "Oración anterior");
  assert.equal(R.sincronizarOracionInicial(semana, { oracion_final_en_reunion: true }), true);
  assert.equal(semana.oracion_inicial, "Presidente ficticio");
  semana.presidente = "";
  assert.equal(R.sincronizarOracionInicial(semana, { oracion_final_en_reunion: true }), true);
  assert.equal(semana.oracion_inicial, "");
});

test("en modo Reunión, la oración inicial del presidente no cuenta como una asignación doble", () => {
  const programa = L.programaVacio(2099, 5, "es");
  const semana = programa.semanas[0];
  semana.presidente = "Presidente ficticio";
  semana.oracion_inicial = semana.presidente;

  const avisos = L.avisosSemana(semana, {}, { lista: [] }, { oracion_final_en_reunion: true });

  assert.equal(avisos.some(([tipo]) => tipo === "doble"), false);
});

test("al rellenar en modo Reunión no copia de Servicios una oración final antigua", () => {
  const semana = {
    presidente: "Presidente ficticio",
    oracion_inicial: "Oración inicial antigua",
    oracion_final: "",
  };
  R.ponerOraciones(semana, { oracion: ["Inicio antiguo", "Cierre antiguo"] }, { oracion_final_en_reunion: true });
  assert.equal(semana.oracion_inicial, "Presidente ficticio");
  assert.equal(semana.oracion_final, "");
});

test("al activar modo Reunión, conserva una oración final que ya estaba en Servicios", () => {
  assert.equal(typeof R.migrarOracionFinal, "function");
  const semana = { oracion_final: "" };
  assert.equal(R.migrarOracionFinal(semana, { oracion: ["Inicio ficticio", "Cierre ficticio"] }), true);
  assert.equal(semana.oracion_final, "Cierre ficticio");
  assert.equal(R.migrarOracionFinal({ oracion_final: "Ya guardada" }, { oracion: ["", "Otra"] }), false);
  assert.equal(R.migrarOracionFinal({ oracion_final: "" }, { oracion: ["", "S. Circuito"] }), false);
});

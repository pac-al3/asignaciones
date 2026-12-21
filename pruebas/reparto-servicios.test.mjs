// @ts-check
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../js/logica.js";
import * as S from "../js/store.js";
import { aplicarRepartoServicios } from "../js/reparto-servicios.js";
import * as R from "../js/comun/reparto-reunion.js";
import { datosPrueba } from "./datos.mjs";

function prepararDatos() {
  const { hermanos } = datosPrueba(() => 0.5, "2099-03-01");
  const programa = L.programaVacio(2099, 3);
  const [semana, otraSemana] = programa.semanas;
  const presidente = hermanos.lista[1].nombre;
  semana.presidente = presidente;
  semana.oracion_inicial = "Oración ficticia de inicio";
  semana.oracion_final = "Oración ficticia de cierre";
  Object.assign(S.datos, {
    cfg: { puestos2: { acomodador: 0, micros: 0, audio: 0, plataforma: 0, atalaya: 0 } },
    hermanos, programas: { "2099-03": programa },
    servicios: {
      [semana.fecha]: {
        oracion: [semana.oracion_inicial, semana.oracion_final],
        finde: { oracion: [presidente, "Oración ficticia del sábado"] },
      },
    },
  });
  return { programa, fecha: semana.fecha, otraFecha: otraSemana.fecha, presidente };
}

test("si falla al calcular un reparto nuevo, no cambia el programa ni los turnos guardados", () => {
  const { fecha, otraFecha } = prepararDatos();
  S.datos.servicios[otraFecha] = { audio: 17 };
  S.guardar("programas", "servicios", "cfg", "hermanos");
  S.guardarYa();
  const previo = ["programas", "servicios", "cfg", "hermanos"].map((k) => localStorage.getItem("asig." + k));
  const antes = JSON.stringify(S.datos);
  assert.throws(() => aplicarRepartoServicios([fecha], { deNuevo: true }), TypeError);
  assert.equal(JSON.stringify(S.datos), antes);
  S.guardarYa();
  assert.deepEqual(["programas", "servicios", "cfg", "hermanos"].map((k) => localStorage.getItem("asig." + k)), previo);
});

test("deshacer restaura las oraciones del programa y los turnos, respetando otras ediciones", () => {
  const { programa, fecha, otraFecha, presidente } = prepararDatos();
  const antes = JSON.parse(JSON.stringify(S.datos.servicios[fecha]));
  const resultado = aplicarRepartoServicios([fecha], { deNuevo: true, mes: "2099-3" });
  assert.ok(resultado.puestos > 0);
  assert.notEqual(programa.semanas[0].oracion_inicial, antes.oracion[0]);
  assert.equal(programa.semanas[0].oracion_inicial, S.datos.servicios[fecha].oracion[0]);
  assert.equal(S.datos.servicios[fecha].finde.oracion[0], presidente);

  S.datos.servicios[otraFecha] = { micros: ["Edición ficticia posterior"] };
  resultado.deshacer();
  assert.deepEqual(S.datos.servicios[fecha], antes);
  assert.equal(programa.semanas[0].oracion_inicial, antes.oracion[0]);
  assert.equal(programa.semanas[0].oracion_final, antes.oracion[1]);
  assert.deepEqual(S.datos.servicios[otraFecha], { micros: ["Edición ficticia posterior"] });
  assert.equal(S.datos.cfg.serv_lista, undefined);
  S.guardarYa();
  const guardados = JSON.parse(localStorage.getItem("asig.servicios"));
  const programas = JSON.parse(localStorage.getItem("asig.programas"));
  assert.deepEqual(guardados[fecha], antes);
  assert.equal(programas["2099-03"].semanas[0].oracion_final, antes.oracion[1]);
});

test("al volver a repartir Servicios en modo Reunión conserva las oraciones entre semana", () => {
  const { programa, fecha } = prepararDatos();
  S.datos.cfg.oracion_final_en_reunion = true;
  const antes = JSON.parse(JSON.stringify(S.datos.servicios[fecha].oracion));
  const inicio = programa.semanas[0].oracion_inicial;
  const final = programa.semanas[0].oracion_final;
  const inicialEsperada = programa.semanas[0].presidente;

  aplicarRepartoServicios([fecha], { deNuevo: true });

  assert.equal(S.datos.servicios[fecha].oracion[0], inicialEsperada);
  assert.equal(S.datos.servicios[fecha].oracion[1], antes[1]);
  assert.equal(programa.semanas[0].oracion_inicial, inicialEsperada);
  assert.equal(programa.semanas[0].oracion_final, final);
  S.guardarYa();
});

test("al repartir la reunión, la oración inicial sigue al presidente que se acaba de asignar", () => {
  const { programa } = prepararDatos();
  const semana = programa.semanas[1];
  semana.presidente = "";
  semana.oracion_inicial = "Oración ficticia anterior";
  S.datos.cfg.oracion_final_en_reunion = true;

  R.rellenar(programa, [1], S.datos.hermanos, {}, {
    cfg: S.datos.cfg,
    servicios: S.datos.servicios,
    azar: () => 0,
  });

  assert.ok(semana.presidente);
  assert.equal(semana.oracion_inicial, semana.presidente);
  S.guardarYa();
});

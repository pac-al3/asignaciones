// Operación compartida por Preparar y Servicios. El cálculo solo modifica el borrador.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";

const copiar = (valor: any) => valor === undefined ? undefined : JSON.parse(JSON.stringify(valor));
const iguales = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);
const oraciones = (semana: any) => [semana?.oracion_inicial, semana?.oracion_final];

export function mesesInicialesServicios({ programas, servicios }: { programas: any; servicios: any; }, hoy: string = L.hoyIso()) {
  const meses = new Set(Object.keys(programas).sort().map((mes) => mes.split("-").map(Number).join("-")));
  for (const [fecha, semana] of Object.entries(servicios)) {
    if (semana && L.ORDEN_PUESTOS.some((puesto) => ((semana as Record<string, any>)[puesto] || []).some(Boolean))) {
      const { a, m } = L.partes(fecha);
      meses.add(`${a}-${m}`);
    }
  }
  const { a, m } = L.partes(hoy);
  meses.add(`${a}-${m}`);
  meses.add(m === 12 ? `${a + 1}-1` : `${a}-${m + 1}`);
  return [...meses];
}

/** @param {Array<[number, number]>} meses */
export function semanasPendientesServicios(meses: [number, number][], hoy: string = L.hoyIso()) {
  const diaFinde = Number(S.datos.cfg.dia_finde ?? 5);
  return [...new Set(meses.flatMap(([a, m]) => L.miercolesServicios(a, m)))].filter((f) => L.diaFinde(f, diaFinde) >= hoy);
}

/** La oración de entre semana también se guarda en el programa. */
export function vaciarTurnos(servicios: any, semana: any, conservarPresidente: boolean = false, oracionEnReunion: boolean = false) {
  if (servicios) {
    const presidente = conservarPresidente && servicios.finde?.oracion?.[0];
    for (const puesto of L.ORDEN_PUESTOS) if (!(oracionEnReunion && puesto === "oracion")) delete servicios[puesto];
    delete servicios.finde;
    if (presidente) servicios.finde = { oracion: [presidente, ""] };
  }
  if (oracionEnReunion) return false;
  if (!semana || !(semana.oracion_inicial || semana.oracion_final)) return false;
  semana.oracion_inicial = "";
  semana.oracion_final = "";
  return true;
}

/** La pantalla decide las semanas y si se permite volver a repartir.
 * @param {import("../tipos/dominio.js").FechaISO[]} fechas
 * @param {{ deNuevo?: boolean, mes?: string | null }} [opciones]
 * @returns {import("../tipos/dominio.js").ResultadoReparto}
 */
export function aplicarRepartoServicios(fechas: string[], { deNuevo = false, mes = null }: { deNuevo?: boolean; mes?: string | null; } = {}) {
  if (!fechas.length) return { puestos: 0, deshacer: null };
  const { cfg, hermanos, servicios, programas } = S.datos;
  const borrador = copiar({ cfg, hermanos, servicios, programas });
  const semanaBorrador = (fecha: any) => {
    const clave = S.claveMes(...L.mesDeSemana(fecha));
    return borrador.programas[clave]?.semanas.find((semana: any) => semana.fecha === fecha) || null;
  };
  if (mes) {
    if (!Array.isArray(borrador.cfg.serv_lista)) borrador.cfg.serv_lista = mesesInicialesServicios(borrador);
    if (!borrador.cfg.serv_lista.includes(mes)) borrador.cfg.serv_lista.push(mes);
  }
  if (deNuevo) for (const fecha of fechas) vaciarTurnos(borrador.servicios[fecha], semanaBorrador(fecha), true, !!borrador.cfg.oracion_final_en_reunion);
  Sem.sincronizarEstado(borrador);
  L.aprenderPuestos(borrador.hermanos, borrador.servicios);
  const puestos = L.rellenarServiciosVariado(fechas, borrador.servicios, semanaBorrador, borrador.hermanos,
    borrador.cfg, fechas.length > 6 ? 25 : 40);

  const cambios = fechas.map((fecha) => ({
    fecha,
    antes: copiar(servicios[fecha]),
    despues: copiar(borrador.servicios[fecha]),
    oracionesAntes: oraciones(Sem.semanaDe(fecha)),
    oracionesDespues: oraciones(semanaBorrador(fecha)),
  })).filter((c) => !iguales(c.antes, c.despues) || !iguales(c.oracionesAntes, c.oracionesDespues));
  const mesesAntes = copiar(cfg.serv_lista), mesesDespues = copiar(borrador.cfg.serv_lista);
  const cambiaMeses = !iguales(mesesAntes, mesesDespues);
  const claves: Array<keyof S.Datos> = [];
  if (!iguales(cfg, borrador.cfg)) { Object.assign(cfg, borrador.cfg); claves.push("cfg"); }
  if (!iguales(servicios, borrador.servicios)) { S.datos.servicios = borrador.servicios; claves.push("servicios"); }
  if (!iguales(hermanos, borrador.hermanos)) {
    hermanos.lista.forEach((hermano, i) => {
      const puestos = borrador.hermanos.lista[i].servicios;
      if (!iguales(hermano.servicios, puestos)) hermano.servicios = puestos;
    });
    claves.push("hermanos");
  }
  if (claves.length) S.guardar(...claves);
  for (const [clave, programa] of Object.entries(programas)) {
    const semanas = borrador.programas[clave].semanas;
    if (!iguales(programa.semanas, semanas)) {
      programa.semanas = semanas;
      S.guardarPrograma(programa);
    }
  }
  const deshacer = cambios.length || cambiaMeses
    ? () => S.datos.cfg === cfg && restaurarReparto(cambios, cambiaMeses, mesesAntes, mesesDespues)
    : null;
  return { puestos, deshacer };
}

function restaurarReparto(cambios: any, cambiaMeses: any, mesesAntes: any, mesesDespues: any) {
  const { cfg, servicios } = S.datos;
  const programas = new Set();
  let cambioServicios = false;
  for (const c of cambios) {
    const semana = Sem.semanaDe(c.fecha);
    // Los dos registros de la oración se restauran juntos. Respeta las ediciones posteriores.
    if (!iguales(servicios[c.fecha], c.despues) || !iguales(oraciones(semana), c.oracionesDespues)) continue;
    if (!iguales(c.antes, c.despues)) {
      if (c.antes === undefined) delete servicios[c.fecha];
      else servicios[c.fecha] = copiar(c.antes);
      cambioServicios = true;
    }
    if (semana && !iguales(c.oracionesAntes, c.oracionesDespues)) {
      ["oracion_inicial", "oracion_final"].forEach((clave, i) => {
        if (c.oracionesAntes[i] === undefined) delete (semana as Record<string, any>)[clave];
        else (semana as Record<string, any>)[clave] = c.oracionesAntes[i];
      });
      programas.add(Sem.programaDe(c.fecha));
    }
  }
  const cambiaCfg = cambiaMeses && iguales(cfg.serv_lista, mesesDespues);
  if (cambiaCfg) {
    if (mesesAntes === undefined) delete cfg.serv_lista;
    else cfg.serv_lista = copiar(mesesAntes);
    S.guardar("cfg");
  }
  if (cambioServicios) S.guardar("servicios");
  for (const programa of programas) S.guardarPrograma(programa);
  return cambioServicios || cambiaCfg || programas.size > 0;
}

export type PuestoServicio = "oracion" | "acomodador" | "micros" | "audio" | "plataforma" | "atalaya";
export type TurnoServicio = "semana" | "entre" | "finde";
export type PuestosAsignados = Partial<Record<PuestoServicio, (string | null)[]>>;
export type SemanaServicios = PuestosAsignados & { finde?: PuestosAsignados | null; asamblea?: string | boolean; sin_entre?: string | boolean; sin_finde?: string | boolean; sin_atalaya?: string | boolean };
export type ConfiguracionServicios = { puestos2?: Partial<Record<PuestoServicio, number>>; serv_cada_reunion?: boolean; dia_reunion?: number; dia_finde?: number; oracion_final_en_reunion?: boolean; serv_orden?: string[]; serv_ocultas?: string[] };

/** @typedef {"oracion" | "acomodador" | "micros" | "audio" | "plataforma" | "atalaya"} PuestoServicio */
/** @typedef {"semana" | "entre" | "finde"} TurnoServicio */
/** @typedef {Partial<Record<PuestoServicio, (string | null)[]>>} PuestosAsignados */
/** @typedef {PuestosAsignados & { finde?: PuestosAsignados | null, asamblea?: string | boolean, sin_entre?: string | boolean, sin_finde?: string | boolean, sin_atalaya?: string | boolean }} SemanaServicios */
/** @typedef {{ puestos2?: Partial<Record<PuestoServicio, number>>, serv_cada_reunion?: boolean, dia_reunion?: number, dia_finde?: number, oracion_final_en_reunion?: boolean, serv_orden?: string[], serv_ocultas?: string[] }} ConfiguracionServicios */

export const CUANTOS = { oracion: 2, acomodador: 2, micros: 2, audio: 2, plataforma: 1, atalaya: 1 };

/** @type {PuestoServicio[]} */
export const PUESTOS_SEMANA: PuestoServicio[] = ["acomodador", "micros", "audio", "plataforma", "atalaya"];

/** @type {PuestoServicio[]} */
export const PUESTOS_DIVIDIBLES: PuestoServicio[] = ["acomodador", "micros", "audio", "plataforma"];

/** @param {ConfiguracionServicios | null} [cfg] */
export function cadaReunion(cfg: ConfiguracionServicios = {}) {
  return !!cfg?.serv_cada_reunion;
}

/**
 * @param {PuestoServicio} puesto
 * @param {ConfiguracionServicios} [cfg]
 * @returns {TurnoServicio[]}
 */
export function cualesPuesto(puesto: PuestoServicio, cfg: ConfiguracionServicios = {}): TurnoServicio[] {
  if (puesto === "oracion" || (cadaReunion(cfg) && PUESTOS_DIVIDIBLES.includes(puesto))) return ["entre", "finde"];
  return ["semana"];
}

/** @param {ConfiguracionServicios} [cfg] */
export function cuantos(cfg: ConfiguracionServicios = {}) {
  const puestos = cfg.puestos2 || {};
  const audio = Math.max(0, Math.min(2, Number(puestos.audio ?? CUANTOS.audio)));
  return { ...CUANTOS, ...puestos, oracion: CUANTOS.oracion, audio: Number.isFinite(audio) ? audio : CUANTOS.audio };
}

/**
 * Cuenta los puestos pendientes del paso «Los servicios» de Preparar. Las oraciones se comprueban aparte.
 * @param {SemanaServicios} semana
 * @param {ConfiguracionServicios} [cfg]
 */
export function huecosServiciosSemana(semana: SemanaServicios, cfg: ConfiguracionServicios = {}) {
  if (semana.asamblea || (semana.sin_entre && semana.sin_finde)) return 0;
  const plazas = cuantos(cfg);
  let huecos = 0;
  for (const puesto of PUESTOS_SEMANA) {
    if (puesto === "atalaya" && (semana.sin_atalaya || semana.sin_finde)) continue;
    for (const turno of cualesPuesto(puesto, cfg)) {
      if ((turno === "entre" && semana.sin_entre) || (turno === "finde" && semana.sin_finde)) continue;
      const asignados = turno === "finde" ? semana.finde?.[puesto] : semana[puesto];
      for (let i = 0; i < plazas[puesto]; i++) {
        if (!asignados?.[i]?.trim()) huecos++;
      }
    }
  }
  return huecos;
}

/**
 * Une los turnos del fin de semana con el turno compartido. Devuelve si modificó los datos.
 * @param {Record<string, SemanaServicios | null> | null} servicios
 * @param {ConfiguracionServicios} cfg
 * @param {(nombre: string) => string} claveNombre
 */
export function unirTurnosServicios(servicios: Record<string, SemanaServicios>, cfg: ConfiguracionServicios, claveNombre: (nombre: string) => string) {
  if (cadaReunion(cfg)) return false;
  const plazas = cuantos(cfg);
  let cambio = false;
  for (const semana of Object.values(servicios || {})) {
    if (!semana?.finde) continue;
    for (const puesto of PUESTOS_SEMANA) {
      const finde = semana.finde[puesto];
      if (!finde) continue;
      const compartidos = [...(semana[puesto] || [])];
      while (compartidos.length < plazas[puesto]) compartidos.push("");
      for (const nombre of finde) {
        if (!nombre || compartidos.some((actual) => actual && claveNombre(actual) === claveNombre(nombre))) continue;
        const hueco = compartidos.findIndex((actual, i) => i < plazas[puesto] && !actual);
        if (hueco >= 0) compartidos[hueco] = nombre;
      }
      semana[puesto] = compartidos;
      delete semana.finde[puesto];
      cambio = true;
    }
  }
  return cambio;
}

import type { SemanaServicios } from "../src/turnos-servicios.js";

export type FechaISO = string;
export type Idioma = "es" | "va";
export type Sala = "P" | "A";

export interface Hermano {
  /** 1.0.173 Une los trozos de su ficha en línea (nube-trozos.ts). */
  id?: string;
  grupo_campo?: number | "";
  ppoc?: string[];
  ppoc_enc?: boolean;
  ppoc_dias_enc?: string[];
  nombre: string;
  sexo: "H" | "M";
  privilegio: string;
  lectura?: boolean;
  discurso?: boolean;
  discursos?: string;
  nuevo_desde?: string;
  pareja?: string;
  conyuge?: string;
  juntos_ppoc?: boolean;
  /** Con quién le gustaría salir en los turnos de predicación (un nombre). */
  ppoc_con?: string;
  lecciones?: Array<{ fecha: string; [clave: string]: any }>;
  demostracion?: boolean;
  ayudante?: boolean;
  contacto?: string;
  telefono?: string;
  lector?: boolean;
  solo_auxiliar?: boolean;
  solo_ayudante?: boolean;
  puede?: Record<string, boolean>;
  servicios?: Record<string, boolean>;
  situacion?: string;
  activo?: boolean;
  notas?: string;
  sin_app?: boolean;
  fuera?: Array<[FechaISO, FechaISO]>;
  semanas_mes?: number[];
  etiquetas?: string[];
  frec?: Record<string, number>;
  no_con?: string[];
  mejor_con?: string[];
}

export interface Hermanos {
  lista: Hermano[];
  correcciones: Record<string, string>;
  dudosos: string[];
}

export interface Parte {
  titulo: string;
  min: number;
  p: string;
  p2: string;
  a: string;
  a2: string;
  perfil?: string;
  perfil_motivo?: string;
  perfil_mano?: boolean;
  tema?: string;
  info?: string;
  micro?: boolean;
}

export interface SemanaPrograma {
  fecha: FechaISO;
  idioma?: string;
  visita: boolean;
  lectura_semanal: string;
  presidente: string;
  consejero: string;
  limpieza: string;
  oracion_inicial: string;
  oracion_final: string;
  canciones: string[];
  tesoros: Parte[];
  maestros: Parte[];
  vida: Parte[];
  estudio: { titulo: string; min: number; conductor: string; lector: string; material?: string };
  asamblea?: string;
  evento_auto?: boolean;
  visita_auto?: boolean;
  limpieza_auto?: boolean;
}

export interface Programa {
  anio: number;
  mes: number;
  idioma: string;
  semanas: SemanaPrograma[];
  revision?: {
    estado: "revisar" | "aprobado";
    por?: string;
    fecha?: FechaISO;
    nota?: string;
    despues?: Array<{ fecha: FechaISO; que: string; antes: string; despues: string; quien: string; ts: string }>;
  };
}

export type RepartoServicios = Record<FechaISO, SemanaServicios | null>;

export interface ResultadoReparto {
  puestos: number;
  deshacer: (() => boolean) | null;
}

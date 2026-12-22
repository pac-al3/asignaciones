export interface TurnoCampo {
  id: string;
  dia: number;
  ini: string;
  fin: string;
  zona: string;
  plazas: number;
  grupo: boolean;
  reunionEnZona?: boolean;
  salidaCongregacion?: string;
}

export interface TurnoSalidaCongregacion {
  id: string;
  dia: number;
  hora: string;
  lugar: string;
}

export interface SalidaCampo {
  id: string;
  turno?: string;
  f: string;
  ini: string;
  fin: string;
  zona: string;
  plazas: number;
  grupo: boolean;
  reunionEnZona?: boolean;
  enc: string;
  hs: string[];
  n_grupo?: number;
  juntos?: number[][];
  tipo?: "salida_congregacion";
  salidaCongregacion?: string;
  /** Unida a una salida que puede reunirse en otro sitio (1.0.139). */
  otroLugar?: boolean;
}

export interface MesCampo {
  salidas: SalidaCampo[];
  festivos: string[];
  quitadas?: string[];
}

export interface PublicacionCarro {
  nombre: string;
  idioma: "es" | "va" | "otro";
  idiomaOtro?: string;
}

export interface CarroPublicaciones {
  id: string;
  nombre: string;
  cartel: string;
  bandas: PublicacionCarro[][];
}

export interface Predicacion {
  zonas: string[];
  turnos: TurnoCampo[];
  salidasCongregacion: TurnoSalidaCongregacion[];
  juntos: boolean;
  notas: string;
  carritos: CarroPublicaciones[];
  meses: Record<string, MesCampo>;
}

export interface GruposCampo {
  n: number;
  resp: Record<string, string>;
}

export interface AvisoCampo {
  f: string;
  tipo: "sin_enc" | "faltan" | "mismo_dia" | "misma_semana" | "mixto" | "sin_sexo";
  /** Por qué falta en un turno de dos: solo podía salir alguien del mismo sexo que quien ya está (H o M). */
  motivo?: "H" | "M";
  s?: SalidaCampo;
  n?: number;
  nombre?: string;
}

export interface TurnoCampo {
  id: string;
  dia: number;
  ini: string;
  fin: string;
  zona: string;
  plazas: number;
  grupo: boolean;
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
  enc: string;
  hs: string[];
  n_grupo?: number;
  juntos?: number[][];
}

export interface MesCampo {
  salidas: SalidaCampo[];
  festivos: string[];
  quitadas?: string[];
}

export interface Predicacion {
  zonas: string[];
  turnos: TurnoCampo[];
  juntos: boolean;
  notas: string;
  meses: Record<string, MesCampo>;
}

export interface GruposCampo {
  n: number;
  resp: Record<string, string>;
}

export interface AvisoCampo {
  f: string;
  tipo: "sin_enc" | "faltan" | "mismo_dia" | "misma_semana";
  s?: SalidaCampo;
  n?: number;
  nombre?: string;
}

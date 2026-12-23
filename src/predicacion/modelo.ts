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
  /** Quién sale y cuántas veces al mes (1.0.146). Sin reglas, la salida no dice qué grupos van. */
  reglas?: ReglaSalida[];
  /** Dónde se reúne cada grupo cuando sale «cada grupo en su sitio» (1.0.149). */
  /** También «parejas» (de dos en dos). Vacío («») = por decidir; sin el dato, el de siempre (1.0.158). */
  lugaresGrupo?: Record<string, string>;
}

/** «Los grupos 1 y 2, dos veces al mes»; «toda la congregación, el primer sábado»… */
export interface ReglaSalida {
  id: string;
  quien: "todos" | "grupos" | "turno" | "cada" | "parejas";
  /** Con «parejas» (1.0.158): los que van siempre juntos. Sin el dato, Atril las cambia cada mes. */
  parejas?: number[][];
  /** Los grupos que salen juntos (solo si quien es «grupos»). */
  grupos: number[];
  veces: number;
  /** 1 a 5: ese del mes, que es como se guarda desde la 1.0.161. De antes: 0, Atril elige · -1, el último · "resto", los que queden. */
  cuando: number | "resto";
  /** Dónde se reúnen ese día, si no es en el lugar de siempre (1.0.161). */
  lugar?: string;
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
  /** Los grupos que salen (1.0.146). Lista vacía: toda la congregación. Sin el dato: no se dice. */
  grupos?: number[];
  /** La regla que los puso, para seguir el turno el mes siguiente. */
  regla?: string;
  /** El lugar que puso esa regla, si no es el de siempre (1.0.161). */
  zonaRegla?: string;
  /** Cada grupo en su sitio, con su encargado (1.0.149). */
  sitios?: SitioGrupo[];
}

export interface SitioGrupo {
  g: number;
  /** Los grupos que salen con él ese día (1.0.158). */
  con?: number[];
  lugar: string;
  /** El lugar se puso a mano ese día: al repartir otra vez no se pierde si estaba por decidir. */
  decidido?: boolean;
  enc: string;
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
  /** 1.0.150 El auxiliar de cada grupo. */
  aux: Record<string, string>;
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

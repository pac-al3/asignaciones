// 1.0.200 Un territorio para cada salida de la congregación: une Predicación pública con Territorios. Sin DOM.
// Se propone uno libre, cerca de donde se reúnen y que lleve tiempo sin hacerse. Al entregarlo queda apuntado en el
// S-13 como siempre, y ese registro lleva «salida» (la clave de la salida): así se sabe cuál tiene cada una. Va con los
// territorios, que solo reciben el responsable y quien los lleva: en los datos de Predicación pública no se guarda nada.
import * as L from "../logica.js";
import * as T from "../territorios/terr.js";
import { gruposSitio, ordenSalidas } from "./ppoc-logica.js";
import type { Predicacion } from "./modelo.js";

export type Punto = [number, number];
/** Un grupo (o toda la congregación) que sale un día desde un lugar y necesita territorio. */
export interface Destino { clave: string; f: string; hora: string; lugar: string; enc: string; grupos?: number[] }
export interface Candidato {
  n: number;
  /** Días sin hacerse; null, nunca se ha hecho. */
  dias: number | null;
  /** Kilómetros desde el lugar de la salida; null, no se sabe. */
  km: number | null;
  /** De los que están más cerca de ese lugar. */
  cerca: boolean;
}
export interface Propuesta extends Destino {
  /** El que ya se ha entregado para esa salida. */
  dado: { n: number; hermano: string; hecho: boolean } | null;
  /** Los que mejor van, del mejor al peor. */
  opciones: Candidato[];
}

/** Las salidas de la congregación entre dos fechas; si cada grupo se reúne en su sitio, una por sitio. */
export function destinos(P: Predicacion, desde: string, hasta: string): Destino[] {
  return Object.values(P.meses).flatMap((mes) => mes.salidas)
    .filter((s) => s.tipo === "salida_congregacion" && s.f >= desde && s.f <= hasta).sort(ordenSalidas)
    .flatMap((s): Destino[] => {
      // la salida semanal, y no su id: al repartir el mes de nuevo el id puede cambiar
      const clave = `${s.f}|${s.turno || s.id}`, base = { f: s.f, hora: s.ini };
      return s.sitios?.length
        ? s.sitios.map((x) => ({ ...base, clave: `${clave}|${x.g}`, lugar: x.lugar, enc: x.enc, grupos: gruposSitio(x) }))
        : [{ ...base, clave, lugar: s.zona, enc: s.enc, ...(s.grupos ? { grupos: s.grupos } : {}) }];
    });
}

const esSalon = (lugar: string) => /salon?delre(ino|gne)/.test(L.clave(lugar));
/** Con la que se guarda un lugar (con sus números: «Plaza 1» y «Plaza 2» son dos sitios). */
export const claveLugar = (lugar: string) => lugar.trim().replace(/\s+/g, " ").toLowerCase();
/** Dónde está un lugar de salida: lo que se haya puesto o, si es el Salón del Reino, su ubicación de Territorios. */
export function puntoDeLugar(lugar: string, puestos: Record<string, Punto> | undefined, salon: Punto | null | undefined): Punto | null {
  return puestos?.[claveLugar(lugar)] || (esSalon(lugar) && salon) || null;
}
const puntoDe = (x: T.Territorio): Punto | null => x.punto || T.centroDe(x.zona);

/** Qué territorio hacer en cada salida. Cada uno se propone una sola vez, empezando por la salida más próxima. */
export function proponer(terr: T.Territorios, salidas: Destino[], hoy: string,
  { lugares, salon, cuantos = 3 }: { lugares?: Record<string, Punto>; salon?: Punto | null; cuantos?: number } = {}): Propuesta[] {
  const dados = new Map(terr.registros.filter((r) => r.salida).map((r) => [String(r.salida), r]));
  const libres: { n: number; punto: Punto | null; dias: number | null }[] = T.sugeridos(terr, hoy).map((n: number) => ({
    n, punto: puntoDe(T.territorio(terr, n)), dias: T.estado(terr, n, hoy).sinTrabajar ?? null }));
  const usados = new Set<number>();
  return salidas.map((d) => {
    const r = dados.get(d.clave);
    if (r) return { ...d, dado: { n: r.numero, hermano: r.hermano, hecho: !!r.completado }, opciones: [] };
    const origen = puntoDeLugar(d.lugar, lugares, salon);
    const con = libres.map((x) => ({ ...x, km: origen && x.punto ? T.km(origen, x.punto) : null }));
    const kms = con.flatMap((x) => (x.km == null ? [] : [x.km])).sort((a, b) => a - b);
    const mitad = kms[Math.floor(kms.length / 2)] || 0, tercio = kms.length > 2 ? kms[Math.floor((kms.length - 1) / 3)]! : 0;
    // un año sin hacerse pesa como estar a la distancia de en medio; más de dos años o el doble de lejos ya no suma
    const nota = (x: (typeof con)[number]) => Math.min(x.dias ?? 730, 730) / 365 - (x.km == null ? 1 : mitad ? Math.min(x.km / mitad, 2) : 0);
    const opciones = con.filter((x) => !usados.has(x.n)).map((x) => ({ x, p: nota(x) })).sort((a, b) => b.p - a.p || a.x.n - b.x.n)
      .slice(0, cuantos).map(({ x }) => ({ n: x.n, dias: x.dias, km: x.km, cerca: x.km != null && x.km <= tercio }));
    if (opciones[0]) usados.add(opciones[0].n);
    return { ...d, dado: null, opciones };
  });
}

// Quitar columnas de una plantilla propia al hacer el PDF (1.0.137). Sin DOM. La plantilla guardada no se toca:
// se devuelve otra, sin los datos ni los títulos de esas columnas y, si la tabla tiene sus rayas, sin el hueco.
type Elemento = { que: string; k?: string; txt?: string; x: number; y: number; w?: number; h?: number; al?: string; rep?: boolean; [otra: string]: unknown };
type Plantilla = { fondo?: string; els: Elemento[]; rep?: { n?: number; dx?: number; dx2?: number; n2?: number }; [otra: string]: unknown };
type Tramo = [number, number];

const E = 0.004;   // holgura, en fracción de la hoja
const llano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s:.]+/g, " ").trim();
/** Un punto que cae seguro dentro del elemento, según a qué lado va el texto. */
const punto = (e: Elemento) => (e.al === "c" ? e.x + (e.w || 0) / 2 : e.al === "d" ? e.x + (e.w || 0) - 0.01 : e.x + 0.01);
const esRayaVertical = (e: Elemento) => e.que === "linea" && !!e.rep && Math.abs(e.w || 0) < 0.003 && (e.h || 0) > 0.005;

/**
 * @param quitado dice si un dato (acom1, plataforma…) es de una columna quitada
 * @param titulos los textos con los que se titulan esas columnas
 */
export function sinColumnas<P extends Plantilla>(p: P, quitado: (k: string) => boolean, titulos: string[] = []): P {
  const nombres = new Set(titulos.map(llano));
  const fuera = (e: Elemento) => (e.que === "campo" && quitado(e.k || "")) || (e.que === "texto" && nombres.has(llano(e.txt || "")));
  const quedan = p.els.filter((e) => !fuera(e));
  if (quedan.length === p.els.length) return p;
  // con una hoja de fondo, la tabla está impresa: no se puede mover nada
  const rayas = p.fondo ? [] : p.els.filter(esRayaVertical);
  const tramos: Tramo[] = [];
  let arriba = 1, abajo = 0;
  for (const e of p.els.filter((x) => x.que === "campo" && x.rep && quitado(x.k || ""))) {
    const suyas = rayas.filter((r) => r.y <= e.y + E && r.y + (r.h || 0) >= e.y), px = punto(e);
    const izq = Math.max(...suyas.filter((r) => r.x <= px).map((r) => r.x)), der = Math.min(...suyas.filter((r) => r.x > px).map((r) => r.x));
    if (!Number.isFinite(izq) || !Number.isFinite(der)) continue;
    // si en esa columna hay otro dato que sí sale, la columna se queda
    if (quedan.some((x) => x.que === "campo" && x.rep && punto(x) > izq && punto(x) < der)) continue;
    if (!tramos.some(([a]) => Math.abs(a - izq) < E)) tramos.push([izq, der]);
    for (const r of suyas) { arriba = Math.min(arriba, r.y); abajo = Math.max(abajo, r.y + (r.h || 0)); }
  }
  const L = Math.min(...rayas.map((r) => r.x)), R = Math.max(...rayas.map((r) => r.x));
  const quitar = tramos.reduce((n, [a, b]) => n + b - a, 0);
  if (!tramos.length || R - L - quitar < 0.05) return { ...p, els: quedan };
  // la cabecera: la caja que toca las rayas por arriba (o lo que haya justo encima)
  const cab = p.els.find((e) => e.que === "caja" && !e.rep && Math.abs(e.y + (e.h || 0) - arriba) < 0.01);
  const alto = cab ? cab.y - E : arriba - 0.03;
  const escala = (R - L) / (R - L - quitar);
  /** Dónde queda una posición al juntar las columnas y ensancharlas hasta llenar la tabla. */
  const mover = (x: number) => (x <= L || x >= R ? x
    : L + (x - L - tramos.reduce((n, [a, b]) => n + Math.max(0, Math.min(x, b) - a), 0)) * escala);
  const r = p.rep || {};
  // con varios bloques de lado a lado, la cabecera de cada uno se ajusta con el suyo
  const copias = [0];
  for (let i = 0; i < Math.max(1, r.n || 1); i++) for (let j = 0; j < Math.max(1, r.n2 || 1); j++) {
    const d = i * (r.dx || 0) + j * (r.dx2 || 0);
    if (!copias.some((c) => Math.abs(c - d) < E)) copias.push(d);
  }
  const els: Elemento[] = [];
  for (const e of quedan) {
    if (!e.rep && (e.y < alto || e.y > abajo)) { els.push(e); continue; }
    const dx = e.rep ? 0 : copias.find((c) => punto(e) >= L + c - E && punto(e) <= R + c + E) ?? 0;
    const x0 = e.x - dx, x1 = x0 + (e.w || 0);
    const raya = esRayaVertical(e);
    if (raya ? tramos.some(([, b]) => Math.abs(b - x0) < E && b < R - E) : tramos.some(([a, b]) => x0 >= a - E && x1 <= b + E)) continue;
    const nx = mover(x0);
    els.push({ ...e, x: nx + dx, ...(e.w && !raya ? { w: mover(x1) - nx } : {}) });
  }
  return { ...p, els };
}

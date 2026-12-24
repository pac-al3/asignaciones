// 1.0.186 En el teléfono, Programa, Servicios y Hojitas son tres pestañas de la misma reunión: aquí se guarda cuál es
// (la semana y si es la de entre semana o la del fin de semana) y se pintan su fecha y sus pestañas para la cabecera.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { $$, el, esc } from "../comun/ui.js";
import { ir, refrescar, veo } from "../app.js";
import { navSemana } from "./reunion.js";
import { contarHuecos } from "./reunion-lateral.js";
import { faltanFinde } from "./finde.js";
import { hojitaHecha } from "./hojitas.js";

export type Cual = "entre" | "finde";
type Pagina = "reunion" | "finde" | "servicios" | "hojitas";

const estado: { mier: string; cual: Cual } = { mier: "", cual: "entre" };
export const fechaDe = (mier: string, cual: Cual): string => (cual === "finde" ? L.diaFinde(mier, Number(S.datos.cfg.dia_finde ?? 5))
  : L.diaReunion(mier, !!Sem.visita(mier), Number(S.datos.cfg.dia_reunion ?? 2)));
/** La próxima reunión de esa clase que aún no ha pasado. */
function proxima(cual: Cual) {
  const mier = Sem.miercolesDe(L.hoyIso());
  return fechaDe(mier, cual) >= L.hoyIso() ? mier : L.masDias(mier, 7);
}
export function reunionActual() {
  if (!estado.mier) estado.mier = proxima(estado.cual);
  return estado;
}
export function ponerReunion(mier: string, cual: Cual = estado.cual) { estado.mier = mier; estado.cual = cual; }
/** Al entrar en un apartado que solo es de una de las dos reuniones. */
export function entrarEn(cual: Cual) {
  if (estado.cual !== cual && !estado.mier) estado.mier = proxima(cual);
  estado.cual = cual;
  return reunionActual().mier;
}

// ---------------------------------------------------------------- lo que falta en una reunión
export function programaFalta(mier: string, cual: Cual): number | null {
  if (cual === "finde") return faltanFinde(mier).length;
  const s = Sem.semanaDe(mier);
  return s ? contarHuecos(s).vacios : null;      // null: aún no hay programa
}
export function serviciosFalta(mier: string, cual: Cual) {
  const sv = S.datos.servicios[mier] || {};
  let n = 0;
  for (const pu of L.PUESTOS_SEMANA) {
    if (pu === "atalaya" && (cual === "entre" || sv.sin_atalaya)) continue;
    const cuales = L.cualesPuesto(pu, S.datos.cfg) as string[];
    const ns = (cuales.includes("finde") && cual === "finde" ? sv.finde || {} : sv)[pu] || [];
    for (let j = 0; j < (L.cuantos(S.datos.cfg)[pu] ?? 1); j++) if (!(ns[j] || "").trim()) n++;
  }
  return n;
}
export function hojitasDe(mier: string) {
  const p = Sem.programaDe(mier);
  const l = p ? L.aAsignaciones(p, p.idioma || "es").filter((a) => a.fecha === mier) : [];
  return { total: l.length, faltan: l.filter((a) => !hojitaHecha(a)).length };
}

// ---------------------------------------------------------------- la cabecera
export function tituloReunion(mier: string, cual: Cual) {
  const id = idiomaActual(), f = fechaDe(mier, cual), d = L.partes(f);
  return [`${L.may((id === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)])} ${d.d}`,
    `${L.may(L.mesTxt(d.m, id))} · ${cual === "entre" ? t("Entre semana") : t("Fin de semana")}`] as [string, string];
}
/** La fecha de la reunión, para la cabecera: al tocarla salen las demás (las flechas las usa el deslizar). */
export function navReunion(anadir?: { texto: string; fn: () => void }) {
  const { mier, cual } = reunionActual(), id = idiomaActual(), base = Sem.miercolesDe(L.hoyIso());
  const semanas = [...Array(40).keys()].map((i) => L.masDias(base, 7 * (i - 13)));
  if (!semanas.includes(mier)) { semanas.push(mier); semanas.sort(); }
  const nav = navSemana(semanas.map((x) => {
    const f = fechaDe(x, cual), d = L.partes(f);
    return { valor: x, texto: `${L.may((id === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)]).slice(0, 3)} ${L.fechaCorta(f, id)}`, grupo: `${L.may(L.mesTxt(d.m, id))} ${d.a}` };
  }), mier, ...tituloReunion(mier, cual), (v) => { ponerReunion(v); refrescar(); }, anadir);
  nav.dataset.titulo = "1";
  return nav;
}
/** Programa · Servicios · Hojitas, con lo que falta en cada una. */
export function pestanasReunion(pagina: Pagina) {
  const { mier, cual } = reunionActual(), prog: Pagina = cual === "entre" ? "reunion" : "finde";
  const sin = Sem.sinReunion(mier, cual), pasada = fechaDe(mier, cual) < L.hoyIso();
  const l: [Pagina, string, number][] = [[prog, t("Programa"), programaFalta(mier, cual) || 0], ["servicios", t("Servicios"), serviciosFalta(mier, cual)]];
  if (cual === "entre") l.push(["hojitas", t("Hojitas"), hojitasDe(mier).faltan]);
  const ver = l.filter(([k]) => k === pagina || veo(k));
  const c = el(`<div class="pest-reunion ${ver.length < 2 ? "oculto" : ""}" data-cab role="group" aria-label="${esc(t("De esta reunión"))}">${ver.map(([k, tit, n]) => `<button type="button" data-p="${k}" class="${k === pagina ? "activa" : ""}" aria-pressed="${k === pagina}">${esc(tit)}${n && !sin && !pasada ? `<i aria-label="${esc(t("faltan {n}", { n }))}">${n}</i>` : ""}</button>`).join("")}</div>`);
  $$("button", c).forEach((b) => b.onclick = () => { if (b.dataset.p !== pagina) ir(b.dataset.p); });
  return c;
}

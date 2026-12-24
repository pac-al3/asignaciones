// 1.0.181 Lo que se ve sin poder cambiarlo: la reunión para todos (desde «Esta semana») y los apartados de otras tareas.
// Aquí no hay nada que guarde: son listas para leer.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "./semanas.js";
import { agenda } from "./modo-reunion.js";
import type { ParteReunion } from "./modo-reunion.js";
import { agendaFinde } from "./finde.js";
import { discursoFinde } from "../comun/finde.js";
import { tituloDe } from "../discursos/discursos-datos.js";
import * as B from "../servicios/servicios-base.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { dialogo, el, esc, esMovil, ico, $ } from "../comun/ui.js";
import { entrarEn, navReunion, pestanasReunion, reunionActual } from "./semana-movil.js";

type Cual = "entre" | "finde";
export type ApartadoVer = "reunion" | "servicios" | "discursos" | "eventos";
const fechaDe = (mier: string, cual: Cual) => (cual === "finde" ? L.diaFinde(mier, B.diaF())
  : L.diaReunion(mier, !!Sem.visita(mier), B.diaE()));
const diaLargo = (f: string) => `${L.may((idiomaActual() === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)])}, ${L.fechaCorta(f, idiomaActual())}`;
const nadie = () => `<span class="suave">${esc(t("Sin poner"))}</span>`;
const fila = (tit: string, quien: string, sub = "") => `<div class="ver-fila"><span>${esc(tit)}${sub ? `<small>${esc(sub)}</small>` : ""}</span><b>${quien ? esc(quien) : nadie()}</b></div>`;

/** Una reunión entera, parte a parte, con quién la hace. */
export function listaReunion(mier: string, cual: Cual): HTMLElement {
  const sin = Sem.sinReunion(mier, cual), s = cual === "entre" ? Sem.semanaDe(mier) : null;
  const c = el(`<div class="ver-lista"></div>`);
  if (sin) { c.innerHTML = `<p class="suave">${esc(sin)}. ${esc(t("No hay reunión."))}</p>`; return c; }
  if (cual === "entre" && !s) { c.innerHTML = `<p class="suave">${esc(t("Aún no está el programa de esta semana."))}</p>`; return c; }
  const partes: ParteReunion[] = cual === "entre" ? agenda(s) : agendaFinde(mier);
  const SECCION: Record<string, string> = { tes: t("Tesoros de la Biblia"), mae: t("Seamos mejores maestros"), vida: t("Nuestra vida cristiana") };
  let sec = "", h = fila(t("Presidente"), (cual === "entre" ? s?.presidente : partes[0]?.quien) || "");
  for (const p of partes) {
    if (p.id === "intro" || (cual === "finde" && p.id === "cancion1") || p.cancion || (p.nota && !p.quien)) continue;
    if (p.sec !== sec) { sec = p.sec; if (SECCION[sec]) h += `<h3>${esc(SECCION[sec])}</h3>`; }
    h += fila(p.tit, p.quien, p.auxTxt ? p.aux || "" : p.aux ? t("Sala auxiliar") + ": " + p.aux : "");
  }
  c.innerHTML = h;
  return c;
}
/** La reunión de esa semana en una ventana, para leerla. */
/** `irA`: solo a quien la lleva, para ir a su apartado, que es donde se cambia. */
export function verReunion(mier: string, cual: Cual, irA?: () => void) {
  dialogo({ pie: irA ? [{ texto: t("Ir a su apartado"), accion: (d: { cerrar: () => void }) => { d.cerrar(); irA(); } }] : [], titulo: cual === "entre" ? t("Reunión entre semana") : t("Reunión fin de semana"), clase: "ver-dialogo",
    cuerpo: el(`<div><p class="suave ver-dia">${esc(diaLargo(fechaDe(mier, cual)))}</p></div>`).appendChild(listaReunion(mier, cual)).parentElement as HTMLElement });
}

function listaServicios(mier: string, cuales: Cual[] = ["entre", "finde"]): HTMLElement {
  const c = el(`<div class="ver-lista"></div>`);
  for (const cual of cuales) {
    const sin = Sem.sinReunion(mier, cual);
    let h = `<h3>${esc(diaLargo(fechaDe(mier, cual)))}</h3>`;
    if (sin) h += `<p class="suave">${esc(sin)}</p>`;
    else for (const pu of L.ordenPuestos(B.cfg())) {
      if (pu === "atalaya" && (cual === "entre" || S.datos.servicios[mier]?.sin_atalaya)) continue;
      const ns = B.nombres(mier, pu === "oracion" || B.dividido(pu) ? cual : "semana", pu).map((n) => (n || "").trim());
      h += fila(B.PT(pu, true), ns.map((n, i) => (n && B.etiquetaHueco(pu, i) ? `${n} (${B.etiquetaHueco(pu, i)})` : n)).filter(Boolean).join(" · "));
    }
    c.insertAdjacentHTML("beforeend", h);
  }
  return c;
}
function listaDiscursos(hoy: string): HTMLElement {
  const c = el(`<div class="ver-lista"></div>`), D = S.datos.cfg.discursos;
  let h = "";
  for (let i = 0; i < 16; i++) {
    const mier = L.masDias(Sem.miercolesDe(hoy), 7 * i), f = fechaDe(mier, "finde"), sin = Sem.sinReunion(mier, "finde");
    if (f < hoy) continue;
    const d = discursoFinde(S.datos.cfg as Parameters<typeof discursoFinde>[0], mier);
    h += sin ? fila(diaLargo(f), sin) : fila(diaLargo(f), d?.o || "", d ? `${d.n}. ${tituloDe({ lista: D?.lista || [] }, d.n)}`.replace(/\. $/, "") : "");
  }
  c.innerHTML = h;
  return c;
}
function listaEventos(hoy: string): HTMLElement {
  const evs = [...Sem.eventos()].filter((e: { fecha: string }) => e.fecha >= L.masDias(hoy, -6)).sort((a: { fecha: string }, b: { fecha: string }) => a.fecha.localeCompare(b.fecha));
  return el(`<div class="ver-lista">${evs.length ? evs.map((e: { fecha: string }) => fila(diaLargo(e.fecha), Sem.nombreEvento(e))).join("") : `<p class="suave">${esc(t("No hay eventos apuntados."))}</p>`}</div>`);
}

let semana = "";
/** Un apartado de otra tarea: se lee, no se cambia. */
export function paginaVer(cont: HTMLElement, pag: ApartadoVer) {
  const hoy = L.hoyIso(), id = idiomaActual();
  const T = { reunion: [t("Reunión entre semana"), t("Lo prepara quien lleva la reunión.")], servicios: [t("Servicios"), t("Los prepara quien lleva los servicios.")],
    discursos: [t("Discursos"), t("Los prepara quien lleva los discursos.")], eventos: [t("Eventos"), t("Los apunta quien prepara la reunión.")] }[pag] as [string, string];
  cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(T[0])}</h1></div></div>`));
  cont.appendChild(el(`<p class="h-limite ver-aviso">${ico("ojo")}<span><b>${esc(t("Solo para verlo."))}</b> ${esc(T[1])}</span></p>`));
  const caja = el(`<section class="carta pad ver-carta"></section>`);
  cont.appendChild(caja);
  if (pag === "discursos") { caja.appendChild(listaDiscursos(hoy)); return; }
  if (pag === "eventos") { caja.appendChild(listaEventos(hoy)); return; }
  if (esMovil()) {
    // 1.0.186: en el teléfono, dentro de la reunión que se abrió en la agenda
    if (pag === "reunion") entrarEn("entre");
    const { mier, cual } = reunionActual();
    cont.append(navReunion(), pestanasReunion(pag));
    caja.appendChild(pag === "reunion" ? listaReunion(mier, "entre") : listaServicios(mier, [cual]));
    return;
  }
  const esta = Sem.miercolesDe(hoy), semanas = Array.from({ length: 14 }, (_, i) => L.masDias(esta, 7 * (i - 4)));
  if (!semanas.includes(semana)) semana = pag === "reunion" && fechaDe(esta, "entre") < hoy ? L.masDias(esta, 7) : esta;
  const pintar = () => {
    const i = semanas.indexOf(semana);
    caja.innerHTML = "";
    const n = el(`<div class="ver-nav"><button type="button" class="btn icono-solo" data-a="ant" aria-label="${esc(t("Semana anterior"))}" ${i ? "" : "disabled"}>${ico("izq")}</button>
      <b>${esc(L.rangoSemana(semana, id))}</b><button type="button" class="btn icono-solo" data-a="sig" aria-label="${esc(t("Semana siguiente"))}" ${i < semanas.length - 1 ? "" : "disabled"}>${ico("der")}</button></div>`);
    $("[data-a=ant]", n).onclick = () => { semana = semanas[i - 1]!; pintar(); };
    $("[data-a=sig]", n).onclick = () => { semana = semanas[i + 1]!; pintar(); };
    caja.append(n, pag === "reunion" ? listaReunion(semana, "entre") : listaServicios(semana));
  };
  pintar();
}

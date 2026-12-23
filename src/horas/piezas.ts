// 1.0.156 Piezas que comparten «Mis horas» y «Horas»: el mes con sus flechas, los contadores − + y las casillas grandes.
import * as L from "../comun/logica.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, toast } from "../comun/ui.js";
import * as H from "./horas-logica.js";

const idioma = () => (idiomaActual() === "va" ? "va" : "es");
/** «**algo**» en negrita (el texto va escapado). */
export const rico = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
export const nombreMes = (mes: string) => L.mesTxt(Number(mes.slice(5)), idioma());
export const tituloMes = (mes: string) => `${L.may(nombreMes(mes))} ${mes.slice(0, 4)}`;
export const nombreDia = (i: number) => L.may((idioma() === "va" ? L.DIAS_VA : L.DIAS)[i]);
export const diaLargo = (f: string) => `${nombreDia(L.diaSemana(f))} ${Number(f.slice(8))}`;
export const nombreServicio = (s: H.Servicio) => ({ pub: t("Publicador"), aux15: t("Auxiliar de 15 h"), aux30: t("Auxiliar de 30 h"), reg: t("Regular (50 h)") })[s];
export const h1 = (min: number) => `${H.enHoras(min)} h`;

export function navMes(mes: string, ir: (m: string) => void) {
  const n = el(`<div class="hr-nav"><button type="button" data-m="-1" aria-label="${esc(t("Mes anterior"))}">${ico("izq")}</button><b>${esc(tituloMes(mes))}</b>
    <button type="button" data-m="1" aria-label="${esc(t("Mes siguiente"))}">${ico("der")}</button></div>`);
  for (const b of $$("button", n)) b.onclick = () => ir(H.sumaMes(mes, Number(b.dataset.m)));
  return n;
}
/** Un número con − y +. */
export function contador(titulo: string, valor: number, max: number, alCambiar: (n: number) => void) {
  let v = valor;
  const c = el(`<div class="hr-cont"><span>${esc(titulo)}</span><div><button type="button" data-d="-1" aria-label="${esc(t("Menos"))}">−</button>
    <input type="number" min="0" max="${max}" value="${v}" inputmode="numeric" aria-label="${esc(titulo)}"><button type="button" data-d="1" aria-label="${esc(t("Más"))}">+</button></div></div>`);
  const i = $("input", c);
  const poner = (n: number, escribir = true) => { v = Math.max(0, Math.min(max, Math.round(n) || 0)); if (escribir) i.value = String(v); alCambiar(v); };
  for (const b of $$("button", c)) b.onclick = () => poner(v + Number(b.dataset.d));
  i.oninput = () => poner(Number(i.value), false);
  i.onblur = () => { i.value = String(v); };
  return c;
}
/** Casillas grandes para elegir una sola cosa. */
export function casillas<T extends string | number>(ops: Array<{ v: T; t: string; s?: string }>, actual: T, alElegir: (v: T) => void, clase = "") {
  const c = el(`<div class="hr-casillas ${clase}"></div>`);
  for (const o of ops) {
    const b = el(`<button type="button" data-v="${esc(o.v)}" aria-pressed="${o.v === actual}"><b>${esc(o.t)}</b>${o.s ? `<small>${esc(o.s)}</small>` : ""}</button>`);
    b.onclick = () => { for (const x of $$("button", c)) x.setAttribute("aria-pressed", String(x === b)); alElegir(o.v); };
    c.appendChild(b);
  }
  return c;
}
/** ¿Solo este mes, o de este mes en adelante? */
export const cuantoDura = (mes: string, solo: boolean, alElegir: (solo: boolean) => void) =>
  casillas([{ v: "si", t: t("Solo en {m}", { m: nombreMes(mes) }) }, { v: "no", t: t("Desde {m}, cada mes", { m: nombreMes(mes) }) }], solo ? "si" : "no", (v) => alElegir(v === "si"), "dos");
export const opcionesServicio = () => H.SERVICIOS.map((s) => ({ v: s, t: nombreServicio(s), s: ({ pub: t("Solo participó y cursos"), aux15: t("15 horas al mes"), aux30: t("30 horas al mes"), reg: t("600 horas al año") })[s] }));
export async function copiar(txt: string, aviso: string) {
  try { await navigator.clipboard.writeText(txt); toast(aviso); } catch { toast(t("No se ha podido copiar."), { error: true }); }
}

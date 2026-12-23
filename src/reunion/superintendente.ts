// 1.0.145 Coordinación › Superintendente: lo que pide el superintendente de circuito en su visita, listo para descargar.
// Para añadir otra cosa más adelante: una fila más en `filas`.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as T from "../territorios/terr.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, cargando, compartir, descargar, esTactil, toast } from "../comun/ui.js";
import { ir, refrescar, veo } from "../app.js";
import { asistencia, filasAnio, promedioAnio } from "./asistencia.js";

type Boton = { a: string; texto: string; icono: string; fn: () => unknown };
type Fila = { id: string; icono: string; color: string; titulo: string; texto: string; botones: Boton[] };
const estado: { anio: number | null } = { anio: null };
const cfg = () => S.datos.cfg;
const nombreAsistencia = (anio: number, ext: string) => `${t("Asistencia")} ${T.textoAnio(anio)}.${ext}`;
const entregar = (datos: any, nombre: string, tipo?: string) => (esTactil() ? compartir(datos, nombre, tipo) : descargar(datos, nombre, tipo));

/** Prepara un archivo con su aviso; si falla, lo dice. */
async function preparar(fn: () => Promise<unknown>) {
  const fin = cargando(t("Preparando el archivo…"));
  try { await fn(); }
  catch (e) { S.registrarError(e, "archivo para el superintendente"); toast(t("No se ha podido preparar el archivo."), { error: true }); }
  finally { fin(); }
}

/** La asistencia del año en celdas de texto: [mes, reuniones, total, promedio, reuniones, total, promedio]. */
export function celdasAsistencia(anio: number) {
  const filas = filasAnio(anio);
  const tres = (x: { reuniones: number; total: number; promedio: number }) => (x.reuniones ? [x.reuniones, x.total, x.promedio].map(String) : ["", "", ""]);
  return {
    filas: filas.map((f) => [`${L.mesTxt(f.m, idiomaActual())} ${f.a}`, ...tres(f.entre), ...tres(f.finde)]),
    media: [t("Promedio del año"), ...(["entre", "finde"] as const).map((c) => String(promedioAnio(filas, c) || ""))],
    meses: filas.filter((f) => f.entre.reuniones || f.finde.reuniones).length,
  };
}
async function asistenciaPdf(anio: number) {
  const { filas, media } = celdasAsistencia(anio);
  const PDF = await import("../comun/pdfs.js");
  const bytes = await PDF.generarAsistencia({
    titulo: t("Asistencia a las reuniones"),
    subtitulo: [cfg().congregacion, `${t("Año de servicio")} ${T.textoAnio(anio)}`].filter(Boolean).join(" · "),
    grupos: [t("Entre semana"), t("Fin de semana")], columnas: [t("Reuniones"), t("Total"), t("Promedio")], mes: t("Mes"), filas, media,
  });
  await entregar(bytes, nombreAsistencia(anio, "pdf"));
}
async function asistenciaExcel(anio: number) {
  const { filas, media } = celdasAsistencia(anio);
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const col = (g: string) => [t("Reuniones"), t("Total"), t("Promedio")].map((c) => `${g}: ${c}`);
  const lineas = [[t("Mes"), ...col(t("Entre semana")), ...col(t("Fin de semana"))], ...filas, [media[0], "", "", media[1], "", "", media[2]]];
  await entregar(new Blob(["\ufeff" + lineas.map((l) => l.map(q).join(";")).join("\r\n")], { type: "text/csv" }), nombreAsistencia(anio, "csv"), "text/csv");
}
async function s13Pdf(anio: number) {
  const { bytes, nombre } = await (await import("../territorios/territorios-s13.js")).pdfS13(anio);
  await entregar(bytes, nombre);
}

function anios() {
  const actual = T.anioServicio(L.hoyIso());
  const l = new Set([actual, actual - 1]);
  if (veo("territorios")) for (const r of S.datos.territorios.registros) if (r.asignado) l.add(T.anioServicio(r.asignado));
  for (const w of Object.keys(asistencia())) l.add(T.anioServicio(w));
  return [...l].sort((a, b) => b - a);
}

function filaS13(anio: number): Fila {
  const base = { id: "s13", icono: "mapa", color: "#6b4f2a", titulo: t("S-13 de territorios") };
  if (!veo("territorios")) return { ...base, texto: t("Lo descarga quien lleva los territorios."), botones: [] };
  const n = S.datos.territorios.lista.length;
  if (!n) return { ...base, texto: t("Aún no hay territorios apuntados."), botones: [{ a: "ir", texto: t("Ir a Territorios"), icono: "der", fn: () => ir("territorios") }] };
  const entregas = T.filasS13(S.datos.territorios, anio).reduce((x, f) => x + f.asigs.length, 0);
  return { ...base, texto: t("{t} territorios · entregas: {n}", { t: n, n: entregas }), botones: [
    { a: "pdf", texto: t("Descargar en PDF"), icono: "descargar", fn: () => preparar(() => s13Pdf(anio)) },
    { a: "word", texto: t("Word"), icono: "descargar", fn: () => preparar(async () => (await import("../territorios/territorios-s13.js")).descargarS13Word(anio)) }] };
}
function filaAsistencia(anio: number): Fila {
  const base = { id: "asistencia", icono: "grafica", color: "#0f766e", titulo: t("Asistencia a las reuniones") };
  const { meses, media } = celdasAsistencia(anio);
  if (!meses) return { ...base, texto: t("No hay asistencia apuntada en este año de servicio."), botones: [{ a: "ir", texto: t("Apuntar la asistencia"), icono: "der", fn: () => ir("coordinacion", "asistencia") }] };
  return { ...base, texto: t("{n} de 12 meses apuntados · promedio: {e} entre semana y {f} el fin de semana", { n: meses, e: media[1] || "—", f: media[2] || "—" }), botones: [
    { a: "pdf", texto: t("Descargar en PDF"), icono: "descargar", fn: () => preparar(() => asistenciaPdf(anio)) },
    { a: "excel", texto: t("Excel"), icono: "descargar", fn: () => preparar(() => asistenciaExcel(anio)) }] };
}

export function vistaSuperintendente(cont: HTMLElement) {
  const lista = anios();
  if (estado.anio === null || !lista.includes(estado.anio)) estado.anio = T.anioServicio(L.hoyIso());
  const anio = estado.anio, hoy = L.hoyIso();
  // la visita dura toda la semana: se sigue viendo hasta el domingo
  const visita = Sem.eventos().filter((e: any) => e.tipo === "visita" && L.masDias(Sem.miercolesDe(e.fecha), 4) >= hoy).sort((a: any, b: any) => (a.fecha < b.fecha ? -1 : 1))[0];
  const c = el(`<section class="carta pad coord-super"><div class="cs-cab"><div class="esp"><h2>${esc(t("Para el superintendente de circuito"))}</h2>
      <p class="suave">${esc(visita ? t("Próxima visita: {f}", { f: L.rangoSemana(Sem.miercolesDe(visita.fecha), idiomaActual()) }) : t("Lo que pide en su visita, listo para descargar."))}</p></div>
      <label class="campo"><span>${esc(t("Año de servicio"))}</span><select>${lista.map((a) => `<option value="${a}" ${a === anio ? "selected" : ""}>${T.textoAnio(a)}</option>`).join("")}</select></label></div></section>`);
  $("select", c).onchange = (e: Event) => { estado.anio = Number((e.target as HTMLSelectElement).value); refrescar(); };
  const filas: Fila[] = [filaS13(anio), filaAsistencia(anio)];
  for (const f of filas) {
    const fila = el(`<div class="cs-fila" data-f="${f.id}"><span class="ini-ico" style="--c:${f.color}">${ico(f.icono)}</span>
      <div class="esp"><b>${esc(f.titulo)}</b><span class="suave peq">${esc(f.texto)}</span></div><div class="cs-bots"></div></div>`);
    for (const b of f.botones) {
      const x = el(`<button class="btn" data-a="${b.a}">${ico(b.icono)}<span>${esc(b.texto)}</span></button>`);
      x.onclick = b.fn;
      $(".cs-bots", fila).appendChild(x);
    }
    c.appendChild(fila);
  }
  cont.appendChild(c);
}

// Buscar una congregación por país, población, idioma y nombre (al crear la propia y al añadir otras en Discursos).
// Busca en la lista de Atril (solo las que han querido salir en ella) y en las que ya tenga guardadas quien lo llama.
// La lista de jw.org no se lee: sus condiciones no lo permiten.
import { t, idiomaActual } from "../idiomas/i18n.js";
import * as S from "../datos/store.js";
import { $, dialogo, el, esc, type Dialogo } from "./ui.js";
import { buscarEnDirectorio } from "../datos/nube.js";

// JW Hub (de jw.org), para mirar allí el nombre o el número: solo un enlace, Atril no lee sus datos
export const HUB_JW = "https://hub.jw.org/meetings/es?q=%7B%22meetingType%22:%22meetings%22,%22location%22:%22%22%7D";

/** `pais` son dos letras («ES»); `idioma`, «es», «va» u otro texto. */
export type Congregacion = { nombre: string; pais: string; lugar: string; idioma: string };

const PAISES = ("AD AE AF AG AI AL AM AO AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ " +
  "DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NU NZ " +
  "OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ " +
  "UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW").split(" ");
/** El nombre de un país en el idioma de la app. */
export function nombrePais(codigo: string): string {
  try { return new Intl.DisplayNames([idiomaActual() === "va" ? "ca" : "es"], { type: "region" }).of(codigo) || codigo; } catch { return codigo; }
}
/** Las opciones de un <select> de países, por orden alfabético. */
export function opcionesPais(elegido: string = "ES"): string {
  return PAISES.map((c) => [c, nombrePais(c)] as const).sort((a, b) => a[1].localeCompare(b[1], "es"))
    .map(([c, n]) => `<option value="${c}" ${c === elegido ? "selected" : ""}>${esc(n)}</option>`).join("");
}
export const nombreIdioma = (i: string) => (i === "es" ? t("Castellano") : i === "va" ? t("Valenciano") : i);
/** El idioma de mi congregación: el que se puso al crearla o, si no se puso, el de la app. */
export const idiomaCongregacion = (): string => S.datos.cfg.idioma_cong || S.datos.cfg.idioma || "es";

const plano = (x: string) => String(x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export type Busqueda = { texto?: string; pais?: string; idioma?: string };
/** Las de una lista que encajan: el texto, en el nombre o en la población. */
export function filtrar<T extends Congregacion>(lista: T[], { texto = "", pais = "", idioma = "" }: Busqueda): T[] {
  const q = plano(texto);
  return lista.filter((c) => (!pais || !c.pais || c.pais === pais) && (!idioma || !c.idioma || c.idioma === idioma) && (!q || plano(c.nombre).includes(q) || plano(c.lugar).includes(q)));
}
/** Junta dos listas sin repetir la misma congregación (mismo nombre y población). */
export function juntar(a: Congregacion[], b: Congregacion[]): Congregacion[] {
  const vistas = new Set<string>();
  return [...a, ...b].filter((c) => { const k = plano(c.nombre) + "|" + plano(c.lugar); return !vistas.has(k) && !!vistas.add(k); });
}
/** Busca en la lista de Atril y en `propias`. Sin conexión, solo en `propias`. */
export async function buscarCongregaciones(b: Busqueda, propias: Congregacion[] = []): Promise<Congregacion[]> {
  return juntar(filtrar(propias, b), await buscarEnDirectorio(b)).sort((x, y) => x.nombre.localeCompare(y.nombre, "es"));
}
const linea = (c: Congregacion) => [c.lugar, c.pais && nombrePais(c.pais), c.idioma && nombreIdioma(c.idioma)].filter(Boolean).join(" · ");

// ---------------------------------------------------------------- pegar lo que da «Compartir» en la búsqueda de reuniones de jw.org
const DIAS = "lunes|martes|miercoles|jueves|viernes|sabado|domingo|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const NO_NOMBRE = new RegExp(`https?:|www\\.|@|\\d{1,2}[:.]\\d{2}|^\\+?[\\d\\s()-]{6,}$|^(${DIAS})\\b|reunion|meeting|jw\\.org|testigos|testimonis|witnesses|salon del reino|sala del regne|kingdom hall`);
const IDIOMAS: Record<string, string> = { espanol: "es", castellano: "es", castella: "es", spanish: "es", espanyol: "es", valenciano: "va", valencia: "va", valencian: "va" };
/** Lee el texto pegado, sin salir del dispositivo ni abrir el enlace. Devuelve null si no trae ningún nombre (p. ej., solo el enlace). */
export function leerCompartido(texto: string): Pick<Congregacion, "nombre" | "lugar" | "idioma"> | null {
  const lineas = String(texto || "").split(/\r?\n/).map((l) => l.replace(/https?:\/\/\S+/g, "").replace(/[*_\u200e\u200f]/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  let nombre = "", lugar = "", idioma = "";
  for (const bruta of lineas) {
    const l = bruta.replace(/^(congregaci[oó]n?|congregation)\s*:?\s+/i, "").replace(/^(idioma|llengua|language)\s*:\s*/i, "");
    const suelta = IDIOMAS[plano(l)];
    // «València» sola puede ser el idioma o el nombre: es el idioma si el nombre ya ha salido
    if (suelta && (nombre || plano(l) !== "valencia")) { idioma ||= suelta; continue; }
    const cp = l.match(/\b\d{5}\s+([\p{L}][\p{L}'’\s-]*)/u);
    if (cp) { lugar ||= cp[1]!.trim(); if (nombre || /,|\d.*\d{5}/.test(l)) continue; }
    if (!nombre && !NO_NOMBRE.test(plano(l))) {
      const m = l.match(/^(.*\S)\s*[(|·–-]\s*([\p{L}]+)\)?$/u), i = m && plano(m[2]!) !== "valencia" ? IDIOMAS[plano(m[2]!)] : m && /[()|·]/.test(l) ? IDIOMAS[plano(m[2]!)] : undefined;
      nombre = (i ? m![1]! : l).trim(); if (i) idioma ||= i;
    }
  }
  if (!nombre) return null;
  return { nombre, lugar: lugar || nombre.split(/\s+[-–]\s+/)[0]!, idioma };
}
/** Botón que abre la búsqueda de jw.org y casilla para pegar lo que da «Compartir». */
export function casillaCompartir(alLeer: (c: Pick<Congregacion, "nombre" | "lugar" | "idioma">) => void): HTMLElement {
  const z = el(`<div class="bc-pegar"><a class="btn" href="${HUB_JW}" target="_blank" rel="noopener">${esc(t("Buscar en jw.org"))}</a>
    <label class="campo"><span>${esc(t("Allí toca «Compartir», copia el texto y pégalo aquí"))}</span><textarea data-b="pegar" rows="2"></textarea></label>
    <p class="suave peq" role="status"></p></div>`);
  const caja = $("[data-b=pegar]", z) as HTMLTextAreaElement, aviso = $("[role=status]", z);
  caja.addEventListener("input", () => {
    const c = leerCompartido(caja.value);
    aviso.textContent = !caja.value.trim() ? "" : c ? t("Leído: {c}. Revísalo antes de seguir.", { c: c.nombre }) : t("Ahí no sale el nombre. Copia el texto entero, no solo el enlace, o escríbela a mano.");
    if (c) alLeer(c);
  });
  return z;
}

/** Pinta en `caja` lo que va saliendo. Devuelve `mirar(búsqueda)`: espera a que se deje de escribir y no enseña respuestas viejas. */
export function resultados(caja: HTMLElement, { propias = [], alElegir, titulo = "", vacio = "" }: { propias?: Congregacion[]; alElegir: (c: Congregacion) => void; titulo?: string; vacio?: string }) {
  let turno = 0, reloj = 0;
  return (b: Busqueda | null) => {
    const mio = ++turno;
    clearTimeout(reloj);
    if (!b) { caja.innerHTML = ""; return; }
    reloj = window.setTimeout(async () => {
      const lista = await buscarCongregaciones(b, propias);
      if (mio !== turno || !caja.isConnected) return;
      caja.innerHTML = lista.length ? (titulo ? `<p class="suave peq">${esc(titulo)}</p>` : "") : vacio ? `<p class="suave peq">${esc(vacio)}</p>` : "";
      for (const c of lista) {
        const fila = el(`<button type="button" class="bc-op"><b>${esc(c.nombre)}</b><span class="suave">${esc(linea(c))}</span></button>`);
        fila.onclick = () => alElegir(c);
        caja.appendChild(fila);
      }
    }, 300);
  };
}

/** Ventana para elegir una congregación o escribirla a mano si no sale. Devuelve null si se cierra sin elegir. */
export function elegirCongregacion({ titulo = t("Añadir una congregación"), idioma = idiomaCongregacion(), propias = [] }: { titulo?: string; idioma?: string; propias?: Congregacion[] } = {}): Promise<Congregacion | null> {
  return new Promise((listo) => {
    const suyo = idioma === "va" ? "va" : "es";
    const cuerpo = el(`<div class="bc">
      <div class="bc-dos"><label class="campo"><span>${esc(t("País"))}</span><select data-b="pais">${opcionesPais(S.datos.cfg.pais_cong || "ES")}</select></label>
        <label class="campo"><span>${esc(t("Idioma"))}</span><select data-b="idioma">
          <option value="es">${esc(t("Castellano"))}</option><option value="va">${esc(t("Valenciano"))}</option><option value="">${esc(t("Todos"))}</option></select></label></div>
      <label class="campo"><span>${esc(t("Nombre o población"))}</span><input data-b="texto" type="search" autocomplete="off"></label>
      <div class="bc-lista" aria-live="polite"></div>
      <div class="bc-mano oculto">
        <label class="campo"><span>${esc(t("Nombre de la congregación"))}</span><input data-b="nombre" type="text" autocomplete="off"></label>
        <label class="campo"><span>${esc(t("Población"))}</span><input data-b="lugar" type="text" autocomplete="off"></label>
        <p class="error-acceso oculto" role="alert">${esc(t("Escribe el nombre de la congregación."))}</p>
      </div></div>`);
    const campo = (k: string) => $(`[data-b=${k}]`, cuerpo) as HTMLInputElement | HTMLSelectElement;
    campo("idioma").value = suyo;
    const mano = $(".bc-mano", cuerpo);
    const d: Dialogo = dialogo({ titulo, cuerpo, alCerrar: (v) => listo((v as Congregacion) || null), pie: [
      { texto: t("Cancelar"), valor: null },
      { texto: t("Escribirla a mano"), clase: "acento", accion: (x: Dialogo) => {
        const nombre = campo("nombre").value.trim();
        if (mano.classList.contains("oculto")) {
          aMano(campo("texto").value.trim());
          campo("nombre").focus();
          return;
        }
        if (!nombre) return $(".error-acceso", mano).classList.remove("oculto");
        x.cerrar({ nombre, pais: campo("pais").value, lugar: campo("lugar").value.trim(), idioma: campo("idioma").value || suyo });
      } }] });
    function aMano(nombre: string, lugar: string = "") {
      mano.classList.remove("oculto");
      $(".btn.acento", d.pie).textContent = t("Añadir");
      campo("nombre").value = nombre; campo("lugar").value = lugar;
    }
    mano.before(casillaCompartir((c) => {
      aMano(c.nombre, c.lugar);
      if (c.idioma) campo("idioma").value = c.idioma;
    }));
    const mirar = resultados($(".bc-lista", cuerpo), { propias, alElegir: (c) => d.cerrar(c), vacio: t("No sale ninguna. Puedes escribirla a mano.") });
    const buscar = () => mirar({ texto: campo("texto").value, pais: campo("pais").value, idioma: campo("idioma").value });
    for (const k of ["pais", "idioma", "texto"]) campo(k).addEventListener("input", buscar);
    buscar();
  });
}

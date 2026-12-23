// 1.0.142 De qué trata cada parte de la Guía: al leer el PDF se guarda su texto por párrafos (part.info) y al enseñarlo se
// sacan aparte dónde se hace, la lección y los vídeos.
import { may } from "./texto-fechas.js";

/** Los pronombres que en valenciano van detrás de un guion: «compartir-la» no es una palabra partida. */
const CLITICO = /^(?:me|te|se|nos|vos|lo|la|los|les|li|ne|hi|ho|en|us|els|el|m|t|l|n)(?!\p{L})/u;
const LECCION = /\(?\s*(\b(?:lmd|th)\s+(?:lecci[oó]n|lliç[oó]|ap[eé]ndice|ap[eè]ndix)[^()]*?)\s*(?:\)\.?|\.?$)/iu;
const MAXIMO = 3000;

/** Junta los renglones del PDF en párrafos: quita guiones de final de renglón, rayas y números de página. */
export function parrafosDeRenglones(renglones: string[], valenciano = false): string {
  const res: string[] = [];
  for (const bruto of renglones) {
    const l = bruto.replace(/_{3,}|\p{Cc}/gu, " ").replace(/˚/g, valenciano ? "¶" : "párr.").replace(/\s+/g, " ").trim();
    if (!l || /^\d{1,3}$/.test(l)) continue;
    const previa = res.at(-1);
    const punto = /^[˙•▪·]/.test(l);
    if (previa === undefined || punto || ((valenciano ? /[.?!:…)]["”»’)\]]*$/ : /[.?!:…]["”»’)\]]*$/).test(previa) && /^[¿¡“«"([]*\p{Lu}/u.test(l))) { res.push(punto ? `• ${l.slice(1).trim()}` : l); continue; }
    const partida = /\p{L}-$/u.test(previa) && (/^\p{Ll}/u.test(l) || /\p{Lu}{2}-$/u.test(previa) && /^\p{Lu}{2}/u.test(l)) && !(valenciano && CLITICO.test(l));
    res[res.length - 1] = partida ? previa.slice(0, -1) + l : /\p{L}-$/u.test(previa) ? previa + l : `${previa} ${l}`;
  }
  return res.join("\n").trim().slice(0, MAXIMO);
}
/** En las partes de estudiante lo último es la lección; lo que venga detrás es el pie de una foto. */
export function hastaLaLeccion(info: string) {
  const m = info.match(new RegExp(LECCION.source.replace("|\\.?$)", ")"), "iu"));
  return m ? info.slice(0, (m.index ?? 0) + m[0].length) : info;
}

/** «Lectura de la Biblia: Eze 8:7-18» → el título y, aparte, el texto que se lee. */
export function partirLectura(titulo: string): { titulo: string; texto: string } {
  const m = String(titulo || "").match(/^(\s*(?:\d+\.\s*)?(?:Lectura de la B[ií]blia))\s*[:.]\s*(\S.*)$/iu);
  return m ? { titulo: m[1].trim(), texto: m[2].trim() } : { titulo: String(titulo || ""), texto: "" };
}

export interface InfoParte { chips: { tipo: "lugar" | "leccion" | "video"; texto: string }[]; parrafos: { texto: string; punto: boolean }[] }

/** Lo que se enseña de una parte; null si la Guía no dice nada más que el título. */
export function infoDeParte(parte: { titulo?: string; info?: string; tema?: string; material?: string }): InfoParte | null {
  let txt = parte.info || parte.material || "";
  if (!txt && parte.tema) {
    // meses añadidos antes de la 1.0.142: solo está el principio
    txt = hastaLaLeccion(parrafosDeRenglones([parte.tema.split(/_{3,}/)[0].replace(/(\p{L})- (?=\p{Ll})/gu, "$1")]));
    if (parte.tema.length >= 400 && txt.length > 300) txt += "…";
  }
  if (!txt.trim()) return null;
  const lugar: InfoParte["chips"] = [], leccion: InfoParte["chips"] = [];
  const analisis = txt.match(/^\s*((?:An[aá]lisis con el auditorio|An[aà]lisi amb l[’']auditori|Escenificaci[oó]n?|Discurso?)(?:[^.(\n]{0,60}(?:\([^)]{0,40}\))?))\.\s*/iu);
  if (analisis) { lugar.push({ tipo: "lugar", texto: analisis[1] }); txt = txt.slice(analisis[0].length); }
  const sitio = txt.match(/^\s*(\p{Lu}[\p{Lu} ’']{5,40})\.\s*/u);
  if (sitio) { lugar.push({ tipo: "lugar", texto: may(sitio[1].toLowerCase()) }); txt = txt.slice(sitio[0].length); }
  const l = txt.match(LECCION);
  if (l) {
    leccion.push({ tipo: "leccion", texto: l[1].replace(/\s+/g, " ").trim() });
    txt = (txt.slice(0, l.index).trimEnd() + " " + txt.slice((l.index ?? 0) + l[0].length)).trim();
    if (/[\p{L}\d)]$/u.test(txt)) txt += ".";
  }
  const videos: InfoParte["chips"] = [];
  for (const m of txt.matchAll(/V[IÍ]DEO\s+([^.\]\n]{3,110}?)(?=[.\]\n]|,?\s+(?:pregunta|y habl)|\s*\((?:fragment|\d)|[?!]\s|$)([?!]?)/gu)) videos.push({ tipo: "video", texto: (m[1] + m[2]).trim() });
  const parrafos = txt.split("\n").map((x) => x.trim()).filter(Boolean)
    .map((x) => ({ texto: x.replace(/^•\s*/, ""), punto: x.startsWith("•") }))
    .filter((x) => !parte.titulo?.includes(x.texto.replace(/\.$/, "")));      // la lectura ya está en el título
  const chips = [...lugar, ...leccion, ...videos];
  return chips.length || parrafos.length ? { chips, parrafos } : null;
}

// Las congregaciones de la búsqueda de reuniones de JW Hub, guardada en PDF por quien usa Atril (Imprimir › Guardar como PDF).
// Atril no entra en JW Hub: solo lee el PDF que se le da, dentro del dispositivo. Los teléfonos no se guardan.
import type { CongDisc } from "./discursos-datos.js";

export type CongHub = Omit<CongDisc, "id">;
const plano = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const HORARIO = new RegExp("^(lunes|martes|miercoles|jueves|viernes|sabado|domingo|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|" +
  "monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b.*\\d{1,2}[:.]\\d{2}");
const RUIDO = /^https?:|:: jw hub|^\d+\/\d+$/;                                     // lo que pone el navegador al imprimir, arriba y abajo
const FIN = /^(telefono?|telephone|phone|tel)\b|^[\d.,]+\s*(km|m|mi)\b/;             // detrás de la dirección: teléfono y distancia
const IDIOMAS: Record<string, string> = { espanol: "es", castellano: "es", espanyol: "es", castella: "es", spanish: "es", valenciano: "va", valencia: "va", valencian: "va" };
/** «Torre, La» → «La Torre»; «Alcúdia, L'» → «L'Alcúdia». */
const ordenar = (n: string) => n.replace(/([^-–]+?),\s*(El|La|Los|Las|Els|Les|L['’])$/u, (_, x, art) => (/^\s/.test(x) ? " " : "") + art + (/['’]$/.test(art) ? "" : " ") + x.trim());

/** Las congregaciones que hay en el texto del PDF, sin repetir. */
export function congregacionesDeHub(texto: string): CongHub[] {
  const ls = texto.split(/[\n\f]/).map((l) => l.replace(/[ \u00a0]+/g, " ").trim()).filter((l) => l && !RUIDO.test(plano(l)));
  const empieza = (i: number) => i + 1 < ls.length && !HORARIO.test(plano(ls[i]!)) && HORARIO.test(plano(ls[i + 1]!));
  // «Nombre Idioma» va en la misma línea; si no es un idioma conocido, lo es la palabra en la que acaban todas
  const ultima = (l: string) => l.split(/\s+/).pop()!, finales = ls.filter((_, i) => empieza(i)).map(ultima);
  const comun = finales.length > 2 && finales.every((x) => x === finales[0]) ? finales[0]! : "";
  const r: CongHub[] = [], vistas = new Set<string>();
  for (let i = 0; i < ls.length; i++) {
    if (!empieza(i)) continue;
    const cab = ls[i]!.replace(/\t/g, " "), u = ultima(cab), conIdioma = cab !== u && (u === comun || !!IDIOMAS[plano(u)]);
    const idioma = conIdioma ? u : "", nombre = ordenar(conIdioma ? cab.slice(0, -u.length).trim() : cab);
    const horas: string[] = [], calle: string[] = [];
    let cp = "", lugar = "", j = i + 1;
    for (; j < ls.length && HORARIO.test(plano(ls[j]!)); j++) horas.push(ls[j]!.replace(/\t/g, " "));
    for (; j < ls.length && !empieza(j) && !FIN.test(plano(ls[j]!)); j++) {
      const l = ls[j]!.replace(/\t/g, " "), m = l.match(/^(\d{5})\s+(.+)$/);
      if (m) { cp = m[1]!; lugar = ordenar(m[2]!); } else if (!cp) calle.push(l);           // detrás del código postal va la provincia
    }
    const k = plano(nombre);
    if (!nombre || vistas.has(k)) continue;
    vistas.add(k);
    r.push({ nombre, idioma: IDIOMAS[plano(idioma)] || idioma, lugar, pais: cp ? "ES" : "", dir: calle.join(" "), cp, horario: horas.join(" · ") });
  }
  return r;
}
/** La calle y el número, sin el bajo, la puerta ni las aclaraciones: así la encuentran los mapas. */
export function calleDe(dir: string) {
  const l = dir.replace(/\s*\([^)]*\)/g, "").trim(), m = l.match(/^(.*?),\s*(\d+\s?[A-Za-z]?)(?=$|[\s,])/);
  return m ? `${m[1]} ${m[2]}` : l;
}

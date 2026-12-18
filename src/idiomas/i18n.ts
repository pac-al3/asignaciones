// Idioma de la interfaz: castellano (tal cual en el código) o valenciano (diccionario).
import { VA } from "./va.js";

let idioma = "es";
export function ponerIdioma(i: any) {
  idioma = i === "va" ? "va" : "es";
  document.documentElement.lang = idioma === "va" ? "ca-valencia" : "es";
}
export const idiomaActual = () => idioma;
/** t("Texto") o t("Hola, {n}", {n: "Ana"}). */
export function t(texto: any, vars: any = null) {
  let r = idioma === "va" ? ((VA as Record<string, any>)[texto] ?? texto) : texto;
  if (vars) for (const [k, v] of Object.entries(vars)) r = r.split(`{${k}}`).join(v);
  return r;
}

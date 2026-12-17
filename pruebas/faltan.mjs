// @ts-check
// Busca textos de la app que no tienen traducción al valenciano (js/va.js). Uso: node pruebas/faltan.mjs
// Sale con error si falta alguno, y los lista para añadirlos a js/va.js.
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { VA } = await import(pathToFileURL(path.join(RAIZ, "js/va.js")).href);
const falt = new Set();
const lee = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8");
for (const f of fs.readdirSync(path.join(RAIZ, "js")).filter((x) => x.endsWith(".js") && !["va.js", "config.js", "logica.js", "ejemplo.js", "pdfs.js"].includes(x))) {
  const s = lee("js/" + f);
  for (const m of s.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) { const k = JSON.parse('"' + m[1] + '"'); if (!(k in VA)) falt.add(k); }
  for (const m of s.matchAll(/:\s*"((?:Choca|Dos cosas|Repite|Seguido|Su ficha))"/g)) if (!(m[1] in VA)) falt.add(m[1]);
}
// títulos y textos del tutorial y de los perfiles
for (const f of ["js/tutorial.js", "js/app.js"]) for (const m of lee(f).matchAll(/(?:titulo|texto): "((?:[^"\\]|\\.)*)"/g)) {
  const k = JSON.parse('"' + m[1] + '"'); if (!(k in VA)) falt.add(k);
}
if (falt.size) { console.log("Faltan en js/va.js:\n" + JSON.stringify([...falt], null, 1)); process.exit(1); }
console.log("Todo traducido.");

// @ts-check
// Busca textos de la app que no tienen traducción al valenciano. Uso: node pruebas/faltan.mjs
// Sale con error si falta alguno, y los lista para añadirlos a src/idiomas/va.ts.
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { VA } = await import(pathToFileURL(path.join(RAIZ, "js/va.js")).href);
const falt = new Set();
const lee = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8");
function archivosJs(carpeta) {
  return fs.readdirSync(path.join(RAIZ, carpeta), { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(carpeta, entrada.name);
    if (entrada.isDirectory()) return archivosJs(ruta);
    return entrada.isFile() && entrada.name.endsWith(".js") ? [ruta] : [];
  });
}
for (const f of archivosJs("js").filter((x) => !["va.js", "config.js", "logica.js", "ejemplo.js", "pdfs.js"].includes(path.basename(x)))) {
  const s = lee(f);
  for (const m of s.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) { const k = JSON.parse('"' + m[1] + '"'); if (!(k in VA)) falt.add(k); }
  for (const m of s.matchAll(/:\s*"((?:Choca|Dos cosas|Repite|Seguido|Su ficha))"/g)) if (!(m[1] in VA)) falt.add(m[1]);
}
// títulos y textos del tutorial y de los perfiles
for (const f of ["js/aplicacion/tutorial.js", "js/app.js"]) for (const m of lee(f).matchAll(/(?:titulo|texto): "((?:[^"\\]|\\.)*)"/g)) {
  const k = JSON.parse('"' + m[1] + '"'); if (!(k in VA)) falt.add(k);
}
if (falt.size) { console.log("Faltan en src/idiomas/va.ts:\n" + JSON.stringify([...falt], null, 1)); process.exit(1); }
console.log("Todo traducido.");

// Hace descubribles en Codex las skills que mantiene el proyecto para Claude.
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origen = path.join(raiz, ".claude", "skills");
const destino = path.join(raiz, ".agents", "skills");
for (const entrada of await readdir(origen, { withFileTypes: true })) {
  if (!entrada.isDirectory()) continue;
  const original = path.join(origen, entrada.name, "SKILL.md");
  const texto = await readFile(original, "utf8");
  const partes = texto.split("---", 3);
  const campos = (partes[1] || "").trim().split(/\r?\n/);
  const nombre = campos.find((linea) => linea.startsWith("name: "));
  const descripcion = campos.find((linea) => linea.startsWith("description: "));
  if (partes.length !== 3 || !nombre || !descripcion || nombre.slice(6).trim() !== entrada.name)
    throw new Error(`Nombre o descripción no válidos en ${original}`);
  const carpeta = path.join(destino, entrada.name);
  await mkdir(carpeta, { recursive: true });
  await writeFile(path.join(carpeta, "SKILL.md"),
    `---\n${nombre}\n${descripcion}\n---\n\n` +
    `Lee y sigue la skill original en [SKILL.md](../../../.claude/skills/${entrada.name}/SKILL.md). ` +
    "Resuelve los archivos que esta mencione desde su carpeta original. " +
    "Aplica las instrucciones del usuario y las instrucciones de mayor prioridad.\n", "utf8");
}

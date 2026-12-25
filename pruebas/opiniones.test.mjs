// @ts-check
// La función que manda las opiniones por correo (nube/opiniones.ts), con Deno y el correo de imitación.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const ATRIL = "https://mi-atril.github.io";
/** Carga la función con sus secretos y apunta lo que mandaría por correo. */
async function cargar(/** @type {Record<string, string>} */ secretos, estado = 200) {
  const codigo = ts.transpileModule(readFileSync(new URL("../nube/opiniones.ts", import.meta.url), "utf8"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  /** @type {any} */ let atender;
  /** @type {any[]} */ const correos = [];
  const deno = { env: { get: (/** @type {string} */ k) => secretos[k] }, serve: (/** @type {any} */ f) => { atender = f; } };
  const buscar = async (/** @type {string} */ url, /** @type {any} */ op) => { correos.push({ url, ...JSON.parse(op.body) }); return new Response("{}", { status: estado }); };
  new Function("Deno", "fetch", "console", codigo)(deno, buscar, { error() {} });
  const mandar = (/** @type {any} */ cuerpo, origen = ATRIL, ip = "1.1.1.1") => atender(new Request("https://x/opiniones",
    { method: "POST", headers: { Origin: origen, "x-forwarded-for": ip }, body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) }));
  return { atender, mandar, correos };
}
const SECRETOS = { OPINIONES_CORREO: "buzon@ejemplo.es", RESEND_LLAVE: "llave-de-prueba" };
const idea = { tipo: "idea", version: "1.0.168", texto: "Una idea", contacto: "ana@ejemplo.es" };

test("opiniones: manda el correo solo al buzón guardado", async () => {
  const f = await cargar(SECRETOS);
  assert.equal((await f.mandar({ ...idea, to: "otro@ejemplo.es" })).status, 200);
  assert.deepEqual(f.correos[0].to, ["buzon@ejemplo.es"]);
  assert.equal(f.correos[0].reply_to, "ana@ejemplo.es");
  assert.match(f.correos[0].subject, /1\.0\.168: una sugerencia/);
});
test("opiniones: el correo lleva el estilo de Atril y lo escrito sale solo como texto", async () => {
  const f = await cargar(SECRETOS);
  await f.mandar({ tipo: "error", version: "<b>1", contacto: '"><a href="https://malo.example">x</a>',
    texto: '<img src="https://malo.example/x.png"><script>1</script>\n\n--- Detalles ---\nIdioma: <i>es' });
  const html = f.correos[0].html;
  assert.match(html, /mi-atril\.github\.io\/iconos\/icono-192\.png/);
  assert.match(html, /Un error/);
  assert.match(html, /Detalles técnicos/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script|<a |<b>|<i>|src="https:\/\/malo|--- Detalles/);
  assert.equal(html.match(/<img/g).length, 1);
  assert.match(f.correos[0].text, /Para responder/);
  await f.mandar(idea);
  assert.match(f.correos[1].html, /Una sugerencia/);
  assert.match(f.correos[1].html, /Pulsa «Responder»/);
  assert.doesNotMatch(f.correos[1].html, /Detalles técnicos/);
});
test("opiniones: el contacto no puede colar otras direcciones ni líneas", async () => {
  const f = await cargar(SECRETOS);
  await f.mandar({ ...idea, contacto: "a@b.es, c@d.es", version: "1\r\nBcc: x@y.es" });
  assert.equal(f.correos[0].reply_to, undefined);
  assert.doesNotMatch(f.correos[0].subject, /[\r\n]/);
});
test("opiniones: rechaza otras webs, lo vacío, lo enorme y lo que no se entiende", async () => {
  const f = await cargar(SECRETOS);
  assert.equal((await f.mandar(idea, "https://otra.example")).status, 403);
  assert.equal((await f.mandar({ ...idea, texto: "  " })).status, 400);
  assert.equal((await f.mandar({ ...idea, texto: "a".repeat(20000) })).status, 413);
  assert.equal((await f.mandar("no es json")).status, 400);
  assert.equal(f.correos.length, 0);
});
test("opiniones: tope por persona y entre todos", async () => {
  const f = await cargar(SECRETOS);
  for (let i = 0; i < 5; i++) assert.equal((await f.mandar(idea)).status, 200);
  assert.equal((await f.mandar(idea)).status, 429);
  for (let i = 0; i < 25; i++) assert.equal((await f.mandar(idea, ATRIL, `2.2.2.${i}`)).status, 200);
  assert.equal((await f.mandar(idea, ATRIL, "3.3.3.3")).status, 429);
});
test("opiniones: si falta un secreto o falla el correo, no dice que se ha enviado", async () => {
  assert.equal((await (await cargar({})).mandar(idea)).status, 503);
  assert.equal((await (await cargar(SECRETOS, 500)).mandar(idea)).status, 502);
  const r = await (await cargar(SECRETOS)).atender(new Request("https://x/opiniones"));
  assert.doesNotMatch(await r.text(), /ejemplo\.es|llave-de/);
});
test("opiniones: ni teléfono ni correo a la vista en lo que se publica", () => {
  for (const f of ["src/config.ts", "js/config.js", "src/app.ts", "js/app.js", "nube/opiniones.ts"]) {
    // 1.0.195: el único correo público es el de contacto de Atril, que dio el dueño para esto
    const s = readFileSync(new URL("../" + f, import.meta.url), "utf8").replaceAll("\"atril.app.oficial@gmail.com\"", "");
    assert.doesNotMatch(s, /(?<!\d)(34)?[67]\d{8}(?!\d)/, f);
    assert.doesNotMatch(s, /mailto:|wa\.me\/\$\{|[\w.]+@(gmail|hotmail|outlook|yahoo|icloud)\./i, f);
  }
});

// @ts-check
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import sirv from "sirv";

const raiz = fileURLToPath(new URL("../", import.meta.url));
const probarPwa = process.argv.includes("--pwa");
const host = "127.0.0.1";
const puerto = probarPwa ? 5174 : 5173;
const servir = sirv(raiz, { dev: true });

createServer((peticion, respuesta) => {
  if (!probarPwa && peticion.url === "/sw.js") {
    // En desarrollo se recargan los archivos del disco aunque ya hubiera un worker en este puerto.
    respuesta.writeHead(200, {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
    });
    respuesta.end(`
      self.addEventListener("install", (evento) => evento.waitUntil(self.skipWaiting()));
      self.addEventListener("activate", (evento) => evento.waitUntil(self.clients.claim()));
    `);
    return;
  }
  servir(peticion, respuesta);
}).listen(puerto, host, () => {
  console.log(`Atril: http://${host}:${puerto}/`);
});

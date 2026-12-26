// @ts-check
// La función que avisa de una versión nueva (nube/version-nueva.ts), con Deno, la base de datos y los servicios de avisos de imitación.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const ATRIL = "https://mi-atril.github.io";
const CHROME = "https://fcm.googleapis.com/fcm/send/abc:123", IPHONE = "https://web.push.apple.com/Qabc-_1", VIEJO = "https://updates.push.services.mozilla.com/wpush/v2/viejo";

const SECRETOS = { SUPABASE_URL: "https://base", SUPABASE_SERVICE_ROLE_KEY: "llave-servicio" };
function montar(/** @type {Record<string, string>} */ secretos = SECRETOS) {
  const codigo = ts.transpileModule(readFileSync(new URL("../nube/version-nueva.ts", import.meta.url), "utf8"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  /** @type {any} */ let atender;
  /** @type {Map<string, string>} */ const ajustes = new Map();
  /** @type {Set<string>} */ const direcciones = new Set();
  /** @type {any[]} */ const avisos = [];
  /** @type {any[]} */ const llamadasBase = [];
  const e = { version: "1.0.193", ahora: "2026-12-26T11:07:00Z" };
  const json = (/** @type {any} */ x) => new Response(JSON.stringify(x), { status: 200 });
  const buscar = async (/** @type {string} */ url, /** @type {any} */ op = {}) => {
    const u = new URL(url), q = u.searchParams, metodo = op.method || "GET";
    if (u.origin === ATRIL) return new Response(`export const VERSION = "${e.version}";`);
    if (u.origin === "https://base") {
      llamadasBase.push(op.headers);
      const cuerpo = op.body ? JSON.parse(op.body) : null, eq = (/** @type {string} */ k) => (q.get(k) || "").replace(/^eq\./, "");
      if (u.pathname === "/rest/v1/ajustes") {
        if (metodo === "POST") { if (!ajustes.has(cuerpo.clave) || /merge/.test(op.headers.Prefer)) ajustes.set(cuerpo.clave, cuerpo.valor); return new Response(null, { status: 201 }); }
        if (metodo === "PATCH") { if (ajustes.get(eq("clave")) !== eq("valor")) return json([]); ajustes.set(eq("clave"), cuerpo.valor); return json([cuerpo]); }
        return json(ajustes.has(eq("clave")) ? [{ valor: ajustes.get(eq("clave")) }] : []);
      }
      if (metodo === "POST") { direcciones.add(cuerpo.direccion); return new Response(null, { status: 201 }); }
      if (metodo === "DELETE") { direcciones.delete(eq("direccion")); return new Response(null, { status: 204 }); }
      const desde = Number(q.get("offset") || 0);
      if (q.has("direccion")) return json(direcciones.has(eq("direccion")) ? [{ direccion: eq("direccion") }] : []);
      return json([...direcciones].sort().slice(desde, desde + Number(q.get("limit"))).map((direccion) => ({ direccion })));
    }
    avisos.push({ url, ...op });
    return new Response(null, { status: url === VIEJO ? 410 : 201 });
  };
  class Reloj extends Date { constructor(/** @type {any[]} */ ...a) { if (a.length) super(...(/** @type {[any]} */ (a))); else super(e.ahora); } static now() { return new Date(e.ahora).getTime(); } }
  new Function("Deno", "fetch", "console", "Date", codigo)({ env: { get: (/** @type {string} */ k) => secretos[k] }, serve: (/** @type {any} */ f) => { atender = f; } }, buscar, { error() {} }, Reloj);
  const pedir = async (camino = "") => (await atender(new Request("https://x/version-nueva" + camino))).json();
  const mandar = (/** @type {any} */ cuerpo, origen = ATRIL, ip = "1.1.1.1") => atender(new Request("https://x/version-nueva",
    { method: "POST", headers: { Origin: origen, "x-forwarded-for": ip }, body: JSON.stringify(cuerpo) }));
  return { e, ajustes, direcciones, avisos, llamadasBase, pedir, mandar };
}

test("versión nueva: avisa una sola vez, sin contenido y con la firma correcta", async () => {
  const f = montar();
  const { clave } = await f.pedir();
  assert.equal((await f.pedir()).clave, clave, "la llave no cambia");
  for (const direccion of [CHROME, IPHONE, VIEJO]) assert.equal((await f.mandar({ direccion })).status, 200);
  assert.match((await f.pedir("?revisar=1")).hecho, /Apuntada/);
  assert.match((await f.pedir("?revisar=1")).hecho, /Sin versión nueva/);
  assert.equal(f.avisos.length, 0);
  f.e.version = "1.0.194";
  const dos = await Promise.all([f.pedir("?revisar=1"), f.pedir("?revisar=1")]);
  assert.equal(dos.filter((x) => /Avisada la 1\.0\.194: 2 de 3/.test(x.hecho)).length, 1, JSON.stringify(dos));
  assert.equal(f.avisos.length, 3);
  assert.ok(!f.direcciones.has(VIEJO), "la que ya no existe se borra");
  const llave = await crypto.subtle.importKey("raw", Buffer.from(clave, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  for (const a of f.avisos) {
    assert.equal(a.body, undefined);
    assert.equal(a.headers.Topic, undefined, "Apple contestó BadWebPushTopic el 26 dic 2026");
    const [, jwt, k] = a.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
    assert.equal(k, clave);
    const [c, d, firma] = jwt.split(".");
    assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, llave, Buffer.from(firma, "base64url"), Buffer.from(`${c}.${d}`)));
    assert.equal(JSON.parse(Buffer.from(d, "base64url").toString()).aud, new URL(a.url).origin);
  }
});
test("versión nueva: sin horario ni tope al día, y se ve cómo fue el envío", async () => {
  const f = montar();
  f.ajustes.set("push_version", "1.0.193 2026-12-26");      // como la guardaba la primera función
  await f.mandar({ direccion: CHROME }); await f.mandar({ direccion: VIEJO });
  assert.equal((await f.pedir()).ultimo, null);
  assert.equal((await f.pedir()).apuntados, 2);
  f.e.version = "1.0.194"; f.e.ahora = "2026-12-27T02:07:00Z";
  assert.match((await f.pedir("?revisar=1")).hecho, /Avisada la 1\.0\.194: 1 de 2/);
  const { ultimo, apuntados } = await f.pedir();
  assert.deepEqual([ultimo.version, ultimo.bien, ultimo.de, ultimo.fallos, apuntados], ["1.0.194", 1, 2, { "mozilla.com 410": 1 }, 1]);
  f.e.version = "1.0.195";
  assert.match((await f.pedir("?revisar=1")).hecho, /Avisada la 1\.0\.195/, "otra el mismo día también");
});
test("versión nueva: si no sale ningún aviso, se vuelve a intentar", async () => {
  const f = montar();
  await f.mandar({ direccion: VIEJO });
  await f.pedir("?revisar=1");
  f.e.version = "1.0.194";
  assert.match((await f.pedir("?revisar=1")).hecho, /0 de 1/);
  await f.mandar({ direccion: IPHONE });
  const dos = await Promise.all([f.pedir("?revisar=1"), f.pedir("?revisar=1")]);
  assert.equal(dos.filter((x) => /Avisada la 1\.0\.194: 1 de 1/.test(x.hecho)).length, 1, JSON.stringify(dos));
  assert.match((await f.pedir("?revisar=1")).hecho, /Sin versión nueva/);
});
test("versión nueva: el aviso de prueba llega solo a quien lo pide y ya está apuntado", async () => {
  const f = montar();
  assert.equal((await f.mandar({ direccion: CHROME, probar: true })).status, 404);
  assert.equal(f.avisos.length, 0);
  await f.mandar({ direccion: CHROME }); await f.mandar({ direccion: IPHONE });
  assert.equal((await f.mandar({ direccion: IPHONE, probar: true })).status, 200);
  assert.deepEqual(f.avisos.map((a) => a.url), [IPHONE]);
  await f.mandar({ direccion: VIEJO });
  const r = await f.mandar({ direccion: VIEJO, probar: true });
  assert.deepEqual([r.status, (await r.json()).error], [502, "mozilla.com 410"]);
});
test("versión nueva: solo apunta direcciones de los navegadores y desde Atril", async () => {
  const f = montar();
  for (const direccion of ["https://malo.example/x", "https://fcm.googleapis.com.malo.example/x", "https://fcm.googleapis.com@malo.example/x", "https://127.0.0.1/x", "http://fcm.googleapis.com/x", "", 5])
    assert.equal((await f.mandar({ direccion })).status, 400, String(direccion));
  assert.equal((await f.mandar({ direccion: CHROME }, "https://otra.example")).status, 403);
  assert.equal(f.direcciones.size, 0);
  await f.mandar({ direccion: CHROME });
  await f.mandar({ direccion: CHROME, quitar: true });
  assert.equal(f.direcciones.size, 0);
  for (let i = 0; i < 19; i++) await f.mandar({ direccion: CHROME });
  assert.equal((await f.mandar({ direccion: CHROME })).status, 429);
});
test("versión nueva: vale con las llaves nuevas de Supabase, y sin preparar lo dice", async () => {
  const f = montar({ SUPABASE_URL: "https://base", SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}' });
  assert.match((await f.pedir()).estado, /lista/);
  assert.equal(f.llamadasBase[0].apikey, "sb_secret_x");
  assert.equal(f.llamadasBase[0].Authorization, undefined);
  assert.match((await montar({}).pedir()).error, /Sin preparar/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { claveDe, cifrarConClave, descifrarConClave, b64, deB64, nuevasLlaves, cerrarPara, abrirCon } from "../js/datos/nube-cripto.js";

test("el cifrado conserva el formato y puede leer documentos anteriores", async () => {
  const clave = await claveDe("AAAA-BBBB-CCCC-DDDD-EEEE");
  const datos = { ejemplo: "Documento ficticio" };
  const iv = new Uint8Array(12);
  const texto = new TextEncoder().encode(JSON.stringify(datos));
  const cifradoAnterior = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, clave, texto));
  const paquete = new Uint8Array(iv.length + cifradoAnterior.length);
  paquete.set(iv);
  paquete.set(cifradoAnterior, iv.length);
  assert.deepEqual(await descifrarConClave("j1:" + b64(paquete), clave), datos);
  const nuevo = await cifrarConClave(datos, clave);
  assert.match(nuevo, /^[zj]1:/);
  assert.ok(deB64(nuevo.slice(3)).length > 12);
  assert.deepEqual(await descifrarConClave(nuevo, clave), datos);
});

test("la entrega cifrada solo se abre con la llave correspondiente", async () => {
  const llaves = await nuevasLlaves();
  const entrega = await cerrarPara(llaves.pub, "Código ficticio");
  assert.match(entrega, /^r1:/);
  assert.equal(await abrirCon(llaves.priv, entrega), "Código ficticio");
});

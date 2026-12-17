// @ts-check
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { crearVerificador, comprobarPin } from "../js/pin-hash.js";

test("PIN nuevo usa sal distinta y verifica únicamente el PIN correcto", async () => {
  const primero = await crearVerificador("1234");
  const segundo = await crearVerificador("1234");
  assert.equal(primero.version, 2);
  assert.notEqual(primero.sal, segundo.sal);
  assert.equal(await comprobarPin("1234", primero), true);
  assert.equal(await comprobarPin("4321", primero), false);
});

test("PIN anterior sigue siendo válido y los registros inválidos se rechazan", async () => {
  const sal = "sal-anterior";
  const hash = createHash("sha256").update(sal + "|1234").digest("hex");
  assert.equal(await comprobarPin("1234", { sal, hash }), true);
  assert.equal(await comprobarPin("4321", { sal, hash }), false);
  assert.equal(await comprobarPin("1234", null), false);
  assert.equal(await comprobarPin("1234", { sal, hash, version: 99 }), false);
});

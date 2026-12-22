// @ts-check
// 1.0.150 Los grupos de la congregación: quién va en cada uno, su responsable y su auxiliar.
import "./entorno.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const G = await import("../js/comun/grupos-logica.js");
const PP = await import("../js/ppoc-logica.js");

/** @param {string} nombre @param {number} grupo_campo @param {object} [mas] @returns {any} */
const h = (nombre, grupo_campo, mas = {}) => ({ nombre, sexo: "H", privilegio: "bautizado", grupo_campo, ...mas });
/** @returns {{ lista: any[], cfg: any }} */
const datos = () => ({ lista: [h("Uno", 1), h("Dos", 1), h("Tres", 2), h("Cuatro", 3)],
  cfg: { grupos_campo: { n: 3, resp: { 1: "Uno" } } } });

test("grupos: los datos de antes, sin auxiliar, siguen sirviendo", () => {
  const { cfg, lista } = datos();
  assert.deepEqual(PP.grupos(cfg), { n: 3, resp: { 1: "Uno" }, aux: {} });
  assert.equal(G.conCargo(cfg, lista, "resp", 1)?.nombre, "Uno");
});
test("grupos: quien lleva un grupo pasa a él, y no tiene dos cargos", () => {
  const { cfg, lista } = datos();
  G.ponerCargo(cfg, "aux", 1, lista[2]);
  assert.equal(lista[2].grupo_campo, 1);
  G.ponerCargo(cfg, "resp", 1, lista[2]);
  assert.deepEqual([cfg.grupos_campo.resp, cfg.grupos_campo.aux], [{ 1: "Tres" }, {}]);
  G.ponerCargo(cfg, "resp", 2, lista[2]);
  assert.deepEqual(cfg.grupos_campo.resp, { 2: "Tres" });
});
test("grupos: al cambiar de grupo deja de llevar el suyo", () => {
  const { cfg, lista } = datos();
  G.colocar(cfg, lista[0], 2);
  assert.deepEqual(cfg.grupos_campo.resp, {});
});
test("grupos: quitar un grupo deja a los suyos sin grupo y sin cargo", () => {
  const { cfg, lista } = datos();
  G.ponerCargo(cfg, "resp", 3, lista[3]);
  G.cambiarNumero(cfg, lista, 2);
  assert.equal(G.suGrupo(cfg, lista[3]), 0);
  assert.equal(lista[3].grupo_campo, "");
  assert.deepEqual(cfg.grupos_campo.resp, { 1: "Uno" });
});
test("grupos: cambiar el nombre conserva el cargo, y quien ya no está no lo lleva", () => {
  const { cfg, lista } = datos();
  G.renombrarEnGrupos(cfg, "Uno", "Uno Nuevo"); lista[0].nombre = "Uno Nuevo";
  assert.equal(PP.responsable(cfg, lista, 1), "Uno Nuevo");
  lista[0].situacion = "se_fue";
  assert.equal(G.conCargo(cfg, lista, "resp", 1), null);
  assert.equal(PP.responsable(cfg, lista, 1), "");
});

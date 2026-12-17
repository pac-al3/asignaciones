// @ts-check
// 1.0.98 Leer listas de oradores y hermanos de archivos (Excel, CSV, ODS, texto). node --test pruebas/
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const T = await import("../js/tablas.js");
const D = await import("../js/discursos-datos.js");

test("tablas: CSV de Excel en Windows-1252, título encima y separador por las primeras líneas", () => {
  assert.equal(T.decodificar(new Uint8Array([0x4d, 0x75, 0xf1, 0x6f, 0x7a])), "Muñoz");
  assert.equal(T.decodificar(new TextEncoder().encode("\uFEFFPeña")), "Peña");
  assert.deepEqual(T.filasCsv("Lista de oradores\nNombre;Bosquejos\nJuan Prueba;\"3, 4\""), [["Lista de oradores"], ["Nombre", "Bosquejos"], ["Juan Prueba", "3, 4"]]);
});
test("tablas: xlsx con filas vacías <row/>, booleanos y números con decimales de más", () => {
  const hoja = '<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"/>' +
    '<row r="3"><c r="A3" t="inlineStr"><is><t>Ana Prueba</t></is></c><c r="B3"><v>17.000000000000004</v></c></row></sheetData>';
  assert.deepEqual(T.filasXlsx(hoja, "<sst><si><t>Nombre</t></si><si><r><t>Bos</t></r><r><t>quejos</t></r></si></sst>"),
    [["Nombre", "Bosquejos"], [], ["Ana Prueba", "17"]]);
});
test("tablas: hojas de un .ods (LibreOffice)", () => {
  const xml = '<table:table table:name="Hoja1"><table:table-row><table:table-cell><text:p>Nombre</text:p></table:table-cell><table:table-cell><text:p>Bosquejos</text:p></table:table-cell></table:table-row>' +
    '<table:table-row><table:table-cell><text:p>Luis Prueba</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="12"><text:p>12</text:p></table:table-cell><table:table-cell table:number-columns-repeated="1000"/></table:table-row>' +
    '<table:table-row table:number-rows-repeated="1048000"><table:table-cell table:number-columns-repeated="1024"/></table:table-row></table:table>';
  assert.deepEqual(T.hojasOds(xml), [[["Nombre", "Bosquejos"], ["Luis Prueba", "12"], []]]);
});
test("discursos: tablas de oradores que antes se leían mal", () => {
  const nomApe = D.leerTabla([["Nº", "Nombre", "Apellidos", "Teléfono", "Correo electrónico", "Bosquejos"],
    ["1", "Juan", "PRUEBA UNO", "600112233", "juan23@ejemplo.es", "3, 17"], ["2", "Luis", "Prueba Dos", "611 22 33 44", "l@ejemplo.es", "5"]]);
  assert.deepEqual(nomApe.oradores, [{ nombre: "Juan Prueba Uno", cong: "", nums: [3, 17] }, { nombre: "Luis Prueba Dos", cong: "", nums: [5] }]);
  const titulo = D.leerTabla([["Lista de oradores 2025"], ["Nombre y apellidos", "Congregación", "Discursos preparados"], ["Juan Prueba", "Centro", "3 - 17 - 40"]]);
  assert.deepEqual(titulo.oradores, [{ nombre: "Juan Prueba", cong: "Centro", nums: [3, 17, 40] }]);
  const cols = D.leerTabla([["Orador", "Bosquejo 1", "Bosquejo 2", "Bosquejo 3"], ["Juan Prueba", "3", "17", ""], ["Luis Prueba", "12", "", ""]]);
  assert.deepEqual(cols.oradores.map((o) => [o.nombre, o.nums]), [["Juan Prueba", [3, 17]], ["Luis Prueba", [12]]]);
  const sec = D.leerTabla([["Congregación Centro"], ["Juan Prueba", "3, 17"], ["Congregación Norte"], ["Ana Prueba", "4"]]);
  assert.deepEqual(sec.oradores.map((o) => [o.nombre, o.cong]), [["Juan Prueba", "Centro"], ["Ana Prueba", "Norte"]]);
  const en = D.leerTabla([["Name", "Congregation", "Outlines"], ["PRUEBA, Juan", "North", "3, 17"]]);
  assert.deepEqual(en.oradores, [{ nombre: "Juan Prueba", cong: "North", nums: [3, 17] }]);
  const rep = D.leerTabla([["Nombre", "Bosquejos"], ["Juan Prueba", "3"], ["Nombre", "Bosquejos"], ["Luis Prueba", "4"]]);
  assert.deepEqual(rep.oradores.map((o) => o.nombre), ["Juan Prueba", "Luis Prueba"]);
});
test("hermanos: de una tabla con nombre y apellidos, sexo, privilegio y teléfono", () => {
  const a = T.hermanosDeTabla([["Lista de publicadores"], ["Nombre", "Apellidos", "Sexo", "Privilegio", "Teléfono"],
    ["Juan", "PRUEBA UNO", "H", "Anciano", "600 11 22 33"], ["Ana", "Prueba", "M", "Publicadora bautizada", ""], ["Luis", "Prueba", "H", "No bautizado", ""]]);
  assert.deepEqual(a, [
    { nombre: "Juan Prueba Uno", sexo: "H", privilegio: "anciano", telefono: "600112233" },
    { nombre: "Ana Prueba", sexo: "M", privilegio: "bautizado", telefono: "" },
    { nombre: "Luis Prueba", sexo: "H", privilegio: "no_bautizado", telefono: "" }]);
  const en = T.hermanosDeTabla([["Last Name", "First Name", "Gender", "Elder", "MS", "Baptized"], ["Prueba", "John", "M", "Yes", "", ""], ["Prueba", "Mary", "F", "", "", "2001-05-01"]]);
  assert.deepEqual(en.map((h) => [h.nombre, h.sexo, h.privilegio, h.telefono]), [["John Prueba", "H", "anciano", ""], ["Mary Prueba", "M", "bautizado", ""]]);
});
test("hermanos: de un texto (PDF o Word) con apartados", () => {
  const r = T.hermanosDeTexto("Congregación Prueba\nANCIANOS\nJuan Prueba Uno\nLuis Prueba (SM)\nSiervos ministeriales\nPedro Prueba\nHermanas\nAna Prueba   Carmen Prueba\nGrupo 2\nMaría José Prueba 600112233\nPágina 1");
  assert.deepEqual(r.map((h) => [h.nombre, h.sexo, h.privilegio]), [["Juan Prueba Uno", "H", "anciano"], ["Luis Prueba", "H", "siervo"],
    ["Pedro Prueba", "H", "siervo"], ["Ana Prueba", "M", ""], ["Carmen Prueba", "M", ""], ["María José Prueba", "", ""]]);
  assert.equal(r.at(-1).telefono, "600112233");
  assert.deepEqual(["Juan", "María José", "José María", "Carmen", "Borja", "Lucía"].map(T.sexoPorNombre), ["H", "M", "H", "M", "H", "M"]);
});

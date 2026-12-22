// @ts-check
// Pruebas de Territorios (sin navegador). Datos inventados.
import "./entorno.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const T = await import("../js/terr.js");

test("territorios: número de los mapas por el nombre del archivo", () => {
  const casos = { "79-81-1.png": [79, 80, 81], "1,2,3.png": [1, 2, 3], "120-121-1.png": [120, 121], "99-100-101-1.png": [99, 100, 101],
    "111-113 1-1.png": [111, 112, 113], "97-98-1.png": [97, 98], "carpeta/22,23,24-1.png": [22, 23, 24], "7.png": [7] };
  for (const [n, v] of Object.entries(casos)) assert.deepEqual(T.numerosDeArchivo(n), v, n);
});

test("territorios: fechas del S-13", () => {
  assert.equal(T.fechaDeTxt("03-08-26"), "2026-08-03");
  assert.equal(T.fechaDeTxt("1/11/26"), "2026-11-01");
  assert.equal(T.fechaDeTxt("31-02-26"), "");
  assert.equal(T.fechaS13("2026-08-03"), "03-08-26");
  assert.equal(T.anioServicio("2026-08-31"), 2025);
  assert.equal(T.anioServicio("2026-09-01"), 2026);
});

test("territorios: entregar, devolver y avisos", () => {
  const D = T.vacio();
  T.entregar(D, 5, "Hermano Prueba", "2026-01-10");
  assert.equal(T.estado(D, 5, "2026-03-01").libre, false);
  assert.equal(T.estado(D, 5, "2026-06-01").tarde, true);
  T.devolver(D, 5, "2026-06-02");
  const e = T.estado(D, 5, "2026-06-03");
  assert.equal(e.libre, true);
  assert.equal(e.ultima, "2026-06-02");
  T.entregar(D, 6, "Congregación Vecina", "2024-01-01");
  assert.equal(T.estado(D, 6, "2026-06-03").tarde, false, "los prestados no avisan");
  T.territorio(D, 7);
  assert.deepEqual(T.sugeridos(D, "2026-06-03"), [7, 5], "primero el nunca trabajado");
});

test("territorios: renovar y aviso para el grupo", () => {
  const D = T.vacio();
  T.entregar(D, 81, "Hermana Prueba", "2026-09-01");
  const r = T.renovar(D, 81, "2026-12-03");
  assert.equal(T.registrosDe(D, 81).length, 2);
  assert.equal(T.registrosDe(D, 81)[0].completado, "2026-12-03");
  assert.equal(T.abierto(D, 81), r);
  assert.equal(r.hermano, "Hermana Prueba");
  assert.equal(T.renovar(D, 99, "2026-12-03"), null, "no se renueva uno libre");
  assert.equal(T.avisoGrupo("Hermana Prueba", 81, "2026-12-03", "entregado"), "Hermana Prueba\n81\n03-12-26\nEntregado");
  assert.equal(T.avisoGrupo("Hermana Prueba", 7, "2026-12-03", "renovado", "va"), "Hermana Prueba\n07\n03-12-26\nRenovat");
});

test("territorios: leer el S-13 de Word y sacar sus filas", () => {
  const c = (t, extra = "") => `<w:tc>${extra}<w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  const fila = (...cs) => `<w:tr>${cs.join("")}</w:tr>`;
  const xml = `<w:tbl>${fila(c("Año de servicio:"), c("2026-2027"))}</w:tbl><w:tbl>
    ${fila(c("Núm. de terr."), c("Última fecha"), c("Asignado a"), c("Asignado a"), c("Asignado a"), c("Asignado a"))}
    ${fila(c(""), c(""), ...Array(8).fill(c("Fecha")))}
    ${fila(c("03"), c("12-05-26"), c("Persona Uno"), c("Persona Uno"), c(""), c(""))}
    ${fila(c(""), c(""), c("03-08-26"), c("01-12-26"), c("01-12-26"), c(""), c(""), c(""), c(""), c(""))}
    ${fila(c("04"), c(""), c(""), c(""), c(""), c(""))}
    ${fila(c(""), c(""), ...Array(8).fill(c("")))}</w:tbl>`;
  const r = T.leerS13Xml(xml);
  assert.equal(r.anio, 2026);
  assert.deepEqual(r.lista.map((x) => x.numero), [3, 4]);
  assert.equal(r.registros.length, 2);
  const D = T.vacio();
  assert.equal(T.juntarS13(D, r), 2);
  assert.equal(T.juntarS13(D, T.leerS13Xml(xml)), 0, "importar dos veces no repite");
  assert.equal(T.abierto(D, 3).asignado, "2026-12-01");
  const f = T.filasS13(D, 2026);
  assert.equal(f.find((x) => x.numero === 3).asigs.length, 2);
  assert.equal(f.find((x) => x.numero === 3).ultima, "2026-12-01", "la última vez que se completó, aunque sea en la misma hoja");
  for (let i = 0; i < 5; i++) { T.entregar(D, 4, "P" + i, `2026-10-${10 + 2 * i}`); T.devolver(D, 4, `2026-10-${11 + 2 * i}`); }
  assert.equal(f.length, 2);
  assert.equal(T.filasS13(D, 2026).filter((x) => x.numero === 4).length, 2, "más de 4: sigue en otra fila");
});

test("territorios: quitar uno y correr los siguientes, cambiar número, ocultar", () => {
  const D = T.vacio();
  for (let n = 1; n <= 6; n++) T.territorio(D, n);
  D.mapas["1,2,3-1.png"] = [1, 2, 3]; D.mapas["4,5,6-1.png"] = [4, 5, 6];
  T.entregar(D, 5, "Persona Cinco", "2026-01-01");
  T.territorio(D, 6).recorte = { x: 0.6, y: 0, w: 0.3, h: 0.7 };
  T.quitarYCorrer(D, 3);
  assert.deepEqual(D.lista.map((x) => x.numero), [1, 2, 3, 4, 5]);
  assert.equal(T.abierto(D, 4).hermano, "Persona Cinco", "el historial se corre con el número");
  assert.deepEqual(D.mapas["1,2,3-1.png"], [1, 2, 0], "el hueco del quitado queda vacío");
  assert.deepEqual(D.mapas["4,5,6-1.png"], [3, 4, 5]);
  assert.equal(T.huecoDe(D, 5), 2);
  assert.equal(T.territorio(D, 5).recorte.x, 0.6, "el recorte va con su territorio");
  assert.equal(T.cambiarNumero(D, 5, 4), false, "no pisa uno que ya existe");
  assert.equal(T.cambiarNumero(D, 5, 9), true);
  assert.equal(T.mapaDe(D, 9), "4,5,6-1.png");
  T.hacerHueco(D, 2);
  assert.deepEqual(D.lista.map((x) => x.numero), [1, 2, 3, 4, 5, 10]);
  assert.equal(T.siguienteNumero(D), 11);
  T.ponerMapaPropio(D, 4, "propio.png");
  assert.deepEqual(D.mapas["4,5,6-1.png"], [0, 5, 10]);
  assert.equal(T.mapaDe(D, 4), "propio.png");
  T.territorio(D, 1).oculto = true;
  assert.ok(!T.sugeridos(D, "2026-06-01").includes(1), "los ocultos no se sugieren");
  assert.ok(T.filasS13(D, 2025).some((f) => f.numero === 1), "pero salen en el S-13");
});

test("territorios: ubicación desde un enlace o unas coordenadas", () => {
  assert.deepEqual(T.puntoDeTexto("39.4699, -0.3763"), [39.4699, -0.3763]);
  assert.deepEqual(T.puntoDeTexto("https://www.google.com/maps/@39.47,-0.37,17z"), [39.47, -0.37]);
  assert.deepEqual(T.puntoDeTexto("https://maps.google.com/?q=39.1,-0.2"), [39.1, -0.2]);
  assert.equal(T.puntoDeTexto("hola"), null);
  assert.ok(T.enlaceMaps([39.1, -0.2]).includes("query=39.100000,-0.200000"));
});

test("territorios: S-13, «última vez» aunque se completara y renovara en la hoja (1.0.70)", () => {
  const D = T.vacio();
  T.territorio(D, 19);
  T.entregar(D, 19, "Persona Uno", "2026-06-01"); T.devolver(D, 19, "2026-09-14");
  T.entregar(D, 19, "Persona Uno", "2026-09-14");
  const f = T.filasS13(D, 2026).find((x) => x.numero === 19);
  assert.equal(f.ultima, "2026-09-14");
  assert.equal(f.asigs.length, 2);
  assert.equal(T.filasS13(D, 2025).find((x) => x.numero === 19).ultima, "", "en el año anterior aún no se había completado");
});

test("territorios: el S-13 en Word se vuelve a leer igual", async () => {
  const W = await import("../js/s13word.js");
  const D = T.vacio();
  for (let n = 1; n <= 3; n++) T.territorio(D, n).ultima = "2026-05-0" + n;
  T.entregar(D, 2, "Persona & Uno", "2026-09-10"); T.devolver(D, 2, "2026-10-01");
  T.entregar(D, 2, "Persona Dos", "2026-10-02");
  const u = W.generarS13Word(T.filasS13(D, 2026), 2026, { fechaTxt: T.fechaS13 });
  const r = await T.leerS13Docx(u);
  assert.equal(r.anio, 2026);
  assert.deepEqual(r.lista.map((x) => [x.numero, x.ultima]), [[1, "2026-05-01"], [2, "2026-10-01"], [3, "2026-05-03"]]);
  assert.deepEqual(r.registros.map((x) => [x.numero, x.hermano, x.asignado, x.completado]),
    [[2, "Persona & Uno", "2026-09-10", "2026-10-01"], [2, "Persona Dos", "2026-10-02", ""]]);
});

test("territorios: etiquetas", () => {
  const D = T.vacio();
  T.territorio(D, 1); T.territorio(D, 2);
  T.ponerEtiqueta(D, 1, "Cerca del centro");
  T.ponerEtiqueta(D, 2, "cerca del centro");
  assert.deepEqual(T.etiquetas(D), ["Cerca del centro"], "no se repite por mayúsculas");
  assert.deepEqual(D.lista.map((x) => x.etiquetas), [["Cerca del centro"], ["Cerca del centro"]]);
  T.renombrarEtiqueta(D, "Cerca del centro", "Centro");
  assert.deepEqual(D.lista[1].etiquetas, ["Centro"]);
  T.ponerEtiqueta(D, 1, "Centro", false);
  assert.equal(D.lista[0].etiquetas, undefined);
  T.borrarEtiqueta(D, "Centro");
  assert.deepEqual(T.etiquetas(D), []);
});

test("territorios: importar una lista en CSV (Excel con «;», comillas y acentos)", () => {
  const csv = "﻿Nº;Zona;Notas;Etiquetas;Oculto;Coordenadas\r\n1;Barrio Inventado;\"Portal 3; timbre roto\";Cerca del centro;;39.47, -0.37\r\n2;Calle de Prueba;;\"Cerca del centro, Ciudad Bella\";sí;\r\nT-03;Otra zona;;;;\r\n;;;;;\r\nTotal;;;;;\r\n";
  const l = T.leerCsvTerritorios(csv);
  assert.equal(l.conTitulos, true);
  assert.deepEqual(l.lista.map((x) => x.numero), [1, 2, 3]);
  assert.equal(l.lista[0].notas, "Portal 3; timbre roto");
  assert.deepEqual(l.lista[0].punto, [39.47, -0.37]);
  assert.deepEqual(l.lista[1].etiquetas, ["Cerca del centro", "Ciudad Bella"]);
  assert.equal(l.lista[1].oculto, true);
  assert.equal(l.sinNumero, 1);
  const D = T.vacio();
  T.territorio(D, 2).nombre = "Viejo";
  const r = T.juntarLista(D, l);
  assert.deepEqual(r, { nuevos: 2, cambiados: 1, entregas: 0 });
  assert.equal(T.territorio(D, 2).nombre, "Calle de Prueba");
  assert.ok(T.etiquetas(D).includes("Ciudad Bella"));
});

test("territorios: CSV con comas, en inglés, con historial y sin títulos", () => {
  const csv = "Territory,Description,Publisher,Date assigned,Date completed,Last completed\n5,North,Hermano Prueba,2026-01-10,2026-03-02,\n5,North,Hermana Ejemplo,10/03/2026,,\n6,South,,,,01-02-26\n";
  const l = T.leerCsvTerritorios(csv);
  assert.equal(l.registros.length, 2);
  assert.equal(l.lista[1].ultima, "2026-02-01");
  const D = T.vacio();
  assert.equal(T.juntarLista(D, l).entregas, 2);
  assert.equal(T.juntarLista(D, l).entregas, 0, "importar dos veces no repite");
  assert.equal(T.estado(D, 5, "2026-04-01").hermano, "Hermana Ejemplo");
  const s = T.leerCsvTerritorios("7\tCentro\n8\tHuerta\n");
  assert.equal(s.conTitulos, false);
  assert.deepEqual(s.lista.map((x) => [x.numero, x.nombre]), [[7, "Centro"], [8, "Huerta"]]);
  const d = T.leerCsvTerritorios("Territorio;Nº\nCentro;10\nHuerta;11\n");
  assert.deepEqual(d.lista.map((x) => [x.numero, x.nombre]), [[10, "Centro"], [11, "Huerta"]]);
  assert.equal(T.textoDeBytes(new Uint8Array([0x4e, 0xba, 0x3b, 0x5a, 0x6f, 0x6e, 0x61])), "Nº;Zona");
});

test("territorios: plano de la congregación desde un KML de Google Earth (1.0.70)", () => {
  const ele = (x0, y0) => [[x0, y0], [x0 + 0.003, y0], [x0 + 0.003, y0 + 0.001], [x0 + 0.001, y0 + 0.001], [x0 + 0.001, y0 + 0.004], [x0, y0 + 0.004], [x0, y0]];
  const pm = (nombre, pts) => `<Placemark><name>${nombre}</name><MultiGeometry><Polygon><outerBoundaryIs><LinearRing><coordinates>${pts.map(([a, b]) => `${a},${b},0`).join(" ")}</coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>0,0 1,0 1,1</coordinates></LinearRing></innerBoundaryIs></Polygon></MultiGeometry></Placemark>`;
  const kml = `<kml><Document><Folder>${pm("<![CDATA[T-19 Calle Mayor]]>", ele(-0.4, 39.47))}${pm("Territorio 7", ele(-0.39, 39.47))}${pm("Límite", [[-0.5, 39.4], [-0.3, 39.4], [-0.3, 39.6], [-0.5, 39.6]])}${pm("Parque", ele(-0.38, 39.47))}</Folder></Document></kml>`;
  const m = T.leerKml(kml);
  assert.deepEqual(m.map((x) => x.numero), [19, 7, null, null]);
  assert.equal(m[0].nombre, "T-19 Calle Mayor");
  assert.deepEqual(m[0].zona[0], [39.47, -0.4], "lat y lng al derecho, sin repetir el primer punto");
  assert.equal(m[0].zona.length, 6);
  const D = T.vacio(); T.territorio(D, 19); T.territorio(D, 8).zona = [[39.5, -0.4], [39.5, -0.39], [39.51, -0.39]];
  const r = T.aplicarKml(D, m);
  assert.deepEqual(r.puestos, [19]);
  assert.deepEqual(r.noEstan, [7]);
  assert.equal(r.limite, true);
  assert.deepEqual(r.sinNumero, ["Parque"]);
  // el número va dentro de la L (el centro de los puntos cae fuera)
  const z = T.territorio(D, 19).zona, p = T.puntoEtiqueta(z);
  assert.ok(T.dentroDe(p, z));
  assert.ok(!T.dentroDe(T.centroDe(z), z), "(el centro de los puntos queda fuera de la L)");
  // muchos puntos: se queda en 400 como mucho
  const circulo = [...Array(3000)].map((_, i) => [39.4 + 0.01 * Math.sin(i / 477.5), -0.4 + 0.01 * Math.cos(i / 477.5)]);
  assert.ok(T.simplificarZona(circulo).length <= 400);
});

test("territorios: campaña (Conmemoración) — hechos a mano y por lo devuelto (1.0.70)", () => {
  const D = T.vacio(); for (let n = 1; n <= 4; n++) T.territorio(D, n);
  T.territorio(D, 4).oculto = true;
  T.entregar(D, 1, "Ana", "2027-02-01"); T.devolver(D, 1, "2027-03-10");     // completado dentro de la campaña
  T.entregar(D, 2, "Luis", "2027-01-01"); T.devolver(D, 2, "2027-02-20");    // antes: no cuenta
  const c = T.empezarCampana(D, "Campaña de la Conmemoración", "2027-03-01");
  assert.equal(T.empezarCampana(D, "Otra", "2027-03-02"), c, "solo una a la vez");
  assert.equal(T.hechoEnCampana(D, c, 1), "2027-03-10");
  assert.equal(T.hechoEnCampana(D, c, 2), "");
  T.marcarCampana(D, c, 3, "2027-03-12");
  let pr = T.progresoCampana(D, c);
  assert.deepEqual([pr.hechos, pr.pendientes, pr.total, pr.porcentaje], [[1, 3], [2], 3, 67]);
  T.marcarCampana(D, c, 3, null);
  T.terminarCampana(D, "2027-04-15");
  assert.equal(T.campanaActiva(D), null);
  T.entregar(D, 2, "Luis", "2027-04-20"); T.devolver(D, 2, "2027-05-01");    // después: tampoco cuenta
  pr = T.progresoCampana(D, c);
  assert.deepEqual(pr.hechos, [1]);
});

test("territorios: KML con todos juntos en un sitio, números como marcas o en sus datos (1.0.70)", () => {
  const cuadro = (x0) => [[x0, 39.47], [x0 + 0.003, 39.47], [x0 + 0.003, 39.473], [x0, 39.473], [x0, 39.47]].map(([a, b]) => `${a},${b},0`).join(" ");
  const pol = (x0) => `<Polygon><outerBoundaryIs><LinearRing><coordinates>${cuadro(x0)}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
  const kml = `<kml><Document>
    <Placemark><name>LA TORRE</name><MultiGeometry>${pol(-0.40)}${pol(-0.39)}${pol(-0.38)}</MultiGeometry></Placemark>
    <Placemark><name>1</name><Point><coordinates>-0.3985,39.4715,0</coordinates></Point></Placemark>
    <Placemark><name>T-2</name><Point><coordinates>-0.3885,39.4715,0</coordinates></Point></Placemark>
    <Placemark><name>Zona</name><ExtendedData><Data name="Número"><value>7</value></Data></ExtendedData>${pol(-0.37)}</Placemark>
    <Placemark><name>Otra</name><description>Territorio 8, calle Mayor</description>${pol(-0.36)}</Placemark>
  </Document></kml>`;
  const r = T.leerKmlTodo(kml);
  assert.deepEqual(r.zonas.map((z) => z.numero), [1, 2, null, 7, 8]);
  assert.equal(r.puntos.length, 2);
  const D = T.vacio(); for (const n of [1, 2, 7, 8]) T.territorio(D, n);
  const a = T.aplicarKml(D, r.zonas);
  assert.deepEqual(a.puestos, [1, 2, 7, 8]);
  assert.deepEqual(a.sinNumero, ["LA TORRE"]);
});

test("territorios: CSV con la zona de cada uno (Boundary de Hourglass) (1.0.71)", () => {
  const csv = 'Number,Description,Boundary\n19,Calle Mayor,"[[-0.40,39.47],[-0.397,39.47],[-0.397,39.473],[-0.40,39.473]]"\n20,Plaza,"[{""lat"":39.48,""lng"":-0.39},{""lat"":39.48,""lng"":-0.387},{""lat"":39.483,""lng"":-0.387}]"\n21,KML,"-0.38,39.47,0 -0.377,39.47,0 -0.377,39.473,0 -0.38,39.47,0"\n';
  const l = T.leerCsvTerritorios(csv);
  assert.deepEqual(l.lista.map((x) => x.zona[0]), [[39.47, -0.4], [39.48, -0.39], [39.47, -0.38]]);
  assert.equal(l.lista[0].nombre, "Calle Mayor");
  const D = T.vacio(); D.limite = [[39.4, -0.5], [39.4, -0.3], [39.6, -0.3], [39.6, -0.5]];
  T.juntarLista(D, { lista: [{ numero: 5, zona: [[-0.4, 39.47], [-0.397, 39.47], [-0.397, 39.473]] }], registros: [] });
  assert.deepEqual(T.territorio(D, 5).zona[0], [39.47, -0.4], "si venía al revés, se le da la vuelta");
});

test("campaña: primero los libres que nunca se han hecho o llevan más sin hacerse; luego a quién preguntar", async () => {
  const T = await import("../js/terr.js");
  const d = { lista: [], registros: [], campanas: [] };
  for (let n = 1; n <= 6; n++) T.territorio(d, n);
  T.territorio(d, 1).ultima = "2026-10-01";
  T.territorio(d, 2).ultima = "2024-01-01";
  T.territorio(d, 3).ultima = "2025-06-01";
  T.entregar(d, 4, "Hermano Inventado", "2026-01-10");                // lo tiene desde antes de la campaña
  T.entregar(d, 5, "Hermana Inventada", "2026-12-02");                // entregado ya en la campaña
  T.territorio(d, 6).oculto = true;
  const c = T.empezarCampana(d, "Campaña", "2026-12-01");
  const r = T.paraLaCampana(d, c, "2026-12-09");
  assert.deepEqual(r.libres.map((o) => o.numero), [2, 3, 1]);
  assert.deepEqual(r.preguntar.map((o) => o.numero), [4]);
  T.marcarCampana(d, c, 2, "2026-12-05");
  assert.deepEqual(T.paraLaCampana(d, c, "2026-12-09").libres.map((o) => o.numero), [3, 1]);
});

test("zona desde la imagen del mapa: encuentra el contorno rojo y su forma (con un tejado rojo fuera)", async () => {
  const Z = await import("../js/zona-imagen.js");
  const W = 200, H = 160, data = new Uint8ClampedArray(W * H * 4);
  /** @param {number} x @param {number} y @param {number[]} rgb */
  const pon = (x, y, [r, g, b]) => { const i = 4 * (y * W + x); data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) pon(x, y, (x * 7 + y * 3) % 50 < 25 ? [70, 90, 60] : [150, 150, 150]);
  // una L: (40,30)-(140,30)-(140,80)-(90,80)-(90,130)-(40,130)
  const dentro = (x, y) => x >= 40 && x <= 140 && y >= 30 && y <= 130 && !(x > 90 && y > 80);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!dentro(x, y)) continue;
    const borde = !dentro(x - 2, y) || !dentro(x + 2, y) || !dentro(x, y - 2) || !dentro(x, y + 2);
    const i = 4 * (y * W + x), f = [data[i], data[i + 1], data[i + 2]];
    pon(x, y, borde ? [200, 60, 55] : f.map((v, k) => Math.round(0.52 * [229, 94, 86][k] + 0.48 * v)));
  }
  for (let y = 140; y < 155; y++) for (let x = 160; x < 190; x++) pon(x, y, [180, 95, 75]);   // un tejado (no es zona)
  const zs = Z.zonasDeImagen({ data, width: W, height: H });
  assert.equal(zs.length, 1);
  const p = zs[0].puntos;
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  assert.ok(Math.abs(Math.min(...xs) - 40) <= 3 && Math.abs(Math.max(...xs) - 141) <= 3, `x ${Math.min(...xs)}–${Math.max(...xs)}`);
  assert.ok(Math.abs(Math.min(...ys) - 30) <= 3 && Math.abs(Math.max(...ys) - 131) <= 3, `y ${Math.min(...ys)}–${Math.max(...ys)}`);
  assert.ok(p.length >= 6 && p.length <= 20, `${p.length} puntos`);
  // la esquina de la L (vacía) no está dentro
  const [cx, cy] = Z.centroPx(p);
  assert.ok(cx < 90 && cy < 80, `centro ${cx},${cy}`);
});

test("territorios: actualizar con el S-13 del Drive, revisando los cambios (1.0.140)", async () => {
  const C = await import("../js/territorios/s13-cambios.js");
  const D = T.vacio();
  T.entregar(D, 1, "Persona Uno", "2026-10-01");
  T.entregar(D, 2, "Persona Dos", "2026-10-02");
  T.entregar(D, 3, "Persona Tres", "2026-10-03");
  T.entregar(D, 4, "Persona Cuatro", "2026-10-04");
  T.entregar(D, 5, "Persona Cinco", "2026-10-05"); T.devolver(D, 5, "2026-11-05");
  T.entregar(D, 6, "Persona Seis", "2024-10-06"); T.devolver(D, 6, "2024-12-06");
  T.territorio(D, 6);
  const r = (numero, hermano, asignado, completado = "") => ({ id: `w${numero}${asignado}`, numero, hermano, asignado, completado });
  const leido = { anio: 2026, lista: [1, 2, 3, 4, 5, 6, 7].map((numero) => ({ numero, ultima: numero === 6 ? "2025-06-01" : "" })), registros: [
    r(1, "persona  uno", "2026-10-01", "2026-12-01"),      // devuelto (y el nombre escrito de otra forma no cuenta)
    r(1, "Persona Uno", "2026-12-01"),                     // renovado: es nueva
    r(2, "Persona Dos", "2026-10-12"),                     // fecha corregida
    r(3, "Persona Otra", "2026-10-03"),                    // nombre corregido
    r(5, "Persona Cinco", "2026-10-05"),                   // en el Drive aún sin devolver
    r(7, "Persona Siete", "2026-12-07")] };
  const foto = JSON.stringify(D);
  const { cambios, solo } = C.compararS13(D, leido);
  assert.equal(JSON.stringify(D), foto, "comparar no cambia nada");
  assert.deepEqual(cambios.map((c) => [c.tipo, c.numero ?? c.numeros]), [["territorios", [7]], ["devuelto", 1], ["nuevo", 1], ["corregido", 2], ["corregido", 3], ["ultima", 6], ["nuevo", 7]]);
  assert.deepEqual(solo.map((s) => [s.registro.numero, !!s.sinDevolver]), [[4, false], [5, true]], "lo de otros años no sale");
  C.aplicarS13(D, cambios.filter((c) => c.numero !== 3));
  const de = (n) => T.registrosDe(D, n).map((x) => [x.hermano, x.asignado, x.completado]);
  assert.deepEqual(de(1), [["Persona Uno", "2026-10-01", "2026-12-01"], ["Persona Uno", "2026-12-01", ""]]);
  assert.deepEqual(de(2), [["Persona Dos", "2026-10-12", ""]], "corregido: no sale dos veces");
  assert.deepEqual(de(3), [["Persona Tres", "2026-10-03", ""]], "sin marcar no cambia");
  assert.equal(de(4).length, 1, "lo que solo está en Atril se queda");
  assert.equal(de(5)[0][2], "2026-11-05", "lo devuelto en Atril no se vuelve a abrir");
  assert.equal(T.ultimaVez(D, 6), "2025-06-01");
  assert.deepEqual(C.compararS13(D, leido).cambios.map((c) => c.numero), [3], "otra vez el mismo: solo queda lo que no se marcó");
  const otro = C.compararS13(D, { anio: 2026, lista: [{ numero: 4 }], registros: [r(4, "Persona Nueva", "2026-12-10")] });
  assert.equal(Object(otro.solo[0]).loTiene, "Persona Nueva", "avisa si en el Drive lo tiene otra persona");
});

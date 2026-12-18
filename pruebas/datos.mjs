// @ts-check
// Datos INVENTADOS para las pruebas: una congregación de ejemplo con 4 meses de programa ya rellenado.
// Nunca uses aquí datos de verdad. Uso: node pruebas/datos.mjs > pruebas/.datos-prueba.json
import "./entorno.mjs";
import { pathToFileURL } from "node:url";
const L = await import("../js/logica.js");

const NOMBRES = ["Antonio", "Daniel", "Pablo", "Javier", "Rubén", "Marcos", "Hugo", "Sergio", "Iván", "Adrián", "Óscar", "Lucas",
  "Mario", "Raúl", "Diego", "Álvaro", "Jorge", "Alberto", "Fernando", "Tomás", "Víctor", "Gabriel", "Emilio", "Samuel", "Joel",
  "Ana", "Lucía", "Marta", "Elena", "Sara", "Carmen", "Rosa", "Paula", "Nuria", "Laura", "Isabel", "Clara", "Pilar", "Silvia",
  "Irene", "Beatriz", "Raquel", "Alicia", "Eva", "Julia", "Inés", "Sonia", "Noelia", "Teresa", "Miriam"];
const APELLIDOS = ["Gómez", "Ruiz", "Herrera", "Molina", "Castillo", "Vidal", "Navarro", "Blasco", "Morales", "Soler", "Prieto", "Ferrer",
  "Ortega", "Rubio", "Marín", "Serrano", "Iglesias", "Medina", "Garrido", "Cortés", "Lozano", "Santos", "Pascual", "Crespo", "Vega"];
// varones: 10 ancianos, 6 siervos, 7 bautizados, 2 no bautizados; hermanas: 20 bautizadas, 3 no bautizadas, 2 estudiantes
const PRIV_H = [...Array(10).fill("anciano"), ...Array(6).fill("siervo"), ...Array(7).fill("bautizado"), ...Array(2).fill("no_bautizado")];
const PRIV_M = [...Array(20).fill("bautizado"), ...Array(3).fill("no_bautizado"), ...Array(2).fill("estudiante")];

export function datosPrueba(azar = Math.random, fecha = L.hoyIso()) {
  const lista = [];
  NOMBRES.forEach((n, i) => {
    const sexo = i < 25 ? "H" : "M";
    const privilegio = sexo === "H" ? PRIV_H[i] : PRIV_M[i - 25];
    const h = L.nuevoHermano(`${n} ${APELLIDOS[i % APELLIDOS.length]}`, { sexo, privilegio, lectura: sexo === "H", discurso: sexo === "H" });
    lista.push(h);
  });
  // 1.0.88 etiquetas (padres, jóvenes…) para las partes de la Guía que hablan de eso
  const marcar = (idx, ...e) => idx.forEach((i) => { lista[i].etiquetas = e; });
  marcar([1, 4, 12, 18, 27, 30, 33, 38], "padres", "casado");
  marcar([22, 23, 44, 47], "joven");
  marcar([5, 40], "mayor");
  marcar([29, 35], "precursor");
  const hs = { lista, correcciones: {}, dudosos: [] };
  // quién sabe de vídeo y sonido (como en una congregación real, unos pocos)
  for (const h of lista.filter((x) => x.sexo === "H" && x.privilegio !== "no_bautizado").slice(0, 8)) { L.ponerPuesto(h, "video", true); L.ponerPuesto(h, "sonido", true); }
  const hoy = L.partes(fecha);
  const progs = [];
  for (let k = 0; k < 4; k++) {
    const m0 = hoy.m - 1 + k, a = hoy.a + Math.floor(m0 / 12), m = (m0 % 12) + 1;
    const p = L.programaVacio(a, m, "es");
    p.semanas.forEach((s, i) => {
      s.lectura_semanal = `Salmos ${i * 2 + 1}, ${i * 2 + 2}`;
      s.tesoros[0].titulo = "Confía en Jehová en todo momento";
      s.tesoros[2].titulo = `Lectura de la Biblia: Sl ${i * 2 + 1}:1-10`;
      s.maestros = [L.parte("Empiece conversaciones", 3), L.parte("Haga revisitas", 4), L.parte(i % 2 ? "Discurso" : "Haga discípulos", 5)];
      s.vida = [L.parte("Necesidades de la congregación", 15)];
    });
    progs.push(p);
    L.rellenar(p, p.semanas.map((_, i) => i), hs, L.usoPorPersona(progs, []), { roles: L.rolesPorPersona(progs, []), detalle: L.detallePorPersona(progs, []), azar });
  }
  return { app: "Asignaciones", formato: 1, hermanos: hs, programas: Object.fromEntries(progs.map((p) => [`${p.anio}-${String(p.mes).padStart(2, "0")}`, p])), historial: [], servicios: {}, cfg: { congregacion: "Ejemplo" } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.stdout.write(JSON.stringify(datosPrueba()));

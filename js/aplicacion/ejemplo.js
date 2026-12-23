// Datos inventados para el tutorial (no se guardan nunca): hermanos y un mes de programa ya rellenado.
import * as L from "../comun/logica.js";
import * as T from "../territorios/terr.js";
import * as H from "../horas/horas-logica.js";
const HERMANOS = [
    ["Antonio Gómez", "H", "anciano"], ["Daniel Ruiz", "H", "anciano"], ["Pablo Herrera", "H", "anciano"],
    ["Javier Molina", "H", "siervo"], ["Rubén Castillo", "H", "siervo"], ["Marcos Vidal", "H", "siervo"],
    ["Hugo Navarro", "H", "bautizado"], ["Sergio Blasco", "H", "bautizado"], ["Iván Morales", "H", "bautizado"],
    ["Adrián Soler", "H", "bautizado"], ["Óscar Prieto", "H", "bautizado"], ["Lucas Ferrer", "H", "no_bautizado"],
    ["Ana Gómez", "M", "bautizado"], ["Lucía Ruiz", "M", "bautizado"], ["Marta Herrera", "M", "bautizado"],
    ["Elena Molina", "M", "bautizado"], ["Sara Castillo", "M", "bautizado"], ["Carmen Vidal", "M", "bautizado"],
    ["Rosa Navarro", "M", "bautizado"], ["Paula Blasco", "M", "no_bautizado"], ["Nuria Soler", "M", "no_bautizado"],
    ["Laura Prieto", "M", "estudiante"],
];
export function datosEjemplo(idioma = "es") {
    const va = idioma === "va";
    const lista = HERMANOS.map(([nombre, sexo, privilegio]) => L.nuevoHermano(nombre, { sexo, privilegio, lectura: sexo === "H", discurso: sexo === "H" }));
    lista.find((h) => h.nombre === "Óscar Prieto").activo = false; // uno «de momento no»
    const hs = { lista, correcciones: {}, dudosos: [] };
    const hoy = L.partes(L.hoyIso());
    const p = L.programaVacio(hoy.a, hoy.m, idioma);
    const titulos = va
        ? [["Confia en Jehovà", "Fes una revisita", "Fes deixebles", "Discurs"], ["Necessitats de la congregació"]]
        : [["Confía en Jehová en todo momento", "Haga revisitas", "Haga discípulos", "Discurso"], ["Necesidades de la congregación"]];
    p.semanas.forEach((s, i) => {
        s.lectura_semanal = va ? `Salms ${i * 2 + 1}, ${i * 2 + 2}` : `Salmos ${i * 2 + 1}, ${i * 2 + 2}`;
        s.canciones = [String(10 + i * 7), String(40 + i * 5), String(120 + i * 3)];
        s.tesoros[0].titulo = titulos[0][0];
        s.tesoros[2].titulo = (va ? "Lectura de la Bíblia: Sl " : "Lectura de la Biblia: Sl ") + `${i * 2 + 1}:1-10`;
        s.maestros = [L.parte(va ? "Inicia una conversació" : "Empiece conversaciones", 3), L.parte(titulos[0][1], 4),
            L.parte(i % 2 ? titulos[0][3] : titulos[0][2], 5)];
        s.vida = [L.parte(titulos[1][0], 15)];
    });
    const progs = [p];
    L.rellenar(p, p.semanas.map((_, i) => i), hs, L.usoPorPersona(progs, []), { roles: L.rolesPorPersona(progs, []), detalle: L.detallePorPersona(progs, []) });
    // que en la semana actual haya algún aviso que enseñar
    const s0 = p.semanas[Math.min(1, p.semanas.length - 1)];
    if (s0)
        s0.oracion_final = s0.presidente;
    // servicios: algunos llevan audio y leen La Atalaya; el resto, lo de por defecto
    for (const n of ["Hugo Navarro", "Sergio Blasco", "Javier Molina"]) {
        L.ponerPuesto(lista.find((h) => h.nombre === n), "sonido", true);
        L.ponerPuesto(lista.find((h) => h.nombre === n), "video", true);
    }
    for (const n of ["Daniel Ruiz", "Rubén Castillo", "Iván Morales"])
        L.ponerPuesto(lista.find((h) => h.nombre === n), "atalaya", true);
    const servicios = {};
    L.rellenarServicios(p.semanas.map((s) => s.fecha), servicios, (f) => p.semanas.find((s) => s.fecha === f), hs, {}, () => 0.5);
    // territorios: unos entregados (uno hace mucho) y otros libres
    const terr = T.vacio();
    for (let n = 1; n <= 12; n++)
        T.territorio(terr, n).ultima = L.masDias(L.hoyIso(), -40 * n);
    T.entregar(terr, 3, "Ana Gómez", L.masDias(L.hoyIso(), -20));
    T.entregar(terr, 7, "Hugo Navarro", L.masDias(L.hoyIso(), -150));
    lista.find((h) => h.nombre === "Rosa Navarro").sin_app = true;
    // horas: unos ya han informado y otros no; tres precursores
    const horas = H.vaciasCongregacion(), mesH = H.mesInforme(L.hoyIso());
    for (const [n, s] of [["Marta Herrera", "reg"], ["Lucía Ruiz", "reg"], ["Hugo Navarro", "aux30"]])
        H.ponerServicio(horas, n, H.anioServicio(mesH).meses[0], s, false);
    lista.slice(0, 14).forEach((h, i) => H.apuntar(horas, h.nombre, mesH, { p: true, c: i % 4 === 0 ? 1 : 0, ...(H.servicioDe(horas, h.nombre, mesH) === "pub" ? {} : { h: 52 - i }) }));
    return { territorios: terr, horas, hermanos: hs, programas: { [`${p.anio}-${String(p.mes).padStart(2, "0")}`]: p }, historial: [], servicios };
}

// Arranque de la app: datos, idioma, navegación, actualizaciones y avisos de errores.
import * as S from "./store.js";
import { t, ponerIdioma, idiomaActual } from "./i18n.js";
import { recordarDeAtril } from "./comun/catalogo-cong.js";
import { listaCongregaciones, segmentoIdioma } from "./comun/elegir-cong.js";
import { el, esc, ico, toast, dialogo, $, $$, ANCHO_MOVIL, ANCHO_BARRA, esMovil, conBarraAbajo, compactarBarra, soltarAcoplado, trasAtras } from "./ui.js";
import { VERSION, ACCESO, OPINIONES, OPINIONES_LISTO } from "./config.js";
import { paginaReunion } from "./reunion.js";
import { paginaFinde, pasarAServicios } from "./reunion/finde.js";
import { paginaVer } from "./reunion/ver-reunion.js";
import { paginaModo } from "./reunion/pagina-modo.js";
import * as Sem from "./reunion/semanas.js";
import { reunionActual } from "./reunion/semana-movil.js";
import { paginaHojitas } from "./hojitas.js";
import { paginaHermanos } from "./hermanos.js";
import { paginaEquilibrio } from "./equilibrio.js";
import { paginaCoordinacion } from "./coordinacion.js";
import { paginaEstadisticas } from "./estadisticas.js";
import { paginaGrupos } from "./hermanos/grupos.js";
import { paginaMisHoras } from "./horas/mis-horas.js";
import { paginaHoras } from "./horas/horas-congregacion.js";
import { montarHoras } from "./datos/nube-horas.js";
import { paginaDiscursos } from "./discursos.js";
import { paginaPpoc } from "./predicacion/ppoc.js";
import { paginaAdmin } from "./admin.js";
import { paginaServicios } from "./servicios.js";
import { paginaEventos } from "./eventos.js";
import { paginaTerritorios } from "./territorios.js";
import { bandaRecordatorios } from "./recordatorios.js";
import { aplicarTema, modoElegido, hayModo, ponerModo, MODOS } from "./tema.js";
import { sincronizar } from "./semanas.js";
import { paginaMas, abrirApartados } from "./mas.js";
import { paginaInicio, pendientesPorPagina } from "./inicio.js";
import * as Tutorial from "./tutorial.js";
import { bienvenida, botonesIdioma, ladoMarca, opcionesPortada } from "./aplicacion/bienvenida.js";
import { casillasCuenta } from "./aplicacion/textos-legales.js";
import * as N from "./nube.js";
import { paginaEnLinea, textoEstado, cajaCodigoNuevo, congregacionCreada, pedirSalir } from "./enlinea.js";
import { montarBloqueo } from "./pin.js";
import { leToca } from "./aplicacion/lo-mio.js";
// ---------------------------------------------------------------- errores: se guardan para el informe
window.addEventListener("error", (e) => {
    S.registrarError(e.error || e.message, "pantalla " + location.hash);
    avisarError();
});
window.addEventListener("unhandledrejection", (e) => {
    S.registrarError(e.reason, "pantalla " + location.hash);
    avisarError();
});
/** 1.0.84 Los errores van sin nombres de hermanos: si alguno aparece en el texto, se cambia por «[nombre]». */
export function sinNombres(txt) {
    let r = String(txt || "");
    const ns = S.datos.hermanos.lista.flatMap((h) => [h.nombre, ...String(h.nombre || "").split(/\s+/).filter((w) => w.length > 3)]).filter(Boolean)
        .sort((a, b) => b.length - a.length);
    for (const n of ns)
        r = r.split(n).join("[nombre]");
    return r.replace(/\+?\d[\d\s]{7,}\d/g, "[teléfono]");
}
let ultimoAviso = 0;
function avisarError() {
    if (Date.now() - ultimoAviso < 8000)
        return;
    ultimoAviso = Date.now();
    toast(t("Algo no ha ido bien."), { error: true, ...(OPINIONES_LISTO ? { accion: { texto: t("Avisar"), fn: () => abrirFeedback(true) } } : {}) });
}
window.addEventListener("sin-espacio", () => toast(t("No queda espacio para guardar. Haz una copia de seguridad."), { error: true }));
// ---------------------------------------------------------------- páginas
const PAGINAS = {
    inicio: { titulo: "Esta semana", corto: "Semana", icono: "inicio", fn: paginaInicio },
    // 1.0.177: para las dos reuniones; justo debajo de «Esta semana» y sin grupo (lo pidió el dueño)
    modo: { titulo: "Modo reunión", corto: "Modo", icono: "modo", fn: paginaModo, movil: false },
    // Preparar: primero las reuniones y lo que cuelga de ellas; después, la predicación (1.0.166)
    // 1.0.143: las dos reuniones, cada una en su apartado
    reunion: { titulo: "Reunión entre semana", corto: "Reunión", icono: "reunion", fn: paginaReunion },
    finde: { titulo: "Reunión fin de semana", corto: "Finde", icono: "atalaya", fn: paginaFinde, movil: false },
    discursos: { titulo: "Discursos", icono: "discurso", fn: paginaDiscursos, movil: false },
    servicios: { titulo: "Servicios", icono: "servicios", fn: paginaServicios },
    hojitas: { titulo: "Hojitas", icono: "hojitas", fn: paginaHojitas },
    ppoc: { titulo: "Predicación pública", corto: "PPOC", icono: "carrito", fn: paginaPpoc, movil: false },
    territorios: { titulo: "Territorios", icono: "mapa", fn: paginaTerritorios },
    // Congregación: las personas, lo que cambia las semanas y, al final, los resúmenes
    hermanos: { titulo: "Hermanos", icono: "hermanos", fn: paginaHermanos },
    grupos: { titulo: "Grupos", icono: "grupos", fn: paginaGrupos, movil: false }, // 1.0.150
    horas: { titulo: "Horas", icono: "reloj", fn: paginaHoras, movil: false }, // 1.0.156
    eventos: { titulo: "Eventos", icono: "estrella", fn: paginaEventos },
    equilibrio: { titulo: "Equilibrio", icono: "balanza", fn: paginaEquilibrio, movil: false },
    // Coordinación y Estadísticas van SIEMPRE las últimas, justo encima de «Más» (lo pidió el dueño):
    // un apartado nuevo se pone encima de ellas, aquí y en «Todos los apartados» de mas.ts.
    coordinacion: { titulo: "Coordinación", icono: "grafica", fn: paginaCoordinacion, movil: false },
    estadisticas: { titulo: "Estadísticas", icono: "barras", fn: paginaEstadisticas, movil: false },
    mas: { titulo: "Más", icono: "mas", fn: paginaMas },
    // 1.0.166: lo personal, abajo del todo, en su propio grupo (lo pidió el dueño)
    mishoras: { titulo: "Mis horas", icono: "horas", fn: paginaMisHoras, movil: false }, // 1.0.156 lo de cada uno: lo ven todos
    enlinea: { titulo: "En línea", icono: "nube", fn: paginaEnLinea, movil: false },
    admin: { titulo: "Administración de Atril", icono: "candado", fn: paginaAdmin, movil: false }, // 1.0.96 (solo se llega desde Más)
};
// ---------------------------------------------------------------- perfil: qué hace cada uno con la app
// 1.0.181: «pags» es lo que cambia; «ver», lo de otra tarea que le sirve, solo para leerlo (paginaVer). La reunión de la semana la ven todos en «Esta semana».
// (en la congregación, uno prepara la reunión, otro hace las hojitas y otro los servicios: cada uno ve solo lo suyo)
export const PERFILES = {
    todo: { titulo: "Todo", texto: "Reunión, hojitas, servicios, territorios, discursos, predicación pública y horas.", icono: "estrella", color: "#2f5bd3",
        pags: ["inicio", "reunion", "finde", "modo", "hojitas", "servicios", "territorios", "hermanos", "grupos", "eventos", "equilibrio", "discursos", "ppoc", "horas", "coordinacion", "estadisticas", "mas"] },
    reunion: { titulo: "Preparo el programa de la reunión", texto: "Pongo quién hace cada parte y saco el PDF del programa.", icono: "reunion", color: "#2c5aa0",
        pags: ["inicio", "reunion", "finde", "modo", "eventos", "hermanos", "grupos", "equilibrio", "coordinacion", "estadisticas", "mas"], ver: ["servicios", "discursos"] },
    hojitas: { titulo: "Hago las hojitas y los recordatorios", texto: "Añado el PDF del programa ya hecho, mando las hojitas y recuerdo las asignaciones.", icono: "hojitas", color: "#2c7a4b",
        // 1.0.181: sin la reunión de fin de semana, que no lleva hojitas (lo pidió el dueño)
        pags: ["inicio", "hojitas", "reunion", "modo", "hermanos", "grupos", "mas"] },
    servicios: { titulo: "Hago los servicios", texto: "Acomodadores, micros, vídeo, sonido, plataforma, oración y lectura de La Atalaya.", icono: "servicios", color: "#a8770f",
        pags: ["inicio", "servicios", "modo", "hermanos", "equilibrio", "mas"], ver: ["reunion"] },
    territorios: { titulo: "Llevo los territorios", texto: "Entrego y recojo los territorios, mando los mapas y saco el S-13.", icono: "mapa", color: "#6b4f2a",
        pags: ["inicio", "territorios", "mas"] },
    // 1.0.111: discursos y predicación pública son tareas aparte (antes iban con la reunión, las hojitas y los servicios)
    discursos: { titulo: "Llevo los discursos públicos", texto: "Bosquejos, oradores de la congregación y de fuera, y quién da cada discurso.", icono: "discurso", color: "#6d2e5b",
        pags: ["inicio", "discursos", "finde", "modo", "hermanos", "grupos", "mas"], ver: ["eventos"] },
    ppoc: { titulo: "Organizo la predicación pública", texto: "Turnos y zonas de los carritos, quién sale cada día y el PDF del mes.", icono: "carrito", color: "#c2410c",
        pags: ["inicio", "ppoc", "hermanos", "grupos", "mas"] },
    horas: { titulo: "Llevo las horas de la congregación", texto: "Quién ha informado cada mes, las horas de los precursores y los totales.", icono: "reloj", color: "#0e7490", // 1.0.156
        pags: ["inicio", "horas", "hermanos", "grupos", "mas"] },
};
const TAREAS = N.TAREAS;
// 1.0.49: quien lo hacía todo, ahora también lleva los territorios (lo puede quitar en «Más › Qué hago en la app»)
function migrarTerritorios() {
    const c = S.datos.cfg;
    if (c.mig_terr)
        return;
    c.mig_terr = true;
    const l = Array.isArray(c.perfiles) ? c.perfiles : [];
    if (c.perfil === "todo" || ["reunion", "hojitas", "servicios"].every((k) => l.includes(k))) {
        c.perfiles = [...TAREAS];
        c.perfil = "todo";
    }
    S.guardar("cfg");
}
/** 1.0.111 Discursos y Predicación pública pasan a ser tareas aparte. En este dispositivo, quien ya los veía
 * (con la reunión, las hojitas o los servicios) los sigue viendo; los puede quitar en «Qué hago en la app». */
function migrarTareasNuevas() {
    const c = S.datos.cfg;
    if (c.mig_tareas2)
        return;
    c.mig_tareas2 = true;
    const l = Array.isArray(c.perfiles) ? c.perfiles.filter((k) => TAREAS.includes(k)) : [];
    if (c.perfil === "todo")
        c.perfiles = [...TAREAS];
    else if (l.some((k) => ["reunion", "hojitas", "servicios"].includes(k))) {
        c.perfiles = TAREAS.filter((k) => l.includes(k) || k === "discursos" || k === "ppoc");
        if (c.perfiles.length === TAREAS.length)
            c.perfil = "todo";
    }
    S.guardar("cfg");
}
/** Las tareas elegidas (se pueden elegir varias). */
export function misTareas() {
    const perm = N.misPermisos(); // en línea, lo que me deja hacer el responsable
    if (perm)
        return perm.filter((k) => TAREAS.includes(k));
    const c = S.datos.cfg;
    if (c.perfil === "todo")
        return [...TAREAS];
    const l = Array.isArray(c.perfiles) ? c.perfiles.filter((k) => TAREAS.includes(k)) : [];
    if (l.length)
        return l;
    return PERFILES[c.perfil] && c.perfil !== "todo" && c.perfil !== "varios" ? [c.perfil] : [...TAREAS];
}
/** Una sola palabra para lo elegido: la tarea si es una, «todo» si son todas, «varios» si son dos. */
export const perfil = () => { const l = misTareas(); return l.length === 1 ? l[0] : l.length === TAREAS.length ? "todo" : "varios"; };
/** ¿Ese apartado es de mi tarea? (lo puedo cambiar) */
export const cambio = (pag) => pag === "mishoras" || misTareas().some((k) => PERFILES[k].pags.includes(pag));
/** ¿Me sale ese apartado? (para cambiarlo o solo para leerlo) */
export const veo = (pag) => cambio(pag) || misTareas().some((k) => PERFILES[k].ver?.includes(pag));
/** El texto de lo que hace alguien: «Preparo el programa… · Hago los servicios». */
export const textoTareas = (v = perfil()) => {
    const l = v === "todo" ? ["todo"] : String(v).split("+").filter((k) => PERFILES[k]);
    return (l.length ? l : ["todo"]).map((k) => t(PERFILES[k].titulo)).join(" · ");
};
/** Guarda lo que hace cada uno (aquí y, si está en línea, en su congregación). */
export function guardarTareas(l) {
    if (N.mandaOtro())
        return; // 1.0.171: lo decide el responsable; aquí solo se puede pedir (N.pedirTareas)
    S.datos.cfg.perfiles = l;
    S.datos.cfg.perfil = l.length === 1 ? l[0] : l.length === TAREAS.length ? "todo" : "varios";
    S.guardar("cfg");
    N.cambiarMiPerfil(l.length === TAREAS.length ? "todo" : l.join("+")).catch(() => { });
}
export function elegirPerfil({ primeraVez = false } = {}) {
    const pedir = N.puedoPedir(); // 1.0.171: con un responsable, elegir es pedírselo
    if (N.mandaOtro() && !pedir) {
        if (!primeraVez)
            toast(t("Lo que haces en la app lo decide el responsable de tu congregación (Más › En línea)."));
        return Promise.resolve();
    }
    return new Promise((ok) => {
        const cuerpo = el(`<div class="perfiles"><p class="suave" style="margin-top:0">${esc(pedir
            ? t("Elige una o varias. Es una petición: hasta que el responsable la acepte, no cambia nada.") : primeraVez
            ? t("Elige una o varias. Así te enseño solo lo que necesitas; lo puedes cambiar cuando quieras en «Más».")
            : t("Elige una o varias."))}</p></div>`);
        const deTexto = (p) => (p === "todo" ? [...TAREAS] : p.split("+").filter((k) => TAREAS.includes(k)));
        const elegidas = new Set(pedir ? deTexto(N.miPeticion() || (N.esperando() ? "" : misTareas().join("+"))) : S.datos.cfg.perfil ? misTareas() : []);
        const botones = {};
        const pinta = () => {
            for (const k of TAREAS)
                botones[k].classList.toggle("activa", elegidas.has(k));
            botones.todo.classList.toggle("activa", elegidas.size === TAREAS.length);
            listo.disabled = !elegidas.size;
        };
        for (const [k, p] of Object.entries(PERFILES)) {
            const b = el(`<button class="perfil-op"><span class="ini-ico" style="--c:${p.color}">${ico(p.icono)}</span>
        <span class="esp"><b>${esc(t(p.titulo))}</b><span class="suave peq">${esc(t(p.texto))}</span></span><span class="marca-sel">${ico("check")}</span></button>`);
            b.onclick = () => {
                if (k === "todo") {
                    const todas = elegidas.size === TAREAS.length;
                    elegidas.clear();
                    if (!todas)
                        TAREAS.forEach((x) => elegidas.add(x));
                }
                else if (elegidas.has(k))
                    elegidas.delete(k);
                else
                    elegidas.add(k);
                pinta();
            };
            botones[k] = b;
            cuerpo.appendChild(b);
        }
        const listo = el(`<button class="btn acento" data-a="listo" style="width:100%;margin-top:6px">${esc(pedir ? t("Pedírselo al responsable") : t("Listo"))}</button>`);
        cuerpo.appendChild(listo);
        let d;
        listo.onclick = async () => {
            if (pedir) {
                listo.disabled = true;
                try {
                    await N.pedirTareas([...elegidas]);
                    toast(N.miPeticion() ? t("Pedido. El responsable lo tiene que aceptar.") : t("Eso ya lo puedes hacer: no hace falta pedirlo."));
                    d.cerrar(true);
                }
                catch (e) {
                    listo.disabled = false;
                    toast(t(e.message), { error: true });
                }
                return;
            }
            guardarTareas(TAREAS.filter((k) => elegidas.has(k)));
            d.cerrar(true);
        };
        pinta();
        d = dialogo({ titulo: pedir ? t("¿Qué vas a hacer en la congregación?") : t("¿Qué vas a hacer con la app?"), cuerpo, alCerrar: (v) => {
                if (pedir) {
                    refrescar();
                    return ok(v);
                }
                if (!S.datos.cfg.perfil) {
                    S.datos.cfg.perfil = "todo";
                    S.datos.cfg.perfiles = [...TAREAS];
                    S.guardar("cfg");
                }
                montarNavegacion();
                ok(v);
            } });
    });
}
// ---------------------------------------------------------------- 1.0.85 modo: sencillo, normal o avanzado
export const TEXTO_MODOS = {
    sencillo: { titulo: "Sencillo", icono: "persona", color: "#2c7a4b",
        texto: "Letra grande, pocos botones y un menú corto. Lo demás está en «Más opciones» y en «Más». Para quien no se maneja mucho con el móvil o el ordenador." },
    normal: { titulo: "Normal", icono: "inicio", color: "#2b4f9e",
        texto: "Lo de cada día a la vista. Equilibrio y Coordinación están en «Más»." },
    avanzado: { titulo: "Avanzado", icono: "ajustes", color: "#5b3a99",
        texto: "Todo a la vista, con los atajos de teclado. Para quien se maneja bien." },
};
export function elegirModo({ primeraVez = false } = {}) {
    return new Promise((ok) => {
        const cuerpo = el(`<div class="perfiles modos"><p class="suave" style="margin-top:0">${esc(primeraVez
            ? t("Los tres hacen lo mismo; cambia cuántas cosas ves a la vez. Lo puedes cambiar cuando quieras en «Más».")
            : t("Los tres hacen lo mismo; cambia cuántas cosas ves a la vez. Solo en este dispositivo."))}</p></div>`);
        let d;
        for (const k of MODOS) {
            const m = TEXTO_MODOS[k];
            const b = el(`<button class="perfil-op modo-op ${hayModo() && modoElegido() === k ? "activa" : ""}" data-modo="${k}"><span class="ini-ico" style="--c:${m.color}">${ico(m.icono)}</span>
        <span class="esp"><b>${esc(t(m.titulo))}</b><span class="suave peq">${esc(t(m.texto))}</span></span><span class="marca-sel">${ico("check")}</span></button>`);
            b.onclick = () => { ponerModo(k); d.cerrar(k); };
            cuerpo.appendChild(b);
        }
        d = dialogo({ titulo: t("¿Cómo quieres ver Atril?"), cuerpo, alCerrar: (v) => {
                if (!hayModo())
                    ponerModo(primeraVez ? "normal" : modoElegido());
                montarNavegacion();
                pintar();
                ok(v);
            } });
    });
}
export function ir(nombre, sub = "") {
    trasAtras(() => {
        const h = "#" + nombre + (sub ? "/" + sub : "");
        if (location.hash !== h)
            location.hash = h;
        else
            pintar();
    });
}
// 1.0.180: la flecha de «Más», «En línea» y «Administración» vuelve a donde se estaba
const DE_PASO = ["mas", "enlinea", "admin"];
let aqui = "", ultimoApartado = "inicio", origen = "mas";
function apuntarCamino() {
    const h = location.hash.slice(1) || "inicio";
    if (h === aqui)
        return;
    const nombre = h.split("/")[0], antes = aqui.split("/")[0];
    if (!DE_PASO.includes(nombre))
        ultimoApartado = h;
    else if (nombre !== "mas" && antes !== "enlinea" && antes !== "admin")
        origen = aqui || "mas";
    aqui = h;
}
export function botonVolver() {
    const b = el(`<button type="button" class="btn icono" data-a="atras" title="${esc(t("Volver"))}" aria-label="${esc(t("Volver"))}">${ico("izq")}</button>`);
    b.onclick = () => ir(aqui.split("/")[0] === "mas" ? ultimoApartado : origen);
    return b;
}
function pintar() {
    window.__nPinta = (window.__nPinta || 0) + 1; // 1.0.79: para lo que se calcula una vez por pantalla
    apuntarCamino();
    let [nombre, sub] = (location.hash.slice(1) || "inicio").split("/");
    if (!N.esperando() && nombre in PAGINAS && !["mas", "enlinea", "admin"].includes(nombre) && !veo(nombre)) {
        nombre = "inicio";
        sub = "";
    } // 1.0.181: tampoco escribiendo la dirección
    quitarCabecera();
    if (N.esperando() && !["mas", "mishoras"].includes(nombre)) {
        pantallaEsperando();
        return;
    }
    if (N.codigoCambiado() && !["enlinea", "mas", "mishoras"].includes(nombre)) {
        const cont = document.getElementById("pagina");
        cont.innerHTML = "";
        const c = cajaCodigoNuevo();
        c.classList.add("esperando");
        cont.appendChild(c);
        return;
    }
    const p = PAGINAS[nombre] || PAGINAS.inicio;
    for (const b of document.querySelectorAll("[data-pag]"))
        b.classList.toggle("activa", /** @type {HTMLElement} */ b.dataset.pag === (PAGINAS[nombre] ? nombre : "inicio"));
    document.body.dataset.pag = PAGINAS[nombre] ? nombre : "inicio";
    // 1.0.166: en el iPad el menú no cabe entero: el apartado abierto, siempre a la vista
    const nav = document.getElementById("nav"), enNav = nav?.querySelector(".activa");
    if (nav && enNav && nav.scrollHeight > nav.clientHeight) {
        const r = enNav.getBoundingClientRect(), rn = nav.getBoundingClientRect();
        if (r.top < rn.top || r.bottom > rn.bottom - 24)
            nav.scrollTop += r.top - rn.top - (rn.height - r.height) / 2;
    }
    marcarPestanaMas(PAGINAS[nombre] ? nombre : "inicio");
    const cont = document.getElementById("pagina");
    soltarAcoplado();
    cont.innerHTML = "";
    bandaActualizacion(cont);
    try {
        pasarAServicios();
        sincronizar();
    }
    catch (e) {
        S.registrarError(e, "sincronizar semanas");
    }
    // en el móvil, el aviso de recordatorios solo sale en Inicio (en las demás pantallas estorbaba)
    // 1.0.75: en «Esta semana» tampoco (los recordatorios ya son uno de sus pasos)
    // 1.0.86: y solo en Hojitas (en todos los apartados liaba)
    if (nombre === "hojitas" && veo("hojitas") && !conBarraAbajo()) {
        try {
            bandaRecordatorios(cont);
        }
        catch (e) {
            S.registrarError(e, "banda recordatorios");
        }
    }
    numerosMenu();
    try {
        if (cambio(nombre) || !veo(nombre))
            p.fn(cont, sub || "");
        else
            paginaVer(cont, nombre);
        iconoTitulo(cont, PAGINAS[nombre] ? nombre : "inicio", sub);
        const barra = $$(":scope > .barra", cont).find((b) => b.querySelector(".titulo-pag"));
        if (barra)
            compactarBarra(barra, cont);
        cabeceraMovil(PAGINAS[nombre] ? nombre : "inicio", cont, sub);
    }
    catch (e) {
        S.registrarError(e, "pintar " + nombre);
        cont.appendChild(el(`<div class="carta pad"><h2>${esc(t("Algo no ha ido bien."))}</h2>
      <p class="suave">${esc(t("Avísame y lo arreglo lo antes posible."))}</p></div>`));
        avisarError();
    }
    window.scrollTo(0, 0);
}
/** 1.0.186 En el teléfono, todo lo de arriba va en la cabecera azul: volver, el nombre (o la fecha de la reunión), el Modo
 *  reunión, «⋯» con las opciones y, debajo, las pestañas de la reunión o los días de la semana. */
function quitarCabecera() {
    document.getElementById("cab-titulo")?.remove();
    document.getElementById("cab-extra")?.remove();
    document.body.classList.remove("cab-propia");
}
const DE_REUNION = ["reunion", "finde", "servicios", "hojitas"];
function cabeceraMovil(nombre, cont, sub = "") {
    if (!esMovil())
        return;
    const cab = document.querySelector(".cabecera"), agenda = nombre === "inicio";
    const p = PAGINAS[nombre], c = el(`<div class="cab-titulo" id="cab-titulo"></div>`);
    const suya = cont.querySelector(".barra > [data-a=atras]"); // «Más» y «En línea» vuelven a donde se estaba
    if (suya || (!agenda && !pestanasMovil().includes(nombre))) {
        const b = suya || botonVolver();
        if (!suya)
            b.onclick = () => ir(sub === "sustituciones" ? nombre : "inicio");
        c.appendChild(b);
    }
    const nav = cont.querySelector(".nav-sem[data-titulo]");
    if (nav) {
        c.append(nav);
        cont.append(pieSemanas(nav, agenda));
    }
    else
        c.append(el(`<span class="cab-ico">${ico(p.icono)}</span>`), el(`<b>${esc(cont.querySelector(".barra h1")?.textContent?.trim() || t(p.titulo))}</b>`));
    if (nav && DE_REUNION.includes(nombre) && veo("modo")) {
        const { mier, cual } = reunionActual();
        if (!Sem.sinReunion(mier, cual) && (cual === "finde" || Sem.semanaDe(mier))) {
            const m = el(`<button type="button" class="btn" data-a="abrir-modo" title="${esc(t("Modo reunión"))}" aria-label="${esc(t("Modo reunión"))}">${ico("modo")}</button>`);
            m.onclick = () => void import("./reunion/modo-reunion.js").then((M) => M.abrirModoReunion(mier, cual));
            c.appendChild(m);
        }
    }
    const deshacer = cont.querySelector(".barra > [data-a=deshacer]"), mas = cont.querySelector(".lateral-abrir button") || cont.querySelector(".barra > .mas-movil");
    if (deshacer && !cont.querySelector(".lateral [data-a=deshacer]"))
        c.appendChild(deshacer);
    const nuevo = nombre === "hermanos" && cont.querySelector(".barra > [data-a=nuevo]");
    if (nuevo) {
        nuevo.className = "btn";
        nuevo.title = t("Añadir");
        c.appendChild(nuevo);
    }
    if (mas) {
        if (mas.dataset.a === "abrir-opciones") {
            mas.className = "btn";
            mas.innerHTML = ico("mas");
            mas.title = t("Más opciones");
            mas.setAttribute("aria-label", t("Más opciones"));
        }
        c.appendChild(mas);
        cont.querySelector(".lateral-abrir")?.remove();
    }
    cab.querySelector(".marca").after(c);
    const extra = [...cont.querySelectorAll("[data-cab]")];
    if (extra.length) {
        const x = el(`<div id="cab-extra"></div>`);
        x.append(...extra);
        cab.appendChild(x);
    }
    document.body.classList.add("cab-propia");
    document.body.classList.toggle("de-reunion", !!nav && DE_REUNION.includes(nombre));
}
/** Al final de la reunión, la de antes y la de después (también se pasa deslizando). */
function pieSemanas(nav, agenda) {
    const pie = el(`<div class="pie-semanas ${agenda ? "oculto" : ""}"></div>`);
    for (const [a, txt] of [["ant", t("Semana anterior")], ["sig", t("Semana siguiente")]]) {
        const flecha = nav.querySelector(`:scope > [data-a=${a}]`);
        const b = el(`<button type="button" ${flecha && !flecha.disabled ? "" : "disabled"}>${a === "ant" ? ico("izq") : ""}<span>${esc(txt)}</span>${a === "sig" ? ico("der") : ""}</button>`);
        b.onclick = () => flecha?.click();
        pie.appendChild(b);
    }
    return pie;
}
/** 1.0.68: el icono del apartado, pequeño y con su color, al lado del título. */
function iconoTitulo(cont, nombre, sub) {
    if (nombre === "inicio")
        return;
    const h = cont.querySelector(".barra h1");
    if (!h || h.previousElementSibling?.classList.contains("tit-ico"))
        return;
    const icono = nombre === "mas" && sub === "ajustes" ? "ajustes" : PAGINAS[nombre].icono;
    h.before(el(`<span class="tit-ico" aria-hidden="true">${ico(icono)}</span>`));
    h.parentElement.classList.add("con-ico");
}
/** Entró con el código y el responsable aún no le ha dado permiso. */
function pantallaEsperando() {
    const cont = document.getElementById("pagina");
    cont.innerHTML = "";
    for (const b of $$("[data-pag]"))
        if (b !== document.body)
            b.classList.toggle("activa", b.dataset.pag === "inicio");
    document.body.dataset.pag = "inicio";
    // 1.0.180: sin «En línea» mientras se espera, el código nuevo se escribe aquí
    if (N.codigoCambiado())
        cont.appendChild(cajaCodigoNuevo());
    const pide = N.miPeticion();
    const c = el(`<div class="carta pad esperando">${ico("nube")}<h2>${esc(t("Esperando permiso"))}</h2>
    <p class="suave">${esc(t("Ya has pedido entrar en el espacio de tu congregación. Cuando el responsable te dé permiso, aquí te aparecerá lo que te toca hacer."))}</p>
    ${pide ? `<div class="esp-pide"><b>${esc(t("Has pedido"))}</b><span>${esc(textoTareas(pide))}</span></div>` : ""}
    <p class="suave peq">${esc(t("No hace falta que cierres la app: se pone al día sola."))}</p>
    <div class="botones">${N.puedoPedir() ? `<button class="btn ${pide ? "" : "acento"}" data-a="pedir">${esc(pide ? t("Cambiar lo que pido") : t("Decir qué voy a hacer"))}</button>` : ""}<button class="btn" data-a="ya">${esc(t("Comprobar ahora"))}</button></div>
    <button class="btn enlace peq" data-a="salir">${esc(t("No es mi congregación: salir"))}</button></div>`);
    $("[data-a=ya]", c).onclick = () => N.ahora().catch(() => { });
    $("[data-a=salir]", c).onclick = () => void pedirSalir();
    const bp = $("[data-a=pedir]", c);
    if (bp)
        bp.onclick = () => void elegirPerfil();
    cont.appendChild(c);
}
// el responsable me ha cambiado lo que puedo hacer: la app se pone al día
function aplicarPermisos() {
    let perm = N.misPermisos();
    // 1.0.96: si soy responsable, lo que tengo puesto en línea (antes se quedaba lo de cuando no lo era: si te quitaban
    // permisos y te los volvían a dar como responsable, seguías viendo solo uno)
    if (!perm && N.soyResponsable() === true) {
        const p = (N.info().conf || {}).perfil;
        perm = !p || p === "todo" || p === "pendiente" ? [...TAREAS] : p.split("+");
    }
    if (perm) {
        const l = TAREAS.filter((k) => perm.includes(k));
        S.datos.cfg.perfiles = l;
        S.datos.cfg.perfil = l.length === 1 ? l[0] : l.length === TAREAS.length ? "todo" : "varios";
        S.guardar("cfg");
    }
}
// 1.0.156: han llegado horas de otro dispositivo (si hay una ventana abierta, se verá al cerrarla)
window.addEventListener("horas-cambio", () => { if (/^#(mishoras|horas)/.test(location.hash) && !document.querySelector("#capas .velo") && !(document.activeElement instanceof HTMLInputElement))
    refrescar(); });
window.addEventListener("nube-codigo", () => pintar());
window.addEventListener("nube-permisos", (e) => {
    const antes = (e.detail || {}).antes || {};
    aplicarPermisos();
    montarNavegacion();
    pintar();
    if (antes.perfil === "pendiente" && !N.esperando())
        toast(t("El responsable ya te ha dado permiso."));
    else if (antes.perfil !== undefined && N.mandaOtro())
        toast(t("El responsable ha cambiado lo que puedes hacer en la app."));
});
// 1.0.171: mi petición ha cambiado (o me han contestado) · al responsable: alguien pide hacer algo
window.addEventListener("nube-pide", (e) => {
    if (e.detail?.contestada)
        toast(t("El responsable ha visto tu petición y lo deja como estaba."));
    refrescarCuandoSePueda();
});
window.addEventListener("nube-peticiones", (e) => {
    const nuevas = e.detail?.nuevas || [];
    if (nuevas.length)
        toast(nuevas.length === 1 ? t("{n} espera tu permiso. Míralo en «En línea».", { n: nuevas[0].nombre || "?" }) : t("{n} personas esperan tu permiso. Míralo en «En línea».", { n: nuevas.length }));
    refrescarCuandoSePueda();
});
for (const ancho of [ANCHO_MOVIL, ANCHO_BARRA])
    window.matchMedia(ancho).addEventListener("change", () => { if (document.getElementById("pagina").childElementCount) {
        montarNavegacion();
        refrescar();
    } });
// 1.0.166: en el móvil y el iPad, se pasa de semana deslizando el programa con el dedo
{
    let x0 = 0, y0 = 0, vale = false;
    const pag = document.getElementById("pagina");
    pag.addEventListener("touchstart", (e) => {
        const d = e.touches[0];
        // desde el borde no: es el gesto de «atrás» del iPhone y de Android
        vale = e.touches.length === 1 && d.clientX > 28 && d.clientX < window.innerWidth - 28 && !!e.target.closest(".prog-semana, .sm-semana, .semanas-hojitas");
        x0 = d.clientX;
        y0 = d.clientY;
    }, { passive: true });
    pag.addEventListener("touchend", (e) => {
        if (!vale)
            return;
        vale = false;
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) / 2)
            return;
        const flecha = document.querySelector(`.nav-sem [data-a=${dx < 0 ? "sig" : "ant"}]`);
        if (flecha)
            return flecha.click();
        const act = pag.querySelector(".semana-nav .activa");
        const otra = (dx < 0 ? act?.nextElementSibling : act?.previousElementSibling);
        otra?.click();
    }, { passive: true });
}
export function refrescar() {
    const y = window.scrollY;
    pintar();
    window.scrollTo(0, y);
}
/** 1.0.85 Qué apartados salen en el menú según el modo (los demás siguen en «Más › Todos los apartados»). */
export function enMenu(k) {
    const m = modoElegido();
    if (m === "avanzado" || k === "inicio" || k === "mas" || k === "mishoras" || k === "modo")
        return true;
    if (m === "normal")
        return !["equilibrio", "coordinacion", "enlinea"].includes(k);
    return k === "hermanos" || misTareas().includes(k);
}
/** Las pestañas de abajo en el móvil (cinco, o hasta seis si las elige, con «Más» al final). */
export function pestanasMovil() {
    if (N.esperando())
        return ["inicio", "mishoras", "mas"]; // 1.0.177: «Mis horas», también mientras se espera el permiso
    // 1.0.186: en el teléfono, solo la agenda, los hermanos y «Más»; quien lleva territorios, discursos… tiene también el suyo
    if (esMovil() && !pestanasElegidas()) {
        const l = misTareas(), suyos = l.length === TAREAS.length ? [] : l.filter((k) => ["territorios", "discursos", "ppoc", "horas"].includes(k)).slice(0, 2);
        return ["inicio", ...suyos, ...(veo("hermanos") && suyos.length < 2 ? ["hermanos"] : []), "mas"];
    }
    // 1.0.126: los que eligió para la barra de abajo («Cambiar la barra de abajo», en la hoja de «Más»)
    const elegidas = pestanasElegidas();
    if (elegidas)
        return ["inicio", ...elegidas.filter((k) => k !== "inicio" && k !== "mas" && PAGINAS[k] && veo(k))
                .slice(0, modoElegido() === "sencillo" ? 2 : 4), "mas"];
    // 1.0.85 en «sencillo», como mucho 4 pestañas grandes: Semana, lo tuyo y Más
    if (modoElegido() === "sencillo")
        return [...new Set(["inicio", ...misTareas()])].filter((k) => PAGINAS[k] && veo(k)).slice(0, 3).concat("mas");
    const orden = ["inicio", ...misTareas(), "hermanos", "eventos"];
    const l = [...new Set(orden)].filter((k) => PAGINAS[k] && (PAGINAS[k].movil !== false || misTareas().includes(k)) && k !== "mas" && veo(k));
    return [...l.slice(0, 5), "mas"];
}
/** 1.0.126 Los apartados que eligió para la barra de abajo del móvil (sin Semana ni Más), o null si no ha elegido. */
// 1.0.186: en el teléfono se apunta aparte: lo elegido para la barra de antes no vale para la agenda
const claveBarra = () => (esMovil() ? "asig.barra_movil" : "asig.pestanas");
export function pestanasElegidas() {
    try {
        const l = JSON.parse(localStorage.getItem(claveBarra()) || "null");
        return Array.isArray(l) ? l.filter((k) => typeof k === "string") : null;
    }
    catch {
        return null;
    }
}
export function elegirPestanas(l) {
    if (l)
        localStorage.setItem(claveBarra(), JSON.stringify(l));
    else
        localStorage.removeItem(claveBarra());
    montarNavegacion();
    pintar();
}
/** 1.0.126 En el móvil, si el apartado abierto no está abajo (Discursos, Predicación pública…), «Más» se pone con su nombre. */
function marcarPestanaMas(nombre) {
    const b = document.querySelector("#pestanas [data-pag=mas]");
    if (!b)
        return;
    const P = PAGINAS;
    // 1.0.186: en el teléfono, el nombre ya está arriba; aquí solo se marca de dónde se viene
    if (esMovil()) {
        const suyo = document.querySelector(`#pestanas [data-pag="${nombre}"]`);
        if (!suyo)
            document.querySelector(`#pestanas [data-pag=${DE_REUNION.includes(nombre) || nombre === "modo" ? "inicio" : "mas"}]`)?.classList.add("activa");
        return;
    }
    const fuera = !!P[nombre] && nombre !== "mas" && !document.querySelector(`#pestanas [data-pag="${nombre}"]`);
    if ((b.dataset.actual || "") === (fuera ? nombre : "")) {
        if (fuera)
            b.classList.add("activa");
        return;
    }
    const p = fuera ? P[nombre] : P.mas;
    const n = b.querySelector(".nav-n");
    b.innerHTML = `${ico(p.icono)}<span class="pest-txt">${esc(t(p.corto || p.titulo))}</span>`;
    if (n)
        b.appendChild(n);
    b.dataset.actual = fuera ? nombre : "";
    // con el color de ese apartado (lo tiene <body data-pag>)
    const cs = getComputedStyle(document.body);
    for (const v of ["--pc", "--pcl"]) {
        if (fuera)
            b.style.setProperty(v, cs.getPropertyValue(v));
        else
            b.style.removeProperty(v);
    }
    if (fuera)
        b.classList.add("activa");
}
/** Grupo de cada apartado en el menú lateral y en «Todos los apartados». */
export function grupoMenu(k) {
    if (k === "mishoras")
        return "Personal";
    if (["reunion", "finde", "hojitas", "servicios", "territorios", "discursos", "ppoc"].includes(k))
        return "Preparar";
    if (["hermanos", "grupos", "eventos", "equilibrio", "horas", "coordinacion", "estadisticas"].includes(k))
        return "Congregación";
    return "";
}
const tituloMenu = (k, p) => (k === "inicio" && esMovil() && !N.esperando() ? { ...p, titulo: "Agenda", corto: "Agenda", icono: "calendario" } : k === "inicio" && N.esperando() ? { ...p, titulo: "Inicio", corto: "Inicio" } : p);
function montarNavegacion() {
    const nav = document.getElementById("nav"), pest = document.getElementById("pestanas");
    nav.innerHTML = "";
    pest.innerHTML = "";
    const vis = Object.entries(PAGINAS).filter(([k]) => (N.esperando() ? ["inicio", "mas", "mishoras"].includes(k) : veo(k) && enMenu(k)))
        // 1.0.180: esperando, el primero es «Inicio» (ahí pone qué ha pedido), no la semana
        .map(([k, p]) => [k, tituloMenu(k, p)]);
    // 1.0.75: en el ordenador, el menú va a la izquierda, por grupos
    document.body.classList.toggle("en-espera", N.esperando());
    let puesto = {};
    for (const [k, p] of vis) {
        const gk = grupoMenu(k);
        if (gk && !puesto[gk]) {
            puesto[gk] = 1;
            nav.appendChild(el(`<div class="nav-grupo">${esc(t(gk))}</div>`));
        }
        const b1 = el(`<button data-pag="${k}" title="${esc(t(p.titulo))}" class="${k === "mas" ? "derecha" : ""}"><span class="nav-ico">${ico(p.icono)}</span><span class="nav-largo">${esc(t(p.titulo))}</span><span class="nav-n punto oculto" role="img" aria-label="${esc(t("Falta algo"))}"></span></button>`);
        b1.addEventListener("click", () => ir(k));
        nav.appendChild(b1);
    }
    // en el móvil: Inicio, tus tareas y, si queda sitio, Hermanos y Eventos; lo demás, en «Más»
    for (const k of pestanasMovil()) {
        const p = tituloMenu(k, PAGINAS[k]);
        const b2 = el(`<button data-pag="${k}">${ico(p.icono)}<span class="pest-txt">${esc(t(p.corto || p.titulo))}</span><span class="nav-n punto oculto" role="img" aria-label="${esc(t("Falta algo"))}"></span></button>`);
        // 1.0.126: «Más» abre la hoja con todos los apartados (Discursos, Predicación pública…) a un toque
        b2.addEventListener("click", () => (k === "mas" && !N.esperando() ? abrirApartados() : ir(k)));
        pest.appendChild(b2);
    }
    document.getElementById("congre").textContent = S.datos.cfg.congregacion
        ? t("Congregación {c}", { c: S.datos.cfg.congregacion }) : t("Vida y Ministerio");
}
/** En el menú, un punto rojo donde falta algo (1.0.177: sin números). */
function numerosMenu() {
    const r = N.esperando() ? {} : pendientesPorPagina();
    // 1.0.186: en el teléfono, lo de las reuniones se ve en la agenda; lo de los demás apartados, en «Más»
    if (esMovil())
        r.mas = Object.keys(r).some((k) => r[k] && !DE_REUNION.includes(k) && !pestanasMovil().includes(k));
    for (const b of document.querySelectorAll(".nav [data-pag], .pestanas [data-pag]")) {
        const s = b.querySelector(".nav-n");
        if (!s)
            continue;
        const x = r[ /** @type {HTMLElement} */b.dataset.pag];
        s.classList.toggle("oculto", !x);
    }
}
export function cambiarIdioma(i) {
    S.datos.cfg.idioma = i;
    S.guardar("cfg");
    ponerIdioma(i);
    montarNavegacion();
    pintar();
}
export function rehacerCabecera() {
    montarNavegacion();
    pintar();
}
// ---------------------------------------------------------------- actualizaciones (service worker)
let swEsperando = null;
function bandaActualizacion(cont) {
    if (!swEsperando)
        return;
    const b = el(`<div class="banda">${ico("descargar")}<div class="esp"><b>${esc(t("Hay una versión nueva"))}</b>
    <div class="peq">${esc(t("Se instala en un momento y no se pierde nada."))}</div></div>
    <button class="btn peq">${esc(t("Actualizar"))}</button></div>`);
    $("button", b).addEventListener("click", () => {
        S.guardarYa();
        swEsperando.postMessage("actualizar");
    });
    cont.appendChild(b);
}
// ---------------------------------------------------------------- versión nueva: se avisa en pantalla al entrar
async function novedades() {
    try {
        const r = await fetch(`novedades.json?t=${Date.now()}`, { cache: "no-store" });
        return r.ok ? await r.json() : null;
    }
    catch {
        return null;
    }
}
const vnum = (v) => String(v).split(".").map(Number).reduce((a, n) => a * 1000 + n, 0);
let avisado = false;
export async function avisarVersionNueva() {
    if (avisado || !swEsperando || document.querySelector(".nueva-version"))
        return;
    avisado = true;
    const nov = await novedades();
    const nuevas = nov ? Object.entries(nov.versiones || {}).filter(([v]) => vnum(v) > vnum(VERSION)).sort((a, b) => vnum(b[0]) - vnum(a[0])) : [];
    const ultima = nuevas.length ? nuevas[0][0] : "";
    const puntos = nuevas.flatMap(([, l]) => l[S.datos.cfg.idioma === "va" ? "va" : "es"] || l.es || []).slice(0, 8);
    const cuerpo = el(`<div class="nueva-version"><div class="ico-grande">${ico("estrella")}</div>
    <h2>${esc(ultima ? t("Versión {v} disponible", { v: ultima }) : t("Hay una versión nueva"))}</h2>
    <p class="suave" style="margin:6px 0 0">${esc(t("Se instala en un momento y no se pierde nada."))}</p>
    ${puntos.length ? `<ul>${puntos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`);
    dialogo({ titulo: t("Novedades"), cuerpo, pie: [{ texto: t("Luego") },
            { texto: t("Actualizar ahora"), clase: "acento", accion: (d) => { d.cerrar(); S.guardarYa(); swEsperando.postMessage("actualizar"); } }] });
}
async function registrarSW() {
    if (!("serviceWorker" in navigator) || location.protocol === "file:")
        return;
    try {
        const reg = await navigator.serviceWorker.register("sw.js");
        const vigilar = (w) => {
            if (!w)
                return;
            w.addEventListener("statechange", () => {
                if (w.state === "installed" && navigator.serviceWorker.controller) {
                    swEsperando = w;
                    refrescar();
                    avisarVersionNueva();
                    if (document.hidden)
                        reg.active?.postMessage("avisar-version");
                }
            });
        };
        if (reg.waiting && navigator.serviceWorker.controller) {
            swEsperando = reg.waiting;
            setTimeout(avisarVersionNueva, 800);
        }
        reg.addEventListener("updatefound", () => vigilar(reg.installing));
        let recargando = false;
        const habiaVersion = !!navigator.serviceWorker.controller; // la primera vez no es una actualización
        navigator.serviceWorker.addEventListener("controllerchange", () => {
            if (recargando || !habiaVersion)
                return;
            recargando = true;
            sessionStorage.setItem("asig.recien-actualizada", "1");
            location.reload();
        });
        // se mira si hay versión nueva al abrir y cada vez que se vuelve a la app
        document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && reg.update().catch(() => { }));
        setInterval(() => reg.update().catch(() => { }), 30 * 60 * 1000);
    }
    catch (e) {
        S.registrarError(e, "service worker");
    }
}
// ---------------------------------------------------------------- avisar de un error o sugerencia
export function abrirFeedback(porError = false) {
    const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 10px">${esc(t("Cuéntame qué ha pasado o qué te gustaría que tuviera la app. Lo reviso y, cuando esté arreglado, te llegará la actualización sola."))}</p>
    <div class="segmento" style="margin-bottom:10px">
      <button data-tipo="error" class="${porError ? "activa" : ""}">${esc(t("Un error"))}</button>
      <button data-tipo="idea" class="${porError ? "" : "activa"}">${esc(t("Una sugerencia"))}</button>
    </div>
    <textarea placeholder="${esc(t("Por ejemplo: al importar la Guía de marzo no salen las canciones…"))}"></textarea>
    <label class="check peq"><input type="checkbox" checked> ${esc(t("Incluir detalles técnicos (versión, móvil y errores; sin nombres de hermanos)"))}</label>
    <label class="campo op-contacto"><span>${esc(t("Tu nombre o tu correo, si quieres respuesta (opcional)"))}</span><input type="text" maxlength="120" autocomplete="email"></label>
    <p class="suave peq op-aviso">${esc(t("Llega por correo a quien lleva Atril. No escribas nombres ni datos de otros hermanos."))}</p>
    <p class="op-estado peq" role="status" hidden></p>
  </div>`);
    let tipo = porError ? "error" : "idea";
    cuerpo.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => {
        tipo = /** @type {HTMLElement} */ b.dataset.tipo;
        cuerpo.querySelectorAll("[data-tipo]").forEach((x) => x.classList.toggle("activa", x === b));
    }));
    const informe = () => {
        const texto = $("textarea", cuerpo).value.trim();
        const conDetalles = $("input[type=checkbox]", cuerpo).checked;
        let r = texto || "(sin descripción)";
        if (conDetalles) {
            r += `\n\n--- Detalles ---\nPantalla: ${location.hash || "#reunion"}\nIdioma: ${S.datos.cfg.idioma}\n` +
                `Navegador: ${navigator.userAgent}\nPantalla: ${screen.width}x${screen.height}\n` +
                `Instalada: ${window.matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "sí" : "no"}\n` +
                `Datos: ${S.datos.hermanos.lista.length} hermanos, ${Object.keys(S.datos.programas).length} meses\n`;
            for (const e of S.errores.slice(-4))
                r += `\n[${e.cuando}] ${e.donde}\n${sinNombres(e.txt)}\n`;
        }
        return r.slice(0, 3500);
    };
    const estado = $(".op-estado", cuerpo);
    const decir = (texto) => { estado.textContent = texto; estado.hidden = !texto; };
    let enviando = false;
    // 1.0.168: va directo por correo (nube/opiniones.ts). Solo se da por enviado si el servidor lo confirma; si no, el texto sigue aquí.
    const enviar = async (d) => {
        if (enviando)
            return;
        if (!$("textarea", cuerpo).value.trim() && !(tipo === "error" && S.errores.length && $("input[type=checkbox]", cuerpo).checked)) {
            decir(t("Escribe primero qué ha pasado o qué te gustaría."));
            $("textarea", cuerpo).focus();
            return;
        }
        const boton = $(".btn", d.pie);
        enviando = boton.disabled = true;
        decir(t("Enviando…"));
        let codigo = 0;
        try {
            const r = await fetch(OPINIONES, {
                method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20000),
                body: JSON.stringify({ tipo, version: VERSION, texto: informe(), contacto: $(".op-contacto input", cuerpo).value.trim() }),
            });
            codigo = r.status;
        }
        catch { /* sin internet o sin respuesta: se dice abajo */ }
        enviando = boton.disabled = false;
        if (codigo === 200) {
            d.cerrar();
            toast(t("¡Gracias! Lo reviso en cuanto pueda."));
        }
        else if (codigo === 429)
            decir(t("Ya han llegado varios avisos seguidos. Prueba dentro de un rato: lo que has escrito sigue aquí."));
        else
            decir(t("No se ha podido enviar. Mira si tienes internet y toca «Enviar» otra vez: lo que has escrito sigue aquí."));
    };
    const pie = [{ texto: t("Enviar"), icono: "correo", clase: "acento", accion: enviar }];
    dialogo({ titulo: t("Avisar de un error o sugerencia"), cuerpo, pie });
}
// ---------------------------------------------------------------- acceso (app privada: solo con el código o el enlace)
// 1.0.97 JW Hub (de jw.org) para buscar el número de la congregación: solo un enlace, Atril no lee sus datos
const HUB_JW = "https://hub.jw.org/meetings/es?q=%7B%22meetingType%22:%22meetings%22,%22location%22:%22%22%7D";
const normalizar = (c) => String(c || "").toUpperCase().replace(/\s+/g, "");
async function huella(c) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizar(c)));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function tieneAcceso() {
    if (!ACCESO)
        return true;
    const url = new URL(location.href);
    const c = url.searchParams.get("c");
    if (c) {
        url.searchParams.delete("c");
        history.replaceState(null, "", url.pathname + url.search + url.hash); // el código no se queda a la vista
        if ((await huella(c)) === ACCESO)
            localStorage.setItem("asig.acceso", ACCESO);
    }
    return localStorage.getItem("asig.acceso") === ACCESO;
}
/** La entrada: con tu cuenta (correo y contraseña). La primera vez, al crear la cuenta, se escribe el código de la
 *  congregación; después, al iniciar sesión, ya entras en ella. Una congregación nueva (1.0.93) se crea al momento con
 *  tu cuenta, sin código de acceso ni aprobación. */
/** 1.0.174: sin sesión abierta se empieza siempre por la portada (qué es Atril y por dónde empezar).
 *  Devuelve el código si acaba de crear su congregación. */
function pantallaAcceso() {
    return new Promise((ok) => {
        document.querySelector(".cabecera").classList.add("oculto");
        document.getElementById("pestanas").classList.add("oculto");
        document.body.classList.add("en-acceso"); // 1.0.96: centrado
        const cont = document.getElementById("pagina");
        const hayDatos = S.datos.hermanos.lista.length || Object.keys(S.datos.programas).length || Object.keys(S.datos.servicios).length;
        const hecho = (codigo) => {
            localStorage.setItem("asig.acceso", ACCESO || "si");
            document.body.classList.remove("en-acceso");
            document.querySelector(".cabecera").classList.remove("oculto");
            document.getElementById("pestanas").classList.remove("oculto");
            ok(codigo);
        };
        const error = (c, m) => { const e = $(".error-acceso", c); e.textContent = m; e.classList.remove("oculto"); };
        const ocupado = async (c, fn) => {
            const b = $("button[type=submit]", c), txt = b.innerHTML;
            b.disabled = true;
            b.innerHTML = esc(t("Un momento…"));
            $(".error-acceso", c).classList.add("oculto");
            try {
                await fn();
            }
            catch (e) {
                error(c, t(e.message || String(e)));
            }
            finally {
                b.disabled = false;
                b.innerHTML = txt;
            }
        };
        const cabeza = (titulo, texto) => `<img src="iconos/icono-192.png" alt="" width="56" height="56" class="ent-icono"><h1>${esc(titulo)}</h1>
      ${texto ? `<p class="suave">${esc(texto)}</p>` : ""}`;
        const campo = (texto, input) => `<label class="ent-campo"><span>${esc(texto)}</span>${input}</label>`;
        const campoCorreo = () => campo(t("Correo electrónico"), `<input data-c="correo" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" class="normal">`);
        const campoClave = (nueva) => `${campo(nueva ? t("Contraseña (mínimo 8)") : t("Contraseña"), `<input data-c="clave" type="password" autocomplete="${nueva ? "new-password" : "current-password"}" class="normal">`)}
      <label class="check peq"><input type="checkbox" data-c="ver"> ${esc(t("Mostrar la contraseña"))}</label>`;
        const campoCodigo = () => campo(t("Código de tu congregación"), `<input data-c="codigo" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false">`);
        const campoYo = () => campo(t("Nombre y apellidos"), `<input data-c="yo" type="text" autocomplete="name" autocapitalize="words" class="normal">`);
        const completo = (n) => String(n || "").trim().split(/\s+/).length >= 2;
        const campoJuntar = () => hayDatos ? `<label class="check peq"><input type="checkbox" data-c="juntar"> ${esc(t("Juntar con lo que ya tengo en este dispositivo"))}</label>` : "";
        /** La entrada tiene dos lados: la marca (solo la portada en el móvil) y lo que toca hacer. Arriba, el idioma. */
        let repintar = null;
        const poner = (c, portada = false) => {
            cont.innerHTML = "";
            const caja = el(`<div class="entrada ${portada ? "portada" : ""}"><div class="ent-lado"><div class="ent-idioma"></div><div class="ent-centro"></div></div></div>`);
            caja.prepend(ladoMarca());
            $(".ent-centro", caja).appendChild(c);
            const otra = repintar;
            if (otra)
                $(".ent-idioma", caja).appendChild(botonesIdioma(() => {
                    const antes = $$("input[data-c]", c).map((x) => [x.dataset.c, x.value]); // lo escrito no se pierde
                    otra();
                    for (const [k, v] of antes) {
                        const x = $(`[data-c=${k}]`, cont);
                        if (x && x.type !== "checkbox")
                            x.value = v;
                    }
                }));
            repintar = null;
            cont.appendChild(caja);
            window.scrollTo(0, 0);
        };
        function portada() {
            repintar = portada;
            poner(opcionesPortada((que) => ({ cuenta, nueva: crear, entrar }[que]())), true);
        }
        const volverPortada = () => `<button class="enlace peq" data-a="portada">${esc(t("Volver"))}</button>`;
        const montar = (html, foco) => {
            const c = el(`<div class="carta acceso">${html}<p class="error-acceso oculto" role="alert"></p></div>`);
            poner(c);
            const aPortada = $("[data-a=portada]", c);
            if (aPortada)
                aPortada.onclick = portada;
            const ver = /** @type {HTMLInputElement} */ $("[data-c=ver]", c);
            if (ver)
                ver.onchange = () => { /** @type {HTMLInputElement | HTMLButtonElement} */ $("[data-c=clave]", c).type = ver.checked ? "text" : "password"; };
            const f = foco && $(`[data-c=${foco}]`, c);
            if (f)
                f.focus(); // enseguida: si tarda, le quita el sitio a quien ya escribe
            return c;
        };
        const valor = (c, k) => /** @type {HTMLInputElement | null} */ $(`[data-c=${k}]`, c)?.value.trim() || "";
        const quiereJuntar = (c) => /** @type {HTMLInputElement | null} */ $("[data-c=juntar]", c)?.checked === true;
        function entrar() {
            repintar = entrar;
            const c = montar(`${cabeza(t("Iniciar sesión"), t("Entra con tu correo y tu contraseña."))}
        <form class="acceso-form" novalidate>${campoCorreo()}${campoClave(false)}
          <button class="btn acento" type="submit">${esc(t("Entrar"))}</button></form>
        <button class="enlace peq" data-a="olvido">${esc(t("He olvidado la contraseña"))}</button>${volverPortada()}`, "correo");
            $("[data-a=olvido]", c).onclick = () => olvido(valor(c, "correo"));
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                const correo = valor(c, "correo"), clave = /** @type {ControlFormulario} */ $("[data-c=clave]", c).value;
                if (!correo || !clave)
                    return error(c, t("Escribe tu correo y tu contraseña."));
                ocupado(c, async () => {
                    const r = await N.iniciarSesion({ correo, contrasena: clave });
                    if (r.codigo)
                        return creada(r.nombre, r.codigo); // 1.0.93 se quedó a medias al crearla: ya está
                    if (r.recuperada)
                        return esperar(correo, N.nombreCuenta(), false, true); // su nombre ya está en la congregación
                    conNombre(() => (r.falta ? esperar(correo, N.nombreCuenta()) : dentro(r.nombre, r.conocida)));
                });
            };
        }
        /** 1.0.196 Contraseña olvidada: un código a su correo y, con él, una contraseña nueva. */
        function olvido(correoAntes = "") {
            repintar = () => olvido();
            const c = montar(`${cabeza(t("Contraseña olvidada"), t("Te mandamos un código a tu correo para que pongas una contraseña nueva."))}
        <form class="acceso-form" novalidate>${campoCorreo()}<button class="btn acento" type="submit">${esc(t("Mandarme el código"))}</button></form>
        <button class="enlace peq" data-a="volver">${esc(t("Volver"))}</button>`, "correo");
            $("[data-c=correo]", c).value = correoAntes;
            $("[data-a=volver]", c).onclick = entrar;
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                const correo = valor(c, "correo");
                if (!correo)
                    return error(c, t("Escribe tu correo."));
                ocupado(c, async () => { await N.pedirRecuperar(correo); nuevaClave(correo); });
            };
        }
        function nuevaClave(correo) {
            const c = montar(`${cabeza(t("Mira tu correo"), t("Si hay una cuenta con {c}, le ha llegado un código. Puede tardar un par de minutos o estar en «Correo no deseado».", { c: correo }))}
        <form class="acceso-form" novalidate>${campo(t("Código del correo"), `<input data-c="otp" type="text" inputmode="numeric" autocomplete="one-time-code" class="normal">`)}${campoClave(true)}
          <button class="btn acento" type="submit">${esc(t("Cambiar la contraseña y entrar"))}</button></form>
        <button class="enlace peq" data-a="otro">${esc(t("Mandarme otro código"))}</button>
        <button class="enlace peq" data-a="volver">${esc(t("Volver"))}</button>`, "otp");
            let valido = false; // el código solo sirve una vez: si algo falla después, no se vuelve a comprobar
            $("[data-a=volver]", c).onclick = () => olvido(correo);
            $("[data-a=otro]", c).onclick = async () => { try {
                await N.pedirRecuperar(correo);
                valido = false;
                toast(t("Código mandado. Mira tu correo."));
            }
            catch (e) {
                error(c, t(e.message));
            } };
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                const codigo = valor(c, "otp").replace(/\D/g, ""), clave = $("[data-c=clave]", c).value;
                if (codigo.length < 6)
                    return error(c, t("Escribe el código que te ha llegado al correo."));
                if (clave.length < 8)
                    return error(c, t("La contraseña tiene que tener al menos 8 letras o números."));
                ocupado(c, async () => {
                    if (!valido) {
                        await N.comprobarRecuperar(correo, codigo);
                        valido = true;
                    }
                    const r = await N.recuperarCuenta({ correo, contrasena: clave });
                    if (r.codigo)
                        return creada(r.nombre, r.codigo);
                    if (r.recuperada)
                        return esperar(correo, N.nombreCuenta(), false, true); // su nombre ya está en la congregación
                    conNombre(() => (r.falta ? esperar(correo, N.nombreCuenta()) : dentro(r.nombre, r.conocida)));
                });
            };
        }
        const dentro = (nombre, conocida = false) => { cuentaConocida = conocida; toast(t("Ya estás en el espacio de {c}.", { c: nombre || t("tu congregación") })); hecho(); };
        function cuenta() {
            repintar = cuenta;
            const c = montar(`${cabeza(t("Crea tu cuenta"), t("Después, el responsable de tu congregación te acepta y entras."))}
        <form class="acceso-form" novalidate>${campoYo()}${campoCorreo()}${campoClave(true)}
          <div class="con-codigo oculto">${campoCodigo()}${campoJuntar()}</div>
          <button class="btn acento" type="submit">${esc(t("Crear cuenta"))}</button></form>
        <button class="enlace peq" data-a="codigo">${esc(t("Tengo el código de mi congregación"))}</button>
        ${volverPortada()}`, "yo");
            const casillas = casillasCuenta(); // 1.0.195
            $("button[type=submit]", c).before(casillas.nodo);
            $("[data-a=codigo]", c).onclick = (e) => { $(".con-codigo", c).classList.remove("oculto"); /** @type {HTMLElement} */ /** @type {HTMLElement} */ e.currentTarget.remove(); $("[data-c=codigo]", c).focus(); };
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                const yo = valor(c, "yo"), correo = valor(c, "correo"), clave = /** @type {ControlFormulario} */ $("[data-c=clave]", c).value, codigo = valor(c, "codigo");
                if (!completo(yo))
                    return error(c, t("Escribe tu nombre y tus apellidos."));
                if (!correo)
                    return error(c, t("Escribe tu correo."));
                if (!N.correoValido(correo))
                    return error(c, t("Ese correo no está bien escrito."));
                if (clave.length < 8)
                    return error(c, t("La contraseña tiene que tener al menos 8 letras o números."));
                if (codigo && !N.codigoValido(codigo))
                    return error(c, t("El código tiene 20 letras y números (con guiones o sin ellos)."));
                if (casillas.falta())
                    return error(c, casillas.falta());
                ocupado(c, async () => {
                    const r = await N.crearCuenta({ correo, contrasena: clave, yo, codigo, modo: quiereJuntar(c) ? "juntar" : "suyos" });
                    if (r.falta)
                        return esperar(correo, yo);
                    toast(t("Cuenta creada. Ya estás en el espacio de {c}.", { c: r.nombre || t("tu congregación") }));
                    hecho();
                });
            };
        }
        /** Si su cuenta no tiene nombre (cuentas de antes), se lo pide una vez: así se sabe quién es. */
        function conNombre(seguir) {
            if (!N.faltaNombre())
                return seguir();
            const c = montar(`${cabeza(t("¿Cómo te llamas?"), t("Escribe tu nombre y tus apellidos, como en la congregación. Solo te lo pido esta vez."))}
        <form class="acceso-form" novalidate>${campoYo()}<button class="btn acento" type="submit">${esc(t("Seguir"))}</button></form>`, "yo");
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                const yo = valor(c, "yo");
                if (!completo(yo))
                    return error(c, t("Escribe tu nombre y tus apellidos."));
                ocupado(c, async () => { await N.ponerNombreCuenta(yo); seguir(); });
            };
        }
        /** Cuenta hecha, esperando a que el responsable la acepte: se mira sola cada poco. */
        function esperar(correo, yo, yaExiste = false, recuperada = false) {
            const c = montar(recuperada ? `${cabeza(t("Contraseña cambiada"), t("Falta que vuelva a llegarte la llave de tu congregación. Te la manda solo el dispositivo del responsable en cuanto abra Atril."))}
        <p class="suave peq">${esc(t("Si tienes el código de la congregación, escríbelo y entras ya. Si el responsable eres tú, también te sirve entrar en otro dispositivo donde ya usabas Atril."))}</p>
        <form class="acceso-form" novalidate><button class="btn acento" type="submit">${esc(t("Comprobar ahora"))}</button></form>
        <button class="enlace peq" data-a="codigo">${esc(t("Tengo el código de mi congregación"))}</button>
        <button class="enlace peq" data-a="salir">${esc(t("Cerrar sesión"))}</button>` : `${cabeza(yaExiste ? t("Tu congregación ya está en Atril") : t("Ya tienes cuenta"), yaExiste
                ? t("Ya la creó otro hermano, así que no hace falta crearla otra vez. Tu cuenta ya está hecha: dile al responsable que te acepte en Atril con este correo:")
                : t("Ahora dile al responsable de tu congregación que te acepte en Atril con este correo:"))}
        <div class="codigo-caja"><code>${esc(String(correo).trim().toLowerCase())}</code></div>
        <p class="suave peq">${esc(t("En cuanto lo haga, entrarás solo. Si cierras la app, la próxima vez entra con tu correo y tu contraseña."))}</p>
        <form class="acceso-form" novalidate><button class="btn acento" type="submit">${esc(t("Comprobar ahora"))}</button></form>
        <button class="enlace peq" data-a="codigo">${esc(t("Tengo el código de mi congregación"))}</button>
        <button class="enlace peq" data-a="salir">${esc(t("Cerrar sesión"))}</button>`);
            c.classList.add("acceso-espera");
            let parar = false;
            const mirar = async () => {
                const nombre = await N.comprobarAceptado();
                if (nombre !== null) {
                    parar = true;
                    dentro(nombre, recuperada);
                }
                return nombre;
            };
            const vuelta = async () => {
                if (parar || !document.body.contains(c))
                    return;
                if (document.visibilityState === "visible")
                    await mirar().catch(() => { });
                if (!parar)
                    setTimeout(vuelta, 10000);
            };
            setTimeout(vuelta, 10000);
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                ocupado(c, async () => { if ((await mirar()) === null)
                    error(c, recuperada ? t("Todavía no ha llegado. Dile al responsable que abra Atril.") : t("Todavía no te ha aceptado. Avísale con tu correo.")); });
            };
            $("[data-a=codigo]", c).onclick = () => { parar = true; pedirCodigo(correo, yo, recuperada); };
            $("[data-a=salir]", c).onclick = async () => { parar = true; await N.cerrarSesion(); portada(); };
        }
        function pedirCodigo(correo, yoAntes, recuperada = false) {
            const c = montar(`${cabeza(t("Tu congregación"), t("Escribe el código de tu congregación. Te lo da el responsable."))}
        <form class="acceso-form" novalidate>${campoCodigo()}${campoYo()}${campoJuntar()}
          <button class="btn acento" type="submit">${esc(t("Entrar"))}</button></form>
        <button class="enlace peq" data-a="volver">${esc(t("Volver"))}</button>`, "codigo");
            /** @type {ControlFormulario} */ $("[data-c=yo]", c).value = yoAntes || "";
            $("[data-a=volver]", c).onclick = () => esperar(correo, valor(c, "yo") || yoAntes, false, recuperada);
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                const codigo = valor(c, "codigo"), yo = valor(c, "yo");
                if (!N.codigoValido(codigo))
                    return error(c, t("El código tiene 20 letras y números (con guiones o sin ellos)."));
                if (!completo(yo))
                    return error(c, t("Escribe tu nombre y tus apellidos."));
                ocupado(c, async () => {
                    const nombre = await N.entrarConCodigo({ correo, codigo, yo, modo: quiereJuntar(c) ? "juntar" : "suyos" });
                    dentro(nombre, recuperada);
                });
            };
        }
        /** Mi congregación no está en Atril: cuenta + congregación y entras ya como responsable (1.0.93, sin aprobación). */
        /** Mi congregación no está en Atril: cuenta + congregación y entras ya como responsable (1.0.93, sin aprobación).
         *  1.0.97: con el número oficial de la congregación; si ya está en Atril, no se crea otra. */
        let idiomaCrear = idiomaActual() === "va" ? "va" : "es";
        function crear() {
            repintar = crear;
            const c = montar(`${cabeza(t("Crea tu congregación"), t("Entras al momento y serás el responsable: tú decides quién entra y qué hace cada uno."))}
        <form class="acceso-form" novalidate>
          <div class="ent-campo" data-z="idioma"><span>${esc(t("Idioma de la congregación"))}</span></div>
          ${campo(t("Nombre de la congregación"), `<input data-c="cong" type="text" autocomplete="off" class="normal">`)}
          ${campo(t("Número de la congregación"), `<input data-c="num" type="text" inputmode="numeric" autocomplete="off" class="normal">`)}
          <a class="enlace peq" href="${HUB_JW}" target="_blank" rel="noopener">${esc(t("¿No sabes el número? Búscala en JW Hub"))}</a>
          ${campoYo()}${campoCorreo()}${campoClave(true)}
          <label class="check peq"><input type="checkbox" data-c="lista" checked> ${esc(t("Que salga en la lista de congregaciones de Atril (la puede ver cualquiera: solo el nombre, el municipio, el país y el idioma)"))}</label>
          <button class="btn acento" type="submit">${esc(t("Crear mi congregación"))}</button></form>
        <button class="enlace peq" data-a="volver">${esc(t("Volver"))}</button>`);
            // 1.0.190: las congregaciones del idioma elegido, para tocar la suya
            const casillas = casillasCuenta(true); // 1.0.195
            $("button[type=submit]", c).before(casillas.nodo);
            const idioma = segmentoIdioma(idiomaCrear, () => { idiomaCrear = idioma.valor(); lista.pintar(); });
            const lista = listaCongregaciones($("[data-c=cong]", c), idioma.valor);
            $("[data-z=idioma]", c).appendChild(idioma.nodo);
            $("[data-c=cong]", c).closest(".ent-campo").after(lista.caja);
            void N.buscarEnDirectorio().then((l) => { if (l.length && recordarDeAtril(l) && lista.caja.isConnected)
                lista.pintar(); });
            $("[data-a=volver]", c).onclick = portada; // el nombre va siempre vacío: el que haya guardado aquí es de otra congregación
            $("form", c).onsubmit = (e) => {
                e.preventDefault();
                const num = valor(c, "num"), cong = valor(c, "cong"), yo = valor(c, "yo"), correo = valor(c, "correo"), clave = /** @type {ControlFormulario} */ $("[data-c=clave]", c).value;
                if (!N.numeroValido(num))
                    return error(c, t("Escribe el número de tu congregación (solo cifras)."));
                if (!cong)
                    return error(c, t("Escribe el nombre de tu congregación."));
                if (!completo(yo))
                    return error(c, t("Escribe tu nombre y tus apellidos."));
                if (!correo)
                    return error(c, t("Escribe tu correo."));
                if (!N.correoValido(correo))
                    return error(c, t("Ese correo no está bien escrito."));
                if (clave.length < 8)
                    return error(c, t("La contraseña tiene que tener al menos 8 letras o números."));
                if (casillas.falta())
                    return error(c, casillas.falta());
                ocupado(c, async () => {
                    const r = await N.pedirCongregacion({ correo, contrasena: clave, congregacion: cong, yo, numero: num, idioma: idioma.valor(), enLista: $("[data-c=lista]", c).checked });
                    if (r.yaExiste) {
                        toast(t("La congregación nº {n} ya está en Atril.", { n: N.limpiarNumero(num) }));
                        return esperar(correo, yo, true);
                    }
                    creada(cong, r.codigo);
                });
            };
        }
        function creada(cong, codigo) {
            if (!S.datos.cfg.congregacion) {
                S.datos.cfg.congregacion = cong;
                S.guardar("cfg");
            }
            hecho(codigo);
        }
        portada();
    });
}
/** 1.0.197 Ha iniciado sesión con una cuenta que ya había usado: en un dispositivo nuevo entra directo, sin la bienvenida. */
let cuentaConocida = false;
function entrarDirecto() {
    if (!cuentaConocida || N.esperando() || S.datos.cfg.tutorial_visto)
        return;
    if (!hayModo())
        ponerModo("normal"); // el recomendado (se cambia en Ajustes)
    Tutorial.marcarVisto();
}
/** La primera vez: la bienvenida y, si quiere, lo básico con el ejemplo. */
async function estrenar() {
    const verBasico = await bienvenida();
    Tutorial.marcarVisto();
    montarNavegacion();
    pintar();
    if (verBasico)
        await Tutorial.basico(misTareas());
    await preguntarAvisos();
}
/** 1.0.198 Lo último al entrar, para quien es nuevo y para quien ya estaba: si quiere las notificaciones (una vez por dispositivo). */
const preguntarAvisos = () => import("./avisos.js").then((A) => A.preguntarAvisos()).catch((e) => S.registrarError(e, "preguntar avisos"));
// ---------------------------------------------------------------- arranque
S.cargar();
migrarTerritorios();
migrarTareasNuevas();
ponerIdioma(S.datos.cfg.idioma);
N.alPedirCodigoCorreo(async (x) => (await import("./datos/contrasena.js")).ventanaCodigoCorreo(x));
aplicarTema();
montarBloqueo(); // 1.0.80: si hay PIN, se pide antes de ver nada
registrarSW();
(async () => {
    await tieneAcceso(); // el enlace antiguo con ?c= ya no basta: hay que estar en una congregación
    const codigoNuevo = N.activo() ? undefined : await pantallaAcceso();
    aplicarPermisos();
    entrarDirecto();
    montarNavegacion();
    window.addEventListener("hashchange", pintar);
    pintar();
    montarChipNube();
    import("./buscar.js").then((B) => B.montarBuscador()).catch((e) => S.registrarError(e, "buscador"));
    import("./perfil.js").then((P) => P.montarPerfil()).catch((e) => S.registrarError(e, "perfil"));
    import("./atajos.js").then((A) => A.montarAtajos()).catch((e) => S.registrarError(e, "atajos")); // 1.0.84
    import("./avisos.js").then((A) => A.montarAvisos()).catch((e) => S.registrarError(e, "avisos")); // 1.0.81
    N.arrancar();
    montarHoras();
    if (codigoNuevo)
        await congregacionCreada(codigoNuevo);
    // 1.0.167: quien empieza ve la bienvenida (y, si quiere, lo básico); después de una actualización, solo lo nuevo
    const tuto = S.enEjemplo() ? null : Tutorial.pendiente();
    if (tuto && tuto.nuevo) {
        if (!N.esperando())
            await estrenar();
        else
            window.addEventListener("nube-permisos", function alAceptar() {
                if (N.esperando())
                    return;
                window.removeEventListener("nube-permisos", alAceptar);
                estrenar();
            });
        return;
    }
    if (!S.datos.cfg.perfil && !hayModo() && !S.enEjemplo())
        await elegirModo({ primeraVez: true });
    if (!S.datos.cfg.perfil && !S.enEjemplo() && !N.mandaOtro()) {
        await elegirPerfil({ primeraVez: true });
        pintar();
    }
    if (tuto && !N.esperando()) {
        const pasos = tuto.pasos.filter((p) => leToca(p, cambio));
        if (pasos.length)
            await Tutorial.mostrar(pasos);
    }
    if (!N.esperando())
        await preguntarAvisos(); // a quien espera el permiso, cuando se lo den
})();
// ---------------------------------------------------------------- en línea: el estado arriba y los cambios de los demás
function montarChipNube() {
    const marca = document.querySelector(".cabecera .marca");
    if (!marca || document.getElementById("chip-nube"))
        return;
    const b = el(`<button class="chip-nube oculto" id="chip-nube" title=""><span class="punto"></span><span class="txt"></span></button>`);
    b.onclick = () => ir(N.esperando() ? "inicio" : "enlinea");
    marca.appendChild(b);
    const pinta = () => {
        const x = N.info();
        b.classList.toggle("oculto", !N.activo());
        $(".punto", b).className = "punto " + x.estado;
        $(".txt", b).textContent = x.mapas && x.estado === "al-dia" ? t("Mapas {a}/{b}", { a: x.mapas.hechos, b: x.mapas.total })
            : x.estado === "al-dia" ? t("En línea") : x.estado === "sin-conexion" ? t("Sin conexión") : t("Sincronizando…");
        b.title = textoEstado(x.estado);
    };
    pinta();
    N.alCambiar(pinta);
}
const NOMBRE_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function nombreDoc(clave) {
    const mes = (k) => { const [a, m] = k.split("-").map(Number); return `${t(NOMBRE_MES[m - 1])} ${a}`; };
    if (clave.startsWith("prog:"))
        return t("el programa de {m}", { m: mes(clave.slice(5)) });
    if (clave.startsWith("serv:"))
        return t("los servicios de {m}", { m: mes(clave.slice(5)) });
    return { hermanos: t("los hermanos"), historial: t("el historial"), cfg: t("los ajustes") }[clave] || clave;
}
let refrescoPendiente = false, ultimoAvisoNube = { msg: "", t: 0 };
const ocupadoAhora = () => document.querySelector(".velo") ||
    (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
function refrescarCuandoSePueda() {
    if (ocupadoAhora()) {
        refrescoPendiente = true;
        return;
    }
    refrescoPendiente = false;
    refrescar();
}
// 1.0.179: han llegado de jw.org los nombres de canciones que Atril no conocía
window.addEventListener("atril-canciones", refrescarCuandoSePueda);
setInterval(() => { if (refrescoPendiente)
    refrescarCuandoSePueda(); }, 1500);
window.addEventListener("nube-cambio", (e) => {
    const { deOtros = [] } = e.detail || {};
    refrescarCuandoSePueda();
    if (!deOtros.length)
        return;
    const quien = [...new Set(deOtros.map((c) => N.nombreDe(c.por)).filter(Boolean))].join(", ") || t("Otro hermano");
    const que = [...new Set(deOtros.map((c) => nombreDoc(c.clave)))];
    const msg = t("{q} ha cambiado {c}.", { q: quien, c: que.length > 2 ? t("varias cosas") : que.join(t(" y ")) });
    if (msg === ultimoAvisoNube.msg && Date.now() - ultimoAvisoNube.t < 5000)
        return;
    ultimoAvisoNube = { msg, t: Date.now() };
    toast(msg);
});
window.addEventListener("congregacion", () => {
    document.getElementById("congre").textContent = S.datos.cfg.congregacion
        ? t("Congregación {c}", { c: S.datos.cfg.congregacion }) : t("Vida y Ministerio");
});
if (sessionStorage.getItem("asig.recien-actualizada")) {
    sessionStorage.removeItem("asig.recien-actualizada");
    toast(t("App actualizada a la versión {v}.", { v: VERSION }));
}

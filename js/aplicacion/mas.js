// Más: ajustes, idioma, copia de seguridad, instalar en el móvil y avisar de errores.
import * as S from "../datos/store.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast, elegirArchivo, compartir, b64, mensaje, menuOpciones, conBarraAbajo, esMovil } from "../comun/ui.js";
import { ir, refrescar, cambiarIdioma, abrirFeedback, rehacerCabecera, veo, cambio, pestanasMovil, enMenu, elegirModo, TEXTO_MODOS, grupoMenu, elegirPestanas, botonVolver } from "../app.js";
import { anadirPlantilla } from "../reunion/hojitas.js";
import { VERSION, OPINIONES_LISTO } from "../config.js";
import * as L from "../comun/logica.js";
import { llenarConductorFijo } from "../reunion/finde.js";
import * as Tutorial from "./tutorial.js";
import { temaElegido, ponerTema, letraElegida, ponerLetra, modoElegido } from "./tema.js";
const RESUMEN_MODO = { sencillo: "letra grande y pocos botones.", normal: "lo de cada día a la vista.", avanzado: "todo a la vista." };
import * as N from "../datos/nube.js";
import { elegirCongregacion } from "../comun/elegir-cong.js";
import * as Mapas from "../territorios/mapas.js";
import { textoEstado } from "../datos/enlinea.js";
import { enMas, leToca } from "./lo-mio.js";
import { abrirTextos } from "./textos-legales.js";
/** Todos los apartados con su icono, color y para qué sirve (en «Más» y en la hoja de abajo del móvil). */
export function apartados() {
    return [
        ["modo", "modo", "#8e3a9d", t("Modo reunión"), t("Durante la reunión: cada parte en grande, con su tiempo.")],
        ["reunion", "reunion", "#2c5aa0", t("Reunión entre semana"), t("El programa de cada semana y el PDF.")],
        ["finde", "atalaya", "#3f6212", t("Reunión fin de semana"), t("Presidente, discurso público y estudio de La Atalaya.")],
        ["discursos", "discurso", "#6d2e5b", t("Discursos"), t("Bosquejos, quién los tiene preparados y cuándo se dio cada uno.")],
        ["servicios", "servicios", "#a8770f", t("Servicios"), t("Acomodadores, micros, vídeo, sonido y plataforma.")],
        ["hojitas", "hojitas", "#2c7a4b", t("Hojitas"), t("Mandar las hojitas y los recordatorios.")],
        ["ppoc", "carrito", "#c2410c", t("Predicación pública"), t("Las salidas con los carritos de todo el mes (PPOC)")],
        ["territorios", "mapa", "#8a5a2b", t("Territorios"), t("Entregar y recoger territorios, mapas por WhatsApp y el S-13.")],
        ["hermanos", "hermanos", "#a8456f", t("Hermanos"), t("La lista de hermanos y lo que puede hacer cada uno.")],
        ["grupos", "grupos", "#4a54a8", t("Grupos"), t("Quién va en cada grupo, su responsable y su auxiliar.")],
        ["horas", "reloj", "#0e7490", t("Horas"), t("Los informes de cada mes y las horas de los precursores.")],
        ["eventos", "estrella", "#5b3a99", t("Eventos especiales"), t("Asambleas, visita del superintendente, Conmemoración…")],
        ["equilibrio", "balanza", "#c0532f", t("Equilibrio"), t("Cuánto sale cada hermano y ajustarlo.")],
        // Coordinación y Estadísticas, siempre las últimas de la congregación (un apartado nuevo va encima de ellas)
        ["coordinacion", "grafica", "#0f766e", t("Coordinación"), t("Revisión del mes, resumen, asistencia y cambios.")],
        ["estadisticas", "barras", "#4f6b2a", t("Estadísticas"), t("Quién ha tenido partes, cuántas y quién repite.")],
        // 1.0.166: lo personal, aparte y abajo
        ["mishoras", "horas", "#5a4fd6", t("Mis horas"), t("Organiza tu predicación: precursorado, días fijos, PPAM y PPOC.")],
    ];
}
// 1.0.126: en el móvil, «Más» abre una hoja con todos los apartados que no caben abajo (Discursos, Predicación pública…)
export function abrirApartados() {
    const abajo = pestanasMovil();
    // 1.0.186: en el teléfono, las reuniones, los servicios y las hojitas están en la agenda
    const enAgenda = esMovil() ? ["reunion", "finde", "servicios", "hojitas"] : [];
    const l = apartados().filter(([k]) => veo(k) && !abajo.includes(k) && !enAgenda.includes(k));
    const cuerpo = el(`<div class="hoja-apartados"><div class="ha-rejilla"></div>
    <div class="ha-pie"><button class="btn" data-a="mas">${ico("ajustes")}<span>${esc(enMas().ajustes ? t("Ajustes y más") : t("Más"))}</span></button>
    <button class="btn enlace" data-a="barra">${esc(t("Cambiar la barra de abajo"))}</button></div></div>`);
    let d;
    const hueco = $(".ha-rejilla", cuerpo);
    let rejilla = hueco, grupoAnterior = null;
    for (const [k, icono, color, tit] of l) {
        // 1.0.166: por grupos, como en el menú del ordenador, con lo personal al final
        const grupo = grupoMenu(k);
        if (grupo !== grupoAnterior) {
            rejilla = el(`<div class="ha-rejilla"></div>`);
            if (grupo)
                hueco.before(el(`<h3 class="ha-tit">${esc(t(grupo))}</h3>`));
            hueco.before(rejilla);
            grupoAnterior = grupo;
        }
        const b = el(`<button class="ha-op" data-pag="${k}"><span class="ico" style="background:${color}">${ico(icono)}</span><span>${esc(tit)}</span></button>`);
        b.onclick = () => { d.cerrar(null); ir(k); };
        rejilla.appendChild(b);
    }
    hueco.remove();
    $("[data-a=mas]", cuerpo).onclick = () => { d.cerrar(null); ir("mas"); };
    $("[data-a=barra]", cuerpo).onclick = () => { d.cerrar(null); setTimeout(cambiarBarra, 30); };
    d = dialogo({ titulo: t("Apartados"), cuerpo, clase: "dlg-apartados" });
}
/** 1.0.126 Elegir qué apartados van en la barra de abajo del móvil (junto a «Semana» y «Más»). */
export function cambiarBarra() {
    const max = modoElegido() === "sencillo" ? 2 : esMovil() ? 3 : 4;
    const todos = apartados().filter(([k]) => veo(k));
    let elegidas = pestanasMovil().filter((k) => k !== "inicio" && k !== "mas");
    const cuerpo = el(`<div class="cambiar-barra"><p class="suave" style="margin:0 0 10px">${esc(esMovil() ? t("Elige hasta {n}. «Agenda» y «Más» están siempre.", { n: max }) : t("Elige hasta {n}. «Semana» y «Más» están siempre.", { n: max }))}</p><div class="cb-lista"></div></div>`);
    const lista = $(".cb-lista", cuerpo);
    const pintarLista = () => {
        lista.innerHTML = "";
        for (const [k, icono, color, tit] of todos) {
            const si = elegidas.includes(k);
            const b = el(`<button class="opcion cb-op ${si ? "activa" : ""}" data-k="${k}" aria-pressed="${si}"><span class="ico" style="background:${color}">${ico(icono)}</span>
        <span class="t" style="flex:1">${esc(tit)}</span><span class="cb-marca">${si ? ico("hecho") : ""}</span></button>`);
            b.onclick = () => {
                if (si)
                    elegidas = elegidas.filter((x) => x !== k);
                else if (elegidas.length >= max) {
                    toast(t("Caben {n}. Quita uno antes.", { n: max }));
                    return;
                }
                else
                    elegidas = todos.map(([x]) => x).filter((x) => x === k || elegidas.includes(x));
                pintarLista();
            };
            lista.appendChild(b);
        }
    };
    pintarLista();
    dialogo({ titulo: t("La barra de abajo"), cuerpo, pie: [
            { texto: t("Como venía"), accion: (d) => { d.cerrar(null); elegirPestanas(null); toast(t("La barra de abajo está como venía.")); } },
            { texto: t("Guardar"), clase: "acento", accion: (d) => { d.cerrar(null); elegirPestanas(elegidas); toast(t("Barra de abajo cambiada.")); } },
        ] });
}
export function paginaMas(cont, sub) {
    const ve = enMas(); // 1.0.180: a cada uno, solo lo que le sirve
    if (sub === "ajustes" && ve.ajustes)
        return ajustes(cont);
    cont.appendChild(el(`<div class="barra"><h1>${esc(t("Más"))}</h1></div>`));
    $(".barra", cont).prepend(botonVolver());
    const opcion = (icono, color, titulo, texto, fn) => {
        const b = el(`<button class="opcion" data-op="${icono}"><span class="ico" style="background:${color}">${ico(icono)}</span>
      <span><div class="t">${esc(titulo)}</div><div class="s">${esc(texto)}</div></span></button>`);
        b.onclick = fn;
        return b;
    };
    const menu = el(`<div class="menu-mas"></div>`);
    const g1 = el(`<div class="carta"></div>`);
    if (ve.enlinea)
        g1.appendChild(opcion("nube", "#2b4f9e", t("En línea"), N.activo() ? textoEstado() : t("Trabaja con los demás de tu congregación sobre los mismos datos."), () => ir("enlinea")));
    // 1.0.96 solo el creador de Atril y quien él autorice
    if (ve.enlinea)
        N.soyAdminApp().then((si) => {
            if (si)
                g1.appendChild(opcion("candado", "#1f2f55", t("Administración de Atril"), t("Todas las congregaciones y cuentas de Atril."), () => ir("admin")));
        }).catch(() => { });
    // 1.0.68: lo que ya está en la barra de arriba (o abajo en el móvil) no se repite aquí
    // 1.0.85: según el modo, los apartados que no caben en el menú salen aquí («Todos los apartados»)
    const abajo = conBarraAbajo() ? pestanasMovil() : [];
    const yaEnMenu = (k) => (conBarraAbajo() ? abajo.includes(k) : enMenu(k));
    const APARTADOS = apartados().filter(([k]) => ve.enlinea && veo(k) && !yaEnMenu(k) && !(conBarraAbajo() && k === "equilibrio"));
    if (APARTADOS.length && !esMovil()) { // 1.0.186: en el teléfono, los apartados ya salen al tocar «Más»
        const g0 = el(`<div class="carta todos-apartados"><div class="ta-tit ta-todos">${esc(t("Todos los apartados"))}</div></div>`);
        let grupoAnterior = "";
        for (const [k, icono, color, tit, txt] of APARTADOS) {
            const grupo = grupoMenu(k);
            if (grupo && grupo !== grupoAnterior)
                g0.appendChild(el(`<div class="ta-tit">${esc(t(grupo))}</div>`));
            grupoAnterior = grupo;
            g0.appendChild(opcion(icono, color, tit, txt, () => ir(k)));
        }
        menu.appendChild(g0);
    }
    // 1.0.87: «Idioma» va dentro de «Cómo se ve Atril» (modo, idioma y apariencia juntos)
    g1.appendChild(opcion("ojo", "#2f5bd3", t("Cómo se ve Atril"), t("Modo {m}", { m: t(TEXTO_MODOS[modoElegido()].titulo) }) + " · " + (idiomaActual() === "va" ? "Valencià" : "Castellano"), comoSeVe));
    if (ve.ajustes)
        g1.appendChild(opcion("ajustes", "#5c6b73", t("Ajustes"), ve.ajustesCongregacion ? t("Congregación, día de la reunión y logotipo.") : t("Plantillas de las hojitas y logotipo."), () => ir("mas", "ajustes")));
    if (ve.plantillas)
        g1.appendChild(opcion("pdf", "#8a5a2b", t("Plantillas"), t("El programa, las hojitas, los servicios y el S-13: la de ejemplo o la vuestra."), () => import("../comun/editor-plantilla.js").then((E) => E.dialogoPlantillas((k) => veo(k)))));
    menu.appendChild(g1);
    const g2 = el(`<div class="carta"></div>`);
    if (ve.copia)
        g2.appendChild(opcion("copia", "#2c7a4b", t("Copia de seguridad"), t("Guarda todo en un archivo o pásalo a otro dispositivo."), copiaSeguridad));
    const enPapelera = S.papelera().length;
    if (ve.papelera)
        g2.appendChild(opcion("papelera", "#8b2824", t("Papelera"), enPapelera ? (enPapelera === 1 ? t("1 cosa borrada que puedes recuperar.") : t("{n} cosas borradas que puedes recuperar.", { n: enPapelera })) : t("Lo que borres se queda aquí 30 días."), () => import("../datos/papelera.js").then((P) => P.abrirPapelera())));
    g2.appendChild(opcion("candado", "#14294f", t("Bloqueo con PIN"), localStorage.getItem("asig.pin") ? t("Activado en este dispositivo.") : t("Que Atril pida un PIN al abrirla."), () => import("../datos/pin.js").then((P) => P.configurarPin().then(() => setTimeout(() => ir("mas"), 400)))));
    g2.appendChild(opcion("campana", "#c0392b", t("Avisos en este dispositivo"), localStorage.getItem("asig.notif") === "1" ? t("Activados: te aviso cuando falta algo o hay una versión nueva.") : t("Que Atril te avise cuando falta algo o hay una versión nueva."), () => import("../datos/avisos.js").then((A) => A.configurarAvisos())));
    // 1.0.87: «Descargar la app» y «Compartir Atril», en una sola opción
    g2.appendChild(opcion("movil", "#2c5aa0", t("Descargar o compartir Atril"), t("La app para Windows, iPhone, iPad, Mac y Android, o el enlace por WhatsApp."), compartirWeb));
    menu.appendChild(g2);
    const g3 = el(`<div class="carta"></div>`);
    if (ve.tutorial)
        g3.appendChild(opcion("libro", "#2c5aa0", t("Tutorial"), t("Elige qué quieres saber y te lo enseño."), () => Tutorial.porTemas(Tutorial.GUIA.filter((p) => leToca(p, cambio)))));
    if (OPINIONES_LISTO)
        g3.appendChild(opcion("error", "#a86b00", t("Avisar de un error o sugerencia"), t("Se manda desde aquí mismo. Cuando esté arreglado, la app se actualiza sola."), () => abrirFeedback(false)));
    g3.appendChild(opcion("escudo", "#0f766e", t("Privacidad y condiciones"), t("Qué datos usa Atril, para qué y cómo pedir que se borren."), () => abrirTextos()));
    g3.appendChild(opcion("info", "#6b6a66", t("Acerca de"), t("Versión {v}", { v: VERSION }), acerca));
    menu.appendChild(g3);
    cont.appendChild(menu);
    const ultima = S.datos.cfg.ultima_copia;
    const dias = ultima ? L.diasEntre(ultima.slice(0, 10), L.hoyIso()) : null;
    if (ve.copia && S.datos.hermanos.lista.length && (dias === null || dias > 14)) {
        const av = el(`<div class="carta pad" style="margin-top:14px;border-left:4px solid #e0a526"><b>${esc(t("Te recomiendo hacer una copia de seguridad"))}</b>
      <div class="suave peq">${esc(dias === null ? (N.activo() ? t("Aún no has hecho ninguna.") : t("Aún no has hecho ninguna. Los datos solo están en este dispositivo.")) : t("La última fue hace {n} días.", { n: dias }))}</div></div>`);
        av.onclick = copiaSeguridad;
        av.style.cursor = "pointer";
        cont.appendChild(av);
    }
}
// ---------------------------------------------------------------- compartir el enlace de la web
const ENLACE_WEB = new URL(".", location.href).href;
async function compartirWeb() {
    const msg = t("Te paso Atril, la app para preparar la reunión Vida y Ministerio, las hojitas y los servicios: {e}\n\nPara entrar hace falta el código de tu congregación.", { e: ENLACE_WEB });
    const v = await menuOpciones(t("Descargar o compartir Atril"), [
        { valor: "bajar", icono: "movil", color: "#2c5aa0", titulo: t("Descargar la app"), texto: t("Windows (.exe), iPhone, iPad, Mac y Android.") },
        { valor: "whatsapp", icono: "whatsapp", color: "#2c7a4b", titulo: t("Por WhatsApp"), texto: t("Manda el enlace con un mensaje.") },
        ...(typeof navigator.share === "function" ? [{ valor: "otras", icono: "compartir", color: "#2e6b78", titulo: t("Otras apps"), texto: t("Correo, Telegram, mensajes…") }] : []),
        { valor: "copiar", icono: "copia", color: "#5c6b73", titulo: t("Copiar el enlace"), texto: ENLACE_WEB },
    ]);
    if (v === "bajar")
        instalar();
    else if (v === "whatsapp")
        window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
    else if (v === "otras")
        navigator.share({ title: "Atril", text: msg }).catch(() => { });
    else if (v === "copiar") {
        try {
            await navigator.clipboard.writeText(ENLACE_WEB);
            toast(t("Enlace copiado."));
        }
        catch {
            mensaje(t("Compartir Atril"), ENLACE_WEB);
        }
    }
}
/** 1.0.187 Cinco tamaños, de menos a más; la página cambia al momento. */
function mandoTamano() {
    const l = [["muy_pequena", t("Muy pequeño")], ["pequena", t("Pequeño")], ["normal", t("Normal")], ["grande", t("Grande")], ["muy_grande", t("Muy grande")]];
    const c = el(`<div class="tamanos"><div class="tam-fila" role="group" aria-label="${esc(t("Tamaño de todo"))}">${l.map(([k, n], i) => `<button type="button" data-l="${k}" aria-label="${esc(n)}" style="font-size:${13 + i * 3}px">A</button>`).join("")}</div>
    <p class="suave peq"><b></b> · ${esc(t("Solo en este dispositivo."))}</p></div>`);
    const poner = () => {
        $$("[data-l]", c).forEach((b) => { const si = b.dataset.l === letraElegida(); b.classList.toggle("activa", si); b.setAttribute("aria-pressed", String(si)); });
        $("p b", c).textContent = l.find(([k]) => k === letraElegida())?.[1] || t("Normal");
    };
    $$("[data-l]", c).forEach((b) => b.onclick = () => { ponerLetra(b.dataset.l); poner(); });
    poner();
    return c;
}
export function elegirTamano() { dialogo({ titulo: t("Tamaño de todo"), cuerpo: mandoTamano(), clase: "hoja-tam" }); }
export function elegirTema() {
    const cuerpo = el(`<div><div class="temas">
    <button data-t="claro"><span class="muestra claro"></span>${esc(t("Clara"))}</button>
    <button data-t="oscuro"><span class="muestra oscuro"></span>${esc(t("Oscura"))}</button>
    <button data-t="auto"><span class="muestra auto"></span>${esc(t("Como el dispositivo"))}</button>
    <button data-t="noche"><span class="muestra noche"></span>${esc(t("Oscura por la noche"))}</button></div>
    <div style="font-weight:600;margin:16px 0 6px">${esc(t("Tamaño de todo"))}</div>
    <div class="hueco-tam"></div></div>`);
    $(".hueco-tam", cuerpo).replaceWith(mandoTamano());
    $$("[data-t]", cuerpo).forEach((b) => {
        b.classList.toggle("activa", b.dataset.t === temaElegido());
        b.onclick = () => { ponerTema(b.dataset.t); d.cerrar(); ir("mas"); };
    });
    const d = dialogo({ titulo: t("Apariencia"), cuerpo });
}
async function comoSeVe() {
    const v = await menuOpciones(t("Cómo se ve Atril"), [
        { valor: "modo", icono: "ojo", color: "#2f5bd3", titulo: t("Modo: Sencillo, Normal o Avanzado"), texto: t("Modo {m}: {x}", { m: t(TEXTO_MODOS[modoElegido()].titulo), x: t(RESUMEN_MODO[modoElegido()]) }) },
        { valor: "tamano", icono: "buscar", color: "#0f766e", titulo: t("Tamaño de todo"), texto: t("Más pequeño o más grande.") },
        { valor: "idioma", icono: "idioma", color: "#2e6b78", titulo: t("Idioma"), texto: idiomaActual() === "va" ? "Valencià" : "Castellano" },
        { valor: "tema", icono: "luna", color: "#14294f", titulo: t("Apariencia"), texto: t("Clara, oscura o como el dispositivo") },
    ]);
    if (v === "modo")
        elegirModo();
    else if (v === "tamano")
        elegirTamano();
    else if (v === "idioma")
        elegirIdioma();
    else if (v === "tema")
        elegirTema();
}
function elegirIdioma() {
    const cuerpo = el(`<div class="pildoras"><button class="pildora" data-i="es">Castellano</button><button class="pildora" data-i="va">Valencià</button></div>`);
    $$("[data-i]", cuerpo).forEach((b) => { b.classList.toggle("activa", b.dataset.i === idiomaActual()); b.onclick = () => { d.cerrar(); cambiarIdioma(b.dataset.i); }; });
    const d = dialogo({ titulo: t("Idioma"), cuerpo });
}
function ajustes(cont) {
    const c = S.datos.cfg;
    cont.appendChild(el(`<div class="barra"><button class="btn icono" data-a="atras" aria-label="${esc(t("Volver"))}">${ico("izq")}</button><h1>${esc(t("Ajustes"))}</h1></div>`));
    $("[data-a=atras]", cont).onclick = () => ir("mas");
    const f = el(`<div class="carta pad ajustes">
    <div class="fila"><span>${esc(t("Congregación"))}</span><button type="button" class="aj-cong" data-k="congregacion"></button></div>
    <div class="fila oculto" data-lista><span>${esc(t("Que salga en la lista de congregaciones de Atril (la puede ver cualquiera)"))}</span><input type="checkbox"></div>
    <div class="fila"><span>${esc(t("Reunión entre semana el"))}</span><select data-k="dia_reunion"></select></div>
    <div class="fila"><span>${esc(t("Reunión del fin de semana el"))}</span><select data-k="dia_finde"></select></div>
    <div class="fila"><span>${esc(t("Conduce siempre La Atalaya"))}</span><select data-k="conductor_atalaya"></select></div>
    <div class="fila"><span>${esc(t("La oración final entre semana se asigna en"))}</span><select data-k="oracion_final_en_reunion">
      <option value="servicios">${esc(t("En Servicios"))}</option><option value="reunion">${esc(t("En el programa de la reunión"))}</option>
    </select></div>
    <div class="fila"><span>${esc(t("Plantilla de las hojitas (castellano)"))}</span><div class="archivo-fila" data-f="plantilla_es"></div></div>
    <div class="fila"><span>${esc(t("Plantilla de las hojitas (valenciano)"))}</span><div class="archivo-fila" data-f="plantilla_va"></div></div>
    <div class="fila"><span>${esc(t("Logotipo para el programa en valenciano"))}</span><div class="archivo-fila" data-f="logo"></div></div>
  </div>`);
    // 1.0.180: lo de toda la congregación, solo al responsable; los demás, las plantillas y el logotipo
    const ve = enMas();
    if (!ve.ajustesCongregacion)
        for (const x of $$("[data-k]", f))
            x.closest(".fila").classList.add("oculto");
    const sf = /** @type {ControlFormulario} */ $("[data-k=dia_finde]", f);
    [5, 6].forEach((i) => sf.appendChild(el(`<option value="${i}" ${Number(c.dia_finde ?? 5) === i ? "selected" : ""}>${esc(L.may(idiomaActual() === "va" ? L.DIAS_VA[i] : L.DIAS[i]))}</option>`)));
    sf.onchange = () => { c.dia_finde = Number(sf.value); S.guardar("cfg"); toast(t("Guardado.")); };
    const sel = /** @type {ControlFormulario} */ $("[data-k=dia_reunion]", f);
    L.DIAS.slice(0, 5).forEach((d, i) => sel.appendChild(el(`<option value="${i}" ${Number(c.dia_reunion ?? 2) === i ? "selected" : ""}>${esc(L.may(idiomaActual() === "va" ? L.DIAS_VA[i] : d))}</option>`)));
    sel.onchange = () => { c.dia_reunion = Number(sel.value); S.guardar("cfg"); toast(t("Guardado.")); };
    llenarConductorFijo($("[data-k=conductor_atalaya]", f));
    const oracionFinal = /** @type {ControlFormulario} */ $("[data-k=oracion_final_en_reunion]", f);
    oracionFinal.value = c.oracion_final_en_reunion ? "reunion" : "servicios";
    oracionFinal.onchange = () => {
        const activar = oracionFinal.value === "reunion";
        if (!!c.oracion_final_en_reunion === activar)
            return;
        c.oracion_final_en_reunion = activar;
        if (activar) {
            let cambioServicios = false;
            for (const p of S.todosLosProgramas()) {
                let cambioPrograma = false;
                for (const s of p.semanas) {
                    cambioPrograma = L.migrarOracionFinal(s, S.datos.servicios[s.fecha]) || cambioPrograma;
                    cambioPrograma = L.sincronizarOracionInicial(s, c) || cambioPrograma;
                    const sv = (S.datos.servicios[s.fecha] ||= {});
                    const oraciones = [s.oracion_inicial || "", s.oracion_final || ""];
                    if (JSON.stringify(sv.oracion || []) !== JSON.stringify(oraciones)) {
                        sv.oracion = oraciones;
                        cambioServicios = true;
                    }
                }
                if (cambioPrograma)
                    S.guardarPrograma(p);
            }
            if (cambioServicios)
                S.guardar("servicios");
        }
        S.guardar("cfg");
        refrescar();
        toast(t("Guardado."));
    };
    // 1.0.191 la lista de congregaciones de Atril: solo el responsable, y solo si el servidor ya la tiene
    const enLista = $("[data-lista] input", f);
    const ponerLista = (avisar = false) => {
        if (!avisar && !enLista.checked)
            return;
        N.ponerEnDirectorio(enLista.checked).then(() => { if (avisar)
            toast(t("Guardado.")); })
            .catch((e) => { if (avisar)
            enLista.checked = !enLista.checked; toast(e.message, { error: true }); });
    };
    enLista.onchange = () => ponerLista(true);
    if (N.activo() && N.soyResponsable())
        N.enDirectorio().then((si) => { if (si !== null) {
            enLista.checked = si;
            $("[data-lista]", f).classList.remove("oculto");
        } }).catch(() => { });
    // 1.0.191: la congregación se elige de la lista, por municipio, o se escribe si no sale
    const congre = $("[data-k=congregacion]", f), suyo = () => ((c.idioma_cong || c.idioma) === "va" ? "va" : "es");
    const pintarCong = () => { congre.innerHTML = `<span><b>${esc(c.congregacion || t("Sin elegir"))}</b><small>${esc(suyo() === "va" ? t("Valenciano") : t("Castellano"))}</small></span>${ico("der")}`; };
    pintarCong();
    congre.onclick = () => elegirCongregacion(c.congregacion || "", suyo(), (n) => {
        if (n.nombre !== c.congregacion && c.discursos)
            delete c.discursos.propia; // otro salón en el mapa
        c.congregacion = n.nombre;
        c.idioma_cong = n.idioma;
        S.guardar("cfg");
        rehacerCabecera();
        pintarCong();
        toast(t("Guardado."));
        ponerLista();
    });
    for (const caja of $$("[data-f]", f)) {
        const k = caja.dataset.f;
        const pintar = () => {
            const a = S.datos.archivos[k];
            const vacio = k.startsWith("plantilla") ? t("La que viene incluida") : t("Sin elegir");
            caja.innerHTML = `<span class="suave">${a ? esc(a.nombre) : esc(vacio)}</span>
        <button class="btn peq">${esc(a ? t("Cambiar") : t("Elegir"))}</button>${a ? `<button class="btn peq enlace peligro">${esc(t("Quitar"))}</button>` : ""}`;
            $$("button", caja)[0].onclick = async () => {
                if (k.startsWith("plantilla")) {
                    if (await anadirPlantilla(k.slice(-2)))
                        pintar();
                    return;
                }
                const arch = await elegirArchivo("image/png,image/jpeg");
                if (!arch)
                    return;
                const bytes = new Uint8Array(await arch.arrayBuffer());
                S.datos.archivos.logo = { nombre: arch.name, tipo: arch.type === "image/png" ? "image/png" : "image/jpeg", b64: b64.de(bytes) };
                S.guardar("archivos");
                pintar();
            };
            const q = $$("button", caja)[1];
            if (q)
                q.onclick = () => { delete S.datos.archivos[k]; S.guardar("archivos"); pintar(); };
        };
        pintar();
    }
    cont.appendChild(f);
    cont.appendChild(el(`<p class="suave peq" style="margin-top:12px">${esc(t("Las hojitas S-89 en castellano y en valenciano ya vienen incluidas. Solo hace falta elegir otra si tu congregación usa una distinta."))}</p>`));
}
function copiaSeguridad() {
    const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 12px">${esc(t("Todo se guarda en este dispositivo. Con la copia puedes recuperarlo si cambias de móvil o pasarlo al ordenador (o al revés)."))}</p>
    <p class="suave peq">${esc(t("La copia manual incluye las imágenes de mapas de este dispositivo; las copias automáticas no."))}</p>
    <p class="suave peq">${esc(t("Las copias llevan datos de los hermanos y no van cifradas: guárdalas donde solo entres tú."))}</p>
    <div style="display:grid;gap:10px">
      <button class="btn acento" data-a="guardar">${ico("descargar")}${esc(t("Guardar una copia"))}</button>
      <button class="btn" data-a="abrir">${ico("subir")}${esc(t("Abrir una copia o los datos de la app de Windows"))}</button>
    </div>
    <p class="suave peq" style="margin:12px 0 0">${esc(t("Desde la app de Windows: «Más › Pasar datos a la app web» crea un archivo que se abre aquí."))}</p></div>`);
    const d = dialogo({ titulo: t("Copia de seguridad"), cuerpo });
    import("../datos/avisos.js").then(async (A) => cuerpo.appendChild(await A.seccionAutomatica(() => d.cerrar())));
    $("[data-a=guardar]", cuerpo).onclick = async () => {
        try {
            const datos = S.copia();
            const mapas_imagenes = await Mapas.imagenesParaCopia(Object.keys(datos.territorios.mapas || {}));
            const txt = JSON.stringify({ ...datos, mapas_imagenes });
            const hoy = L.hoyIso();
            if (!(await compartir(new Blob([txt], { type: "application/json" }), `Atril copia ${hoy}.json`, "application/json")))
                return;
            S.datos.cfg.ultima_copia = new Date().toISOString();
            S.guardar("cfg");
            toast(t("Copia guardada."));
        }
        catch (e) {
            S.registrarError(e, "copia de seguridad");
            mensaje(t("Copia de seguridad"), t("No se ha podido guardar la copia con los mapas. Inténtalo de nuevo."));
        }
    };
    $("[data-a=abrir]", cuerpo).onclick = async () => {
        const f = await elegirArchivo("application/json,.json");
        if (!f)
            return;
        let obj;
        try {
            obj = JSON.parse(await f.text());
        }
        catch {
            mensaje(t("Copia de seguridad"), t("Ese archivo no es una copia de Atril."));
            return;
        }
        if (obj && obj.app === "Asignaciones" && obj.servicios && !obj.hermanos && !obj.programas) {
            // solo servicios: se añaden a los que ya hay, sin tocar nada más
            const n = Object.keys(obj.servicios).length;
            if (!(await confirmar(t("Servicios"), t("Se añadirán los servicios de {n} semanas. Lo demás no se toca.", { n }), { si: t("Añadir") })))
                return;
            // los nombres, como están guardados en Hermanos
            const comoGuardado = (n) => { if (!n)
                return n; const [c, como] = L.corregir(S.datos.hermanos, n); return como === "nuevo" ? n : c; };
            const arreglar = (r) => { for (const [k, v] of Object.entries(r || {}))
                if (Array.isArray(v))
                    r[k] = v.map(comoGuardado); };
            for (const sv of Object.values(obj.servicios)) {
                arreglar(sv);
                arreglar(sv && sv.finde);
            }
            Object.assign(S.datos.servicios, obj.servicios);
            L.migrarServicios(S.datos.servicios, S.datos.cfg);
            S.guardar("servicios");
            if (L.aprenderPuestos(S.datos.hermanos, obj.servicios))
                S.guardar("hermanos");
            d.cerrar();
            rehacerCabecera();
            toast(t("Servicios añadidos."));
            return;
        }
        const resumen = t("{h} hermanos y {m} meses de programa.", { h: (obj.hermanos?.lista || obj.hermanos?.hermanos || []).length,
            m: Object.keys(obj.programas || {}).length });
        if (!(await confirmar(t("Abrir la copia"), t("Se cambiarán los datos de este dispositivo por los de la copia: {r}", { r: resumen }) + (N.activo() ? " " + t("Estás en línea: también cambiarán para los demás de tu congregación.") : ""), { si: t("Abrir la copia") })))
            return;
        try {
            S.restaurar(obj);
        }
        catch (e) {
            mensaje(t("Copia de seguridad"), t("Ese archivo no es una copia de Atril."));
            return;
        }
        if (obj.mapas_imagenes !== undefined) {
            try {
                await Mapas.recuperarImagenes(obj.mapas_imagenes);
            }
            catch (e) {
                S.registrarError(e, "recuperar mapas de la copia");
                d.cerrar();
                rehacerCabecera();
                mensaje(t("Copia de seguridad"), t("Los datos se han cargado, pero no se han podido recuperar las imágenes de los mapas. Conserva la copia y vuelve a intentarlo."));
                return;
            }
        }
        d.cerrar();
        rehacerCabecera();
        toast(t("Datos cargados."));
    };
}
const EXE = "descargas/Atril.exe";
function plataforma() {
    const ua = navigator.userAgent;
    if (/iPhone|iPod/.test(ua))
        return "iphone";
    if (/iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
        return "iphone";
    if (/Android/.test(ua))
        return "android";
    if (/Mac/.test(navigator.platform || ua))
        return "mac";
    return "windows";
}
export function instalar() {
    const PL = [["windows", "Windows"], ["iphone", "iPhone / iPad"], ["mac", "Mac"], ["android", "Android"]];
    let actual = plataforma();
    const cuerpo = el(`<div><div class="segmento" style="display:flex;flex-wrap:wrap;margin-bottom:14px">${PL.map(([k, n]) => `<button data-p="${k}">${esc(n)}</button>`).join("")}</div><div class="zona"></div></div>`);
    const zona = $(".zona", cuerpo);
    const pasos = (lista) => `<ol style="margin:0;padding-left:20px;display:grid;gap:8px">${lista.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>`;
    const nota = (txt) => `<p class="suave peq" style="margin:14px 0 0">${esc(txt)}</p>`;
    const pintar = () => {
        $$("[data-p]", cuerpo).forEach((b) => b.classList.toggle("activa", b.dataset.p === actual));
        zona.innerHTML = "";
        if (actual === "windows") {
            zona.appendChild(el(`<div><p style="margin-top:0">${esc(t("El programa de escritorio para Windows, con instalador."))}</p>
        <a class="btn acento" href="${EXE}" download>${ico("descargar")}<span>${esc(t("Descargar para Windows (.exe)"))}</span></a>
        ${pasos([t("Abre el archivo descargado."), t("Si Windows avisa («Windows protegió su PC»), pulsa «Más información» y «Ejecutar de todas formas»."), t("Sigue el instalador: queda un acceso directo en el escritorio.")])}
        ${nota(t("El programa de Windows guarda sus datos aparte. También puedes usar esta app web en el ordenador: instálala desde Chrome o Edge con el icono de instalar de la barra de direcciones."))}</div>`));
            if (window.__instalar) {
                const b = el(`<button class="btn" style="margin-top:12px">${ico("movil")}<span>${esc(t("Instalar esta app web"))}</span></button>`);
                b.onclick = () => { window.__instalar.prompt(); window.__instalar = null; d.cerrar(); };
                zona.appendChild(b);
            }
        }
        else if (actual === "iphone") {
            zona.appendChild(el(`<div>${pasos([t("Abre esta página en Safari."), t("Pulsa el botón Compartir (el cuadrado con la flecha hacia arriba)."),
                t("Baja y elige «Añadir a pantalla de inicio»."), t("Pulsa «Añadir»: sale el icono de Atril como una app más.")])}
        ${nota(t("Ya instalada, se abre como una app y las actualizaciones llegan solas."))}</div>`));
        }
        else if (actual === "mac") {
            zona.appendChild(el(`<div>${pasos([t("Abre esta página en Safari."), t("En el menú Archivo, elige «Añadir al Dock»."),
                t("Con Chrome: pulsa el icono de instalar a la derecha de la barra de direcciones.")])}
        ${nota(t("Ya instalada, se abre como una app y las actualizaciones llegan solas."))}</div>`));
        }
        else {
            zona.appendChild(el(`<div>${pasos([t("Abre esta página en Chrome."), t("Pulsa el menú ⋮ de arriba a la derecha."),
                t("Elige «Instalar aplicación» o «Añadir a pantalla de inicio».")])}
        ${nota(t("Ya instalada, se abre como una app y las actualizaciones llegan solas."))}</div>`));
            if (window.__instalar) {
                const b = el(`<button class="btn acento" style="margin-top:12px">${ico("descargar")}<span>${esc(t("Instalar ahora"))}</span></button>`);
                b.onclick = () => { window.__instalar.prompt(); window.__instalar = null; d.cerrar(); };
                zona.appendChild(b);
            }
        }
    };
    $$("[data-p]", cuerpo).forEach((b) => { b.onclick = () => { actual = b.dataset.p; pintar(); }; });
    pintar();
    const d = dialogo({ titulo: t("Descargar la app"), cuerpo });
}
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__instalar = e; });
async function acerca() {
    // 1.0.80: ¿está guardada para usarla sin internet (en el Salón, sin cobertura)?
    let sinInternet = false;
    try {
        if ("caches" in window && navigator.serviceWorker && navigator.serviceWorker.controller) {
            const c = await caches.open("asignaciones-" + VERSION);
            sinInternet = !!(await c.match("index.html")) && !!(await c.match("js/app.js")) && !!(await c.match("css/app.css"));
        }
    }
    catch { /* sin caché */ }
    mensaje(t("Acerca de"), t("Atril {v}\nPara preparar la reunión Vida y Ministerio Cristianos: programa, hojitas y recordatorios.", { v: VERSION }) + "\n\n" +
        (sinInternet ? "✓ " + t("Lista para usar sin internet: abre aunque no haya cobertura en el Salón.")
            : t("Aún no está guardada para usar sin internet. Ábrela una vez con conexión y espera unos segundos.")));
}

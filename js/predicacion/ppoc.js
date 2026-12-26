// 1.0.101 Predicación pública (PPOC): el programa del mes de las salidas con los carritos.
// Arriba en cada salida, el hermano que la lleva (encargado); debajo, los que les toca carritos.
// Los turnos «de grupo» (los sábados) solo llevan al responsable del grupo al que le toca.
import * as L from "../logica.js";
import * as S from "../store.js";
import * as X from "./ppoc-logica.js";
import * as PDF from "../pdfs.js";
import { t, idiomaActual } from "../i18n.js";
import { el, esc, ico, $, $$, toast, dialogo, confirmar, menuOpciones, esTactil } from "../ui.js";
import { conLateral, repartirOpciones } from "../comun/lateral.js";
import { refrescar, ir } from "../app.js";
import { verPdf } from "../hojitas.js";
import { bloqueSalidas, dadosDe } from "../territorios/salidas-terr.js";
const estado = { a: 0, m: 0, pest: "mes", q: "", g: "", franja: "", vista: "dia" };
let deshacer = null;
/** Salidas con huecos que quedaron al rellenar: nadie más quiere salir ese día. */
let sinGente = -1;
export const COLOR = "#c2410c";
export const datos = () => X.normalizar(S.datos.cfg.ppoc);
function guardar(P) { if (!P)
    return; S.datos.cfg.ppoc = P; S.guardar("cfg"); }
const va = () => idiomaActual() === "va";
const diaLargo = (i) => L.may((va() ? L.DIAS_VA : L.DIAS)[i]);
const nomMes = (a, m) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`;
const horas = (s) => s.fin ? t("{a} a {b}", { a: s.ini || "", b: s.fin }) : s.ini || "";
const dm = (f) => { const [, m, d] = f.split("-"); return `${Number(d)}/${Number(m)}`; };
const hermanosDentro = () => S.datos.hermanos.lista.filter((h) => h.nombre && !h.situacion && h.activo !== false && h.privilegio !== "estudiante")
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
/** Las franjas (día y mañana/tarde) de los turnos. */
function franjas(P) {
    const l = [...new Set(P.turnos.map((tu) => X.claveTurno(tu.dia, tu.ini)))];
    return l.sort();
}
function franjasEncargado(P) {
    return [...new Set([...franjas(P), ...P.salidasCongregacion.filter((s) => s.hora && s.lugar?.trim()).map((s) => X.claveTurno(s.dia, s.hora))])].sort();
}
function mesActual() {
    if (!estado.a) {
        const [a, m, d] = L.hoyIso().split("-").map(Number);
        // pasado el 20, lo normal es preparar el mes que viene
        if (d > 20) {
            estado.a = m === 12 ? a + 1 : a;
            estado.m = m === 12 ? 1 : m + 1;
        }
        else {
            estado.a = a;
            estado.m = m;
        }
    }
    return [estado.a, estado.m];
}
function moverMes(n) {
    let [a, m] = mesActual();
    m += n;
    if (m < 1) {
        m = 12;
        a--;
    }
    if (m > 12) {
        m = 1;
        a++;
    }
    estado.a = a;
    estado.m = m;
    deshacer = null;
}
/** Cambia de apartado. Si la dirección ya decía uno (#ppoc/salidas), la pone al día: si no, al repintar volvería a ese. */
function verPest(p) {
    estado.pest = p;
    if (location.hash.startsWith("#ppoc/"))
        history.replaceState(history.state, "", "#ppoc/" + p);
}
// ---------------------------------------------------------------- página
export function paginaPpoc(cont, sub = "") {
    if (["mes", "turnos", "salidas", "hermanos", "preferencias", "publicaciones"].includes(sub))
        estado.pest = sub;
    const P = datos();
    const [a, m] = mesActual();
    const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Predicación pública"))}</h1>
    <span class="suave peq">${esc(t("Las salidas con los carritos de todo el mes (PPOC)"))}</span></div>
    <div class="ppoc-mes"><button class="btn icono-solo" data-a="ant" aria-label="${esc(t("Mes anterior"))}" title="${esc(t("Mes anterior"))}">${ico("izq")}</button>
      <b>${esc(nomMes(a, m))}</b>
      <button class="btn icono-solo" data-a="sig" aria-label="${esc(t("Mes siguiente"))}" title="${esc(t("Mes siguiente"))}">${ico("der")}</button></div>
    <div class="esp"></div>
    ${deshacer ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}
</div>`);
    $("[data-a=ant]", barra).onclick = () => { moverMes(-1); refrescar(); };
    $("[data-a=sig]", barra).onclick = () => { moverMes(1); refrescar(); };
    if ($("[data-a=deshacer]", barra))
        $("[data-a=deshacer]", barra).onclick = () => { guardar(deshacer); deshacer = null; refrescar(); toast(t("Deshecho.")); };
    cont.appendChild(barra);
    const seg = el(`<div class="segmento ppoc-seg"><button data-p="mes">${esc(t("Mes"))}</button>
    <button data-p="turnos">${esc(t("Turnos"))}</button><button data-p="salidas">${esc(t("Salidas"))}</button><button data-p="hermanos">${esc(t("Quién sale"))}</button><button data-p="preferencias">${esc(t("Preferencias"))}</button><button data-p="publicaciones">${esc(t("Publicaciones"))}</button></div>`);
    $$("[data-p]", seg).forEach((b) => { b.classList.toggle("activa", b.dataset.p === estado.pest); b.onclick = () => { verPest(b.dataset.p || "mes"); refrescar(); }; });
    cont.appendChild(seg);
    cont = conLateral(cont, opcionesPpoc(P, a, m), { ayuda: estado.pest === "mes" ? t("Toca una salida para cambiarla, o un día para añadir otra.") : "", ayudaMas: t("Repartir de nuevo, vaciar…") });
    const cuerpo = el(`<div class="ppoc"></div>`);
    cont.appendChild(cuerpo);
    if (estado.pest === "turnos")
        vistaTurnos(cuerpo, P);
    else if (estado.pest === "salidas")
        vistaSalidas(cuerpo, P);
    else if (estado.pest === "hermanos")
        vistaHermanos(cuerpo, P);
    else if (estado.pest === "preferencias")
        vistaPreferencias(cuerpo, P);
    else if (estado.pest === "publicaciones")
        vistaPublicaciones(cuerpo, P);
    else
        vistaMes(cuerpo, P, a, m);
}
/** Lo que se puede hacer en Predicación pública, con lo que toca ahora lo primero. */
function opcionesPpoc(P, a, m) {
    const irA = (pest) => () => { verPest(pest); refrescar(); };
    const O = {
        rellenar: { a: "rellenar", icono: "varita", color: COLOR, titulo: t("Rellenar el mes"), texto: t("Pone a todos sin que nadie repita."), fn: () => rellenar(true) },
        salida: { a: "salida", icono: "mas1", color: COLOR, titulo: t("Añadir una salida"), texto: t("Un día suelto, fuera de los turnos de cada semana."), fn: async () => { const f = await pedirFecha(); if (f)
                nuevaSalida(f); } },
        pdf: { a: "pdf", icono: "imprimir", color: "#2c7a4b", titulo: t("PDF para imprimir o compartir"), fn: verProgramaPdf },
        wa: { a: "wa", icono: "whatsapp", color: "#2c7a4b", titulo: t("Texto para WhatsApp"), texto: t("El programa del mes en texto, para pegarlo en el grupo."), fn: textoWhatsApp },
        nuevo: { a: "nuevo", icono: "varita", color: "#c0532f", titulo: t("Repartir todo de nuevo"), texto: t("Vuelve a poner encargados y hermanos desde hoy (lo pasado se queda). Con Deshacer."), fn: () => rellenar(false) },
        vaciar: { a: "vaciar", icono: "papelera", color: "#8b2824", titulo: t("Vaciar el mes"), texto: t("Quita todas las salidas de este mes. Con Deshacer."), fn: vaciarMes },
    };
    const salidas = X.mesDe(P, a, m).salidas;
    if (X.vecesPorGrupo(X.mesDe(P, a, m), X.grupos(S.datos.cfg).n))
        O.wagrupo = { a: "wagrupo", icono: "whatsapp", color: "#2c7a4b", titulo: t("WhatsApp de un grupo"), texto: t("Solo las salidas de ese grupo, para mandárselo a ellos."), fn: whatsAppGrupo };
    const paso = (titulo, texto, opcion) => repartirOpciones(O, { titulo, texto, opcion }, salidas.length ? ["pdf", "wa", "rellenar", "salida"] : ["rellenar", "salida"]);
    if (!P.turnos.length && !P.salidasCongregacion.length && !salidas.length)
        return paso(t("Empieza por los turnos"), t("Qué días hay salida, a qué hora y en qué zona."), { a: "ir-turnos", icono: "calendario", color: COLOR, titulo: t("Poner los turnos"), fn: irA("turnos") });
    if (P.turnos.length && !hermanosDentro().some((h) => X.disponibilidad(h).length))
        return paso(t("Falta marcar quién sale"), t("Qué días quiere salir cada hermano."), { a: "ir-quien", icono: "hermanos", color: COLOR, titulo: t("Marcar quién sale"), fn: irA("hermanos") });
    if (!salidas.length)
        return paso(t("Este mes aún está vacío"), t("Atril pone las salidas y a los hermanos."), O.rellenar);
    const huecos = X.avisos(P, a, m, S.datos.hermanos.lista).filter((x) => x.tipo === "faltan" || x.tipo === "sin_enc"), faltan = huecos.length;
    if (faltan && faltan === sinGente)
        return paso(faltan === 1 ? t("En 1 salida falta gente") : t("En {n} salidas falta gente", { n: faltan }), huecos.some((x) => x.motivo) ? t("El motivo está en «Para revisar», debajo del mes.") : t("No hay más hermanos que quieran ese día."), { a: "ir-quien", icono: "hermanos", color: COLOR, titulo: t("Ver quién sale"), fn: irA("hermanos") });
    if (faltan)
        return paso(faltan === 1 ? t("En 1 salida falta gente") : t("En {n} salidas falta gente", { n: faltan }), t("Atril busca a quien quiere salir ese día."), { ...O.rellenar, titulo: t("Rellenar los huecos") });
    return paso(t("El mes está completo"), t("Ya lo puedes mandar o imprimir."), { ...O.pdf, titulo: t("Ver el PDF") });
}
async function vaciarMes() {
    const [a, m] = mesActual();
    if (!await confirmar(t("Vaciar el mes"), t("Se quitan todas las salidas de {m}.", { m: nomMes(a, m) }), { si: t("Vaciar"), peligro: true }))
        return;
    const P = datos();
    deshacer = JSON.parse(JSON.stringify(P));
    delete P.meses[X.claveMes(a, m)];
    guardar(P);
    refrescar();
}
function pedirFecha() {
    const [a, m] = mesActual();
    return new Promise((ok) => {
        const c = el(`<label class="campo"><span>${esc(t("Día"))}</span><input type="date" value="${X.diasDelMes(a, m)[0]}"></label>`);
        dialogo({ titulo: t("Añadir una salida"), cuerpo: c, alCerrar: valor => ok(typeof valor === "string" ? valor : null),
            pie: [{ texto: t("Cancelar"), valor: null }, { texto: t("Siguiente"), clase: "acento", accion: (d) => d.cerrar($("input", c).value || null) }] });
    });
}
function rellenar(soloHuecos) {
    const P = datos();
    const [a, m] = mesActual();
    const incompleta = P.salidasCongregacion.find((s) => !s.hora || !s.lugar?.trim());
    if (incompleta) {
        toast(t("Completa la hora y el lugar de cada salida semanal."));
        verPest("salidas");
        filaAbierta = incompleta.id;
        refrescar();
        return;
    }
    if (!P.turnos.length && !P.salidasCongregacion.length && !(X.mesDe(P, a, m).salidas.length)) {
        toast(t("Primero pon los turnos de cada semana."));
        verPest("turnos");
        refrescar();
        return;
    }
    deshacer = JSON.parse(JSON.stringify(P));
    const hoyF = L.hoyIso();
    const desde = soloHuecos ? "" : (hoyF > X.diasDelMes(a, m)[0] ? hoyF : "");
    const R = X.repartirMes(P, S.datos.hermanos.lista, S.datos.cfg, a, m, { soloHuecos, desde });
    guardar(R);
    verPest("mes");
    const huecos = X.avisos(R, a, m, S.datos.hermanos.lista).filter((x) => x.tipo === "faltan" || x.tipo === "sin_enc"), faltan = huecos.length;
    sinGente = faltan;
    refrescar();
    if (!P.turnos.length && P.salidasCongregacion.length)
        toast(faltan ? t("Hecho. Hay salidas sin encargado: revisa los días para dirigir en «Quién sale».") : t("Hecho. Se han preparado las salidas de la congregación."));
    else if (!hermanosDentro().some((h) => X.disponibilidad(h).length))
        toast(t("Hecho. Marca en «Quién sale» qué días quiere salir cada hermano para que los ponga en los carritos."), { ms: 7000 });
    else
        toast(huecos.some((x) => x.motivo) ? t("Hecho. En {n} salidas falta gente: mira «Para revisar», debajo del mes.", { n: faltan }) : faltan ? t("Hecho. En {n} salidas falta gente: no hay más hermanos que quieran ese día.", { n: faltan }) : t("Hecho. Nadie repite hasta que hayan salido todos."), { accion: { texto: t("Deshacer"), fn: () => { guardar(deshacer); deshacer = null; refrescar(); } } });
}
// ---------------------------------------------------------------- el mes
function vistaMes(cont, P, a, m) {
    const mes = X.mesDe(P, a, m);
    if (!P.turnos.length && !P.salidasCongregacion.length && !mes.salidas.length) {
        cont.appendChild(el(`<div class="carta vacio ppoc-vacio"><div class="ppoc-ico">${ico("carrito")}</div><h2>${esc(t("Empieza por los turnos"))}</h2>
      <p>${esc(t("Pon qué días hay salida, de qué hora a qué hora, en qué zona y cuántos hermanos van a los carritos. Luego marca qué días quiere salir cada hermano y toca «Rellenar el mes»: Atril pone a todos sin que nadie repita."))}</p>
      <button class="btn acento" data-a="turnos">${ico("mas1")}<span>${esc(t("Poner los turnos"))}</span></button></div>`));
        $("[data-a=turnos]", cont).onclick = () => { verPest("turnos"); refrescar(); };
        return;
    }
    const av = X.avisos(P, a, m, S.datos.hermanos.lista);
    const fest = new Set(mes.festivos);
    if (!mes.salidas.length)
        cont.appendChild(el(`<div class="carta ppoc-aviso"><b>${esc(t("Este mes aún está vacío."))}</b> ${esc(t("Toca «Rellenar el mes» y se ponen las salidas de los turnos con sus hermanos."))}</div>`));
    const cal = el(`<div class="ppoc-cal"><div class="ppoc-cab">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<div>${esc(diaLargo(i))}</div>`).join("")}</div></div>`);
    for (const fila of X.semanasDelMes(a, m)) {
        const sem = el(`<div class="ppoc-semana"></div>`);
        for (const f of fila) {
            if (!f) {
                sem.appendChild(el(`<div class="ppoc-dia fuera-mes"></div>`));
                continue;
            }
            const ss = mes.salidas.filter((s) => s.f === f).sort(X.ordenSalidas);
            const d = el(`<div class="ppoc-dia ${ss.length || fest.has(f) ? "" : "sin"} ${fest.has(f) ? "festivo" : ""}" data-f="${f}">
        <button class="ppoc-fecha" title="${esc(t("Añadir o quitar salidas, o marcar festivo"))}"><span class="dn">${esc(diaLargo(L.diaSemana(f)))}</span> <b>${esc(dm(f))}</b><span class="mas-dia">${ico("mas1")}</span></button></div>`);
            $(".ppoc-fecha", d).onclick = () => menuDia(f);
            if (fest.has(f))
                d.appendChild(el(`<div class="ppoc-festivo">${esc(t("Festivo"))}</div>`));
            for (const s of ss) {
                if (s.tipo === "salida_congregacion" && ss.some((carro) => X.salidaVinculada(mes, carro) === s))
                    continue;
                d.appendChild(tarjeta(s, av, mes));
            }
            sem.appendChild(d);
        }
        cal.appendChild(sem);
    }
    cont.appendChild(cal);
    // 1.0.200: qué territorio hacer en cada salida (solo si también lleva los territorios)
    const dias = X.diasDelMes(a, m), terr = bloqueSalidas(dias[0], dias.at(-1));
    if (terr)
        cont.appendChild(terr);
    const veces = X.vecesPorGrupo(mes, X.grupos(S.datos.cfg).n);
    if (veces) {
        const sin = veces.flatMap((n, i) => n ? [] : [i + 1]);
        cont.appendChild(el(`<div class="carta pad ppoc-recuento"><b>${esc(t("Cuántas veces sale cada grupo"))}</b>
      <div class="ppoc-recuento-l">${veces.map((n, i) => `<span class="${n ? "" : "cero"}">${esc(t("Grupo {n}", { n: i + 1 }))} <b>${n}</b></span>`).join("")}</div>
      ${sin.length ? `<p class="ppoc-no-caben">${esc(sin.length === 1 ? t("El grupo {n} no sale este mes.", { n: sin[0] }) : t("Este mes no salen: {l}.", { l: gruposTxt(sin).toLowerCase() }))}</p>` : ""}</div>`));
    }
    const malos = av.filter((x) => x.tipo === "mismo_dia" || x.tipo === "misma_semana");
    // 1.0.138: turnos de dos (solo lo que está por venir)
    const hoy = L.hoyIso();
    const deDos = av.filter((x) => x.f >= hoy && (x.motivo || x.tipo === "mixto" || x.tipo === "sin_sexo"));
    const textoDeDos = (x) => x.tipo === "mixto" ? t("El {f}, {n} van juntos y no constan como matrimonio.", { n: (x.nombre || "").replace(" · ", ` ${t("y")} `), f: dm(x.f) })
        : x.tipo === "sin_sexo" ? t("En la ficha de {n} falta poner si es hermano o hermana.", { n: x.nombre })
            : x.motivo === "M" ? t("El {f} falta una hermana: solo podían hermanos, y en un turno de dos solo van juntos los matrimonios.", { f: dm(x.f) })
                : t("El {f} falta un hermano: solo podían hermanas, y en un turno de dos solo van juntos los matrimonios.", { f: dm(x.f) });
    if (malos.length || deDos.length) {
        const c = el(`<div class="carta pad ppoc-avisos"><b>${esc(t("Para revisar"))}</b><ul></ul></div>`);
        for (const x of malos.slice(0, 12))
            $("ul", c).appendChild(el(`<li>${esc(x.tipo === "mismo_dia" ? t("{n} sale dos veces el {f}.", { n: x.nombre, f: dm(x.f) }) : t("{n} sale dos veces la semana del {f}.", { n: x.nombre, f: dm(x.f) }))}</li>`));
        for (const x of deDos.slice(0, 12))
            $("ul", c).appendChild(el(`<li class="de-dos">${esc(textoDeDos(x))}</li>`));
        cont.appendChild(c);
    }
    cont.appendChild(el(`<p class="suave peq ppoc-ayuda">${esc(t("Toca una salida para cambiar la hora, la zona, el encargado o los hermanos. Toca el día para añadir o quitar salidas o marcarlo festivo."))}</p>`));
}
/** «Grupos 1 y 2», o toda la congregación (1.0.146). */
const gruposTxt = (g) => !g.length ? t("Toda la congregación") : g.length === 1 ? t("Grupo {n}", { n: g[0] })
    : t("Grupos {l}", { l: `${g.slice(0, -1).join(", ")}\u00a0${t("y")}\u00a0${g.at(-1)}` });
const enParejas = (s) => !!s.sitios?.some((x) => x.con?.length);
const quienesTxt = (s) => enParejas(s) ? t("Grupos de dos en dos") : s.sitios?.length ? t("Cada grupo en su sitio") : gruposTxt(s.grupos || []);
/** «Grupo 3», o «Grupos 1 y 2» si salen juntos (1.0.158). */
const sitioTxt = (x) => gruposTxt(X.gruposSitio(x));
/** Con quién va cada grupo: al cambiar uno, cambia también el otro (1.0.158). */
function elegirParejas(parejas, n, cambia) {
    const caja = el(`<div class="ppoc-parejas"></div>`), l = X.completarParejas(parejas, n);
    for (let g = 1; g <= n; g++) {
        const con = l.find((p) => p.includes(g)).find((x) => x !== g) || 0;
        const f = el(`<label><b>${esc(t("Grupo {n}", { n: g }))}</b><select data-g="${g}" aria-label="${esc(t("Con quién sale el grupo {n}", { n: g }))}"><option value="0">${esc(t("Sale solo"))}</option>${Array.from({ length: n }, (_, i) => i + 1).filter((x) => x !== g).map((x) => `<option value="${x}" ${x === con ? "selected" : ""}>${esc(t("Con el grupo {n}", { n: x }))}</option>`).join("")}</select></label>`);
        $("select", f).onchange = (e) => {
            const h = Number(e.target.value);
            cambia(X.completarParejas([...(h ? [[g, h]] : [[g]]), ...l.map((p) => p.filter((x) => x !== g && x !== h))], n));
        };
        caja.appendChild(f);
    }
    return caja;
}
const chipGrupos = (s) => s?.grupos ? `<span class="ppoc-quienes">${esc(quienesTxt(s))}</span>` : "";
/** 1.0.158: a veces aún no se sabe dónde. */
const lugarTxt = (l) => l || t("Lugar por decidir");
/** 1.0.200: el territorio que ya se ha entregado para esa salida. */
const chipTerritorio = (s) => { const l = dadosDe(s); return l.length ? `<span class="ppoc-terr">${esc(l.length === 1 ? t("Territorio {n}", { n: l[0] }) : t("Territorios {l}", { l: l.join(", ") }))}</span>` : ""; };
/** Quién dirige: uno, o el de cada grupo con su lugar (1.0.149). */
const encSalida = (s) => s.sitios?.length
    ? s.sitios.map((x) => `<span class="ppoc-sitio"><span>${esc(sitioTxt(x))} · <span class="${x.lugar ? "" : "ppoc-por-decidir"}">${esc(lugarTxt(x.lugar))}</span></span><span class="ppoc-enc ${x.enc ? "" : "falta"}">${esc(x.enc || t("Sin encargado"))}</span></span>`).join("")
    : `<span class="ppoc-enc ${s.enc ? "" : "falta"}">${esc(s.enc || t("Sin encargado"))}</span>`;
/** Botones para marcar toda la congregación o uno o más grupos. Lista vacía: todos; undefined: sin elegir. */
function pildorasGrupos(valor, cambia) {
    const caja = el(`<div class="pildoras ppoc-elige-grupos"></div>`), n = X.grupos(S.datos.cfg).n;
    const pintar = () => {
        caja.innerHTML = "";
        const pon = (txt, on, v) => {
            const b = el(`<button type="button" class="pildora ${on ? "activa" : ""}" aria-pressed="${on}">${esc(txt)}</button>`);
            b.onclick = () => { valor = v(); cambia(valor); pintar(); };
            caja.appendChild(b);
        };
        const todos = !!valor && !valor.length, l = valor || [];
        pon(t("Toda la congregación"), todos, () => todos ? undefined : []);
        for (let g = 1; g <= n; g++)
            pon(t("Grupo {n}", { n: g }), l.includes(g), () => {
                const x = l.includes(g) ? l.filter((y) => y !== g) : [...l, g].sort((p, q) => p - q);
                return x.length ? x : undefined;
            });
    };
    pintar();
    return caja;
}
/** «Salida a las 10:00», y dónde, si no es donde está el carrito. */
const salidaTxt = (salida, aqui) => aqui ? t("Salida a las {hora}", { hora: salida.ini }) : t("Salida a las {hora} · {lugar}", { hora: salida.ini, lugar: salida.zona || t("Sin lugar") });
function tarjeta(s, av, mes) {
    if (s.tipo === "salida_congregacion") {
        const b = el(`<button data-id="${esc(s.id)}" class="ppoc-sal ppoc-salida-congregacion"><span class="ppoc-hora">${esc(t("Salida de la congregación"))} · ${esc(s.ini)}</span>${chipGrupos(s)}${s.sitios?.length ? "" : `<span class="${s.zona ? "" : "ppoc-por-decidir"}">${esc(lugarTxt(s.zona))}</span>`}${encSalida(s)}${chipTerritorio(s)}</button>`);
        b.onclick = () => editarSalida(s.id);
        return b;
    }
    const salida = X.salidaVinculada(mes, s), aqui = X.mismoLugar(s, salida); // si es en otro sitio, quien dirige sale en los dos
    const faltan = av.find((x) => x.s === s && x.tipo === "faltan");
    const sinEnc = av.find((x) => x.s === s && x.tipo === "sin_enc");
    const b = el(`<button data-id="${esc(s.id)}" class="ppoc-sal ${s.grupo ? "grupo" : ""}">
    <span class="ppoc-hora">${esc(horas(s))}${s.zona ? ` <span class="ppoc-zona">${esc(s.zona.toUpperCase())}</span>` : ""}</span>
    ${salida && (!aqui || salida.ini !== s.ini) ? `<span class="ppoc-resp">${esc(salidaTxt(salida, aqui))}</span>` : ""}
    ${chipGrupos(salida)}${salida ? chipTerritorio(salida) : ""}
    ${s.grupo
        ? `${salida ? encSalida(salida) : ""}<span class="ppoc-resp">${esc(s.n_grupo ? t("Responsable grupo {n}", { n: s.n_grupo }) : t("Responsable del grupo"))}</span>${s.enc && (!aqui || L.clave(s.enc) !== L.clave(salida.enc || "")) ? `<span class="${s.reunionEnZona && !salida ? "ppoc-enc" : "ppoc-h"}">${esc(s.enc)}</span>` : ""}`
        : salida ? encSalida(salida) : s.reunionEnZona ? `<span class="ppoc-enc ${sinEnc ? "falta" : ""}">${esc(s.enc || t("Sin encargado"))}</span>` : s.enc ? `<span class="ppoc-h">${esc(s.enc)}</span>` : ""}
    ${!s.grupo && salida && s.enc && (!aqui || L.clave(s.enc) !== L.clave(salida.enc || "")) ? `<span class="ppoc-h">${esc(s.enc)}</span>` : ""}
    ${(s.hs || []).filter((n) => n && (!aqui || L.clave(n) !== L.clave(salida.enc || ""))).map((n) => `<span class="ppoc-h">${esc(n)}</span>`).join("")}
    ${!s.grupo && !(s.hs || []).filter(Boolean).length && !(s.plazas > 0) ? `<span class="ppoc-h suave">${esc(t("PPOC según disponibilidad"))}</span>` : ""}
    ${faltan ? `<span class="ppoc-falta">${esc(faltan.n === 1 ? t("Falta 1") : t("Faltan {n}", { n: faltan.n }))}</span>` : ""}
    ${s.juntos && s.juntos.length ? `<span class="ppoc-juntos"><b>${esc(t("Salen juntos"))}</b>${s.juntos.map(([x, y]) => `<span>${esc(t("Grupos {a} y {b}", { a: x, b: y }))}</span>`).join("")}</span>` : ""}
  </button>`);
    b.onclick = () => editarSalida(s.id);
    return b;
}
/** Un turno de carritos; lo demás (de la congregación o añadido a mano) es una salida. */
const esTurno = (s) => s.tipo !== "salida_congregacion" && !!s.turno;
/** Quita una salida (o un turno de carritos) solo de ese día. Al rellenar no vuelve a salir. */
function quitarDelMes(P, mes, s) {
    deshacer = structuredClone(P);
    mes.salidas = mes.salidas.filter((y) => y !== s);
    if (s.turno)
        (mes.quitadas ||= []).push(`${s.f}|${s.turno}`);
    guardar(P);
    refrescar();
    toast(esTurno(s) ? t("Turno quitado.") : t("Salida quitada."), { accion: { texto: t("Deshacer"), fn: () => { guardar(deshacer); deshacer = null; refrescar(); } } });
}
async function menuDia(f) {
    const P = datos();
    const [a, m] = mesActual();
    const mes = X.mesDe(P, a, m);
    const es = mes.festivos.includes(f);
    const v = await menuOpciones(L.fechaLarga(f, idiomaActual()), [
        { valor: "salida", icono: "mas1", color: COLOR, titulo: t("Añadir una salida"), texto: t("Con su hora, zona, encargado y hermanos.") },
        { valor: "festivo", icono: "calendario", color: "#5c6b73", titulo: es ? t("Ya no es festivo") : t("Marcar festivo"),
            texto: es ? t("Al rellenar se vuelven a poner las salidas de ese día.") : t("Ese día no hay salidas y en el PDF sale «Festivo».") },
        // 1.0.152: quitar desde el propio día, también la salida que va dentro de la tarjeta de un carrito
        ...mes.salidas.filter((s) => s.f === f).sort(X.ordenSalidas).map((s) => ({ valor: s.id, icono: "papelera", color: "#8b2824",
            titulo: esTurno(s) ? t("Quitar el turno de las {h}", { h: s.ini }) : t("Quitar la salida de las {h}", { h: s.ini }),
            texto: s.sitios?.length ? quienesTxt(s) : s.zona || (s.tipo === "salida_congregacion" ? t("Sin lugar") : t("Sin zona")) })),
    ]);
    if (v === "salida")
        nuevaSalida(f);
    else if (v === "festivo") {
        deshacer = JSON.parse(JSON.stringify(P));
        if (es)
            mes.festivos = mes.festivos.filter((x) => x !== f);
        else {
            mes.festivos.push(f);
            mes.salidas = mes.salidas.filter((s) => s.f !== f);
        }
        guardar(P);
        refrescar();
    }
    else if (v) {
        const Q = datos(), suyo = X.mesDe(Q, a, m), s = suyo.salidas.find((x) => x.id === v);
        if (s)
            quitarDelMes(Q, suyo, s);
    }
}
function nuevaSalida(f) {
    const P = datos();
    const [aa, mm] = f.slice(0, 7).split("-").map(Number);
    const mes = X.mesDe(P, aa, mm);
    const tu = P.turnos.find((x) => Number(x.dia) === L.diaSemana(f));
    const s = { id: X.id(), f, ini: tu ? tu.ini : "10:00", fin: tu ? tu.fin : "12:30", zona: tu ? tu.zona : (P.zonas[0] || ""), plazas: tu ? Number(tu.plazas) || 0 : 2,
        grupo: tu ? !!tu.grupo : false, reunionEnZona: !!tu?.reunionEnZona, enc: "", hs: [] };
    mes.festivos = mes.festivos.filter((x) => x !== f);
    mes.salidas.push(s);
    mes.salidas.sort(X.ordenSalidas);
    guardar(P);
    estado.a = aa;
    estado.m = mm;
    refrescar();
    editarSalida(s.id);
}
// ---------------------------------------------------------------- una salida
function editarSalida(sid) {
    const P = datos();
    const entrada = Object.values(P.meses).flatMap(mes => mes.salidas.filter(s => s.id === sid).map(s => ({ mes, s })))[0];
    if (!entrada)
        return;
    const { mes, s } = entrada;
    if (s.tipo === "salida_congregacion") {
        editarSalidaCongregacion(P, mes, s);
        return;
    }
    const copia = structuredClone(s);
    const dia = L.diaSemana(s.f);
    const G = X.grupos(S.datos.cfg);
    const ese = (n) => mes.salidas.some((y) => y !== s && y.f === s.f && y.tipo !== "salida_congregacion" && [y.enc, ...(y.hs || [])].some((z) => z && L.clave(z) === L.clave(n)));
    const [anio, mesNumero] = s.f.split("-").map(Number);
    const cuentas = X.cuentas(P, anio, mesNumero);
    const cuantas = (n) => { const c = cuentas[L.clave(n)]; return c ? c.enc + c.hs : 0; };
    const cuerpo = el(`<div class="form-col ppoc-editar"></div>`);
    const pintar = () => {
        cuerpo.innerHTML = "";
        const fila = el(`<div class="ppoc-fila2">
      <label>${esc(t("Empieza"))}<input type="time" min="00:00" step="900" class="ini" value="${esc(copia.ini)}"></label>
      <label>${esc(t("Termina"))}<input type="time" min="00:00" step="900" class="fin" value="${esc(copia.fin)}"></label></div>`);
        $(".ini", fila).onchange = (e) => { copia.ini = e.target.value; };
        $(".fin", fila).onchange = (e) => { copia.fin = e.target.value; };
        cuerpo.appendChild(fila);
        const zonas = [...new Set([...P.zonas, copia.zona].filter(Boolean))];
        const z = el(`<label>${esc(t("Zona"))}<select class="zona"><option value="">${esc(t("Sin zona"))}</option>${zonas.map((x) => `<option ${x === copia.zona ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`);
        $("select", z).onchange = (e) => { if (X.salidaVinculada(mes, copia))
            copia.otroLugar = true; copia.zona = e.target.value; pintar(); };
        cuerpo.appendChild(z);
        const candidatas = mes.salidas.filter((salida) => salida.tipo === "salida_congregacion" && salida.turno && salida.f === copia.f && salida.zona);
        if (candidatas.length) {
            const vinculo = el(`<label>${esc(t("Salida de la congregación vinculada"))}<select class="salida-vinculada"><option value="">${esc(t("Sin vincular"))}</option>${candidatas.map((salida) => `<option value="${esc(salida.turno)}" ${X.salidaVinculada(mes, copia) === salida ? "selected" : ""}>${esc(salida.ini + " · " + salida.zona)}</option>`).join("")}</select></label>`);
            $("select", vinculo).onchange = (e) => { copia.salidaCongregacion = e.target.value || undefined; copia.otroLugar = !!copia.salidaCongregacion; if (copia.salidaCongregacion)
                copia.reunionEnZona = false; pintar(); };
            cuerpo.appendChild(vinculo);
        }
        if (!X.salidaVinculada(mes, copia)) {
            const reunion = el(`<label class="check"><input type="checkbox" ${copia.reunionEnZona ? "checked" : ""}> ${esc(t("La reunión para la salida se hace en esta zona"))}</label>`);
            $("input", reunion).onchange = (e) => { copia.reunionEnZona = e.target.checked; pintar(); };
            cuerpo.appendChild(reunion);
        }
        else {
            const vinculada = X.salidaVinculada(mes, copia);
            const acceso = el(`<div><p class="suave peq">${esc(t("La salida de la congregación está vinculada a este carrito."))}</p><div class="ppoc-acceso"><button class="btn" type="button">${esc(t("Editar la salida de la congregación"))}</button><button class="btn quitar-vinculada" type="button">${ico("papelera")}<span>${esc(t("Quitar la salida de la congregación"))}</span></button></div></div>`);
            $("button", acceso).onclick = () => { d.cerrar(); editarSalida(vinculada.id); };
            $(".quitar-vinculada", acceso).onclick = () => { d.cerrar(); quitarDelMes(P, mes, vinculada); };
            cuerpo.appendChild(acceso);
        }
        const tipo = el(`<label class="check"><input type="checkbox" ${copia.grupo ? "checked" : ""}> ${esc(t("Solo el responsable de un grupo (como los sábados)"))}</label>`);
        $("input", tipo).onchange = (e) => { copia.grupo = e.target.checked; if (copia.grupo)
            copia.hs = []; pintar(); };
        cuerpo.appendChild(tipo);
        if (copia.grupo) {
            const gs = [...Array(G.n).keys()].map((i) => i + 1);
            const g = el(`<label>${esc(t("Grupo"))}<select class="ng"><option value="">${esc(t("Ninguno"))}</option>${gs.map((n) => `<option value="${n}" ${n === copia.n_grupo ? "selected" : ""}>${esc(t("Grupo {n}", { n }))}</option>`).join("")}</select></label>`);
            $("select", g).onchange = (e) => { copia.n_grupo = Number(e.target.value) || 0; copia.enc = copia.n_grupo ? X.responsable(S.datos.cfg, S.datos.hermanos.lista, copia.n_grupo) : ""; pintar(); };
            cuerpo.appendChild(g);
            if (!G.n)
                cuerpo.appendChild(el(`<p class="suave peq" style="margin:0">${esc(t("Aún no hay grupos. Ponlos en el apartado Grupos."))}</p>`));
        }
        // el encargado (o el responsable del grupo)
        const posibles = hermanosDentro().filter((h) => !(copia.hs || []).some((n) => L.clave(n) === L.clave(h.nombre)) && (copia.grupo ? h.sexo === "H" : !copia.reunionEnZona || X.puedeEncargarse(h) || L.clave(h.nombre) === L.clave(copia.enc || "")))
            .sort((x, y) => (Number(copia.reunionEnZona ? X.quiereEncargarse(y, dia, copia.ini) : X.quiere(y, dia, copia.ini)) - Number(copia.reunionEnZona ? X.quiereEncargarse(x, dia, copia.ini) : X.quiere(x, dia, copia.ini))) || cuantas(x.nombre) - cuantas(y.nombre) || x.nombre.localeCompare(y.nombre));
        const e = el(`<label>${esc(copia.grupo ? t("Responsable") : copia.reunionEnZona ? t("Encargado de la salida") : t("Hermano"))}<select class="enc"><option value="">${esc(t("Nadie"))}</option>
      ${posibles.map((h) => `<option value="${esc(h.nombre)}" ${L.clave(h.nombre) === L.clave(copia.enc || "") ? "selected" : ""}>${esc(h.nombre)}${ese(h.nombre) ? " · " + esc(t("ya sale ese día")) : L.fueraEntre(h, copia.f) ? " · " + esc(t("fuera")) : ""}</option>`).join("")}</select></label>`);
        $("select", e).onchange = (ev) => { copia.enc = ev.target.value; pintar(); };
        cuerpo.appendChild(e);
        if (copia.grupo)
            return;
        const pl = el(`<label>${esc(t("Hermanos en los carritos"))}<input type="number" min="0" max="12" class="plazas" value="${Number(copia.plazas) || 0}"></label>`);
        $("input", pl).onchange = (ev) => { copia.plazas = Math.max(0, Math.min(12, Number(ev.target.value) || 0)); pintar(); };
        cuerpo.appendChild(pl);
        const lista = el(`<div class="ppoc-hs"></div>`);
        (copia.hs || []).forEach((n, i) => {
            const r = el(`<div class="ppoc-hfila"><span>${esc(n)}</span><button class="btn icono-solo" aria-label="${esc(t("Quitar"))}" title="${esc(t("Quitar"))}">✕</button></div>`);
            $("button", r).onclick = () => { copia.hs.splice(i, 1); pintar(); };
            lista.appendChild(r);
        });
        cuerpo.appendChild(lista);
        const ya = new Set([copia.enc, ...(copia.hs || [])].filter(Boolean).map(L.clave));
        const otros = hermanosDentro().filter((h) => !ya.has(L.clave(h.nombre)))
            .sort((x, y) => (Number(X.quiere(y, dia, copia.ini)) - Number(X.quiere(x, dia, copia.ini))) || (Number(ese(x.nombre)) - Number(ese(y.nombre))) || cuantas(x.nombre) - cuantas(y.nombre) || x.nombre.localeCompare(y.nombre));
        const ad = el(`<select class="anadir"><option value="">${esc(t("Añadir un hermano…"))}</option>
      ${otros.map((h) => `<option value="${esc(h.nombre)}">${esc(h.nombre)}${X.quiere(h, dia, copia.ini) ? " ✓" : ""}${ese(h.nombre) ? " · " + esc(t("ya sale ese día")) : ""} (${cuantas(h.nombre)})</option>`).join("")}</select>`);
        ad.onchange = () => { if (ad.value) {
            copia.hs = [...(copia.hs || []), ad.value];
            if (X.participantes(copia) > copia.plazas)
                copia.plazas = X.participantes(copia);
            pintar();
        } };
        cuerpo.appendChild(ad);
        const van = [...new Set([copia.enc, ...(copia.hs || [])].filter(Boolean))].map((n) => S.datos.hermanos.lista.find((h) => L.clave(h.nombre) === L.clave(n)));
        if (copia.plazas === 2 && van.length === 2 && !X.puedenIrLosDos(S.datos.hermanos.lista, van[0], van[1]))
            cuerpo.appendChild(el(`<p class="suave peq ppoc-mixto" style="margin:0">${esc(t("Son un hermano y una hermana y no constan como matrimonio. Puedes dejarlo así."))}</p>`));
        cuerpo.appendChild(el(`<p class="suave peq" style="margin:0">${esc(t("✓ = quiere salir ese día. Entre paréntesis, cuántas veces sale este mes."))}</p>`));
    };
    pintar();
    const d = dialogo({ titulo: L.fechaLarga(s.f, idiomaActual()), cuerpo, lateral: `.ppoc-sal[data-id="${s.id}"]`,
        pie: [
            { texto: esTurno(s) ? t("Quitar turno") : t("Quitar salida"), icono: "papelera", clase: "peligro", accion: (d) => { d.cerrar(); quitarDelMes(P, mes, s); } },
            { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    Object.assign(s, copia, { hs: (copia.hs || []).filter(Boolean) });
                    mes.salidas.sort(X.ordenSalidas);
                    guardar(P);
                    d.cerrar();
                    refrescar();
                } },
        ]
    });
}
function editarSalidaCongregacion(P, mes, s) {
    const copia = structuredClone(s);
    const dia = L.diaSemana(s.f);
    const posibles = hermanosDentro().filter((h) => X.puedeEncargarse(h) || L.clave(h.nombre) === L.clave(copia.enc || ""))
        .sort((a, b) => Number(X.quiereDirigirSalida(b, dia, copia.ini)) - Number(X.quiereDirigirSalida(a, dia, copia.ini)) || a.nombre.localeCompare(b.nombre));
    const cuerpo = el(`<div class="form-col ppoc-editar">
    <label>${esc(t("Hora"))}<input class="hora" type="time" step="900" value="${esc(copia.ini)}"></label>
    <label>${esc(t("Lugar de reunión"))}<input class="lugar" type="text" list="ppoc-lugares-dia" placeholder="${esc(t("Lugar por decidir"))}" value="${esc(copia.zona)}"></label>
    <datalist id="ppoc-lugares-dia">${lugares().map((z) => `<option value="${esc(z)}">`).join("")}</datalist>
    <label>${esc(t("Encargado de la salida"))}<select class="enc"><option value="">${esc(t("Nadie"))}</option>${posibles.map((h) => `<option value="${esc(h.nombre)}" ${L.clave(h.nombre) === L.clave(copia.enc || "") ? "selected" : ""}>${esc(h.nombre)}${X.quiereDirigirSalida(h, dia, copia.ini) ? " ✓" : ""}</option>`).join("")}</select></label>
    <p class="suave peq">${esc(t("✓ = puede dirigir en esta franja."))}</p></div>`);
    const nG = X.grupos(S.datos.cfg).n;
    if (nG || copia.grupos) {
        const q = el(`<div class="ppoc-quien-sale"></div>`);
        let dosEnDos = enParejas(copia);
        cuerpo.insertBefore(q, cuerpo.lastElementChild);
        const pintar = () => {
            q.innerHTML = `<span class="suave peq">${esc(t("Quién sale"))}</span>`;
            const ps = pildorasGrupos(copia.sitios ? undefined : copia.grupos, (v) => {
                if (v)
                    copia.grupos = v;
                else
                    delete copia.grupos;
                delete copia.regla;
                dosEnDos = false;
                if (copia.sitios) {
                    delete copia.sitios;
                    pintar();
                }
            });
            if (nG > 1) {
                const suya = P.salidasCongregacion.find((x) => x.id === s.turno);
                /** Lo que ya tenía su sitio se queda igual; lo nuevo, con el responsable del primer grupo que lo tenga. */
                const poner = (parejas) => {
                    const antes = copia.sitios || [];
                    copia.grupos = Array.from({ length: nG }, (_, i) => i + 1);
                    copia.sitios = X.sitiosDe(parejas, suya?.lugaresGrupo, copia.zona).map((x) => antes.find((y) => X.gruposSitio(y).join() === X.gruposSitio(x).join())
                        || { ...x, enc: X.gruposSitio(x).map((g) => X.responsable(S.datos.cfg, S.datos.hermanos.lista, g)).find(Boolean) || "" });
                };
                const tipos = [{ dos: false, txt: t("Cada grupo en su sitio"), parejas: () => X.completarParejas([], nG) }];
                if (nG > 2)
                    tipos.push({ dos: true, txt: t("Grupos de dos en dos"), parejas: () => X.parejasSiguientes(nG) });
                for (const { dos, txt, parejas } of tipos) {
                    const on = !!copia.sitios && dosEnDos === dos;
                    const b = el(`<button type="button" class="pildora ${on ? "activa" : ""}" aria-pressed="${on}">${esc(txt)}</button>`);
                    b.onclick = () => {
                        delete copia.regla;
                        if (on) {
                            delete copia.sitios;
                            delete copia.grupos;
                            dosEnDos = false;
                        }
                        else {
                            dosEnDos = dos;
                            poner(parejas());
                        }
                        pintar();
                    };
                    ps.appendChild(b);
                }
                q.appendChild(ps);
                // la regla se conserva: el mes que viene las parejas siguen su turno
                if (dosEnDos)
                    q.appendChild(elegirParejas((copia.sitios || []).map(X.gruposSitio), nG, (l) => { poner(l); pintar(); }));
            }
            else
                q.appendChild(ps);
            // con cada grupo en su sitio, el lugar y el encargado se ponen en cada uno
            for (const c of [".lugar", ".enc"])
                $(c, cuerpo).closest("label").hidden = !!copia.sitios;
            for (const x of copia.sitios || []) {
                const f = el(`<div class="ppoc-sitio-ed"><b>${esc(sitioTxt(x))}</b><input type="text" class="s-lugar" list="ppoc-lugares-dia" aria-label="${esc(t("Lugar de reunión"))}" placeholder="${esc(t("Lugar por decidir"))}" value="${esc(x.lugar)}">
          <select class="s-enc" aria-label="${esc(t("Encargado de la salida"))}"><option value="">${esc(t("Sin encargado"))}</option>${hermanosDentro().filter((h) => X.puedeEncargarse(h) || L.clave(h.nombre) === L.clave(x.enc)).map((h) => `<option value="${esc(h.nombre)}" ${L.clave(h.nombre) === L.clave(x.enc) ? "selected" : ""}>${esc(h.nombre)}</option>`).join("")}</select></div>`);
                $(".s-lugar", f).oninput = (e) => { x.lugar = e.target.value; x.decidido = true; };
                $(".s-enc", f).onchange = (e) => { x.enc = e.target.value; };
                q.appendChild(f);
            }
        };
        pintar();
    }
    dialogo({ titulo: t("Salida de la congregación"), cuerpo, pie: [
            { texto: t("Quitar salida"), icono: "papelera", clase: "peligro", accion: (d) => { d.cerrar(); quitarDelMes(P, mes, s); } },
            { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    copia.ini = $(".hora", cuerpo).value;
                    copia.zona = $(".lugar", cuerpo).value.trim();
                    copia.enc = $(".enc", cuerpo).value;
                    if (copia.sitios) {
                        copia.enc = "";
                        for (const x of copia.sitios) {
                            x.lugar = x.lugar.trim();
                            if (!x.lugar)
                                delete x.decidido;
                        }
                    }
                    if (!copia.ini || (!copia.zona && !copia.grupos?.length)) {
                        toast(t("Indica la hora y el lugar de reunión."));
                        return;
                    }
                    delete s.grupos;
                    delete s.regla;
                    delete s.sitios;
                    Object.assign(s, copia);
                    mes.salidas.sort(X.ordenSalidas);
                    guardar(P);
                    d.cerrar();
                    refrescar();
                } },
        ] });
}
// ---------------------------------------------------------------- turnos (con sus zonas) y salidas
let filaAbierta = "";
let horasPendientes = null; // escritas, pero aún sin guardar
const horasMal = (ini, fin) => !!ini && !!fin && fin <= ini;
/** Una línea (turno o salida semanal) que se abre al tocarla para cambiarla. Solo hay una abierta a la vez. */
function filaPlegable(clase, id, contenido) {
    const abierta = filaAbierta === id;
    const fila = el(`<div class="ppoc-fila ${clase} ${abierta ? "abierto" : ""}" data-id="${esc(id)}"><button type="button" class="ppoc-fila-linea" aria-expanded="${abierta}">${contenido}<span class="pt-flecha">${ico("abajo")}</span></button></div>`);
    $(".ppoc-fila-linea", fila).onclick = () => {
        if (horasPendientes)
            toast(t("Las horas no se han cambiado: el turno tenía que acabar después de empezar."));
        horasPendientes = null;
        filaAbierta = abierta ? "" : id;
        refrescar();
        $(`.ppoc-fila[data-id="${CSS.escape(id)}"] .ppoc-fila-linea`)?.focus({ preventScroll: true });
    };
    return { fila, abierta };
}
/** Una lista de sitios que se añaden y se quitan: las zonas de los carritos o los lugares de salida. Son independientes. */
function cartaLista(cont, c) {
    const zc = el(`<div class="carta ppoc-zonas"><h2>${esc(c.titulo)}</h2>
    <p class="suave peq">${esc(c.texto)}</p>
    <div class="pildoras zl"></div>
    <div class="ppoc-nueva"><input type="text" aria-label="${esc(c.nombre)}" placeholder="${esc(c.nombre)}"><button class="btn">${ico("mas1")}<span>${esc(t("Añadir"))}</span></button></div></div>`);
    const esta = (l, z) => l.some((x) => L.clave(x) === L.clave(z));
    for (const z of c.ver()) {
        const b = el(`<button class="pildora activa" title="${esc(t("Quitar"))}">${esc(z)} ✕</button>`);
        b.onclick = async () => {
            if (!await confirmar(c.quitar, c.pregunta(z), { si: t("Quitar"), peligro: true }))
                return;
            const i = c.ver().indexOf(z);
            c.poner(c.ver().filter((x) => x !== z));
            refrescar();
            toast(c.quitado, { accion: { texto: t("Deshacer"), fn: () => {
                        const l = c.ver();
                        if (esta(l, z))
                            return;
                        l.splice(i, 0, z);
                        c.poner(l);
                        refrescar();
                    } } });
        };
        $(".zl", zc).appendChild(b);
    }
    if (!c.ver().length)
        $(".zl", zc).appendChild(el(`<span class="suave peq">${esc(c.vacio)}</span>`));
    const inp = $(".ppoc-nueva input", zc);
    const anadir = () => {
        const v = inp.value.trim();
        if (!v)
            return;
        if (!esta(c.ver(), v))
            c.poner([...c.ver(), v]);
        refrescar();
    };
    $(".ppoc-nueva button", zc).onclick = anadir;
    inp.onkeydown = (e) => { if (e.key === "Enter")
        anadir(); };
    cont.appendChild(zc);
}
const lugares = () => X.lugaresSalida(S.datos.cfg.ppoc_lugares, datos());
function guardarLugares(l) { S.datos.cfg.ppoc_lugares = l; S.guardar("cfg"); }
/** Antes de cambiar el lugar de una salida: deja apuntada la lista, para que no pierda el que tenía. */
function fijarLugares() { if (!Array.isArray(S.datos.cfg.ppoc_lugares) && lugares().length)
    guardarLugares(lugares()); }
// ---------------------------------------------------------------- 1.0.161 el mes a la vista: quién sale cada semana
const diaMin = (d) => diaLargo(d).toLowerCase();
/** «sábado» → «sábados»; de lunes a viernes no cambia. */
const diasMin = (d) => diaMin(d) + (d >= 5 ? "s" : "");
const quienTxt = (r) => !r ? t("Sin elegir") : r.quien === "turno" ? t("Un grupo cada vez, por turno") : r.quien === "cada" ? t("Cada grupo en su sitio") : r.quien === "parejas" ? t("Grupos de dos en dos") : r.quien === "grupos" && !r.grupos.length ? t("Elige los grupos") : gruposTxt(r.quien === "todos" ? [] : r.grupos);
/** La semana que se está cambiando («id de la salida|número») y la salida con el día, la hora y el lugar a la vista. */
let semanaAbierta = "", datosAbiertos = "";
/** Si solo hay una salida, se enseña abierta la primera vez. */
let unaVista = false;
const plegadas = new Set();
/** Lo que casi nunca se toca, recogido en una línea. */
function plegable(cont, clave, titulo, resumen, carta) {
    const d = el(`<details class="carta ppoc-plegable" data-pl="${clave}" ${plegadas.has(clave) ? "open" : ""}><summary><span><b>${esc(titulo)}</b><small>${esc(resumen)}</small></span>${ico("abajo")}</summary></details>`);
    d.ontoggle = () => { if (d.open)
        plegadas.add(clave);
    else
        plegadas.delete(clave); };
    carta.classList.remove("carta");
    d.appendChild(carta);
    cont.appendChild(d);
}
/** Los lugares para elegir, y el que ya tenía aunque no esté en la lista. */
function opcionesLugar(suyo, quitar = "") {
    const l = [...lugares()];
    if (suyo && !l.some((z) => L.clave(z) === L.clave(suyo)))
        l.push(suyo);
    return l.filter((z) => !quitar || L.clave(z) !== L.clave(quitar)).map((z) => `<option ${suyo && L.clave(z) === L.clave(suyo) ? "selected" : ""}>${esc(z)}</option>`).join("");
}
const siempreTxt = (salida) => t("El de siempre ({l})", { l: salida.lugar || t("Sin lugar") });
/** Dónde se reúne cada grupo, o las parejas. Vale para todas las semanas en que salen así. */
function dondeGrupos(salida, quien, cambiado) {
    const n = X.grupos(S.datos.cfg).n, pone = salida.lugaresGrupo || {};
    const l = el(`<div class="ppoc-sitios-grupo"><b>${esc(t("¿Dónde se reúnen?"))}</b></div>`);
    const filas = [...(quien === "parejas" ? ["parejas"] : []), ...(quien === "cada" || pone.parejas === undefined ? Array.from({ length: n }, (_, i) => String(i + 1)) : [])];
    for (const g of filas) {
        const dos = g === "parejas", resp = dos ? "" : X.responsable(S.datos.cfg, S.datos.hermanos.lista, Number(g)), suyo = pone[g] || "";
        const f = el(`<label class="ppoc-sitio-g"><span>${esc(dos ? t("Todas las parejas") : t("Grupo {n}", { n: g }))}${dos ? "" : ` <small>${esc(resp || t("Sin responsable"))}</small>`}</span>
      <select data-g="${g}"><option value="">${esc(dos ? t("El de uno de los dos grupos") : siempreTxt(salida))}</option><option value="?" ${pone[g] === "" ? "selected" : ""}>${esc(t("Por decidir"))}</option>${opcionesLugar(suyo, dos ? "" : salida.lugar)}</select></label>`);
        $("select", f).onchange = (e) => {
            const v = e.target.value, x = salida.lugaresGrupo ||= {};
            if (v)
                x[g] = v === "?" ? "" : v;
            else
                delete x[g];
            cambiado();
        };
        l.appendChild(f);
    }
    return l;
}
/** Los lugares de un día, sin repetir. */
const dondeTxt = (sitios) => [...new Set(sitios.map((x) => lugarTxt(x.lugar)))].join(" · ");
const parejasTxt = (l) => l.map(gruposTxt).join(" · ");
function quienSale(P, salida) {
    const d = Number(salida.dia), [a, m] = mesActual(), n = X.grupos(S.datos.cfg).n, cfg = S.datos.cfg, mes = nomMes(a, m).toLowerCase();
    const semanas = X.semanasDe(P, cfg, salida, a, m), reglas = semanas.map((s) => s.regla), hay = !!salida.reglas?.length;
    const cambiado = () => { guardar(P); refrescar(); };
    const fijar = (l) => { X.fijarSemanas(salida, l); cambiado(); };
    // como quedaría repartido desde hoy; lo pasado se queda
    const hoy = L.hoyIso(), dia1 = X.diasDelMes(a, m)[0], { plan } = X.planGrupos(P, cfg, salida, a, m, { rehacerDesde: hoy > dia1 ? hoy : dia1 });
    const fechas = X.diasDelMes(a, m).filter((f) => L.diaSemana(f) === d);
    const c = el(`<div class="ppoc-reglas todo"><h3>${esc(t("¿Quién sale cada {dia}?", { dia: diaMin(d) }))}</h3>
    <p class="suave peq">${esc(hay && reglas.some((r) => r?.cuando !== undefined && (typeof r.cuando !== "number" || r.cuando < 1))
        ? t("Hasta ahora Atril elegía las semanas. Al cambiar una, todas se quedan como las ves, igual cada mes.") : t("Toca una semana para cambiarla. Se repite todos los meses."))}</p></div>`);
    // el reparto más corriente, con un toque
    if (!hay && n > 2) {
        const b = el(`<div class="ppoc-reparto-mes"><button type="button" class="btn acento usar-reparto">${ico("varita")}<span>${esc(t("Rellenar con lo más corriente"))}</span></button><p class="suave peq">${esc(t("Una semana toda la congregación, otra cada grupo en su sitio y las demás de dos en dos."))}</p></div>`);
        $(".usar-reparto", b).onclick = () => fijar(["todos", "parejas", "cada", "parejas", "parejas"].map((quien) => ({ id: X.id(), quien, grupos: [], veces: 1, cuando: 0 })));
        c.appendChild(b);
    }
    const lista = el(`<div class="ppoc-semanas"></div>`);
    semanas.forEach(({ regla: r, plan: limpio }, i) => {
        const clave = `${salida.id}|${i + 1}`, abierta = semanaAbierta === clave, f = fechas[i], p = plan.find((x) => x.f === f);
        const suyo = p && r && p.regla === r.id ? p : limpio, sitios = suyo?.sitios;
        // debajo, con quién y dónde; y si ese mes no es como siempre, se dice
        const con = r?.quien === "parejas" ? parejasTxt(sitios ? sitios.map(X.gruposSitio) : r.parejas ? X.completarParejas(r.parejas, n) : []) : r?.quien === "turno" && suyo?.grupos?.length ? gruposTxt(suyo.grupos) : "";
        const donde = !r ? "" : r.quien === "parejas" || r.quien === "cada" ? sitios ? dondeTxt(sitios) : "" : r.lugar || salida.lugar || t("Sin lugar");
        const igual = (x) => JSON.stringify([x?.grupos, x?.sitios?.map(X.gruposSitio)]);
        const nota = !f ? t("Solo los meses con cinco {dias}", { dias: diasMin(d) }) : !p ? t("Este mes no hay salida") : p.grupos && igual(p) !== igual(limpio) ? t("Este mes: {q}", { q: quienesTxt(p) }) : "";
        const w = el(`<div class="ppoc-sem ${abierta ? "abierta" : ""}" data-n="${i + 1}"><button type="button" class="ppoc-sem-linea" aria-expanded="${abierta}">
      <span class="cual"><b>${esc(t("{n}.º {dia}", { n: i + 1, dia: diaMin(d) }))}</b>${f ? `<small>${esc(dm(f))}</small>` : ""}</span>
      <span class="que"><b class="quien ${r ? "" : "nada"}">${esc(quienTxt(r))}</b>${con ? `<small class="con">${esc(con)}</small>` : ""}${donde ? `<small class="donde">${esc(donde)}</small>` : ""}${nota ? `<small class="nota">${esc(nota)}</small>` : ""}</span>${ico("abajo")}</button></div>`);
        $(".ppoc-sem-linea", w).onclick = () => {
            semanaAbierta = abierta ? "" : clave;
            refrescar();
            $(`.ppoc-fila[data-id="${CSS.escape(salida.id)}"] .ppoc-sem[data-n="${i + 1}"] .ppoc-sem-linea`)?.focus({ preventScroll: true });
        };
        if (abierta)
            w.appendChild(editarSemana(salida, r, sitios, (x) => fijar(reglas.map((y, j) => {
                if (j === i)
                    return x;
                // las semanas de dos en dos llevan las mismas parejas: al cambiar una, cambian las que iban igual
                if (r?.quien === "parejas" && x?.quien === "parejas" && y?.quien === "parejas" && JSON.stringify(y.parejas) === JSON.stringify(r.parejas)) {
                    const { parejas: _, ...z } = y;
                    return { ...z, ...(x.parejas ? { parejas: x.parejas } : {}) };
                }
                return y;
            })), () => fijar(reglas)));
        lista.appendChild(w);
    });
    c.appendChild(lista);
    const dos = X.parejasDosMeses(P, cfg, salida, a, m, plan);
    if (dos)
        c.appendChild(el(`<div class="ppoc-rueda"><b>${esc(t("Las parejas cambian cada mes"))}</b>${dos.map((l, i) => `<span><small>${esc(nomMes(m + i > 12 ? a + 1 : a, m + i > 12 ? 1 : m + i))}</small> ${esc(parejasTxt(l))}</span>`).join("")}</div>`));
    if (!hay)
        return c;
    const ahora = (P.meses[X.claveMes(a, m)]?.salidas || []).filter((s) => s.tipo === "salida_congregacion" && s.turno === salida.id);
    if (ahora.some((s) => !X.igualPlan(s, plan.find((p) => p.f === s.f), salida))) {
        const b = el(`<div class="ppoc-reparto-mes ppoc-distinto"><p>${esc(t("{mes} ya está hecho de otra manera.", { mes: nomMes(a, m) }))}</p><button type="button" class="btn acento poner-plan"><span>${esc(t("Ponerlo así en {mes}", { mes }))}</span></button></div>`);
        $(".poner-plan", b).onclick = () => {
            deshacer = structuredClone(P);
            const mio = X.mesDe(P, a, m);
            X.ponerPlan(mio, salida, plan, { cambiaEnc: X.extras(S.datos.cfg).encGrupo });
            // donde ha quedado sin encargado, se busca uno (sin tocar nada más del mes)
            const hecho = X.mesDe(X.repartirMes(structuredClone(P), S.datos.hermanos.lista, S.datos.cfg, a, m), a, m);
            for (const s of mio.salidas)
                if (s.tipo === "salida_congregacion" && s.turno === salida.id) {
                    const z = hecho.salidas.find((y) => y.id === s.id);
                    if (z) {
                        s.enc = z.enc;
                        if (z.sitios)
                            s.sitios = z.sitios;
                    }
                }
            cambiado();
            toast(t("Hecho. Ya sale en el mes."), { accion: { texto: t("Deshacer"), fn: () => { guardar(deshacer); deshacer = null; refrescar(); } } });
        };
        c.appendChild(b);
    }
    return c;
}
/** Una semana abierta: quién sale, con quién y dónde. «cambia» la guarda; «lugares», cuando solo cambia dónde se reúnen los grupos. */
function editarSemana(salida, r, sitios, cambia, sitiosCambiados) {
    const n = X.grupos(S.datos.cfg).n, e = el(`<div class="ppoc-sem-edit"><div class="pildoras quienes"></div></div>`);
    const pildora = (caja, txt, on, fn, q = "") => {
        const b = el(`<button type="button" class="pildora ${on ? "activa" : ""}" ${q ? `data-q="${q}"` : ""} aria-pressed="${on}">${esc(txt)}</button>`);
        b.onclick = fn;
        caja.appendChild(b);
    };
    // al cambiar quién sale es otra regla: así los turnos y las parejas de los meses anteriores no se confunden
    const elige = (quien) => { if (r?.quien !== quien)
        cambia({ id: X.id(), quien, grupos: [], veces: 1, cuando: 0, ...(r?.lugar ? { lugar: r.lugar } : {}) }); };
    const quienes = [["todos", t("Toda la congregación")], ...(n > 1 ? [["cada", t("Cada grupo en su sitio")]] : []), ...(n > 2 || r?.quien === "parejas" ? [["parejas", t("Grupos de dos en dos")]] : []),
        ...(n ? [["grupos", t("Algunos grupos")]] : []), ...(n > 1 ? [["turno", t("Un grupo cada vez, por turno")]] : [])];
    for (const [q, txt] of quienes)
        pildora($(".quienes", e), txt, r?.quien === q, () => elige(q), q);
    if (r)
        pildora($(".quienes", e), t("Sin elegir"), false, () => cambia(null), "nada");
    if (!n)
        e.appendChild(el(`<p class="suave peq">${esc(t("Aún no hay grupos. Ponlos en el apartado Grupos."))}</p>`));
    if (!r)
        return e;
    if (r.quien === "grupos") {
        const caja = el(`<div class="ppoc-sem-parte"><b>${esc(t("¿Qué grupos salen juntos?"))}</b><div class="pildoras"></div></div>`);
        for (let g = 1; g <= n; g++)
            pildora($(".pildoras", caja), t("Grupo {n}", { n: g }), r.grupos.includes(g), () => cambia({ ...r, grupos: r.grupos.includes(g) ? r.grupos.filter((x) => x !== g) : [...r.grupos, g].sort((x, y) => x - y) }));
        e.appendChild(caja);
    }
    if (r.quien === "parejas") {
        const caja = el(`<div class="ppoc-sem-parte ppoc-como-parejas"><b>${esc(t("¿Con quién va cada grupo?"))}</b><div class="pildoras"></div></div>`), { parejas: _, ...suelta } = r;
        pildora($(".pildoras", caja), t("Cambian cada mes"), !r.parejas, () => cambia(suelta));
        pildora($(".pildoras", caja), t("Siempre los mismos"), !!r.parejas, () => { if (!r.parejas)
            cambia({ ...r, parejas: sitios ? sitios.map(X.gruposSitio) : X.parejasSiguientes(n) }); });
        if (r.parejas)
            caja.appendChild(elegirParejas(r.parejas, n, (l) => cambia({ ...r, parejas: l })));
        else
            caja.appendChild(el(`<p class="suave peq">${esc(t("Todo el mes con el mismo grupo y el mes siguiente con otro, hasta pasar por todos. Si son impares, uno sale solo."))}</p>`));
        e.appendChild(caja);
    }
    if (r.quien === "cada" || r.quien === "parejas")
        e.appendChild(dondeGrupos(salida, r.quien, sitiosCambiados));
    else {
        const f = el(`<label class="ppoc-sem-parte"><b>${esc(t("¿Dónde se reúnen?"))}</b><select class="sem-lugar"><option value="">${esc(siempreTxt(salida))}</option>${opcionesLugar(r.lugar || "", salida.lugar)}</select></label>`);
        $("select", f).onchange = (ev) => { const { lugar: _, ...x } = r, v = ev.target.value; cambia(v ? { ...x, lugar: v } : x); };
        e.appendChild(f);
    }
    return e;
}
/** «1.º Toda la congregación · 2.º Grupos de dos en dos…» */
function resumenSemanas(P, salida) {
    const [a, m] = mesActual();
    return X.semanasDe(P, S.datos.cfg, salida, a, m).slice(0, 4).flatMap((s, i) => s.regla ? [`${i + 1}.º ${quienTxt(s.regla)}`] : []).join(" · ");
}
/** 1.0.138: las salidas semanales de la congregación, en su propio apartado. */
/** 1.0.152: quita una salida semanal y, si ya está puesta en el mes, pregunta si se quita también de ahí. Con Deshacer. */
async function quitarSemanal(sid) {
    const hoy = L.hoyIso(), n = X.puestasDesde(datos(), sid, hoy).length;
    const v = !n ? "semanal" : await menuOpciones(t("Quitar salida semanal"), [
        { valor: "todo", icono: "papelera", color: "#8b2824", titulo: t("Quitarla también del mes"),
            texto: n === 1 ? t("Hay 1 ya puesta de hoy en adelante. Las pasadas se quedan.") : t("Hay {n} ya puestas de hoy en adelante. Las pasadas se quedan.", { n }) },
        { valor: "semanal", icono: "calendario", color: "#5c6b73", titulo: t("Quitar solo la semanal"), texto: t("Las que ya están en el mes se conservan.") },
    ]);
    if (!v)
        return;
    const P = datos(), i = P.salidasCongregacion.findIndex((x) => x.id === sid), salida = P.salidasCongregacion[i];
    if (!salida)
        return;
    const unidos = P.turnos.filter((tu) => tu.salidaCongregacion === sid).map((tu) => tu.id);
    fijarLugares();
    P.salidasCongregacion = P.salidasCongregacion.filter((x) => x !== salida);
    for (const tu of P.turnos)
        if (tu.salidaCongregacion === sid)
            delete tu.salidaCongregacion;
    const puestas = v === "todo" ? X.quitarPuestas(P, sid, hoy) : [];
    guardar(P);
    if (filaAbierta === sid)
        filaAbierta = "";
    refrescar();
    toast(n && v === "semanal" ? t("Salida quitada. Las que ya están en el mes se conservan.") : t("Salida quitada."), { accion: { texto: t("Deshacer"), fn: () => {
                const Q = datos();
                if (Q.salidasCongregacion.some((x) => x.id === sid))
                    return;
                Q.salidasCongregacion.splice(i, 0, salida);
                // y su vínculo, si el turno sigue igual y no se ha unido a otra
                for (const tu of Q.turnos)
                    if (unidos.includes(tu.id) && !tu.salidaCongregacion && Number(tu.dia) === Number(salida.dia))
                        tu.salidaCongregacion = sid;
                X.devolverPuestas(Q, puestas);
                guardar(Q);
                refrescar();
            } } });
}
function vistaSalidas(cont, P) {
    if (P.salidasCongregacion.length === 1 && !unaVista && !filaAbierta)
        filaAbierta = P.salidasCongregacion[0].id;
    unaVista = true;
    const sc = el(`<div class="carta ppoc-salidas"><h2>${esc(t("Salidas de la congregación"))}</h2>
    <p class="suave peq">${esc(t("Las que se repiten cada semana, aunque ese día no haya carrito."))}</p>
    <div class="salidas-lista"></div><button class="btn" data-a="nueva-salida">${ico("mas1")}<span>${esc(t("Añadir salida semanal"))}</span></button></div>`);
    const salidasOrdenadas = () => [...P.salidasCongregacion].sort((a, b) => a.dia - b.dia || a.hora.localeCompare(b.hora));
    for (const salida of salidasOrdenadas()) {
        const desvincularSiCambio = () => {
            let n = 0;
            for (const tu of P.turnos)
                if (tu.salidaCongregacion === salida.id && Number(tu.dia) !== Number(salida.dia)) {
                    delete tu.salidaCongregacion;
                    n++;
                }
            if (n)
                toast(t("La salida se ha desvinculado porque ya no es el mismo día."));
        };
        // 1.0.138: cada salida, una línea, igual que los turnos
        const lugar = () => esc(salida.lugar || t("Sin lugar"));
        const falta = () => !salida.hora ? t("Falta la hora") : !salida.lugar?.trim() ? t("Falta el lugar") : "";
        const suyos = P.turnos.filter((tu) => tu.salidaCongregacion === salida.id);
        const { fila, abierta } = filaPlegable("ppoc-salida-semanal", salida.id, `
      <b>${esc(diaLargo(Number(salida.dia)))}</b><span class="pt-horas">${esc(salida.hora)}</span><span class="pt-zona">${lugar()}</span>
      ${suyos.length ? `<span class="pt-cuantos">${esc(t("Con el turno de {h}", { h: suyos.map(horas).join(", ") }))}</span>` : ""}
      ${salida.reglas?.length && filaAbierta !== salida.id ? `<span class="pt-reglas">${esc(resumenSemanas(P, salida))}</span>` : ""}
      <span class="pt-revisa" ${falta() ? "" : "hidden"}>${esc(falta())}</span>`);
        if (abierta) {
            if (falta())
                datosAbiertos = salida.id; // hasta que esté completa, y sin cerrarse al acabar
            const conDatos = datosAbiertos === salida.id;
            // los lugares de salida y, si tenía otro escrito a mano, también ese
            const sitios = lugares();
            if (salida.lugar && !sitios.some((z) => L.clave(z) === L.clave(salida.lugar)))
                sitios.push(salida.lugar);
            const e = el(`<div class="ppoc-fila-edit">
      <button type="button" class="btn peq ver-datos" aria-expanded="${conDatos}">${ico("calendario")}<span>${esc(t("Cambiar día, hora o lugar"))}</span></button>
      <div class="ppoc-datos todo" ${conDatos ? "" : "hidden"}><label class="d">${esc(t("Día"))}<select class="dia">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<option value="${i}" ${Number(salida.dia) === i ? "selected" : ""}>${esc(diaLargo(i))}</option>`).join("")}</select></label>
      <label class="z">${esc(t("Hora"))}<input class="hora" type="time" step="900" value="${esc(salida.hora)}"></label>
      <label class="todo">${esc(t("Lugar de reunión"))}<select class="lugar-sel"><option value="">${esc(t("Elige el lugar"))}</option>${sitios.map((z) => `<option value="${esc(z)}" ${salida.lugar && L.clave(z) === L.clave(salida.lugar) ? "selected" : ""}>${esc(z)}</option>`).join("")}<option value="*">${esc(t("Otro lugar…"))}</option></select>
        <input class="lugar" type="text" hidden aria-label="${esc(t("Lugar de reunión"))}" value="${esc(salida.lugar)}" placeholder="${esc(t("Por ejemplo, Salón del Reino"))}"></label>
      <p class="todo suave peq vinculo">${esc(suyos.length ? t("Va con un turno de carritos. Se une o se separa en ese turno.") : t("Para unirla a un turno de carritos, abre en «Turnos» el de ese día."))}</p></div>
      <div class="pt-pie">${suyos.length ? `<button type="button" class="btn peq ver-turno">${ico("calendario")}<span>${esc(t("Ver el turno"))}</span></button>` : ""}<button type="button" class="btn peq quitar">${ico("papelera")}<span>${esc(t("Quitar salida semanal"))}</span></button></div></div>`);
            // la línea se cambia sin repintar, para no perder el toque si se pasa directamente a otra
            const alDia = () => {
                $(".pt-horas", fila).textContent = salida.hora;
                $(".pt-zona", fila).innerHTML = lugar();
                $(".pt-revisa", fila).textContent = falta();
                $(".pt-revisa", fila).hidden = !falta();
            };
            $(".ver-datos", e).onclick = () => {
                const abre = $(".ppoc-datos", e).hidden;
                datosAbiertos = abre ? salida.id : "";
                $(".ppoc-datos", e).hidden = !abre;
                $(".ver-datos", e).setAttribute("aria-expanded", String(abre));
                if (!abre)
                    refrescar(); // el lugar de siempre sale también en las semanas
            };
            $(".dia", e).onchange = (ev) => { salida.dia = Number(ev.target.value); desvincularSiCambio(); guardar(P); refrescar(); };
            $(".hora", e).onchange = (ev) => { salida.hora = ev.target.value; guardar(P); alDia(); };
            $(".lugar-sel", e).onchange = (ev) => {
                const v = ev.target.value, otro = $(".lugar", e);
                otro.hidden = v !== "*";
                if (v === "*") {
                    otro.value = "";
                    otro.focus();
                    return;
                }
                fijarLugares();
                salida.lugar = v;
                guardar(P);
                alDia();
            };
            $(".lugar", e).onchange = (ev) => { fijarLugares(); salida.lugar = ev.target.value.trim(); guardar(P); alDia(); };
            if (suyos.length)
                $(".ver-turno", e).onclick = () => { verPest("turnos"); filaAbierta = suyos[0].id; refrescar(); };
            $(".quitar", e).onclick = () => quitarSemanal(salida.id);
            e.insertBefore(quienSale(P, salida), $(".pt-pie", e));
            fila.appendChild(e);
        }
        else {
            const q = el(`<button type="button" class="btn icono-solo quitar-linea" aria-label="${esc(t("Quitar salida semanal"))}" title="${esc(t("Quitar salida semanal"))}">${ico("papelera")}</button>`);
            q.onclick = () => quitarSemanal(salida.id);
            fila.appendChild(q);
        }
        $(".salidas-lista", sc).appendChild(fila);
    }
    if (!P.salidasCongregacion.length)
        $(".salidas-lista", sc).appendChild(el(`<p class="suave">${esc(t("Aún no hay salidas. Por ejemplo: sábado a las 10:00 en el Salón del Reino."))}</p>`));
    $("[data-a=nueva-salida]", sc).onclick = () => {
        const ultima = salidasOrdenadas().at(-1);
        const dia = ultima ? Math.min(6, Number(ultima.dia) + 1) : 0;
        const hora = ultima && dia === Number(ultima.dia) ? ultima.hora : "10:00";
        filaAbierta = X.id();
        horasPendientes = null;
        P.salidasCongregacion.push({ id: filaAbierta, dia, hora, lugar: "" });
        guardar(P);
        refrescar();
    };
    cont.appendChild(sc);
    const caja = el(`<div></div>`), cuantos = lugares();
    cartaLista(caja, { titulo: t("Lugares de salida"), texto: t("Donde se reúne la congregación para salir. Van aparte de las zonas de los carritos."), nombre: t("Nombre del lugar"),
        vacio: t("Aún no hay lugares."), quitar: t("Quitar lugar"), pregunta: (z) => t("¿Seguro que quieres quitar el lugar «{lugar}»? Las salidas que ya lo usan lo conservarán.", { lugar: z }), quitado: t("Lugar quitado."), ver: lugares, poner: guardarLugares });
    plegable(cont, "lugares", t("Lugares de salida"), cuantos.length ? cuantos.join(" · ") : t("Aún no hay lugares."), caja.firstElementChild);
    if (!P.salidasCongregacion.length)
        return;
    // 1.0.149: extras, apagados mientras no se activen
    const ex = X.extras(S.datos.cfg);
    const xc = el(`<div class="carta ppoc-extras"><h2>${esc(t("Extras al rellenar"))}</h2><p class="suave peq">${esc(t("Solo si los activas. Lo que ya está puesto en el mes no cambia."))}</p>
    <label class="check"><input type="checkbox" data-x="encGrupo" ${ex.encGrupo ? "checked" : ""}><span><b>${esc(t("Encargado del grupo"))}</b><small>${esc(t("Si salen uno o varios grupos, dirige el responsable de uno de ellos."))}</small></span></label>
    <label class="check"><input type="checkbox" data-x="especiales" ${ex.especiales ? "checked" : ""}><span><b>${esc(t("Semanas especiales"))}</b><small>${esc(t("En la visita del superintendente sale toda la congregación. El fin de semana de la asamblea no hay salidas ni carritos. Se apuntan en Eventos."))}</small></span></label></div>`);
    $$("input", xc).forEach((i) => { i.onchange = () => { S.datos.cfg.ppoc_extras = { ...X.extras(S.datos.cfg), [i.dataset.x]: i.checked }; S.guardar("cfg"); refrescar(); }; });
    const activos = [ex.encGrupo && t("Encargado del grupo"), ex.especiales && t("Semanas especiales")].filter(Boolean);
    plegable(cont, "extras", t("Extras al rellenar"), activos.length ? activos.join(" · ") : t("Apagados"), xc);
}
function vistaTurnos(cont, P) {
    cartaLista(cont, { titulo: t("Zonas de los carritos"), texto: t("Los sitios donde ponéis los carritos en vuestra congregación."), nombre: t("Nombre de la zona"),
        vacio: t("Aún no hay zonas."), quitar: t("Quitar zona"), pregunta: (z) => t("¿Seguro que quieres quitar la zona «{zona}»? Los turnos y salidas que ya la usan conservarán su nombre.", { zona: z }), quitado: t("Zona quitada."),
        ver: () => datos().zonas.slice(), poner: (l) => { const Q = datos(); Q.zonas = l; guardar(Q); } });
    const tc = el(`<div class="carta ppoc-turnos"><h2>${esc(t("Turnos de cada semana"))}</h2>
    <p class="suave peq">${esc(t("Cada turno es una salida que se repite todas las semanas. Al rellenar el mes, se pone en cada día que toque."))}</p>
    <div class="tl"></div><button class="btn" data-a="nuevo">${ico("mas1")}<span>${esc(t("Añadir turno"))}</span></button></div>`);
    const orden = [...P.turnos].sort((x, y) => x.dia - y.dia || String(x.ini).localeCompare(String(y.ini)));
    for (const tu of orden) {
        // 1.0.138: cada turno, una línea; al tocarla se abre para cambiarlo
        const cuantos = tu.grupo ? t("Solo el responsable del grupo") : Number(tu.plazas) === 1 ? t("1 hermano") : t("{n} hermanos", { n: Number(tu.plazas) || 0 });
        const suya = P.salidasCongregacion.find((x) => x.id === tu.salidaCongregacion);
        const { fila: r, abierta: abierto } = filaPlegable("ppoc-turno", tu.id, `
      <b>${esc(diaLargo(Number(tu.dia)))}</b><span class="pt-horas">${esc(horas(tu))}</span><span class="pt-zona">${esc(tu.zona || t("Sin zona"))}</span><span class="pt-cuantos">${esc(cuantos)}${suya ? `<br>${esc(suya.lugar && L.clave(suya.lugar) !== L.clave(tu.zona || "") ? t("Con la salida de las {h}, en {lugar}", { h: suya.hora, lugar: suya.lugar }) : t("Con la salida de las {h}", { h: suya.hora }))}` : ""}</span>
      ${horasMal(tu.ini, tu.fin) ? `<span class="pt-revisa">${esc(t("Revisa las horas"))}</span>` : ""}`);
        $(".tl", tc).appendChild(r);
        if (!abierto)
            continue;
        const pend = horasPendientes?.id === tu.id ? horasPendientes : null;
        const e = el(`<div class="ppoc-fila-edit">
      <label class="d">${esc(t("Día"))}<select class="dia">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<option value="${i}" ${Number(tu.dia) === i ? "selected" : ""}>${esc(diaLargo(i))}</option>`).join("")}</select></label>
      <label>${esc(t("De"))}<input type="time" min="00:00" step="900" class="ini" value="${esc(pend ? pend.ini : tu.ini)}"></label>
      <label>${esc(t("A"))}<input type="time" min="00:00" step="900" class="fin" value="${esc(pend ? pend.fin : tu.fin)}"></label>
      <p class="ppoc-error-hora" role="alert" ${pend || horasMal(tu.ini, tu.fin) ? "" : "hidden"}>${esc(t("Tiene que acabar después de empezar. Hasta que lo arregles, no se guarda."))}</p>
      <label class="z">${esc(t("Zona"))}<select class="zona"><option value="">${esc(t("Sin zona"))}</option>${[...new Set([...P.zonas, tu.zona].filter(Boolean))].map((z) => `<option ${z === tu.zona ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>
      <label class="pl ${tu.grupo ? "oculto" : ""}">${esc(t("Hermanos"))}<input type="number" min="0" max="12" class="plazas" value="${Number(tu.plazas) || 0}"></label>
      <label class="check gr"><input type="checkbox" ${tu.grupo ? "checked" : ""}> ${esc(t("Solo el responsable del grupo"))}</label>
      <label class="check reunion"><input type="checkbox" ${tu.reunionEnZona ? "checked" : ""} ${tu.salidaCongregacion ? "disabled" : ""}> ${esc(t("La reunión para la salida se hace en esta zona"))}</label>
      ${P.salidasCongregacion.length ? `<label class="salida-vinculada">${esc(t("Salida de la congregación vinculada"))}<select class="salida"><option value="">${esc(t("Sin vincular"))}</option>${P.salidasCongregacion.filter((x) => x.id === tu.salidaCongregacion || (Number(x.dia) === Number(tu.dia) && x.lugar)).map((x) => `<option value="${esc(x.id)}" ${x.id === tu.salidaCongregacion ? "selected" : ""}>${esc(diaLargo(Number(x.dia)) + " " + x.hora + " · " + x.lugar)}</option>`).join("")}</select></label>` : ""}
      <div class="pt-pie"><button type="button" class="btn peq quitar">${ico("papelera")}<span>${esc(t("Quitar turno"))}</span></button></div></div>`);
        const cambia = (k, v) => { tu[k] = v; guardar(P); };
        const comprobarVinculo = () => {
            const salida = P.salidasCongregacion.find((x) => x.id === tu.salidaCongregacion);
            if (tu.salidaCongregacion && (!salida || Number(salida.dia) !== Number(tu.dia))) {
                delete tu.salidaCongregacion;
                guardar(P);
                toast(t("La salida se ha desvinculado porque ya no es el mismo día."));
            }
        };
        $(".dia", e).onchange = (ev) => { cambia("dia", Number(ev.target.value)); comprobarVinculo(); refrescar(); };
        // las dos horas se guardan a la vez, y solo si el turno acaba después de empezar
        const cambiaHoras = () => {
            const ini = $(".ini", e).value, fin = $(".fin", e).value, mal = horasMal(ini, fin);
            horasPendientes = mal ? { id: tu.id, ini, fin } : null;
            $(".ppoc-error-hora", e).hidden = !mal;
            for (const c of [$(".ini", e), $(".fin", e)])
                c.setAttribute("aria-invalid", String(mal));
            if (mal)
                return;
            tu.ini = ini;
            tu.fin = fin;
            guardar(P);
            $(".pt-horas", r).textContent = horas(tu);
            $(".pt-revisa", r)?.remove();
        };
        $(".ini", e).onchange = cambiaHoras;
        $(".fin", e).onchange = cambiaHoras;
        $(".zona", e).onchange = (ev) => { cambia("zona", ev.target.value); refrescar(); };
        $(".plazas", e).onchange = (ev) => { cambia("plazas", Math.max(0, Math.min(12, Number(ev.target.value) || 0))); refrescar(); };
        $(".gr input", e).onchange = (ev) => { cambia("grupo", ev.target.checked); refrescar(); };
        $(".reunion input", e).onchange = (ev) => cambia("reunionEnZona", ev.target.checked);
        if ($(".salida", e))
            $(".salida", e).onchange = (ev) => { tu.salidaCongregacion = ev.target.value || undefined; if (tu.salidaCongregacion)
                tu.reunionEnZona = false; guardar(P); refrescar(); };
        $(".quitar", e).onclick = () => {
            const i = P.turnos.indexOf(tu);
            P.turnos = P.turnos.filter((x) => x !== tu);
            guardar(P);
            filaAbierta = "";
            horasPendientes = null;
            refrescar();
            toast(t("Turno quitado."), { accion: { texto: t("Deshacer"), fn: () => {
                        const Q = datos();
                        if (Q.turnos.some((x) => x.id === tu.id))
                            return;
                        Q.turnos.splice(i, 0, tu);
                        guardar(Q);
                        refrescar();
                    } } });
        };
        r.appendChild(e);
    }
    if (!P.turnos.length)
        $(".tl", tc).appendChild(el(`<p class="suave">${esc(t("Aún no hay turnos. Por ejemplo: martes de 10:00 a 12:30 en la plaza, con 2 hermanos."))}</p>`));
    $("[data-a=nuevo]", tc).onclick = () => {
        const ult = orden.at(-1);
        const dia = ult ? (Number(ult.dia) + 1) % 7 : 1;
        filaAbierta = X.id();
        horasPendientes = null;
        P.turnos.push({ id: filaAbierta, dia, ini: "10:00", fin: "12:30", zona: P.zonas[0] || "", plazas: dia === 5 ? 0 : 2, grupo: dia === 5 });
        guardar(P);
        refrescar();
    };
    cont.appendChild(tc);
    const G = X.grupos(S.datos.cfg);
    const gc = el(`<div class="carta ppoc-sab"><h2>${esc(t("Sábados con los grupos"))}</h2>
    <p class="suave peq">${esc(G.n ? t("Hay {n} grupos. En los turnos «Solo el responsable del grupo», cada semana le toca a un grupo, por orden, y sale su responsable.", { n: G.n })
        : t("Aún no hay grupos. Ponlos en el apartado Grupos para que cada sábado le toque a uno."))}</p>
    <label class="check"><input type="checkbox" ${P.juntos ? "checked" : ""}> ${esc(t("Poner también qué grupos salen juntos"))}</label>
    <button class="btn" data-a="grupos">${ico("hermanos")}<span>${esc(t("Ir a los grupos"))}</span></button></div>`);
    $("input", gc).onchange = (e) => { P.juntos = e.target.checked; guardar(P); };
    $("[data-a=grupos]", gc).onclick = () => ir("grupos");
    cont.appendChild(gc);
    const nc = el(`<div class="carta ppoc-notas"><h2>${esc(t("Notas al pie del PDF"))}</h2>
    <textarea rows="4" placeholder="${esc(t("Por ejemplo: Los turnos son orientativos y pueden cambiar."))}">${esc(P.notas)}</textarea></div>`);
    $("textarea", nc).onchange = (e) => { P.notas = e.target.value; guardar(P); };
    cont.appendChild(nc);
}
// ---------------------------------------------------------------- quién sale
function vistaHermanos(cont, P) {
    const frEnc = franjasEncargado(P);
    const frCarros = franjas(P);
    const deTurno = (clave) => X.diaYHoras(P, clave, idiomaActual(), true);
    const turnoTxt = (clave) => { const x = deTurno(clave); return `${x.dia}, ${x.horas}`; };
    const fr = [...new Set([...frCarros, ...frEnc])].sort();
    const G = X.grupos(S.datos.cfg);
    const [a, m] = mesActual();
    const cuentas = X.cuentasPorTipo(P, a, m);
    const resumenPersona = (nombre, hermana) => {
        const c = cuentas[L.clave(nombre)] || { turnos: 0, salidas: 0 };
        const turnos = c.turnos === 1 ? t("1 turno") : t("{n} turnos", { n: c.turnos });
        if (hermana)
            return t("{turnos} este mes", { turnos });
        const salidas = c.salidas === 1 ? t("1 salida") : t("{n} salidas", { n: c.salidas });
        return t("{turnos} y {salidas} este mes", { turnos, salidas });
    };
    const top = el(`<div class="barra ppoc-hfiltro"><input type="search" aria-label="${esc(t("Buscar"))}" placeholder="${esc(t("Buscar"))}" value="${esc(estado.q)}" style="max-width:240px">
    ${G.n ? `<select class="g"><option value="">${esc(t("Todos los grupos"))}</option>${[...Array(G.n).keys()].map((i) => `<option value="${i + 1}" ${String(i + 1) === estado.g ? "selected" : ""}>${esc(t("Grupo {n}", { n: i + 1 }))}</option>`).join("")}</select>` : ""}</div>`);
    cont.appendChild(el(`<p class="suave peq" style="margin:0 0 8px">${esc(P.salidasCongregacion.length ? t("Marca si participa en el carrito y si puede dirigir la salida. Son disponibilidades independientes.") : t("En cada día, marca si participa y si también puede dirigir. Para dirigir debe tener ambas casillas marcadas."))}</p>`));
    if (!fr.length) {
        cont.appendChild(el(`<div class="carta pad ppoc-aviso">${esc(P.salidasCongregacion.length ? t("Primero completa una salida o un turno en «Salidas» o en «Turnos».") : t("Primero pon los turnos con carritos en «Turnos»."))}</div>`));
        return;
    }
    const vista = el(`<div class="segmento ppoc-vista"><button data-v="dia">${esc(t("Por día"))}</button><button data-v="tabla">${esc(t("Vista general"))}</button></div>`);
    cont.appendChild(vista);
    cont.appendChild(top);
    const resumen = el(`<div class="ppoc-resumen-dias"></div>`);
    const acciones = el(`<div class="ppoc-acciones-dia"></div>`);
    const deslizar = el(`<p class="suave peq ppoc-deslizar">${esc(t("Desliza la tabla para ver todos los días."))}</p>`);
    cont.appendChild(resumen);
    cont.appendChild(acciones);
    cont.appendChild(deslizar);
    const lista = el(`<div class="carta ppoc-quien"></div>`);
    cont.appendChild(lista);
    const cambiarParticipa = (h, k, si) => {
        // Fijar primero la disponibilidad antigua de dirección para que no cambie al editar la participación.
        if (h.sexo === "H" && !Array.isArray(h.ppoc_dias_enc))
            h.ppoc_dias_enc = [...X.diasEncargado(h, frEnc)];
        h.ppoc = si ? [...new Set([...X.disponibilidad(h), k])].sort() : X.disponibilidad(h).filter((x) => x !== k);
    };
    const cambiarDirige = (h, k, si) => {
        const dias = X.diasEncargado(h, frEnc);
        h.ppoc_dias_enc = si ? [...new Set([...dias, k])].sort() : dias.filter((x) => x !== k);
    };
    const pintar = () => {
        lista.innerHTML = "";
        resumen.innerHTML = "";
        acciones.innerHTML = "";
        $$("[data-v]", vista).forEach((b) => { b.classList.toggle("activa", b.dataset.v === estado.vista); b.setAttribute("aria-pressed", String(b.dataset.v === estado.vista)); });
        resumen.hidden = acciones.hidden = estado.vista !== "dia";
        deslizar.hidden = estado.vista !== "tabla";
        const q = L.clave(estado.q);
        const todos = hermanosDentro().filter((h) => h.activo !== false);
        if (estado.vista === "dia" && !fr.includes(estado.franja))
            estado.franja = fr[0];
        const soloSalida = estado.vista === "dia" ? !frCarros.includes(estado.franja) : !frCarros.length;
        const hs = todos.filter((h) => (!soloSalida || h.sexo !== "M") && (!q || L.clave(h.nombre).includes(q)) && (!estado.g || String(X.grupoDe(h)) === estado.g));
        const repintarCasilla = (entrada) => {
            const nombre = entrada.getAttribute("aria-label");
            pintar();
            $$("input", lista).find((x) => x.getAttribute("aria-label") === nombre)?.focus({ preventScroll: true });
        };
        if (estado.vista === "dia") {
            for (const k of fr) {
                const n = frCarros.includes(k) ? todos.filter((h) => X.disponibilidad(h).includes(k)).length : 0;
                const d = todos.filter((h) => X.puedeEncargarse(h) && X.diasEncargado(h, frEnc).includes(k)).length;
                const b = el(`<button class="ppoc-dia-boton ${k === estado.franja ? "activa" : ""}" aria-pressed="${k === estado.franja}"><b>${esc(deTurno(k).dia)}</b><span>${esc(deTurno(k).horas)}</span><small>${esc(frCarros.includes(k) ? t("{n} pueden participar", { n }) + " · " : "")}${esc(t("{n} pueden dirigir", { n: d }))}</small></button>`);
                b.onclick = () => { estado.franja = k; pintar(); $(".activa", resumen)?.focus({ preventScroll: true }); };
                resumen.appendChild(b);
            }
            const k = estado.franja;
            if (frCarros.includes(k) && hs.length) {
                const marcar = el(`<button class="btn peq">${esc(t("Marcar participación"))}</button>`);
                const quitar = el(`<button class="btn peq">${esc(t("Quitar participación"))}</button>`);
                const aplicar = async (si) => {
                    if (!await confirmar(si ? t("Marcar participación") : t("Quitar participación"), t("Se cambiará la participación de las {n} personas de la lista para {dia}.", { n: hs.length, dia: turnoTxt(k) })))
                        return;
                    for (const h of hs)
                        cambiarParticipa(h, k, si);
                    S.guardar("hermanos");
                    pintar();
                };
                marcar.onclick = () => aplicar(true);
                quitar.onclick = () => aplicar(false);
                acciones.append(marcar, quitar);
            }
        }
        if (!hs.length) {
            lista.appendChild(el(`<p class="suave ppoc-sin-personas">${esc(t("No hay nadie con ese filtro."))}</p>`));
            return;
        }
        if (estado.vista === "dia") {
            const k = estado.franja;
            for (const h of hs) {
                const fila = el(`<div class="ppoc-persona-dia ppoc-qfila"><div><b>${esc(h.nombre)}</b><small>${X.grupoDe(h) ? esc(t("Grupo {n}", { n: X.grupoDe(h) })) + " · " : ""}${esc(resumenPersona(h.nombre, h.sexo === "M"))}</small></div><div class="ppoc-op-dia"></div></div>`);
                const ops = $(".ppoc-op-dia", fila);
                if (frCarros.includes(k)) {
                    const l = el(`<label><input type="checkbox" aria-label="${esc(t("Participa: {n}, {dia}", { n: h.nombre, dia: turnoTxt(k) }))}" ${X.disponibilidad(h).includes(k) ? "checked" : ""}>${esc(t("Participa"))}</label>`);
                    $("input", l).onchange = (e) => { const i = e.target; cambiarParticipa(h, k, i.checked); S.guardar("hermanos"); repintarCasilla(i); };
                    ops.appendChild(l);
                }
                if (X.puedeEncargarse(h)) {
                    const l = el(`<label class="ppoc-dirige"><input type="checkbox" aria-label="${esc(t("Dirige: {n}, {dia}", { n: h.nombre, dia: turnoTxt(k) }))}" ${X.diasEncargado(h, frEnc).includes(k) ? "checked" : ""}>${esc(t("Dirige"))}</label>`);
                    $("input", l).onchange = (e) => { const i = e.target; cambiarDirige(h, k, i.checked); S.guardar("hermanos"); repintarCasilla(i); };
                    ops.appendChild(l);
                }
                lista.appendChild(fila);
            }
            return;
        }
        const tabla = el(`<table class="ppoc-quien-tabla"><thead><tr><th scope="col">${esc(t("Nombre"))}</th>${fr.map((k) => { const x = deTurno(k); return `<th scope="col"><b>${esc(x.dia)}</b><span>${esc(x.horas)}</span></th>`; }).join("")}</tr></thead><tbody></tbody></table>`);
        const tbody = $("tbody", tabla);
        for (const h of hs) {
            const r = el(`<tr class="ppoc-qfila"><th scope="row" class="nom"><b>${esc(h.nombre)}</b><span class="suave peq">${X.grupoDe(h) ? esc(t("Grupo {n}", { n: X.grupoDe(h) })) + " · " : ""}${esc(resumenPersona(h.nombre, h.sexo === "M"))}</span></th></tr>`);
            for (const k of fr) {
                const si = X.disponibilidad(h).includes(k);
                const celda = el(`<td><div class="ppoc-casillas"></div></td>`);
                const casillas = $(".ppoc-casillas", celda);
                if (frCarros.includes(k)) {
                    const participa = el(`<label><input type="checkbox" ${si ? "checked" : ""} aria-label="${esc(t("Participa: {n}, {dia}", { n: h.nombre, dia: turnoTxt(k) }))}"> <span>${esc(t("Participa"))}</span></label>`);
                    $("input", participa).onchange = (e) => {
                        cambiarParticipa(h, k, e.target.checked);
                        S.guardar("hermanos");
                    };
                    casillas.appendChild(participa);
                }
                if (h.sexo === "H") {
                    const marcado = X.diasEncargado(h, frEnc).includes(k);
                    const dirige = el(`<label><input type="checkbox" ${marcado ? "checked" : ""} aria-label="${esc(t("Dirige: {n}, {dia}", { n: h.nombre, dia: turnoTxt(k) }))}"> <span>${esc(t("Dirige"))}</span></label>`);
                    $("input", dirige).onchange = (e) => {
                        cambiarDirige(h, k, e.target.checked);
                        S.guardar("hermanos");
                    };
                    casillas.appendChild(dirige);
                }
                r.appendChild(celda);
            }
            tbody.appendChild(r);
        }
        lista.appendChild(tabla);
    };
    $$("[data-v]", vista).forEach((b) => { b.onclick = () => { estado.vista = b.dataset.v === "tabla" ? "tabla" : "dia"; pintar(); }; });
    $("input", top).oninput = (e) => { estado.q = e.target.value; pintar(); };
    if ($(".g", top))
        $(".g", top).onchange = (e) => { estado.g = e.target.value; pintar(); };
    pintar();
}
// ---------------------------------------------------------------- 1.0.151 preferencias: con quién le gustaría salir a cada uno
function vistaPreferencias(cont, P) {
    const lista = S.datos.hermanos.lista, gente = hermanosDentro().filter((h) => h.activo !== false);
    const buscar = (n) => lista.find((h) => L.clave(h.nombre) === L.clave(n));
    /** Pone (o quita) la preferencia, con Deshacer. */
    const poner = (nombre, con, aviso) => {
        const h = buscar(nombre);
        if (!h)
            return;
        const antes = h.ppoc_con || "";
        const cambia = (v) => { const x = buscar(nombre); if (!x)
            return; if (v)
            x.ppoc_con = v;
        else
            delete x.ppoc_con; S.guardar("hermanos"); refrescar(); };
        cambia(con);
        toast(aviso, { accion: { texto: t("Deshacer"), fn: () => cambia(antes) } });
    };
    const c = el(`<div class="carta ppoc-preferencias"><h2>${esc(t("Con quién le gustaría salir"))}</h2>
    <p class="suave peq">${esc(t("Al rellenar el mes, Atril los pone juntos en el turno siempre que puede: si los dos quieren ese día y sin que nadie salga mucho más que los demás. Va antes que salir con el cónyuge."))}</p>
    <div class="pref-lista"></div>
    <div class="pref-nueva"><label>${esc(t("Hermano o hermana"))}<select class="quien"><option value="">${esc(t("Elige a alguien"))}</option>${gente.map((h) => `<option value="${esc(h.nombre)}">${esc(h.nombre)}</option>`).join("")}</select></label>
      <label>${esc(t("Le gustaría salir con"))}<select class="con"></select></label>
      <button class="btn" data-a="guardar-pref">${ico("mas1")}<span>${esc(t("Añadir"))}</span></button></div></div>`);
    const zona = $(".pref-lista", c);
    const con = gente.map((h) => ({ h, g: X.gustaCon(lista, h) })).filter((x) => x.g);
    for (const { h, g } of con) {
        const pega = X.pegaPreferencia(P, lista, h);
        const nota = pega === "dias" ? t("Ahora no coinciden en ningún turno. Revisa sus días en «Quién sale».")
            : pega === "mixto" ? t("En los turnos de dos no irán juntos, porque no constan como matrimonio. En los de más hermanos, sí.") : "";
        const f = el(`<div class="pref-fila"><div><b>${esc(h.nombre)}</b> <span>${esc(t("con {n}", { n: g.nombre }))}</span>${nota ? `<small>${esc(nota)}</small>` : ""}</div>
      <button class="btn icono-solo" aria-label="${esc(t("Quitar la preferencia de {n}", { n: h.nombre }))}" title="${esc(t("Quitar"))}">✕</button></div>`);
        $("button", f).onclick = () => poner(h.nombre, "", t("Preferencia quitada."));
        zona.appendChild(f);
    }
    if (!con.length)
        zona.appendChild(el(`<p class="suave">${esc(t("Aún no hay preferencias."))}</p>`));
    const quien = $(".quien", c), conQuien = $(".con", c);
    const opciones = () => {
        const h = buscar(quien.value), ya = X.gustaCon(lista, h);
        conQuien.innerHTML = `<option value="">${esc(t("Elige a alguien"))}</option>` + gente.filter((x) => x !== h).map((x) => `<option value="${esc(x.nombre)}" ${x === ya ? "selected" : ""}>${esc(x.nombre)}</option>`).join("");
        $("[data-a=guardar-pref] span", c).textContent = ya ? t("Cambiar") : t("Añadir");
    };
    quien.onchange = opciones;
    opciones();
    $("[data-a=guardar-pref]", c).onclick = () => {
        if (!quien.value || !conQuien.value) {
            toast(t("Elige a las dos personas."));
            return;
        }
        poner(quien.value, conQuien.value, t("Preferencia guardada. Se tendrá en cuenta al rellenar el mes."));
    };
    cont.appendChild(c);
}
// ---------------------------------------------------------------- publicaciones de los carritos
const nombreBanda = (i) => [t("Primera banda"), t("Segunda banda"), t("Tercera banda")][i];
const idiomaPublicacion = (p) => p.idioma === "es" ? t("Castellano") : p.idioma === "va" ? t("Valenciano") : p.idiomaOtro || t("Otro idioma");
function guardarCarritos(P) {
    if (deshacer)
        deshacer.carritos = structuredClone(P.carritos);
    guardar(P);
    refrescar();
}
function vistaPublicaciones(cont, P) {
    const cab = el(`<div class="carta ppoc-publicaciones"><div class="ppoc-publicaciones-cab"><div><h2>${esc(t("Publicaciones en los carritos"))}</h2>
    <p class="suave peq">${esc(t("Indica el cartel y las publicaciones de cada banda para cada carro."))}</p></div>
    <button class="btn acento" data-a="anadir-carro">${ico("mas1")}<span>${esc(t("Añadir carro"))}</span></button></div><div class="ppoc-carros"></div></div>`);
    $("[data-a=anadir-carro]", cab).onclick = () => editarCarro(P);
    const lista = $(".ppoc-carros", cab);
    if (!P.carritos.length)
        lista.appendChild(el(`<p class="suave ppoc-carros-vacio">${esc(t("Aún no has añadido ningún carro."))}</p>`));
    for (const carro of P.carritos) {
        const tarjeta = el(`<article class="ppoc-carro"><div class="ppoc-carro-cab"><div><h3>${esc(carro.nombre)}</h3>
      <p class="suave peq">${esc(t("Cartel"))}: ${esc(carro.cartel || t("Sin indicar"))}</p></div>
      <div class="ppoc-carro-acciones"><button class="btn" data-a="editar">${esc(t("Editar"))}</button><button class="btn" data-a="quitar">${esc(t("Quitar"))}</button></div></div>
      <div class="ppoc-bandas">${[0, 1, 2].map((i) => `<section class="ppoc-banda"><h4>${esc(nombreBanda(i))}</h4>${(carro.bandas[i] || []).length
            ? `<ul>${carro.bandas[i].map((p) => `<li><span>${esc(p.nombre)}</span><small>${esc(idiomaPublicacion(p))}</small></li>`).join("")}</ul>`
            : `<p class="suave peq">${esc(t("Sin publicaciones"))}</p>`}</section>`).join("")}</div></article>`);
        $("[data-a=editar]", tarjeta).onclick = () => editarCarro(P, carro);
        $("[data-a=quitar]", tarjeta).onclick = async () => {
            if (!await confirmar(t("Quitar carro"), t("¿Seguro que quieres quitar el carro «{carro}» y sus publicaciones?", { carro: carro.nombre }), { si: t("Quitar"), peligro: true }))
                return;
            P.carritos = P.carritos.filter((c) => c.id !== carro.id);
            guardarCarritos(P);
        };
        lista.appendChild(tarjeta);
    }
    cont.appendChild(cab);
}
function editarCarro(P, original) {
    const copia = original ? structuredClone(original) : { id: X.id(), nombre: "", cartel: "", bandas: [[], [], []] };
    copia.bandas = [0, 1, 2].map((i) => copia.bandas[i] || []);
    const cuerpo = el(`<div class="ppoc-carro-editor"><div class="ppoc-carro-datos">
    <label>${esc(t("Carro"))}<input class="nombre-carro" type="text" value="${esc(copia.nombre)}" placeholder="${esc(t("Nombre o número del carro"))}"></label>
    <label>${esc(t("Título del cartel"))}<input class="cartel" type="text" value="${esc(copia.cartel)}"></label></div><div class="ed-bandas"></div></div>`);
    $(".nombre-carro", cuerpo).oninput = (e) => { copia.nombre = e.target.value; };
    $(".cartel", cuerpo).oninput = (e) => { copia.cartel = e.target.value; };
    const bandas = $(".ed-bandas", cuerpo);
    const pintarBandas = () => {
        bandas.innerHTML = "";
        copia.bandas.forEach((publicaciones, i) => {
            const seccion = el(`<section class="ppoc-ed-banda"><h3>${esc(nombreBanda(i))}</h3><div class="ed-publicaciones"></div>
        <button class="btn peq" data-a="anadir">${ico("mas1")}<span>${esc(t("Añadir publicación"))}</span></button></section>`);
            const lista = $(".ed-publicaciones", seccion);
            for (const [j, publicacion] of publicaciones.entries()) {
                const fila = el(`<div class="ppoc-publicacion-fila"><label>${esc(t("Publicación"))}<input class="publicacion" type="text" value="${esc(publicacion.nombre)}"></label>
          <label>${esc(t("Idioma"))}<select class="idioma"><option value="es" ${publicacion.idioma === "es" ? "selected" : ""}>${esc(t("Castellano"))}</option>
          <option value="va" ${publicacion.idioma === "va" ? "selected" : ""}>${esc(t("Valenciano"))}</option><option value="otro" ${publicacion.idioma === "otro" ? "selected" : ""}>${esc(t("Otro idioma"))}</option></select></label>
          <label class="otro-idioma ${publicacion.idioma === "otro" ? "" : "oculto"}">${esc(t("Indica el idioma"))}<input type="text" value="${esc(publicacion.idiomaOtro || "")}"></label>
          <button class="btn icono-solo quitar" aria-label="${esc(t("Quitar publicación"))}" title="${esc(t("Quitar publicación"))}">${ico("papelera")}</button></div>`);
                $(".publicacion", fila).oninput = (e) => { publicacion.nombre = e.target.value; };
                $(".idioma", fila).onchange = (e) => { publicacion.idioma = e.target.value; $(".otro-idioma", fila).classList.toggle("oculto", publicacion.idioma !== "otro"); };
                $(".otro-idioma input", fila).oninput = (e) => { publicacion.idiomaOtro = e.target.value; };
                $(".quitar", fila).onclick = () => { publicaciones.splice(j, 1); pintarBandas(); };
                lista.appendChild(fila);
            }
            $("[data-a=anadir]", seccion).onclick = () => { publicaciones.push({ nombre: "", idioma: "es" }); pintarBandas(); };
            bandas.appendChild(seccion);
        });
    };
    pintarBandas();
    dialogo({ titulo: original ? t("Editar carro") : t("Añadir carro"), cuerpo, ancho: true,
        pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    copia.nombre = copia.nombre.trim();
                    copia.cartel = copia.cartel.trim();
                    if (!copia.nombre) {
                        toast(t("Indica el nombre o número del carro."));
                        return;
                    }
                    if (copia.bandas.flat().some((p) => !p.nombre.trim() || (p.idioma === "otro" && !String(p.idiomaOtro || "").trim()))) {
                        toast(t("Indica el nombre de cada publicación y su idioma."));
                        return;
                    }
                    copia.bandas.forEach((banda) => banda.forEach((p) => { p.nombre = p.nombre.trim(); if (p.idioma === "otro")
                        p.idiomaOtro = (p.idiomaOtro || "").trim();
                    else
                        delete p.idiomaOtro; }));
                    if (original) {
                        const i = P.carritos.findIndex((c) => c.id === original.id);
                        if (i < 0)
                            return;
                        P.carritos[i] = copia;
                    }
                    else
                        P.carritos.push(copia);
                    d.cerrar();
                    guardarCarritos(P);
                } }] });
}
// ---------------------------------------------------------------- texto y PDF
function textoWhatsApp() {
    const P = datos();
    const [a, m] = mesActual();
    const mes = X.mesDe(P, a, m);
    const lineas = [`*${t("Predicación pública")} · ${nomMes(a, m)}*`];
    let fAnt = "";
    for (const s of [...mes.salidas].sort(X.ordenSalidas)) {
        if (s.f !== fAnt) {
            lineas.push("", `*${diaLargo(L.diaSemana(s.f))} ${dm(s.f)}*`);
            fAnt = s.f;
        }
        if (s.tipo === "salida_congregacion") {
            if (s.sitios?.length)
                lineas.push(`${t("Salida de la congregación")} · ${s.ini}`, ...s.sitios.map((x) => `${sitioTxt(x)} · ${lugarTxt(x.lugar)}: ${x.enc || "—"}`));
            else
                lineas.push(`${t("Salida de la congregación")} · ${s.ini} · ${lugarTxt(s.zona)}${s.grupos ? " · " + gruposTxt(s.grupos) : ""}: ${s.enc || "—"}`);
            continue;
        }
        const cab = `${horas(s)}${s.zona ? " · " + s.zona : ""}`;
        if (s.grupo)
            lineas.push(`${cab}: ${s.n_grupo ? t("Responsable grupo {n}", { n: s.n_grupo }) : t("Responsable del grupo")}${s.enc ? " (" + s.enc + ")" : ""}`);
        else
            lineas.push(`${cab}: ${[s.enc, ...(s.hs || [])].filter(Boolean).join(" · ") || "—"}`);
    }
    for (const f of mes.festivos.sort())
        lineas.push("", `${diaLargo(L.diaSemana(f))} ${dm(f)}: ${t("Festivo")}`);
    compartirTexto(lineas.join("\n"));
}
/** 1.0.149: el texto con las salidas de un solo grupo (y las de toda la congregación). */
async function whatsAppGrupo() {
    const P = datos(), [a, m] = mesActual(), mes = X.mesDe(P, a, m), veces = X.vecesPorGrupo(mes, X.grupos(S.datos.cfg).n) || [];
    const v = await menuOpciones(t("WhatsApp de un grupo"), veces.map((n, i) => ({ valor: String(i + 1), icono: "hermanos", color: COLOR, titulo: t("Grupo {n}", { n: i + 1 }), texto: n === 1 ? t("1 salida") : t("{n} salidas", { n }) })));
    if (!v)
        return;
    compartirTexto(textoGrupo(mes, Number(v), a, m));
}
export function textoGrupo(mes, g, a, m) {
    const suyas = mes.salidas.filter((s) => s.tipo === "salida_congregacion" && s.grupos && (!s.grupos.length || s.grupos.includes(g))).sort(X.ordenSalidas);
    const lineas = [`*${t("Predicación pública")} · ${t("Grupo {n}", { n: g })} · ${nomMes(a, m)}*`, ""];
    for (const s of suyas) {
        const x = s.sitios?.find((y) => X.gruposSitio(y).includes(g)), lugar = x ? x.lugar : s.zona, enc = x ? x.enc : s.enc;
        lineas.push(`${diaLargo(L.diaSemana(s.f))} ${dm(s.f)} · ${s.ini} · ${lugarTxt(lugar)}${x ? (x.con?.length ? " · " + sitioTxt(x) : "") : " · " + gruposTxt(s.grupos)}: ${enc || "—"}`);
    }
    if (!suyas.length)
        lineas.push(t("Este mes no hay salidas para este grupo."));
    return lineas.join("\n");
}
function compartirTexto(txt) {
    (async () => {
        if (navigator.share && esTactil()) {
            try {
                await navigator.share({ text: txt });
                return;
            }
            catch { /* cancelado */ }
        }
        try {
            await navigator.clipboard.writeText(txt);
            toast(t("Texto copiado. Pégalo en WhatsApp."));
        }
        catch {
            window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank");
        }
    })();
}
async function verProgramaPdf() {
    const [a, m] = mesActual();
    const P = datos();
    if (!X.mesDe(P, a, m).salidas.length) {
        toast(t("Este mes aún está vacío."));
        return;
    }
    const bytes = await pdfPpoc(P, a, m);
    verPdf(bytes, `${t("Predicación pública")} ${nomMes(a, m)}.pdf`, `${t("Predicación pública")} · ${nomMes(a, m)}`, [{ texto: t("Texto para WhatsApp"), icono: "whatsapp", accion: textoWhatsApp }]);
}
const hex = (lib, h) => lib.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
/** El programa del mes en una hoja apaisada: una fila por semana, de lunes a domingo, como el del tablón. */
export async function pdfPpoc(P, a, m) {
    const { lib, doc, F } = await PDF.prepararDoc(`${t("Predicación pública")} ${nomMes(a, m)}`);
    const W = 842, H = 595, M = 20;
    const pg = doc.addPage([W, H]);
    const negro = lib.rgb(0.1, 0.1, 0.1), gris = lib.rgb(0.45, 0.45, 0.45), azul = hex(lib, "#1f5fa8"), rojo = hex(lib, "#c62828"), morado = hex(lib, "#6b3fa0"), naranja = hex(lib, "#f4a259"), grisC = hex(lib, "#e9e9e9"), marino = hex(lib, "#1b2a4a");
    const mes = X.mesDe(P, a, m);
    const fest = new Set(mes.festivos);
    const colW = (W - 2 * M) / 7;
    const ancho = (s, f, tam) => f.widthOfTextAtSize(s, tam);
    const centrado = (s, f, tam, x, y, w, color = negro) => {
        let ts = tam;
        while (ts > 5 && ancho(s, f, ts) > w - 6)
            ts -= 0.25;
        pg.drawText(s, { x: x + (w - ancho(s, f, ts)) / 2, y, size: ts, font: f, color });
    };
    const caja = (x, y, w, h, color, borde = 0.8) => pg.drawRectangle({ x, y, width: w, height: h, color, borderColor: negro, borderWidth: borde });
    // cabecera: PPOC · congregación · PROGRAMA MENSUAL · mes
    const cabH = 18;
    let y = H - M - cabH;
    const cong = (S.datos.cfg.congregacion || "").toUpperCase();
    const celdas = [["PPOC", colW, naranja], [cong, colW, naranja], [t("Programa mensual").toUpperCase(), colW * 3, null], [nomMes(a, m).toUpperCase(), colW * 2, naranja]];
    let x = M;
    for (const [txt, w, c] of celdas) {
        caja(x, y, w, cabH, c || lib.rgb(1, 1, 1));
        if (txt)
            centrado(txt, F.B, 9.5, x, y + 5.5, w);
        x += w;
    }
    y -= 4;
    // las líneas de cada día
    const sitiosPdf = (s) => (s.sitios || []).flatMap((x) => [[`${sitioTxt(x)} · ${lugarTxt(x.lugar)}`.toUpperCase(), F.N, negro], [(x.enc || "—").toUpperCase(), F.B, azul]]);
    const encPdf = (s) => s.sitios?.length ? sitiosPdf(s) : [[(s.enc || "—").toUpperCase(), F.B, azul]];
    const lineasDe = (f) => {
        const r = [];
        if (fest.has(f))
            r.push(["■■ " + t("Festivo").toUpperCase() + " ■■", F.B, marino]);
        for (const s of mes.salidas.filter((z) => z.f === f).sort(X.ordenSalidas)) {
            if (s.tipo === "salida_congregacion" && mes.salidas.some((carro) => X.salidaVinculada(mes, carro) === s))
                continue;
            if (r.length)
                r.push(null);
            if (s.tipo === "salida_congregacion") {
                r.push([`${t("Salida de la congregación").toUpperCase()} ${s.ini}`, F.B, negro]);
                if (s.grupos)
                    r.push([quienesTxt(s).toUpperCase(), F.B, morado]);
                if (s.sitios?.length) {
                    r.push(...sitiosPdf(s));
                    continue;
                }
                r.push([lugarTxt(s.zona).toUpperCase(), F.N, negro]);
                r.push([(s.enc || "—").toUpperCase(), F.B, azul]);
                continue;
            }
            const salida = X.salidaVinculada(mes, s), aqui = X.mismoLugar(s, salida);
            r.push([[`${horas(s).toUpperCase()}.`, s.zona ? " " + s.zona.toUpperCase() : ""], F.B, negro]);
            if (salida && (!aqui || salida.ini !== s.ini))
                r.push([salidaTxt(salida, aqui).toUpperCase(), F.N, negro]);
            if (salida?.grupos)
                r.push([quienesTxt(salida).toUpperCase(), F.B, morado]);
            if (s.grupo) {
                if (salida)
                    r.push(...encPdf(salida));
                r.push([s.n_grupo ? t("Responsable grupo {n}", { n: s.n_grupo }).toUpperCase() : t("Responsable del grupo").toUpperCase(), F.N, negro]);
                if (s.enc && (!aqui || L.clave(s.enc) !== L.clave(salida.enc || "")))
                    r.push([s.enc.toUpperCase(), F.B, s.reunionEnZona && !salida ? azul : negro]);
                if (s.juntos && s.juntos.length) {
                    r.push([t("Salen juntos").toUpperCase(), F.B, morado]);
                    for (const [p, q] of s.juntos)
                        r.push([t("Grupos {a} y {b}", { a: p, b: q }).toUpperCase(), F.B, morado]);
                }
            }
            else {
                if (salida)
                    r.push(...encPdf(salida));
                else if (s.enc || s.reunionEnZona)
                    r.push([(s.enc || "—").toUpperCase(), F.B, s.reunionEnZona ? azul : negro]);
                if (salida && s.enc && (!aqui || L.clave(s.enc) !== L.clave(salida.enc || "")))
                    r.push([s.enc.toUpperCase(), F.N, negro]);
                const hs = (s.hs || []).filter((n) => n && (!aqui || L.clave(n) !== L.clave(salida.enc || "")));
                if (hs.length)
                    for (const n of hs)
                        r.push([n.toUpperCase(), F.N, negro]);
                else if (!X.participantes(s))
                    r.push([t("PPOC según disponibilidad").toUpperCase(), F.N, negro]);
            }
        }
        return r;
    };
    const semanas = X.semanasDelMes(a, m);
    const notas = [t("Los hermanos en azul son los encargados de la salida ese día."), ...String(P.notas || "").split("\n").map((z) => z.trim()).filter(Boolean)];
    const altoNotas = notas.length * 11 + 6;
    const diaH = 13;
    const maxL = semanas.map((fila) => Math.max(1, ...fila.map((f) => (f ? lineasDe(f).length : 0))));
    const disp = y - M - altoNotas - semanas.length * (diaH + 2);
    const lh = Math.max(6.5, Math.min(10.5, disp / maxL.reduce((s, n) => s + n + 0.6, 0)));
    const tam = Math.min(7.6, lh * 0.78);
    semanas.forEach((fila, i) => {
        // nombres de los días y fechas
        for (let d = 0; d < 7; d++) {
            const xx = M + d * colW, f = fila[d];
            if (!f)
                continue;
            caja(xx, y - diaH, colW, diaH, grisC);
            centrado(`${diaLargo(d).toUpperCase()}  ${f.split("-").reverse().join("/")}`, F.B, 7.2, xx, y - diaH + 4, colW);
        }
        y -= diaH;
        const h = maxL[i] * lh + lh * 0.6;
        for (let d = 0; d < 7; d++) {
            const xx = M + d * colW, f = fila[d];
            if (!f)
                continue;
            caja(xx, y - h, colW, h, lib.rgb(1, 1, 1));
            let yy = y - lh * 0.95;
            for (const ln of lineasDe(f)) {
                if (ln) {
                    const [txt, font, color] = ln;
                    if (Array.isArray(txt)) {
                        // «10:00 A 12:30.» en negro y la zona en rojo
                        let ts = tam;
                        const w0 = () => ancho(txt[0], F.B, ts) + ancho(txt[1], F.B, ts);
                        while (ts > 4.5 && w0() > colW - 6)
                            ts -= 0.25;
                        const x0 = xx + (colW - w0()) / 2;
                        pg.drawText(txt[0], { x: x0, y: yy, size: ts, font: F.B, color: negro });
                        if (txt[1])
                            pg.drawText(txt[1], { x: x0 + ancho(txt[0], F.B, ts), y: yy, size: ts, font: F.B, color: rojo });
                    }
                    else
                        centrado(txt, font, tam, xx, yy, colW, color);
                }
                yy -= ln ? lh : lh * 0.6;
            }
        }
        y -= h + 2;
    });
    y -= 10;
    for (const n of notas) {
        pg.drawText(t("Nota:").toUpperCase(), { x: M, y, size: 7, font: F.B, color: rojo });
        pg.drawText(n.toUpperCase(), { x: M + ancho(t("Nota:").toUpperCase(), F.B, 7) + 4, y, size: 7, font: F.N, color: negro, maxWidth: W - 2 * M - 40 });
        y -= 11;
    }
    return await doc.save();
}

// El plano de la congregación (1.0.70): todos los territorios sobre el mapa, cada uno con su número y de un color según
// cómo está (entregado, lleva mucho, libre…). Las zonas salen del archivo de Google Earth (KML o KMZ) o de lo que se
// dibuja en el editor del mapa de cada territorio. Se puede imprimir o descargar como imagen.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as T from "./terr.js";
import * as Atras from "./terr-deshacer.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, toast, confirmar, mensaje, menuOpciones, elegirArchivo, leerBytes, descargar, compartir, cargando, pantallaInicio, esTactil } from "../comun/ui.js";
import { CAPAS, urlsDe, leaflet } from "./editor-mapa.js";
import { ir, refrescar } from "../app.js";
import { ficha, mesesAviso } from "./territorios.js";
import * as Mapas from "./mapas.js";
const D = () => S.datos.territorios;
const cfg = () => S.datos.cfg;
const guardar = () => S.guardar("territorios");
// los colores (como en Hourglass: verde entregado, amarillo el que ya lleva mucho)
export const COLORES = {
    fuera: { color: "#1f9d55", titulo: "Entregado" },
    tarde: { color: "#f2b705", titulo: "Lleva más de {m} meses" },
    libre: { color: "#e8eef7", borde: "#ffffff", titulo: "Libre" },
    olvidado: { color: "#e0453a", titulo: "Libre: más de un año sin hacerse" },
    // en una campaña (Conmemoración, asamblea…)
    hecho: { color: "#2f6fdb", titulo: "Hecho en la campaña" },
    pendiente: { color: "#e8eef7", borde: "#ffffff", titulo: "Falta" },
};
const CLAVES = { estado: ["fuera", "tarde", "libre", "olvidado"], campana: ["hecho", "pendiente"] };
const flojo = (k) => k === "libre" || k === "pendiente";
let modoPlano = ""; // "campana" o "estado" (si hay campaña, se empieza por ella)
/** Cómo está cada territorio para el plano: fuera, tarde, libre u olvidado. */
export function tipoDe(e) {
    if (!e.libre)
        return e.tarde ? "tarde" : "fuera";
    return e.sinTrabajar == null || e.sinTrabajar > 365 ? "olvidado" : "libre";
}
// 1.0.73: se elige el fondo: el callejero (de serie) o el satélite con calles; los colores, en los dos
const FONDOS = { calles: "osm", sat: "esri_hibrido" };
const fondoElegido = () => (cfg().plano_fondo === "sat" ? "sat" : "calles");
const capaElegida = () => FONDOS[fondoElegido()];
// ---------------------------------------------------------------- importar el KML / KMZ
export async function importarKml() {
    const a = await elegirArchivo(".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz");
    if (!a)
        return;
    let texto = "";
    try {
        const bytes = await leerBytes(a);
        if (/\.kmz$/i.test(a.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
            // todos los .kml de dentro (a veces el principal solo enlaza a los demás)
            const fs = T.leerZip(bytes).filter((x) => /\.kml$/i.test(x.nombre));
            if (!fs.length)
                throw new Error("kmz sin kml");
            for (const f of fs)
                texto += new TextDecoder().decode(await f.bytes()) + "\n";
        }
        else
            texto = new TextDecoder().decode(bytes);
    }
    catch (e) {
        S.registrarError(e, "kml");
        toast(t("No he podido leer ese archivo."), { error: true });
        return;
    }
    const todo = T.leerKmlTodo(texto), marcas = todo.zonas;
    if (!marcas.length) {
        mensaje(t("No hay zonas"), t("En ese archivo no encuentro territorios dibujados (polígonos). En Google Earth, dibuja cada territorio con «Añadir polígono» y ponle de nombre su número."));
        return;
    }
    const nums = new Set(D().lista.map((x) => x.numero));
    const yaTenian = marcas.filter((m) => m.numero != null && nums.has(m.numero) && (T.territorio(D(), m.numero).zona || []).length >= 3).length;
    let cambiar = true;
    if (yaTenian)
        cambiar = await confirmar(t("Zonas ya dibujadas"), t("{n} territorios ya tenían su zona dibujada. ¿La cambio por la del archivo?", { n: yaTenian }), { si: t("Sí, cambiarlas"), no: t("No, solo las nuevas") });
    Atras.antes(t("añadir el plano de Google Earth"));
    const r = T.aplicarKml(D(), marcas, { cambiar });
    const lineas = [];
    if (!r.puestos.length) {
        // no ha casado ninguno: decir claro qué trae el archivo
        const sinNum = marcas.filter((m) => m.numero == null);
        if (marcas.length === 1 && sinNum.length === 1) {
            D().limite = marcas[0].zona;
            // el contorno de la congregación (lo que se sube en Hourglass): ya sale el plano
            guardar();
            await mensaje(t("Plano de la congregación"), t("Listo: ya se ve el territorio de la congregación («{n}») en el plano.", { n: marcas[0].nombre || "?" }));
            refrescar();
            return;
        }
        else if (sinNum.length === marcas.length) {
            lineas.push(t("El archivo trae {z} zonas, pero ninguna tiene número (todas se llaman «{n}»).", { z: marcas.length, n: [...new Set(sinNum.map((m) => m.nombre || "?"))].slice(0, 3).join("», «") }));
        }
        else
            lineas.push(t("{n} territorios puestos en el plano.", { n: 0 }));
        if (r.noEstan.length)
            lineas.push(t("En el archivo hay números que no están en tu lista: {l}.", { l: r.noEstan.map(T.numTxt).join(", ") }));
        lineas.push("", t("Para que salga cada territorio, en Google Earth cada uno tiene que ser una zona (polígono) aparte con su número en el nombre: «1», «2», «Territorio 3»… También vale una marca con el número dentro de cada zona."));
        lineas.push("", t("En el archivo hay: {z} zonas, {p} marcas ({c} con número), {i} imágenes.", { z: marcas.length, p: todo.puntos.length, c: todo.puntos.filter((p) => p.numero != null).length, i: todo.imagenes }));
        guardar();
        await mensaje(t("Plano de la congregación"), lineas.join("\n"));
        refrescar();
        return;
    }
    guardar();
    lineas.push(t("{n} territorios puestos en el plano.", { n: r.puestos.length }));
    if (r.limite)
        lineas.push(t("También el límite de la congregación."));
    if (r.noEstan.length)
        lineas.push(t("En el archivo hay números que no están en tu lista: {l}.", { l: r.noEstan.map(T.numTxt).join(", ") }));
    if (r.sinNumero.length)
        lineas.push(t("Sin número en el nombre (no sé de qué territorio son): {l}.", { l: r.sinNumero.slice(0, 8).join(", ") + (r.sinNumero.length > 8 ? "…" : "") }));
    await mensaje(t("Plano de la congregación"), lineas.join("\n"));
    refrescar();
}
// ---------------------------------------------------------------- dónde está cada territorio (el QR de su mapa)
let buscando = false;
/** Lee el QR de la imagen de cada territorio que todavía no tiene ubicación y la guarda (con En línea, la ven
 *  los demás). Lo que ya se miró y no tenía QR no se vuelve a mirar, salvo que cambie la imagen. Devuelve cuántos. */
/** @param {(mirados: number, total: number) => void} [aviso] */
export async function buscarPuntos(aviso = () => { }) {
    if (buscando)
        return 0;
    const faltan = D().lista.filter((x) => !x.oculto && !x.punto && !(x.zona && x.zona.length >= 3) && T.mapaDe(D(), x.numero) && x.qr_mirado !== T.mapaDe(D(), x.numero));
    if (!faltan.length)
        return 0;
    buscando = true;
    let hechos = 0, mirados = 0;
    try {
        for (const x of faltan) {
            aviso(++mirados, faltan.length);
            const archivo = T.mapaDe(D(), x.numero), b = await Mapas.leer(archivo).catch(() => null);
            if (!b)
                continue; // la imagen no está en este aparato: lo mirará otro
            let p = null;
            try {
                p = T.puntoDeTexto(await Mapas.leerQr(await Mapas.recortar(b, x.recorte)));
            }
            catch (e) { /* sin QR */ }
            if (p) {
                x.punto = p;
                delete x.qr_mirado;
                hechos++;
            }
            else
                x.qr_mirado = archivo;
        }
        guardar();
    }
    finally {
        buscando = false;
    }
    return hechos;
}
// ---------------------------------------------------------------- la página
export async function paginaPlano(cont) {
    const hoy = L.hoyIso();
    const lista = D().lista.filter((x) => !x.oculto);
    const conZona = lista.filter((x) => x.zona && x.zona.length >= 3);
    // los que no tienen zona pero sí ubicación (del QR de su mapa, del CSV…): salen como un círculo con su número
    const conPunto = lista.filter((x) => !(x.zona && x.zona.length >= 3) && x.punto);
    const limite = D().limite && D().limite.length >= 3 ? D().limite : null;
    const hay = conZona.length || conPunto.length || limite;
    const barra = el(`<div class="barra" data-sin-compactar="1"><div class="titulo-pag"><h1>${esc(t("Territorios"))}</h1>
      <span class="suave peq">${esc(t("Plano de la congregación"))}</span></div><div class="esp"></div>
    <button class="btn" data-a="lista">${ico("lista")}<span>${esc(t("Lista"))}</span></button>
    ${hay ? `<button class="btn" data-a="imprimir">${ico("imprimir")}<span>${esc(t("Imprimir"))}</span></button>` : ""}
    <button class="btn ${hay ? "" : "acento"}" data-a="kml">${ico("subir")}<span>${esc(t("Archivo de Google Earth"))}</span></button></div>`);
    $("[data-a=lista]", barra).onclick = () => ir("territorios");
    $("[data-a=kml]", barra).onclick = importarKml;
    cont.appendChild(barra);
    // a la vez, buscar la ubicación de los que faltan en el QR de su mapa (y volver a pintar si encuentra alguno)
    const aviso = el(`<p class="suave peq plano-buscando" hidden></p>`);
    buscarPuntos((i, n) => { aviso.hidden = false; aviso.textContent = t("Buscando dónde está cada territorio (en el QR de su mapa)… {i} de {n}", { i, n }); })
        .then((n) => { aviso.hidden = true; if (n && cont.isConnected && location.hash === "#territorios/plano") {
        toast(t("{n} territorios puestos en el plano por el QR de su mapa.", { n }));
        refrescar();
    } })
        .catch((e) => { aviso.hidden = true; S.registrarError(e, "qr de los mapas"); });
    if (!hay) {
        cont.appendChild(aviso);
        cont.appendChild(pantallaInicio({ icono: "mapa", color: "#1f9d55", titulo: t("Plano de la congregación"),
            texto: t("Todos los territorios en un mapa, con su número y de un color según cómo están: entregados, los que llevan mucho y los libres."),
            boton: t("Añadir el archivo de Google Earth"), fn: importarKml,
            pasos: [t("En Google Earth (o en Google My Maps) abre el mapa de vuestros territorios."),
                t("Descárgalo como KML o KMZ («Exportar a KML/KMZ»). Cada territorio tiene que llevar su número en el nombre."),
                t("Añádelo aquí. También valen las zonas que dibujes en el mapa de cada territorio.")] }));
        return;
    }
    const todos = [...conZona, ...conPunto];
    const estados = new Map(lista.map((x) => [x.numero, T.estado(D(), x.numero, hoy, mesesAviso())]));
    const camp = T.campanaActiva(D());
    const modo = camp && modoPlano !== "estado" ? "campana" : "estado";
    const tipoN = (n) => (modo === "campana" ? (T.hechoEnCampana(D(), camp, n) ? "hecho" : "pendiente") : tipoDe(estados.get(n)));
    const cuenta = {};
    for (const x of todos)
        cuenta[tipoN(x.numero)] = (cuenta[tipoN(x.numero)] || 0) + 1;
    // la campaña: cómo va
    const bc = el(`<button class="btn" data-a="campana">${ico("estrella")}<span>${esc(camp ? t("Campaña") : t("Empezar una campaña"))}</span></button>`);
    barra.insertBefore(bc, $("[data-a=kml]", barra));
    bc.onclick = () => (camp ? opcionesCampana() : empezarCampana());
    if (camp) {
        const pr = T.progresoCampana(D(), camp);
        const panel = el(`<div class="carta plano-campana"><div class="pc-fila"><span class="pc-ico">${ico("estrella")}</span>
        <div class="esp"><b>${esc(camp.nombre)}</b><div class="suave peq">${esc(t("Desde el {f}", { f: L.fechaCorta(camp.desde, idiomaActual()) }))}</div></div>
        <div class="segmento peq"><button data-m="campana">${esc(t("Campaña"))}</button><button data-m="estado">${esc(t("Cómo están"))}</button></div></div>
      <div class="pc-barra"><i style="width:${pr.porcentaje}%"></i></div>
      <div class="pc-txt"><b>${esc(t("{h} de {n} territorios hechos ({p} %)", { h: pr.hechos.length, n: pr.total, p: pr.porcentaje }))}</b>
        ${modo === "campana" ? `<span class="suave peq">${esc(t("Toca un territorio para marcarlo como hecho."))}</span>` : ""}</div></div>`);
        $$("[data-m]", panel).forEach((b) => { b.classList.toggle("activa", b.dataset.m === modo); b.onclick = () => { modoPlano = b.dataset.m; refrescar(); }; });
        cont.appendChild(panel);
    }
    const leyenda = el(`<div class="plano-leyenda">${CLAVES[modo].map((k) => {
        const c = COLORES[k];
        return `<span class="plano-ley" data-k="${k}"><i style="background:${c.color}"></i>${esc(t(c.titulo, { m: mesesAviso() }))} <b>${cuenta[k] || 0}</b></span>`;
    }).join("")}</div>`);
    // el fondo del plano: Calles o Satélite (se recuerda)
    const selFondo = el(`<div class="segmento peq plano-fondo" role="group" aria-label="${esc(t("Fondo del plano"))}">
    <button data-fondo="calles">${ico("plano")}<span>${esc(t("Calles"))}</span></button><button data-fondo="sat">${ico("mapa")}<span>${esc(t("Satélite"))}</span></button></div>`);
    leyenda.appendChild(selFondo);
    cont.appendChild(leyenda);
    cont.appendChild(aviso);
    const caja = el(`<div class="plano-mapa"><p class="suave" style="padding:20px">${esc(t("Cargando el mapa…"))}</p></div>`);
    cont.appendChild(caja);
    // 1.0.73: los que salen como un círculo pero tienen mapa: sacar su zona del dibujo del mapa
    const sinForma = conPunto.filter((x) => T.mapaDe(D(), x.numero)).map((x) => x.numero);
    if (sinForma.length) {
        const z = el(`<div class="carta pad plano-zonas"><span class="tb-ico" style="--c:#c2412f">${ico("plano")}</span><div class="esp"><b>${esc(sinForma.length === 1 ? t("Un territorio sale como un círculo") : t("{n} territorios salen como un círculo", { n: sinForma.length }))}</b>
      <div class="suave peq">${esc(t("Saco el dibujo de su mapa y tú lo encajas en el plano (moviéndolo hasta que coincidan las calles). Después se ven enteros, con su forma."))}</div></div>
      <button class="btn acento peq" data-a="zonas">${ico("varita")}<span>${esc(t("Sacar sus zonas"))}</span></button></div>`);
        $("[data-a=zonas]", z).onclick = async () => { const { sacarZonas } = await import("./terr-zona.js"); sacarZonas(sinForma); };
        cont.insertBefore(z, caja);
    }
    const sin = lista.filter((x) => !(x.zona && x.zona.length >= 3) && !x.punto).map((x) => x.numero);
    if (sin.length)
        cont.appendChild(el(`<div class="carta pad peq plano-nota">${ico("info")}<div>${esc(t("No sé dónde están: {l}.", { l: sin.length > 40 ? sin.slice(0, 40).map(T.numTxt).join(", ") + "…" : sin.map(T.numTxt).join(", ") }))}
    ${esc(t("Los busco solo en el QR de la imagen de su mapa (en el aparato que tenga los mapas). Si no lo tienen, pon su ubicación en su ficha (Editar › Su ubicación)."))}</div></div>`));
    let Lf;
    try {
        Lf = await leaflet();
    }
    catch (e) {
        caja.innerHTML = `<p class="suave" style="padding:20px">${esc(t("Sin conexión: el plano necesita internet."))}</p>`;
        return;
    }
    if (!caja.isConnected)
        return;
    caja.innerHTML = "";
    const mapa = Lf.map(caja, { zoomControl: true, attributionControl: true });
    const puntosVista = conZona.flatMap((x) => x.zona || []).concat(conPunto.flatMap((x) => x.punto ? [x.punto] : []), limite || []);
    mapa.fitBounds(Lf.latLngBounds(puntosVista), { padding: [30, 30], maxZoom: 17 }); // antes de poner nada encima
    let fondo = [];
    const ponerFondo = () => {
        for (const x of fondo)
            mapa.removeLayer(x);
        const capa = capaElegida();
        fondo = (urlsDe(capa) || CAPAS.osm.urls).map((u) => Lf.tileLayer(u, { maxZoom: CAPAS[capa].max, maxNativeZoom: 19, attribution: CAPAS[capa].atrib }).addTo(mapa));
        for (const x of fondo)
            x.bringToBack();
        $$("[data-fondo]", selFondo).forEach((b) => b.classList.toggle("activa", b.dataset.fondo === fondoElegido()));
        caja.classList.toggle("con-satelite", fondoElegido() === "sat");
    };
    ponerFondo();
    $$("[data-fondo]", selFondo).forEach((b) => b.onclick = () => { cfg().plano_fondo = b.dataset.fondo; S.guardar("cfg"); ponerFondo(); });
    const grupo = Lf.featureGroup().addTo(mapa);
    // el territorio de la congregación (el contorno del KMZ), en azul como en Hourglass; los territorios, encima
    if (limite)
        Lf.polygon(limite, { color: "#2f80ed", weight: 3, fillColor: "#2f80ed", fillOpacity: todos.length ? 0.1 : 0.2, interactive: false }).addTo(mapa);
    const tocar = (n) => (modo === "campana" ? tocarEnCampana(n) : ficha(n));
    const infoDe = (x) => {
        const e = estados.get(x.numero);
        let info = e.libre ? (e.ultima ? t("Libre · se hizo el {f}", { f: L.fechaCorta(e.ultima, idiomaActual()) }) : t("Libre"))
            : t("{h} · desde el {f}", { h: e.hermano, f: L.fechaCorta(e.desde, idiomaActual()) });
        if (modo === "campana") {
            const f = T.hechoEnCampana(D(), camp, x.numero);
            info = f ? t("Hecho en la campaña el {f}", { f: L.fechaCorta(f, idiomaActual()) }) : t("Falta en la campaña") + " · " + info;
        }
        return `<b>${esc(T.numTxt(x.numero))}${x.nombre ? " · " + esc(x.nombre) : ""}</b><br>${esc(info)}`;
    };
    for (const x of conZona) {
        const k = tipoN(x.numero), c = COLORES[k];
        const pol = Lf.polygon(x.zona, { color: c.borde && c.borde !== "#ffffff" ? c.borde : flojo(k) ? "#7d8ba0" : c.color, weight: 2, fillColor: c.color, fillOpacity: flojo(k) ? 0.25 : 0.45 }).addTo(grupo);
        const [lat, lng] = T.puntoEtiqueta(x.zona);
        Lf.marker([lat, lng], { icon: Lf.divIcon({ className: "plano-num", html: `<span class="plano-num-${k}">${esc(T.numTxt(x.numero))}</span>`, iconSize: null }), interactive: true })
            .addTo(mapa).on("click", () => tocar(x.numero));
        pol.bindTooltip(infoDe(x), { sticky: true });
        pol.on("click", () => tocar(x.numero));
    }
    for (const x of conPunto) {
        const k = tipoN(x.numero);
        Lf.marker(x.punto, { icon: Lf.divIcon({ className: "plano-num", html: `<span class="plano-pin plano-pin-${k}">${esc(T.numTxt(x.numero))}</span>`, iconSize: null }), interactive: true })
            .addTo(mapa).on("click", () => tocar(x.numero)).bindTooltip(infoDe(x), { direction: "top", offset: [0, -14] });
    }
    const bi = $("[data-a=imprimir]", barra);
    if (bi)
        bi.onclick = () => imprimirPlano(conZona, conPunto, tipoN, modo, camp);
    return mapa;
}
// ---------------------------------------------------------------- la campaña
const NOMBRES_CAMPANA = ["Campaña de la Conmemoración", "Campaña de la asamblea"];
export function empezarCampanaDialogo() { empezarCampana(); }
function empezarCampana() {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Durante la campaña, el plano pinta de azul cada territorio que se termina y te dice cuánto falta. Se cuentan solos los que se devuelven completados; los que se hacen sin entregarlos, los marcas tú tocándolos en el plano."))}</p>
    <label class="campo"><span>${esc(t("Qué campaña"))}</span><select data-c="tipo">${NOMBRES_CAMPANA.map((n) => `<option>${esc(t(n))}</option>`).join("")}<option value="">${esc(t("Otra…"))}</option></select></label>
    <label class="campo" data-otra hidden><span>${esc(t("Nombre"))}</span><input data-c="nombre" placeholder="${esc(t("Campaña especial"))}"></label>
    <label class="campo"><span>${esc(t("Desde"))}</span><input type="date" data-c="desde" value="${L.hoyIso()}"></label>
    ${(D().campanas || []).length ? `<p class="peq"><a href="#" data-a="anteriores">${esc(t("Ver las campañas anteriores"))}</a></p>` : ""}</div>`);
    const sel = /** @type {ControlFormulario} */ $("[data-c=tipo]", cuerpo);
    sel.onchange = () => { $("[data-otra]", cuerpo).hidden = sel.value !== ""; };
    const ant = $("[data-a=anteriores]", cuerpo);
    dialogo({ titulo: t("Empezar una campaña"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Empezar"), clase: "acento", icono: "estrella", accion: (d) => {
                    const nombre = sel.value || /** @type {ControlFormulario} */ $("[data-c=nombre]", cuerpo).value.trim() || t("Campaña especial");
                    const desde = /** @type {ControlFormulario} */ $("[data-c=desde]", cuerpo).value || L.hoyIso();
                    Atras.antes(t("empezar la campaña"));
                    T.empezarCampana(D(), nombre, desde);
                    guardar();
                    modoPlano = "campana";
                    d.cerrar();
                    refrescar();
                    toast(t("Campaña empezada. Toca los territorios que se vayan haciendo."));
                } }] });
    if (ant)
        ant.onclick = (e) => { e.preventDefault(); campanasAnteriores(); };
}
function tocarEnCampana(n) {
    const c = T.campanaActiva(D()), x = T.territorio(D(), n), f = T.hechoEnCampana(D(), c, n), manual = (c.hechos || {})[n];
    const e = T.estado(D(), n, L.hoyIso(), mesesAviso());
    const txt = f ? (manual ? t("Hecho en la campaña el {f}.", { f: L.fechaCorta(f, idiomaActual()) }) : t("Hecho en la campaña: se devolvió completado el {f}.", { f: L.fechaCorta(f, idiomaActual()) }))
        : t("Todavía no se ha hecho en esta campaña.") + (e.libre ? "" : " " + t("Lo tiene {h}.", { h: e.hermano }));
    dialogo({ titulo: `${t("Territorio")} ${T.numTxt(n)}${x.nombre ? " · " + x.nombre : ""}`, cuerpo: `<p style="margin:0">${esc(txt)}</p>`, pie: [
            { texto: t("Ver la ficha"), accion: (d) => { d.cerrar(); ficha(n); } },
            f ? (manual ? { texto: t("Quitar de hechos"), accion: (d) => { Atras.antes(t("quitar de hechos")); T.marcarCampana(D(), c, n, null); guardar(); d.cerrar(); refrescar(); } } : null)
                : { texto: t("Hecho"), clase: "acento", icono: "check", accion: (d) => { Atras.antes(t("marcar hecho en la campaña")); T.marcarCampana(D(), c, n, L.hoyIso()); guardar(); d.cerrar(); refrescar(); } },
        ].filter((b) => !!b) });
}
async function opcionesCampana() {
    const c = T.campanaActiva(D());
    const v = await menuOpciones(c.nombre, [
        { valor: "resumen", icono: "lista", color: "#2f6fdb", titulo: t("Cómo va"), texto: t("El resumen para pasarlo (al superintendente, al grupo…).") },
        { valor: "terminar", icono: "check", color: "#1f9d55", titulo: t("Terminar la campaña"), texto: t("Se guarda el resumen y el plano vuelve a lo de siempre.") },
        ...((D().campanas || []).length > 1 ? [{ valor: "anteriores", icono: "calendario", color: "#5c6b73", titulo: t("Campañas anteriores"), texto: t("Cómo fue cada una.") }] : []),
    ]);
    if (v === "resumen")
        resumenCampana(c);
    else if (v === "anteriores")
        campanasAnteriores();
    else if (v === "terminar") {
        const pr = T.progresoCampana(D(), c);
        if (!(await confirmar(t("Terminar la campaña"), t("Se han hecho {h} de {n} territorios ({p} %). ¿La termino?", { h: pr.hechos.length, n: pr.total, p: pr.porcentaje }), { si: t("Terminar") })))
            return;
        Atras.antes(t("terminar la campaña"));
        T.terminarCampana(D(), L.hoyIso());
        guardar();
        modoPlano = "";
        refrescar();
        resumenCampana(c);
    }
}
/** El resumen de una campaña, en texto para copiar o mandar. */
export function textoCampana(c) {
    const pr = T.progresoCampana(D(), c), id = idiomaActual();
    const l = [c.nombre, c.hasta ? t("Del {a} al {b}", { a: L.fechaCorta(c.desde, id), b: L.fechaCorta(c.hasta, id) }) : t("Desde el {f}", { f: L.fechaCorta(c.desde, id) }),
        t("{h} de {n} territorios hechos ({p} %)", { h: pr.hechos.length, n: pr.total, p: pr.porcentaje })];
    if (pr.pendientes.length)
        l.push(t("Sin hacer: {l}", { l: pr.pendientes.map(T.numTxt).join(", ") }));
    return l.join("\n");
}
function resumenCampana(c) {
    const texto = textoCampana(c);
    dialogo({ titulo: c.nombre, cuerpo: `<p style="margin:0;white-space:pre-line">${esc(texto)}</p>`, pie: [
            { texto: esTactil() ? t("Compartir") : t("Copiar"), icono: esTactil() ? "compartir" : "copia", accion: async () => {
                    if (esTactil() && navigator.share) {
                        try {
                            await navigator.share({ text: texto });
                        }
                        catch (e) { /* cancelado */ }
                        return;
                    }
                    try {
                        await navigator.clipboard.writeText(texto);
                        toast(t("Copiado."));
                    }
                    catch (e) {
                        toast(t("No he podido copiarlo."), { error: true });
                    }
                } },
            { texto: t("Listo"), clase: "acento" },
        ] });
}
function campanasAnteriores() {
    const l = (D().campanas || []).filter((c) => c.hasta).slice().reverse();
    const cuerpo = el(`<ul class="lista">${l.length ? l.map((c, i) => {
        const pr = T.progresoCampana(D(), c);
        return `<li class="fila-click" data-i="${i}"><div class="esp"><b>${esc(c.nombre)}</b><div class="suave peq">${esc(t("Del {a} al {b}", { a: L.fechaCorta(c.desde, idiomaActual()), b: L.fechaCorta(c.hasta, idiomaActual()) }))}</div></div><b>${pr.porcentaje} %</b></li>`;
    }).join("")
        : `<li class="suave">${esc(t("Todavía no ha terminado ninguna."))}</li>`}</ul>`);
    $$("[data-i]", cuerpo).forEach((li) => li.onclick = () => resumenCampana(l[Number(li.dataset.i)]));
    dialogo({ titulo: t("Campañas anteriores"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento" }] });
}
// ---------------------------------------------------------------- imprimir / descargar (una imagen grande del plano)
function cargarImg(url) {
    // si una tesela no llega en 8 s, se sigue sin ella (sin conexión no se queda esperando)
    return new Promise((ok) => { const i = new Image(); const tt = setTimeout(() => ok(null), 8000); i.crossOrigin = "anonymous"; i.onload = () => { clearTimeout(tt); ok(i); }; i.onerror = () => { clearTimeout(tt); ok(null); }; i.src = url; });
}
const urlTesela = (u, z, x, y) => u.replace("{s}", "abc"[(x + y) % 3]).replace("{z}", z).replace("{x}", x).replace("{y}", y).replace("{r}", "@2x");
/** Dibuja el plano en un lienzo (A4 apaisado a buena resolución): mapa, zonas, números, título y leyenda. */
export async function dibujarPlano(Lf, conZona, conPunto, capa, tipoN, modo = "estado", camp = null) {
    const W = 2480, H = 1754, cab = 120, pie = 90, MH = H - cab - pie;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, W, H);
    // el encuadre: todos los territorios (y el límite, si lo hay)
    const pts = conZona.flatMap((x) => x.zona).concat(conPunto.map((x) => x.punto), D().limite || []);
    const P = (p, z) => Lf.CRS.EPSG3857.latLngToPoint(Lf.latLng(p), z);
    let z = 19;
    for (; z > 3; z--) {
        const xs = pts.map((p) => P(p, z));
        const w = Math.max(...xs.map((q) => q.x)) - Math.min(...xs.map((q) => q.x)), h = Math.max(...xs.map((q) => q.y)) - Math.min(...xs.map((q) => q.y));
        if (w <= (W - 80) / 2 && h <= (MH - 60) / 2)
            break;
    }
    const k = 2; // cada píxel del zoom z son 2 en el papel (para que se lean las calles)
    const xs = pts.map((p) => P(p, z));
    const cx = (Math.max(...xs.map((q) => q.x)) + Math.min(...xs.map((q) => q.x))) / 2, cy = (Math.max(...xs.map((q) => q.y)) + Math.min(...xs.map((q) => q.y))) / 2;
    const ox = cx - W / k / 2, oy = cy - MH / k / 2;
    const urls = urlsDe(capa) || CAPAS.osm.urls;
    const n = Math.pow(2, z), teselas = [];
    for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + MH / k) / 256); ty++)
        for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + W / k) / 256); tx++) {
            if (ty < 0 || ty >= n)
                continue;
            urls.forEach((u, o) => teselas.push(cargarImg(urlTesela(u, z, ((tx % n) + n) % n, ty)).then((img) => ({ img, tx, ty, o }))));
        }
    g.save();
    g.beginPath();
    g.rect(0, cab, W, MH);
    g.clip();
    g.fillStyle = "#e9e5dc";
    g.fillRect(0, cab, W, MH);
    for (const { img, tx, ty } of (await Promise.all(teselas)).sort((a, b) => a.o - b.o))
        if (img)
            g.drawImage(img, (tx * 256 - ox) * k, cab + (ty * 256 - oy) * k, 256 * k + 0.5, 256 * k + 0.5);
    const aPx = (p) => { const q = P(p, z); return [(q.x - ox) * k, cab + (q.y - oy) * k]; };
    const trazo = (zona) => { g.beginPath(); zona.forEach((p, i) => { const [x, y] = aPx(p); if (i)
        g.lineTo(x, y);
    else
        g.moveTo(x, y); }); g.closePath(); };
    if (D().limite && D().limite.length >= 3) {
        trazo(D().limite);
        g.globalAlpha = conZona.length ? 0.12 : 0.25;
        g.fillStyle = "#2f80ed";
        g.fill();
        g.globalAlpha = 1;
        g.lineWidth = 6;
        g.strokeStyle = "#2f80ed";
        g.stroke();
    }
    for (const x of conZona) {
        const tipo = tipoN(x.numero), col = COLORES[tipo];
        trazo(x.zona);
        g.globalAlpha = flojo(tipo) ? 0.2 : 0.45;
        g.fillStyle = col.color;
        g.fill();
        g.globalAlpha = 1;
        g.lineWidth = 4;
        g.strokeStyle = col.borde || col.color;
        g.stroke();
    }
    // los números, en una etiqueta blanca (se leen sobre cualquier fondo)
    g.font = "bold 34px Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const x of conZona) {
        const [px, py] = aPx(T.puntoEtiqueta(x.zona)), txt = T.numTxt(x.numero), w = g.measureText(txt).width + 22;
        g.fillStyle = "rgba(255,255,255,.95)";
        g.strokeStyle = COLORES[tipoN(x.numero)].color;
        g.lineWidth = 4;
        g.beginPath();
        g.roundRect(px - w / 2, py - 24, w, 48, 10);
        g.fill();
        g.stroke();
        g.fillStyle = "#111";
        g.fillText(txt, px, py + 1);
    }
    // los que solo tienen ubicación: un círculo de su color con el número
    for (const x of conPunto) {
        const [px, py] = aPx(x.punto), tipo = tipoN(x.numero), col = COLORES[tipo], txt = T.numTxt(x.numero), r = Math.max(26, g.measureText(txt).width / 2 + 12);
        g.beginPath();
        g.arc(px, py, r, 0, 2 * Math.PI);
        g.fillStyle = flojo(tipo) ? "#ffffff" : col.color;
        g.fill();
        g.lineWidth = 4;
        g.strokeStyle = flojo(tipo) ? "#7d8ba0" : "#ffffff";
        g.stroke();
        g.fillStyle = flojo(tipo) || tipo === "tarde" ? "#111" : "#fff";
        g.fillText(txt, px, py + 1);
    }
    g.restore();
    // título y leyenda
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillStyle = "#111";
    g.font = "bold 54px Arial, Helvetica, sans-serif";
    const pr = camp && modo === "campana" ? T.progresoCampana(D(), camp) : null;
    g.fillText(pr ? `${camp.nombre} · ${pr.porcentaje} %` : t("Territorios") + (cfg().congregacion ? " · " + cfg().congregacion : ""), 50, cab / 2);
    g.font = "32px Arial, Helvetica, sans-serif";
    g.fillStyle = "#555";
    g.textAlign = "right";
    g.fillText(L.hoyIso().split("-").reverse().join("/"), W - 50, cab / 2);
    g.textAlign = "left";
    let lx = 50;
    for (const kk of CLAVES[modo]) {
        const col = COLORES[kk];
        g.fillStyle = col.color;
        g.strokeStyle = "#888";
        g.lineWidth = 2;
        g.fillRect(lx, H - pie / 2 - 18, 36, 36);
        g.strokeRect(lx, H - pie / 2 - 18, 36, 36);
        const txt = t(col.titulo, { m: mesesAviso() }) + " (" + [...conZona, ...conPunto].filter((x) => tipoN(x.numero) === kk).length + ")";
        g.fillStyle = "#222";
        g.font = "30px Arial, Helvetica, sans-serif";
        g.fillText(txt, lx + 50, H - pie / 2);
        lx += 50 + g.measureText(txt).width + 60;
    }
    g.font = "20px Arial, Helvetica, sans-serif";
    g.fillStyle = "#888";
    g.textAlign = "right";
    g.fillText(CAPAS[capa].atrib, W - 50, H - pie / 2);
    return c;
}
async function imprimirPlano(conZona, conPunto, tipoN, modo, camp) {
    const fin = cargando(t("Preparando el plano…"));
    let blob;
    try {
        const Lf = await leaflet();
        const c = await dibujarPlano(Lf, conZona, conPunto, capaElegida(), tipoN, modo, camp);
        blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    }
    catch (e) {
        S.registrarError(e, "plano");
        toast(t("No he podido preparar el plano."), { error: true });
        return;
    }
    finally {
        fin();
    }
    const nombre = t("Plano de los territorios") + ".png";
    const url = URL.createObjectURL(blob);
    const cuerpo = el(`<div><img src="${url}" alt="" style="width:100%;border-radius:8px;border:1px solid var(--borde)"></div>`);
    dialogo({ titulo: t("Plano de la congregación"), cuerpo, ancho: true, alCerrar: () => setTimeout(() => URL.revokeObjectURL(url), 1000), pie: [
            { texto: esTactil() ? t("Compartir") : t("Descargar"), icono: esTactil() ? "compartir" : "descargar", accion: () => (esTactil() ? compartir(blob, nombre, "image/png") : descargar(blob, nombre, "image/png")) },
            { texto: t("Imprimir"), icono: "imprimir", clase: "acento", accion: () => imprimirImagen(url) },
        ] });
}
/** Imprime una imagen sola, en A4 apaisado (con un marco invisible, sin abrir otra ventana). */
function imprimirImagen(url) {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open();
    d.write(`<!doctype html><html><head><style>@page{size:A4 landscape;margin:8mm}html,body{margin:0}img{width:100%;height:auto;display:block}</style></head><body><img src="${url}"></body></html>`);
    d.close();
    const img = d.querySelector("img");
    const ya = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
    if (img.complete)
        ya();
    else
        img.onload = ya;
}

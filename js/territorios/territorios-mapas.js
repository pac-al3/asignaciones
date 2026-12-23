// Vista, recorte, envío y descarga de mapas de Territorios.
import { refrescar } from "../app.js";
import { $, cargando, compartir, confirmar, descargar, dialogo, el, elegirArchivo, esTactil, esc, ico, leerBytes, mensaje, toast } from "../comun/ui.js";
import * as N from "../datos/nube.js";
import * as S from "../datos/store.js";
import { idiomaActual, t } from "../idiomas/i18n.js";
import { normalizarTelefono } from "../reunion/hojitas.js";
import * as Mapas from "./mapas.js";
import * as Atras from "./terr-deshacer.js";
import * as T from "./terr.js";
import { D, cfg, guardar, hecho, hermanoDe } from "./territorios-base.js";
const pila = (n) => String(n || "").trim().split(" ")[0];
export async function blobMapa(numero) {
    const nombre = T.mapaDe(D(), numero);
    if (!nombre)
        return null;
    const b = await Mapas.leer(nombre);
    if (!b)
        return null;
    return Mapas.recortar(b, T.territorio(D(), numero).recorte);
}
export async function vistaMapa(numero, caja) {
    try {
        const b = await blobMapa(numero);
        caja.innerHTML = "";
        if (!b) {
            caja.appendChild(el(`<p class="suave peq">${esc(T.mapaDe(D(), numero) ? t("El mapa no está en este dispositivo. Añádelo en «Mapas».") : t("Sin mapa. Añade las imágenes en «Mapas»."))}</p>`));
            return;
        }
        const img = el(`<img alt="">`);
        img.src = URL.createObjectURL(b);
        caja.appendChild(img);
    }
    catch (e) {
        caja.innerHTML = `<p class="suave peq">${esc(t("No he podido abrir el mapa."))}</p>`;
        S.registrarError(e, "mapa");
    }
}
// ---------------------------------------------------------------- mandar el mapa por WhatsApp
function mensajeMapa(numero, nombre) {
    const x = T.territorio(D(), numero);
    const n = T.numTxt(numero), p = pila(nombre);
    const zona = x.nombre ? ` (${x.nombre})` : "";
    const donde = x.punto ? (idiomaActual() === "va" ? `\nUbicació: ${T.enlaceMaps(x.punto)}` : `\nUbicación: ${T.enlaceMaps(x.punto)}`) : "";
    return (idiomaActual() === "va"
        ? `Bones${p ? ", " + p : ""}, ací tens el territori ${n}${zona}. Quan l'acabes, avisa'm. Una salutació!`
        : `Buenas${p ? ", " + p : ""}, aquí tienes el territorio ${n}${zona}. Cuando lo termines, avísame. ¡Un saludo!`) + donde;
}
async function copiarImagen(blob) {
    try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        return true;
    }
    catch {
        return false;
    }
}
export async function mandarMapa(numero) {
    const fin = cargando(t("Preparando el mapa…"));
    let blob;
    try {
        blob = await blobMapa(numero);
    }
    finally {
        fin();
    }
    if (!blob) {
        const ok = await confirmar(t("Falta el mapa"), t("No tengo el mapa del territorio {n} en este dispositivo. ¿Lo añades ahora en «Mapas»?", { n: T.numTxt(numero) }), { si: t("Abrir Mapas") });
        if (ok)
            abrirMapas();
        return;
    }
    const r = T.abierto(D(), numero);
    const h = r ? hermanoDe(r.hermano) : null;
    const tel = h && h.telefono ? normalizarTelefono(h.telefono) : "";
    const archivo = T.mapaDe(D(), numero);
    const juntos = (D().mapas[archivo] || []).filter((n) => n !== Number(numero));
    const recortado = !!T.territorio(D(), numero).recorte;
    const vista = el(`<div class="hojita-ver"><img alt="" style="display:block;max-width:100%;max-height:42vh;margin:0 auto;border-radius:8px;box-shadow:0 1px 6px rgba(0,0,0,.15)">
    ${juntos.length && !recortado ? `<div class="terr-aviso">${ico("info")}<div class="esp peq">${esc(t("Esta imagen trae también los territorios {l}. Con «Recortar» dejas solo el {n}.", { l: juntos.map(T.numTxt).join(", "), n: T.numTxt(numero) }))}</div><button class="btn peq" data-a="rec">${esc(t("Recortar"))}</button></div>` : ""}
    <label class="campo" style="margin-top:12px"><span>${esc(t("Mensaje"))}</span><textarea rows="2"></textarea></label>
    <div class="fila-botones hoj-copiar">
      <a class="btn acento" data-a="wa" target="_blank" rel="noopener">${ico("whatsapp")}<span>${esc(tel ? t("Abrir su chat") : t("Abrir WhatsApp"))}</span></a>
      <button class="btn" data-a="copiar">${ico("copia")}<span>${esc(t("Copiar solo el mapa"))}</span></button></div>
    <ol class="hoj-pasos suave peq">
      <li>${esc(t("Toca «Abrir su chat»: se abre WhatsApp con el mensaje ya escrito y el mapa queda copiado."))}</li>
      <li>${esc(t("Pega el mapa en el chat: en el ordenador, Ctrl+V; en el móvil, mantén pulsado donde se escribe y toca «Pegar». En el móvil también puedes tocar «Compartir» y elegir WhatsApp."))}</li></ol></div>`);
    $("img", vista).src = URL.createObjectURL(blob);
    const ta = $("textarea", vista);
    ta.value = mensajeMapa(numero, r ? r.hermano : "");
    const wa = /** @type {HTMLAnchorElement} */ $("[data-a=wa]", vista);
    const enlace = () => { wa.href = `https://wa.me/${tel}?text=${encodeURIComponent(ta.value)}`; };
    enlace();
    ta.oninput = enlace;
    wa.addEventListener("click", () => copiarImagen(blob));
    $("[data-a=copiar]", vista).onclick = async () => {
        const ok = await copiarImagen(blob);
        toast(ok ? t("Mapa copiado. Pégalo en su chat.") : t("No se ha podido copiar."), { error: !ok });
    };
    const nombreArchivo = `Territorio ${T.numTxt(numero)}.png`;
    let d;
    const rec = $("[data-a=rec]", vista);
    if (rec)
        rec.onclick = () => { d.cerrar(); recortarMapa(numero, true); };
    d = dialogo({ titulo: t("Mapa del territorio {n}", { n: T.numTxt(numero) }) + (r && r.hermano ? ` · ${r.hermano}` : ""), cuerpo: vista, pie: [
            { texto: t("Descargar"), icono: "descargar", accion: () => descargar(blob, nombreArchivo, "image/png") },
            { texto: t("Compartir"), icono: "compartir", clase: esTactil() ? "acento" : "", accion: () => compartir(blob, nombreArchivo, "image/png", ta.value) },
        ] });
}
// ---------------------------------------------------------------- recortar el mapa (cuando una imagen trae varios territorios)
export async function recortarMapa(numero, luegoMandar = false) {
    const archivo = T.mapaDe(D(), numero);
    const blob = archivo ? await Mapas.leer(archivo) : null;
    if (!blob) {
        mensaje(t("Falta el mapa"), t("Primero añade las imágenes de los mapas en «Mapas»."));
        return;
    }
    const x = T.territorio(D(), numero);
    let r = x.recorte ? { ...x.recorte } : null;
    const cuerpo = el(`<div class="terr-recorte"><p class="suave peq" style="margin-top:0">${esc(t("Arrastra el dedo o el ratón sobre el territorio {n} para marcar solo su parte del mapa.", { n: T.numTxt(numero) }))}</p>
    <div class="rec-zona"><img alt="" draggable="false"><div class="rec-marco oculto"></div></div></div>`);
    const zona = $(".rec-zona", cuerpo), img = $("img", cuerpo), marco = $(".rec-marco", cuerpo);
    img.src = URL.createObjectURL(blob);
    const pinta = () => {
        if (!r) {
            marco.classList.add("oculto");
            return;
        }
        marco.classList.remove("oculto");
        Object.assign(marco.style, { left: r.x * 100 + "%", top: r.y * 100 + "%", width: r.w * 100 + "%", height: r.h * 100 + "%" });
    };
    img.onload = pinta;
    let ini = null;
    const pos = (ev) => { const b = img.getBoundingClientRect(); return [Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (ev.clientY - b.top) / b.height))]; };
    zona.addEventListener("pointerdown", (ev) => { ev.preventDefault(); zona.setPointerCapture(ev.pointerId); ini = pos(ev); r = { x: ini[0], y: ini[1], w: 0, h: 0 }; pinta(); });
    zona.addEventListener("pointermove", (ev) => {
        if (!ini)
            return;
        const [a, b] = pos(ev);
        r = { x: Math.min(a, ini[0]), y: Math.min(b, ini[1]), w: Math.abs(a - ini[0]), h: Math.abs(b - ini[1]) };
        pinta();
    });
    zona.addEventListener("pointerup", () => { ini = null; if (r && (r.w < 0.03 || r.h < 0.03)) {
        r = null;
        pinta();
    } });
    const redondo = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 10000) / 10000]));
    const despues = () => { refrescar(); if (luegoMandar)
        mandarMapa(numero); };
    dialogo({ titulo: t("Recortar el mapa del {n}", { n: T.numTxt(numero) }), cuerpo, ancho: true, pie: [
            { texto: t("Imagen entera"), accion: (d) => { Atras.antes(t("recortar el mapa del {n}", { n: T.numTxt(numero) })); delete x.recorte; x.recorte_mano = true; guardar(); d.cerrar(); despues(); } },
            { texto: t("Guardar"), clase: "acento", icono: "check", accion: (d) => {
                    if (!r) {
                        toast(t("Marca primero la parte del mapa."));
                        return;
                    }
                    Atras.antes(t("recortar el mapa del {n}", { n: T.numTxt(numero) }));
                    x.recorte = redondo(r);
                    x.recorte_mano = true;
                    guardar();
                    d.cerrar();
                    hecho(t("Recorte guardado."));
                    despues();
                } },
        ] });
}
// ---------------------------------------------------------------- los mapas (imágenes)
export async function abrirMapas() {
    const cuerpo = el(`<div class="terr-mapas"><p class="suave" style="margin-top:0">${esc(t("Añade las imágenes de los mapas (PNG o JPG) o la carpeta entera descargada del Drive en .zip. Por el nombre de cada imagen sé qué territorios trae: «28,29,30-1.png» es del 28, 29 y 30."))}</p>
    <div class="fila-botones" style="justify-content:flex-start"><button class="btn acento" data-a="anadir">${ico("subir")}<span>${esc(t("Añadir imágenes o .zip"))}</span></button>
      <button class="btn" data-a="recortar">${ico("recortar")}<span>${esc(t("Recortar todos otra vez"))}</span></button>
      <button class="btn" data-a="bajar">${ico("descargar")}<span>${esc(t("Descargar todas"))}</span></button></div>
    <p class="suave peq">${esc(N.activo() ? t("Con En línea, las imágenes se comparten (cifradas) con el responsable y con quien lleva los territorios: basta con que uno las añada. Se suben en tamaño reducido para que ocupen poco; en este dispositivo se queda la original.")
        : t("Las imágenes se guardan solo en este dispositivo (en cada móvil u ordenador hay que añadirlas una vez). Qué territorios hay en cada una sí se comparte con En línea."))}</p>
    <div class="terr-mapas-lista"></div></div>`);
    const lista = $(".terr-mapas-lista", cuerpo);
    async function pintar() {
        const aqui = new Set(await Mapas.nombres().catch(() => []));
        const ent = Object.entries(D().mapas).sort((a, b) => (a[1][0] || 0) - (b[1][0] || 0));
        lista.innerHTML = "";
        const con = new Set(ent.flatMap(([, ns]) => ns));
        const sin = D().lista.map((x) => x.numero).filter((n) => !con.has(n));
        lista.appendChild(el(`<p class="peq"><b>${esc(t("{n} imágenes", { n: ent.length }))}</b>${sin.length ? ` · <span class="suave">${esc(t("Sin mapa: {l}", { l: sin.length > 25 ? sin.slice(0, 25).map(T.numTxt).join(", ") + "…" : sin.map(T.numTxt).join(", ") }))}</span>` : ""}</p>`));
        for (const [nombre, ns] of ent) {
            const f = el(`<div class="terr-mapa-fila"><span class="esp"><b>${esc(nombre)}</b>${aqui.has(nombre) ? "" : ` <span class="chip repite">${esc(t("No está en este dispositivo"))}</span>`}</span>
        <input value="${esc(ns.join(", "))}" aria-label="${esc(t("Territorios de esta imagen"))}" title="${esc(t("Territorios de esta imagen"))}">
        <button class="btn peq enlace peligro" aria-label="${esc(t("Quitar"))}">${ico("papelera")}</button></div>`);
            $("input", f).onchange = (e) => {
                const nuevos = [...new Set(/** @type {ControlFormulario} */ e.target.value.split(/[^0-9]+/).filter(Boolean).map(Number))];
                Atras.antes(t("cambiar los territorios de una imagen"));
                D().mapas[nombre] = nuevos;
                nuevos.forEach((n) => T.territorio(D(), n));
                guardar();
            };
            $("button", f).onclick = async () => { Atras.antes(t("quitar una imagen")); delete D().mapas[nombre]; guardar(); pintar(); hecho(t("Imagen quitada.")); };
            lista.appendChild(f);
        }
    }
    $("[data-a=anadir]", cuerpo).onclick = async () => {
        const archivos = await elegirArchivo("image/*,.zip,application/zip", true);
        if (!archivos || !archivos.length)
            return;
        const fin = cargando(t("Guardando los mapas…"));
        let n = 0;
        Atras.antes(t("añadir mapas"));
        try {
            const guardarUno = async (nombre, blob) => {
                const corto = nombre.split(/[\\/]/).pop();
                if (!/\.(png|jpe?g|webp|gif)$/i.test(corto) || corto.startsWith("."))
                    return;
                await Mapas.guardar(corto, blob);
                if (!D().mapas[corto])
                    D().mapas[corto] = T.numerosDeArchivo(corto);
                D().mapas[corto].forEach((k) => T.territorio(D(), k));
                n++;
            };
            for (const a of archivos) {
                if (/\.zip$/i.test(a.name) || a.type.includes("zip")) {
                    for (const f of T.leerZip(await leerBytes(a))) {
                        if (!/\.(png|jpe?g|webp|gif)$/i.test(f.nombre))
                            continue;
                        const tipo = /\.png$/i.test(f.nombre) ? "image/png" : "image/jpeg";
                        await guardarUno(f.nombre, new Blob([await f.bytes()], { type: tipo }));
                    }
                }
                else
                    await guardarUno(a.name, a);
            }
            guardar();
            await recortarSolos(true);
        }
        catch (e) {
            S.registrarError(e, "mapas");
            toast(t("No he podido leer ese archivo."), { error: true });
        }
        finally {
            fin();
        }
        toast(t("{n} mapas guardados.", { n }));
        pintar();
    };
    $("[data-a=recortar]", cuerpo).onclick = async () => {
        const fin = cargando(t("Recortando…"));
        let n = 0;
        Atras.antes(t("recortar todos"));
        try {
            n = await recortarSolos(true, true);
        }
        finally {
            fin();
        }
        toast(t("{n} territorios recortados.", { n }));
    };
    $("[data-a=bajar]", cuerpo).onclick = () => descargarMapas();
    pintar();
    dialogo({ titulo: t("Mapas"), cuerpo, ancho: true, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}
/** 1.0.70: todas las imágenes de los territorios, cada una con su número y ya recortada, en una carpeta (.zip):
 *  «Territorios/Territorio 01 - Nombre.png», en orden. */
export async function descargarMapas() {
    const nums = D().lista.filter((x) => !x.oculto).map((x) => x.numero).sort((a, b) => a - b);
    if (!nums.some((n) => T.mapaDe(D(), n))) {
        toast(t("Todavía no hay mapas. Añade las imágenes en «Mapas»."));
        return;
    }
    const fin = cargando(t("Preparando las imágenes…"));
    try {
        const { zip } = await import("./s13word.js");
        const limpio = (x) => String(x || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 50);
        const carpeta = limpio(t("Territorios") + (cfg().congregacion ? " " + cfg().congregacion : ""));
        const archivos = [], faltan = [];
        for (const n of nums) {
            const b = await blobMapa(n).catch(() => null);
            if (!b) {
                if (T.mapaDe(D(), n))
                    faltan.push(n);
                continue;
            }
            const nombre = limpio(T.territorio(D(), n).nombre);
            archivos.push([`${carpeta}/${t("Territorio")} ${T.numTxt(n)}${nombre ? " - " + nombre : ""}.png`, new Uint8Array(await b.arrayBuffer())]);
        }
        if (!archivos.length) {
            toast(t("Los mapas no están en este dispositivo."), { error: true });
            return;
        }
        const bytes = zip(archivos);
        descargar(bytes, carpeta + ".zip", "application/zip");
        toast(faltan.length ? t("{n} imágenes descargadas. No están en este dispositivo: {l}.", { n: archivos.length, l: faltan.map(T.numTxt).join(", ") })
            : t("{n} imágenes descargadas en la carpeta «{c}».", { n: archivos.length, c: carpeta }), { ms: 6000 });
    }
    catch (e) {
        S.registrarError(e, "descargar mapas");
        toast(t("No he podido preparar las imágenes."), { error: true });
    }
    finally {
        fin();
    }
}
// ---------------------------------------------------------------- recortar cada territorio de su hoja, solo
const yaMirados = new Set();
/** Busca los huecos de cada imagen (la plantilla de 3 tarjetas) y recorta cada territorio. Devuelve cuántos cambió.
 *  Lo recortado a mano no se toca, salvo «todos». */
export async function recortarSolos(otraVez = false, todos = false) {
    let n = 0;
    const aqui = new Set(await Mapas.nombres().catch(() => []));
    for (const [archivo, nums] of Object.entries(D().mapas)) {
        if (!aqui.has(archivo) || nums.length < 2 || (!otraVez && yaMirados.has(archivo)))
            continue;
        yaMirados.add(archivo);
        const faltan = nums.filter((k) => k && (todos || (!T.territorio(D(), k).recorte_mano && (otraVez || !T.territorio(D(), k).recorte))));
        if (!faltan.length)
            continue;
        try {
            const hs = await Mapas.huecos(await Mapas.leer(archivo), nums.length);
            if (!hs)
                continue;
            for (const k of faltan) {
                const i = nums.indexOf(k);
                if (!hs[i])
                    continue;
                const x = T.territorio(D(), k);
                x.recorte = hs[i];
                if (todos)
                    delete x.recorte_mano;
                n++;
            }
        }
        catch (e) {
            S.registrarError(e, "recortar " + archivo);
        }
    }
    if (n)
        guardar();
    return n;
}
// ---------------------------------------------------------------- el número dentro de la imagen del mapa
/** Pone en la imagen de cada territorio su número de ahora (cuando se cambian o se corren números).
 *  Cada uno pasa a tener su propia imagen; las de antes se quedan guardadas, por si se deshace. Devuelve cuántos. */
export async function numerosEnMapas(nums) {
    const conMapa = nums.filter((n) => T.mapaDe(D(), n));
    if (!conMapa.length)
        return 0;
    const fin = cargando(t("Cambiando los números en los mapas…"));
    let hechos = 0;
    try {
        for (const n of conMapa) {
            const archivo = T.mapaDe(D(), n), blob = await Mapas.leer(archivo);
            if (!blob)
                continue;
            const nuevo = await Mapas.cambiarNumero(blob, T.territorio(D(), n).recorte, n);
            const nombre = `territorio-${n}-${Date.now().toString(36)}${hechos}.png`;
            await Mapas.guardar(nombre, nuevo);
            const antes = archivo;
            T.ponerMapaPropio(D(), n, nombre);
            if (antes.startsWith("territorio-"))
                delete D().mapas[antes];
            hechos++;
        }
        guardar();
    }
    catch (e) {
        S.registrarError(e, "número en el mapa");
        toast(t("No he podido cambiar el número en algún mapa."), { error: true });
    }
    finally {
        fin();
    }
    return hechos;
}

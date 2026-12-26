// 1.0.81 Avisos en el móvil y copia de seguridad automática cada semana. Todo se queda en este dispositivo.
import { VERSION_NUEVA } from "../config.js";
import * as S from "./store.js";
import * as L from "../comun/logica.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, toast, confirmar, mensaje } from "../comun/ui.js";
import { rehacerCabecera, refrescar } from "../app.js";
// ---------------------------------------------------------------- avisos
const hoy = () => L.hoyIso();
export const avisosActivos = () => localStorage.getItem("asig.notif") === "1" && "Notification" in window && Notification.permission === "granted";
export const puedeAvisar = () => "Notification" in window && "serviceWorker" in navigator;
async function mostrar(titulo, texto, tag) {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(titulo, { body: texto, tag, icon: "iconos/icono-192.png", badge: "iconos/icono-192.png", data: { url: "./#inicio" } });
}
/** Lo que el service worker enseñará aunque no abras Atril (en Android, con la app instalada). */
async function avisosFuturos() {
    const lista = [];
    const { pendientesSemanas } = await import("../aplicacion/inicio.js");
    for (const x of pendientesSemanas(hoy()))
        lista.push(x);
    return lista;
}
// ---------------------------------------------------------------- 1.0.193 versión nueva
const quiereVersion = () => avisosActivos() && localStorage.getItem("asig.notif_version") !== "0";
const apuntar = (cuerpo) => fetch(VERSION_NUEVA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
/** Los textos y si se quiere el aviso, donde los lee el service worker (él no ve el localStorage). */
async function apuntarTextos() {
    const c = await caches.open("atril-avisos");
    const antes = await c.match("version.json").then((r) => r?.json()).catch(() => null);
    await c.put("version.json", new Response(JSON.stringify({ avisada: antes?.avisada || "", activo: quiereVersion(),
        hay: t("Hay una versión nueva de Atril"), abre: t("Ábrela para tener la {v}."), ya: t("Atril se ha actualizado"), tienes: t("Ya tienes la versión {v}.") }), { headers: { "Content-Type": "application/json" } }));
}
/** Apunta este dispositivo para que le llegue el aviso con Atril cerrada (o lo borra). Devuelve si ha quedado apuntado. */
export async function avisosDeVersion() {
    if (!puedeAvisar())
        return false;
    try {
        await apuntarTextos();
        const reg = await navigator.serviceWorker.ready;
        if (!reg.pushManager)
            return false;
        let sus = await reg.pushManager.getSubscription();
        const guardada = localStorage.getItem("asig.push");
        if (!quiereVersion()) {
            if (sus) {
                await apuntar({ direccion: sus.endpoint, quitar: true }).catch(() => { });
                await sus.unsubscribe();
            }
            localStorage.removeItem("asig.push");
            return false;
        }
        if (sus && sus.endpoint === guardada)
            return true;
        if (!sus) {
            const r = await fetch(VERSION_NUEVA);
            if (!r.ok)
                return false;
            const { clave } = await r.json();
            const bytes = Uint8Array.from(atob(clave.replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0));
            sus = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
        }
        if (!(await apuntar({ direccion: sus.endpoint })).ok)
            return false;
        localStorage.setItem("asig.push", sus.endpoint);
        return true;
    }
    catch {
        return false;
    } // sin internet o el navegador no deja: queda el aviso en pantalla al abrir
}
/** Un aviso de prueba por el mismo camino que el de verdad (servidor y navegador). Devuelve si se ha enviado. */
async function probarDeVerdad() {
    try {
        if (!(await avisosDeVersion()))
            return false;
        const c = await caches.open("atril-avisos");
        await c.put("prueba.json", new Response(JSON.stringify({ cuando: Date.now(), titulo: t("Aviso de prueba"), texto: t("Así te llegarán los avisos de Atril.") }), { headers: { "Content-Type": "application/json" } }));
        let r = await apuntar({ direccion: localStorage.getItem("asig.push"), probar: true });
        if (r.status === 404) { // el servidor ya no lo tenía: se apunta otra vez
            localStorage.removeItem("asig.push");
            if (!(await avisosDeVersion()))
                return false;
            r = await apuntar({ direccion: localStorage.getItem("asig.push"), probar: true });
        }
        return r.ok && (await r.json()).hecho === "Enviado";
    }
    catch {
        return false;
    }
}
/** Al abrir Atril (y al volver a ella): un aviso al día con lo que falta, y deja apuntados los de los próximos días. */
export async function comprobarAvisos() {
    if (!avisosActivos())
        return;
    avisosDeVersion();
    try {
        const { resumenPorHacer } = await import("../aplicacion/inicio.js");
        const h = hoy();
        if (localStorage.getItem("asig.notif_dia") !== h) {
            const items = resumenPorHacer(h);
            if (items.length) {
                localStorage.setItem("asig.notif_dia", h);
                await mostrar(items.length === 1 ? items[0] : t("Atril: {n} cosas por hacer", { n: items.length }), items.length === 1 ? t("Ábrela para verlo.") : items.slice(0, 4).join(" · "), "atril-hoy");
            }
        }
        const futuros = (await avisosFuturos()).filter((x) => x.fecha > h);
        const c = await caches.open("atril-avisos");
        await c.put("avisos.json", new Response(JSON.stringify({ hecho: h, avisos: futuros }), { headers: { "Content-Type": "application/json" } }));
    }
    catch (e) {
        S.registrarError(e, "avisos");
    }
}
const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** Pide el permiso del navegador y deja los avisos puestos. Hay que llamarla al tocar un botón (si no, el navegador no pregunta). */
async function activarAvisos() {
    if ((await Notification.requestPermission()) !== "granted") {
        mensaje(t("Avisos en este dispositivo"), t("Sin el permiso no puedo avisarte. Puedes darlo en los ajustes del navegador."));
        return false;
    }
    localStorage.setItem("asig.notif", "1");
    localStorage.removeItem("asig.notif_dia");
    rehacerCabecera();
    (async () => {
        const reg = await navigator.serviceWorker.ready;
        if (reg.periodicSync)
            await reg.periodicSync.register("atril-avisos", { minInterval: 12 * 3600 * 1000 }).catch(() => { });
        await mostrar(t("Avisos activados"), t("Así te llegarán los avisos de Atril."), "atril-prueba");
        await comprobarAvisos();
    })().catch((e) => S.registrarError(e, "activar avisos"));
    return true;
}
/** 1.0.198 Al entrar, se pregunta una sola vez en cada dispositivo si se quieren las notificaciones (después, en «Más»).
 *  No sale si ya están puestas, si el navegador las tiene bloqueadas o si no puede avisar (en el iPhone, sin instalar). */
export function preguntarAvisos() {
    if (!puedeAvisar() || avisosActivos() || Notification.permission === "denied" || localStorage.getItem("asig.notif_preg") || S.enEjemplo()
        || document.querySelector("#capas .velo"))
        return Promise.resolve();
    return new Promise((ok) => {
        const cuerpo = el(`<div class="nueva-version pregunta-avisos"><div class="ico-grande">${ico("campana")}</div>
      <h2>${esc(t("¿Quieres activar las notificaciones?"))}</h2>
      <p class="suave" style="margin:8px 0 0">${esc(t("Atril te avisa cuando te falta algo por preparar y cuando hay una versión nueva."))}${esIphone() ? " " + esc(t("En el iPhone, lo que falta sale cuando abres Atril.")) : ""}</p>
      <p class="suave peq" style="margin:10px 0 0">${esc(t("Lo puedes cambiar cuando quieras en «Más › Avisos en este dispositivo»."))}</p></div>`);
        dialogo({ titulo: t("Notificaciones"), cuerpo, alCerrar: () => { localStorage.setItem("asig.notif_preg", "1"); ok(); },
            pie: [{ texto: t("Ahora no") }, { texto: t("Activar"), icono: "campana", clase: "acento", accion: (d) => { const p = activarAvisos(); d.cerrar(); void p; } }] });
    });
}
export async function configurarAvisos() {
    if (!puedeAvisar())
        return mensaje(t("Avisos en este dispositivo"), t("Este navegador no puede mostrar avisos. En el iPhone, primero añade Atril a la pantalla de inicio."));
    const activo = avisosActivos();
    const ios = esIphone();
    const recibido = activo && quiereVersion() ? await caches.open("atril-avisos").then((c) => c.match("recibido.json")).then((r) => r?.json()).catch(() => null) : null;
    const cuando = recibido ? new Date(recibido.cuando) : null;
    const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 10px">${esc(t("Atril te avisa con una notificación cuando falta algo: el programa del mes, partes o servicios sin nadie, hojitas o recordatorios por mandar."))} ${esc(t("Y cuando hay una versión nueva, aunque Atril esté cerrada."))}</p>
    <p class="suave peq" style="margin:0 0 12px">${esc(ios ? t("En el iPhone, lo que falta sale cuando abres Atril.") : t("En Android, con Atril instalada, lo que falta sale aunque no la abras (una vez al día como mucho)."))}</p>
    ${activo ? `<label class="check" style="margin:0 0 12px"><input type="checkbox" data-c="version" ${quiereVersion() ? "checked" : ""}> ${esc(t("Avisarme también de las versiones nuevas"))}</label>` : ""}
    ${cuando ? `<p class="suave peq" data-c="recibido" style="margin:0 0 12px">${esc(t("Último aviso recibido: {f}, a las {h}.", { f: cuando.toLocaleDateString(idiomaActual() === "va" ? "ca" : "es", { day: "numeric", month: "long" }), h: cuando.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) }))}</p>` : ""}
    <div style="display:grid;gap:10px">
      ${activo ? `<button class="btn" data-a="probar">${ico("campana")}${esc(t("Mandarme un aviso de prueba"))}</button>
        <button class="btn" data-a="quitar">${esc(t("Quitar los avisos"))}</button>`
        : `<button class="btn acento" data-a="activar">${ico("campana")}${esc(t("Activar los avisos"))}</button>`}
    </div></div>`);
    const d = dialogo({ titulo: t("Avisos en este dispositivo"), cuerpo });
    const b = (k) => $(`[data-a=${k}]`, cuerpo);
    if (b("activar"))
        b("activar").onclick = async () => {
            if (await activarAvisos())
                d.cerrar();
        };
    const version = cuerpo.querySelector("[data-c=version]");
    if (version)
        version.onchange = async () => {
            localStorage.setItem("asig.notif_version", version.checked ? "1" : "0");
            version.disabled = true;
            const puesto = await avisosDeVersion();
            version.disabled = false;
            if (version.checked)
                toast(puesto ? t("Te avisaré de las versiones nuevas.") : t("Ahora no se puede con Atril cerrada. Lo vuelvo a intentar al abrirla."));
            else
                toast(t("Ya no te aviso de las versiones nuevas."));
        };
    const probar = cuerpo.querySelector("[data-a=probar]");
    if (probar)
        probar.onclick = async () => {
            probar.disabled = true;
            const enviado = quiereVersion() && await probarDeVerdad();
            probar.disabled = false;
            if (enviado)
                return toast(t("Enviado. Te llega en unos segundos, también si cierras Atril."));
            await mostrar(t("Aviso de prueba"), t("Así te llegarán los avisos de Atril."), "atril-prueba");
            if (quiereVersion())
                toast(t("Ahora mismo los avisos solo llegan con Atril abierta. Prueba otra vez dentro de un rato."));
        };
    if (b("quitar"))
        b("quitar").onclick = async () => {
            localStorage.removeItem("asig.notif");
            localStorage.setItem("asig.notif_preg", "1"); // los ha quitado: no se le vuelve a preguntar al entrar
            await avisosDeVersion(); // ya no los quiere: se borra también su dirección del servidor
            try {
                const reg = await navigator.serviceWorker.ready;
                if (reg.periodicSync)
                    await reg.periodicSync.unregister("atril-avisos");
            }
            catch { }
            try {
                await caches.delete("atril-avisos");
            }
            catch { }
            d.cerrar();
            toast(t("Avisos quitados."));
            rehacerCabecera();
        };
}
// ---------------------------------------------------------------- copia automática cada semana
const DB = "atril-copias", GUARDAR = 4;
function abrirDB() {
    return new Promise((ok, mal) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { r.result.createObjectStore("copias", { keyPath: "fecha" }); r.result.createObjectStore("ajustes"); };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => mal(r.error);
    });
}
async function tx(almacen, modo, fn) {
    const db = await abrirDB();
    return new Promise((ok, mal) => {
        const x = db.transaction(almacen, modo);
        const st = x.objectStore(almacen);
        let res;
        Promise.resolve(fn(st)).then((v) => { res = v; });
        x.oncomplete = () => { db.close(); ok(res); };
        x.onerror = () => { db.close(); mal(x.error); };
    });
}
const pedir = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
export async function copiasAutomaticas() {
    try {
        return (await tx("copias", "readonly", (st) => pedir(st.getAll()))).sort((a, b) => b.fecha.localeCompare(a.fecha));
    }
    catch {
        return [];
    }
}
async function carpeta() { try {
    return await tx("ajustes", "readonly", (st) => pedir(st.get("carpeta")));
}
catch {
    return null;
} }
/** 1.0.192 Las copias guardadas aquí tampoco se quedan con las situaciones que ya no existen (una vez por dispositivo). */
async function repasarCopias() {
    if (localStorage.getItem("asig.situaciones"))
        return;
    for (const c of await tx("copias", "readonly", (st) => pedir(st.getAll()))) {
        const obj = JSON.parse(c.txt);
        if (L.quitarSituacionesViejas(obj.hermanos?.lista || []))
            await tx("copias", "readwrite", (st) => { st.put({ ...c, txt: JSON.stringify(obj) }); });
    }
    S.papelera(); // al leerla, también se pone al día
    localStorage.setItem("asig.situaciones", "1");
}
/** 1.0.96 Al empezar de cero (congregación nueva o cuenta eliminada): fuera también las copias guardadas aquí. */
export async function borrarCopiasAutomaticas() {
    await tx("copias", "readwrite", (st) => st.clear());
    localStorage.removeItem("asig.copia_auto");
}
/** Borra los datos auxiliares del navegador; no elimina archivos exportados a carpetas. */
export async function borrarDatosAuxiliares({ desactivarAvisos = false } = {}) {
    await borrarCopiasAutomaticas();
    await (await import("../territorios/mapas.js")).borrarTodos();
    if ("caches" in window)
        await caches.delete("atril-avisos");
    if (desactivarAvisos)
        await tx("ajustes", "readwrite", (st) => st.clear());
    if (desactivarAvisos) {
        localStorage.removeItem("asig.notif");
        localStorage.removeItem("asig.notif_dia");
        await avisosDeVersion();
        localStorage.removeItem("asig.notif_version");
        localStorage.removeItem("asig.notif_preg");
        await caches.delete("atril-avisos");
    }
    if (desactivarAvisos && "serviceWorker" in navigator) {
        try {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg?.periodicSync)
                await reg.periodicSync.unregister("atril-avisos");
        }
        catch {
            // Algunos navegadores rechazan la cancelación si no hay avisos registrados.
            // La caché de avisos y los datos locales ya se han borrado.
        }
    }
}
export const ultimaAutomatica = () => localStorage.getItem("asig.copia_auto") || "";
let faltaPermiso = false;
export const carpetaPidePermiso = () => faltaPermiso;
async function escribirEnCarpeta(dir, txt, fecha) {
    const f = await dir.getFileHandle(`Atril copia ${fecha.slice(0, 10)}.json`, { create: true });
    const w = await f.createWritable();
    await w.write(txt);
    await w.close();
}
/** Al abrir: si hace 7 días o más de la última, guarda una copia aquí (y en la carpeta elegida, si hay). */
export async function copiaSemanal(forzar = false) {
    if (!S.datos.hermanos.lista.length || S.enEjemplo())
        return false;
    const ult = ultimaAutomatica();
    if (!forzar && ult && L.diasEntre(ult.slice(0, 10), hoy()) < 7)
        return false;
    const obj = S.copia();
    const txt = JSON.stringify(obj);
    const fecha = new Date().toISOString();
    await tx("copias", "readwrite", async (st) => {
        st.put({ fecha, txt, hermanos: obj.hermanos.lista.length, meses: Object.keys(obj.programas || {}).length });
        const todas = (await pedir(st.getAllKeys())).sort();
        for (const k of todas.slice(0, Math.max(0, todas.length - GUARDAR)))
            st.delete(k);
    });
    localStorage.setItem("asig.copia_auto", fecha);
    const dir = await carpeta();
    if (dir) {
        try {
            const p = await dir.queryPermission({ mode: "readwrite" });
            if (p === "granted") {
                await escribirEnCarpeta(dir, txt, fecha);
                S.datos.cfg.ultima_copia = fecha;
                S.guardar("cfg");
                faltaPermiso = false;
            }
            else
                faltaPermiso = true;
        }
        catch {
            faltaPermiso = true;
        }
    }
    return true;
}
/** Con un toque (hace falta para que el navegador deje escribir en la carpeta). */
export async function guardarEnCarpetaAhora() {
    const dir = await carpeta();
    if (!dir)
        return;
    if ((await dir.requestPermission({ mode: "readwrite" })) !== "granted")
        return;
    const fecha = new Date().toISOString();
    await escribirEnCarpeta(dir, JSON.stringify(S.copia()), fecha);
    S.datos.cfg.ultima_copia = fecha;
    S.guardar("cfg");
    faltaPermiso = false;
    toast(t("Copia guardada en la carpeta «{c}».", { c: dir.name }));
    refrescar();
}
/** La parte de «Copia automática» dentro de Más › Copia de seguridad. */
export async function seccionAutomatica(cerrarDialogo) {
    const caja = el(`<div class="copia-auto"><h3>${ico("reloj")} ${esc(t("Copia automática cada semana"))}</h3>
    <p class="suave peq">${esc(t("Atril guarda sola una copia cada semana en este dispositivo (las 4 últimas). Si algo sale mal, la recuperas desde aquí."))}</p>
    <div class="ca-lista"></div><div class="ca-carpeta"></div></div>`);
    const pinta = async () => {
        const lista = await copiasAutomaticas();
        const id = idiomaActual();
        $(".ca-lista", caja).innerHTML = lista.length ? "" : `<div class="suave peq">${esc(t("Aún no hay ninguna. La primera se hace sola al abrir Atril."))}</div>`;
        for (const c of lista) {
            const f = el(`<div class="ca-fila"><span class="esp"><b>${esc(L.fechaCorta(c.fecha.slice(0, 10), id))}</b>
        <span class="suave peq">${esc(t("{h} hermanos y {m} meses de programa.", { h: c.hermanos, m: c.meses }))}</span></span>
        <button class="btn peq">${esc(t("Recuperar"))}</button></div>`);
            $("button", f).onclick = async () => {
                if (!(await confirmar(t("Recuperar la copia"), t("Se cambiarán los datos de este dispositivo por los del {f}. Antes guardo una copia de cómo está ahora.", { f: L.fechaCorta(c.fecha.slice(0, 10), id) }), { si: t("Recuperar") })))
                    return;
                await copiaSemanal(true);
                S.restaurar(JSON.parse(c.txt));
                cerrarDialogo && cerrarDialogo();
                rehacerCabecera();
                toast(t("Datos cargados."));
            };
            $(".ca-lista", caja).appendChild(f);
        }
        const cc = $(".ca-carpeta", caja);
        cc.innerHTML = "";
        if (!window.showDirectoryPicker)
            return;
        const dir = await carpeta();
        if (dir) {
            const f = el(`<div class="ca-fila"><span class="esp"><b>${esc(t("También en la carpeta «{c}»", { c: dir.name }))}</b>
        <span class="suave peq">${esc(t("Si la carpeta está en OneDrive o Google Drive, la copia queda fuera del ordenador."))}</span></span>
        <button class="btn peq" data-a="ya">${esc(t("Guardar ahora"))}</button><button class="btn peq" data-a="quitar">${esc(t("Quitar"))}</button></div>`);
            $("[data-a=ya]", f).onclick = guardarEnCarpetaAhora;
            $("[data-a=quitar]", f).onclick = async () => { await tx("ajustes", "readwrite", (st) => st.delete("carpeta")); pinta(); };
            cc.appendChild(f);
        }
        else {
            const b = el(`<button class="btn">${ico("descargar")}${esc(t("Guardarla también en una carpeta (por ejemplo OneDrive)"))}</button>`);
            b.onclick = async () => {
                let d;
                try {
                    d = await window.showDirectoryPicker({ id: "atril-copias", mode: "readwrite" });
                }
                catch {
                    return;
                }
                await tx("ajustes", "readwrite", (st) => st.put(d, "carpeta"));
                await escribirEnCarpeta(d, JSON.stringify(S.copia()), new Date().toISOString());
                S.datos.cfg.ultima_copia = new Date().toISOString();
                S.guardar("cfg");
                toast(t("Copia guardada en la carpeta «{c}».", { c: d.name }));
                pinta();
            };
            cc.appendChild(b);
        }
    };
    await pinta();
    return caja;
}
/** Arranque: copia semanal y avisos, sin molestar. */
export function montarAvisos() {
    setTimeout(() => { repasarCopias().catch((e) => S.registrarError(e, "repasar copias")).then(() => copiaSemanal()).catch((e) => S.registrarError(e, "copia automática")).then(() => { if (faltaPermiso)
        refrescar(); }); comprobarAvisos(); }, 4000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible")
        comprobarAvisos(); });
}

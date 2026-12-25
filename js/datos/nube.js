import { partes } from "../comun/catalogo-cong.js";
import { nuevoCodigo, limpiarCodigo, codigoValido, huella, claveDe, b64, deB64, cifrarConClave, descifrarConClave, claveDeContrasena, nuevasLlaves, publicaDe, cerrarPara, abrirCon } from "./nube-cripto.js";
export { nuevoCodigo, limpiarCodigo, codigoValido } from "./nube-cripto.js";
// En línea: los datos de la congregación compartidos entre varios (Supabase), CIFRADOS en el dispositivo.
// El servidor solo guarda texto ilegible; la clave sale del código de invitación, que nunca se sube.
//
// Los datos se parten en «documentos» (hermanos, cada programa, los servicios de cada mes…). Cada uno lleva versión:
// si dos cambian a la vez, se juntan los cambios de los dos (fusión a tres bandas con la última versión común).
import * as S from "./store.js";
import * as L from "../comun/logica.js";
import { NUBE_URL, NUBE_CLAVE, FECHA_TEXTOS } from "../config.js";
import * as Mapas from "../territorios/mapas.js";
import * as T from "./nube-trozos.js";
const K_CONF = "asig.nube"; // {cong, codigo, yo, nombre, perfil, admin}  (perfil/admin: lo que el responsable me deja hacer)
const K_BASE = "asig.nube.base"; // {clave: {v, j}}  (j = JSON de la última versión común)
// lo que es de cada dispositivo y no se comparte
const CFG_PROPIA = new Set(["perfil", "perfiles", "idioma", "tema", "tutorial_visto", "ultima_copia", "serv_ver", "sin_aviso", "dia_aviso",
    "rec_oculto", "por_hoja", "nube", "soy"]);
let sb = null, canal = null, conf = leerConf(), base = leerBase();
let cifra = null;
let estado = conf ? "conectando" : "apagado", ultimaVez = 0, error = "";
let miembros = [];
let subiendo = null, otraVez = false, tSubir = null, tSondeo = null, tEntregas = null;
const oyentes = new Set();
// ---------------------------------------------------------------- estado (para la pantalla)
export const activo = () => !!conf;
export const info = () => ({ estado, ultimaVez, error, conf, miembros, yoId: sesionId, mapas: progresoMapas });
let progresoMapas = null; // {hechos, total} mientras se suben o bajan los mapas
// ---------------------------------------------------------------- permisos (los da solo el responsable)
/** ¿Soy responsable? (true/false; undefined si aún no se sabe) */
export const soyResponsable = () => (conf ? conf.admin : undefined);
/** Estoy en un espacio y lo que hago lo decide otro. */
export const mandaOtro = () => !!conf && conf.admin === false;
/** El responsable ha cambiado el código: hay que escribir el nuevo (hasta entonces, no se sincroniza nada). */
let codigoViejo = false;
export const codigoCambiado = () => codigoViejo;
/** Entré con el código y el responsable aún no me ha aceptado. */
export const esperando = () => !!conf && conf.admin === false && conf.perfil === "pendiente";
/** 1.0.111 Las tareas que se pueden dar como permiso (en este orden). Discursos y Predicación pública van aparte:
 * hay hermanos que solo llevan los discursos y otros que llevan los discursos y la reunión. «todo» las incluye todas. */
export const TAREAS = ["reunion", "hojitas", "servicios", "territorios", "discursos", "ppoc", "horas"];
/** Las tareas que me deja hacer el responsable (null si no lo decide otro). */
export function misPermisos() {
    if (!mandaOtro() || !conf.perfil || conf.perfil === "pendiente")
        return null;
    return conf.perfil === "todo" ? [...TAREAS] : conf.perfil.split("+");
}
// 1.0.171 Lo que uno elige hacer es una petición: no cambia nada hasta que el responsable la acepta.
/** ¿Puedo pedirle tareas al responsable? (no, si soy yo el responsable o si el servidor aún no tiene el paso de la 1.0.171) */
export const puedoPedir = () => mandaOtro() && typeof conf.pide === "string";
/** Lo que he pedido y aún no me han contestado («» si nada). */
export const miPeticion = () => (mandaOtro() && conf.pide) || "";
/** ¿He pedido algo alguna vez en este dispositivo? (la bienvenida no lo vuelve a preguntar) */
export const yaPedi = () => !!conf && !!conf.yaPidio;
export const textoPermiso = (l) => (TAREAS.every((k) => l.includes(k)) ? "todo" : TAREAS.filter((k) => l.includes(k)).join("+"));
/** Quien espera permiso o pide hacer otras cosas (solo lo ve el responsable). */
export const peticiones = () => (conf && conf.admin ? miembros.filter((m) => !m.admin && (m.perfil === "pendiente" || m.pide)) : []);
/** Pide al responsable hacer estas tareas (si es lo que ya tengo, retira la petición). */
export async function pedirTareas(l) {
    const c = await sesion(), texto = textoPermiso(l), pide = texto === conf.perfil ? "" : texto;
    const { error: e } = await c.rpc("pedir_tareas", { p_cong: conf.cong, p_pide: pide });
    if (e)
        throw new Error(sinFuncion(e) ? "Falta poner al día el servidor de Atril para dar ese permiso." : textoError(e));
    conf.pide = pide;
    conf.yaPidio = true;
    guardarConf();
    await cargarMiembros().catch(() => { });
    avisar();
}
/** ¿Veo los mapas de los territorios? (responsable, «todo» o con territorios; igual que el servidor) */
export function llevoTerritorios(c = conf) {
    if (!c)
        return false;
    if (c.admin !== false)
        return true;
    return c.perfil === "todo" || /territorios/.test(c.perfil || "");
}
/** 1.0.156 ¿Llevo las horas de la congregación? (responsable, «todo» o con ese permiso; igual que el servidor) */
export function llevoHoras(c = conf) {
    if (!c || c.admin !== false)
        return true;
    return c.perfil === "todo" || /horas/.test(c.perfil || "");
}
/** 1.0.156 Lo que necesita nube-horas.ts para guardar las horas en sus propias tablas (null si no se puede ahora). */
export async function conexionHoras() {
    if (!conf || !cifra || codigoViejo || S.enEjemplo() || esperando())
        return null;
    const c = await sesion(), key = cifra;
    return { c, cong: conf.cong, ver: Number(conf.clave_ver || 1), uid: sesionId, yo: (conf.yo || ""), priv: (conf.cuenta && conf.priv || ""), recuperada: !!conf.recuperada,
        cifrar: (v) => cifrar(v, key), descifrar: (x) => descifrar(x, key) };
}
/** Lo mismo que comprueba el servidor (puedo_guardar): qué documentos puedo cambiar. */
export function puedoGuardar(clave, c = conf) {
    if (!c || c.admin !== false || !c.perfil)
        return true; // responsable, o aún no se sabe (lo comprueba el servidor)
    const p = c.perfil;
    if (p === "pendiente")
        return false;
    if (p === "todo")
        return true;
    if (T.esTrozo(clave))
        return T.guardaTrozo(clave, p);
    if (clave === "hermanos" || clave === "cfg")
        return true; // sin separar todavía
    if (clave === "historial" || clave.startsWith("prog:"))
        return /reunion|hojitas/.test(p);
    if (clave.startsWith("serv:"))
        return /servicios/.test(p);
    if (clave === "terr")
        return /territorios/.test(p);
    return false;
}
/** 1.0.173 ¿Me llega ese documento? Lo mismo que comprueba el servidor (puedo_leer). */
export function puedoLeer(clave, c = conf) {
    if (!c || c.admin !== false || !c.perfil || c.perfil === "pendiente" || c.perfil === "todo")
        return true;
    if (T.esTrozo(clave))
        return T.leeTrozo(clave, c.perfil);
    if (clave === "historial")
        return /reunion|hojitas|servicios|discursos/.test(c.perfil);
    return clave !== "terr" || /territorios/.test(c.perfil);
}
/** ¿Van ya los hermanos y los ajustes en trozos? (lo pasa el dispositivo del responsable) */
const separado = () => !!conf && conf.datos_ver === 2;
/** ¿Puedo cambiar los ajustes de la congregación? */
export const puedoAjustes = () => puedoGuardar(separado() ? "cfg:gen" : "cfg");
export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
function avisar(extra = {}) { for (const fn of oyentes)
    try {
        fn({ estado, ...extra });
    }
    catch { } }
function ponerEstado(e, err = "") { estado = e; error = err; avisar(); }
function leerConf() { try {
    return JSON.parse(localStorage.getItem(K_CONF) || "null") || null;
}
catch {
    return null;
} }
function leerBase() { try {
    return JSON.parse(localStorage.getItem(K_BASE) || "{}") || {};
}
catch {
    return {};
} }
const guardarConf = () => (conf ? localStorage.setItem(K_CONF, JSON.stringify(conf)) : localStorage.removeItem(K_CONF));
let tBase = null;
const guardarBase = () => { clearTimeout(tBase); tBase = setTimeout(() => { try {
    localStorage.setItem(K_BASE, JSON.stringify(base));
}
catch (e) {
    S.registrarError(e, "nube base");
} }, 300); };
// ---------------------------------------------------------------- código de invitación y cifrado
// ---------------------------------------------------------------- los datos en documentos
const enc = new TextEncoder();
const cifrar = (valor, key = cifra) => cifrarConClave(valor, key);
const descifrar = (txt, key = cifra) => descifrarConClave(txt, key);
const mesDe = (f) => f.slice(0, 7);
const propia = (k) => CFG_PROPIA.has(k) || k.startsWith("mig_");
const previo = (clave) => (base[clave] ? JSON.parse(base[clave].j) : null);
export function documentosLocales() {
    const d = S.datos, r = {};
    const cfg = Object.fromEntries(Object.entries(d.cfg).filter(([k]) => !propia(k)));
    if (separado()) {
        const lista = d.hermanos.lista, nuevos = lista.some((h) => !h.id);
        if (nuevos)
            T.casarIds(lista, previo("her:base")?.lista || []);
        Object.assign(r, T.partirHermanos(d.hermanos, previo, puedoGuardar("her:base")), T.partirAjustes(cfg));
        if (nuevos && !S.enEjemplo())
            S.guardarRemoto("hermanos"); // que su id no cambie al volver a abrir
    }
    else
        Object.assign(r, { hermanos: d.hermanos, cfg });
    r.historial = d.historial;
    if (d.territorios && (d.territorios.lista.length || d.territorios.registros.length || Object.keys(d.territorios.mapas || {}).length))
        r.terr = d.territorios;
    for (const [k, p] of Object.entries(d.programas))
        r["prog:" + k] = p;
    const porMes = {};
    for (const [f, sv] of Object.entries(d.servicios))
        (porMes[mesDe(f)] ||= {})[f] = sv;
    for (const [m, v] of Object.entries(porMes))
        r["serv:" + m] = v;
    for (const k of Object.keys(r))
        if (!puedoLeer(k))
            delete r[k];
    return r;
}
/** Pone un documento en los datos del dispositivo (null = ya no existe). 1.0.165: sobre lo que ya hay, sin cambiarlo por
 *  otro, para que una ventana abierta no se quede con los datos de antes. */
function ponerDocumento(clave, valor) {
    const d = S.datos, v = valor == null ? null : structuredClone(valor);
    if (T.esTrozo(clave)) {
        if (clave.startsWith("her:")) {
            T.ponerHermanos(d.hermanos, clave, v, previo);
            return "hermanos";
        }
        T.ponerAjustes(d.cfg, clave, v, propia);
        return "cfg";
    }
    if (clave === "hermanos") {
        if (!v)
            return;
        volcar(d.hermanos, { correcciones: {}, dudosos: [], ...v, lista: (v.lista || []).map((x) => ({ ...L.CAMPOS_HERMANO, puede: {}, ...x })) });
        return "hermanos";
    }
    if (clave === "historial") {
        volcar(d.historial, v || []);
        return "historial";
    }
    if (clave === "terr") {
        volcar(d.territorios, { lista: [], registros: [], mapas: {}, ...(v || {}) });
        return "territorios";
    }
    if (clave === "cfg") {
        if (!v)
            return;
        for (const k of Object.keys(d.cfg))
            if (!propia(k) && !(k in v))
                delete d.cfg[k];
        for (const [k, x] of Object.entries(v))
            d.cfg[k] = volcar(d.cfg[k], x);
        return "cfg";
    }
    if (clave.startsWith("prog:")) {
        const k = clave.slice(5);
        if (v) {
            v.semanas.forEach(L.completarSemana);
            d.programas[k] = volcar(d.programas[k], v);
        }
        else
            delete d.programas[k];
        return "programas";
    }
    if (clave.startsWith("serv:")) {
        const m = clave.slice(5);
        for (const f of Object.keys(d.servicios))
            if (mesDe(f) === m && !(v && f in v))
                delete d.servicios[f];
        for (const [f, x] of Object.entries(v || {}))
            d.servicios[f] = volcar(d.servicios[f], x);
        return "servicios";
    }
}
/** 1.0.192 «Censurado» y «Sacado» ya no existen, tampoco si los manda un dispositivo sin poner al día. Solo se cambia a quien
 *  ha llegado entero: mientras la lista común lo tenga aún entre los demás, falta algún trozo suyo y se perderían sus datos. */
function corregirSituaciones() {
    if (!conf || S.enEjemplo() || codigoViejo || !puedoGuardar(separado() ? "her:base" : "hermanos"))
        return;
    const aMedias = new Set((separado() && previo("her:base")?.lista || []).map((x) => x.id));
    if (L.quitarSituacionesViejas(S.datos.hermanos.lista.filter((h) => h.situacion && !aMedias.has(h.id))))
        S.guardar("hermanos");
}
// ---------------------------------------------------------------- juntar cambios (base = última versión común)
import { fusion, igual, volcar } from "./nube-fusion.js";
export { fusion } from "./nube-fusion.js";
// ---------------------------------------------------------------- conexión
let sesionId = null;
let preferir = null; // "remoto" al unirse sin juntar
async function cliente() {
    if (sb)
        return sb;
    const { createClient } = await import("../../vendor/supabase.mjs");
    sb = createClient(NUBE_URL, NUBE_CLAVE, { auth: { persistSession: true, storageKey: "asig.nube.sesion", autoRefreshToken: true } });
    return sb;
}
async function sesion() {
    const c = await cliente();
    let { data } = await c.auth.getSession();
    if (!data.session) {
        if (conf && conf.cuenta) {
            // entró con su cuenta y la sesión se ha cerrado: vuelve a la pantalla de entrar (no se crea un usuario nuevo)
            guardarParaVolver();
            salirLocal();
            localStorage.removeItem("asig.acceso");
            setTimeout(() => location.reload(), 2500);
            throw new Error("Tu sesión se ha cerrado. Vuelve a entrar con tu correo y contraseña.");
        }
        const r = await c.auth.signInAnonymously();
        if (r.error)
            throw r.error;
        data = r.data;
    }
    sesionId = data.session?.user?.id || data.user?.id || null;
    return c;
}
const textoError = (e) => {
    const m = String(e?.message || e || "");
    if (/código no encontrado/.test(m))
        return "Ese código no existe. Revisa que esté bien escrito.";
    if (/fetch|network|Failed|conexi/i.test(m))
        return "Sin conexión a internet.";
    if (/solo el responsable/.test(m))
        return "Eso solo lo puede hacer el responsable.";
    if (/tiene que quedar un responsable/.test(m))
        return "Tiene que quedar al menos un responsable.";
    if (/permisos no válidos/.test(m))
        return "Falta poner al día el servidor de Atril para dar ese permiso.";
    if (/sin permiso/.test(m))
        return "El responsable no te ha dado permiso para cambiar eso.";
    if (/solo el administrador de Atril/.test(m))
        return "Eso solo lo puede hacer el administrador de Atril.";
    if (/solo el creador de Atril/.test(m))
        return "Eso solo lo puede hacer el creador de Atril.";
    if (/no a ti mismo/.test(m))
        return "Tu propia cuenta se elimina desde tu perfil.";
    if (/congregación ya en Atril/.test(m))
        return "Esa congregación ya está en Atril. Pide a su responsable que te acepte con tu correo.";
    if (/número no válido/.test(m))
        return "El número de la congregación son solo cifras.";
    if (/queda solo el responsable/.test(m))
        return "Eres el único responsable de una congregación con más hermanos. Antes, haz responsable a otro en En línea › Permisos.";
    if (/código de acceso no válido/.test(m))
        return "Ahora mismo no se puede crear la congregación: falta poner al día el servidor de Atril.";
    if (/cambiado entre medias/.test(m))
        return "Alguien estaba guardando a la vez. Prueba otra vez.";
    if (/Invalid login credentials/i.test(m))
        return "El correo o la contraseña no son correctos.";
    if (/already (been )?registered|already exists/i.test(m))
        return "Ya hay una cuenta con ese correo. Entra en «Iniciar sesión».";
    if (/Password should be|weak.?password/i.test(m))
        return "La contraseña tiene que tener al menos 8 letras o números.";
    if (/invalid format|valid email|email address .* invalid/i.test(m))
        return "Ese correo no está bien escrito.";
    if (/Email not confirmed/i.test(m))
        return "Falta confirmar tu correo con el código que te hemos mandado.";
    if (/expired or is invalid|otp.?expired|invalid.*(otp|token)/i.test(m))
        return "Ese código no es correcto o ha caducado.";
    if (/error sending|not authorized/i.test(m))
        return "Ahora mismo Atril no puede mandar correos. Prueba más tarde.";
    if (/different from the old password/i.test(m))
        return "Esa ya es tu contraseña. Escribe otra.";
    if (/Signups not allowed|signup.*disabled/i.test(m))
        return "Ahora mismo no se pueden crear cuentas. Avisa al responsable de Atril.";
    if (/sin invitación/.test(m))
        return "Esa persona aún no está aceptada.";
    if (/correo no válido/.test(m))
        return "Ese correo no está bien escrito.";
    if (/demasiadas invitaciones/.test(m))
        return "Hay demasiadas personas esperando a entrar. Quita alguna.";
    if (/sin cuenta/.test(m))
        return "Para esto hace falta entrar con tu correo y tu contraseña.";
    if (/rate limit|too many|for security purposes/i.test(m))
        return "Demasiados intentos seguidos. Espera un minuto y prueba otra vez.";
    return m;
};
/** Arranca al abrir la app (si este dispositivo está en un espacio). */
export async function arrancar() {
    if (!conf)
        return;
    corregirSituaciones();
    try {
        cifra = await claveDe(conf.codigo);
        await sesion();
        await traer(true);
        await escuchar();
        await subir();
        await separarDatos();
    }
    catch (e) {
        ponerEstado("sin-conexion", textoError(e));
    }
    clearInterval(tSondeo);
    tSondeo = setInterval(() => { if (document.visibilityState === "visible")
        sondeo(); }, 60000);
    // el responsable: si hay alguien aceptado esperando a crear su cuenta, mirar más a menudo para que entre enseguida
    clearInterval(tEntregas);
    tEntregas = setInterval(() => { if (document.visibilityState === "visible" && invitados.length)
        entregarPendientes().catch(() => { }); }, 15000);
    window.addEventListener("online", sondeo);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible")
        sondeo(); });
}
async function sondeoTodo() {
    try {
        desde = null;
        await traer(true);
        await subir();
        await separarDatos();
    }
    catch (e) {
        ponerEstado("sin-conexion", textoError(e));
    }
}
async function sondeo() {
    if (!conf)
        return;
    try {
        await sesion();
        await traer();
        if (!canal)
            await escuchar();
        await subir();
        await separarDatos();
    }
    catch (e) {
        ponerEstado("sin-conexion", textoError(e));
    }
}
/** Trae lo que haya cambiado en el servidor y lo junta con lo de aquí. */
let desde = null;
async function traer(todo = false) {
    if (S.enEjemplo())
        return;
    ponerEstado("sincronizando");
    const c = await sesion();
    // ¿ha cambiado el código? (si ya no soy de la congregación, no sale nada: lo resuelve cargarMiembros)
    let { data: cg, error: ecg } = await c.from("congregaciones").select("clave_ver,datos_ver").eq("id", conf.cong).maybeSingle();
    servidorSepara = !ecg; // (el servidor aún no tiene el paso de la 1.0.173: todo como antes)
    if (ecg)
        ({ data: cg, error: ecg } = await c.from("congregaciones").select("clave_ver").eq("id", conf.cong).maybeSingle());
    if (!ecg && !cg) {
        await cargarMiembros();
        return;
    } // (si falla la consulta, se sigue como siempre)
    if (cg && cg.clave_ver != null && cg.clave_ver !== (conf.clave_ver || 1)) {
        // si el responsable ya me ha mandado el código nuevo (tengo cuenta), sigo sin escribir nada
        if (await codigoNuevoMandado(cg.clave_ver).catch(() => false))
            return;
        if (!codigoViejo) {
            codigoViejo = true;
            window.dispatchEvent(new CustomEvent("nube-codigo"));
        }
        ponerEstado("codigo-cambiado");
        return;
    }
    servidorVer = cg?.datos_ver || 1;
    if (servidorVer === 2 && !separado() && conf.perfil === "pendiente") {
        await cargarMiembros().catch(() => { });
        if (!conf)
            return;
    } // ¿me han aceptado ya?
    if (servidorVer === 2 && !separado() && conf.perfil !== "pendiente") {
        await pasarASeparado(c);
        todo = true;
    }
    let q = c.from("docs").select("clave,version,datos,por,actualizado").eq("cong", conf.cong);
    if (!todo && desde)
        q = q.gt("actualizado", desde);
    const { data, error: e } = await q;
    if (e)
        throw e;
    if (separado())
        data.push(...(await leerTrozos(c, todo ? null : desde)));
    if (!miembros.length || todo || data.some((f) => f.por && !miembros.some((m) => m.usuario === f.por)))
        await cargarMiembros().catch(() => { });
    const cambiados = [];
    for (const fila of data) {
        if (!desde || fila.actualizado > desde)
            desde = fila.actualizado;
        const ok = await recibir(fila, false);
        if (ok)
            cambiados.push(ok);
    }
    if (cambiados.length)
        aplicado(cambiados);
    await cargarMiembros().catch(() => { });
    if (!conf)
        return;
    await quitarLoQueNoVeo();
    corregirSituaciones();
    if (conf.suyos && conf.perfil !== "pendiente") {
        delete conf.suyos;
        guardarConf();
    }
    ultimaVez = Date.now();
    ponerEstado("al-dia");
    sincronizarMapas();
    if (conf.admin && Date.now() - ultimaEntrega > 50000)
        entregarPendientes().catch((e) => S.registrarError(e, "entregar"));
}
/** Una versión nueva de un documento: se junta con lo de aquí. Devuelve {clave, por} si cambió algo aquí. */
async function recibir(fila, avisarYa = true) {
    if (S.enEjemplo() || codigoViejo)
        return null;
    const b = base[fila.clave];
    if (b && b.v >= fila.version)
        return null;
    if (!puedoLeer(fila.clave))
        return null;
    const remoto = await descifrar(fila.datos);
    if (fila.clave === "her:base" || fila.clave === "her:priv")
        T.casarIds(S.datos.hermanos.lista, remoto.lista || []);
    const locales = documentosLocales();
    const local = locales[fila.clave] ?? null;
    // sin versión común (primera vez): o manda lo de la congregación, o se juntan las dos cosas
    const junto = !puedoGuardar(fila.clave) ? remoto // lo que no me dejan cambiar: siempre lo de la congregación
        : b ? fusion(JSON.parse(b.j), local, remoto) : local == null || preferir === "remoto" || conf.suyos ? remoto : fusion(null, local, remoto);
    base[fila.clave] = { v: fila.version, j: JSON.stringify(remoto) };
    guardarBase();
    let cambio = null;
    if (!igual(junto, local)) {
        const k = S.aplicarRemoto(() => ponerDocumento(fila.clave, junto));
        if (k) {
            cambio = { clave: fila.clave, por: fila.por };
        }
    }
    if (!igual(junto, remoto))
        pedirSubida(400);
    if (cambio && avisarYa)
        aplicado([cambio]);
    return cambio;
}
function aplicado(cambios) {
    const yo = sesionId;
    const deOtros = cambios.filter((c) => c.por && c.por !== yo);
    avisar({ cambios, deOtros, quien: [...new Set(deOtros.map((c) => nombreDe(c.por)).filter(Boolean))] });
    window.dispatchEvent(new CustomEvent("nube-cambio", { detail: { cambios, deOtros } }));
}
export const nombreDe = (id) => (miembros.find((m) => m.usuario === id) || {}).nombre || "";
/** Sube lo que se haya cambiado aquí (solo los documentos que cambiaron). */
export function pedirSubida(ms = 1500) {
    if (!conf || S.enEjemplo())
        return;
    clearTimeout(tSubir);
    tSubir = setTimeout(() => subir().catch((e) => ponerEstado("sin-conexion", textoError(e))), ms);
}
async function subir() {
    if (codigoViejo)
        return;
    if (!conf || !cifra || S.enEjemplo())
        return;
    if (subiendo) {
        otraVez = true;
        return subiendo;
    }
    subiendo = (async () => {
        const c = await sesion();
        corregirSituaciones();
        const locales = documentosLocales();
        // los trozos, al revés de como se reciben: la lista de quién hay, la última (así nadie se queda a medias)
        const turno = (k) => T.ORDEN.length - T.ORDEN.indexOf(k);
        const claves = [...new Set([...Object.keys(locales), ...Object.keys(base)])].sort((x, y) => (T.esTrozo(x) ? turno(x) : 0) - (T.esTrozo(y) ? turno(y) : 0));
        let hubo = false;
        for (const clave of claves) {
            if (!puedoLeer(clave) || ((separado() || servidorVer === 2) && (clave === "hermanos" || clave === "cfg")))
                continue;
            if (!puedoGuardar(clave)) { // no me dejan cambiarlo (el servidor tampoco lo aceptaría):
                const b = base[clave]; // vuelve a lo de la congregación
                if (b && !igual(JSON.parse(b.j), locales[clave] ?? null))
                    S.aplicarRemoto(() => ponerDocumento(clave, JSON.parse(b.j)));
                continue;
            }
            const valor = locales[clave] ?? null;
            const b = base[clave];
            if (b ? igual(JSON.parse(b.j), valor) : valor == null)
                continue;
            if (!hubo) {
                hubo = true;
                ponerEstado("subiendo");
            }
            for (let intento = 0; intento < 4; intento++) {
                const vActual = base[clave]?.v || 0;
                const valorAhora = documentosLocales()[clave] ?? null;
                if (base[clave] && igual(JSON.parse(base[clave].j), valorAhora))
                    break;
                const { data: v, error: e } = await c.rpc(T.esTrozo(clave) ? "guardar_trozo" : "guardar_doc", { p_cong: conf.cong, p_clave: clave, p_datos: await cifrar(valorAhora), p_version: vActual });
                if (e)
                    throw e;
                if (v > 0) {
                    base[clave] = { v, j: JSON.stringify(valorAhora) };
                    guardarBase();
                    break;
                }
                // otro lo cambió antes: traer su versión, juntar y volver a intentar
                const { data: fila, error: e2 } = await c.from(T.esTrozo(clave) ? "trozos" : "docs").select("clave,version,datos,por,actualizado").eq("cong", conf.cong).eq("clave", clave).single();
                if (e2)
                    throw e2;
                await recibir(fila);
            }
        }
        ultimaVez = Date.now();
        ponerEstado("al-dia");
    })();
    try {
        await subiendo;
    }
    finally {
        subiendo = null;
        if (otraVez) {
            otraVez = false;
            pedirSubida(300);
        }
    }
}
// ---------------------------------------------------------------- 1.0.173 a cada dispositivo, solo lo de su tarea
let servidorSepara = false, servidorVer = 1;
async function leerTrozos(c, desdeCuando) {
    let q = c.from("trozos").select("clave,version,datos,por,actualizado").eq("cong", conf.cong);
    if (desdeCuando)
        q = q.gt("actualizado", desdeCuando);
    const { data, error: e } = await q;
    if (e)
        throw e;
    return data.sort((x, y) => T.ORDEN.indexOf(x.clave) - T.ORDEN.indexOf(y.clave));
}
/** La congregación ya tiene los datos en trozos: este dispositivo cambia de forma sin perder lo que tenga por subir. */
async function pasarASeparado(c) {
    const filas = await leerTrozos(c, null), hay = filas.find((f) => f.clave === "her:base");
    if (!hay)
        return;
    const remota = await descifrar(hay.datos), priv = filas.find((f) => f.clave === "her:priv");
    const alli = [...(remota.lista || []), ...(priv ? (await descifrar(priv.datos)).lista || [] : [])];
    const antes = previo("hermanos"), ajustes = previo("cfg"), trozos = {};
    // la última versión común también se parte, con los mismos id: así se sigue sabiendo qué se cambió aquí y qué allí
    if (antes) {
        const aqui = S.datos.hermanos.lista, lista = [...antes.lista];
        T.casarIds(aqui, alli);
        T.casarIds(lista, alli);
        T.casarIds(lista, aqui);
        Object.assign(trozos, T.partirHermanos({ correcciones: {}, dudosos: [], ...antes, lista }, () => null, false));
        T.casarIds(aqui, lista);
    }
    if (ajustes)
        Object.assign(trozos, T.partirAjustes(ajustes));
    delete base.hermanos;
    delete base.cfg;
    for (const [k, v] of Object.entries(trozos))
        base[k] = { v: 0, j: JSON.stringify(v) };
    conf.datos_ver = 2;
    guardarConf();
    await quitarLoQueNoVeo();
    guardarBase();
    if (canal)
        escuchar().catch(() => { });
}
/** Solo el responsable, y con todo ya igual aquí y en línea: pasa los hermanos y los ajustes a trozos, de una vez.
 *  Si otro guarda justo entonces, el servidor no cambia nada y se vuelve a probar en la próxima vuelta. */
async function separarDatos() {
    if (!servidorSepara || !conf || separado() || !conf.admin || codigoViejo || subiendo || S.enEjemplo() || !base.hermanos || !base.cfg)
        return;
    subiendo = separarYa().catch((e) => S.registrarError(e, "separar datos")); // mientras, no se sube nada
    try {
        await subiendo;
    }
    finally {
        subiendo = null;
        if (otraVez) {
            otraVez = false;
            pedirSubida(300);
        }
    }
}
async function separarYa() {
    const c = await sesion();
    const locales = documentosLocales();
    if (!igual(previo("hermanos"), locales.hermanos) || !igual(previo("cfg"), locales.cfg))
        return;
    const trozos = { ...T.partirHermanos(S.datos.hermanos, () => null, true), ...T.partirAjustes(locales.cfg) };
    const p_trozos = [];
    for (const [clave, v] of Object.entries(trozos))
        p_trozos.push({ clave, datos: await cifrar(v) });
    const { data: si, error: e } = await c.rpc("separar_datos", { p_cong: conf.cong, p_trozos,
        p_hermanos: base.hermanos.v, p_cfg: base.cfg.v });
    if (e)
        throw e;
    if (!si || separado())
        return;
    delete base.hermanos;
    delete base.cfg;
    for (const [k, v] of Object.entries(trozos))
        base[k] = { v: 1, j: JSON.stringify(v) };
    conf.datos_ver = 2;
    guardarConf();
    guardarBase();
    S.guardarRemoto("hermanos");
    if (canal)
        await escuchar();
    pedirSubida(300); // por si se cambió algo aquí mientras tanto
}
/** Quita de este dispositivo lo que ya no es de su tarea (también de «Deshacer», la papelera y las copias automáticas). */
async function quitarLoQueNoVeo() {
    if (!conf || conf.perfil === "pendiente")
        return;
    if (conf.admin !== false || !conf.perfil || conf.perfil === "todo") {
        delete conf.limpio;
        return;
    }
    const como = conf.perfil + (separado() ? "·2" : "");
    if (conf.limpio === como)
        return;
    const claves = [...(separado() ? T.ORDEN : []), "terr", "historial"].filter((k) => !puedoLeer(k));
    for (const k of claves) {
        delete base[k];
        S.aplicarRemoto(() => ponerDocumento(k, null));
    }
    guardarBase();
    localStorage.removeItem("asig.papelera");
    S.olvidarDeshacer();
    const A = await import("./avisos.js");
    await A.borrarCopiasAutomaticas().catch((e) => S.registrarError(e, "quitar copias"));
    if (conf) {
        conf.limpio = como;
        guardarConf();
    }
}
/** @type {{ auth: boolean, recibir?: ReturnType<typeof setTimeout>, reconectar?: ReturnType<typeof setTimeout> }} */
const escuchas = { auth: false };
async function escuchar() {
    if (!sb || !conf)
        return;
    if (canal)
        sb.removeChannel(canal);
    // el canal en directo tiene que ir con la sesión (si no, las reglas no dejan ver nada)
    const { data } = await sb.auth.getSession();
    if (data.session)
        await sb.realtime.setAuth(data.session.access_token);
    if (!escuchas.auth) {
        escuchas.auth = true;
        sb.auth.onAuthStateChange((_e, ses) => { if (ses)
            sb.realtime.setAuth(ses.access_token); });
    }
    const alLlegar = (p) => {
        const n = p.new || {};
        if (p.eventType !== "DELETE" && (!n.clave || (base[n.clave] && base[n.clave].v >= n.version)))
            return;
        clearTimeout(escuchas.recibir);
        escuchas.recibir = setTimeout(() => traer().catch((e) => ponerEstado("sin-conexion", textoError(e))), 300);
    };
    canal = sb.channel("cong-" + conf.cong)
        .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "cong=eq." + conf.cong }, alLlegar);
    if (separado())
        canal.on("postgres_changes", { event: "*", schema: "public", table: "trozos", filter: "cong=eq." + conf.cong }, alLlegar);
    canal
        .on("postgres_changes", { event: "*", schema: "public", table: "miembros", filter: "cong=eq." + conf.cong }, () => {
        cargarMiembros().then(() => avisar()).catch(() => { });
    })
        .subscribe((st) => {
        // si se corta, volver a intentarlo dentro de un rato (mientras, se sigue mirando cada minuto)
        if (st === "CHANNEL_ERROR" || st === "TIMED_OUT") {
            clearTimeout(escuchas.reconectar);
            escuchas.reconectar = setTimeout(() => escuchar().catch(() => { }), 15000);
        }
    });
}
async function cargarMiembros() {
    const c = await sesion();
    const { data, error: e } = await c.from("miembros").select("*").eq("cong", conf.cong).order("desde"); // todas: «pide» puede no estar aún en el servidor
    if (e)
        throw e;
    if (!data.some((m) => m.usuario === sesionId)) {
        // te quitaron (o se borró el espacio): vuelve a pedir el código
        salirLocal();
        setTimeout(() => location.reload(), 3000);
        throw new Error("Ya no estás en este espacio.");
    }
    const pedian = new Set(peticiones().map((m) => m.usuario));
    miembros = await Promise.all(data.map(async (m) => ({ ...m, nombre: await descifrar(m.nombre).catch(() => "?") })));
    // mi nombre en la congregación es el que está en línea (así es el mismo en todos mis dispositivos)
    const mio = miembros.find((m) => m.usuario === sesionId);
    if (mio && mio.nombre && mio.nombre !== "?" && mio.nombre !== conf.yo) {
        conf.yo = mio.nombre;
        guardarConf();
        avisar({ yo: true });
    }
    const yo = data.find((m) => m.usuario === sesionId);
    // lo que el responsable me deja hacer: si ha cambiado, la app se pone al día
    const cambio = conf.perfil !== yo.perfil || conf.admin !== yo.admin;
    if (cambio) {
        const antes = { perfil: conf.perfil, admin: conf.admin };
        conf.perfil = yo.perfil;
        conf.admin = !!yo.admin;
        guardarConf();
        window.dispatchEvent(new CustomEvent("nube-permisos", { detail: { antes } }));
        // me acaban de aceptar, o ahora llevo otras tareas: quitar lo que ya no es mío y traer lo que me falta
        if (yo.admin || yo.perfil !== "pendiente") {
            await quitarLoQueNoVeo();
            setTimeout(() => sondeoTodo(), 0);
        }
    }
    // 1.0.171: lo que he pedido (o que me han contestado) y, para el responsable, si alguien nuevo pide algo
    if (conf.pide !== yo.pide) {
        const contestada = !!conf.pide && !yo.pide && !cambio;
        conf.pide = yo.pide;
        guardarConf();
        window.dispatchEvent(new CustomEvent("nube-pide", { detail: { contestada } }));
    }
    const nuevas = peticiones().filter((m) => !pedian.has(m.usuario));
    if (nuevas.length || peticiones().length !== pedian.size)
        window.dispatchEvent(new CustomEvent("nube-peticiones", { detail: { nuevas } }));
    // que los demás vean cuándo entró cada uno (como mucho, una vez cada hora)
    if (yo && Date.now() - new Date(yo.visto).getTime() > 3600e3)
        c.from("miembros").update({ visto: new Date().toISOString() }).eq("cong", conf.cong).eq("usuario", sesionId).then(() => { });
    return miembros;
}
export async function nombreCongregacion() {
    if (!conf)
        return "";
    return conf.nombre || "";
}
// ---------------------------------------------------------------- cuenta (correo y contraseña)
// Cada cuenta tiene un «llavero» en línea, CIFRADO aquí con una clave que sale de su contraseña (Supabase no puede leerlo).
// Dentro van el código de su congregación y su llave privada. La llave pública queda en su «buzón»: con ella, el dispositivo
// del responsable le manda el código cerrado cuando la acepta por su correo (y otra vez si cambia el código).
// La contraseña no se guarda en ningún sitio.
/** @typedef {{ cong?: string, codigo?: string, yo?: string, priv?: string, pub?: string, pide?: string, pideNum?: string, recuperada?: boolean }} DatosCuenta */
/** @type {{ sal: Uint8Array<ArrayBuffer>, key: CryptoKey, correo?: string, d?: DatosCuenta } | null} */
let llaveCuenta = null;
export const conCuenta = () => !!(conf && conf.cuenta);
export const correoCuenta = () => (conf && conf.cuenta) || (llaveCuenta && llaveCuenta.correo) || "";
async function guardarLlavero(contrasena) {
    if (contrasena) {
        const sal = crypto.getRandomValues(new Uint8Array(16));
        llaveCuenta = { ...(llaveCuenta || {}), sal, key: await claveDeContrasena(contrasena, sal) };
    }
    if (!llaveCuenta || !llaveCuenta.key)
        return;
    const d = llaveCuenta.d = { ...(llaveCuenta.d || {}) };
    if (conf && d.recuperada && !conf.recuperada) {
        conf.recuperada = true;
        guardarConf();
    }
    if (conf)
        Object.assign(d, { cong: conf.cong, codigo: conf.codigo, yo: conf.yo });
    const c = await sesion();
    const datos = "p1:" + b64(llaveCuenta.sal) + ":" + (await cifrar(d, llaveCuenta.key));
    const { error: e } = await c.rpc("guardar_llavero", { p_datos: datos });
    if (e)
        throw new Error(textoError(e));
}
async function leerLlavero(contrasena) {
    const c = await sesion();
    const { data, error: e } = await c.rpc("leer_llavero");
    if (e)
        throw new Error(textoError(e));
    const m = /^p1:([^:]+):(.+)$/s.exec(data || "");
    if (!m)
        return null;
    const sal = deB64(m[1]);
    llaveCuenta = { sal, key: await claveDeContrasena(contrasena, sal) };
    try {
        return (llaveCuenta.d = await descifrar(m[2], llaveCuenta.key));
    }
    catch {
        return null;
    }
}
/** Que la cuenta tenga sus llaves y su buzón (para que el responsable le pueda mandar el código). */
async function prepararBuzon() {
    /** @type {DatosCuenta} */
    const d = llaveCuenta.d = llaveCuenta.d || {};
    if (d.priv && !d.pub)
        d.pub = await publicaDe(d.priv).catch(() => "");
    if (!d.priv || !d.pub)
        Object.assign(d, await nuevasLlaves());
    const c = await sesion();
    const { error: e } = await c.rpc("poner_buzon", { p_clave: d.pub });
    if (e)
        throw new Error(textoError(e));
    if (conf) {
        conf.priv = d.priv;
        guardarConf();
    }
}
/** Los códigos que me han mandado (abiertos con mi llave privada): [{cong, codigo, ver}] */
async function misEntregas(priv) {
    if (!priv)
        return [];
    const c = await sesion();
    const { data, error: e } = await c.rpc("mis_entregas");
    if (e)
        throw new Error(textoError(e));
    const r = [];
    for (const x of data || []) {
        try {
            r.push({ cong: x.cong, ver: x.ver, codigo: await abrirCon(priv, x.datos) });
        }
        catch { }
    }
    return r;
}
const limpiarCorreo = (x) => String(x || "").trim().toLowerCase();
export const correoValido = (x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpiarCorreo(x));
function comprobarCuenta(correo, contrasena) {
    if (!correoValido(correo))
        throw new Error("Ese correo no está bien escrito.");
    if (String(contrasena || "").length < 8)
        throw new Error("La contraseña tiene que tener al menos 8 letras o números.");
}
let pedirCodigoCorreo = null;
export const alPedirCodigoCorreo = (f) => { pedirCodigoCorreo = f; };
async function confirmarCorreo(c, correo, type) {
    const reenviar = async () => { const { error: e } = await c.auth.resend({ type, email: correo }); if (e)
        throw new Error(textoError(e)); };
    for (let fallo = "";;) {
        const token = pedirCodigoCorreo && await pedirCodigoCorreo({ correo, fallo, reenviar });
        if (!token)
            throw new Error("Falta confirmar tu correo con el código que te hemos mandado.");
        const { data, error: e } = await c.auth.verifyOtp({ type, email: correo, token });
        if (!e && data.session)
            return data;
        fallo = textoError(e || "otp expired");
    }
}
/** Pone la contraseña. Si ya era esa, no pasa nada. */
async function ponerContrasena(c, contrasena) {
    const { error: e } = await c.auth.updateUser({ password: contrasena });
    if (e && !/different from the old password/i.test(e.message || ""))
        throw new Error(textoError(e));
}
// Si la sesión se cierra sola (al cambiar la contraseña en otro dispositivo), lo justo para volver a entrar con el mismo
// correo sin esperar al responsable. Se borra al entrar, al cerrar sesión y al eliminar la cuenta.
const K_VOLVER = "asig.nube.volver";
function guardarParaVolver() {
    if (conf?.cuenta)
        localStorage.setItem(K_VOLVER, JSON.stringify({ cuenta: conf.cuenta, d: { cong: conf.cong, codigo: conf.codigo, yo: conf.yo, priv: conf.priv } }));
}
function loGuardado(correo) {
    try {
        const x = JSON.parse(localStorage.getItem(K_VOLVER) || "null");
        return x && x.cuenta === correo ? x.d : {};
    }
    catch {
        return {};
    }
}
/** Manda a su correo el código para poner una contraseña nueva (si no hay cuenta con ese correo, no se dice). */
export async function pedirRecuperar(correo) {
    if (!correoValido(correo))
        throw new Error("Ese correo no está bien escrito.");
    const { error: e } = await (await cliente()).auth.resetPasswordForEmail(limpiarCorreo(correo));
    if (e)
        throw new Error(textoError(e));
}
/** El código del correo solo vale una vez: con él queda la sesión abierta y ya se puede poner la contraseña. */
export async function comprobarRecuperar(correo, token) {
    const c = await cliente();
    await c.auth.signOut({ scope: "local" }).catch(() => { });
    const { error: e } = await c.auth.verifyOtp({ type: "recovery", email: limpiarCorreo(correo), token });
    if (e)
        throw new Error(textoError(e));
}
/** Ya comprobado el código: contraseña nueva y entrar. El llavero de antes ya no se puede abrir (iba cerrado con la
 *  contraseña olvidada): se hace otro, y el dispositivo del responsable le vuelve a mandar el código de la congregación. */
export async function recuperarCuenta({ correo, contrasena }) {
    comprobarCuenta(correo, contrasena);
    await ponerContrasena(await cliente(), contrasena);
    return iniciarSesion({ correo, contrasena });
}
/** Cambiar la contraseña sabiendo la de ahora: el llavero se vuelve a cerrar con la nueva y no se pierde nada. */
export async function cambiarContrasena(actual, nueva) {
    if (!conf?.cuenta)
        throw new Error("Para esto hace falta entrar con tu correo y tu contraseña.");
    comprobarCuenta(conf.cuenta, nueva);
    const c = await cliente();
    const { data, error: e } = await c.auth.signInWithPassword({ email: conf.cuenta, password: actual });
    if (e)
        throw new Error(/Invalid login credentials/i.test(e.message || "") ? "La contraseña de ahora no es correcta." : textoError(e));
    sesionId = data.session.user.id;
    await leerLlavero(actual);
    llaveCuenta = { ...(llaveCuenta || {}), correo: conf.cuenta, d: { priv: conf.priv, ...(llaveCuenta?.d || {}) } };
    await guardarLlavero(nueva);
    try {
        await ponerContrasena(c, nueva);
    }
    catch (err) {
        await guardarLlavero(actual).catch(() => { });
        throw err;
    }
}
/** Crea la cuenta (o, si ya existe con esa contraseña, entra en ella: por si el primer intento se quedó a medias). */
async function abrirCuentaNueva(correo, contrasena) {
    comprobarCuenta(correo, contrasena);
    const c = await cliente();
    await c.auth.signOut({ scope: "local" }).catch(() => { });
    let { data, error: e } = await c.auth.signUp({ email: limpiarCorreo(correo), password: contrasena });
    // con «Confirm email», Supabase no dice que ya existe: devuelve un usuario sin identidades
    const repetida = !e && !data.session && data.user?.identities?.length === 0;
    if (repetida)
        e = new Error("User already registered");
    if (e && /already (been )?registered|already exists/i.test(e.message || "")) {
        const r = await c.auth.signInWithPassword({ email: limpiarCorreo(correo), password: contrasena });
        if (r.error)
            throw new Error(textoError(e));
        data = r.data;
        e = null;
        await leerLlavero(contrasena).catch(() => null);
    }
    else
        llaveCuenta = null;
    if (e)
        throw new Error(textoError(e));
    if (!data.session) {
        data = await confirmarCorreo(c, limpiarCorreo(correo), "signup");
        await ponerContrasena(c, contrasena); // si lo intentó antes con otra contraseña, vale la de ahora
    }
    sesionId = data.session.user.id;
    const sal = crypto.getRandomValues(new Uint8Array(16));
    llaveCuenta = { ...(llaveCuenta || {}), sal, key: await claveDeContrasena(contrasena, sal), correo: limpiarCorreo(correo) };
    await prepararBuzon();
}
/** Prueba a entrar con los códigos que tiene (el del llavero y los que le hayan mandado). Devuelve el nombre o null. */
async function entrarConLoQueTengo(correo, yo) {
    const d = (llaveCuenta && llaveCuenta.d) || {};
    // 1.0.94: primero la última congregación en la que estuvo (la del llavero); antes iban primero las que le mandaron,
    // y quien había creado otra congregación volvía a entrar en la primera
    const codigos = [];
    if (d.codigo && codigoValido(d.codigo))
        codigos.push(d.codigo);
    for (const x of await misEntregas(d.priv))
        if (!codigos.includes(x.codigo))
            codigos.push(x.codigo);
    for (const codigo of codigos) {
        try {
            const quiero = yo || d.yo || "";
            const nombre = await unirse({ codigo, yo: quiero, modo: "suyos" });
            conf.cuenta = limpiarCorreo(correo);
            conf.priv = d.priv;
            guardarConf();
            // recién aceptado por correo: en línea aún pone el principio de su correo; poner su nombre
            if (quiero && (!conf.yo || conf.yo === limpiarCorreo(correo).split("@")[0]) && quiero !== conf.yo)
                await cambiarMiNombre(quiero).catch(() => { });
            await guardarLlavero();
            localStorage.removeItem(K_VOLVER);
            return nombre;
        }
        catch (err) {
            if (!/no existe|no encontrado/.test(err.message || ""))
                throw err; // (si el código ya no vale, se prueba el siguiente)
        }
    }
    return null;
}
/** Crear cuenta. Sin código: queda esperando a que el responsable la acepte por su correo ({falta: "aceptar"}).
 *  Con código: entra ya ({nombre}). */
export async function crearCuenta({ correo, contrasena, yo, codigo = "", modo = "suyos" }) {
    if (codigo && !codigoValido(codigo))
        throw new Error("El código tiene 20 letras y números (con guiones o sin ellos).");
    await abrirCuentaNueva(correo, contrasena);
    llaveCuenta.d.yo = yo;
    llaveCuenta.d.acepta = FECHA_TEXTOS; // 1.0.195 qué textos aceptó (cifrado, en su llavero)
    if (codigo) {
        const nombre = await unirse({ codigo, yo, modo });
        conf.cuenta = limpiarCorreo(correo);
        conf.priv = llaveCuenta.d.priv;
        guardarConf();
        await guardarLlavero();
        return { nombre };
    }
    const nombre = await entrarConLoQueTengo(correo, yo); // por si el responsable ya la había aceptado
    if (nombre !== null)
        return { nombre };
    await guardarLlavero();
    return { falta: "aceptar" };
}
/** Crear cuenta y el espacio de una congregación nueva. Devuelve el código de invitación. */
export async function crearCuentaYCongregacion({ correo, contrasena, congregacion, yo, acceso }) {
    await abrirCuentaNueva(correo, contrasena);
    const codigo = await crear({ congregacion, yo, acceso });
    conf.cuenta = limpiarCorreo(correo);
    conf.priv = llaveCuenta.d.priv;
    guardarConf();
    await guardarLlavero();
    entregarPendientes().catch(() => { });
    return codigo;
}
// ---------------------------------------------------------------- 1.0.91 congregaciones nuevas (sin código de acceso)
// Quien no está en Atril crea su cuenta y su congregación y entra ya como responsable (1.0.93: sin aprobación).
// El nombre de la congregación se apunta antes en el llavero (cifrado): si algo falla a medias, se termina al iniciar sesión.
/** Crear cuenta y congregación. Devuelve {codigo} (el de invitación). */
export async function pedirCongregacion({ correo, contrasena, congregacion, yo, numero = "", llevar = false, idioma = "", enLista = false }) {
    congregacion = String(congregacion || "").trim();
    if (!congregacion)
        throw new Error("Escribe el nombre o el número de tu congregación.");
    numero = limpiarNumero(numero);
    if (numero && !numeroValido(numero))
        throw new Error("El número de la congregación son solo cifras.");
    await abrirCuentaNueva(correo, contrasena);
    llaveCuenta.d.acepta = FECHA_TEXTOS;
    llaveCuenta.d.yo = yo;
    llaveCuenta.d.pide = congregacion;
    llaveCuenta.d.pideNum = numero;
    llaveCuenta.d.pideIdioma = idioma;
    llaveCuenta.d.pideLista = enLista;
    // 1.0.97: si esa congregación ya está en Atril, no se crea otra: hay que pedir al responsable que te acepte
    if (numero && !(await numeroLibre(numero))) {
        delete llaveCuenta.d.pide;
        delete llaveCuenta.d.pideNum;
        delete llaveCuenta.d.pideIdioma;
        delete llaveCuenta.d.pideLista;
        await guardarLlavero();
        return { yaExiste: true, numero };
    }
    await guardarLlavero();
    return { codigo: await crearPedida(llevar) }; // 1.0.93: al momento, sin aprobación
}
// ---------------------------------------------------------------- 1.0.97 número de la congregación (para no repetirla)
export const limpiarNumero = (n) => String(n || "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
export const numeroValido = (n) => /^\d{1,9}$/.test(limpiarNumero(n));
async function huellaNumero(n) {
    const b = await crypto.subtle.digest("SHA-256", enc.encode("atril-congregacion:" + limpiarNumero(n)));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
/** ¿El error es que esa función aún no está en Supabase? */
function sinFuncion(e) {
    return e.code === "PGRST202" || e.code === "42883" || /could not find the function|does not exist/i.test(e.message || "");
}
async function numeroLibre(n) {
    const c = await sesion();
    const { data, error: e } = await c.rpc("numero_libre", { p_hash: await huellaNumero(n) });
    if (e && sinFuncion(e))
        return true; // el servidor aún no tiene el paso de 1.0.97
    if (e)
        throw new Error(textoError(e));
    return data !== false;
}
/** ¿Tiene ya número mi congregación? (null si no se sabe) */
export async function tieneNumero() {
    if (!conf)
        return null;
    const c = await sesion();
    const { data, error: e } = await c.rpc("tiene_numero", { p_cong: conf.cong });
    return e ? null : !!data;
}
/** Solo el responsable: poner el número de su congregación (si otra ya lo tiene, avisa). */
export async function ponerNumero(numero, cong = conf && conf.cong) {
    if (!numeroValido(numero))
        throw new Error("El número de la congregación son solo cifras.");
    const c = await sesion();
    const { error: e } = await c.rpc("poner_numero", { p_cong: cong, p_hash: await huellaNumero(numero) });
    if (e && sinFuncion(e))
        return; // el servidor aún no tiene el paso de 1.0.97
    if (e)
        throw new Error(textoError(e));
    if (cong === (conf && conf.cong)) {
        S.datos.cfg.numero = limpiarNumero(numero);
        S.guardar("cfg");
        ponerEtiqueta(c, cong, conf.nombre, limpiarNumero(numero));
    }
}
/** El nombre (y número) cerrado para el creador de Atril; si falla, no pasa nada. */
function ponerEtiqueta(c, cong, nombre, numero = "") {
    c.rpc("clave_creador_app").then(async ({ data: pub }) => {
        if (pub)
            await c.rpc("poner_etiqueta", { p_cong: cong, p_etiqueta: await cerrarPara(pub, JSON.stringify({ n: nombre, num: numero })) });
    }).catch(() => { });
}
/** 1.0.94 Lo de la congregación de este dispositivo se quita para empezar de cero. 1.0.96: para siempre (lo pidió el
 *  dueño): sin copia aparte, y fuera también la papelera y las copias automáticas del dispositivo. */
async function vaciarDispositivo({ desactivarAvisos = false } = {}) {
    for (const k of ["asig.antes_de_unirse", "asig.papelera"])
        localStorage.removeItem(k);
    await import("./avisos.js").then((A) => A.borrarDatosAuxiliares({ desactivarAvisos }));
    S.datos.hermanos = { lista: [], correcciones: {}, dudosos: [] };
    S.datos.programas = {};
    S.datos.servicios = {};
    S.datos.historial = [];
    S.datos.archivos = {};
    S.datos.horas = { tipos: {}, meses: {} };
    S.datos.territorios = { lista: [], registros: [], mapas: {}, etiquetas: [] };
    for (const k of Object.keys(S.datos.cfg))
        if (!propia(k))
            delete S.datos.cfg[k];
    for (const k of ["perfil", "perfiles", "soy", "nube"])
        delete S.datos.cfg[k]; // 1.0.96: ni permisos ni «quién soy» de la anterior
    S.datos.cfg = Object.assign({ idioma: "es", dia_reunion: 2, sala_auxiliar: true, por_hoja: 2, ultima_copia: "" }, S.datos.cfg, { congregacion: "" });
    for (const k of ["cfg", "hermanos", "programas", "servicios", "historial", "archivos", "territorios", "horas"])
        S.guardar(k);
    S.guardarYa();
    S.olvidarDeshacer();
    localStorage.removeItem(K_BASE);
    base = {};
    // 1.0.156: «Mis horas» solo se borra del dispositivo al cerrar sesión borrando los datos o al eliminar la cuenta
    if (desactivarAvisos)
        await import("../horas/mis-datos.js").then((M) => M.borrarMias());
}
async function crearPedida(llevar = false) {
    const d = llaveCuenta.d;
    if (!llevar)
        await vaciarDispositivo(); // 1.0.94: la congregación nueva empieza de cero (salvo que marque llevarse lo suyo)
    S.datos.cfg.congregacion = d.pide;
    if (d.pideIdioma)
        S.datos.cfg.idioma_cong = d.pideIdioma;
    S.guardar("cfg");
    S.guardarYa();
    const codigo = await crear({ congregacion: d.pide, yo: d.yo || "", numero: d.pideNum || "" });
    conf.cuenta = llaveCuenta.correo;
    conf.priv = d.priv;
    guardarConf();
    if (d.pideNum) {
        try {
            await ponerNumero(d.pideNum);
        }
        catch (err) { // otro la creó justo a la vez: se deshace
            await borrarEspacio().catch(() => { });
            delete d.pide;
            delete d.pideNum;
            delete d.pideIdioma;
            await guardarLlavero().catch(() => { });
            throw err;
        }
    }
    const enLista = d.pideLista;
    delete d.pide;
    delete d.pideNum;
    delete d.pideIdioma;
    delete d.pideLista;
    await guardarLlavero();
    if (enLista)
        await ponerEnDirectorio(true).catch((e) => S.registrarError(e, "lista de congregaciones")); // si falla, se pone luego en Ajustes
    return codigo;
}
// ---------------------------------------------------------------- 1.0.191 lista de congregaciones de Atril (sin cifrar: nombre, municipio e idioma)
/** Las creadas en Atril que quieren salir. Vacía si no hay conexión o el servidor aún no tiene la lista. */
export async function buscarEnDirectorio() {
    try {
        const c = await cliente();
        const { data } = await c.rpc("buscar_congregaciones", { p_texto: "", p_pais: "", p_idioma: "" });
        return Array.isArray(data) ? data : [];
    }
    catch {
        return [];
    }
}
/** ¿Sale mi congregación en la lista? (null si no se sabe) */
export async function enDirectorio() {
    if (!conf)
        return null;
    const c = await sesion();
    const { data, error: e } = await c.rpc("en_directorio", { p_cong: conf.cong });
    return e ? null : !!data;
}
/** Solo el responsable: poner mi congregación en la lista, o quitarla. */
export async function ponerEnDirectorio(si) {
    const c = await sesion(), g = S.datos.cfg, nombre = String(g.congregacion || "").trim().slice(0, 80);
    const { error: e } = await c.rpc("poner_en_directorio", { p_cong: conf.cong, p_nombre: si ? nombre : "", p_pais: "ES", p_lugar: partes({ nombre }).municipio, p_idioma: g.idioma_cong || g.idioma || "es" });
    if (e)
        throw new Error(textoError(e));
}
// ---------------------------------------------------------------- 1.0.96 administración de Atril (creador y quien él autorice)
let adminApp = null;
/** ¿Soy administrador de Atril? (se pregunta una vez por sesión) */
export async function soyAdminApp() {
    if (!conf || !conf.cuenta)
        return false;
    if (adminApp === null) {
        const c = await sesion();
        const { data } = await c.rpc("soy_admin_app");
        adminApp = !!data;
    }
    return adminApp;
}
async function rpcAdmin(nombre, args) {
    const c = await sesion();
    const { data, error: e } = await c.rpc(nombre, args);
    if (e)
        throw new Error(textoError(e));
    return data;
}
/** Todo Atril: {soy_creador, congregaciones: [{id, nombre, creada, actualizado, miembros: [...]}], sueltas, admins} */
export async function adminResumen() {
    const r = await rpcAdmin("admin_resumen");
    for (const x of r.congregaciones || []) {
        x.nombre = "";
        if (x.etiqueta && conf && conf.priv) {
            try {
                const txt = await abrirCon(conf.priv, x.etiqueta);
                if (txt.startsWith("{")) {
                    const o = JSON.parse(txt);
                    x.nombre = o.n || "";
                    x.numero = o.num || "";
                }
                else
                    x.nombre = txt;
            }
            catch { }
        }
        if (conf && x.id === conf.cong && !x.nombre)
            x.nombre = conf.nombre || "";
    }
    return r;
}
export const adminBorrarCongregacion = (cong) => rpcAdmin("admin_borrar_congregacion", { p_cong: cong });
export const adminQuitar = (cong, usuario) => rpcAdmin("admin_quitar", { p_cong: cong, p_usuario: usuario });
export const adminPermisos = (cong, usuario, perfil, admin) => rpcAdmin("admin_permisos", { p_cong: cong, p_usuario: usuario, p_perfil: perfil, p_admin: !!admin });
export const adminBorrarCuenta = (usuario) => rpcAdmin("admin_borrar_cuenta", { p_usuario: usuario });
export const adminAutorizar = (correo, si) => rpcAdmin("admin_autorizar", { p_correo: limpiarCorreo(correo), p_si: !!si });
/** Iniciar sesión. `conocida` (1.0.197): esa cuenta ya había entrado antes en una congregación, así que no es nueva en Atril.
 *  Devuelve {nombre} si entra en su congregación, o {falta: "aceptar", yo} si el responsable
 *  aún no la ha aceptado. */
export async function iniciarSesion({ correo, contrasena }) {
    if (!correo || !contrasena)
        throw new Error("Escribe tu correo y tu contraseña.");
    const c = await cliente();
    await c.auth.signOut({ scope: "local" }).catch(() => { });
    let { data, error: e } = await c.auth.signInWithPassword({ email: limpiarCorreo(correo), password: contrasena });
    if (e && /Email not confirmed/i.test(e.message || "")) {
        await c.auth.resend({ type: "signup", email: limpiarCorreo(correo) }).catch(() => { });
        data = await confirmarCorreo(c, limpiarCorreo(correo), "signup");
        e = null;
    }
    if (e)
        throw new Error(textoError(e));
    sesionId = data.session.user.id;
    llaveCuenta = null;
    const ll = await leerLlavero(contrasena), cerrado = !!llaveCuenta && !ll; // 1.0.196: cerrado con una contraseña olvidada
    if (!llaveCuenta || !ll) {
        const sal = crypto.getRandomValues(new Uint8Array(16));
        llaveCuenta = { sal, key: await claveDeContrasena(contrasena, sal), d: {} };
    }
    const suya = llaveCuenta, aqui = loGuardado(limpiarCorreo(correo));
    suya.correo = limpiarCorreo(correo);
    suya.d = { ...aqui, ...(suya.d || {}) };
    if (cerrado && !aqui.priv)
        suya.d.recuperada = true;
    const nuevas = cerrado || !ll?.priv, conocida = cerrado || !!ll?.cong;
    await prepararBuzon();
    if (nuevas)
        await guardarLlavero();
    const nombre = await entrarConLoQueTengo(correo);
    if (nombre !== null)
        return { nombre, conocida };
    if (llaveCuenta.d.pide) { // 1.0.91 pidió su congregación (antes había que esperar la aprobación): se crea ahora
        const codigo = await crearPedida();
        return { nombre: conf.nombre, codigo };
    }
    return { falta: "aceptar", yo: llaveCuenta.d.yo || "", recuperada: !!llaveCuenta.d.recuperada };
}
/** El nombre de quien ha entrado (el de la congregación, o el de su cuenta si aún espera). */
export const nombreCuenta = () => (conf && conf.yo) || (llaveCuenta && llaveCuenta.d && llaveCuenta.d.yo) || "";
/** ¿Hace falta preguntarle el nombre? (no lo tiene, o solo tiene el principio de su correo) */
export function faltaNombre() {
    const n = nombreCuenta().trim(), pref = (correoCuenta() || "").split("@")[0];
    return !n || (!!pref && n.toLowerCase() === pref.toLowerCase());
}
/** Poner su nombre y apellidos: en la congregación si ya está dentro, y en su llavero. */
export async function ponerNombreCuenta(yo) {
    yo = String(yo || "").trim();
    if (!yo)
        return;
    if (llaveCuenta)
        llaveCuenta.d = { ...(llaveCuenta.d || {}), yo };
    if (conf)
        await cambiarMiNombre(yo);
    else
        await guardarLlavero();
}
/** Mientras espera: ¿ya le ha aceptado el responsable? Devuelve el nombre de la congregación o null. */
export async function comprobarAceptado() {
    if (!llaveCuenta)
        throw new Error("Tu sesión se ha cerrado. Vuelve a entrar con tu correo y contraseña.");
    return entrarConLoQueTengo(llaveCuenta.correo);
}
/** Si tiene el código de su congregación: entrar con él sin esperar (se guarda en el llavero para la próxima vez). */
export async function entrarConCodigo({ correo, codigo, yo, modo = "suyos" }) {
    const nombre = await unirse({ codigo, yo: yo || (llaveCuenta && llaveCuenta.d && llaveCuenta.d.yo) || "", modo });
    conf.cuenta = limpiarCorreo(correo || (llaveCuenta && llaveCuenta.correo));
    conf.priv = llaveCuenta && llaveCuenta.d && llaveCuenta.d.priv;
    guardarConf();
    await guardarLlavero();
    if (conf.admin)
        entregarPendientes().catch(() => { });
    return nombre;
}
/** Para quien ya estaba dentro sin cuenta: crear su cuenta con este mismo dispositivo (conserva todo: permisos y datos). */
export async function pasarACuenta({ correo, contrasena }) {
    comprobarCuenta(correo, contrasena);
    if (!conf)
        throw new Error("Primero entra en el espacio de tu congregación.");
    const c = await sesion();
    let r = await c.auth.updateUser({ email: limpiarCorreo(correo) });
    if (r.error)
        throw new Error(textoError(r.error));
    if (limpiarCorreo(r.data.user && r.data.user.email) !== limpiarCorreo(correo))
        await confirmarCorreo(c, limpiarCorreo(correo), "email_change");
    r = await c.auth.updateUser({ password: contrasena });
    if (r.error)
        throw new Error(textoError(r.error));
    conf.cuenta = limpiarCorreo(correo);
    guardarConf();
    const sal = crypto.getRandomValues(new Uint8Array(16));
    llaveCuenta = { sal, key: await claveDeContrasena(contrasena, sal), correo: conf.cuenta, d: { acepta: FECHA_TEXTOS } };
    await prepararBuzon();
    await guardarLlavero();
    if (conf.admin)
        entregarPendientes().catch(() => { });
}
/** Cerrar sesión en este dispositivo: sigues en tu congregación (entras otra vez con tu correo y contraseña).
 *  Lo de la congregación se quita de este dispositivo si borrarDatos. */
/** 1.0.94 Eliminar mi cuenta: se borra en línea (y las congregaciones donde solo estaba yo) y todo lo de este dispositivo. */
export async function eliminarCuenta() {
    const c = await sesion();
    const { error: e } = await c.rpc("borrar_mi_cuenta");
    if (e)
        throw new Error(textoError(e));
    try {
        await c.auth.signOut({ scope: "local" });
    }
    catch { }
    llaveCuenta = null;
    localStorage.removeItem(K_VOLVER);
    salirLocal();
    localStorage.removeItem("asig.acceso");
    await vaciarDispositivo({ desactivarAvisos: true });
}
export async function cerrarSesion({ borrarDatos = false } = {}) {
    if (borrarDatos)
        await import("./nube-horas.js").then((M) => M.sincronizarHoras()).catch(() => { }); // que lo último de «Mis horas» esté en su cuenta
    try {
        const c = await cliente();
        await c.auth.signOut({ scope: "local" });
    }
    catch { }
    llaveCuenta = null;
    localStorage.removeItem(K_VOLVER);
    salirLocal();
    localStorage.removeItem("asig.acceso");
    if (borrarDatos)
        await vaciarDispositivo({ desactivarAvisos: true });
}
// ---------------------------------------------------------------- aceptar por correo (solo el responsable)
let invitados = []; // [{correo, perfil, creada, usuario?}] aceptados que aún no han entrado
export const listaInvitados = () => invitados;
let entregando = null, ultimaEntrega = 0;
/** Manda el código (cerrado) a los aceptados que ya tienen cuenta y a los que lo tienen antiguo. */
export function entregarPendientes() {
    if (!conf || !conf.admin || codigoViejo || S.enEjemplo())
        return Promise.resolve();
    if (entregando)
        return entregando;
    entregando = (async () => {
        const c = await sesion();
        const { data, error: e } = await c.rpc("por_entregar", { p_cong: conf.cong });
        if (e)
            throw new Error(textoError(e));
        const lista = [...(data.miembros || []), ...(data.invitados || []).filter((x) => x.usuario && x.clave)];
        for (const x of lista) {
            const { error: e2 } = await c.rpc("entregar", { p_cong: conf.cong, p_usuario: x.usuario,
                p_datos: await cerrarPara(x.clave, conf.codigo), p_nombre: await cifrar(x.correo ? x.correo.split("@")[0] : "") });
            if (e2)
                S.registrarError(e2, "entregar");
        }
        invitados = (data.invitados || []).filter((x) => !(x.usuario && x.clave));
        ultimaEntrega = Date.now();
        if (lista.length)
            await cargarMiembros().catch(() => { });
        avisar();
    })().finally(() => { entregando = null; });
    return entregando;
}
/** Aceptar a alguien por su correo. Devuelve true si ya ha entrado (tenía cuenta) o false si entrará al crearla. */
export async function aceptarPorCorreo(correo, perfil) {
    if (!correoValido(correo))
        throw new Error("Ese correo no está bien escrito.");
    const c = await sesion();
    const { error: e } = await c.rpc("invitar", { p_cong: conf.cong, p_correo: limpiarCorreo(correo), p_perfil: perfil });
    if (e)
        throw new Error(textoError(e));
    await entregarPendientes();
    return !invitados.some((x) => x.correo === limpiarCorreo(correo));
}
export async function quitarInvitado(correo) {
    const c = await sesion();
    const { error: e } = await c.rpc("quitar_invitacion", { p_cong: conf.cong, p_correo: correo });
    if (e)
        throw new Error(textoError(e));
    invitados = invitados.filter((x) => x.correo !== correo);
    avisar();
}
/** El responsable cambió el código: si ya me ha mandado el nuevo, seguir sin escribir nada. */
async function codigoNuevoMandado(ver) {
    if (!conf || !conf.priv)
        return false;
    const x = (await misEntregas(conf.priv)).find((y) => y.cong === conf.cong && y.ver === ver);
    if (!x)
        return false;
    await ponerCodigoNuevo(x.codigo);
    return true;
}
// ---------------------------------------------------------------- crear, unirse, salir
function miPerfilTexto() {
    const l = Array.isArray(S.datos.cfg.perfiles) ? S.datos.cfg.perfiles : [];
    if (l.length && l.length < TAREAS.length)
        return l.join("+");
    const p = S.datos.cfg.perfil;
    return p && p !== "varios" ? p : "todo";
}
/** Crea el espacio de una congregación con los datos de este dispositivo. Devuelve el código de invitación. */
export async function crear({ congregacion, yo, acceso = "", numero = "" }) {
    const codigo = nuevoCodigo();
    const key = await claveDe(codigo);
    const c = await sesion();
    // 1.0.96: quien crea la congregación es responsable y lo hace todo (antes se llevaba los permisos que tenía en otra)
    S.datos.cfg.perfil = "todo";
    S.datos.cfg.perfiles = [...TAREAS];
    S.guardar("cfg");
    const { data: cong, error: e } = await c.rpc("crear_congregacion", { p_hash: await huella(codigo), p_nombre: await cifrar(congregacion, key),
        p_yo: await cifrar(yo, key), p_perfil: "todo", p_acceso: acceso });
    if (e)
        throw new Error(textoError(e));
    conf = { cong, codigo, yo, nombre: congregacion, perfil: "todo", admin: true, clave_ver: 1 };
    // 1.0.96: el nombre (1.0.97: y el número), cerrado para el creador de Atril (para la administración de Atril)
    ponerEtiqueta(c, cong, congregacion, limpiarNumero(numero));
    guardarConf();
    cifra = key;
    base = {};
    servidorVer = 1;
    guardarBase();
    await subir();
    await traer(true);
    await escuchar();
    await separarDatos();
    return codigo;
}
/** Se une con un código. modo: "suyos" (usar los de la congregación, se guarda copia de los míos) o "juntar". */
export async function unirse({ codigo, yo, modo = "suyos" }) {
    if (!codigoValido(codigo))
        throw new Error("El código tiene 20 letras y números (con guiones o sin ellos).");
    const key = await claveDe(codigo);
    const c = await sesion();
    const { data: cong, error: e } = await c.rpc("unirse", { p_hash: await huella(codigo), p_yo: await cifrar(yo, key), p_perfil: miPerfilTexto() });
    if (e)
        throw new Error(textoError(e));
    const { data: cg } = await c.from("congregaciones").select("nombre,clave_ver").eq("id", cong).single();
    const nombre = cg ? await descifrar(cg.nombre, key).catch(() => "") : "";
    try {
        localStorage.setItem("asig.antes_de_unirse", JSON.stringify(S.copia()));
    }
    catch { }
    if (modo === "suyos") {
        // lo de este dispositivo se cambia por lo de la congregación
        S.datos.hermanos = { lista: [], correcciones: {}, dudosos: [] };
        S.datos.programas = {};
        S.datos.servicios = {};
        S.datos.historial = [];
        S.datos.territorios = { lista: [], registros: [], mapas: {}, etiquetas: [] };
        S.datos.horas = { tipos: {}, meses: {} };
    }
    conf = { cong, codigo: limpiarCodigo(codigo).match(/.{4}/g).join("-"), yo, nombre, perfil: "pendiente", admin: false, clave_ver: (cg && cg.clave_ver) || 1 };
    if (modo === "suyos")
        conf.suyos = true; // hasta que me acepten: entonces manda lo de la congregación
    codigoViejo = false;
    guardarConf();
    cifra = key;
    base = {};
    desde = null;
    guardarBase();
    preferir = modo === "suyos" ? "remoto" : null;
    try {
        await traer(true);
    }
    finally {
        preferir = null;
    }
    for (const k of ["hermanos", "programas", "servicios", "historial", "cfg", "horas"])
        S.guardarRemoto(k);
    if (modo === "suyos")
        S.olvidarDeshacer(); // «Deshacer» no puede traer (ni subir) lo de la congregación de antes
    await escuchar();
    await subir();
    if (nombre && !S.datos.cfg.congregacion) {
        S.datos.cfg.congregacion = nombre;
        S.guardar("cfg");
    }
    return nombre;
}
/** Solo el responsable: cambia el código de invitación. Todo se vuelve a cifrar con el nuevo y el antiguo deja de valer.
 *  quitarATodos: además saca a todos los demás (tendrán que pedir entrar otra vez con el código nuevo). Devuelve el código nuevo. */
export async function cambiarCodigo({ quitarATodos = false } = {}) {
    if (!conf || !conf.admin)
        throw new Error("Eso solo lo puede hacer el responsable.");
    const c = await sesion();
    await sincronizarMapas().catch(() => { }); // que los mapas estén aquí: luego se vuelven a subir con el código nuevo
    for (let intento = 0; intento < 3; intento++) {
        await traer(true);
        await subir();
        const nuevo = nuevoCodigo(), key = await claveDe(nuevo);
        const { data: filas, error: e1 } = await c.from("docs").select("clave,version,datos").eq("cong", conf.cong);
        if (e1)
            throw new Error(textoError(e1));
        if (separado())
            filas.push(...(await leerTrozos(c, null)));
        const docs = [];
        for (const f of filas)
            docs.push({ clave: f.clave, version: f.version, datos: await cifrar(await descifrar(f.datos), key) });
        const { data: ms, error: e2 } = await c.from("miembros").select("usuario,nombre").eq("cong", conf.cong);
        if (e2)
            throw new Error(textoError(e2));
        const mie = [];
        for (const m of ms)
            mie.push({ usuario: m.usuario, nombre: await cifrar(await descifrar(m.nombre).catch(() => ""), key) });
        const { data: v, error: e3 } = await c.rpc("cambiar_codigo", { p_cong: conf.cong, p_hash: await huella(nuevo), p_nombre: await cifrar(conf.nombre || "", key),
            p_miembros: mie, p_docs: docs, p_quitar: !!quitarATodos });
        if (e3 && /cambiado entre medias/.test(e3.message || "") && intento < 2)
            continue; // alguien guardó justo ahora: otra vez
        if (e3)
            throw new Error(textoError(e3));
        conf.codigo = nuevo;
        conf.clave_ver = v;
        guardarConf();
        cifra = key;
        codigoViejo = false;
        guardarLlavero().catch(() => { });
        localStorage.removeItem("asig.nube.mapas");
        localStorage.removeItem("asig.nube.mapas.pend");
        localStorage.removeItem("asig.nube.mapas.lig");
        await cargarMiembros().catch(() => { });
        avisar();
        sincronizarMapas();
        entregarPendientes().catch((e) => S.registrarError(e, "entregar"));
        return nuevo;
    }
}
/** El responsable cambió el código: con el nuevo, este dispositivo sigue como estaba (no se pierde nada). */
export async function ponerCodigoNuevo(codigo) {
    if (!codigoValido(codigo))
        throw new Error("El código tiene 20 letras y números (con guiones o sin ellos).");
    const c = await sesion();
    const { data: cg, error: e } = await c.from("congregaciones").select("codigo_hash,clave_ver").eq("id", conf.cong).maybeSingle();
    if (e)
        throw new Error(textoError(e));
    if (!cg) {
        await cargarMiembros();
        throw new Error("Ya no estás en este espacio.");
    }
    if (cg.codigo_hash !== (await huella(codigo)))
        throw new Error("Ese no es el código nuevo de tu congregación.");
    conf.codigo = limpiarCodigo(codigo).match(/.{4}/g).join("-");
    conf.clave_ver = cg.clave_ver;
    guardarConf();
    cifra = await claveDe(conf.codigo);
    guardarLlavero().catch(() => { });
    codigoViejo = false;
    localStorage.removeItem("asig.nube.mapas");
    localStorage.removeItem("asig.nube.mapas.pend");
    localStorage.removeItem("asig.nube.mapas.lig");
    desde = null;
    await traer(true);
    await subir();
    window.dispatchEvent(new CustomEvent("nube-codigo"));
}
function salirLocal() {
    if (canal && sb)
        sb.removeChannel(canal);
    canal = null;
    conf = null;
    cifra = null;
    base = {};
    desde = null;
    miembros = [];
    codigoViejo = false;
    servidorVer = 1;
    invitados = [];
    adminApp = null;
    guardarConf();
    localStorage.removeItem(K_BASE);
    localStorage.removeItem("asig.nube.horas");
    localStorage.removeItem("asig.nube.mishoras");
    localStorage.removeItem("asig.nube.mapas");
    localStorage.removeItem("asig.nube.mapas.pend");
    localStorage.removeItem("asig.nube.mapas.lig");
    clearInterval(tSondeo);
    ponerEstado("apagado");
}
/** Sale del espacio: los datos se quedan en este dispositivo. */
export async function salir() {
    const cuenta = conf && conf.cuenta;
    try {
        const c = await sesion();
        await c.from("miembros").delete().eq("cong", conf.cong).eq("usuario", sesionId);
        if (cuenta) {
            await c.rpc("guardar_llavero", { p_datos: "" });
            await c.auth.signOut();
        }
    }
    catch { }
    llaveCuenta = null;
    localStorage.removeItem(K_VOLVER);
    salirLocal();
    if (cuenta)
        localStorage.removeItem("asig.acceso");
}
/** Solo el responsable: borra el espacio y todo lo que hay en línea (cada dispositivo conserva su copia). */
export async function borrarEspacio() {
    const c = await sesion();
    const { error: e } = await c.from("congregaciones").delete().eq("id", conf.cong);
    if (e)
        throw new Error(textoError(e));
    salirLocal();
}
export async function quitarMiembro(usuario) {
    const c = await sesion();
    const { error: e } = await c.from("miembros").delete().eq("cong", conf.cong).eq("usuario", usuario);
    if (e)
        throw new Error(textoError(e));
    await cargarMiembros();
    avisar();
}
/** Solo el responsable: qué puede hacer alguien («pendiente», «todo», «reunion+servicios»…) y si es responsable. */
export async function ponerPermisos(usuario, perfil, admin) {
    const c = await sesion();
    const { error: e } = await c.rpc("poner_permisos", { p_cong: conf.cong, p_usuario: usuario, p_perfil: perfil, p_admin: !!admin });
    if (e)
        throw new Error(textoError(e));
    await cargarMiembros();
    avisar();
}
export async function hacerResponsable(usuario, si) {
    const c = await sesion();
    const { error: e } = await c.rpc("hacer_admin", { p_cong: conf.cong, p_usuario: usuario, p_si: si });
    if (e)
        throw new Error(textoError(e));
    await cargarMiembros();
    avisar();
}
export async function cambiarMiNombre(yo) {
    const c = await sesion();
    await c.from("miembros").update({ nombre: await cifrar(yo) }).eq("cong", conf.cong).eq("usuario", sesionId);
    conf.yo = yo;
    guardarConf();
    guardarLlavero().catch(() => { });
    await cargarMiembros();
    avisar();
}
/** El responsable cambia lo suyo (los demás no pueden: lo decide el responsable). */
export async function cambiarMiPerfil(perfil) {
    if (!conf || !conf.admin)
        return;
    await sesion();
    await ponerPermisos(sesionId, perfil, true);
}
export async function ahora() { await sondeo(); }
// ---------------------------------------------------------------- los mapas de los territorios (imágenes, aparte)
// Se suben cifrados a su propia tabla y se bajan solo los que faltan o cambió otro. Solo para quien lleva los territorios.
const K_MAPAS = "asig.nube.mapas"; // {id: actualizado} de lo que ya está igual aquí y en línea
const K_MAPAS_PEND = "asig.nube.mapas.pend"; // nombres por subir (si no había conexión)
const leerJ = (k, def) => { try {
    return JSON.parse(localStorage.getItem(k) || "null") || def;
}
catch {
    return def;
} };
const idMapa = async (nombre) => huella("mapa:" + conf.cong + ":" + nombre);
async function cifrarBytes(u8, key = cifra) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, u8));
    const todo = new Uint8Array(12 + ct.length);
    todo.set(iv);
    todo.set(ct, 12);
    return "b1:" + b64(todo);
}
async function descifrarBytes(txt, key = cifra) {
    const todo = deB64(txt.slice(3));
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: todo.subarray(0, 12) }, key, todo.subarray(12)));
}
// 1.0.95: lo que más ocupaba en la base de datos eran los mapas. Ahora todos se suben ligeros (WebP o JPEG, como mucho
// LADO_MAPA px por el lado largo y por debajo de MAX_MAPA). Aquí se queda el original; los demás reciben el ligero.
const LADO_MAPA = 2000, MAX_MAPA = 700_000, MAPA_V = 2;
async function lienzoA(img, lado, tipo, calidad) {
    const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, tipo, calidad));
}
/** La imagen lista para subir: más pequeña y comprimida (el recorte no cambia: va en fracciones). */
export async function aligerar(blob) {
    if (!blob)
        return blob;
    try {
        const img = await Mapas.imagen(blob);
        let lado = LADO_MAPA, calidad = 0.8, b = null;
        for (let i = 0; i < 5; i++) {
            b = await lienzoA(img, lado, "image/webp", calidad);
            if (!b || b.type !== "image/webp")
                b = await lienzoA(img, lado, "image/jpeg", calidad + 0.02); // Safari antiguo: sin WebP
            if (!b || b.size <= MAX_MAPA)
                break;
            lado = Math.round(lado * 0.8);
            calidad = Math.max(0.6, calidad - 0.05);
        }
        return b && b.size < blob.size ? b : blob;
    }
    catch {
        return blob;
    }
}
async function subirMapa(nombre) {
    const blob = await aligerar(await Mapas.leer(nombre));
    if (!blob)
        return;
    const c = await sesion();
    const id = await idMapa(nombre);
    const { data: cu, error: e } = await c.rpc("guardar_mapa", { p_cong: conf.cong, p_id: id,
        p_meta: await cifrar({ n: nombre, t: blob.type || "image/png", v: MAPA_V }), p_datos: await cifrarBytes(new Uint8Array(await blob.arrayBuffer())) });
    if (e)
        throw e;
    const hechos = leerJ(K_MAPAS, {});
    hechos[id] = cu;
    localStorage.setItem(K_MAPAS, JSON.stringify(hechos));
    const lig = leerJ(K_MAPAS_LIG, {});
    lig[id] = cu;
    localStorage.setItem(K_MAPAS_LIG, JSON.stringify(lig));
}
const K_MAPAS_LIG = "asig.nube.mapas.lig"; // {id: actualizado} de los que ya sé que están ligeros en línea
/** ¿Está ya ligero en línea? (solo mira su «meta», que es pequeña; lo recuerda para no volver a mirarlo) */
async function yaLigero(id, f, lig) {
    if (lig[id] === f.actualizado)
        return true;
    try {
        if ((await descifrar(f.meta)).v >= MAPA_V) {
            lig[id] = f.actualizado;
            return true;
        }
    }
    catch { /* meta que no se entiende: se vuelve a subir */ }
    return false;
}
const DIAS_HUERFANO = 3;
let mapasEnMarcha = null;
/** Sube los mapas pendientes y baja los que faltan aquí o que otro cambió. */
export function sincronizarMapas() {
    if (!conf || !cifra || S.enEjemplo() || !llevoTerritorios() || esperando() || codigoViejo)
        return Promise.resolve();
    if (mapasEnMarcha)
        return mapasEnMarcha;
    mapasEnMarcha = (async () => {
        try {
            const c = await sesion();
            // 1. lo que no se pudo subir
            const pend = leerJ(K_MAPAS_PEND, []);
            for (const n of [...pend]) {
                await subirMapa(n);
                pend.splice(pend.indexOf(n), 1);
                localStorage.setItem(K_MAPAS_PEND, JSON.stringify(pend));
            }
            // 2. qué hay en línea (sin las imágenes)
            const { data, error: e } = await c.from("mapas").select("id,actualizado,meta").eq("cong", conf.cong);
            if (e)
                throw e;
            const remoto = new Map(data.map((f) => [f.id, f.actualizado]));
            const filas = new Map(data.map((f) => [f.id, f]));
            const hechos = leerJ(K_MAPAS, {}), lig = leerJ(K_MAPAS_LIG, {});
            const aqui = new Set(await Mapas.nombres().catch(() => []));
            const usados = Object.keys((S.datos.territorios || {}).mapas || {});
            /** @type {Array<["subir" | "bajar", string, string]>} */
            const tareas = [];
            const ids = new Set();
            for (const nombre of new Set([...usados, ...aqui])) {
                const id = await idMapa(nombre), cu = remoto.get(id);
                if (usados.includes(nombre))
                    ids.add(id);
                // 1.0.95: si en línea está el pesado de antes y yo tengo la imagen, lo cambio por el ligero
                if (cu && aqui.has(nombre) && usados.includes(nombre) && !(await yaLigero(id, filas.get(id), lig)))
                    tareas.push(["subir", nombre, id]);
                else if (cu && aqui.has(nombre) && !hechos[id])
                    hechos[id] = cu; // ya lo tenía de antes: no hace falta subirlo ni bajarlo
                else if (cu && hechos[id] !== cu)
                    tareas.push(["bajar", nombre, id]);
                else if (!cu && aqui.has(nombre) && usados.includes(nombre))
                    tareas.push(["subir", nombre, id]);
            }
            localStorage.setItem(K_MAPAS, JSON.stringify(hechos));
            localStorage.setItem(K_MAPAS_LIG, JSON.stringify(lig));
            // 1.0.95: las imágenes que ya no usa ningún territorio (quitadas en «Mapas») se borran de En línea. Solo si acabo de
            // ponerme al día (así sé qué imágenes usa la congregación) y si llevan días sin tocarse (por si alguien la está añadiendo).
            if (estado === "al-dia" && Date.now() - ultimaVez < 60000) {
                const viejo = new Date(Date.now() - DIAS_HUERFANO * 864e5).toISOString();
                for (const f of data)
                    if (!ids.has(f.id) && f.actualizado < viejo) {
                        const { error: e3 } = await c.from("mapas").delete().eq("cong", conf.cong).eq("id", f.id);
                        if (!e3) {
                            delete hechos[f.id];
                            delete lig[f.id];
                        }
                    }
                localStorage.setItem(K_MAPAS, JSON.stringify(hechos));
                localStorage.setItem(K_MAPAS_LIG, JSON.stringify(lig));
            }
            let bajados = 0, hechas = 0;
            if (tareas.length) {
                progresoMapas = { hechos: 0, total: tareas.length };
                avisar();
            }
            const una = async ([que, nombre, id]) => {
                if (que === "subir")
                    await subirMapa(nombre);
                else {
                    const { data: f, error: e2 } = await c.from("mapas").select("meta,datos,actualizado").eq("cong", conf.cong).eq("id", id).single();
                    if (e2)
                        throw e2;
                    const meta = await descifrar(f.meta);
                    await Mapas.guardarLocal(nombre, new Blob([await descifrarBytes(f.datos)], { type: meta.t || "image/png" }));
                    const h = leerJ(K_MAPAS, {});
                    h[id] = f.actualizado;
                    localStorage.setItem(K_MAPAS, JSON.stringify(h));
                    bajados++;
                }
                progresoMapas = { hechos: ++hechas, total: tareas.length };
                avisar();
            };
            // de 3 en 3
            const cola = [...tareas];
            await Promise.all([0, 1, 2].map(async () => { while (cola.length)
                await una(cola.shift()); }));
            if (bajados) {
                avisar({ mapas: bajados });
                window.dispatchEvent(new CustomEvent("nube-cambio", { detail: { cambios: [{ clave: "mapas" }], deOtros: [] } }));
            }
        }
        catch (e) {
            S.registrarError(e, "nube mapas");
        }
        finally {
            if (progresoMapas) {
                progresoMapas = null;
                avisar();
            }
        }
    })();
    return mapasEnMarcha.finally(() => { mapasEnMarcha = null; });
}
window.addEventListener("mapa-guardado", (e) => {
    if (!conf || !llevoTerritorios() || esperando())
        return;
    const nombre = e.detail.nombre;
    subirMapa(nombre).catch(() => {
        const pend = leerJ(K_MAPAS_PEND, []);
        if (!pend.includes(nombre)) {
            pend.push(nombre);
            localStorage.setItem(K_MAPAS_PEND, JSON.stringify(pend));
        }
    });
});
// cada vez que se guarda algo aquí, se sube (si este dispositivo está en un espacio)
window.addEventListener("datos-guardados", () => pedirSubida());

import { casillasCuenta } from "../aplicacion/textos-legales.js";
// Pantalla «En línea»: crear el espacio de la congregación, unirse con un código, invitar y ver quién está.
import * as S from "./store.js";
import * as N from "./nube.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, confirmar, mensaje, toast, cargando } from "../comun/ui.js";
import { TEXTO_HERMANOS } from "../hermanos/permisos-hermanos.js";
import { ir, refrescar, textoTareas, PERFILES, botonVolver } from "../app.js";
const ENLACE = new URL(".", location.href).href;
export function textoEstado(e = N.info().estado) {
    const m = N.info().mapas;
    if (m && e === "al-dia")
        return t("Pasando los mapas ({a} de {b})…", { a: m.hechos, b: m.total });
    return { apagado: t("Solo en este dispositivo"), conectando: t("Conectando…"), sincronizando: t("Sincronizando…"), subiendo: t("Guardando en línea…"),
        "al-dia": t("En línea · al día"), "sin-conexion": t("Sin conexión: se guardará al volver"),
        "codigo-cambiado": t("El responsable ha cambiado el código") }[e] || e;
}
const hace = (ms) => {
    if (!ms)
        return "";
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60)
        return t("ahora mismo");
    if (s < 3600)
        return t("hace {n} min", { n: Math.round(s / 60) });
    if (s < 86400)
        return t("hace {n} h", { n: Math.round(s / 3600) });
    return t("hace {n} días", { n: Math.round(s / 86400) });
};
const hayDatos = () => S.datos.hermanos.lista.length || Object.keys(S.datos.programas).length || Object.keys(S.datos.servicios).length;
export function paginaEnLinea(cont) {
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("En línea"))}</h1>
    <span class="suave peq">${esc(t("Trabajar entre varios con los mismos datos"))}</span></div></div>`));
    $(".barra", cont).prepend(botonVolver());
    if (!N.activo())
        return sinEspacio(cont);
    conEspacio(cont);
}
function sinEspacio(cont) {
    cont.appendChild(el(`<div class="carta pad enlinea-intro"><p style="margin:0">${esc(t("Quien prepara la reunión, quien hace las hojitas y quien hace los servicios trabajan con los mismos datos. Cuando uno cambia algo, a los demás les aparece solo: no hace falta mandarse PDFs."))}</p>
    <p class="suave peq" style="margin:8px 0 0">${esc(t("Los datos van cifrados desde este dispositivo: solo los puede leer quien tenga el código de invitación. Cada congregación tiene su propio espacio."))}</p></div>`));
    const crear = el(`<div class="carta pad enlinea-op"><h2>${ico("estrella")} ${esc(t("Crear el espacio de mi congregación"))}</h2>
    <p class="suave peq">${esc(t("Para el primero. Se suben los datos que ya tienes aquí y te doy un código para invitar a los demás."))}</p>
    <label>${esc(t("Congregación"))}<input data-c="cong" autocomplete="off"></label>
    <label>${esc(t("Tu nombre"))}<input data-c="yo" autocomplete="name" placeholder="${esc(t("Para que los demás sepan quién cambia qué"))}"></label>
    <button class="btn acento" data-a="crear">${esc(t("Crear"))}</button></div>`);
    /** @type {ControlFormulario} */ $("[data-c=cong]", crear).value = S.datos.cfg.congregacion || "";
    $("[data-a=crear]", crear).onclick = async (ev) => {
        const cong = /** @type {ControlFormulario} */ $("[data-c=cong]", crear).value.trim(), yo = /** @type {ControlFormulario} */ $("[data-c=yo]", crear).value.trim();
        if (!cong || !yo) {
            toast(t("Escribe la congregación y tu nombre."));
            return;
        }
        await ocupado(ev.currentTarget, async () => {
            const codigo = await N.crear({ congregacion: cong, yo });
            if (!S.datos.cfg.congregacion) {
                S.datos.cfg.congregacion = cong;
                S.guardar("cfg");
            }
            refrescar();
            verCodigo(codigo, true);
        });
    };
    cont.appendChild(crear);
    const unir = el(`<div class="carta pad enlinea-op"><h2>${ico("hermanos")} ${esc(t("Unirme con un código"))}</h2>
    <p class="suave peq">${esc(t("Si otro ya creó el espacio de tu congregación, pídele el código."))}</p>
    <label>${esc(t("Código de invitación"))}<input data-c="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" style="font-family:ui-monospace,monospace;letter-spacing:.04em"></label>
    <label>${esc(t("Tu nombre"))}<input data-c="yo" autocomplete="name"></label>
    <div class="enlinea-modo ${hayDatos() ? "" : "oculto"}">
      <label class="check"><input type="radio" name="modo" value="suyos" checked> <span><b>${esc(t("Usar los datos de la congregación"))}</b><br><span class="suave peq">${esc(t("Recomendado. Lo que tienes aquí se guarda aparte por si acaso."))}</span></span></label>
      <label class="check"><input type="radio" name="modo" value="juntar"> <span><b>${esc(t("Juntarlos con lo que tengo aquí"))}</b><br><span class="suave peq">${esc(t("Lo tuyo se añade a lo de la congregación."))}</span></span></label>
    </div>
    <button class="btn acento" data-a="unir">${esc(t("Unirme"))}</button></div>`);
    $("[data-a=unir]", unir).onclick = async (ev) => {
        const codigo = /** @type {ControlFormulario} */ $("[data-c=codigo]", unir).value, yo = /** @type {ControlFormulario} */ $("[data-c=yo]", unir).value.trim();
        if (!N.codigoValido(codigo)) {
            toast(t("El código tiene 20 letras y números (con guiones o sin ellos)."));
            return;
        }
        if (!yo) {
            toast(t("Escribe tu nombre."));
            return;
        }
        const modo = /** @type {ControlFormulario} */ (unir.querySelector("input[name=modo]:checked") || {}).value || "suyos";
        await ocupado(ev.currentTarget, async () => {
            const nombre = await N.unirse({ codigo, yo, modo });
            toast(t("Ya estás en el espacio de {c}.", { c: nombre || t("tu congregación") }));
            ir("inicio");
        });
    };
    cont.appendChild(unir);
}
function conEspacio(cont) {
    const i = N.info();
    if (N.codigoCambiado())
        cont.appendChild(cajaCodigoNuevo());
    const est = el(`<div class="carta pad enlinea-estado"><div class="fila-estado"><span class="punto ${i.estado}"></span>
    <div style="flex:1"><b>${esc(i.conf.nombre || t("Tu congregación"))}</b><div class="suave peq est-txt"></div></div>
    <button class="btn" data-a="ya">${ico("nube")}<span>${esc(t("Sincronizar"))}</span></button></div></div>`);
    const pintaEst = () => {
        const x = N.info();
        $(".punto", est).className = "punto " + x.estado;
        $(".est-txt", est).textContent = textoEstado(x.estado) + (x.ultimaVez ? " · " + hace(x.ultimaVez) : "") + (x.error ? " · " + t(x.error) : "");
    };
    pintaEst();
    $("[data-a=ya]", est).onclick = async (ev) => ocupado(ev.currentTarget, async () => { await N.ahora(); refrescar(); });
    cont.appendChild(est);
    // 1.0.97 congregaciones de antes: el responsable pone su número (así nadie la crea otra vez)
    if (N.soyResponsable())
        N.tieneNumero().then((si) => {
            if (si !== false)
                return;
            const cn = el(`<div class="carta pad cong-numero"><h2>${esc(t("Número de tu congregación"))}</h2>
      <p class="suave peq" style="margin:0">${esc(t("Escríbelo una vez: así nadie podrá crear tu congregación otra vez en Atril."))}</p>
      <form><input data-c="num" inputmode="numeric" autocomplete="off" placeholder="${esc(t("Número de la congregación"))}">
      <button class="btn acento" type="submit">${esc(t("Guardar"))}</button></form></div>`);
            $("form", cn).onsubmit = (e) => {
                e.preventDefault();
                ocupado($("button", cn), async () => { await N.ponerNumero(/** @type {ControlFormulario} */ $("[data-c=num]", cn).value); toast(t("Número guardado.")); cn.remove(); });
            };
            est.after(cn);
        }).catch(() => { });
    let pintaAcep = () => { };
    if (N.soyResponsable()) {
        const acep = cajaAceptar();
        pintaAcep = acep.pintar;
        cont.appendChild(acep.c);
    }
    const inv = el(`<div class="carta pad"><h2>${esc(t("Invitar"))}</h2>
    <p class="suave peq">${esc(t("Pasa este código a quien vaya a preparar la reunión, las hojitas o los servicios. Al entrar, quedará esperando hasta que el responsable le dé permiso y elija qué puede hacer."))}</p>
    <div class="codigo-caja"><code class="cod">••••-••••-••••-••••-••••</code></div>
    <div class="botones"><button class="btn" data-a="ver">${esc(t("Mostrar"))}</button>
    <button class="btn" data-a="copiar">${ico("copia")}<span>${esc(t("Copiar"))}</span></button>
    <button class="btn acento" data-a="mandar">${ico("compartir")}<span>${esc(t("Mandar invitación"))}</span></button></div></div>`);
    $("[data-a=ver]", inv).onclick = (e) => { const c = $(".cod", inv); const v = c.textContent.includes("•"); c.textContent = v ? i.conf.codigo : "••••-••••-••••-••••-••••"; /** @type {HTMLElement} */ /** @type {HTMLElement} */ e.currentTarget.textContent = v ? t("Ocultar") : t("Mostrar"); };
    $("[data-a=copiar]", inv).onclick = async () => { await navigator.clipboard.writeText(i.conf.codigo).catch(() => { }); toast(t("Código copiado.")); };
    $("[data-a=mandar]", inv).onclick = () => mandarInvitacion(i.conf.codigo);
    cont.appendChild(inv);
    if (N.soyResponsable()) {
        const bc = el(`<button class="btn peligro" data-a="cambiar">${ico("candado")}<span>${esc(t("Cambiar el código"))}</span></button>`);
        bc.onclick = () => cambiarCodigo();
        $(".botones", inv).appendChild(bc);
    }
    const mie = el(`<div class="carta pad"><h2>${esc(t("Quién está"))}</h2><div class="miembros"></div></div>`);
    const pintaMie = () => {
        const x = N.info(), caja = $(".miembros", mie);
        const soyAdmin = x.miembros.some((m) => m.usuario === x.yoId && m.admin);
        caja.innerHTML = "";
        if (N.esperando()) {
            caja.appendChild(el(`<p class="suave">${esc(t("Estás esperando a que el responsable te dé permiso. Cuando te lo dé, te aparecerá lo que te toca hacer."))}</p>`));
            return;
        }
        if (!x.miembros.length) {
            caja.appendChild(el(`<p class="suave peq">${esc(t("Cargando…"))}</p>`));
            return;
        }
        const espera = x.miembros.filter((m) => !m.admin && m.perfil === "pendiente");
        if (espera.length && soyAdmin) {
            const bloque = el(`<div class="miembros-espera"><h3>${esc(t("Esperando permiso"))}</h3>
        <p class="suave peq" style="margin:0 0 6px">${esc(t("Han entrado con el código. Hasta que les des permiso no ven ni cambian nada."))}</p></div>`);
            for (const m of espera) {
                const f = el(`<div class="miembro"><div style="flex:1;min-width:0"><b>${esc(m.nombre || "?")}</b>
          <div class="suave peq">${esc(t("pidió entrar"))} ${esc(hace(new Date(m.visto).getTime()))}</div>
          ${m.pide ? `<div class="peq m-pide">${esc(t("Pide: {x}", { x: textoTareas(m.pide) }))}</div>` : ""}</div>
          <div class="botones"><button class="btn peq acento" data-a="dar">${esc(t("Dar permiso"))}</button>
          <button class="btn peq peligro" data-a="quitar">${esc(t("Rechazar"))}</button></div></div>`);
                $("[data-a=dar]", f).onclick = () => editarPermisos(m);
                $("[data-a=quitar]", f).onclick = () => quitar(m, true);
                bloque.appendChild(f);
            }
            caja.appendChild(bloque);
        }
        // 1.0.171: quien ya está dentro y pide hacer otra cosa
        const piden = soyAdmin ? x.miembros.filter((m) => !m.admin && m.perfil !== "pendiente" && m.pide) : [];
        if (piden.length) {
            const bloque = el(`<div class="miembros-espera piden"><h3>${esc(t("Piden hacer otra cosa"))}</h3>
        <p class="suave peq" style="margin:0 0 6px">${esc(t("Hasta que lo aceptes, siguen como estaban."))}</p></div>`);
            for (const m of piden) {
                const f = el(`<div class="miembro"><div style="flex:1;min-width:0"><b>${esc(m.nombre || "?")}</b>
          <div class="peq m-pide">${esc(t("Pide: {x}", { x: textoTareas(m.pide) }))}</div>
          <div class="suave peq">${esc(t("Ahora: {x}", { x: textoTareas(m.perfil) }))}</div></div>
          <div class="botones"><button class="btn peq acento" data-a="ver">${esc(t("Ver y aceptar"))}</button>
          <button class="btn peq" data-a="dejar">${esc(t("Dejarlo como está"))}</button></div></div>`);
                $("[data-a=ver]", f).onclick = () => editarPermisos(m);
                $("[data-a=dejar]", f).onclick = async (ev) => ocupado(ev.currentTarget, async () => { await N.ponerPermisos(m.usuario, m.perfil, false); toast(t("Se queda como estaba.")); });
                bloque.appendChild(f);
            }
            caja.appendChild(bloque);
        }
        for (const m of x.miembros) {
            if (!m.admin && m.perfil === "pendiente" && soyAdmin)
                continue;
            const yo = m.usuario === x.yoId;
            const que = !m.admin && m.perfil === "pendiente" ? t("esperando permiso") : textoTareas(m.perfil);
            const f = el(`<div class="miembro"><div style="flex:1;min-width:0"><b>${esc(m.nombre || "?")}</b>${yo ? ` <span class="suave peq">(${esc(t("tú"))})</span>` : ""}
        ${m.admin ? `<span class="chip-resp">${esc(t("Responsable"))}</span>` : ""}
        <div class="suave peq">${esc(que)} · ${esc(t("entró"))} ${esc(hace(new Date(m.visto).getTime()))}</div></div></div>`);
            if (soyAdmin && !yo) {
                const op = el(`<div class="botones"><button class="btn peq" data-a="perm">${esc(t("Permisos"))}</button>
          <button class="btn peq peligro" data-a="quitar">${esc(t("Quitar"))}</button></div>`);
                $("[data-a=perm]", op).onclick = () => editarPermisos(m);
                $("[data-a=quitar]", op).onclick = () => quitar(m, false);
                f.appendChild(op);
            }
            caja.appendChild(f);
        }
        if (!soyAdmin)
            caja.appendChild(el(`<p class="suave peq" style="margin:10px 0 0">${esc(t("Lo que puede hacer cada uno lo decide el responsable."))}</p>`));
    };
    pintaMie();
    cont.appendChild(mie);
    cont.appendChild(cajaCuenta());
    const yo = el(`<div class="carta pad"><div class="botones">
    <button class="btn peligro" data-a="salir">${esc(t("Salir de este espacio"))}</button></div>
    <p class="suave peq" style="margin:10px 0 0">${esc(N.conCuenta() ? t("En otro móvil u ordenador, entra con tu correo y tu contraseña.") : t("Si alguien cambia de móvil, solo tiene que volver a unirse con el código."))}</p></div>`);
    if (N.info().miembros.some((m) => m.usuario === N.info().yoId && m.admin)) {
        const b = el(`<button class="btn peligro" data-a="borrar">${esc(t("Borrar el espacio en línea"))}</button>`);
        b.onclick = async () => {
            if (!(await confirmar(t("¿Borrar el espacio en línea?"), t("Se borra todo lo que hay en línea y nadie podrá entrar con el código, tampoco tú: para seguir usando Atril habrá que crear un espacio nuevo."), { si: t("Borrar"), peligro: true })))
                return;
            try {
                await N.borrarEspacio();
                location.reload();
            }
            catch (e) {
                toast(t(e.message), { error: true });
            }
        };
        $(".botones", yo).appendChild(b);
    }
    $("[data-a=salir]", yo).onclick = () => void pedirSalir();
    cont.appendChild(yo);
    // (1.0.91: antes se llamaba «quitar», igual que la función de quitar a un hermano; por eso «Quitar» y «Rechazar» no hacían nada
    // y además la pantalla dejaba de ponerse al día: al volver a dar permisos parecía que no se guardaban)
    const dejarDeOir = N.alCambiar(() => {
        if (!document.body.contains(est)) {
            dejarDeOir();
            return;
        }
        pintaEst();
        pintaMie();
        pintaAcep();
    });
}
/** Salir de la congregación en este dispositivo (preguntando antes). */
export async function pedirSalir() {
    // 1.0.165: sin responsable, nadie podría dar permisos ni aceptar a otros
    const { miembros, yoId } = N.info(), otros = miembros.filter((m) => m.usuario !== yoId);
    if (N.soyResponsable() && otros.length && !otros.some((m) => m.admin)) {
        void mensaje(t("Salir de este espacio"), t("Eres el único responsable de una congregación con más hermanos. Antes, haz responsable a otro en En línea › Permisos."));
        return;
    }
    if (!(await confirmar(t("¿Salir de este espacio?"), t("Dejarán de llegarte los cambios de los demás. Para volver a usar Atril tendrás que escribir otra vez el código de la congregación."), { si: t("Salir"), peligro: true })))
        return;
    await N.salir();
    location.reload();
}
const TAREAS = N.TAREAS;
/** Solo el responsable: aceptar a alguien por su correo. Entra solo, sin escribir ningún código. */
function cajaAceptar() {
    const c = el(`<div class="carta pad aceptar"><h2>${ico("hermanos")} ${esc(t("Aceptar por correo"))}</h2>
    <p class="suave peq">${esc(t("Escribe el correo con el que esa persona ha creado (o va a crear) su cuenta y marca lo que puede hacer. Entrará sola, sin escribir ningún código."))}</p>
    <label>${esc(t("Correo electrónico"))}<input data-c="correo" type="email" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <div class="permisos"></div>
    <div class="botones"><button class="btn acento" data-a="aceptar">${esc(t("Aceptar"))}</button></div>
    <div class="invitados"></div></div>`);
    for (const k of TAREAS) {
        const p = PERFILES[k];
        $(".permisos", c).appendChild(el(`<label class="check"><input type="checkbox" data-t="${k}"> <span><b>${esc(t(p.titulo))}</b></span></label>`)); // 1.0.171: nada marcado de serie
    }
    $("[data-a=aceptar]", c).onclick = async (ev) => {
        const correo = /** @type {ControlFormulario} */ $("[data-c=correo]", c).value.trim();
        if (!N.correoValido(correo)) {
            toast(t("Ese correo no está bien escrito."));
            return;
        }
        const l = TAREAS.filter((k) => /** @type {HTMLInputElement} */ $(`[data-t=${k}]`, c).checked);
        if (!l.length) {
            toast(t("Marca al menos una cosa."));
            return;
        }
        await ocupado(ev.currentTarget, async () => {
            const ya = await N.aceptarPorCorreo(correo, l.length === TAREAS.length ? "todo" : l.join("+"));
            /** @type {ControlFormulario} */ $("[data-c=correo]", c).value = "";
            toast(ya ? t("Aceptado: ya está dentro.") : t("Aceptado. Entrará en cuanto cree su cuenta con ese correo."));
            pintar();
        });
    };
    const pintar = () => {
        const caja = $(".invitados", c), l = N.listaInvitados();
        caja.innerHTML = "";
        if (!l.length)
            return;
        caja.appendChild(el(`<h3>${esc(t("Aceptados que aún no han creado su cuenta"))}</h3>`));
        for (const x of l) {
            const f = el(`<div class="miembro"><div style="flex:1;min-width:0"><b>${esc(x.correo)}</b>
        <div class="suave peq">${esc(textoTareas(x.perfil))}</div></div>
        <div class="botones"><button class="btn peq peligro" data-a="quitar">${esc(t("Quitar"))}</button></div></div>`);
            $("[data-a=quitar]", f).onclick = () => N.quitarInvitado(x.correo).catch((e) => toast(t(e.message), { error: true }));
            caja.appendChild(f);
        }
    };
    pintar();
    N.entregarPendientes().catch(() => { });
    return { c, pintar };
}
/** Tu cuenta: con ella entras desde cualquier dispositivo con tu correo y tu contraseña, ya dentro de tu congregación. */
function cajaCuenta() {
    // con cuenta, «Cerrar sesión» y «Cambiar de cuenta» están en tu perfil (arriba a la derecha)
    if (N.conCuenta())
        return document.createDocumentFragment();
    return cajaCrearCuenta();
}
/** Cerrar sesión en este dispositivo (preguntando si quitar también los datos). cambiar: para entrar con otra cuenta. */
export function pedirCerrarSesion({ cambiar = false } = {}) {
    const cuerpo = el(`<div><p style="margin-top:0">${esc(t("Sigues en tu congregación: para volver a entrar, usa tu correo y tu contraseña."))}</p>
    <label class="check"><input type="checkbox" data-c="borrar"> <span>${esc(t("Quitar también los datos de la congregación de este dispositivo (si no es tuyo)"))}</span></label></div>`);
    dialogo({ titulo: cambiar ? t("¿Entrar con otra cuenta?") : t("¿Cerrar sesión?"), cuerpo, pie: [{ texto: t("Cancelar"), valor: null }, { texto: cambiar ? t("Cambiar de cuenta") : t("Cerrar sesión"), clase: "acento", valor: "ok" }],
        alCerrar: async (v) => {
            if (v !== "ok")
                return;
            try {
                await N.cerrarSesion({ borrarDatos: /** @type {HTMLInputElement} */ $("[data-c=borrar]", cuerpo).checked });
                location.reload();
            }
            catch {
                toast(t("No se han podido borrar todos los datos. Cierra las demás pestañas de Atril y vuelve a intentarlo."), { error: true });
            }
        } });
}
/** 1.0.94 Eliminar la cuenta: se borra en línea y en este dispositivo. Luego se puede empezar de cero. */
export function pedirEliminarCuenta() {
    const cuerpo = el(`<div><p style="margin-top:0">${esc(t("Se borra tu cuenta y todo lo de este dispositivo: hermanos, programas, servicios, territorios y mapas. Si en tu congregación solo estabas tú, también se borra en línea."))}</p>
    <p class="suave">${esc(t("Después podrás crear una cuenta nueva y empezar de cero. Esto no se puede deshacer."))}</p>
    <label>${esc(t("Para confirmar, escribe BORRAR"))}<input data-c="ok" autocomplete="off" autocapitalize="characters"></label></div>`);
    dialogo({ titulo: t("¿Eliminar tu cuenta?"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Eliminar mi cuenta"), clase: "acento peligro", accion: async (d) => {
                    if ( /** @type {ControlFormulario} */$("[data-c=ok]", cuerpo).value.trim().toUpperCase() !== t("BORRAR")) {
                        toast(t("Escribe BORRAR para confirmar."));
                        return;
                    }
                    d.cerrar();
                    const fin = cargando(t("Eliminando tu cuenta…"));
                    try {
                        await N.eliminarCuenta();
                        fin();
                        location.reload();
                    }
                    catch (e) {
                        fin();
                        toast(t(e.message || String(e)), { error: true });
                    }
                } }] });
}
function cajaCrearCuenta() {
    const c = el(`<div class="carta pad enlinea-op cuenta"><h2>${esc(t("Crea tu cuenta"))}</h2>
    <p class="suave peq">${esc(t("Con tu cuenta entras desde cualquier móvil u ordenador con tu correo y tu contraseña, ya dentro de tu congregación, sin escribir el código. Aquí no se pierde nada."))}</p>
    <label>${esc(t("Nombre y apellidos"))}<input data-c="yo" type="text" autocomplete="name" autocapitalize="words"></label>
    <label>${esc(t("Correo electrónico"))}<input data-c="correo" type="email" autocomplete="email" autocapitalize="off" spellcheck="false"></label>
    <label>${esc(t("Contraseña (mínimo 8)"))}<input data-c="clave" type="password" autocomplete="new-password"></label>
    <button class="btn acento" data-a="crear">${esc(t("Crear mi cuenta"))}</button></div>`);
    /** @type {ControlFormulario} */ $("[data-c=yo]", c).value = (N.info().conf || {}).yo || "";
    const casillas = casillasCuenta(); // 1.0.195
    $("[data-a=crear]", c).before(casillas.nodo);
    $("[data-a=crear]", c).onclick = async (ev) => {
        const correo = /** @type {ControlFormulario} */ $("[data-c=correo]", c).value.trim(), clave = /** @type {ControlFormulario} */ $("[data-c=clave]", c).value, yo = /** @type {ControlFormulario} */ $("[data-c=yo]", c).value.trim();
        if (yo.split(/\s+/).filter(Boolean).length < 2) {
            toast(t("Escribe tu nombre y tus apellidos."));
            return;
        }
        if (!correo) {
            toast(t("Escribe tu correo."));
            return;
        }
        if (clave.length < 8) {
            toast(t("La contraseña tiene que tener al menos 8 letras o números."));
            return;
        }
        if (casillas.falta()) {
            toast(casillas.falta());
            return;
        }
        await ocupado(ev.currentTarget, async () => {
            await N.pasarACuenta({ correo, contrasena: clave });
            if (yo !== (N.info().conf || {}).yo)
                await N.cambiarMiNombre(yo).catch(() => { });
            toast(t("Cuenta creada. En otro dispositivo, entra con tu correo y tu contraseña."));
            refrescar();
        });
    };
    return c;
}
async function quitar(m, rechazar) {
    const titulo = rechazar ? t("¿Rechazar a {n}?", { n: m.nombre }) : t("¿Quitar a {n}?", { n: m.nombre });
    const txt = t("Deja de ver y de cambiar los datos de la congregación. Si vuelve a entrar con el código, se quedará esperando hasta que tú le des permiso.");
    if (!(await confirmar(titulo, txt, { si: rechazar ? t("Rechazar") : t("Quitar"), peligro: true })))
        return;
    try {
        await N.quitarMiembro(m.usuario);
        toast(rechazar ? t("Rechazado.") : t("{n} ya no está en el espacio.", { n: m.nombre }));
    }
    catch (e) {
        toast(t(e.message), { error: true });
    }
}
/** Solo el responsable: qué puede hacer alguien en la app. */
function editarPermisos(m) {
    const parte = m.pide || m.perfil; // 1.0.171: si pide algo, sale ya marcado; no vale hasta que se guarda
    const actuales = new Set(parte === "todo" ? TAREAS : String(parte || "").split("+").filter((k) => TAREAS.includes(k)));
    const cuerpo = el(`<div class="permisos"><p class="suave" style="margin-top:0">${esc(t("Marca lo que puede hacer {n}. A su dispositivo solo llega lo de esas tareas, y solo puede cambiar eso. El nombre, el privilegio, el grupo y cuándo puede cada uno los reciben todos.", { n: m.nombre || "?" }))}</p></div>`);
    if (m.pide)
        cuerpo.appendChild(el(`<p class="permisos-pide">${esc(t("Está marcado lo que ha pedido. Quita lo que no le toque y guarda."))}</p>`));
    for (const k of TAREAS) {
        const p = PERFILES[k];
        cuerpo.appendChild(el(`<label class="check"><input type="checkbox" data-t="${k}" ${actuales.has(k) ? "checked" : ""}> <span><b>${esc(t(p.titulo))}</b><br><span class="suave peq">${esc(t(p.texto))}<br>${esc(t(TEXTO_HERMANOS[k]))}</span></span></label>`));
    }
    cuerpo.appendChild(el(`<p class="suave peq">${esc(t("Con todo marcado, o como responsable, lleva las fichas enteras: añade y borra hermanos, y cambia privilegios y grupos. Su propia disponibilidad la puede poner cada uno, lleve lo que lleve."))}</p>`));
    cuerpo.appendChild(el(`<label class="check" style="margin-top:8px"><input type="checkbox" data-t="admin" ${m.admin ? "checked" : ""}> <span><b>${esc(t("Responsable"))}</b><br><span class="suave peq">${esc(t("Puede hacerlo todo, dar permisos y quitar a otros."))}</span></span></label>`));
    dialogo({ titulo: t("Permisos de {n}", { n: m.nombre || "?" }), cuerpo, pie: [
            { texto: t("Cancelar"), valor: null }, { texto: t("Guardar"), clase: "acento", valor: "ok" }
        ],
        alCerrar: async (v) => {
            if (v !== "ok")
                return;
            const l = TAREAS.filter((k) => /** @type {HTMLInputElement} */ $(`[data-t=${k}]`, cuerpo).checked);
            const admin = /** @type {HTMLInputElement} */ $("[data-t=admin]", cuerpo).checked;
            if (!l.length && !admin) {
                toast(t("Marca al menos una cosa (o quítale del espacio)."));
                return;
            }
            const perfil = admin || l.length === TAREAS.length ? "todo" : l.join("+");
            // 1.0.171: ser responsable es poder con todo, también con los permisos de los demás: que no se marque sin querer
            if (admin && !m.admin && !(await confirmar(t("¿Hacer responsable a {n}?", { n: m.nombre || "?" }), t("Podrá verlo y cambiarlo todo, dar permisos y quitar a otros, también a ti."), { si: t("Hacer responsable") })))
                return;
            try {
                await N.ponerPermisos(m.usuario, perfil, admin);
                toast(t("Permisos guardados."));
            }
            catch (e) {
                toast(t(e.message), { error: true });
            }
        } });
}
async function ocupado(boton, fn) {
    const txt = boton.innerHTML;
    boton.disabled = true;
    boton.innerHTML = esc(t("Un momento…"));
    try {
        await fn();
    }
    catch (e) {
        toast(t(e.message || String(e)), { error: true });
    }
    finally {
        boton.disabled = false;
        boton.innerHTML = txt;
    }
}
/** Solo el responsable: código nuevo (el antiguo deja de valer y todo se vuelve a cifrar). */
async function cambiarCodigo() {
    const cuerpo = el(`<div><p style="margin-top:0">${esc(t("Se crea un código nuevo y todos los datos se vuelven a cifrar con él. El código antiguo deja de valer: quien lo tenga ya no podrá entrar ni ver nada."))}</p>
    <p class="suave">${esc(t("A los que sigan, pásales el código nuevo: lo escriben una vez y siguen como estaban."))}</p>
    <label class="check"><input type="checkbox" data-c="todos"> <span>${esc(t("Sacar también a todos los demás (tendrán que pedir entrar otra vez y darles permiso)"))}</span></label></div>`);
    dialogo({ titulo: t("Cambiar el código"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Cambiar el código"), clase: "peligro", accion: async (d) => {
                    const todos = /** @type {HTMLInputElement} */ $("[data-c=todos]", cuerpo).checked;
                    d.cerrar();
                    const fin = cargando(t("Cifrando todo con el código nuevo…"));
                    try {
                        const codigo = await N.cambiarCodigo({ quitarATodos: todos });
                        fin();
                        refrescar();
                        verCodigoCambiado(codigo);
                    }
                    catch (e) {
                        fin();
                        toast(t(e.message || String(e)), { error: true });
                    }
                } }] });
}
function verCodigoCambiado(codigo) {
    const cuerpo = el(`<div><p>${esc(t("Listo. El código antiguo ya no vale. Este es el nuevo:"))}</p>
    <div class="codigo-caja"><code>${esc(codigo)}</code></div>
    <p class="suave peq">${esc(t("Pásalo solo a quien tenga que usar Atril. Lo tienes siempre en Más › En línea."))}</p></div>`);
    dialogo({ titulo: t("Código cambiado"), cuerpo, pie: [
            { texto: t("Copiar"), valor: "copiar" }, { texto: t("Mandar invitación"), clase: "acento", valor: "mandar" }
        ],
        alCerrar: async (v) => {
            if (v === "copiar") {
                await navigator.clipboard.writeText(codigo).catch(() => { });
                toast(t("Código copiado."));
            }
            if (v === "mandar")
                mandarInvitacion(codigo);
        } });
}
/** Para quien tiene el código antiguo: escribir el nuevo y seguir como estaba. */
export function cajaCodigoNuevo() {
    const c = el(`<div class="carta pad acceso-nuevo"><h2>${esc(t("El responsable ha cambiado el código"))}</h2>
    <p class="suave">${esc(t("Para seguir, escribe el código nuevo de tu congregación. Pídeselo al responsable. Lo que tienes en este dispositivo no se pierde."))}</p>
    <form class="acceso-form"><input data-c="codigo" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX">
    <button class="btn acento" type="submit">${esc(t("Seguir"))}</button></form><p class="error-acceso oculto"></p></div>`);
    $("form", c).onsubmit = async (e) => {
        e.preventDefault();
        const b = $("button", c), err = $(".error-acceso", c);
        b.disabled = true;
        err.classList.add("oculto");
        try {
            await N.ponerCodigoNuevo(/** @type {ControlFormulario} */ $("[data-c=codigo]", c).value);
            toast(t("Listo, ya estás al día."));
            refrescar();
        }
        catch (x) {
            err.textContent = t(x.message || String(x));
            err.classList.remove("oculto");
        }
        finally {
            b.disabled = false;
        }
    };
    return c;
}
export function verCodigo(codigo, nuevo) {
    const cuerpo = el(`<div><p>${esc(nuevo ? t("Listo: los datos de este dispositivo ya están en línea. Este es el código para que entren los demás:") : t("Código de invitación:"))}</p>
    <div class="codigo-caja"><code>${esc(codigo)}</code></div>
    <p class="suave peq">${esc(t("Guárdalo bien. Si un día cambias de móvil, lo necesitarás para volver a entrar. Lo tienes siempre en Más › En línea."))}</p></div>`);
    dialogo({ titulo: t("Tu congregación ya está en línea"), cuerpo, pie: [
            { texto: t("Copiar"), valor: "copiar" }, { texto: t("Mandar invitación"), clase: "acento", valor: "mandar" }
        ],
        alCerrar: async (v) => {
            if (v === "copiar") {
                await navigator.clipboard.writeText(codigo).catch(() => { });
                toast(t("Código copiado."));
            }
            if (v === "mandar")
                mandarInvitacion(codigo);
        } });
}
/** 1.0.167 Recién creada la congregación: el código, sin prisas, y a la bienvenida. */
export function congregacionCreada(codigo) {
    return new Promise((ok) => {
        const cuerpo = el(`<div><p style="margin-top:0">${esc(t("Con este código pueden entrar los demás. No hace falta que lo apuntes: lo tienes siempre en Más › En línea."))}</p>
      <div class="codigo-caja"><code>${esc(codigo)}</code></div></div>`);
        dialogo({ titulo: t("Tu congregación ya está en Atril"), cuerpo, alCerrar: ok, pie: [
                { texto: t("Copiar"), accion: async () => { await navigator.clipboard.writeText(codigo).catch(() => { }); toast(t("Código copiado.")); } },
                { texto: t("Seguir"), clase: "acento", valor: true }
            ] });
    });
}
function mandarInvitacion(codigo) {
    const msg = t("Te invito a Atril para preparar juntos la reunión, las hojitas y los servicios.\n\n1. Abre {e}\n2. Escribe este código y tu nombre: {c}\n\nNo lo pases a nadie más: con él se ven los datos de la congregación.", { e: ENLACE, c: codigo });
    if (navigator.share)
        navigator.share({ text: msg }).catch(() => { });
    else
        window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
}

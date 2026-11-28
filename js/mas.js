// Más: ajustes, idioma, copia de seguridad, instalar en el móvil y avisar de errores.
import * as S from "./store.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast, elegirArchivo, descargar, compartir, b64, mensaje } from "./ui.js";
import { ir, cambiarIdioma, abrirFeedback, rehacerCabecera } from "./app.js";
import { anadirPlantilla } from "./hojitas.js";
import { VERSION } from "./config.js";
import * as L from "./logica.js";
import * as Tutorial from "./tutorial.js";

export function paginaMas(cont, sub) {
  if (sub === "ajustes") return ajustes(cont);
  cont.appendChild(el(`<div class="barra"><h1>${esc(t("Más"))}</h1></div>`));
  const opcion = (icono, color, titulo, texto, fn) => {
    const b = el(`<button class="opcion" data-op="${icono}"><span class="ico" style="background:${color}">${ico(icono)}</span>
      <span><div class="t">${esc(titulo)}</div><div class="s">${esc(texto)}</div></span></button>`);
    b.onclick = fn;
    return b;
  };
  const menu = el(`<div class="menu-mas"></div>`);
  const g1 = el(`<div class="carta"></div>`);
  g1.appendChild(opcion("ajustes", "#5c6b73", t("Ajustes"), t("Congregación, día de la reunión, plantillas de las hojitas y logotipo."), () => ir("mas", "ajustes")));
  g1.appendChild(opcion("idioma", "#2e6b78", t("Idioma"), idiomaActual() === "va" ? "Valencià" : "Castellano", elegirIdioma));
  menu.appendChild(g1);
  const g2 = el(`<div class="carta"></div>`);
  g2.appendChild(opcion("copia", "#2c7a4b", t("Copia de seguridad"), t("Guarda todo en un archivo o pásalo a otro dispositivo."), copiaSeguridad));
  g2.appendChild(opcion("movil", "#2c5aa0", t("Instalar en el móvil o el ordenador"), t("Para abrirla como una app, con su icono."), instalar));
  menu.appendChild(g2);
  const g3 = el(`<div class="carta"></div>`);
  g3.appendChild(opcion("libro", "#2c5aa0", t("Tutorial"), t("Cómo funciona la app, paso a paso."), () => Tutorial.mostrar()));
  g3.appendChild(opcion("error", "#a86b00", t("Avisar de un error o sugerencia"), t("Me llega a mí y, cuando esté arreglado, la app se actualiza sola."), () => abrirFeedback(false)));
  g3.appendChild(opcion("info", "#6b6a66", t("Acerca de"), t("Versión {v}", { v: VERSION }), acerca));
  menu.appendChild(g3);
  cont.appendChild(menu);
  const ultima = S.datos.cfg.ultima_copia;
  const dias = ultima ? L.diasEntre(ultima.slice(0, 10), L.hoyIso()) : null;
  if (S.datos.hermanos.lista.length && (dias === null || dias > 14)) {
    const av = el(`<div class="carta pad" style="margin-top:14px;border-left:4px solid #e0a526"><b>${esc(t("Te recomiendo hacer una copia de seguridad"))}</b>
      <div class="suave peq">${esc(dias === null ? t("Aún no has hecho ninguna. Los datos solo están en este dispositivo.") : t("La última fue hace {n} días.", { n: dias }))}</div></div>`);
    av.onclick = copiaSeguridad;
    av.style.cursor = "pointer";
    cont.appendChild(av);
  }
}

function elegirIdioma() {
  const cuerpo = el(`<div class="pildoras"><button class="pildora" data-i="es">Castellano</button><button class="pildora" data-i="va">Valencià</button></div>`);
  $$("[data-i]", cuerpo).forEach((b) => { b.classList.toggle("activa", b.dataset.i === idiomaActual()); b.onclick = () => { d.cerrar(); cambiarIdioma(b.dataset.i); }; });
  const d = dialogo({ titulo: t("Idioma"), cuerpo });
}

function ajustes(cont) {
  const c = S.datos.cfg;
  cont.appendChild(el(`<div class="barra"><button class="btn icono" aria-label="${esc(t("Volver"))}">${ico("izq")}</button><h1>${esc(t("Ajustes"))}</h1></div>`));
  $("button", cont).onclick = () => ir("mas");
  const f = el(`<div class="carta pad ajustes">
    <div class="fila"><span>${esc(t("Nombre de la congregación"))}</span><input type="text" data-k="congregacion" value="${esc(c.congregacion || "")}"></div>
    <div class="fila"><span>${esc(t("Reunión entre semana el"))}</span><select data-k="dia_reunion"></select></div>
    <div class="fila"><span>${esc(t("Plantilla de las hojitas (castellano)"))}</span><div class="archivo-fila" data-f="plantilla_es"></div></div>
    <div class="fila"><span>${esc(t("Plantilla de las hojitas (valenciano)"))}</span><div class="archivo-fila" data-f="plantilla_va"></div></div>
    <div class="fila"><span>${esc(t("Logotipo para el programa en valenciano"))}</span><div class="archivo-fila" data-f="logo"></div></div>
  </div>`);
  const sel = $("select", f);
  L.DIAS.slice(0, 5).forEach((d, i) => sel.appendChild(el(`<option value="${i}" ${Number(c.dia_reunion ?? 2) === i ? "selected" : ""}>${esc(L.may(idiomaActual() === "va" ? L.DIAS_VA[i] : d))}</option>`)));
  sel.onchange = () => { c.dia_reunion = Number(sel.value); S.guardar("cfg"); toast(t("Guardado.")); };
  const congre = $("[data-k=congregacion]", f);
  congre.onchange = () => { c.congregacion = congre.value.trim(); S.guardar("cfg"); rehacerCabecera(); toast(t("Guardado.")); };
  for (const caja of $$("[data-f]", f)) {
    const k = caja.dataset.f;
    const pintar = () => {
      const a = S.datos.archivos[k];
      const vacio = k.startsWith("plantilla") ? t("La que viene incluida") : t("Sin elegir");
      caja.innerHTML = `<span class="suave">${a ? esc(a.nombre) : esc(vacio)}</span>
        <button class="btn peq">${esc(a ? t("Cambiar") : t("Elegir"))}</button>${a ? `<button class="btn peq enlace peligro">${esc(t("Quitar"))}</button>` : ""}`;
      $$("button", caja)[0].onclick = async () => {
        if (k.startsWith("plantilla")) { if (await anadirPlantilla(k.slice(-2))) pintar(); return; }
        const arch = await elegirArchivo("image/png,image/jpeg");
        if (!arch) return;
        const bytes = new Uint8Array(await arch.arrayBuffer());
        S.datos.archivos.logo = { nombre: arch.name, tipo: arch.type === "image/png" ? "image/png" : "image/jpeg", b64: b64.de(bytes) };
        S.guardar("archivos");
        pintar();
      };
      const q = $$("button", caja)[1];
      if (q) q.onclick = () => { delete S.datos.archivos[k]; S.guardar("archivos"); pintar(); };
    };
    pintar();
  }
  cont.appendChild(f);
  cont.appendChild(el(`<p class="suave peq" style="margin-top:12px">${esc(t("Las hojitas S-89 en castellano y en valenciano ya vienen incluidas. Solo hace falta elegir otra si tu congregación usa una distinta."))}</p>`));
}

function copiaSeguridad() {
  const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 12px">${esc(t("Todo se guarda en este dispositivo. Con la copia puedes recuperarlo si cambias de móvil o pasarlo al ordenador (o al revés)."))}</p>
    <div style="display:grid;gap:10px">
      <button class="btn acento" data-a="guardar">${ico("descargar")}${esc(t("Guardar una copia"))}</button>
      <button class="btn" data-a="abrir">${ico("subir")}${esc(t("Abrir una copia o los datos de la app de Windows"))}</button>
    </div>
    <p class="suave peq" style="margin:12px 0 0">${esc(t("Desde la app de Windows: «Más › Pasar datos a la app web» crea un archivo que se abre aquí."))}</p></div>`);
  const d = dialogo({ titulo: t("Copia de seguridad"), cuerpo });
  $("[data-a=guardar]", cuerpo).onclick = async () => {
    const txt = JSON.stringify(S.copia());
    const hoy = L.hoyIso();
    await compartir(new Blob([txt], { type: "application/json" }), `Asignaciones copia ${hoy}.json`, "application/json");
    S.datos.cfg.ultima_copia = new Date().toISOString();
    S.guardar("cfg");
    toast(t("Copia guardada."));
  };
  $("[data-a=abrir]", cuerpo).onclick = async () => {
    const f = await elegirArchivo("application/json,.json");
    if (!f) return;
    let obj;
    try {
      obj = JSON.parse(await f.text());
    } catch {
      mensaje(t("Copia de seguridad"), t("Ese archivo no es una copia de Asignaciones."));
      return;
    }
    const resumen = t("{h} hermanos y {m} meses de programa.", { h: (obj.hermanos?.lista || obj.hermanos?.hermanos || []).length,
      m: Object.keys(obj.programas || {}).length });
    if (!(await confirmar(t("Abrir la copia"), t("Se cambiarán los datos de este dispositivo por los de la copia: {r}", { r: resumen }), { si: t("Abrir la copia") }))) return;
    try {
      S.restaurar(obj);
    } catch (e) {
      mensaje(t("Copia de seguridad"), t("Ese archivo no es una copia de Asignaciones."));
      return;
    }
    d.cerrar();
    rehacerCabecera();
    toast(t("Datos cargados."));
  };
}

function instalar() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const pasos = ios
    ? [t("Abre esta página en Safari."), t("Pulsa el botón Compartir (el cuadrado con la flecha)."), t("Elige «Añadir a pantalla de inicio» y pulsa «Añadir».")]
    : android
      ? [t("Abre esta página en Chrome."), t("Pulsa el menú ⋮ de arriba a la derecha."), t("Elige «Instalar aplicación» o «Añadir a pantalla de inicio».")]
      : [t("En Chrome o Edge, pulsa el icono de instalar que sale a la derecha de la barra de direcciones."), t("O abre el menú del navegador y elige «Instalar Asignaciones».")];
  const cuerpo = el(`<div><ol style="margin:0;padding-left:20px;display:grid;gap:8px">${pasos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
    <p class="suave peq" style="margin:14px 0 0">${esc(t("Ya instalada, se abre como una app y las actualizaciones llegan solas."))}</p></div>`);
  if (window.__instalar) {
    const b = el(`<button class="btn acento" style="margin-top:14px">${ico("descargar")}${esc(t("Instalar ahora"))}</button>`);
    b.onclick = async () => { window.__instalar.prompt(); window.__instalar = null; d.cerrar(); };
    cuerpo.appendChild(b);
  }
  const d = dialogo({ titulo: t("Instalar en el móvil o el ordenador"), cuerpo });
}
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__instalar = e; });

function acerca() {
  mensaje(t("Acerca de"), t("Asignaciones {v}\nPara preparar la reunión Vida y Ministerio Cristianos: programa, hojitas y recordatorios.\nLos datos se guardan solo en este dispositivo.", { v: VERSION }));
}

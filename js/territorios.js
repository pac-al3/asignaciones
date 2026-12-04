// Territorios: entregar y recoger los territorios, mandar el mapa por WhatsApp a quien no tiene la app (Hourglass)
// y sacar el S-13 (Registro de asignación de territorio) sin tener que escribirlo a mano en el Drive.
import * as L from "./logica.js";
import * as S from "./store.js";
import * as T from "./terr.js";
import * as Mapas from "./mapas.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, mensaje, toast, elegirArchivo, leerBytes, compartir, descargar, cargando, pantallaInicio, esMovil } from "./ui.js";
import { refrescar, ir } from "./app.js";
import { verPdf, normalizarTelefono } from "./hojitas.js";

const D = () => S.datos.territorios;
const cfg = () => S.datos.cfg;
export const mesesAviso = () => Number(cfg().terr_meses ?? 4);
const guardar = () => S.guardar("territorios");
const fechaBonita = (iso) => (iso ? L.fechaCorta(iso, idiomaActual()) : "");
function haceTxt(n) {
  if (n == null) return "";
  if (n <= 0) return t("hoy");
  if (n < 45) return t("hace {n} días", { n });
  const m = Math.round(n / 30.4);
  if (m < 18) return t("hace {n} meses", { n: m });
  const a = Math.floor(n / 365);
  return a < 2 ? t("hace más de un año") : t("hace más de {n} años", { n: a });
}
const pila = (n) => String(n || "").trim().split(" ")[0];
const hermanoDe = (n) => (n ? L.buscarHermano(S.datos.hermanos, n) : null);
let filtro = "todos", busca = "";

/** Cuántos territorios llevan más tiempo del aviso (para Inicio). */
export function tardeCuantos(hoy = L.hoyIso()) {
  return D().lista.filter((x) => T.estado(D(), x.numero, hoy, mesesAviso()).tarde).length;
}

// ---------------------------------------------------------------- la pantalla
export function paginaTerritorios(cont, sub = "") {
  if (sub === "tarde") filtro = "tarde";
  const datos = D();
  const hoy = L.hoyIso();
  if (!datos.lista.length) {
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Territorios"))}</h1></div></div>`));
    const extra = `<div class="fila-botones" style="margin-top:14px"><button class="btn peq" data-a="crear">${esc(t("Empezar sin el S-13"))}</button></div>`;
    const c = pantallaInicio({ icono: "mapa", color: "#6b4f2a", titulo: t("Territorios"),
      texto: t("Entrega y recoge los territorios, manda el mapa a quien no tiene la app y saca el S-13 sin escribir nada en el Drive."),
      boton: t("Importar el S-13 de Word"), fn: importarS13, extra,
      pasos: [t("En el Drive, abre el S-13 y descárgalo en Word (.docx). Impórtalo aquí: salen todos los territorios y quién tiene cada uno."),
        t("Descarga la carpeta de los mapas en PNG (sale un .zip) y añádela en «Mapas»."),
        t("Para dar uno, toca «Entregar». Se apunta solo en el S-13.")] });
    $("[data-a=crear]", c).onclick = crearVacios;
    cont.appendChild(c);
    return;
  }
  const estados = new Map(datos.lista.map((x) => [x.numero, T.estado(datos, x.numero, hoy, mesesAviso())]));
  const fuera = [...estados.values()].filter((e) => !e.libre).length;
  const tarde = [...estados.values()].filter((e) => e.tarde).length;
  const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Territorios"))}</h1>
      <span class="suave peq">${esc(t("{a} entregados · {l} libres", { a: fuera, l: datos.lista.length - fuera }))}</span></div><div class="esp"></div>
    <button class="btn acento" data-a="entregar">${ico("mas1")}<span>${esc(t("Entregar"))}</span></button>
    <button class="btn" data-a="s13">${ico("pdf")}<span>${esc(t("S-13"))}</span></button>
    <button class="btn" data-a="mapas">${ico("mapa")}<span>${esc(t("Mapas"))}</span></button>
    <button class="btn" data-a="importar">${ico("subir")}<span>${esc(t("Importar el S-13"))}</span></button>
    <button class="btn" data-a="opciones">${ico("ajustes")}<span>${esc(t("Opciones"))}</span></button></div>`);
  $("[data-a=entregar]", barra).onclick = () => entregar();
  $("[data-a=s13]", barra).onclick = abrirS13;
  $("[data-a=mapas]", barra).onclick = abrirMapas;
  $("[data-a=importar]", barra).onclick = importarS13;
  $("[data-a=opciones]", barra).onclick = opciones;
  cont.appendChild(barra);
  if (tarde && filtro !== "tarde") {
    const b = el(`<div class="banda">${ico("campana")}<div class="esp"><b>${esc((tarde === 1 ? t("Un territorio lleva más de {m} meses", { m: mesesAviso() }) : t("{n} territorios llevan más de {m} meses", { n: tarde, m: mesesAviso() })))}</b>
      <div class="peq">${esc(t("Quizá toque preguntar cómo van."))}</div></div><button class="btn peq">${esc(t("Ver"))}</button></div>`);
    $("button", b).onclick = () => { filtro = "tarde"; refrescar(); };
    cont.appendChild(b);
  }
  const filtros = el(`<div class="terr-filtros"><div class="segmento">
      <button data-f="todos">${esc(t("Todos"))}</button><button data-f="fuera">${esc(t("Entregados"))}</button>
      <button data-f="libres">${esc(t("Libres"))}</button><button data-f="tarde">${esc(t("Más de {m} meses", { m: mesesAviso() }))}</button></div>
    <input type="search" class="terr-busca" placeholder="${esc(t("Buscar número o nombre"))}" value="${esc(busca)}"></div>`);
  $$("[data-f]", filtros).forEach((b) => { b.classList.toggle("activa", b.dataset.f === filtro); b.onclick = () => { filtro = b.dataset.f; pintarLista(); $$("[data-f]", filtros).forEach((x) => x.classList.toggle("activa", x === b)); }; });
  $(".terr-busca", filtros).oninput = (e) => { busca = e.target.value; pintarLista(); };
  cont.appendChild(filtros);
  const caja = el(`<div class="carta"><ul class="lista terr-lista"></ul></div>`);
  cont.appendChild(caja);
  const ul = $("ul", caja);
  function pintarLista() {
    ul.innerHTML = "";
    let nums = datos.lista.map((x) => x.numero);
    if (filtro === "libres") nums = T.sugeridos(datos, hoy);
    else if (filtro === "fuera") nums = nums.filter((n) => !estados.get(n).libre).sort((a, b) => (estados.get(a).desde < estados.get(b).desde ? -1 : 1));
    else if (filtro === "tarde") nums = nums.filter((n) => estados.get(n).tarde).sort((a, b) => (estados.get(a).desde < estados.get(b).desde ? -1 : 1));
    const q = L.clave(busca);
    if (busca.trim()) nums = nums.filter((n) => String(n) === busca.trim().replace(/^0+/, "") || (q && (L.clave(estados.get(n).hermano || "").includes(q) || L.clave(T.territorio(datos, n).nombre || "").includes(q))));
    if (!nums.length) { ul.appendChild(el(`<li class="suave">${esc(filtro === "tarde" ? t("Ninguno lleva tanto tiempo.") : t("No hay ninguno."))}</li>`)); return; }
    for (const n of nums) ul.appendChild(filaTerritorio(n, estados.get(n)));
  }
  pintarLista();
}
function filaTerritorio(n, e) {
  const x = T.territorio(D(), n);
  const h = e.libre ? null : hermanoDe(e.hermano);
  const linea = e.libre
    ? `<span class="suave">${esc(t("Libre"))}${e.ultima ? " · " + esc(t("completado {h}", { h: haceTxt(e.sinTrabajar) })) : ""}</span>`
    : `<b>${esc(e.hermano || t("Sin nombre"))}</b> <span class="suave">· ${esc(t("desde el {f}", { f: fechaBonita(e.desde) }))} (${esc(haceTxt(e.dias))})</span>
       ${e.tarde ? `<span class="chip repite">${esc(t("Más de {m} meses", { m: mesesAviso() }))}</span>` : ""}
       ${e.prestado ? `<span class="chip ficha">${esc(t("Otra congregación"))}</span>` : ""}
       ${h && h.sin_app ? `<span class="chip seguido">${esc(t("Sin la app"))}</span>` : ""}`;
  const li = el(`<li class="toca terr-fila ${e.libre ? "libre" : ""}"><span class="terr-num">${T.numTxt(n)}</span>
    <div class="esp"><div>${linea}</div>${x.nombre ? `<div class="suave peq">${esc(x.nombre)}</div>` : ""}</div>
    <button class="btn peq">${ico(e.libre ? "mas1" : "devolver")}<span>${esc(e.libre ? t("Entregar") : t("Devuelto"))}</span></button></li>`);
  $("button", li).onclick = (ev) => { ev.stopPropagation(); if (e.libre) entregar(n); else devolver(n); };
  li.onclick = () => ficha(n);
  return li;
}

// ---------------------------------------------------------------- crear la lista a mano
async function crearVacios() {
  const cuerpo = el(`<div><label class="campo"><span>${esc(t("¿Cuántos territorios tiene la congregación?"))}</span><input type="number" min="1" max="999" value="100"></label></div>`);
  dialogo({ titulo: t("Territorios"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Crear"), clase: "acento", accion: (d) => {
    const n = Math.min(999, Math.max(1, Number($("input", cuerpo).value) || 0));
    for (let i = 1; i <= n; i++) T.territorio(D(), i);
    guardar(); d.cerrar(); refrescar();
  } }] });
}

// ---------------------------------------------------------------- entregar y devolver
function opcionesHermanos() {
  return S.datos.hermanos.lista.filter((h) => !h.situacion).map((h) => `<option value="${esc(h.nombre)}">`).join("");
}
export function entregar(numero = null) {
  const hoy = L.hoyIso();
  const libres = T.sugeridos(D(), hoy);
  if (!libres.length) { mensaje(t("Entregar"), t("Ahora mismo no hay ningún territorio libre.")); return; }
  const cuerpo = el(`<div class="terr-entregar">
    <label class="campo"><span>${esc(t("Territorio"))}</span><select data-c="num"></select>
      <span class="peq">${esc(t("Arriba, los que llevan más tiempo sin trabajarse."))}</span></label>
    <label class="campo" style="margin-top:10px"><span>${esc(t("¿A quién?"))}</span><input data-c="quien" list="terr-hermanos" autocomplete="off" placeholder="${esc(t("Nombre del hermano o la hermana"))}">
      <datalist id="terr-hermanos">${opcionesHermanos()}</datalist></label>
    <label class="campo" style="margin-top:10px"><span>${esc(t("Fecha"))}</span><input type="date" data-c="fecha" value="${hoy}"></label>
    <p class="suave peq" data-c="nota" style="margin:10px 0 0"></p></div>`);
  const sel = $("[data-c=num]", cuerpo);
  for (const n of libres) {
    const e = T.estado(D(), n, hoy), x = T.territorio(D(), n);
    sel.appendChild(el(`<option value="${n}">${esc(`${T.numTxt(n)}${x.nombre ? " · " + x.nombre : ""} · ${e.ultima ? t("completado {h}", { h: haceTxt(e.sinTrabajar) }) : t("sin fecha")}`)}</option>`));
  }
  if (numero != null) sel.value = String(numero);
  const quien = $("[data-c=quien]", cuerpo), nota = $("[data-c=nota]", cuerpo);
  const ponNota = () => {
    const h = hermanoDe(quien.value);
    nota.textContent = h && h.sin_app ? t("No tiene la app: después te preparo el mapa para mandárselo por WhatsApp.")
      : t("Recuerda asignárselo también en Hourglass.");
  };
  quien.oninput = ponNota; ponNota();
  dialogo({ titulo: t("Entregar un territorio"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Entregar"), clase: "acento", accion: (d) => {
    const nombre = L.capitalizar(quien.value.trim());
    if (!nombre) { quien.focus(); toast(t("Escribe a quién se lo das.")); return; }
    const n = Number(sel.value), fecha = $("[data-c=fecha]", cuerpo).value || hoy;
    const h = hermanoDe(nombre);
    T.entregar(D(), n, h ? h.nombre : nombre, fecha);
    guardar(); d.cerrar(); refrescar();
    if (h && h.sin_app) mandarMapa(n);
    else toast(t("Territorio {n} entregado a {h}.", { n: T.numTxt(n), h: h ? h.nombre : nombre }), { accion: { texto: t("Mandar el mapa"), fn: () => mandarMapa(n) } });
  } }] });
}
export function devolver(numero) {
  const r = T.abierto(D(), numero);
  if (!r) return;
  const cuerpo = el(`<div><p style="margin-top:0">${esc(t("{h} devuelve el territorio {n}.", { h: r.hermano || t("Sin nombre"), n: T.numTxt(numero) }))}</p>
    <label class="campo"><span>${esc(t("Fecha en que se completó"))}</span><input type="date" value="${L.hoyIso()}" min="${r.asignado}"></label></div>`);
  dialogo({ titulo: t("Devuelto"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Devuelto"), clase: "acento", accion: (d) => {
    T.devolver(D(), numero, $("input", cuerpo).value || L.hoyIso());
    guardar(); d.cerrar(); refrescar();
    toast(t("Territorio {n} libre otra vez.", { n: T.numTxt(numero) }));
  } }] });
}

// ---------------------------------------------------------------- la ficha de un territorio
function ficha(numero) {
  const x = T.territorio(D(), numero);
  const cuerpo = el(`<div class="terr-ficha">
    <div class="terr-mapa"><p class="suave peq">${esc(t("Buscando el mapa…"))}</p></div>
    <div class="terr-estado"></div>
    <label class="campo" style="margin:12px 0"><span>${esc(t("Nombre o zona (opcional)"))}</span><input data-c="nombre" value="${esc(x.nombre || "")}"></label>
    <h3 class="terr-h3">${esc(t("Historial"))}</h3><div class="terr-hist"></div></div>`);
  $("[data-c=nombre]", cuerpo).onchange = (e) => { x.nombre = e.target.value.trim(); guardar(); };
  let cambiado = false;
  const pintar = () => {
    const e = T.estado(D(), numero, L.hoyIso(), mesesAviso());
    $(".terr-estado", cuerpo).innerHTML = e.libre
      ? `<b>${esc(t("Libre"))}</b>${e.ultima ? ` · <span class="suave">${esc(t("completado el {f}", { f: fechaBonita(e.ultima) }))}</span>` : ""}`
      : `<b>${esc(e.hermano)}</b> · <span class="suave">${esc(t("desde el {f}", { f: fechaBonita(e.desde) }))} (${esc(haceTxt(e.dias))})</span>`;
    const hist = $(".terr-hist", cuerpo);
    hist.innerHTML = "";
    const regs = T.registrosDe(D(), numero).reverse();
    if (!regs.length) hist.appendChild(el(`<p class="suave peq">${esc(t("Aún no se ha entregado nunca."))}</p>`));
    for (const r of regs) {
      const f = el(`<div class="terr-reg"><input data-k="hermano" value="${esc(r.hermano)}" list="terr-hermanos2" aria-label="${esc(t("¿A quién?"))}">
        <label><span class="peq suave">${esc(t("Se asignó"))}</span><input type="date" data-k="asignado" value="${r.asignado}"></label>
        <label><span class="peq suave">${esc(t("Se completó"))}</span><input type="date" data-k="completado" value="${r.completado || ""}"></label>
        <button class="btn peq enlace peligro" aria-label="${esc(t("Quitar"))}">${ico("papelera")}</button></div>`);
      $$("input", f).forEach((i) => (i.onchange = () => {
        const v = i.value.trim();
        if (i.dataset.k === "asignado" && !v) { i.value = r.asignado; return; }
        r[i.dataset.k] = v; guardar(); cambiado = true; pintar();
      }));
      $("button", f).onclick = async () => {
        if (!(await confirmar(t("Quitar"), t("¿Quitar esta entrega del historial?"), { si: t("Quitar"), peligro: true }))) return;
        D().registros = D().registros.filter((y) => y !== r); guardar(); cambiado = true; pintar();
      };
      hist.appendChild(f);
    }
    hist.appendChild(el(`<datalist id="terr-hermanos2">${opcionesHermanos()}</datalist>`));
  };
  pintar();
  vistaMapa(numero, $(".terr-mapa", cuerpo));
  const e = T.estado(D(), numero, L.hoyIso());
  dialogo({ titulo: t("Territorio {n}", { n: T.numTxt(numero) }), cuerpo, ancho: true, alCerrar: () => refrescar(), pie: [
    { texto: t("Recortar el mapa"), icono: "recortar", accion: (d) => { d.cerrar(); recortarMapa(numero); } },
    { texto: t("Mandar el mapa"), icono: "whatsapp", accion: () => mandarMapa(numero) },
    e.libre ? { texto: t("Entregar"), icono: "mas1", clase: "acento", accion: (d) => { d.cerrar(); entregar(numero); } }
      : { texto: t("Devuelto"), icono: "devolver", clase: "acento", accion: (d) => { d.cerrar(); devolver(numero); } },
  ] });
}
async function blobMapa(numero) {
  const nombre = T.mapaDe(D(), numero);
  if (!nombre) return null;
  const b = await Mapas.leer(nombre);
  if (!b) return null;
  return Mapas.recortar(b, T.territorio(D(), numero).recorte);
}
async function vistaMapa(numero, caja) {
  try {
    const b = await blobMapa(numero);
    caja.innerHTML = "";
    if (!b) { caja.appendChild(el(`<p class="suave peq">${esc(T.mapaDe(D(), numero) ? t("El mapa no está en este dispositivo. Añádelo en «Mapas».") : t("Sin mapa. Añade las imágenes en «Mapas»."))}</p>`)); return; }
    const img = el(`<img alt="">`);
    img.src = URL.createObjectURL(b);
    caja.appendChild(img);
  } catch (e) { caja.innerHTML = `<p class="suave peq">${esc(t("No he podido abrir el mapa."))}</p>`; S.registrarError(e, "mapa"); }
}

// ---------------------------------------------------------------- mandar el mapa por WhatsApp
function mensajeMapa(numero, nombre) {
  const x = T.territorio(D(), numero);
  const n = T.numTxt(numero), p = pila(nombre);
  const zona = x.nombre ? ` (${x.nombre})` : "";
  return idiomaActual() === "va"
    ? `Bones${p ? ", " + p : ""}, ací tens el territori ${n}${zona}. Quan l'acabes, avisa'm. Una salutació!`
    : `Buenas${p ? ", " + p : ""}, aquí tienes el territorio ${n}${zona}. Cuando lo termines, avísame. ¡Un saludo!`;
}
async function copiarImagen(blob) {
  try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); return true; } catch { return false; }
}
export async function mandarMapa(numero) {
  const fin = cargando(t("Preparando el mapa…"));
  let blob;
  try { blob = await blobMapa(numero); } finally { fin(); }
  if (!blob) {
    const ok = await confirmar(t("Falta el mapa"), t("No tengo el mapa del territorio {n} en este dispositivo. ¿Lo añades ahora en «Mapas»?", { n: T.numTxt(numero) }), { si: t("Abrir Mapas") });
    if (ok) abrirMapas();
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
  const wa = $("[data-a=wa]", vista);
  const enlace = () => { wa.href = `https://wa.me/${tel}?text=${encodeURIComponent(ta.value)}`; };
  enlace(); ta.oninput = enlace;
  wa.addEventListener("click", () => copiarImagen(blob));
  $("[data-a=copiar]", vista).onclick = async () => {
    const ok = await copiarImagen(blob);
    toast(ok ? t("Mapa copiado. Pégalo en su chat.") : t("No se ha podido copiar."), { error: !ok });
  };
  const nombreArchivo = `Territorio ${T.numTxt(numero)}.png`;
  let d;
  const rec = $("[data-a=rec]", vista);
  if (rec) rec.onclick = () => { d.cerrar(); recortarMapa(numero, true); };
  d = dialogo({ titulo: t("Mapa del territorio {n}", { n: T.numTxt(numero) }) + (r && r.hermano ? ` · ${r.hermano}` : ""), cuerpo: vista, pie: [
    { texto: t("Descargar"), icono: "descargar", accion: () => descargar(blob, nombreArchivo, "image/png") },
    { texto: t("Compartir"), icono: "compartir", clase: esMovil() ? "acento" : "", accion: () => compartir(blob, nombreArchivo, "image/png", ta.value) },
  ] });
}

// ---------------------------------------------------------------- recortar el mapa (cuando una imagen trae varios territorios)
async function recortarMapa(numero, luegoMandar = false) {
  const archivo = T.mapaDe(D(), numero);
  const blob = archivo ? await Mapas.leer(archivo) : null;
  if (!blob) { mensaje(t("Falta el mapa"), t("Primero añade las imágenes de los mapas en «Mapas».")); return; }
  const x = T.territorio(D(), numero);
  let r = x.recorte ? { ...x.recorte } : null;
  const cuerpo = el(`<div class="terr-recorte"><p class="suave peq" style="margin-top:0">${esc(t("Arrastra el dedo o el ratón sobre el territorio {n} para marcar solo su parte del mapa.", { n: T.numTxt(numero) }))}</p>
    <div class="rec-zona"><img alt="" draggable="false"><div class="rec-marco oculto"></div></div></div>`);
  const zona = $(".rec-zona", cuerpo), img = $("img", cuerpo), marco = $(".rec-marco", cuerpo);
  img.src = URL.createObjectURL(blob);
  const pinta = () => {
    if (!r) { marco.classList.add("oculto"); return; }
    marco.classList.remove("oculto");
    Object.assign(marco.style, { left: r.x * 100 + "%", top: r.y * 100 + "%", width: r.w * 100 + "%", height: r.h * 100 + "%" });
  };
  img.onload = pinta;
  let ini = null;
  const pos = (ev) => { const b = img.getBoundingClientRect(); return [Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (ev.clientY - b.top) / b.height))]; };
  zona.addEventListener("pointerdown", (ev) => { ev.preventDefault(); zona.setPointerCapture(ev.pointerId); ini = pos(ev); r = { x: ini[0], y: ini[1], w: 0, h: 0 }; pinta(); });
  zona.addEventListener("pointermove", (ev) => {
    if (!ini) return;
    const [a, b] = pos(ev);
    r = { x: Math.min(a, ini[0]), y: Math.min(b, ini[1]), w: Math.abs(a - ini[0]), h: Math.abs(b - ini[1]) };
    pinta();
  });
  zona.addEventListener("pointerup", () => { ini = null; if (r && (r.w < 0.03 || r.h < 0.03)) { r = null; pinta(); } });
  const redondo = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 10000) / 10000]));
  const despues = () => { refrescar(); if (luegoMandar) mandarMapa(numero); };
  dialogo({ titulo: t("Recortar el mapa del {n}", { n: T.numTxt(numero) }), cuerpo, ancho: true, pie: [
    { texto: t("Imagen entera"), accion: (d) => { delete x.recorte; guardar(); d.cerrar(); despues(); } },
    { texto: t("Guardar"), clase: "acento", icono: "check", accion: (d) => {
      if (!r) { toast(t("Marca primero la parte del mapa.")); return; }
      x.recorte = redondo(r); guardar(); d.cerrar(); toast(t("Recorte guardado.")); despues();
    } },
  ] });
}

// ---------------------------------------------------------------- los mapas (imágenes)
async function abrirMapas() {
  const cuerpo = el(`<div class="terr-mapas"><p class="suave" style="margin-top:0">${esc(t("Añade las imágenes de los mapas (PNG o JPG) o la carpeta entera descargada del Drive en .zip. Por el nombre de cada imagen sé qué territorios trae: «28,29,30-1.png» es del 28, 29 y 30."))}</p>
    <div class="fila-botones" style="justify-content:flex-start"><button class="btn acento" data-a="anadir">${ico("subir")}<span>${esc(t("Añadir imágenes o .zip"))}</span></button></div>
    <p class="suave peq">${esc(t("Las imágenes se guardan solo en este dispositivo (en cada móvil u ordenador hay que añadirlas una vez). Qué territorios hay en cada una sí se comparte con En línea."))}</p>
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
        const nuevos = [...new Set(e.target.value.split(/[^0-9]+/).filter(Boolean).map(Number))];
        D().mapas[nombre] = nuevos; nuevos.forEach((n) => T.territorio(D(), n)); guardar();
      };
      $("button", f).onclick = async () => { delete D().mapas[nombre]; await Mapas.borrar(nombre).catch(() => {}); guardar(); pintar(); };
      lista.appendChild(f);
    }
  }
  $("[data-a=anadir]", cuerpo).onclick = async () => {
    const archivos = await elegirArchivo("image/*,.zip,application/zip", true);
    if (!archivos || !archivos.length) return;
    const fin = cargando(t("Guardando los mapas…"));
    let n = 0;
    try {
      const guardarUno = async (nombre, blob) => {
        const corto = nombre.split(/[\\/]/).pop();
        if (!/\.(png|jpe?g|webp|gif)$/i.test(corto) || corto.startsWith(".")) return;
        await Mapas.guardar(corto, blob);
        if (!D().mapas[corto]) D().mapas[corto] = T.numerosDeArchivo(corto);
        D().mapas[corto].forEach((k) => T.territorio(D(), k));
        n++;
      };
      for (const a of archivos) {
        if (/\.zip$/i.test(a.name) || a.type.includes("zip")) {
          for (const f of T.leerZip(await leerBytes(a))) {
            if (!/\.(png|jpe?g|webp|gif)$/i.test(f.nombre)) continue;
            const tipo = /\.png$/i.test(f.nombre) ? "image/png" : "image/jpeg";
            await guardarUno(f.nombre, new Blob([await f.bytes()], { type: tipo }));
          }
        } else await guardarUno(a.name, a);
      }
      guardar();
    } catch (e) { S.registrarError(e, "mapas"); toast(t("No he podido leer ese archivo."), { error: true }); }
    finally { fin(); }
    toast(t("{n} mapas guardados.", { n }));
    pintar();
  };
  pintar();
  dialogo({ titulo: t("Mapas"), cuerpo, ancho: true, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}

// ---------------------------------------------------------------- importar el S-13 de Word
async function importarS13() {
  const a = await elegirArchivo(".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  if (!a) return;
  if (!/\.docx$/i.test(a.name)) { mensaje(t("Importar el S-13"), t("Necesito el S-13 en Word (.docx). En el Drive: abre el documento y toca Archivo › Descargar › Microsoft Word.")); return; }
  const fin = cargando(t("Leyendo el S-13…"));
  try {
    const leido = await T.leerS13Docx(await leerBytes(a));
    if (!leido.lista.length) { mensaje(t("Importar el S-13"), t("No he encontrado territorios en ese documento. ¿Es el S-13?")); return; }
    const antes = D().lista.length;
    const nuevos = T.juntarS13(D(), leido);
    guardar();
    const desconocidos = [...new Set(leido.registros.map((r) => r.hermano).filter((n) => n && !T.esPrestado(n) && !hermanoDe(n)))];
    await mensaje(t("S-13 importado"), t("{t} territorios ({n} nuevos) y {r} entregas.", { t: leido.lista.length, n: D().lista.length - antes, r: nuevos })
      + (desconocidos.length ? "\n\n" + t("Estos nombres no están en Hermanos (se quedan tal cual): {l}", { l: desconocidos.slice(0, 12).join(", ") + (desconocidos.length > 12 ? "…" : "") }) : ""));
    refrescar();
  } catch (e) {
    S.registrarError(e, "importar S-13");
    mensaje(t("Importar el S-13"), t("No he podido leer ese documento."));
  } finally { fin(); }
}

// ---------------------------------------------------------------- S-13 en PDF
function abrirS13() {
  const hoy = L.hoyIso();
  const actual = T.anioServicio(hoy);
  const anios = new Set([actual]);
  for (const r of D().registros) if (r.asignado) anios.add(T.anioServicio(r.asignado));
  const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("El Registro de asignación de territorio con todo lo apuntado aquí, con el diseño del impreso. Ya no hace falta escribirlo a mano en el Drive."))}</p>
    <label class="campo" style="max-width:260px"><span>${esc(t("Año de servicio"))}</span><select></select></label></div>`);
  const sel = $("select", cuerpo);
  [...anios].sort((a, b) => b - a).forEach((a) => sel.appendChild(el(`<option value="${a}" ${a === actual ? "selected" : ""}>${T.textoAnio(a)}</option>`)));
  dialogo({ titulo: t("S-13"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Ver el S-13"), clase: "acento", icono: "pdf", accion: async (d) => {
    const anio = Number(sel.value);
    d.cerrar();
    const fin = cargando(t("Preparando el S-13…"));
    try {
      const PDF = await import("./pdfs.js");
      const bytes = await PDF.generarS13(T.filasS13(D(), anio), anio, { fechaTxt: T.fechaS13, congregacion: cfg().congregacion || "" });
      verPdf(bytes, `S-13 ${T.textoAnio(anio)}.pdf`, t("S-13 · {a}", { a: T.textoAnio(anio) }));
    } finally { fin(); }
  } }] });
}

// ---------------------------------------------------------------- opciones
function opciones() {
  const cuerpo = el(`<div><label class="campo" style="max-width:300px"><span>${esc(t("Avisarme cuando un territorio lleve fuera más de"))}</span><select></select></label></div>`);
  const sel = $("select", cuerpo);
  for (const m of [2, 3, 4, 6, 8, 12]) sel.appendChild(el(`<option value="${m}">${esc(t("{n} meses", { n: m }))}</option>`));
  sel.appendChild(el(`<option value="0">${esc(t("No avisarme"))}</option>`));
  sel.value = String(mesesAviso());
  sel.onchange = () => { cfg().terr_meses = Number(sel.value); S.guardar("cfg"); };
  const borrar = el(`<button class="btn enlace peligro peq" style="margin-top:14px">${esc(t("Borrar todos los territorios"))}</button>`);
  borrar.onclick = async () => {
    if (!(await confirmar(t("Borrar todos los territorios"), t("Se borran la lista, el historial y los mapas de este dispositivo. ¿Seguro?"), { si: t("Borrar"), peligro: true }))) return;
    S.datos.territorios = T.vacio(); guardar(); await Mapas.borrarTodos().catch(() => {});
    dlg.cerrar(); ir("territorios");
  };
  cuerpo.appendChild(borrar);
  const dlg = dialogo({ titulo: t("Opciones"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}

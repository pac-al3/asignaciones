// Servicios: oración, acomodador, micros, vídeo/audio, plataforma y lector de La Atalaya.
// Una tabla por mes como la de siempre (miércoles y sábado, la plataforma para toda la semana).
// Se planifican sin chocar con el programa de la reunión y sin repetir siempre los mismos.
import * as L from "./logica.js";
import * as S from "./store.js";
import * as PDF from "./pdfs.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast, menuOpciones, esMovil } from "./ui.js";
import { refrescar } from "./app.js";
import { verPdf } from "./hojitas.js";

const estado = { a: null, m: null };
let deshacer = null;
const cfg = () => S.datos.cfg;
const diaE = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 5);
const va = () => idiomaActual() === "va";
const PT = (k, largo = false) => L.puestoTxt(k, idiomaActual(), largo);
export const COLORES = { oracion: "#e39a9a", acomodador: "#93b6e0", micros: "#b9d9a6", audio: "#b7a9d8", plataforma: "#f6bb8c", atalaya: "#d9d9d9" };

function programaDe(mier) {
  const [a, m] = L.mesDeSemana(mier);
  return S.programa(a, m);
}
function semanaDe(mier) {
  const p = programaDe(mier);
  return p ? p.semanas.find((s) => s.fecha === mier) || null : null;
}
function mesesPosibles() {
  const set = new Set(S.meses().map(([a, m]) => `${a}-${m}`));
  for (const f of Object.keys(S.datos.servicios || {})) { const d = L.partes(f); set.add(`${d.a}-${d.m}`); }
  const hoy = L.partes(L.hoyIso());
  set.add(`${hoy.a}-${hoy.m}`);
  set.add(hoy.m === 12 ? `${hoy.a + 1}-1` : `${hoy.a}-${hoy.m + 1}`);
  return [...set].map((k) => k.split("-").map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}
function elegirMes() {
  const meses = mesesPosibles();
  if (estado.a === null) {
    const hoy = L.hoyIso(), h = L.partes(hoy);
    const quedan = L.miercolesServicios(h.a, h.m).some((f) => L.diaFinde(f, diaF()) >= hoy);
    [estado.a, estado.m] = quedan ? [h.a, h.m] : h.m === 12 ? [h.a + 1, 1] : [h.a, h.m + 1];
  }
  return meses;
}
const fechaReunion = (mier, cual) => {
  if (cual === "finde") return L.diaFinde(mier, diaF());
  const s = semanaDe(mier);
  return L.diaReunion(mier, s && s.visita, diaE());
};
/** «Miércoles 4», «MARTES 8» (visita), «Sábado 2 enero» (si cae en otro mes). */
function textoFecha(mier, cual, mesTabla) {
  const f = fechaReunion(mier, cual), d = L.partes(f);
  const dias = va() ? L.DIAS_VA : L.DIAS;
  const s = semanaDe(mier);
  let txt = `${L.may(dias[L.diaSemana(f)])} ${d.d}`;
  if (cual === "entre" && s && s.visita) txt = txt.toUpperCase();
  if (d.m !== mesTabla) txt += ` ${L.mesTxt(d.m, idiomaActual())}`;
  return txt;
}
function guardar() { S.guardar("servicios"); }
/** En pantalla, los nombres largos se acortan («S. Guillem»), sin cambiar el nombre guardado. */
function corto(nombre, max = 15) {
  const formas = L.formasCortas(nombre);
  return formas.find((f) => f.length <= max) || formas.at(-1);
}
const dosMeses = () => cfg().serv_meses !== 1;
const siguiente = ([a, m]) => (m === 12 ? [a + 1, 1] : [a, m + 1]);
/** Los meses que se ven (uno o dos seguidos). */
function mesesVisibles() {
  const p = [estado.a, estado.m];
  return dosMeses() ? [p, siguiente(p)] : [p];
}
const nombreMeses = () => mesesVisibles().map(([a, m]) => `${L.may(L.mesTxt(m, idiomaActual()))} ${a}`).join(" – ");

/** Nombres de un puesto. La oración de entre semana es la del programa de la reunión. */
function nombres(mier, cual, pu) {
  const sv = S.datos.servicios[mier] || {};
  if (cual === "entre" && pu === "oracion") {
    const s = semanaDe(mier);
    const ors = s ? [s.oracion_inicial || "", s.oracion_final || ""] : [];
    const guardadas = sv.oracion || [];
    return [0, 1].map((i) => ors[i] || guardadas[i] || "");
  }
  const r = cual === "semana" ? sv : L.reunionServicio(sv, cual);
  return r[pu] || [];
}
function poner(mier, cual, pu, i, v) {
  const sv = (S.datos.servicios[mier] ||= {});
  let r = sv;
  if (cual === "finde") r = (sv.finde ||= {});
  r[pu] ||= [];
  while (r[pu].length <= i) r[pu].push("");
  r[pu][i] = v;
  const h = v && L.buscarHermano(S.datos.hermanos, v), cap = L.capacidad(pu, i);
  if (h && (h.servicios || {})[cap] === undefined && L.puedeSerPuesto(h, cap) && !L.puedePuesto(h, cap)) { L.ponerPuesto(h, cap, true); S.guardar("hermanos"); }
  if (cual === "entre" && pu === "oracion") {
    const p = programaDe(mier), s = semanaDe(mier);
    if (p && s) { s[i === 0 ? "oracion_inicial" : "oracion_final"] = v; S.guardarPrograma(p); }
  }
  guardar();
}

// ---------------------------------------------------------------- página
export function paginaServicios(cont) {
  const meses = elegirMes();
  const { a, m } = estado;
  const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Servicios"))}</h1></div>
    <select style="width:auto;min-width:150px"></select>
    <div class="segmento"><button data-n="1">${esc(t("1 mes"))}</button><button data-n="2">${esc(t("2 meses"))}</button></div><div class="esp"></div>
    <button class="btn" data-a="quien">${ico("persona")}<span>${esc(t("Quién puede"))}</span></button>
    <button class="btn" data-a="limpiar">${ico("escoba")}<span>${esc(t("Limpiar"))}</span></button>
    ${deshacer ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}
    <button class="btn" data-a="pdf">${ico("imprimir")}<span>${esc(t("Ver, imprimir o compartir"))}</span></button>
    <button class="btn acento" data-a="rellenar">${ico("varita")}<span>${esc(dosMeses() ? t("Rellenar los 2 meses") : t("Rellenar mes"))}</span></button></div>`);
  const sel = $("select", barra);
  for (const [aa, mm] of meses) sel.appendChild(el(`<option value="${aa}-${mm}" ${aa === a && mm === m ? "selected" : ""}>${esc(L.may(L.mesTxt(mm, idiomaActual())))} ${aa}</option>`));
  sel.onchange = () => { [estado.a, estado.m] = sel.value.split("-").map(Number); deshacer = null; refrescar(); };
  $$("[data-n]", barra).forEach((b) => {
    b.classList.toggle("activa", (b.dataset.n === "2") === dosMeses());
    b.onclick = () => { cfg().serv_meses = Number(b.dataset.n); S.guardar("cfg"); refrescar(); };
  });
  $("[data-a=quien]", barra).onclick = quienPuede;
  $("[data-a=limpiar]", barra).onclick = limpiarMes;
  $("[data-a=pdf]", barra).onclick = verServicios;
  $("[data-a=rellenar]", barra).onclick = rellenarMes;
  if (deshacer) $("[data-a=deshacer]", barra).onclick = () => {
    S.datos.servicios = deshacer.servicios;
    for (const p of deshacer.programas) S.guardarPrograma(p);
    deshacer = null; guardar(); refrescar(); toast(t("Deshecho."));
  };
  cont.appendChild(barra);

  const n = L.cuantos(cfg());
  const nadie = L.CAPACIDADES.filter((pu) => (n[pu] ?? 1) > 0 && !S.datos.hermanos.lista.some((h) => L.puedePuesto(h, pu)));
  cont.appendChild(el(`<div class="info-serv">${ico("info")}<div>${esc(t("Toca un nombre para cambiarlo y la fecha para marcar una semana de asamblea. Quien tiene parte en la reunión no lleva vídeo/audio ni plataforma, y quien lleva micros no hace partes donde se usan."))}
    ${nadie.length ? `<div class="aviso-txt" style="margin-top:4px">${esc(t("Nadie puede hacer: {p}. Márcalo en «Quién puede».", { p: nadie.map((x) => PT(x, true)).join(", ") }))}</div>` : ""}</div></div>`));
  for (const [aa, mm] of mesesVisibles()) cont.appendChild(tablaMes(aa, mm));
}

function tablaMes(a, m) {
  const n = L.cuantos(cfg());
  const env = el(`<div class="tabla-serv-env"><table class="tabla-serv"><thead><tr>
    <th class="mes">${esc(L.mesTxt(m, idiomaActual()).toUpperCase())}</th>
    ${L.ORDEN_PUESTOS.map((pu) => `<th style="--c:${COLORES[pu]}">${esc(PT(pu).toUpperCase())}</th>`).join("")}</tr></thead><tbody></tbody></table></div>`);
  const tb = $("tbody", env);
  const hoy = L.hoyIso();
  const celda = (mier, cual, pu, extra = "") => {
    const td = el(`<td class="nombre-c" style="--c:${COLORES[pu]}" ${extra}></td>`);
    const lista = nombres(mier, cual, pu);
    const huecos = Math.max(cual === "entre" || cual === "finde" || cual === "semana" ? n[pu] : 0, lista.filter(Boolean).length);
    const s = semanaDe(mier);
    if (huecos > 1 && pu !== "oracion") td.classList.add("con-linea");
    for (let i = 0; i < Math.max(1, huecos); i++) {
      const nombre = (lista[i] || "").trim();
      let choque = nombre && cual !== "finde" ? L.choqueConReunion(nombre, s, pu) : null;
      const hh = nombre && pu === "acomodador" ? L.buscarHermano(S.datos.hermanos, nombre) : null;
      const noAcomoda = hh && !L.puedeSerPuesto(hh, "acomodador");
      if (noAcomoda && !(choque && choque.duro)) choque = { duro: true, rol: null };
      const etq = pu === "audio" ? `<small>${esc(PT(L.capacidad(pu, i)))}</small>` : "";
      const b = el(`<button type="button" class="n ${nombre ? "" : "vacia"} ${choque && choque.duro ? "choque" : ""}">${etq}${nombre ? esc(corto(nombre)) : "+"}</button>`);
      b.title = noAcomoda && !choque.rol ? t("Acomodador: solo siervos ministeriales y ancianos")
        : choque ? t("{n} tiene «{r}» esta semana", { n: nombre, r: L.rolTxt(choque.rol, idiomaActual()) })
        : `${nombre ? nombre + " · " : ""}${PT(L.capacidad(pu, i), true)} · ${textoFecha(mier, cual === "semana" ? "entre" : cual, m)}`;
      b.onclick = () => elegir(mier, cual, pu, i);
      td.appendChild(b);
    }
    return td;
  };
  for (const mier of L.miercolesServicios(a, m)) {
    const sv = S.datos.servicios[mier] || {};
    const pasada = L.diaFinde(mier, diaF()) < hoy;
    const filas = [el(`<tr class="${pasada ? "pasada" : ""}"></tr>`), el(`<tr class="fin-semana ${pasada ? "pasada" : ""}"></tr>`)];
    ["entre", "finde"].forEach((cual, k) => {
      const f = el(`<td class="fecha"><button type="button">${esc(textoFecha(mier, cual, m))}</button></td>`);
      $("button", f).onclick = () => menuSemana(mier);
      filas[k].appendChild(f);
    });
    if (sv.asamblea) {
      filas[0].appendChild(el(`<td class="nombre-c" style="--c:${COLORES.oracion}"></td>`));
      filas[0].appendChild(el(`<td class="asamblea" colspan="4" rowspan="2">${esc(sv.asamblea)}</td>`));
      filas[0].appendChild(el(`<td class="nombre-c vacia-c" style="--c:${COLORES.atalaya}"></td>`));
      filas[1].appendChild(el(`<td class="nombre-c" style="--c:${COLORES.oracion}"></td>`));
      filas[1].appendChild(el(`<td class="nombre-c vacia-c" style="--c:${COLORES.atalaya}"></td>`));
    } else {
      for (const pu of ["oracion", "acomodador", "micros", "audio"]) filas[0].appendChild(celda(mier, "entre", pu));
      filas[0].appendChild(celda(mier, "semana", "plataforma", 'rowspan="2"'));
      filas[0].appendChild(el(`<td class="nombre-c vacia-c" style="--c:${COLORES.atalaya}"></td>`));
      for (const pu of ["oracion", "acomodador", "micros", "audio", "atalaya"]) filas[1].appendChild(celda(mier, "finde", pu));
    }
    filas.forEach((f) => tb.appendChild(f));
  }
  return env;
}

async function menuSemana(mier) {
  const sv = S.datos.servicios[mier] || {};
  const opciones = sv.asamblea
    ? [{ valor: "quitar", icono: "reunion", color: "#2c5aa0", titulo: t("Hay reuniones esta semana"), texto: t("Quitar «{a}».", { a: sv.asamblea }) }]
    : [{ valor: "circuito", icono: "reunion", color: "#5b3a99", titulo: t("Asamblea de circuito"), texto: t("Esta semana no hay reuniones.") },
      { valor: "regional", icono: "reunion", color: "#5b3a99", titulo: t("Asamblea regional"), texto: t("Esta semana no hay reuniones.") }];
  opciones.push({ valor: "limpiar", icono: "escoba", color: "#5c6b73", titulo: t("Vaciar esta semana"), texto: t("Quita los nombres de las dos reuniones.") });
  const v = await menuOpciones(L.rangoSemana(mier, idiomaActual()), opciones);
  if (!v) return;
  const s2 = (S.datos.servicios[mier] ||= {});
  if (v === "quitar") delete s2.asamblea;
  else if (v === "circuito") s2.asamblea = va() ? "ASSEMBLEA DE CIRCUIT" : "ASAMBLEA DE CIRCUITO";
  else if (v === "regional") s2.asamblea = va() ? "ASSEMBLEA REGIONAL" : "ASAMBLEA REGIONAL";
  else if (v === "limpiar") {
    for (const pu of L.ORDEN_PUESTOS) if (pu !== "oracion") delete s2[pu];
    delete s2.oracion;
    delete s2.finde;
  }
  guardar();
  refrescar();
}

// ---------------------------------------------------------------- elegir a mano
function elegir(mier, cual, pu, i) {
  const s = semanaDe(mier);
  const sv = S.datos.servicios[mier] || {};
  const actual = (nombres(mier, cual, pu)[i] || "").trim();
  const fecha = cual === "semana" ? mier : fechaReunion(mier, cual);
  const uso = L.usoServicios(S.datos.servicios, diaF(), diaE()).filter((u) => !(u[3] === mier && u[1] === L.capacidad(pu, i) && u[4] === cual));
  const enEsta = new Set();
  if (pu === "oracion") nombres(mier, cual, "oracion").forEach((x, j) => { if (x && j !== i) enEsta.add(L.clave(x)); });
  else if (cual !== "semana") {
    for (const x of L.PUESTOS_REUNION[cual]) if (x !== "oracion" && x !== pu) nombres(mier, cual, x).forEach((y) => y && enEsta.add(L.clave(y)));
    (sv.plataforma || []).forEach((y) => y && enEsta.add(L.clave(y)));
    nombres(mier, cual, pu).forEach((y, j) => y && j !== i && enEsta.add(L.clave(y)));
  }
  const fc = (iso) => { const d = L.partes(iso); return `${d.d} ${L.mesTxt(d.m, idiomaActual()).slice(0, 3)}`; };
  const cap = L.capacidad(pu, i);
  const lista = S.datos.hermanos.lista.filter((h) => L.puedePuesto(h, cap)).map((h) => {
    const kk = L.clave(h.nombre);
    const suyos = uso.filter((u) => u[2] === kk);
    const choque = cual !== "finde" ? L.choqueConReunion(h.nombre, s, pu) : null;
    const estaSemana = suyos.filter((u) => u[3] === mier && u[1] !== "oracion");
    const cerca = suyos.some((u) => u[1] !== "oracion" && Math.abs(L.diasEntre(fecha, u[0])) < 14);
    let est = "libre";
    const info = [];
    if (enEsta.has(kk)) { est = "ocupado"; info.push(t("Ya tiene otro puesto en esta reunión")); }
    if (choque) { if (choque.duro) est = "ocupado"; else if (est === "libre") est = "cerca"; info.push(t("Esta semana tiene: {r}", { r: L.rolTxt(choque.rol, idiomaActual()) })); }
    if (estaSemana.length && pu !== "oracion") { if (est === "libre") est = "cerca"; info.push(t("Esta semana ya hace: {p}", { p: [...new Set(estaSemana.map((u) => PT(u[1], true)))].join(", ") })); }
    else if (cerca && est === "libre" && pu !== "oracion") est = "cerca";
    const ult = suyos.filter((u) => u[1] === cap && u[0] < fecha).sort((x, y) => (x[0] < y[0] ? 1 : -1))[0];
    info.push(ult ? t("Última vez: {f}", { f: fc(ult[0]) }) : t("Aún no lo ha hecho"));
    return { h, est, info, dias: ult ? L.diasEntre(ult[0], fecha) : 9999 };
  });
  const orden = { libre: 0, cerca: 1, ocupado: 2 };
  lista.sort((x, y) => orden[x.est] - orden[y.est] || y.dias - x.dias || x.h.nombre.localeCompare(y.h.nombre));
  const cuerpo = el(`<div><input type="search" placeholder="${esc(t("Buscar o escribir un nombre"))}" style="margin-bottom:8px">
    <div class="leyenda"><span><i class="punto libre"></i>${esc(t("Libre"))}</span><span><i class="punto cerca"></i>${esc(t("Ha servido hace poco o tiene algo"))}</span><span><i class="punto ocupado"></i>${esc(t("No puede esta vez"))}</span></div>
    <div class="res"></div></div>`);
  const res = $(".res", cuerpo), q = $("input", cuerpo);
  const pintar = () => {
    const txt = L.clave(q.value);
    res.innerHTML = "";
    const vis = lista.filter((x) => !txt || L.clave(x.h.nombre).includes(txt));
    for (const x of vis) {
      const b = el(`<button class="persona ${L.clave(actual) === L.clave(x.h.nombre) ? "actual" : ""}"><i class="punto ${x.est}"></i>
        <span><div class="t">${esc(x.h.nombre)}</div><div class="s">${esc(x.info.join(" · "))}</div></span></button>`);
      b.onclick = () => d.cerrar(x.h.nombre);
      res.appendChild(b);
    }
    const escrito = q.value.trim();
    if (escrito && !vis.some((x) => L.clave(x.h.nombre) === txt)) {
      const guardado = L.buscarHermano(S.datos.hermanos, escrito);
      const nombre = guardado ? guardado.nombre : L.capitalizar(escrito);
      const otro = el(`<button class="persona"><span style="width:10px"></span><span><div class="t">${esc(t("Usar «{n}»", { n: nombre }))}</div>
        <div class="s">${esc(guardado ? (L.puedeSerPuesto(guardado, cap) ? t("Está en Hermanos, pero no marcado para esto") : t("Acomodador: solo siervos ministeriales y ancianos")) : t("No está en Hermanos (por ejemplo, «S. Circuito»)"))}</div></span></button>`);
      otro.onclick = () => d.cerrar(nombre);
      res.appendChild(otro);
    }
    if (!res.children.length) res.appendChild(el(`<p class="suave">${esc(t("Nadie puede hacer este puesto. Márcalo en «Quién puede»."))}</p>`));
  };
  q.oninput = pintar;
  pintar();
  const pie = actual ? [{ texto: t("Dejar vacío"), clase: "peligro", accion: (dd) => dd.cerrar("") }] : [];
  const titulo = `${PT(cap, true)} · ${cual === "semana" ? L.rangoSemana(mier, idiomaActual()) : textoFecha(mier, cual, L.partes(mier).m)}`;
  const d = dialogo({ titulo, cuerpo, pie, alCerrar: (v) => {
    if (v === null || v === undefined) return;
    poner(mier, cual, pu, i, v);
    refrescar();
  } });
}

// ---------------------------------------------------------------- rellenar / limpiar
function copiaParaDeshacer(mierc) {
  const progs = [...new Set(mierc.map(programaDe).filter(Boolean))];
  return { servicios: JSON.parse(JSON.stringify(S.datos.servicios)), programas: JSON.parse(JSON.stringify(progs)) };
}
async function rellenarMes() {
  const mierc = mesesVisibles().flatMap(([a, m]) => L.miercolesServicios(a, m)).filter((f) => L.diaFinde(f, diaF()) >= L.hoyIso());
  if (!mierc.length) { toast(t("Este mes ya ha pasado.")); return; }
  deshacer = copiaParaDeshacer(mierc);
  // solo hermanos guardados en la app; quien ya hace un puesto en la tabla queda como que puede hacerlo
  if (L.aprenderPuestos(S.datos.hermanos, S.datos.servicios)) S.guardar("hermanos");
  const n = L.rellenarServicios(mierc, S.datos.servicios, semanaDe, S.datos.hermanos, cfg());
  for (const p of new Set(mierc.map(programaDe).filter(Boolean))) S.guardarPrograma(p);
  guardar();
  refrescar();
  toast(n ? t("He puesto {n} servicios sin chocar con la reunión.", { n }) : t("No había huecos que rellenar (o nadie puede hacerlos)."));
}
async function limpiarMes() {
  const mes = nombreMeses();
  if (!(await confirmar(t("Limpiar mes"), t("¿Quitar todos los servicios de {m}?\nLas oraciones de entre semana se quedan en el programa de la reunión.", { m: mes }), { si: t("Limpiar") }))) return;
  const mierc = mesesVisibles().flatMap(([a, m]) => L.miercolesServicios(a, m));
  deshacer = copiaParaDeshacer(mierc);
  for (const mier of mierc) {
    const sv = S.datos.servicios[mier];
    if (!sv) continue;
    for (const pu of L.ORDEN_PUESTOS) delete sv[pu];
    delete sv.finde;
  }
  guardar();
  refrescar();
}

// ---------------------------------------------------------------- quién puede (y cuántos hacen falta)
function quienPuede() {
  const n = L.cuantos(cfg());
  const cuerpo = el(`<div>
    <div style="font-weight:600;margin-bottom:6px">${esc(t("Cuántos en cada reunión"))}</div>
    <div class="rejilla serv-cuantos"></div>
    <p class="suave peq" style="margin:4px 0 0">${esc(t("Oración: 2. Vídeo/audio: 2 (uno al sonido y otro al vídeo)."))}</p>
    <label class="campo" style="max-width:220px;margin:10px 0 12px"><span>${esc(t("Día de la reunión del fin de semana"))}</span><select class="dia"></select></label>
    <p class="suave peq" style="margin:0 0 8px">${esc(t("Toca una casilla para marcarla o quitarla. Acomodador: solo siervos ministeriales y ancianos."))}</p>
    <div class="carta tabla-resp"><table><thead><tr><th>${esc(t("Nombre"))}</th>${L.CAPACIDADES.map((pu) => `<th>${esc(PT(pu, true))}</th>`).join("")}</tr></thead><tbody></tbody></table></div></div>`);
  const zc = $(".serv-cuantos", cuerpo);
  for (const pu of ["acomodador", "micros", "plataforma", "atalaya"]) {
    const c = el(`<label class="campo"><span>${esc(PT(pu, true))}</span><input type="number" min="0" max="4" value="${n[pu]}"></label>`);
    $("input", c).onchange = (e) => { cfg().puestos2 = { ...(cfg().puestos2 || {}), [pu]: Math.max(0, Math.min(4, Number(e.target.value) || 0)) }; S.guardar("cfg"); };
    zc.appendChild(c);
  }
  const sd = $(".dia", cuerpo);
  const dias = va() ? L.DIAS_VA : L.DIAS;
  [5, 6].forEach((d) => sd.appendChild(el(`<option value="${d}" ${d === diaF() ? "selected" : ""}>${esc(L.may(dias[d]))}</option>`)));
  sd.onchange = () => { cfg().dia_finde = Number(sd.value); S.guardar("cfg"); };
  const tb = $("tbody", cuerpo);
  const hs = S.datos.hermanos.lista.filter((h) => !h.situacion && (h.sexo === "H" || Object.values(h.servicios || {}).some(Boolean)))
    .sort((x, y) => x.nombre.localeCompare(y.nombre));
  for (const h of hs) {
    const tr = el(`<tr><td>${esc(h.nombre)}</td></tr>`);
    for (const pu of L.CAPACIDADES) {
      const td = el(`<td class="c"></td>`);
      if (!L.puedeSerPuesto(h, pu)) { td.className = "c no"; td.textContent = "—"; td.title = t("Solo siervos ministeriales y ancianos"); tr.appendChild(td); continue; }
      const pintar = () => { const si = L.puedePuesto(h, pu); td.className = "c " + (si ? "si" : "no"); td.textContent = si ? "✓" : "○"; };
      pintar();
      td.onclick = () => { L.ponerPuesto(h, pu, !L.puedePuesto(h, pu)); S.guardar("hermanos"); pintar(); };
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  }
  if (!hs.length) tb.appendChild(el(`<tr><td colspan="8" class="suave">${esc(t("Aún no hay hermanos en la lista."))}</td></tr>`));
  dialogo({ titulo: t("Quién puede"), cuerpo, ancho: true, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}

// ---------------------------------------------------------------- compartir (PDF como la tabla, o texto)
function textoMes() {
  const lineas = [`*${t("Servicios")} · ${nombreMeses()}*`];
  for (const [a, m] of mesesVisibles()) for (const mier of L.miercolesServicios(a, m)) {
    const sv = S.datos.servicios[mier] || {};
    if (sv.asamblea) { lineas.push(`\n*${textoFecha(mier, "entre", m)} – ${textoFecha(mier, "finde", m)}*: ${sv.asamblea}`); continue; }
    const pl = (sv.plataforma || []).filter(Boolean);
    for (const cual of ["entre", "finde"]) {
      const trozos = L.PUESTOS_REUNION[cual].map((pu) => {
        if (pu === "audio") return nombres(mier, cual, pu).map((x, i) => (x ? `${PT(L.capacidad(pu, i), true)}: ${x}` : "")).filter(Boolean).join("\n");
        const ns = nombres(mier, cual, pu).filter(Boolean);
        return ns.length ? `${PT(pu, true)}: ${ns.join(", ")}` : "";
      }).filter(Boolean);
      if (cual === "entre" && pl.length) trozos.push(`${PT("plataforma", true)}: ${pl.join(", ")}`);
      if (trozos.length) lineas.push(`\n*${textoFecha(mier, cual, m)}*\n${trozos.join("\n")}`);
    }
  }
  return lineas.join("\n");
}
/** Un solo botón: vista previa del PDF con Imprimir, Descargar, Compartir y el texto para WhatsApp. */
async function verServicios() {
  const bytes = await pdfServicios();
  const textoWa = {
    texto: t("Texto para WhatsApp"), icono: "whatsapp", accion: async () => {
      const txt = textoMes();
      if (navigator.share && esMovil()) { try { await navigator.share({ text: txt }); return; } catch { /* cancelado */ } }
      try { await navigator.clipboard.writeText(txt); toast(t("Texto copiado. Pégalo en WhatsApp.")); }
      catch { window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank"); }
    },
  };
  verPdf(bytes, `${t("Servicios")} ${nombreMeses()}.pdf`, `${t("Servicios")} · ${nombreMeses()}`, [textoWa]);
}
const hex = (lib, h) => lib.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
async function pdfServicios() {
  const meses = mesesVisibles();
  const { lib, doc, F } = await PDF.prepararDoc(`${t("Servicios")} ${nombreMeses()}`);
  const W = 595, H = 842, M = 24;
  // columnas: fecha, oración (más ancha: dos nombres) y el resto
  const anchoF = 92, pesos = { oracion: 1.3, acomodador: 1, micros: 1, audio: 1, plataforma: 1, atalaya: 1 };
  const base = (W - 2 * M - anchoF) / Object.values(pesos).reduce((x, y) => x + y, 0);
  const ancho = Object.fromEntries(L.ORDEN_PUESTOS.map((pu) => [pu, base * pesos[pu]]));
  const xDe = {};
  let xx = M + anchoF;
  for (const pu of L.ORDEN_PUESTOS) { xDe[pu] = xx; xx += ancho[pu]; }
  const semanas = meses.reduce((n, [a, m]) => n + L.miercolesServicios(a, m).length, 0);
  const cabH = 34, hueco = 16;
  // los dos meses en una hoja si la letra sale grande; si no, cada mes en su hoja
  let filaH = Math.min(56, Math.floor((H - 2 * M - meses.length * (cabH + hueco)) / (semanas * 2)));
  const unaPorHoja = meses.length > 1 && filaH < 38;
  if (unaPorHoja) filaH = Math.min(64, Math.floor((H - 2 * M - cabH) / (2 * Math.max(...meses.map(([a, m]) => L.miercolesServicios(a, m).length)))));
  const negro = lib.rgb(0.08, 0.08, 0.08), blanco = lib.rgb(1, 1, 1);
  const anchoTxt = (txt, f, tam) => f.widthOfTextAtSize(txt, tam);
  const caja = (pg, x, y, w, h, color) => pg.drawRectangle({ x, y, width: w, height: h, color: color ? hex(lib, color) : blanco, borderColor: negro, borderWidth: 1 });
  const texto = (pg, txt, f, tam, x, y, w) => pg.drawText(txt, { x: x + (w - anchoTxt(txt, f, tam)) / 2, y, size: tam, font: f, color: negro });
  // cada nombre en una línea; si es largo se acorta («S. Guillem») sin cambiarlo; varios nombres, separados por una línea
  const ajustar = (nn, tam, w) => {
    for (const f of L.formasCortas(nn)) if (anchoTxt(f, F.N, tam) <= w) return [f, tam];
    const f = L.formasCortas(nn).at(-1);
    let ts = tam;
    while (ts > 7 && anchoTxt(f, F.N, ts) > w) ts -= 0.25;
    return [f, ts];
  };
  const nombresEn = (pg, ns, x, y, w, h, conLinea = true) => {
    const lista = ns.filter((v, i) => v || ns.length > 1);
    if (!lista.some(Boolean)) return;
    const partes = lista.length;
    const paso = h / partes;
    const tam = Math.min(13, paso * 0.62);
    lista.forEach((nn, k) => {
      const yy = y + h - paso * (k + 1);
      if (conLinea && k > 0) pg.drawLine({ start: { x, y: yy + paso }, end: { x: x + w, y: yy + paso }, thickness: 0.8, color: negro });
      if (!nn) return;
      const [f, ts] = ajustar(nn, tam, w - 8);
      texto(pg, f, F.N, ts, x, yy + paso / 2 - ts * 0.35, w);
    });
  };
  let pg = doc.addPage([W, H]);
  let y = H - M;
  for (const [aa, mm] of meses) {
    if (unaPorHoja && y < H - M) { pg = doc.addPage([W, H]); y = H - M; }
    caja(pg, M, y - cabH, anchoF, cabH, null);
    texto(pg, L.mesTxt(mm, idiomaActual()).toUpperCase(), F.B, 14.5, M, y - cabH / 2 - 5, anchoF);
    for (const pu of L.ORDEN_PUESTOS) {
      caja(pg, xDe[pu], y - cabH, ancho[pu], cabH, COLORES[pu]);
      const tt = PT(pu).toUpperCase();
      let tam = 12;
      while (tam > 8 && anchoTxt(tt, F.B, tam) > ancho[pu] - 6) tam -= 0.5;
      texto(pg, tt, F.B, tam, xDe[pu], y - cabH / 2 - tam * 0.35, ancho[pu]);
    }
    y -= cabH;
    for (const mier of L.miercolesServicios(aa, mm)) {
      const sv = S.datos.servicios[mier] || {};
      const yTop = y;
      ["entre", "finde"].forEach((cual, k) => {
        const yy = yTop - (k + 1) * filaH;
        caja(pg, M, yy, anchoF, filaH, null);
        const ft = textoFecha(mier, cual, mm);
        let tam = 13;
        while (tam > 8 && anchoTxt(ft, F.N, tam) > anchoF - 10) tam -= 0.5;
        pg.drawText(ft, { x: M + 5, y: yy + filaH / 2 - tam * 0.35, size: tam, font: F.N, color: negro });
        caja(pg, xDe.oracion, yy, ancho.oracion, filaH, COLORES.oracion);
        caja(pg, xDe.atalaya, yy, ancho.atalaya, filaH, COLORES.atalaya);
        if (sv.asamblea) return;
        nombresEn(pg, nombres(mier, cual, "oracion"), xDe.oracion, yy, ancho.oracion, filaH, false);
        if (cual === "finde") nombresEn(pg, nombres(mier, "finde", "atalaya"), xDe.atalaya, yy, ancho.atalaya, filaH);
        for (const pu of ["acomodador", "micros", "audio"]) {
          caja(pg, xDe[pu], yy, ancho[pu], filaH, COLORES[pu]);
          nombresEn(pg, nombres(mier, cual, pu), xDe[pu], yy, ancho[pu], filaH);
        }
      });
      if (sv.asamblea) {
        const w4 = ancho.acomodador + ancho.micros + ancho.audio + ancho.plataforma;
        caja(pg, xDe.acomodador, yTop - 2 * filaH, w4, 2 * filaH, null);
        texto(pg, sv.asamblea, F.B, 12.5, xDe.acomodador, yTop - filaH - 4.5, w4);
      } else {
        caja(pg, xDe.plataforma, yTop - 2 * filaH, ancho.plataforma, 2 * filaH, COLORES.plataforma);
        nombresEn(pg, nombres(mier, "semana", "plataforma"), xDe.plataforma, yTop - 2 * filaH, ancho.plataforma, 2 * filaH);
      }
      y = yTop - 2 * filaH;
    }
    y -= hueco;
  }
  return await doc.save();
}

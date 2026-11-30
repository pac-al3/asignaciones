// Servicios: audio/vídeo, plataforma, micrófonos, acomodadores y lector de La Atalaya.
// Se planifican sin chocar con el programa de la reunión y sin repetir siempre los mismos.
import * as L from "./logica.js";
import * as S from "./store.js";
import * as PDF from "./pdfs.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast, menuOpciones, compartir, esMovil } from "./ui.js";
import { refrescar } from "./app.js";
import { verPdf } from "./hojitas.js";

const estado = { a: null, m: null };
let deshacer = null;
const cfg = () => S.datos.cfg;
const diaE = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 6);
const conFinde = () => cfg().finde !== false;
const PT = (k) => L.puestoTxt(k, idiomaActual());

function semanaDe(mier) {
  const [a, m] = L.mesDeSemana(mier);
  const p = S.programa(a, m);
  return p ? p.semanas.find((s) => s.fecha === mier) || null : null;
}
function mesesPosibles() {
  const set = new Set(S.meses().map(([a, m]) => `${a}-${m}`));
  for (const f of Object.keys(S.datos.servicios || {})) { const [a, m] = L.mesDeSemana(f); set.add(`${a}-${m}`); }
  const hoy = L.partes(L.hoyIso());
  set.add(`${hoy.a}-${hoy.m}`);
  set.add(hoy.m === 12 ? `${hoy.a + 1}-1` : `${hoy.a}-${hoy.m + 1}`);
  return [...set].map((k) => k.split("-").map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}
function elegirMes() {
  const meses = mesesPosibles();
  if (estado.a === null) {
    const hoy = L.hoyIso(), h = L.partes(hoy);
    const quedan = L.miercolesDelMes(h.a, h.m).some((f) => L.diaFinde(f, diaF()) >= hoy);
    const sig = h.m === 12 ? [h.a + 1, 1] : [h.a, h.m + 1];
    [estado.a, estado.m] = quedan ? [h.a, h.m] : sig;
  }
  return meses;
}
const fechaReunion = (mier, cual) => {
  if (cual === "finde") return L.diaFinde(mier, diaF());
  const s = semanaDe(mier);
  return L.diaReunion(mier, s && s.visita, diaE());
};
function tituloReunion(mier, cual) {
  const f = L.partes(fechaReunion(mier, cual));
  const dias = idiomaActual() === "va" ? L.DIAS_VA : L.DIAS;
  return `${L.may(dias[L.diaSemana(fechaReunion(mier, cual))])} ${f.d}`;
}
function guardar() { S.guardar("servicios"); }

// ---------------------------------------------------------------- página
export function paginaServicios(cont) {
  const meses = elegirMes();
  const { a, m } = estado;
  const n = L.cuantos(cfg());
  const barra = el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Servicios"))}</h1></div>
    <select style="width:auto;min-width:150px"></select><div class="esp"></div>
    <button class="btn" data-a="quien">${ico("persona")}<span>${esc(t("Quién puede"))}</span></button>
    <button class="btn" data-a="limpiar">${ico("escoba")}<span>${esc(t("Limpiar mes"))}</span></button>
    <button class="btn" data-a="compartir">${ico("compartir")}<span>${esc(t("Compartir"))}</span></button>
    ${deshacer ? `<button class="btn" data-a="deshacer">${ico("deshacer")}<span>${esc(t("Deshacer"))}</span></button>` : ""}
    <button class="btn acento" data-a="rellenar">${ico("varita")}<span>${esc(t("Rellenar mes"))}</span></button></div>`);
  const sel = $("select", barra);
  for (const [aa, mm] of meses) sel.appendChild(el(`<option value="${aa}-${mm}" ${aa === a && mm === m ? "selected" : ""}>${esc(L.may(L.mesTxt(mm, idiomaActual())))} ${aa}</option>`));
  sel.onchange = () => { [estado.a, estado.m] = sel.value.split("-").map(Number); deshacer = null; refrescar(); };
  $("[data-a=quien]", barra).onclick = quienPuede;
  $("[data-a=limpiar]", barra).onclick = limpiarMes;
  $("[data-a=compartir]", barra).onclick = compartirMes;
  $("[data-a=rellenar]", barra).onclick = rellenarMes;
  if (deshacer) $("[data-a=deshacer]", barra).onclick = () => {
    S.datos.servicios = deshacer; deshacer = null; guardar(); refrescar(); toast(t("Deshecho."));
  };
  cont.appendChild(barra);

  const nadie = Object.keys(L.PUESTOS).filter((pu) => n[pu] > 0 && (pu !== "atalaya" || conFinde())
    && !S.datos.hermanos.lista.some((h) => L.puedePuesto(h, pu)));
  cont.appendChild(el(`<div class="carta pad info-serv"><div>${ico("info")}</div><div>${esc(t("Se tiene en cuenta el programa de «Reunión»: quien tiene parte no lleva audio/vídeo ni plataforma, y quien lleva micrófonos no hace Perlas, «¿Qué dirías?», el Estudio ni las partes de Vida cristiana con micrófonos."))}
    ${nadie.length ? `<div class="aviso-txt" style="margin-top:6px">${esc(t("Nadie puede hacer: {p}. Márcalo en «Quién puede».", { p: nadie.map(PT).join(", ") }))}</div>` : ""}</div></div>`));

  const hoy = L.hoyIso();
  for (const mier of L.miercolesDelMes(a, m)) {
    const sv = S.datos.servicios[mier] || {};
    const s = semanaDe(mier);
    const pasada = L.diaFinde(mier, diaF()) < hoy;
    const caja = el(`<div class="carta semana serv-semana" style="${pasada ? "opacity:.6" : ""}"><h3>${esc(L.rangoSemana(mier, idiomaActual()))}
      ${s && s.visita ? `<span class="chip">${esc(t("Visita del superintendente"))}</span>` : ""}</h3><div class="serv-reuniones"></div></div>`);
    const zona = $(".serv-reuniones", caja);
    for (const cual of conFinde() ? ["entre", "finde"] : ["entre"]) {
      const r = L.reunionServicio(sv, cual);
      const bloque = el(`<div class="serv-reunion"><div class="serv-tit">${esc(tituloReunion(mier, cual))}
        <span class="suave peq">${esc(cual === "entre" ? t("Entre semana") : t("Fin de semana"))}</span></div></div>`);
      for (const pu of L.PUESTOS_REUNION[cual]) {
        const tiene = (r[pu] || []).filter(Boolean).length;
        const huecos = Math.max(n[pu], tiene);
        if (!huecos) continue;
        const fila = el(`<div class="serv-fila"><div class="serv-etq">${esc(PT(pu))}</div><div class="serv-nombres"></div></div>`);
        for (let i = 0; i < huecos; i++) {
          const nombre = ((r[pu] || [])[i] || "").trim();
          const choque = cual === "entre" && nombre ? L.choqueConReunion(nombre, s, pu) : null;
          const b = el(`<button type="button" class="elegir ${choque && choque.duro ? "choque" : ""}">${nombre
            ? `<span class="nom">${esc(nombre)}</span>` : `<span class="nom vacio-txt">${esc(t("Elegir…"))}</span>`}<span class="flecha">▾</span></button>`);
          if (choque) b.title = t("Esta semana tiene: {r}", { r: L.rolTxt(choque.rol, idiomaActual()) });
          b.onclick = () => elegir(mier, cual, pu, i);
          $(".serv-nombres", fila).appendChild(b);
          if (choque && choque.duro) fila.appendChild(el(`<div class="serv-aviso">${esc(t("{n} tiene «{r}» esta semana", { n: nombre, r: L.rolTxt(choque.rol, idiomaActual()) }))}</div>`));
        }
        bloque.appendChild(fila);
      }
      zona.appendChild(bloque);
    }
    cont.appendChild(caja);
  }
}

// ---------------------------------------------------------------- elegir a mano
function elegir(mier, cual, pu, i) {
  const s = semanaDe(mier);
  const sv = (S.datos.servicios[mier] ||= {});
  if (cual === "finde") sv.finde ||= {};
  const r = cual === "entre" ? sv : sv.finde;
  const actual = ((r[pu] || [])[i] || "").trim();
  const fecha = fechaReunion(mier, cual);
  const uso = L.usoServicios(S.datos.servicios, diaF(), diaE());
  const enEsta = new Set(L.PUESTOS_REUNION[cual].flatMap((x) => (r[x] || []).filter((nn, j) => nn && !(x === pu && j === i)).map(L.clave)));
  const fc = (iso) => { const d = L.partes(iso); return `${d.d} ${L.mesTxt(d.m, idiomaActual()).slice(0, 3)}`; };
  const lista = S.datos.hermanos.lista.filter((h) => L.puedePuesto(h, pu)).map((h) => {
    const kk = L.clave(h.nombre);
    const suyos = uso.filter((u) => u[2] === kk && !(u[3] === mier && u[4] === cual && u[1] === pu));
    const choque = cual === "entre" ? L.choqueConReunion(h.nombre, s, pu) : null;
    const otraReunion = suyos.find((u) => u[3] === mier);
    const cerca = suyos.filter((u) => Math.abs(L.diasEntre(fecha, u[0])) < 14 && u[3] !== mier);
    let est = "libre";
    const info = [];
    if (enEsta.has(kk)) { est = "ocupado"; info.push(t("Ya tiene otro puesto en esta reunión")); }
    if (choque) { if (choque.duro) est = "ocupado"; else if (est === "libre") est = "cerca"; info.push(t("Esta semana tiene: {r}", { r: L.rolTxt(choque.rol, idiomaActual()) })); }
    if (otraReunion) { if (est === "libre") est = "cerca"; info.push(t("Ya sirve en la otra reunión: {p}", { p: PT(otraReunion[1]) })); }
    if (cerca.length && est === "libre") { est = "cerca"; }
    const ult = suyos.filter((u) => u[1] === pu && u[0] < fecha).sort((x, y) => (x[0] < y[0] ? 1 : -1))[0];
    const ultCual = suyos.filter((u) => u[0] < fecha).sort((x, y) => (x[0] < y[0] ? 1 : -1))[0];
    if (ult) info.push(t("Última vez en {p}: {f}", { p: PT(pu), f: fc(ult[0]) }));
    else info.push(t("Aún no ha hecho {p}", { p: PT(pu) }));
    if (ultCual && ultCual !== ult && Math.abs(L.diasEntre(fecha, ultCual[0])) < 14) info.push(t("{p} el {f}", { p: PT(ultCual[1]), f: fc(ultCual[0]) }));
    const dias = ult ? L.diasEntre(ult[0], fecha) : 9999;
    return { h, est, info, dias };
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
    if (q.value.trim() && !vis.some((x) => L.clave(x.h.nombre) === txt)) {
      const otro = el(`<button class="persona"><span style="width:10px"></span><span><div class="t">${esc(t("Usar «{n}»", { n: q.value.trim() }))}</div></span></button>`);
      otro.onclick = () => d.cerrar(L.capitalizar(q.value.trim()));
      res.appendChild(otro);
    }
    if (!res.children.length) res.appendChild(el(`<p class="suave">${esc(t("Nadie puede hacer este puesto. Márcalo en «Quién puede»."))}</p>`));
  };
  q.oninput = pintar;
  pintar();
  const pie = actual ? [{ texto: t("Dejar vacío"), clase: "peligro", accion: (dd) => dd.cerrar("") }] : [];
  const d = dialogo({ titulo: `${PT(pu)} · ${tituloReunion(mier, cual)}`, cuerpo, pie, alCerrar: (v) => {
    if (v === null || v === undefined) return;
    r[pu] ||= [];
    while (r[pu].length <= i) r[pu].push("");
    r[pu][i] = v;
    guardar();
    refrescar();
  } });
}

// ---------------------------------------------------------------- rellenar / limpiar
async function rellenarMes() {
  const mierc = L.miercolesDelMes(estado.a, estado.m).filter((f) => L.diaFinde(f, diaF()) >= L.hoyIso());
  if (!mierc.length) { toast(t("Este mes ya ha pasado.")); return; }
  deshacer = JSON.parse(JSON.stringify(S.datos.servicios));
  const n = L.rellenarServicios(mierc, S.datos.servicios, semanaDe, S.datos.hermanos, cfg());
  guardar();
  refrescar();
  toast(n ? t("He puesto {n} servicios sin chocar con la reunión.", { n }) : t("No había huecos que rellenar (o nadie puede hacerlos)."));
}
async function limpiarMes() {
  const mes = `${L.may(L.mesTxt(estado.m, idiomaActual()))} ${estado.a}`;
  if (!(await confirmar(t("Limpiar mes"), t("¿Quitar todos los servicios de {m}?", { m: mes }), { si: t("Limpiar") }))) return;
  deshacer = JSON.parse(JSON.stringify(S.datos.servicios));
  for (const mier of L.miercolesDelMes(estado.a, estado.m)) {
    const sv = S.datos.servicios[mier];
    if (!sv) continue;
    for (const pu of L.PUESTOS_REUNION.entre) delete sv[pu];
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
    <label class="check" style="margin:8px 0"><input type="checkbox" class="finde" ${conFinde() ? "checked" : ""}> ${esc(t("Planificar también la reunión del fin de semana"))}</label>
    <label class="campo" style="max-width:220px;margin-bottom:12px"><span>${esc(t("Día del fin de semana"))}</span><select class="dia"></select></label>
    <p class="suave peq" style="margin:0 0 8px">${esc(t("Toca una casilla para marcarla o quitarla."))}</p>
    <div class="carta tabla-resp"><table><thead><tr><th>${esc(t("Nombre"))}</th>${Object.keys(L.PUESTOS).map((pu) => `<th>${esc(PT(pu))}</th>`).join("")}</tr></thead><tbody></tbody></table></div></div>`);
  const zc = $(".serv-cuantos", cuerpo);
  for (const pu of Object.keys(L.PUESTOS)) {
    const c = el(`<label class="campo"><span>${esc(PT(pu))}</span><input type="number" min="0" max="6" value="${n[pu]}"></label>`);
    $("input", c).onchange = (e) => { cfg().puestos = { ...(cfg().puestos || {}), [pu]: Math.max(0, Math.min(6, Number(e.target.value) || 0)) }; S.guardar("cfg"); };
    zc.appendChild(c);
  }
  $(".finde", cuerpo).onchange = (e) => { cfg().finde = e.target.checked; S.guardar("cfg"); };
  const sd = $(".dia", cuerpo);
  const dias = idiomaActual() === "va" ? L.DIAS_VA : L.DIAS;
  [5, 6].forEach((d) => sd.appendChild(el(`<option value="${d}" ${d === diaF() ? "selected" : ""}>${esc(L.may(dias[d]))}</option>`)));
  sd.onchange = () => { cfg().dia_finde = Number(sd.value); S.guardar("cfg"); };
  const tb = $("tbody", cuerpo);
  const hs = S.datos.hermanos.lista.filter((h) => !h.situacion && (h.sexo === "H" || Object.values(h.servicios || {}).some(Boolean)))
    .sort((x, y) => x.nombre.localeCompare(y.nombre));
  for (const h of hs) {
    const tr = el(`<tr><td>${esc(h.nombre)}</td></tr>`);
    for (const pu of Object.keys(L.PUESTOS)) {
      const td = el(`<td class="c"></td>`);
      const pintar = () => { const si = L.puedePuesto(h, pu); td.className = "c " + (si ? "si" : "no"); td.textContent = si ? "✓" : "○"; };
      pintar();
      td.onclick = () => { L.ponerPuesto(h, pu, !L.puedePuesto(h, pu)); S.guardar("hermanos"); pintar(); };
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  }
  if (!hs.length) tb.appendChild(el(`<tr><td colspan="6" class="suave">${esc(t("Aún no hay hermanos en la lista."))}</td></tr>`));
  dialogo({ titulo: t("Quién puede"), cuerpo, ancho: true, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}

// ---------------------------------------------------------------- compartir (texto o PDF)
function filasMes() {
  const filas = [];
  for (const mier of L.miercolesDelMes(estado.a, estado.m)) {
    const sv = S.datos.servicios[mier] || {};
    for (const cual of conFinde() ? ["entre", "finde"] : ["entre"]) {
      const r = L.reunionServicio(sv, cual);
      filas.push({ mier, cual, titulo: tituloReunion(mier, cual), r });
    }
  }
  return filas;
}
function columnas() {
  const n = L.cuantos(cfg());
  return Object.keys(L.PUESTOS).filter((pu) => (pu !== "atalaya" || conFinde())
    && (n[pu] > 0 || filasMes().some((f) => (f.r[pu] || []).some(Boolean))));
}
function textoMes() {
  const cols = columnas();
  const mes = `${L.may(L.mesTxt(estado.m, idiomaActual()))} ${estado.a}`;
  const lineas = [`*${t("Servicios")} · ${mes}*`];
  for (const f of filasMes()) {
    const trozos = cols.filter((pu) => L.PUESTOS_REUNION[f.cual].includes(pu)).map((pu) => {
      const ns = (f.r[pu] || []).filter(Boolean);
      return ns.length ? `${PT(pu)}: ${ns.join(", ")}` : "";
    }).filter(Boolean);
    if (trozos.length) lineas.push(`\n*${f.titulo}*\n${trozos.join("\n")}`);
  }
  return lineas.join("\n");
}
async function compartirMes() {
  const v = await menuOpciones(t("Compartir"), [
    { valor: "pdf", icono: "pdf", color: "#2e6b78", titulo: t("PDF para el tablón"), texto: t("Una tabla con todo el mes, para imprimir o enviar.") },
    { valor: "texto", icono: "whatsapp", color: "#2c7a4b", titulo: t("Texto para WhatsApp"), texto: t("Para pegarlo en el grupo.") },
  ]);
  if (v === "texto") {
    const txt = textoMes();
    if (navigator.share && esMovil()) { try { await navigator.share({ text: txt }); return; } catch { /* cancelado */ } }
    try { await navigator.clipboard.writeText(txt); toast(t("Texto copiado. Pégalo en WhatsApp.")); }
    catch { window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank"); }
  } else if (v === "pdf") {
    const bytes = await pdfMes();
    verPdf(bytes, `${t("Servicios")} ${L.may(L.mesTxt(estado.m, idiomaActual()))} ${estado.a}.pdf`, t("Servicios"));
  }
}
async function pdfMes() {
  const mes = `${L.may(L.mesTxt(estado.m, idiomaActual()))} ${estado.a}`;
  const { lib, doc, F } = await PDF.prepararDoc(`${t("Servicios")} ${mes}`);
  const cols = columnas();
  const W = 842, H = 595, M = 36;
  const gris = lib.rgb(0.42, 0.42, 0.4), tinta = lib.rgb(0.12, 0.14, 0.16), azul = lib.rgb(0.17, 0.35, 0.63), linea = lib.rgb(0.88, 0.86, 0.82);
  let pg = doc.addPage([W, H]);
  const anchoFecha = 120, anchoCol = (W - 2 * M - anchoFecha) / cols.length;
  const encajar = (txt, font, tam, ancho) => { while (tam > 6 && font.widthOfTextAtSize(txt, tam) > ancho) tam -= 0.5; return tam; };
  const cabecera = () => {
    const cong = cfg().congregacion ? `${t("Congregación {c}", { c: cfg().congregacion })} · ` : "";
    pg.drawText(`${t("Servicios")} · ${mes}`, { x: M, y: H - M - 10, size: 18, font: F.B, color: tinta });
    pg.drawText(cong + t("Audio / vídeo, plataforma y micrófonos"), { x: M, y: H - M - 28, size: 10, font: F.N, color: gris });
    let x = M + anchoFecha;
    const y = H - M - 54;
    for (const pu of cols) {
      const tt = PT(pu);
      pg.drawText(tt, { x: x + 4, y, size: encajar(tt, F.S, 10, anchoCol - 8), font: F.S, color: azul });
      x += anchoCol;
    }
    pg.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 1, color: azul });
    return y - 22;
  };
  let y = cabecera();
  let mierAnt = null;
  for (const f of filasMes()) {
    const alto = 18 * Math.max(1, ...cols.map((pu) => (f.r[pu] || []).filter(Boolean).length));
    if (y - alto < M) { pg = doc.addPage([W, H]); y = cabecera(); mierAnt = null; }
    if (mierAnt && mierAnt !== f.mier) { pg.drawLine({ start: { x: M, y: y + 13 }, end: { x: W - M, y: y + 13 }, thickness: 0.8, color: linea }); }
    mierAnt = f.mier;
    pg.drawText(f.titulo, { x: M, y, size: 11, font: F.S, color: tinta });
    let x = M + anchoFecha;
    for (const pu of cols) {
      const ns = L.PUESTOS_REUNION[f.cual].includes(pu) ? (f.r[pu] || []).filter(Boolean) : [];
      ns.forEach((nn, j) => pg.drawText(nn, { x: x + 4, y: y - j * 15, size: encajar(nn, F.N, 10.5, anchoCol - 8), font: F.N, color: tinta }));
      if (!L.PUESTOS_REUNION[f.cual].includes(pu)) pg.drawText("—", { x: x + 4, y, size: 10, font: F.N, color: gris });
      x += anchoCol;
    }
    y -= alto + 6;
  }
  return await doc.save();
}

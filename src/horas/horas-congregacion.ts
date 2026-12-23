// 1.0.156 «Horas» de la congregación: quién ha informado cada mes, las horas de los precursores y los totales.
import type { Hermano } from "../../tipos/dominio.js";
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as N from "../datos/nube.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, toast, type Dialogo } from "../comun/ui.js";
import { ir, refrescar } from "../app.js";
import * as G from "../comun/grupos-logica.js";
import { grupos } from "../predicacion/ppoc-logica.js";
import { servidorHoras } from "../datos/nube-horas.js";
import * as H from "./horas-logica.js";
import { rico, nombreMes, tituloMes, nombreServicio, navMes, contador, casillas, cuantoDura, opcionesServicio, copiar } from "./piezas.js";

type Filtro = "todos" | "faltan" | "prec";
let mes = "", filtro: Filtro = "todos", busca = "";
const datos = () => S.datos.horas;
const de = (h: Hermano, m = mes): H.Informe => datos().meses[m]?.[L.clave(h.nombre)] || {};
const dicho = (h: Hermano) => de(h).p !== undefined;

function cambio(fn: () => void, texto = "") {
  const antes = JSON.stringify(datos());
  fn();
  S.guardar("horas");
  refrescar();
  if (texto) toast(texto, { accion: { texto: t("Deshacer"), fn: () => { S.datos.horas = H.normalizarCongregacion(JSON.parse(antes)); S.guardar("horas"); refrescar(); } } });
}

export function paginaHoras(cont: HTMLElement) {
  mes ||= H.mesInforme(L.hoyIso());
  cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Horas"))}</h1><span class="suave peq">${esc(t("Quién ha informado cada mes y las horas de los precursores"))}</span></div></div>`));
  const hs = G.enCongregacion(S.datos.hermanos.lista).filter(H.esPublicador);
  if (!hs.length) {
    const v = el(`<div class="carta vacio"><h2>${esc(t("Aún no hay hermanos"))}</h2><p>${esc(t("Añádelos primero en Hermanos y aquí apuntarás su informe de cada mes."))}</p><button class="btn acento">${ico("hermanos")}<span>${esc(t("Ir a Hermanos"))}</span></button></div>`);
    $("button", v).onclick = () => ir("hermanos");
    cont.appendChild(v);
    return;
  }
  const c = el(`<div class="hr hr-cong"></div>`);
  if (N.activo() && servidorHoras() === "falta") c.appendChild(el(`<div class="hr-banda" data-b="servidor">${ico("info")}<p>${esc(t("De momento, lo que apuntes aquí se queda en este dispositivo: falta poner al día el servidor de Atril."))}</p></div>`));
  const lista = el(`<div class="hr-grupos"></div>`);
  c.append(resumen(hs), filtros(() => pintarLista(lista, hs)), lista);
  pintarLista(lista, hs);
  cont.appendChild(c);
}

function resumen(hs: Hermano[]) {
  const r = H.totales(datos(), hs.map((h) => h.nombre), mes), faltan = r.total - r.informados;
  const c = el(`<section class="carta hr-c hr-mes"><div class="hr-top"><div>
      <div class="hr-gran"><b>${r.informados}</b><span>${esc(t("de {n} han informado", { n: r.total }))}</span></div>
      <div class="hr-barra"><i style="width:${r.informados / r.total * 100}%"></i></div>
      <p class="hr-msg">${rico(faltan ? (faltan === 1 ? t("Falta **1 informe**.") : t("Faltan **{n} informes**.", { n: faltan })) : t("**Ya están todos** los informes de este mes."))}</p></div>
    <div class="hr-acc"><button type="button" class="btn acento" data-a="totales">${ico("copia")}<span>${esc(t("Copiar los totales"))}</span></button>
      <button type="button" class="btn" data-a="faltan" ${faltan ? "" : "disabled"}>${ico("lista")}<span>${esc(t("Copiar quién falta"))}</span></button></div></div>
    <div class="hr-tot"></div></section>`);
  c.prepend(navMes(mes, (m) => { mes = m; refrescar(); }));
  const filas = [["pub", t("Publicadores"), r.pub], ["aux", t("Auxiliares"), r.aux], ["reg", t("Regulares"), r.reg]] as const;
  for (const [k, nombre, x] of filas) $(".hr-tot", c).appendChild(el(`<div data-t="${k}"><small>${esc(nombre)}</small><b>${x.n}</b><span>${esc([k === "pub" ? "" : t("{n} horas", { n: x.horas }), x.cursos === 1 ? t("1 curso") : t("{n} cursos", { n: x.cursos })].filter(Boolean).join(" · "))}</span></div>`));
  $("[data-a=totales]", c).onclick = () => copiar([t("Informe de {m}", { m: tituloMes(mes).toLowerCase() }),
    ...filas.map(([k, nombre, x]) => `${nombre}: ${x.n}${k === "pub" ? "" : ` · ${t("Horas")}: ${x.horas}`} · ${t("Cursos bíblicos")}: ${x.cursos}`),
    ...(faltan ? [t("Faltan {n} informes.", { n: faltan })] : [])].join("\n"), t("Totales copiados."));
  $("[data-a=faltan]", c).onclick = () => copiar([t("Faltan por informar en {m}", { m: nombreMes(mes) }), ...porGrupo(hs.filter((h) => !dicho(h))).map(([g, xs]) => `${nombreGrupo(g)}: ${xs.map((h) => h.nombre).join(", ")}`)].join("\n"), t("Lista copiada."));
  return c;
}
const nombreGrupo = (g: number) => (g ? t("Grupo {n}", { n: g }) : grupos(S.datos.cfg).n ? t("Sin grupo") : t("Publicadores"));
function porGrupo(hs: Hermano[]): Array<[number, Hermano[]]> {
  const m = new Map<number, Hermano[]>();
  for (const h of hs) { const g = G.suGrupo(S.datos.cfg, h); m.set(g, [...(m.get(g) || []), h]); }
  return [...m].sort(([a], [b]) => (a || 99) - (b || 99));
}
function filtros(pintar: () => void) {
  const c = el(`<div class="hr-filtros"><div class="segmento">${([["todos", t("Todos")], ["faltan", t("Faltan")], ["prec", t("Precursores")]] as const).map(([k, n]) => `<button type="button" data-v="${k}" class="${filtro === k ? "activa" : ""}">${esc(n)}</button>`).join("")}</div>
    <input type="search" placeholder="${esc(t("Buscar"))}" aria-label="${esc(t("Buscar"))}" value="${esc(busca)}"></div>`);
  for (const b of c.querySelectorAll("button")) b.onclick = () => { filtro = b.dataset.v as Filtro; for (const x of c.querySelectorAll("button")) x.classList.toggle("activa", x === b); pintar(); };
  $("input", c).oninput = (e: Event) => { busca = (e.target as HTMLInputElement).value; pintar(); };
  return c;
}
function pintarLista(lista: HTMLElement, hs: Hermano[]) {
  lista.innerHTML = "";
  const q = L.clave(busca);
  const ver = hs.filter((h) => (!q || L.clave(h.nombre).includes(q)) && (filtro === "todos" || (filtro === "faltan" ? !dicho(h) : H.servicioDe(datos(), h.nombre, mes) !== "pub")));
  if (!ver.length) lista.appendChild(el(`<div class="carta vacio"><p>${esc(q ? t("No hay nadie con ese nombre.") : filtro === "faltan" ? t("No falta nadie.") : t("Este mes no hay precursores. Toca un nombre para poner qué hace."))}</p></div>`));
  for (const [g, xs] of porGrupo(ver)) {
    const todos = hs.filter((h) => G.suGrupo(S.datos.cfg, h) === g);
    const c = el(`<section class="carta hr-c hr-grupo"><header><h2>${esc(nombreGrupo(g))}</h2><span class="suave peq">${esc(t("{n} de {m}", { n: todos.filter(dicho).length, m: todos.length }))}</span></header></section>`);
    for (const h of xs) c.appendChild(fila(h));
    lista.appendChild(c);
  }
}
function fila(h: Hermano) {
  const e = de(h), s = H.servicioDe(datos(), h.nombre, mes), prec = s !== "pub";
  const sub = [prec ? nombreServicio(s) : "", e.p === false ? t("No participó") : "", e.c ? (e.c === 1 ? t("1 curso") : t("{n} cursos", { n: e.c })) : "", e.de === "suyo" ? t("lo ha enviado") : "", e.n ? t("con nota") : ""].filter(Boolean).join(" · ");
  const f = el(`<div class="hr-pers ${e.p ? "si" : e.p === false ? "no" : ""}"><button type="button" class="hr-check" aria-pressed="${!!e.p}" aria-label="${esc(t("{n}: participó", { n: h.nombre }))}">${ico(e.p === false ? "mas1" : "check")}</button>
    <button type="button" class="hr-nom"><b>${esc(h.nombre)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</button>${prec ? `<label class="hr-hs"><input type="number" min="0" max="999" inputmode="numeric" value="${e.h ?? ""}" aria-label="${esc(t("Horas de {n}", { n: h.nombre }))}"><span>h</span></label>` : ""}</div>`);
  $(".hr-check", f).onclick = () => cambio(() => {
    if (!e.p) { H.apuntar(datos(), h.nombre, mes, { p: true }); return; }
    H.apuntar(datos(), h.nombre, mes, { p: undefined });
  });
  $(".hr-nom", f).onclick = () => ficha(h);
  if (prec) $("input", f).onchange = (ev: Event) => {
    const x = (ev.target as HTMLInputElement).value;
    // que al pasar al siguiente con el tabulador no se pierda el sitio
    const n = [...document.querySelectorAll<HTMLInputElement>(".hr-hs input")].indexOf(ev.target as HTMLInputElement);
    setTimeout(() => {
      const enfocado = [...document.querySelectorAll<HTMLInputElement>(".hr-hs input")].indexOf(document.activeElement as HTMLInputElement);
      cambio(() => H.apuntar(datos(), h.nombre, mes, x === "" ? { h: undefined } : { h: Math.max(0, Math.min(999, Math.floor(Number(x)))), p: Number(x) > 0 ? true : e.p }));
      if (enfocado >= 0 && enfocado !== n) document.querySelectorAll<HTMLInputElement>(".hr-hs input")[enfocado]?.focus();
    });
  };
  return f;
}

/** El informe de una persona: qué servicio hace, si participó, horas, cursos y nota. */
function ficha(h: Hermano) {
  const e = de(h), s0 = H.servicioDe(datos(), h.nombre, mes);
  let s = s0, solo = s0 === "pub" || s0 === "aux15" || s0 === "aux30", p = e.p, horas = e.h, cursos = e.c || 0;
  const c = el(`<div class="hr-hoja"><h3>${esc(t("Informe de {m}", { m: tituloMes(mes).toLowerCase() }))}</h3></div>`), zh = el(`<div></div>`), zs = el(`<div></div>`);
  const pintarHoras = () => { zh.innerHTML = ""; if (s !== "pub") zh.appendChild(contador(t("Horas"), horas || 0, 999, (n) => { horas = n; })); };
  const pintarSolo = () => { zs.innerHTML = ""; if (s !== s0) zs.appendChild(cuantoDura(mes, solo, (v) => { solo = v; })); };
  c.append(casillas([{ v: "si", t: t("Participó") }, { v: "no", t: t("No participó") }, { v: "", t: t("Aún no lo sé") }], p === undefined ? "" : p ? "si" : "no", (v) => { p = v === "" ? undefined : v === "si"; }, "tres"),
    zh, contador(t("Cursos bíblicos"), cursos, 50, (n) => { cursos = n; }),
    el(`<h3>${esc(t("Qué hace"))}</h3>`), casillas(opcionesServicio(), s, (v) => { s = v; solo = v === "aux15" || v === "aux30"; pintarHoras(); pintarSolo(); }, "dos"), zs,
    el(`<label class="hr-campo">${esc(t("Nota (opcional)"))}<input type="text" data-c="n" maxlength="120" value="${esc(e.n || "")}"></label>`));
  pintarHoras();
  const ult = Array.from({ length: 6 }, (_, i) => H.sumaMes(mes, i - 5));
  c.appendChild(el(`<div class="hr-ult"><h3>${esc(t("Los últimos 6 meses"))}</h3><div>${ult.map((m) => { const x = de(h, m); return `<span class="${x.p ? "si" : x.p === false ? "no" : ""}"><small>${esc(nombreMes(m).slice(0, 3))}</small><b>${x.p ? (x.h === undefined ? "✓" : `${x.h} h`) : x.p === false ? t("No") : "–"}</b></span>`; }).join("")}</div></div>`));
  if (s0 === "reg") {
    const a = H.anioDe(datos(), h.nombre, mes), dif = a.horas - a.toca, { a0 } = H.anioServicio(mes);
    c.appendChild(el(`<p class="hr-anio">${rico(t("Año de servicio {a}: **{h}**", { a: `${a0}-${a0 + 1}`, h: `${a.horas} h` }))} ${esc(t("de {n} h", { n: H.HORAS_ANIO }))} · ${esc(dif >= 0 ? t("va bien") : t("le faltan {n} h para ir al día", { n: -dif }))}</p>`));
  }
  dialogo({ titulo: h.nombre, cuerpo: c, clase: "hr-dlg sin-foco", pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d: Dialogo) => {
    const nota = ($("[data-c=n]", c) as HTMLInputElement).value.trim();
    d.cerrar();
    cambio(() => {
      if (s !== s0) H.ponerServicio(datos(), h.nombre, mes, s, solo);
      const n: Partial<H.Informe> = { p: p === undefined && (cursos || horas) ? true : p, c: cursos, h: s === "pub" ? undefined : horas, n: nota || undefined } as Partial<H.Informe>;
      if (p !== undefined || cursos || horas || nota || Object.keys(e).length) H.apuntar(datos(), h.nombre, mes, n);
    }, t("Guardado."));
  } }] });
}

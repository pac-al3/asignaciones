// Inicio: de un vistazo, la próxima reunión, lo que falta por hacer y los atajos.
import * as L from "./logica.js";
import * as S from "./store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $ } from "./ui.js";
import { ir, veo, perfil, misTareas } from "./app.js";
import { abrirRecordatorios, pendientes, semanaQueViene } from "./recordatorios.js";
import { hojitaHecha } from "./hojitas.js";
import { tardeCuantos, mesesAviso, faltaReservarVisita, reservarVisita } from "./territorios.js";
import * as T from "./terr.js";
import { quienSoy, loQueMeToca, elegirQuienSoy } from "./yo.js";

const cfg = () => S.datos.cfg;
const diaE = () => Number(cfg().dia_reunion ?? 2);
const diaF = () => Number(cfg().dia_finde ?? 5);
const DIAS_ES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const DIAS_VA = ["dilluns", "dimarts", "dimecres", "dijous", "divendres", "dissabte", "diumenge"];

/** El miércoles (clave) de la próxima reunión que aún no ha pasado. */
function proximaSemana(hoy) {
  let mier = Sem.miercolesDe(hoy);
  for (let i = 0; i < 4; i++, mier = L.masDias(mier, 7)) {
    if (Sem.asamblea(mier)) continue;
    if (L.diaFinde(mier, diaF()) >= hoy) return mier;
  }
  return Sem.miercolesDe(L.masDias(hoy, 7));
}
function fechaEntre(mier) {
  return Sem.visita(mier) ? L.masDias(mier, -1) : L.masDias(mier, diaE() - 2);
}
function diaTxt(iso) {
  const d = L.partes(iso), va = idiomaActual() === "va";
  const dia = (va ? DIAS_VA : DIAS_ES)[L.diaSemana(iso)];
  return va ? `${dia} ${d.d} ${L.deMes(d.m, "va")}` : `${dia} ${d.d} de ${L.mesTxt(d.m, "es")}`;
}
function cuandoTxt(iso, hoy) {
  const n = L.diasEntre(hoy, iso);
  if (n === 0) return t("hoy");
  if (n === 1) return t("mañana");
  return t("en {n} días", { n });
}
function saludo() {
  const h = new Date().getHours();
  return h < 13 ? t("Buenos días") : h < 20 ? t("Buenas tardes") : t("Buenas noches");
}

/** Lo que falta en las próximas cuatro semanas. */
function porHacer(hoy) {
  const items = [];
  // programa del mes que viene
  const { a, m, d } = L.partes(hoy);
  const [sa, sm] = m === 12 ? [a + 1, 1] : [a, m + 1];
  const dondePrograma = veo("reunion") && perfil() !== "hojitas" ? "reunion" : veo("hojitas") ? "hojitas" : "servicios";
  const txtProg = perfil() === "servicios" ? t("El PDF que prepara el hermano de la reunión: así nadie tiene servicio la semana que tiene parte.")
    : perfil() === "hojitas" ? t("El PDF con los nombres: salen las hojitas y los recordatorios.") : t("Así lo tienes listo con tiempo.");
  const conReunion = ["reunion", "hojitas", "servicios"].some(veo);
  if (conReunion && !S.programa(a, m)) items.push({ paso: "programa", corto: t("Falta {m}", { m: L.mesTxt(m, idiomaActual()) }), boton: t("Añadir el programa"), ico: "reunion", color: "#2c5aa0", pag: dondePrograma, tit: t("Añade el programa de {m}", { m: L.mesTxt(m, idiomaActual()) }), txt: txtProg, fn: () => ir(dondePrograma) });
  else if (conReunion && d >= 12 && !S.programa(sa, sm)) items.push({ paso: "programa", corto: t("Falta {m}", { m: L.mesTxt(sm, idiomaActual()) }), boton: t("Añadir el programa"), ico: "reunion", color: "#2c5aa0", pag: dondePrograma, tit: t("Añade el programa de {m}", { m: L.mesTxt(sm, idiomaActual()) }), txt: txtProg, fn: () => ir(dondePrograma) });
  // partes sin nadie
  let partes = 0, serv = 0;
  for (let i = 0; i < 4; i++) {
    const mier = L.masDias(Sem.miercolesDe(hoy), 7 * i);
    if (Sem.asamblea(mier) || L.diaFinde(mier, diaF()) < hoy) continue;
    const s = Sem.semanaDe(mier);
    if (s) for (const [dic, k, rol] of L.huecos(s, true)) if (rol !== "oracion" && !(dic[k] || "").trim()) partes++;
    const sv = S.datos.servicios[mier] || {};
    for (const pu of L.PUESTOS_SEMANA) {
      if (pu === "atalaya" && sv.sin_atalaya) continue;
      const ns = sv[pu] || [];
      for (let j = 0; j < (L.cuantos(cfg())[pu] ?? 1); j++) if (!(ns[j] || "").trim()) serv++;
    }
  }
  if (partes && veo("reunion") && perfil() !== "hojitas") items.push({ paso: "programa", n: partes, corto: t("{n} sin nadie", { n: partes }), boton: t("Rellenar la reunión"), pag: "reunion", ico: "varita", color: "#a8770f", tit: t("Faltan {n} partes por asignar", { n: partes }), txt: t("En las próximas semanas. «Rellenar» lo hace por ti."), fn: () => ir("reunion") });
  if (serv && veo("servicios")) items.push({ paso: "servicios", n: serv, corto: t("{n} sin nadie", { n: serv }), boton: t("Rellenar servicios"), pag: "servicios", ico: "servicios", color: "#2e6b78", tit: t("Faltan {n} servicios", { n: serv }), txt: t("Acomodadores, micros, vídeo, sonido…"), fn: () => ir("servicios") });
  if (veo("hojitas")) {
    // hojitas sin mandar de las reuniones de las próximas 3 semanas
    let nh = 0;
    const lim = L.masDias(hoy, 21);
    for (const p of S.todosLosProgramas()) for (const x of L.aAsignaciones(p, p.idioma || "es")) {
      const f = L.diaReunion(x.fecha, x.visita, diaE());
      if (f >= hoy && f <= lim && !hojitaHecha(x)) nh++;
    }
    if (nh) items.push({ paso: "hojitas", n: nh, corto: t("{n} por mandar", { n: nh }), boton: t("Mandar hojitas"), pag: "hojitas", ico: "hojitas", color: "#2c7a4b", tit: t("{n} hojitas por mandar", { n: nh }), txt: t("De las próximas tres semanas."), fn: () => ir("hojitas") });
  }
  const rec = veo("hojitas") ? pendientes(semanaQueViene(hoy)) : 0;
  if (rec) items.push({ paso: "recordatorios", n: rec, corto: t("{n} por mandar", { n: rec }), boton: t("Mandar recordatorios"), pag: "hojitas", ico: "whatsapp", color: "#2c7a4b", tit: t("{n} recordatorios por mandar", { n: rec }), txt: t("Para la semana que viene."), fn: () => abrirRecordatorios() });
  if (veo("territorios")) {
    const n = tardeCuantos(hoy);
    if (faltaReservarVisita(hoy)) items.push({ paso: "territorios", corto: t("Apartar para la visita"), boton: t("Apartar territorios"), pag: "territorios", ico: "estrella", color: "#5b3a99", tit: t("Aparta dos territorios para la visita"), txt: t("Para el superintendente y su esposa."), fn: () => reservarVisita() });
    if (n) items.push({ paso: "territorios", n, corto: t("{n} fuera hace tiempo", { n }), boton: t("Ver cuáles son"), pag: "territorios", ico: "mapa", color: "#6b4f2a", tit: (n === 1 ? t("Un territorio lleva más de {m} meses", { m: mesesAviso() }) : t("{n} territorios llevan más de {m} meses", { n, m: mesesAviso() })), txt: t("Quizá toque preguntar cómo van."), fn: () => ir("territorios", "tarde") });
  }
  if (!S.datos.hermanos.lista.length) items.unshift({ paso: "hermanos", boton: t("Añadir hermanos"), pag: "hermanos", ico: "hermanos", color: "#5b3a99", tit: t("Añade a los hermanos"), txt: t("Es lo primero: con ellos se reparte todo."), fn: () => ir("hermanos") });
  return items;
}

/** Los pasos de la semana (solo los de las tareas que haces), con lo que falta en cada uno. */
const PASOS = [
  { k: "hermanos", tit: "Hermanos", ico: "hermanos", color: "#a8456f", pag: "hermanos", ve: () => !S.datos.hermanos.lista.length },
  { k: "programa", tit: "Programa", ico: "reunion", color: "#2c5aa0", pag: "reunion", ve: () => ["reunion", "hojitas", "servicios"].some(veo) },
  { k: "servicios", tit: "Servicios", ico: "servicios", color: "#a8770f", pag: "servicios", ve: () => veo("servicios") },
  { k: "hojitas", tit: "Hojitas", ico: "hojitas", color: "#2c7a4b", pag: "hojitas", ve: () => veo("hojitas") },
  { k: "recordatorios", tit: "Recordatorios", ico: "campana", color: "#1f8a5b", pag: "hojitas", ve: () => veo("hojitas") },
  { k: "territorios", tit: "Territorios", ico: "mapa", color: "#8a5a2b", pag: "territorios", ve: () => veo("territorios") },
];
function pasosDeLaSemana(items) {
  return PASOS.filter((p) => p.ve()).map((p) => ({ ...p, tit: t(p.tit), pag: p.k === "programa" && !veo("reunion") ? (veo("hojitas") ? "hojitas" : "servicios") : p.pag,
    items: items.filter((it) => it.paso === p.k) }));
}
/** Para los números del menú: lo que falta en cada apartado (n si se puede contar, si no «•»). */
export function pendientesPorPagina() {
  const r = {};
  try {
    for (const it of porHacer(L.hoyIso())) {
      if (!it.pag) continue;
      const x = r[it.pag] || (r[it.pag] = { n: 0, algo: false });
      x.algo = true; if (it.paso !== "recordatorios") x.n += it.n || 0;   // los recordatorios van en su paso, no en el número de Hojitas
    }
  } catch (e) { S.registrarError(e, "pendientes del menú"); }
  return r;
}

export function paginaInicio(cont) {
  const hoy = L.hoyIso();
  const id = idiomaActual();
  const mier = proximaSemana(hoy);
  const fE = fechaEntre(mier), fF = L.diaFinde(mier, diaF());
  const proxima = fE >= hoy ? fE : fF;
  const evs = Sem.eventosSemana(mier).map(Sem.nombreEvento);

  // ---- 1.0.75 «Esta semana»: la próxima reunión y los pasos que faltan, en un solo sitio
  const items = porHacer(hoy);
  const pasos = pasosDeLaSemana(items);
  const listos = pasos.filter((p) => !p.items.length).length;
  const sig = items[0];
  const g = el(`<div class="ini-grid sem-grid"></div>`);
  cont.appendChild(g);
  const sem = el(`<section class="sem-hero">
    <div class="sem-arr"><div class="sem-txt"><div class="sem-saludo">${esc(saludo())}</div>
      <h1>${esc(t("Próxima reunión"))}: ${esc(diaTxt(proxima))}</h1>
      <div class="sem-sub">${esc(cuandoTxt(proxima, hoy))} · ${esc(L.rangoSemana(mier, id))}${evs.length ? ` · <b>${esc(evs.join(", "))}</b>` : ""}</div></div>
      ${pasos.length ? `<div class="sem-listo" title="${esc(t("Listo esta semana"))}"><div class="sem-anillo" style="--p:${Math.round(100 * listos / pasos.length)}"><span>${listos}/${pasos.length}</span></div>
        <small>${esc(t("listo"))}</small></div>` : ""}</div>
    <div class="sem-pasos n${pasos.length}"></div>
    <div class="sem-sig"></div></section>`);
  for (const p of pasos) {
    const hecho = !p.items.length, ahora = !hecho && p.items.includes(sig);
    const b = el(`<button class="sem-paso ${hecho ? "ok" : ahora ? "ahora" : "falta"}" data-paso="${p.k}" style="--c:${p.color}">
      <span class="sem-paso-t"><span class="sem-ico">${ico(p.ico)}</span><span>${esc(p.tit)}</span></span>
      <span class="sem-estado">${hecho ? `${ico("hecho")}${esc(t("Al día"))}` : esc(p.items[0].corto || p.items[0].tit)}</span>
      ${ahora ? `<span class="sem-ir">${esc(p.items[0].boton || t("Ir"))} ›</span>` : ""}</button>`);
    b.onclick = hecho ? () => ir(p.pag) : p.items[0].fn;
    $(".sem-pasos", sem).appendChild(b);
  }
  const caja = $(".sem-sig", sem);
  if (sig) {
    caja.appendChild(el(`<p><b>${esc(t("Siguiente paso"))}:</b> ${esc(sig.tit)}.${sig.txt ? " " + esc(sig.txt) : ""}</p>`));
    const b = el(`<button class="btn sem-btn">${esc(sig.boton || t("Ir"))}</button>`);
    b.onclick = sig.fn;
    caja.appendChild(b);
  } else caja.appendChild(el(`<p class="sem-todo">${ico("hecho")}<span><b>${esc(t("Todo al día"))}</b> · ${esc(t("No falta nada en las próximas semanas."))}</span></p>`));
  g.appendChild(sem);

  // ---- lo que me toca a mí (si sé quién eres entre los hermanos)
  if (S.datos.hermanos.lista.length) g.appendChild(cajaLoQueTeToca(hoy));

  // ---- el detalle de la semana, plegado (en el ordenador, abierto)
  const plegable = el(`<details class="ini-detalle" ${window.matchMedia("(min-width: 861px)").matches ? "open" : ""}><summary>${esc(t("Ver la semana: partes, servicios y eventos"))}</summary></details>`);
  const rejilla = el(`<div class="inicio-rejilla"><div class="col"></div><div class="col"></div></div>`);
  const [izq, der] = rejilla.children;
  plegable.appendChild(rejilla);
  g.appendChild(plegable);

  // ---- las partes de esa semana, por salas
  const tarjetaPartes = () => {
    const s = Sem.semanaDe(mier);
    const sem = el(`<section class="carta pad ini-semana"><div class="ini-cab"><h2>${ico("reunion")} ${esc(t("Partes de esa semana"))}</h2>
      <span class="suave peq">${esc(L.rangoSemana(mier, id))}</span></div><div class="ini-cuerpo"></div>
      <div class="ini-pie"><button class="btn peq" data-a="ver">${esc(veo("hojitas") && perfil() === "hojitas" ? t("Ver hojitas") : t("Ver la reunión"))} ${ico("der")}</button></div></section>`);
    const cuerpo = $(".ini-cuerpo", sem);
    if (!s) cuerpo.appendChild(el(`<p class="suave">${esc(t("Aún no hay programa para esta semana."))}</p>`));
    else {
      if (s.presidente) cuerpo.appendChild(el(`<div class="ini-presi">${ico("persona")}<span class="suave">${esc(t("Presidente"))}</span><b>${esc(s.presidente)}</b></div>`));
      const asigs = L.aAsignaciones(Sem.programaDe(mier), id).filter((x) => x.fecha === mier);
      const sala = (k, titulo) => {
        const xs = asigs.filter((x) => x.sala === k);
        if (!xs.length) return;
        const bloque = el(`<div class="ini-sala ${k === "A" ? "aux" : ""}"><div class="ini-sala-tit">${esc(titulo)}</div></div>`);
        if (k === "A") bloque.appendChild(el(`<div class="ini-presi ini-conse">${ico("persona")}<span class="suave">${esc(t("Consejero"))}</span>${s.consejero ? `<b>${esc(s.consejero)}</b>` : `<span class="falta">${esc(t("Sin asignar"))}</span>`}</div>`));
        for (const x of xs) bloque.appendChild(el(`<div class="ini-fila"><span class="ini-num">${x.parte}</span><span class="ini-que">${esc(x.intervencion || "")}</span>
          <span class="ini-quien">${x.estudiante ? esc(x.estudiante) : `<span class="falta">${esc(t("Sin asignar"))}</span>`}${x.ayudante ? `<span class="ini-ayu">${esc(t("con"))} ${esc(x.ayudante)}</span>` : ""}</span></div>`));
        cuerpo.appendChild(bloque);
      };
      sala("P", t("Sala principal"));
      sala("A", t("Sala auxiliar"));
      if (!asigs.length) cuerpo.appendChild(el(`<p class="suave">${esc(t("Aún no hay nadie asignado."))}</p>`));
    }
    $("[data-a=ver]", sem).onclick = () => ir(perfil() === "hojitas" ? "hojitas" : "reunion");
    return sem;
  };

  // ---- servicios de esa semana
  const tarjetaServicios = () => {
    const sv = S.datos.servicios[mier];
    const cs = el(`<section class="carta pad ini-serv"><div class="ini-cab"><h2>${ico("servicios")} ${esc(t("Servicios de esa semana"))}</h2></div><div class="ini-cuerpo"></div>
      ${veo("servicios") ? `<div class="ini-pie"><button class="btn peq">${esc(t("Ver servicios"))} ${ico("der")}</button></div>` : ""}</section>`);
    const cuerpo = $(".ini-cuerpo", cs);
    if (Sem.asamblea(mier)) cuerpo.appendChild(el(`<p><b>${esc(Sem.asamblea(mier))}</b></p>`));
    else if (!sv) cuerpo.appendChild(el(`<p class="suave">${esc(t("Aún no hay servicios para esta semana."))}</p>`));
    else {
      const quien = (pu, i) => ((sv[pu] || [])[i] || "").trim();
      const fin = sv.finde || {};
      const filasS = [
        [t("Oración de inicio"), [(sv.oracion || [])[0], (fin.oracion || [])[0]].filter(Boolean)],
        [t("Oración de conclusión"), [(sv.oracion || [])[1], (fin.oracion || [])[1]].filter(Boolean)],
        [t("Acomodadores"), [quien("acomodador", 0), quien("acomodador", 1)]],
        [t("Micros"), [quien("micros", 0), quien("micros", 1)]],
        [t("Vídeo"), [quien("audio", 1)]], [t("Sonido"), [quien("audio", 0)]],
        [t("Plataforma"), [quien("plataforma", 0)]],
        ...(sv.sin_atalaya ? [] : [[t("Lector de La Atalaya"), [quien("atalaya", 0)]]]),
      ];
      for (const [a, ns] of filasS) {
        const txt = ns.filter(Boolean).join(", ");
        cuerpo.appendChild(el(`<div class="ini-fila"><span class="ini-que">${esc(a)}</span><span class="ini-quien">${txt ? esc(txt) : `<span class="falta">${esc(t("Sin asignar"))}</span>`}</span></div>`));
      }
    }
    const b = $(".ini-pie button", cs);
    if (b) b.onclick = () => ir("servicios");
    return cs;
  };

  // ---- próximos eventos
  const tarjetaEventos = () => {
    const prox = Sem.eventos().filter((e) => e.fecha >= hoy).sort((x, y) => (x.fecha < y.fecha ? -1 : 1)).slice(0, 3);
    const ce = el(`<section class="carta pad ini-ev"><div class="ini-cab"><h2>${ico("estrella")} ${esc(t("Próximos eventos"))}</h2></div><div class="ini-cuerpo"></div>
      <div class="ini-pie"><button class="btn peq">${esc(prox.length ? t("Ver eventos") : t("Añadir un evento"))} ${ico("der")}</button></div></section>`);
    if (!prox.length) $(".ini-cuerpo", ce).appendChild(el(`<p class="suave">${esc(t("No hay eventos apuntados."))}</p>`));
    for (const e of prox) {
      const c = (Sem.TIPOS_EVENTO[e.tipo] || Sem.TIPOS_EVENTO.otro).color;
      const d = L.partes(e.fecha);
      $(".ini-cuerpo", ce).appendChild(el(`<div class="ini-evento"><span class="ini-dia" style="--c:${c}"><b>${d.d}</b>${esc(L.mesTxt(d.m, id).slice(0, 3))}</span>
        <span><b>${esc(Sem.nombreEvento(e))}</b><span class="suave peq">${esc(cuandoTxt(e.fecha, hoy))}</span></span></div>`));
    }
    $(".ini-pie button", ce).onclick = () => ir("eventos");
    return ce;
  };

  // ---- territorios
  const tarjetaTerritorios = () => {
    const D = S.datos.territorios;
    const est = D.lista.map((x) => T.estado(D, x.numero, hoy, mesesAviso()));
    const fuera = est.filter((e) => !e.libre).length;
    const ct = el(`<section class="carta pad ini-terr"><div class="ini-cab"><h2>${ico("mapa")} ${esc(t("Territorios"))}</h2></div><div class="ini-cuerpo"></div>
      <div class="ini-pie"><button class="btn peq">${esc(D.lista.length ? t("Ver territorios") : t("Empezar"))} ${ico("der")}</button></div></section>`);
    $(".ini-cuerpo", ct).appendChild(el(D.lista.length
      ? `<div><div class="ini-fila"><span class="ini-que">${esc(t("Entregados"))}</span><span class="ini-quien">${fuera}</span></div>
         <div class="ini-fila"><span class="ini-que">${esc(t("Libres"))}</span><span class="ini-quien">${D.lista.length - fuera}</span></div></div>`
      : `<p class="suave">${esc(t("Importa el S-13 para empezar."))}</p>`));
    $(".ini-pie button", ct).onclick = () => ir("territorios");
    return ct;
  };
  if (perfil() === "territorios") { $("summary", plegable).textContent = t("Ver los territorios y los eventos"); izq.appendChild(tarjetaTerritorios()); der.appendChild(tarjetaEventos()); return; }
  if (perfil() === "servicios") { izq.appendChild(tarjetaServicios()); der.appendChild(tarjetaEventos()); der.appendChild(tarjetaPartes()); }
  else if (perfil() === "todo" || (perfil() === "varios" && veo("servicios"))) { izq.appendChild(tarjetaPartes()); der.appendChild(tarjetaServicios()); der.appendChild(tarjetaEventos()); }
  else { izq.appendChild(tarjetaPartes()); der.appendChild(tarjetaEventos()); }
  if (veo("territorios")) der.appendChild(tarjetaTerritorios());

}

/** «Lo que te toca»: tus partes y servicios de las próximas semanas. Si aún no sé quién eres, te lo pregunta. */
function cajaLoQueTeToca(hoy) {
  const yo = quienSoy();
  const repintar = () => { const c = document.querySelector(".ini-yo"); if (c) c.replaceWith(cajaLoQueTeToca(hoy)); };
  if (!yo) {
    const c = el(`<section class="ini-yo carta pad"><div class="ini-yo-cab"><h2 class="ini-h2">${esc(t("¿Quién eres?"))}</h2></div>
      <p class="suave peq" style="margin:0 0 10px">${esc(t("Dime cuál de los hermanos eres y aquí te saldrá lo que te toca: tus partes de la reunión y tus servicios."))}</p>
      <button class="btn acento" data-a="soy">${esc(t("Elegir mi nombre"))}</button></section>`);
    $("[data-a=soy]", c).onclick = () => elegirQuienSoy(repintar);
    return c;
  }
  const lista = loQueMeToca(yo);
  const c = el(`<section class="ini-yo carta pad"><div class="ini-yo-cab"><h2 class="ini-h2">${esc(t("Lo que te toca"))}</h2></div><div class="ini-yo-lista"></div></section>`);
  const caja = $(".ini-yo-lista", c);
  if (!lista.length) caja.appendChild(el(`<p class="suave" style="margin:0">${esc(t("No tienes nada en las próximas semanas."))}</p>`));
  for (const [i, x] of lista.slice(0, 8).entries()) {
    const d = L.partes(x.fecha);
    caja.appendChild(el(`<div class="ini-yo-fila ${i === 0 ? "proxima" : ""}"><div class="ini-yo-dia"><b>${d.d}</b><span>${esc(L.mesTxt(d.m, idiomaActual()).slice(0, 3))}</span></div>
      <div class="ini-yo-que"><b>${esc(x.que)}</b>${x.con ? ` <span class="suave">· ${esc(t("con {n}", { n: x.con }))}</span>` : ""}
      <div class="suave peq">${esc(diaTxt(x.fecha))} · ${esc(cuandoTxt(x.fecha, hoy))}${x.detalle ? " · " + esc(x.detalle) : ""}</div></div></div>`));
  }
  return c;
}

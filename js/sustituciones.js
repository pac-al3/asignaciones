// Sustituciones: quién tiene algo en una reunión y, si alguien no puede, buscar a otro (o que lo elija la app).
import * as L from "./logica.js";
import * as S from "./store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, dialogo, toast } from "./ui.js";
import { refrescar, ir } from "./app.js";
import { elegirPersona, rankingPersonas } from "./reunion.js";

const cfg = () => S.datos.cfg;
const dia = () => Number(cfg().dia_reunion ?? 2);
const conAux = () => cfg().sala_auxiliar !== false;
const ROLES_HOJITA = ["lectura", "demostracion", "discurso", "diria", "ayudante"];
let elegida = null;

/** Las semanas con programa desde la de esta reunión en adelante. */
function semanasProximas() {
  const hoy = L.hoyIso();
  const res = [];
  for (const p of S.todosLosProgramas()) for (const s of p.semanas) {
    if (s.asamblea || Sem.asamblea(s.fecha)) continue;
    if (L.diaReunion(s.fecha, s.visita, dia()) >= hoy) res.push([p, s]);
  }
  return res.sort((a, b) => (a[1].fecha < b[1].fecha ? -1 : 1)).slice(0, 8);
}
function etiqueta(dic, k, rol, s) {
  const r = L.rolTxt(rol, idiomaActual());
  if (["tesoros", "perlas", "vida", "necesidades"].includes(rol) && dic.titulo) return dic.titulo.replace(/^\d+\.\s*/, "");
  if (rol === "oracion") return k === "oracion_inicial" ? t("Oración de inicio") : t("Oración de conclusión");
  if (["lectura", "demostracion", "discurso", "diria"].includes(rol) && dic.titulo) return `${dic.titulo.replace(/^\d+\.\s*/, "").replace(/\s*\(.*$/, "")}`;
  if (rol === "ayudante") return t("Ayudante de {n}", { n: dic[k === "p2" ? "p" : "a"] || "" });
  return r;
}

export function paginaSustituciones(cont) {
  const sems = semanasProximas();
  if (!sems.length) {
    cont.appendChild(el(`<div class="carta vacio"><h2>${esc(t("No hay reuniones próximas"))}</h2>
      <p>${esc(t("Cuando esté el programa del mes, aquí verás quién tiene parte en cada reunión."))}</p></div>`));
    return;
  }
  if (!elegida || !sems.some(([, s]) => s.fecha === elegida)) elegida = sems[0][1].fecha;
  const [p, s] = sems.find(([, x]) => x.fecha === elegida);
  const id = idiomaActual();

  const chips = el(`<div class="sus-dias"></div>`);
  for (const [, x] of sems) {
    const f = L.diaReunion(x.fecha, x.visita, dia()), d = L.partes(f);
    const b = el(`<button class="sus-dia ${x.fecha === elegida ? "activa" : ""}"><span>${esc((id === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)].slice(0, 3))}</span><b>${d.d}</b><span>${esc(L.mesTxt(d.m, id).slice(0, 3))}</span></button>`);
    b.onclick = () => { elegida = x.fecha; refrescar(); };
    chips.appendChild(b);
  }
  cont.appendChild(chips);

  const caja = el(`<div class="carta pad sus-lista"><div class="ini-cab"><h2>${esc(L.textoDia(s.fecha, s.visita, { idioma: id, mayuscula: true, diaNormal: dia() }))}</h2>
    <span class="suave peq">${esc(t("Si alguien no puede, toca «No puede»"))}</span></div></div>`);
  const grupos = [
    [t("Presidencia y oraciones"), (rol) => ["presidente", "consejero", "oracion"].includes(rol)],
    [t("Tesoros de la Biblia"), (rol) => ["tesoros", "perlas", "lectura"].includes(rol)],
    [t("Seamos mejores maestros"), (rol) => ["demostracion", "discurso", "diria", "ayudante"].includes(rol)],
    [t("Nuestra vida cristiana"), (rol) => ["vida", "necesidades", "conductor", "lector"].includes(rol)],
  ];
  const hs = L.huecos(s, conAux()).filter(([dic, k]) => (dic[k] || "").trim());
  for (const [titulo, es] of grupos) {
    const deEste = hs.filter(([, , rol]) => es(rol));
    if (!deEste.length) continue;
    caja.appendChild(el(`<div class="sus-grupo">${esc(titulo)}</div>`));
    for (const [dic, k, rol, sala] of deEste) {
      const nombre = dic[k].trim();
      const f = el(`<div class="sus-fila"><div class="esp"><b>${esc(nombre)}</b>
        <span class="suave peq">${esc(etiqueta(dic, k, rol, s))}${sala === "A" ? ` · ${esc(t("Sala auxiliar"))}` : ""}</span></div>
        <button class="btn peq no-puede">${ico("error")}<span>${esc(t("No puede"))}</span></button></div>`);
      $("button", f).onclick = () => noPuede(p, s, dic, k, rol, sala, nombre);
      caja.appendChild(f);
    }
  }
  cont.appendChild(caja);

  const hechos = (cfg().sustituciones || []).filter((x) => x.fecha >= L.masDias(L.hoyIso(), -7)).slice(-8).reverse();
  if (hechos.length) {
    const c = el(`<div class="carta pad sus-hechos"><h3>${esc(t("Cambios recientes"))}</h3>
      <p class="suave peq" style="margin:2px 0 8px">${esc(t("Recuerda avisar a quien entra (y mandarle su hojita si es de estudiante)."))}</p></div>`);
    for (const x of hechos) c.appendChild(el(`<div class="sus-cambio"><span class="suave">${esc(L.fechaCorta(x.fecha, id))}</span>
      <span><s>${esc(x.antes)}</s> → <b>${esc(x.despues)}</b></span><span class="suave peq">${esc(x.que)}</span></div>`));
    cont.appendChild(c);
  }
}

function sexoDe(dic, k, rol) {
  if (rol !== "ayudante") return null;
  const est = dic[k === "p2" ? "p" : "a"];
  return est ? (L.buscarHermano(S.datos.hermanos, est) || {}).sexo || null : null;
}
function cambiar(p, s, dic, k, rol, antes, nuevo) {
  dic[k] = nuevo;
  S.guardarPrograma(p);
  const lista = (cfg().sustituciones ||= []);
  lista.push({ fecha: s.fecha, antes, despues: nuevo, que: etiqueta(dic, k, rol, s) });
  if (lista.length > 60) lista.splice(0, lista.length - 60);
  S.guardar("cfg");
  refrescar();
  const accion = ROLES_HOJITA.includes(rol) ? { accion: { texto: t("Mandar hojita"), fn: () => ir("hojitas") }, ms: 8000 } : {};
  toast(t("Cambiado: {a} → {b}", { a: antes, b: nuevo }), accion);
}
function noPuede(p, s, dic, k, rol, sala, nombre) {
  const sexo = sexoDe(dic, k, rol);
  const lista = rankingPersonas(s, dic, k, rol, sala, sexo).filter((x) => L.clave(x.h.nombre) !== L.clave(nombre));
  const recom = lista.filter((x) => x.info.estado === "libre").slice(0, 4);
  const cuerpo = el(`<div class="elegir-serv"><p class="suave" style="margin-top:0">${esc(t("¿Quién lo hace en lugar de {n}? Primero, los que están libres esa semana y llevan más tiempo sin parte.", { n: nombre }))}</p>
    <button class="btn acento auto" style="width:100%;margin-bottom:12px">${ico("varita")}<span>${esc(t("Que lo elija la app"))}</span></button>
    ${recom.length ? `<div class="es-tit">${esc(t("Te recomiendo"))}</div><div class="es-recom"></div>` : `<p class="suave">${esc(t("No hay nadie libre esa semana: mira la lista completa."))}</p>`}
    <button class="btn enlace" data-a="todos">${esc(t("Ver a todos ({n})", { n: lista.length }))}</button></div>`);
  let d;
  for (const x of recom) {
    const b = el(`<button class="es-boton"><span class="es-ini">${esc(x.h.nombre.split(" ").filter((w) => w.length > 2).map((w) => w[0]).slice(0, 2).join("").toUpperCase())}</span>
      <span class="esp"><b>${esc(x.h.nombre)}</b><span class="suave peq">${esc(x.texto)}</span></span>${ico("mas1")}</button>`);
    b.onclick = () => { d.cerrar(); cambiar(p, s, dic, k, rol, nombre, x.h.nombre); };
    $(".es-recom", cuerpo).appendChild(b);
  }
  $(".auto", cuerpo).onclick = () => {
    const mejor = lista[0];
    d.cerrar();
    if (!mejor) { toast(t("No hay nadie que pueda hacerlo."), { error: true }); return; }
    cambiar(p, s, dic, k, rol, nombre, mejor.h.nombre);
  };
  $("[data-a=todos]", cuerpo).onclick = async () => {
    d.cerrar();
    const v = await elegirPersona(p, s, dic, k, rol, sala, sexo);
    if (v && L.clave(v) !== L.clave(nombre)) cambiar(p, s, dic, k, rol, nombre, v);
  };
  d = dialogo({ titulo: t("{n} no puede", { n: nombre }), cuerpo });
}

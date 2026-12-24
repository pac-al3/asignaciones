// Reunión (1.0.129): el programa de la semana, en limpio, y su lateral. Sin tocar nada, el lateral enseña todo lo que se
// puede hacer; al tocar una parte, solo lo de esa parte. En pantallas estrechas el lateral es una hoja que sube desde abajo.
import { iniciales } from "../hermanos/hermanos.js";
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { abrirHoja, cabeceraLateral, conHoja, crearLateral, hojaAbierta, panelOpciones, type OpcionesLateral } from "../comun/lateral.js";
import { el, esc, esMovil, ico, $, toast } from "../comun/ui.js";
import { refrescar } from "../app.js";
import { dialogoLimpieza } from "../servicios/servicios.js";
import { sincronizarOracionInicial } from "../comun/reparto-reunion.js";
import { iconoReunion } from "../comun/iconos-reunion.js";
import { horario, textoRango } from "../comun/horario.js";
import { dialogoHoras, horaReunion } from "./horas-partes.js";
import { htmlInfo } from "./trata.js";
import { infoDeParte, partirLectura } from "../comun/guia-info.js";
import { chipPerfil, elegirPersona, opcionHermanas, rankingPersonas } from "./reunion.js";
import { alLlegarCanciones, htmlCancion, nombreCancion } from "./canciones-jw.js";

type Dic = Record<string, any>;
/** Un sitio donde va un nombre. «con» es la clave del estudiante al que ayuda. */
type Hueco = { dic: Dic; k: string; rol: string; sala: string; etq: string; con?: string; hace_falta: boolean };
/** «Explique sus creencias» unas semanas es un discurso y otras una escenificación: se dice, si la Guía lo trae. */
const formaCreencias = (f: Fila) => !f.parte || L.detectarTipo(f.parte.titulo) !== "creencias" ? ""
  : L.esDiscursoCreencias(f.parte as Parameters<typeof L.esDiscursoCreencias>[0]) ? t("Discurso") : /^\W*(escenific|demostr)/i.test(f.parte.info || f.parte.tema || "") ? t("Escenificación") : "";
type Fila = { id: string; titulo: string; num?: number; min?: number; hora?: string; parte?: Dic; lista?: Dic[]; huecos: Hueco[] };
type Contexto = {
  p: Dic; s: Dic; opciones: OpcionesLateral;
  /** Antes de cambiar algo: un mes con el visto bueno pide confirmarlo. */
  puedoCambiar: () => Promise<boolean>;
};

const estado: { sel: string | null; hueco: number } = { sel: null, hueco: 0 };
let ctx: Contexto | null = null;
const lleno = (h: Hueco) => !!String(h.dic[h.k] || "").trim();
const DATOS = "semana";
let parteAbierta = false;

/** Al cambiar de semana o de mes no se queda elegida una parte de la anterior. */
export function soltarParte() { estado.sel = null; estado.hueco = 0; }

// ---------------------------------------------------------------- las partes de la semana
function filas(s: Dic) {
  const conAux = S.datos.cfg.sala_auxiliar !== false;
  const uno = (dic: Dic, k: string, rol: string, etq: string, falta = true): Hueco => ({ dic, k, rol, sala: "", etq, hace_falta: falta });
  const porSalas = (dic: Dic, rol: string, ayudante: boolean) => {
    const res: Hueco[] = [];
    for (const [sala, k, k2, nombre] of [["P", "p", "p2", t("Auditorio principal")], ["A", "a", "a2", t("Sala auxiliar")]]) {
      const falta = sala === "P" || conAux;
      res.push({ dic, k, rol, sala, etq: ayudante ? `${nombre} · ${t("Estudiante")}` : nombre, hace_falta: falta });
      if (ayudante) res.push({ dic, k: k2, rol: "ayudante", sala, etq: `${nombre} · ${t("Ayudante")}`, con: k, hace_falta: falta });
    }
    return res;
  };
  let num = 0;
  const parte = (sec: string, dic: Dic, i: number, huecos: Hueco[]): Fila =>
    ({ id: `${sec}:${i}`, titulo: dic.titulo, num: ++num, min: dic.min, parte: dic, lista: sec === "tesoros" ? undefined : s[sec], huecos });
  const inicio: Fila[] = [
    { id: "presidente", titulo: t("Presidente"), huecos: [uno(s, "presidente", "presidente", t("Presidente"))] },
    { id: "consejero", titulo: t("Consejero de la sala auxiliar"), huecos: [uno(s, "consejero", "consejero", t("Consejero de la sala auxiliar"), conAux)] },
  ];
  const tesoros = s.tesoros.map((x: Dic, i: number) => {
    const ti = L.sinAcentos(x.titulo).toLowerCase();
    return parte("tesoros", x, i, ti.includes("lectura") ? porSalas(x, "lectura", false) : [uno(x, "p", L.esPerlas(ti) ? "perlas" : "tesoros", "")]);
  });
  const maestros = s.maestros.map((x: Dic, i: number) => {
    const ayud = L.conAyudante(x);
    return parte("maestros", x, i, porSalas(x, ayud ? "demostracion" : L.detectarTipo(x.titulo) === "diria" ? "diria" : "discurso", ayud));
  });
  const vida: Fila[] = s.vida.map((x: Dic, i: number) => parte("vida", x, i, [uno(x, "p", L.esNecesidades(x.titulo) ? "necesidades" : "vida", "")]));
  if (!s.visita) vida.push({ id: "estudio", titulo: s.estudio.titulo || t("Estudio bíblico de la congregación"), parte: s.estudio,
    huecos: [uno(s.estudio, "conductor", "conductor", t("Conductor")), uno(s.estudio, "lector", "lector", t("Lector"))] });
  if (S.datos.cfg.oracion_final_en_reunion) vida.push({ id: "oracion-final", titulo: t("Oración final"),
    huecos: [uno(s, "oracion_final", "oracion", t("Oración de conclusión"))] });
  const horas = horario(s, horaReunion());
  for (const f of [...tesoros, ...maestros, ...vida]) f.hora = textoRango(horas[f.id]);
  return { inicio, tesoros, maestros, vida };
}
const buscarFila = (s: Dic, id: string) => (Object.values(filas(s)).flat() as Fila[]).find((f) => f.id === id);
/** Cuántos nombres hacen falta esa semana y cuántos quedan por poner. */
export function contarHuecos(s: Dic) {
  const hs = (Object.values(filas(s)).flat() as Fila[]).flatMap((f) => f.huecos).filter((h) => h.hace_falta);
  return { vacios: hs.filter((h) => !lleno(h)).length, total: hs.length };
}
const primeroVacio = (f: Fila) => f.huecos.findIndex((h) => h.hace_falta && !lleno(h));

// ---------------------------------------------------------------- el programa
function nombresFila(f: Fila) {
  const v = (h?: Hueco) => (h ? String(h.dic[h.k] || "").trim() : "");
  const falta = `<span class="falta">${esc(t("Falta elegir"))}</span>`;
  const [h1, h2] = f.huecos;
  if (!lleno(h1)) return h1.hace_falta ? falta : `<span class="suave">${esc(t("Sin poner"))}</span>`;
  let extra = "";
  if (h2?.rol === "ayudante") extra = v(h2) ? esc(t("con {n}", { n: v(h2) })) : `<span class="falta">${esc(t("Falta el ayudante"))}</span>`;
  if (h2?.rol === "lector") extra = v(h2) ? esc(t("Lector: {n}", { n: v(h2) })) : `<span class="falta">${esc(t("Falta el lector"))}</span>`;
  return `${esc(v(h1))}${extra ? `<small>${extra}</small>` : ""}`;
}
function reflejarOracionesServicios(s: Dic) {
  const sv = (S.datos.servicios[s.fecha] ||= {});
  const oraciones = [s.oracion_inicial || "", s.oracion_final || ""];
  if (JSON.stringify(sv.oracion || []) === JSON.stringify(oraciones)) return;
  sv.oracion = oraciones;
  S.guardar("servicios");
}
function textoAuxiliar(f: Fila) {
  const aux = f.huecos.filter((h) => h.sala === "A");
  if (!aux.length) return "";
  const nombres = aux.map((h) => String(h.dic[h.k] || "").trim()).filter(Boolean);
  if (nombres.length) return esc(t("Sala auxiliar: {n}", { n: nombres.join(" / ") })) + (nombres.length < aux.length && aux[0].hace_falta ? ` · <span class="falta">${esc(t("falta alguien"))}</span>` : "");
  return aux[0].hace_falta ? `<span class="falta">${esc(t("Falta la sala auxiliar"))}</span>` : "";
}
function pintarFila(f: Fila) {
  const sub = [f.hora ? `<b class="pf-hora">${esc(f.hora)}</b>` : "", f.min ? esc(t("{n} min", { n: f.min })) : "", esc(formaCreencias(f)), textoAuxiliar(f)].filter(Boolean).join(" · ");
  const lec = partirLectura(f.titulo);
  const b = el(`<button type="button" class="prog-fila ${estado.sel === f.id ? "sel" : ""}" data-sel="${f.id}" aria-pressed="${estado.sel === f.id}">
    <span class="pf-t">${f.num ? `<span class="pf-n">${f.num}. </span>` : ""}${esc(lec.titulo || t("Parte sin título"))}${lec.texto ? `<span class="pf-lectura">${esc(lec.texto)}</span>` : ""}${sub ? `<small>${sub}</small>` : ""}</span>
    <span class="pf-q">${nombresFila(f)}</span>${ico("der")}</button>`);
  b.onclick = () => abrirParte(f.id);
  return conInfo(f, b);
}
// 1.0.142 «De qué trata»: lo que dice la Guía de esa parte se abre y se cierra debajo de ella, sin elegirla
const abiertas = new Set<string>();
function conInfo(f: Fila, fila: HTMLElement) {
  const info = f.parte && infoDeParte(f.parte);
  if (!info || !ctx) return fila;
  const clave = `${ctx.s.fecha}|${f.id}`, idCaja = `trata-${f.id.replace(":", "-")}`;
  const caja = el(`<div class="pf-caja"><button type="button" class="pf-trata" data-trata="${f.id}" aria-controls="${idCaja}"><span>${esc(t("De qué trata"))}</span>${ico("abajo")}</button>
    <div class="pf-info" id="${idCaja}">
      ${htmlInfo(info)}</div></div>`);
  caja.prepend(fila);
  if (esMovil()) {
    // 1.0.186: en el teléfono, al lado de los minutos y no en otra línea
    const linea = el(`<div class="pf-linea"></div>`), sub = $(".pf-t > small", fila);
    if (sub) linea.appendChild(sub);
    linea.appendChild($(".pf-trata", caja));
    fila.after(linea);
  }
  const b = $(".pf-trata", caja), texto = $(".pf-info", caja);
  b.setAttribute("aria-label", `${t("De qué trata")}: ${f.titulo}`);
  const poner = () => { const si = abiertas.has(clave); b.setAttribute("aria-expanded", String(si)); texto.hidden = !si; };
  b.onclick = () => { if (!abiertas.delete(clave)) abiertas.add(clave); poner(); };
  poner();
  return caja;
}
async function abrirParte(id: string) {
  if (!ctx || !(await ctx.puedoCambiar())) return;
  estado.sel = id;
  const f = buscarFila(ctx.s, id);
  estado.hueco = f ? Math.max(0, primeroVacio(f)) : 0;
  refrescar();
  if (conHoja()) abrirSemana();
}
export function programaSemana(c: Contexto, fecha: string, va: string) {
  const { s, p } = c;
  if (S.datos.cfg.oracion_final_en_reunion) {
    const cambioFinal = L.migrarOracionFinal(s, S.datos.servicios[s.fecha]);
    const cambioInicial = sincronizarOracionInicial(s, S.datos.cfg);
    if (cambioFinal || cambioInicial) S.guardarPrograma(p);
    reflejarOracionesServicios(s);
  }
  const f = filas(s);
  const caja = el(`<section class="carta prog-semana"><h2>${esc(fecha)}</h2></section>`);
  if (!horaReunion()) {
    const h = el(`<button type="button" class="btn peq enlace pf-poner-hora" data-a="poner-hora">${ico("reloj")}<span>${esc(t("Poner a qué hora empieza"))}</span></button>`);
    h.onclick = () => dialogoHoras({ terminaA: (x) => horario(s, x).cancion3.fin }).then(() => refrescar());
    caja.appendChild(h);
  }
  const canciones = (s.canciones || []).filter(Boolean);
  // con el nombre, una por línea; si solo hay números, seguidos
  const conNombre = canciones.some((x: string) => nombreCancion(x));
  const sinDatos = `<span class="falta">${esc(t("Falta"))}</span>`;
  const datos = el(`<button type="button" class="prog-fila pf-datos ${estado.sel === DATOS ? "sel" : ""}" data-sel="${DATOS}" aria-pressed="${estado.sel === DATOS}">
    <span class="pf-t">${esc(t("Lectura, canciones, limpieza y anuncios"))}
      <small>${esc(t("Lectura semanal"))}: ${esc(s.lectura_semanal || "") || sinDatos} · ${esc(t("Canciones"))}: ${conNombre ? "" : esc(canciones.join(", ")) || sinDatos}</small>
      ${conNombre ? canciones.map((x: string) => `<small class="pf-cancion">${htmlCancion(x) || esc(x)}</small>`).join("") : ""}</span>${ico("der")}</button>`);
  datos.onclick = () => abrirParte(DATOS);
  // 1.0.186: en el teléfono se empieza por las personas; las canciones y los anuncios, al final
  caja.append(...(esMovil() ? [] : [datos]), ...f.inicio.map(pintarFila));
  const tx = va === "va" ? ["Tresors de la Paraula de Déu", "Millora en la predicació", "Visquem com a cristians"]
    : ["Tesoros de la Biblia", "Seamos mejores maestros", "Nuestra vida cristiana"];
  const seccion = (icono: "tesoros" | "maestros" | "vida", titulo: string, color: string, lista: Fila[], sec?: "maestros" | "vida") => {
    caja.append(el(`<h3 class="prog-sec" style="--c:${color}">${iconoReunion(icono)}<span>${esc(titulo)}</span></h3>`), ...lista.map((x) => {
      const fila = pintarFila(x);
      fila.style.setProperty("--c", color);
      return fila;
    }));
    if (!sec) return;
    const mas = el(`<button type="button" class="btn peq enlace" data-a="anadir-${sec}">${ico("mas1")}<span>${esc(t("Añadir parte"))}</span></button>`);
    mas.onclick = async () => {
      if (!(await c.puedoCambiar())) return;
      s[sec].push(L.parte("", sec === "maestros" ? 4 : 10));
      S.guardarPrograma(p);
      abrirParte(`${sec}:${s[sec].length - 1}`);
    };
    caja.appendChild(mas);
  };
  seccion("tesoros", tx[0], "var(--tes)", f.tesoros);
  seccion("maestros", tx[1], "var(--mae)", f.maestros, "maestros");
  seccion("vida", tx[2], "var(--vida)", f.vida, "vida");
  if (esMovil()) caja.appendChild(datos);
  if (s.visita) caja.appendChild(el(`<p class="suave" style="margin:12px 0 0">${esc(t("Esta semana, en lugar del estudio, el superintendente de circuito da su discurso."))}</p>`));
  return caja;
}

// ---------------------------------------------------------------- el lateral
/** El lateral de la semana y, en pantallas estrechas, el botón que lo abre. */
export function lateral(c: Contexto, cambiable: boolean) {
  ctx = c;
  if (estado.sel && (!cambiable || (estado.sel !== DATOS && !buscarFila(c.s, estado.sel)))) soltarParte();
  return crearLateral(contenido, () => { soltarParte(); refrescar(); abrirSemana(); });
}
/** Tras volver a pintar la página, la hoja abierta enseña lo mismo que ella. */
export function ponerHojaAlDia() { hojaAbierta()?.pintar(); }
const contenido = (): HTMLElement[] => (!ctx ? [] : estado.sel ? panelParte(ctx, estado.sel) : opcionesSemana(ctx));
const abrirSemana = () => abrirHoja(contenido, () => { if (estado.sel) { soltarParte(); refrescar(); } });
const opcionesSemana = (c: Contexto) => panelOpciones(c.opciones, { ayuda: t("Toca una parte del programa para cambiarla."), ayudaMas: t("Plantillas, diseño del PDF, borrar…") });
const volver = () => { soltarParte(); refrescar(); };
const campo = (etq: string, nodo: HTMLElement) => { const c = el(`<label class="campo"><span>${esc(etq)}</span></label>`); c.appendChild(nodo); return c; };
/** Una casilla de texto que se guarda al escribir; al salir de ella se pone al día el programa. */
function casilla(p: Dic, valor: unknown, poner: (v: string) => void, atributos = `type="text"`) {
  const i = el(`<input ${atributos} value="${esc(valor ?? "")}">`);
  i.oninput = () => { poner(i.value); S.guardarPrograma(p); ponerFilasAlDia(); };
  return i;
}
/** Vuelve a pintar solo el programa, sin tocar el lateral (para no perder el cursor mientras se escribe). */
let repintarPrograma: (() => void) | null = null;
export function alEscribir(fn: () => void) { repintarPrograma = fn; }
const ponerFilasAlDia = () => repintarPrograma?.();

function panelDatos({ p, s }: Contexto) {
  const caja = el(`<div class="lat-campos"></div>`);
  caja.appendChild(campo(t("Lectura semanal"), casilla(p, s.lectura_semanal, (v) => { s.lectura_semanal = v; })));
  const can = el(`<div class="lat-canciones"></div>`), nombres = el(`<div class="cancion-nom" aria-live="polite"></div>`);
  const ponerNombres = () => { nombres.innerHTML = s.canciones.map((x: string) => htmlCancion(x)).filter(Boolean).map((x: string) => `<p>${x}</p>`).join(""); };
  ponerNombres();
  alLlegarCanciones(can, () => { ponerNombres(); ponerFilasAlDia(); });
  ["inicio", "mitad", "final"].forEach((n, k) => can.appendChild(casilla(p, s.canciones[k], (v) => { s.canciones[k] = v.trim(); ponerNombres(); },
    `type="text" inputmode="numeric" placeholder="${esc(t(n))}" aria-label="${esc(t(n))}"`)));
  caja.append(campo(t("Canciones (inicio, mitad y final)"), can), nombres);
  const limp = el(`<div class="lat-limpieza"></div>`);
  const grupos = el(`<button type="button" class="btn peq" data-a="grupos" title="${esc(t("Grupos de limpieza"))}">${ico("escoba")}<span>${esc(t("Grupos"))}</span></button>`);
  grupos.onclick = () => dialogoLimpieza(s.fecha);
  limp.append(casilla(p, s.limpieza, (v) => { s.limpieza = v; s.limpieza_auto = false; }), grupos);
  caja.appendChild(campo(t("Limpieza"), limp));
  const an = el(`<textarea rows="3" class="anuncios" placeholder="${esc(t("Uno por línea. Por ejemplo: el sábado hay limpieza general"))}"></textarea>`);
  an.value = s.anuncios || "";
  an.oninput = () => { s.anuncios = an.value; S.guardarPrograma(p); };
  caja.appendChild(campo(t("Anuncios"), an));
  return [cabeceraLateral(t("Datos de la semana"), "", volver), caja];
}
function panelParte(c: Contexto, id: string): HTMLElement[] {
  if (id === DATOS) return panelDatos(c);
  const f: Fila | undefined = buscarFila(c.s, id);
  if (!f) return opcionesSemana(c);
  const res: HTMLElement[] = [cabeceraLateral(f.titulo || t("Parte sin título"), [f.min ? t("{n} min", { n: f.min }) : "", formaCreencias(f)].filter(Boolean).join(" · "), volver)];
  estado.hueco = Math.min(estado.hueco, f.huecos.length - 1);
  if (f.huecos.length > 1) {
    const sitios = el(`<div class="lat-sitios"></div>`);
    f.huecos.forEach((h: Hueco, i: number) => {
      const b = el(`<button type="button" class="lat-sitio ${i === estado.hueco ? "activa" : ""}" aria-pressed="${i === estado.hueco}"><small>${esc(h.etq)}</small>
        ${lleno(h) ? `<b>${esc(h.dic[h.k])}</b>` : `<b class="${h.hace_falta ? "falta" : "suave"}">${esc(h.hace_falta ? t("Falta elegir") : t("Sin poner"))}</b>`}</button>`);
      b.onclick = () => { estado.hueco = i; refrescar(); };
      sitios.appendChild(b);
    });
    res.push(sitios);
  }
  res.push(...quien(c, f, f.huecos[estado.hueco]));
  if (f.parte && esMovil()) {
    const d = el(`<details class="lat-mas lat-parte" ${parteAbierta ? "open" : ""}><summary><span><b>${esc(t("Cambiar la parte"))}</b></span>${ico("abajo")}</summary></details>`) as HTMLDetailsElement;
    d.appendChild(camposParte(c, f, f.parte));
    d.ontoggle = () => { if (d.isConnected) parteAbierta = d.open; };
    res.push(d);
  } else if (f.parte) res.push(el(`<h3 class="lat-grupo">${esc(t("Cambiar la parte"))}</h3>`), camposParte(c, f, f.parte));
  return res;
}
/** «¿Quién la hace?»: los que más tiempo llevan sin parte, y la lista entera a un toque. */
function quien(c: Contexto, f: Fila, h: Hueco) {
  const { p, s } = c;
  const sexo = h.con && h.dic[h.con] ? L.buscarHermano(S.datos.hermanos, h.dic[h.con])?.sexo : null;
  const poner = (nombre: string) => {
    h.dic[h.k] = nombre;
    if (S.datos.cfg.oracion_final_en_reunion && h.dic === s && (h.k === "presidente" || h.k === "oracion_final")) {
      sincronizarOracionInicial(s, S.datos.cfg);
      reflejarOracionesServicios(s);
    }
    S.guardarPrograma(p);
    const siguiente = nombre ? primeroVacio(f) : -1;
    if (siguiente >= 0) estado.hueco = siguiente;
    if (nombre && siguiente < 0 && hojaAbierta()) hojaAbierta()?.d.cerrar(null);      // ya está todo: la hoja se cierra y se ve el programa
    else refrescar();
  };
  const actual = String(h.dic[h.k] || "").trim();
  const res: HTMLElement[] = [el(`<h3 class="lat-grupo">${esc(h.rol === "ayudante" ? t("¿Quién ayuda?") : t("¿Quién la hace?"))}</h3>`)];
  if (actual) {
    const a = el(`<div class="lat-actual"><div><small>${esc(t("Ahora está"))}</small><b>${esc(actual)}</b></div>
      <button type="button" class="btn peq peligro" data-a="vaciar">${esc(t("Quitar"))}</button></div>`);
    $("button", a).onclick = () => poner("");
    res.push(a);
  }
  const otros = rankingPersonas(s, h.dic, h.k, h.rol, h.sala, sexo).filter((x) => L.clave(x.h.nombre) !== L.clave(actual));
  otros.slice(0, esMovil() ? 4 : 3).forEach((x, i) => {
    const recomendado = i === 0 && !actual && x.info.estado === "libre";
    const b = el(`<button type="button" class="lat-persona ${recomendado ? "recomendada" : ""}">${esMovil() ? `<i class="lat-ini">${esc(iniciales(x.h.nombre))}<i class="punto ${x.info.estado}"></i></i>` : `<i class="punto ${x.info.estado}"></i>`}
      <span><b>${esc(x.h.nombre)}</b><small>${esc(x.texto)}</small></span>
      ${recomendado ? `<span class="lat-chip">${esc(x.h.sexo === "M" ? t("Recomendada") : t("Recomendado"))}</span>` : ""}</button>`);
    b.onclick = () => poner(x.h.nombre);
    res.push(b);
  });
  if (!otros.length && !actual) res.push(el(`<p class="suave peq">${esc(t("Nadie puede hacer esta parte. Revisa en Hermanos quién puede hacer cada cosa."))}</p>`));
  const todos = el(`<button type="button" class="btn enlace peq" data-a="ver-todos">${ico("buscar")}<span>${esc(esMovil() ? t("Buscar a otro hermano") : t("Ver todos o escribir un nombre"))}</span></button>`);
  todos.onclick = () => elegirPersona(p, s, h.dic, h.k, h.rol, h.sala, sexo).then((v) => { if (typeof v === "string") poner(v); });
  res.push(todos);
  const hermanas = opcionHermanas(s, h.dic, h.k, h.rol, h.sala, poner);
  if (hermanas) res.push(hermanas);
  return res;
}
function camposParte(c: Contexto, f: Fila, parte: Dic) {
  const { p } = c;
  const caja = el(`<div class="lat-campos"></div>`);
  caja.appendChild(campo(t("Título"), casilla(p, parte.titulo, (v) => { parte.titulo = v; })));
  if (f.id === "estudio") {
    caja.appendChild(campo(t("Material"), casilla(p, parte.material, (v) => { parte.material = v; })));
    return caja;
  }
  caja.appendChild(campo(t("Minutos"), casilla(p, parte.min, (v) => { parte.min = Number(v || 0); }, `type="number" min="0"`)));
  const rol = f.huecos[0].rol;
  if (rol === "vida" || rol === "necesidades") {
    // ¿se usan micrófonos en esta parte? (quien lleva micros no puede hacerla)
    const mic = el(`<label class="check lat-mic"><input type="checkbox" ${L.usaMicros(rol, parte) ? "checked" : ""}> ${esc(t("Se usan micrófonos"))}</label>`);
    $("input", mic).onchange = (e: Event) => { parte.micro = (e.target as HTMLInputElement).checked; S.guardarPrograma(p); };
    caja.appendChild(mic);
  }
  if (["demostracion", "discurso", "diria", "vida"].includes(rol)) {
    const para = el(`<div class="campo"><span>${esc(t("¿Para quién es esta parte?"))}</span></div>`);
    para.appendChild(chipPerfil(p, parte));
    caja.appendChild(para);
  }
  const lista = f.lista;
  if (lista && lista.length > 1) {
    const q = el(`<button type="button" class="btn peq enlace peligro" data-a="quitar-parte">${ico("papelera")}<span>${esc(t("Quitar esta parte"))}</span></button>`);
    q.onclick = () => {
      lista.splice(lista.indexOf(parte), 1);
      S.guardarPrograma(p);
      soltarParte();
      hojaAbierta()?.d.cerrar(null);
      refrescar();
      toast(t("He quitado la parte."), { accion: { texto: t("Deshacer"), fn: () => { if (S.deshacer()) refrescar(); } } });
    };
    caja.appendChild(q);
  }
  return caja;
}

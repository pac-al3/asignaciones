// Lo que comparten Reunión y Servicios de cada semana: los eventos especiales (asambleas, Conmemoración,
// visita del superintendente…) y los grupos de limpieza. Los eventos mandan: de ellos sale todo lo demás.
import * as L from "./logica.js";
import * as S from "./store.js";

export function semanaDe(mier) {
  const [a, m] = L.mesDeSemana(mier);
  const p = S.programa(a, m);
  return p ? p.semanas.find((s) => s.fecha === mier) || null : null;
}
export function programaDe(mier) {
  const [a, m] = L.mesDeSemana(mier);
  return S.programa(a, m);
}

// ---------------------------------------------------------------- eventos especiales
// cfg.eventos = [{id, tipo: "circuito"|"regional"|"visita"|"conmemoracion"|"otro", fecha: "AAAA-MM-DD", nota}]
export const TIPOS_EVENTO = {
  circuito: { es: "Asamblea de circuito", va: "Assemblea de circuit", color: "#5b3a99", sinReunion: "semana" },
  regional: { es: "Asamblea regional", va: "Assemblea regional", color: "#5b3a99", sinReunion: "semana" },
  visita: { es: "Visita del superintendente", va: "Visita del superintendent", color: "#a8770f" },
  conmemoracion: { es: "Conmemoración", va: "Commemoració", color: "#8b2824", sinReunion: "dia" },
  cancelada: { es: "Reunión cancelada", va: "Reunió cancel·lada", color: "#6b6a66", sinReunion: "dia" },     // 1.0.83
  otro: { es: "Otro evento", va: "Un altre esdeveniment", color: "#2e6b78" },
};
const idioma = () => (S.datos.cfg.idioma === "va" ? "va" : "es");
const nuevoId = () => Math.random().toString(36).slice(2, 9);
export const nombreEvento = (ev) => (ev.tipo === "otro" && ev.nota ? ev.nota : (TIPOS_EVENTO[ev.tipo] || TIPOS_EVENTO.otro)[idioma()]);
export const eventos = () => (S.datos.cfg.eventos ||= []);
/** El miércoles de la semana (de lunes a domingo) en la que cae una fecha. */
export const miercolesDe = (fecha) => L.masDias(fecha, 2 - L.diaSemana(fecha));
export function eventosSemana(mier) {
  return eventos().filter((e) => miercolesDe(e.fecha) === mier).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
}
export function anadirEvento(tipo, fecha, nota = "") {
  // un solo evento de cada tipo por semana (salvo «otro»)
  S.datos.cfg.eventos = eventos().filter((e) => tipo === "otro" || !(e.tipo === tipo && miercolesDe(e.fecha) === miercolesDe(fecha)));
  const ev = { id: nuevoId(), tipo, fecha, nota };
  S.datos.cfg.eventos.push(ev);
  S.guardar("cfg");
  sincronizar();
  return ev;
}
export function quitarEvento(id) {
  S.datos.cfg.eventos = eventos().filter((e) => e.id !== id);
  S.guardar("cfg");
  sincronizar();
}
const MAYUS = (t) => t.toUpperCase();
/** "" o el texto de la asamblea de esa semana («ASAMBLEA DE CIRCUITO»): esa semana no hay reuniones. */
export function asamblea(mier) {
  const ev = eventosSemana(mier).find((e) => TIPOS_EVENTO[e.tipo] && TIPOS_EVENTO[e.tipo].sinReunion === "semana");
  return ev ? MAYUS(nombreEvento(ev)) : "";
}
export const visita = (mier) => eventosSemana(mier).some((e) => e.tipo === "visita");
/** La Conmemoración de esa semana: {fecha, entreSemana}. Entre semana quita la reunión del miércoles; en fin de semana, la del sábado. */
export function conmemoracion(mier) {
  const ev = eventosSemana(mier).find((e) => e.tipo === "conmemoracion");
  return ev ? { fecha: ev.fecha, entreSemana: L.diaSemana(ev.fecha) < 5 } : null;
}
/** Texto si no hay reunión ese día de la semana ("entre" o "finde"), o "". */
export function sinReunion(mier, cual) {
  const a = asamblea(mier);
  if (a) return a;
  const c = conmemoracion(mier);
  if (c && c.entreSemana === (cual === "entre")) return MAYUS(TIPOS_EVENTO.conmemoracion[idioma()]);
  // 1.0.83 reunión cancelada (por ejemplo, por el tiempo): entre semana o el fin de semana, según el día
  const x = eventosSemana(mier).find((e) => e.tipo === "cancelada" && (L.diaSemana(e.fecha) < 5) === (cual === "entre"));
  if (x) return MAYUS(TIPOS_EVENTO.cancelada[idioma()]) + (x.nota ? ` · ${x.nota}` : "");
  return "";
}
/** tipo: "" (hay reunión), "circuito" o "regional". */
export function ponerAsamblea(mier, tipo) {
  S.datos.cfg.eventos = eventos().filter((e) => !(["circuito", "regional"].includes(e.tipo) && miercolesDe(e.fecha) === mier));
  if (tipo) anadirEvento(tipo, L.masDias(mier, 3));          // la asamblea suele ser el fin de semana
  else { S.guardar("cfg"); sincronizar(); }
}
export function ponerVisita(mier, si) {
  S.datos.cfg.eventos = eventos().filter((e) => !(e.tipo === "visita" && miercolesDe(e.fecha) === mier));
  if (si) anadirEvento("visita", L.masDias(mier, -1));         // el martes
  else { S.guardar("cfg"); sincronizar(); }
}
export const limpiezaDe = (mier) => L.gruposLimpieza(mier, S.datos.cfg.limpieza, (f) => !!asamblea(f));

/** Lo de antes (asambleas y visitas marcadas en cada semana, o que traía el programa) pasa a ser eventos. */
function migrarEventos() {
  const c = S.datos.cfg;
  let cambio = false;
  const hay = (tipo, mier) => eventos().some((e) => e.tipo === tipo && miercolesDe(e.fecha) === mier);
  const tipoAsam = (txt) => (/REGIONAL/i.test(txt) ? "regional" : "circuito");
  // asambleas y visitas marcadas en los servicios (de antes o de una copia importada)
  {
    for (const [mier, sv] of Object.entries(S.datos.servicios || {})) {
      if (!sv || sv.evento_auto) continue;
      if (sv && sv.asamblea && !hay(tipoAsam(sv.asamblea), mier)) { eventos().push({ id: nuevoId(), tipo: tipoAsam(sv.asamblea), fecha: L.masDias(mier, 3), nota: "" }); cambio = true; }
      if (sv && sv.visita && !hay("visita", mier)) { eventos().push({ id: nuevoId(), tipo: "visita", fecha: L.masDias(mier, -1), nota: "" }); cambio = true; }
    }
  }
  for (const [a, m] of S.meses()) {
    const p = S.programa(a, m);
    if (!p) continue;
    for (const s of p.semanas) {
      if (s.visita && !s.visita_auto && !hay("visita", s.fecha)) { eventos().push({ id: nuevoId(), tipo: "visita", fecha: L.masDias(s.fecha, -1), nota: "" }); cambio = true; }
      if (s.asamblea && !s.evento_auto && !/CONMEMORA|COMMEMORA/i.test(s.asamblea) && !hay(tipoAsam(s.asamblea), s.fecha)) {
        eventos().push({ id: nuevoId(), tipo: tipoAsam(s.asamblea), fecha: L.masDias(s.fecha, 3), nota: "" }); cambio = true;
      }
    }
  }
  if (cambio) S.guardar("cfg");
}

/** Pasa los eventos y la limpieza al programa y a los servicios. Se llama al pintar. */
export function sincronizar() {
  const id = S.datos.cfg.idioma || "es";
  if (L.migrarServicios(S.datos.servicios, S.datos.cfg)) S.guardar("servicios");
  // 1.0.22: la lectura de La Atalaya también la hacen los siervos ministeriales (antes solo se marcaba a mano)
  if (!S.datos.cfg.mig_atalaya_siervos) {
    for (const h of S.datos.hermanos.lista) if (h.privilegio === "siervo" && h.servicios && h.servicios.atalaya === false) delete h.servicios.atalaya;
    S.datos.cfg.mig_atalaya_siervos = true;
    S.guardar("hermanos"); S.guardar("cfg");
  }
  migrarEventos();
  let cambioS = false;
  const semanasConEvento = new Set(eventos().map((e) => miercolesDe(e.fecha)));
  for (const mier of new Set([...Object.keys(S.datos.servicios), ...semanasConEvento])) {
    const a = asamblea(mier), e = sinReunion(mier, "entre"), f = sinReunion(mier, "finde");
    const at = visita(mier) ? MAYUS(TIPOS_EVENTO.visita[idioma()]) : "";
    const sv = S.datos.servicios[mier] || {};
    if ((sv.asamblea || "") !== a || (sv.sin_entre || "") !== e || (sv.sin_finde || "") !== f || (sv.sin_atalaya || "") !== at || sv.visita || (a && !sv.evento_auto)) {
      const nuevo = (S.datos.servicios[mier] ||= {});
      if (at) { nuevo.sin_atalaya = at; delete nuevo.atalaya; } else delete nuevo.sin_atalaya;
      if (a) { nuevo.asamblea = a; nuevo.evento_auto = true; } else { delete nuevo.asamblea; delete nuevo.evento_auto; }
      if (e) nuevo.sin_entre = e; else delete nuevo.sin_entre;
      if (f) nuevo.sin_finde = f; else delete nuevo.sin_finde;
      delete nuevo.visita;
      cambioS = true;
    }
  }
  // visita del superintendente: la oración del fin de semana (la del final) la hace él
  const SC = id === "va" ? "S. Circuit" : "S. Circuito";
  for (const [mier, sv] of Object.entries(S.datos.servicios)) {
    if (!sv) continue;
    const fi = sv.finde || {};
    const ors = fi.oracion || [];
    if (visita(mier) && !sv.asamblea && !sv.sin_finde) {
      if (!fi.sc_auto && !/circuit/i.test(ors.join(" "))) {
        sv.finde = { ...fi, oracion: [ors[0] || "", SC], sc_auto: true };
        cambioS = true;
      }
    } else if (fi.sc_auto) {
      sv.finde = { ...fi, oracion: [ors[0] || "", /circuit/i.test(ors[1] || "") ? "" : ors[1] || ""] };
      delete sv.finde.sc_auto;
      cambioS = true;
    }
  }
  if (cambioS) S.guardar("servicios");
  for (const [an, m] of S.meses()) {
    const p = S.programa(an, m);
    if (!p) continue;
    let cambio = false;
    for (const s of p.semanas) {
      const e = sinReunion(s.fecha, "entre");
      if ((s.asamblea || "") !== e) { if (e) s.asamblea = e; else delete s.asamblea; cambio = true; }
      if (s.asamblea && !s.evento_auto) { s.evento_auto = true; cambio = true; }
      if (!s.asamblea && s.evento_auto) { delete s.evento_auto; cambio = true; }
      const v = visita(s.fecha);
      if (!!s.visita !== v) { s.visita = v; cambio = true; }
      if (!s.visita_auto) { s.visita_auto = true; cambio = true; }
      if (S.datos.cfg.limpieza && s.fecha >= S.datos.cfg.limpieza.desde && (!s.limpieza || s.limpieza_auto)) {
        const txt = L.textoLimpieza(limpiezaDe(s.fecha), p.idioma || id);
        if (txt !== (s.limpieza || "") || !s.limpieza_auto) {
          if (txt || s.limpieza_auto) { s.limpieza = txt; s.limpieza_auto = true; cambio = true; }
        }
      }
    }
    if (cambio) S.guardarPrograma(p);
  }
}

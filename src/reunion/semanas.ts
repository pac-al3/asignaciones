// Lo que comparten Reunión y Servicios de cada semana: los eventos especiales (asambleas, Conmemoración,
// visita del superintendente…) y los grupos de limpieza. Los eventos mandan: de ellos sale todo lo demás.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";

export function semanaDe(mier: any) {
  const [a, m] = L.mesDeSemana(mier);
  const p = S.programa(a, m);
  return p ? p.semanas.find((s) => s.fecha === mier) || null : null;
}
export function programaDe(mier: any) {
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
const idioma = (cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) => (cfg.idioma === "va" ? "va" : "es");
const nuevoId = () => Math.random().toString(36).slice(2, 9);
const nombreEventoEn = (ev: any, cfg: any) => (ev.tipo === "otro" && ev.nota ? ev.nota : ((TIPOS_EVENTO as Record<string, any>)[ev.tipo] || TIPOS_EVENTO.otro)[idioma(cfg)]);
export const nombreEvento = (ev: any) => nombreEventoEn(ev, S.datos.cfg);
export const eventos = (cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) => ((cfg as any).eventos ||= []);
/** El miércoles de la semana (de lunes a domingo) en la que cae una fecha. */
export const miercolesDe = (fecha: any) => L.masDias(fecha, 2 - L.diaSemana(fecha));
export function eventosSemana(mier: any, cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) {
  return eventos(cfg).filter((e: any) => miercolesDe(e.fecha) === mier).sort((a: any, b: any) => (a.fecha < b.fecha ? -1 : 1));
}
export function anadirEvento(tipo: any, fecha: any, nota: string = "") {
  // un solo evento de cada tipo por semana (salvo «otro»)
  S.datos.cfg.eventos = eventos().filter((e: any) => tipo === "otro" || !(e.tipo === tipo && miercolesDe(e.fecha) === miercolesDe(fecha)));
  const ev = { id: nuevoId(), tipo, fecha, nota };
  S.datos.cfg.eventos.push(ev);
  S.guardar("cfg");
  sincronizar();
  return ev;
}
export function quitarEvento(id: any) {
  S.datos.cfg.eventos = eventos().filter((e: any) => e.id !== id);
  S.guardar("cfg");
  sincronizar();
}
const MAYUS = (t: any) => t.toUpperCase();
/** "" o el texto de la asamblea de esa semana («ASAMBLEA DE CIRCUITO»): esa semana no hay reuniones. */
export function asamblea(mier: any, cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) {
  const ev = eventosSemana(mier, cfg).find((e: any) => (TIPOS_EVENTO as Record<string, any>)[e.tipo] && (TIPOS_EVENTO as Record<string, any>)[e.tipo].sinReunion === "semana");
  return ev ? MAYUS(nombreEventoEn(ev, cfg)) : "";
}
export const visita = (mier: any, cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) => eventosSemana(mier, cfg).some((e: any) => e.tipo === "visita");
/** La Conmemoración de esa semana: {fecha, entreSemana}. Entre semana quita la reunión del miércoles; en fin de semana, la del sábado. */
export function conmemoracion(mier: any, cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) {
  const ev = eventosSemana(mier, cfg).find((e: any) => e.tipo === "conmemoracion");
  return ev ? { fecha: ev.fecha, entreSemana: L.diaSemana(ev.fecha) < 5 } : null;
}
/** Texto si no hay reunión ese día de la semana ("entre" o "finde"), o "". */
export function sinReunion(mier: any, cual: any, cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) {
  const a = asamblea(mier, cfg);
  if (a) return a;
  const c = conmemoracion(mier, cfg);
  if (c && c.entreSemana === (cual === "entre")) return MAYUS(TIPOS_EVENTO.conmemoracion[idioma(cfg)]);
  // 1.0.83 reunión cancelada (por ejemplo, por el tiempo): entre semana o el fin de semana, según el día
  const x = eventosSemana(mier, cfg).find((e: any) => e.tipo === "cancelada" && (L.diaSemana(e.fecha) < 5) === (cual === "entre"));
  if (x) return MAYUS(TIPOS_EVENTO.cancelada[idioma(cfg)]) + (x.nota ? ` · ${x.nota}` : "");
  return "";
}
/** 1.0.165 Cuántas partes de esa semana están sin nadie (sin contar oraciones, la sala auxiliar si no se usa ni las semanas sin reunión). */
export function partesSinNadie(s: any, cfg: any = S.datos.cfg) {
  if (!s || s.asamblea || sinReunion(s.fecha, "entre", cfg)) return 0;
  return L.huecos(s, cfg.sala_auxiliar !== false).filter(([dic, k, rol]) => rol !== "oracion" && !(dic[k] || "").trim()).length;
}
/** tipo: "" (hay reunión), "circuito" o "regional". */
export function ponerAsamblea(mier: any, tipo: any) {
  S.datos.cfg.eventos = eventos().filter((e: any) => !(["circuito", "regional"].includes(e.tipo) && miercolesDe(e.fecha) === mier));
  if (tipo) anadirEvento(tipo, L.masDias(mier, 3));          // la asamblea suele ser el fin de semana
  else { S.guardar("cfg"); sincronizar(); }
}
export function ponerVisita(mier: any, si: any) {
  S.datos.cfg.eventos = eventos().filter((e: any) => !(e.tipo === "visita" && miercolesDe(e.fecha) === mier));
  if (si) anadirEvento("visita", L.masDias(mier, -1));         // el martes
  else { S.guardar("cfg"); sincronizar(); }
}
export const limpiezaDe = (mier: any, cfg: { congregacion: string; idioma: string; dia_reunion: number; sala_auxiliar: boolean; por_hoja: number; ultima_copia: string; } = S.datos.cfg) => L.gruposLimpieza(mier, (cfg as any).limpieza, (f) => !!asamblea(f, cfg));

/** Lo de antes (asambleas y visitas marcadas en cada semana, o que traía el programa) pasa a ser eventos. */
function migrarEventos({ cfg, servicios, programas }: { cfg: any; servicios: any; programas: any; }) {
  let cambio = false;
  const lista = eventos(cfg);
  const hay = (tipo: any, mier: any) => lista.some((e: any) => e.tipo === tipo && miercolesDe(e.fecha) === mier);
  const tipoAsam = (txt: any) => (/REGIONAL/i.test(txt) ? "regional" : "circuito");
  // asambleas y visitas marcadas en los servicios (de antes o de una copia importada)
  {
    for (const [mier, sv] of Object.entries(servicios || {})) {
      if (!sv || (sv as any).evento_auto) continue;
      if ((sv as any).asamblea && !hay(tipoAsam((sv as any).asamblea), mier)) { lista.push({ id: nuevoId(), tipo: tipoAsam((sv as any).asamblea), fecha: L.masDias(mier, 3), nota: "" }); cambio = true; }
      if ((sv as any).visita && !hay("visita", mier)) { lista.push({ id: nuevoId(), tipo: "visita", fecha: L.masDias(mier, -1), nota: "" }); cambio = true; }
    }
  }
  for (const mes of Object.keys(programas).sort()) {
    const p = programas[mes];
    if (!p) continue;
    for (const s of p.semanas) {
      if (s.visita && !s.visita_auto && !hay("visita", s.fecha)) { lista.push({ id: nuevoId(), tipo: "visita", fecha: L.masDias(s.fecha, -1), nota: "" }); cambio = true; }
      if (s.asamblea && !s.evento_auto && !/CONMEMORA|COMMEMORA/i.test(s.asamblea) && !hay(tipoAsam(s.asamblea), s.fecha)) {
        lista.push({ id: nuevoId(), tipo: tipoAsam(s.asamblea), fecha: L.masDias(s.fecha, 3), nota: "" }); cambio = true;
      }
    }
  }
  return cambio;
}

/** Aplica los eventos, las migraciones y la limpieza al estado recibido. */
export function sincronizarEstado(estado: any) {
  const { cfg, hermanos, servicios, programas } = estado;
  const id = cfg.idioma || "es";
  const claves = new Set<keyof import("../datos/store.js").Datos>();
  const programasCambiados = [];
  if (L.migrarServicios(servicios, cfg)) claves.add("servicios");
  // 1.0.22: la lectura de La Atalaya también la hacen los siervos ministeriales (antes solo se marcaba a mano)
  if (!cfg.mig_atalaya_siervos) {
    for (const h of hermanos.lista) if (h.privilegio === "siervo" && h.servicios && h.servicios.atalaya === false) delete h.servicios.atalaya;
    cfg.mig_atalaya_siervos = true;
    claves.add("hermanos"); claves.add("cfg");
  }
  if (migrarEventos(estado)) claves.add("cfg");
  let cambioS = false;
  const semanasConEvento = new Set<string>(eventos(cfg).map((e: any) => miercolesDe(e.fecha)));
  for (const mier of new Set([...Object.keys(servicios), ...semanasConEvento])) {
    const a = asamblea(mier, cfg), e = sinReunion(mier, "entre", cfg), f = sinReunion(mier, "finde", cfg);
    const at = visita(mier, cfg) ? MAYUS(TIPOS_EVENTO.visita[idioma(cfg)]) : "";
    const sv = servicios[mier] || {};
    if ((sv.asamblea || "") !== a || (sv.sin_entre || "") !== e || (sv.sin_finde || "") !== f || (sv.sin_atalaya || "") !== at || sv.visita || (a && !sv.evento_auto)) {
      const nuevo = (servicios[mier] ||= {});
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
  for (const [mier, sv] of Object.entries(servicios)) {
    if (!sv) continue;
    const fi = (sv as any).finde || {};
    const ors = fi.oracion || [];
    if (visita(mier, cfg) && !(sv as any).asamblea && !(sv as any).sin_finde) {
      if (!fi.sc_auto && !/circuit/i.test(ors.join(" "))) {
        (sv as any).finde = { ...fi, oracion: [ors[0] || "", SC], sc_auto: true };
        cambioS = true;
      }
    } else if (fi.sc_auto) {
      (sv as any).finde = { ...fi, oracion: [ors[0] || "", /circuit/i.test(ors[1] || "") ? "" : ors[1] || ""] };
      delete (sv as any).finde.sc_auto;
      cambioS = true;
    }
  }
  if (cambioS) claves.add("servicios");
  for (const mes of Object.keys(programas).sort()) {
    const p = programas[mes];
    if (!p) continue;
    let cambio = false;
    for (const s of p.semanas) {
      const e = sinReunion(s.fecha, "entre", cfg);
      if ((s.asamblea || "") !== e) { if (e) s.asamblea = e; else delete s.asamblea; cambio = true; }
      if (s.asamblea && !s.evento_auto) { s.evento_auto = true; cambio = true; }
      if (!s.asamblea && s.evento_auto) { delete s.evento_auto; cambio = true; }
      const v = visita(s.fecha, cfg);
      if (!!s.visita !== v) { s.visita = v; cambio = true; }
      if (!s.visita_auto) { s.visita_auto = true; cambio = true; }
      if (cfg.limpieza && s.fecha >= cfg.limpieza.desde && (!s.limpieza || s.limpieza_auto)) {
        const txt = L.textoLimpieza(limpiezaDe(s.fecha, cfg), p.idioma || id);
        if (txt !== (s.limpieza || "") || !s.limpieza_auto) {
          if (txt || s.limpieza_auto) { s.limpieza = txt; s.limpieza_auto = true; cambio = true; }
        }
      }
    }
    if (cambio) programasCambiados.push(p);
  }
  return { claves: [...claves], programas: programasCambiados };
}

/** Pasa los eventos y la limpieza al programa y a los servicios. Se llama al pintar. */
export function sincronizar() {
  const { claves, programas } = sincronizarEstado(S.datos);
  if (claves.length) S.guardar(...claves);
  for (const programa of programas) S.guardarPrograma(programa);
}

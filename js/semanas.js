// Lo que comparten Reunión y Servicios de cada semana: asamblea, visita del superintendente y limpieza.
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
/** "" o el texto de la asamblea («ASAMBLEA DE CIRCUITO»…) de esa semana. */
export function asamblea(mier) {
  const sv = S.datos.servicios[mier] || {};
  const s = semanaDe(mier);
  return sv.asamblea || (s && s.asamblea) || "";
}
export function visita(mier) {
  const sv = S.datos.servicios[mier] || {};
  const s = semanaDe(mier);
  return !!((s && s.visita) || sv.visita);
}
export function ponerAsamblea(mier, texto) {
  const sv = (S.datos.servicios[mier] ||= {});
  if (texto) sv.asamblea = texto; else delete sv.asamblea;
  S.guardar("servicios");
  const p = programaDe(mier), s = semanaDe(mier);
  if (p && s) { if (texto) s.asamblea = texto; else delete s.asamblea; S.guardarPrograma(p); }
}
export function ponerVisita(mier, si) {
  const sv = (S.datos.servicios[mier] ||= {});
  if (si) sv.visita = true; else delete sv.visita;
  S.guardar("servicios");
  const p = programaDe(mier), s = semanaDe(mier);
  if (p && s) { s.visita = !!si; S.guardarPrograma(p); }
}
export const limpiezaDe = (mier) => L.gruposLimpieza(mier, S.datos.cfg.limpieza, (f) => !!asamblea(f));

/** Pasa a cada programa la asamblea, la visita y los grupos de limpieza. Se llama al pintar. */
export function sincronizar() {
  const idioma = S.datos.cfg.idioma || "es";
  if (L.migrarServicios(S.datos.servicios)) S.guardar("servicios");
  for (const [a, m] of S.meses()) {
    const p = S.programa(a, m);
    if (!p) continue;
    let cambio = false;
    for (const s of p.semanas) {
      const sv = S.datos.servicios[s.fecha] || {};
      if (sv.asamblea && s.asamblea !== sv.asamblea) { s.asamblea = sv.asamblea; cambio = true; }
      if (!sv.asamblea && s.asamblea) { (S.datos.servicios[s.fecha] ||= {}).asamblea = s.asamblea; S.guardar("servicios"); }
      if (sv.visita && !s.visita) { s.visita = true; cambio = true; }
      if (S.datos.cfg.limpieza && s.fecha >= S.datos.cfg.limpieza.desde && (!s.limpieza || s.limpieza_auto)) {
        const txt = L.textoLimpieza(limpiezaDe(s.fecha), p.idioma || idioma);
        if (txt !== (s.limpieza || "") || !s.limpieza_auto) {
          if (txt || s.limpieza_auto) { s.limpieza = txt; s.limpieza_auto = true; cambio = true; }
        }
      }
    }
    if (cambio) S.guardarPrograma(p);
  }
}

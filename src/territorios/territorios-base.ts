// Acceso y acciones comunes de la pantalla de Territorios.
import { refrescar } from "../app.js";
import * as L from "../comun/logica.js";
import { esc, toast } from "../comun/ui.js";
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import * as Atras from "./terr-deshacer.js";


export const D = () => S.datos.territorios;

export const cfg = () => S.datos.cfg;

export const guardar = () => S.guardar("territorios");

/** Deshace el último cambio de Territorios (cierra las ventanas abiertas, que ya no valen). */
export function deshacerYa() {
  const que = Atras.deshacer();
  if (!que) return;
  document.querySelectorAll(".velo .cerrar").forEach((b) => /** @type {HTMLElement} */ (b as HTMLElement).click());
  refrescar();
  toast(t("Deshecho: {q}.", { q: que }));
}

/** Aviso de algo hecho, con «Deshacer» (o se deja así). */
export function hecho(texto: string, extra: { texto: string; fn: () => void } | null = null) {
  toast(texto, { accion: extra || { texto: t("Deshacer"), fn: deshacerYa }, ms: 6000 });
}

export const hermanoDe = (n: string | null | undefined) => (n ? L.buscarHermano(S.datos.hermanos, n) : null);


// ---------------------------------------------------------------- entregar y devolver
export function opcionesHermanos() {
  return S.datos.hermanos.lista.filter((h) => !h.situacion && h.activo !== false).map((h) => `<option value="${esc(h.nombre)}">`).join("");
}

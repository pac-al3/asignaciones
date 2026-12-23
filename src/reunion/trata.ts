// Lo que dice la Guía de una parte («De qué trata»), para Reunión y para el Modo reunión.
import type { InfoParte } from "../comun/guia-info.js";
import { t } from "../idiomas/i18n.js";
import { esc, ico } from "../comun/ui.js";

export const htmlInfo = (info: InfoParte) => `${info.chips.length ? `<div class="pf-chips">${info.chips.map((c) =>
  `<span>${c.tipo === "leccion" ? ico("libro") : ""}${esc(c.tipo === "video" ? t("Vídeo: {n}", { n: c.texto }) : c.texto)}</span>`).join("")}</div>` : ""}
      ${info.parrafos.map((x) => `<p${x.punto ? ` class="punto-guia"` : ""}>${esc(x.texto)}</p>`).join("")}`;

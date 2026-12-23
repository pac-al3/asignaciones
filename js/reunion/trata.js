import { t } from "../idiomas/i18n.js";
import { esc, ico } from "../comun/ui.js";
export const htmlInfo = (info) => `${info.chips.length ? `<div class="pf-chips">${info.chips.map((c) => `<span>${c.tipo === "leccion" ? ico("libro") : ""}${esc(c.tipo === "video" ? t("Vídeo: {n}", { n: c.texto }) : c.texto)}</span>`).join("")}</div>` : ""}
      ${info.parrafos.map((x) => `<p${x.punto ? ` class="punto-guia"` : ""}>${esc(x.texto)}</p>`).join("")}`;

// La ventana del PDF de las dos reuniones: a un lado, lo que hay que mirar; al otro, cómo queda, con lo que se puede elegir
// (1.0.178; antes solo estaba en la de entre semana).
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as PDF from "../comun/pdfs.js";
import { t } from "../idiomas/i18n.js";
import { conComprobacion } from "../comun/comprobar.js";
import { compartir, descargar, dialogo, el, esc, imprimirPdf, $ } from "../comun/ui.js";
import { CAMPOS_HORA, horaValida, type Reunion } from "../comun/horario.js";
import { horaReunion } from "./horas-partes.js";

/** Los nombres sin el segundo apellido, si así se ha elegido. Si dos hermanos quedarían igual, esos van completos. */
export function acortador(): (nombre: string) => string {
  if (!S.datos.cfg.pdf_corto) return (n) => n;
  const cuantos = new Map<string, number>();
  for (const h of S.datos.hermanos.lista) { const c = L.clave(L.nombreCorto(h.nombre)); cuantos.set(c, (cuantos.get(c) || 0) + 1); }
  const uno = (n: string) => { const c = L.nombreCorto(n); return (cuantos.get(L.clave(c)) || 0) > 1 ? n : c; };
  return (n) => String(n || "").split(" / ").map(uno).join(" / ");
}

type VentanaPdf = { titulo: string; nombre: string; cual: Reunion; crear: () => Promise<Uint8Array>; avisos: unknown[];
  /** Lo propio de esa reunión, delante de lo común. «pintar» vuelve a hacer el PDF. */
  controles?: (pintar: () => void) => HTMLElement[] };
export function ventanaPdf({ titulo, nombre, cual, crear, avisos, controles }: VentanaPdf) {
  const cfg = S.datos.cfg, c = CAMPOS_HORA[cual];
  let bytes: Uint8Array | null = null, vez = 0;
  const cuerpo = el(`<div><div class="barra pdf-opciones">
      <label class="check peq pdf-corto"><input type="checkbox" ${cfg.pdf_corto ? "checked" : ""}> ${esc(t("Nombres cortos (sin el segundo apellido)"))}</label>
      <label class="check peq pdf-horas"><input type="checkbox" ${cfg[c.si] && horaReunion(cual) ? "checked" : ""}> ${esc(t("Horas de cada parte"))}</label>
      <label class="pdf-inicio peq">${esc(t("Empieza a las"))} <input type="time" value="${esc(horaReunion(cual) || c.inicial)}"></label></div>
    <div class="vista-pdf"></div></div>`);
  const vista = $(".vista-pdf", cuerpo), corto = $(".pdf-corto input", cuerpo) as HTMLInputElement;
  const horas = $(".pdf-horas input", cuerpo) as HTMLInputElement, inicio = $(".pdf-inicio input", cuerpo) as HTMLInputElement;
  const esperar = () => { vista.innerHTML = `<p class="suave" style="margin:0">${esc(t("Preparando la vista previa…"))}</p>`; };
  const pintar = async () => {
    const esta = ++vez;
    $(".pdf-inicio", cuerpo).hidden = !horas.checked;
    bytes = null;
    esperar();
    try {
      const hecho = await crear();
      const lienzos = await PDF.renderizar(hecho, Math.min(1400, vista.clientWidth * (window.devicePixelRatio || 1)));
      if (esta !== vez) return;                     // mientras tanto se ha cambiado algo: vale el siguiente
      bytes = hecho;
      vista.replaceChildren(...lienzos);
    } catch (e) {
      if (esta !== vez) return;
      S.registrarError(e, "pdf programa");
      vista.innerHTML = `<p class="suave">${esc(t("No he podido preparar el PDF."))}</p>`;
    }
  };
  if (controles) $(".pdf-opciones", cuerpo).prepend(...controles(() => void pintar()));
  corto.onchange = () => { cfg.pdf_corto = corto.checked; S.guardar("cfg"); void pintar(); };
  const guardarHoras = () => {
    cfg[c.si] = horas.checked;
    if (horas.checked && horaValida(inicio.value)) cfg[c.hora] = inicio.value;
    S.guardar("cfg");
    void pintar();
  };
  horas.onchange = guardarHoras;
  inicio.onchange = () => { if (horaValida(inicio.value)) guardarHoras(); };
  esperar();
  return new Promise<void>((ok) => {
    dialogo({ titulo, cuerpo: conComprobacion(cuerpo, avisos), ancho: true, clase: "dialogo-ancho-pdf", alCerrar: () => ok(), pie: [
      { texto: t("Imprimir"), icono: "imprimir", clase: "solo-escritorio", accion: () => bytes && imprimirPdf(bytes) },
      { texto: t("Descargar"), icono: "descargar", accion: () => bytes && descargar(bytes, nombre) },
      { texto: t("Compartir"), icono: "compartir", clase: "acento", accion: () => bytes && compartir(bytes, nombre) },
    ] });
    setTimeout(pintar, 30);
  });
}

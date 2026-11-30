// Pantalla de eventos especiales: asambleas, Conmemoración, visita del superintendente y otros.
// Lo que se apunta aquí se aplica solo en Reunión, Servicios, limpieza, hojitas y recordatorios.
import * as L from "./logica.js";
import * as S from "./store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar } from "./ui.js";
import { refrescar } from "./app.js";

const QUE_HACE = {
  circuito: "Esa semana no hay reuniones: no se pone ninguna asignación ni servicio, y la limpieza no cuenta.",
  regional: "Esa semana no hay reuniones: no se pone ninguna asignación ni servicio, y la limpieza no cuenta.",
  visita: "La reunión de entre semana pasa al martes y no hay Estudio bíblico (lo sustituye su discurso).",
  conmemoracion: "Si cae entre semana, ese día no hay reunión de entre semana; si cae en fin de semana, no hay la del fin de semana.",
  otro: "Solo se apunta, para que se vea en la tabla y en el programa.",
};
function fechaLarga(iso) {
  const d = L.partes(iso);
  const dias = idiomaActual() === "va" ? L.DIAS_VA : L.DIAS;
  return `${L.may(dias[L.diaSemana(iso)])} ${d.d} ${idiomaActual() === "va" ? L.deMes(d.m, "va") : "de " + L.MESES[d.m - 1]} ${d.a}`;
}
export function chipsEventos(mier) {
  return Sem.eventosSemana(mier).map((e) => `<span class="chip-evento" style="--c:${(Sem.TIPOS_EVENTO[e.tipo] || {}).color || "#555"}">${esc(Sem.nombreEvento(e))}</span>`).join("");
}

/** La lista de eventos, con «Añadir». Si se pasa una semana, el nuevo evento sale con esa fecha. */
export function dialogoEventos(mierInicial = null) {
  const cuerpo = el(`<div class="eventos"><p class="suave" style="margin-top:0">${esc(t("Apunta aquí las asambleas, la Conmemoración, la visita del superintendente u otros eventos. Todo lo demás se adapta solo."))}</p>
    <div class="ev-nuevo carta pad">
      <div class="rejilla">
        <label class="campo"><span>${esc(t("Evento"))}</span><select data-e="tipo"></select></label>
        <label class="campo"><span>${esc(t("Fecha"))}</span><input type="date" data-e="fecha"></label>
      </div>
      <label class="campo oculto" data-e="nota-c"><span>${esc(t("¿Qué es?"))}</span><input type="text" data-e="nota" placeholder="${esc(t("Por ejemplo: Reunión especial, Limpieza general…"))}"></label>
      <p class="suave peq" data-e="que" style="margin:8px 0"></p>
      <button class="btn acento" data-e="anadir">${ico("mas1")}<span>${esc(t("Añadir evento"))}</span></button>
    </div>
    <div class="ev-lista"></div></div>`);
  const tipo = $("[data-e=tipo]", cuerpo), fecha = $("[data-e=fecha]", cuerpo), nota = $("[data-e=nota]", cuerpo);
  for (const [k, v] of Object.entries(Sem.TIPOS_EVENTO)) tipo.appendChild(el(`<option value="${k}">${esc(v[idiomaActual() === "va" ? "va" : "es"])}</option>`));
  const sugerir = () => {
    const base = mierInicial || Sem.miercolesDe(L.hoyIso());
    const k = tipo.value;
    fecha.value = k === "visita" ? L.masDias(base, -1) : k === "circuito" || k === "regional" ? L.masDias(base, 3) : fecha.value || base;
    $("[data-e=nota-c]", cuerpo).classList.toggle("oculto", k !== "otro");
    $("[data-e=que]", cuerpo).textContent = t(QUE_HACE[k]);
  };
  tipo.onchange = sugerir;
  sugerir();
  $("[data-e=anadir]", cuerpo).onclick = () => {
    if (!fecha.value) { fecha.focus(); return; }
    if (tipo.value === "otro" && !nota.value.trim()) { nota.focus(); return; }
    Sem.anadirEvento(tipo.value, fecha.value, tipo.value === "otro" ? nota.value.trim() : "");
    nota.value = "";
    pintar();
  };
  const lista = $(".ev-lista", cuerpo);
  function pintar() {
    lista.innerHTML = "";
    const hoy = L.hoyIso();
    const evs = [...Sem.eventos()].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const proximos = evs.filter((e) => e.fecha >= L.masDias(hoy, -7));
    const pasados = evs.filter((e) => e.fecha < L.masDias(hoy, -7));
    if (!evs.length) { lista.appendChild(el(`<p class="suave" style="text-align:center;margin:16px 0 4px">${esc(t("Aún no hay ningún evento."))}</p>`)); return; }
    const fila = (e) => {
      const tp = Sem.TIPOS_EVENTO[e.tipo] || Sem.TIPOS_EVENTO.otro;
      const f = el(`<div class="ev-fila"><span class="ev-punto" style="background:${tp.color}"></span>
        <div class="ev-txt"><b>${esc(Sem.nombreEvento(e))}</b><div class="suave peq">${esc(fechaLarga(e.fecha))} · ${esc(L.rangoSemana(Sem.miercolesDe(e.fecha), idiomaActual()))}</div></div>
        <button class="btn peq enlace peligro" aria-label="${esc(t("Quitar"))}">${ico("papelera")}</button></div>`);
      $("button", f).onclick = async () => {
        if (!(await confirmar(t("Quitar evento"), t("¿Quitar «{e}» del {f}?", { e: Sem.nombreEvento(e), f: fechaLarga(e.fecha) }), { si: t("Quitar") }))) return;
        Sem.quitarEvento(e.id);
        pintar();
      };
      return f;
    };
    if (proximos.length) { lista.appendChild(el(`<div class="la-mes">${esc(t("Próximos"))}</div>`)); proximos.forEach((e) => lista.appendChild(fila(e))); }
    if (pasados.length) {
      const d = el(`<details><summary class="la-mes" style="cursor:pointer">${esc(t("Pasados ({n})", { n: pasados.length }))}</summary></details>`);
      pasados.reverse().forEach((e) => d.appendChild(fila(e)));
      lista.appendChild(d);
    }
  }
  pintar();
  dialogo({ titulo: t("Eventos especiales"), cuerpo, pie: [{ texto: t("Listo"), clase: "acento" }], alCerrar: () => refrescar() });
}

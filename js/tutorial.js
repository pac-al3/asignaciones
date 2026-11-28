// Tutorial: se enseña la primera vez y está siempre en «Más › Tutorial».
// Cada paso lleva la versión en la que apareció («desde»): cuando la app se actualiza, a quien ya lo vio
// solo se le enseñan los pasos nuevos (como «Novedades»). Al añadir algo a la app, se añade aquí su paso.
import * as S from "./store.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, $$ } from "./ui.js";

export const PASOS = [
  { id: "bienvenida", desde: "1.0.0", icono: "reunion", color: "#2c5aa0", titulo: "Bienvenido a Asignaciones",
    texto: "Prepara la reunión Vida y Ministerio Cristianos en pocos minutos: el programa, quién hace cada parte, el PDF, las hojitas y los recordatorios por WhatsApp.",
    ajustes: true },
  { id: "privado", desde: "1.0.0", icono: "copia", color: "#2c7a4b", titulo: "Tus datos son solo tuyos",
    puntos: ["Todo se guarda en este dispositivo. No se envía a ningún sitio.",
      "Cada persona que usa la app tiene sus propios datos.",
      "Haz de vez en cuando una copia en «Más › Copia de seguridad»: sirve para no perder nada y para pasarlo a otro móvil u ordenador."] },
  { id: "hermanos", desde: "1.0.0", icono: "hermanos", color: "#5b3a99", titulo: "1. Añade a los hermanos",
    puntos: ["En «Hermanos», pulsa «Añadir» o «Añadir varios» para pegar una lista de nombres de golpe.",
      "Si usas la app de Windows: «Más › Pasar datos a la app web» y luego aquí «Más › Copia de seguridad › Abrir una copia».",
      "Toca a un hermano para su ficha: hermano o hermana, privilegio y si de momento no quiere asignaciones."] },
  { id: "varios", desde: "1.0.3", icono: "hecho", color: "#5b3a99", titulo: "Cambia a muchos a la vez",
    puntos: ["Los botones de arriba filtran: ancianos, siervos, hermanos, hermanas, no bautizados, estudiantes…",
      "«Seleccionar varios»: marca a los que quieras (o toca el título de un grupo) y cámbiales el privilegio, la situación… o bórralos."] },
  { id: "responsabilidades", desde: "1.0.0", icono: "tabla", color: "#5b3a99", titulo: "Qué puede hacer cada uno",
    puntos: ["En «Hermanos › Responsabilidades» ves una tabla con todas las partes.",
      "Toca una casilla para marcarla o quitarla: ✓ la hace · ○ podría · – no le corresponde por su privilegio.",
      "Lo normal ya viene marcado según el privilegio; solo cambia lo que sea distinto."] },
  { id: "guia", desde: "1.0.0", icono: "descargar", color: "#2e6b78", titulo: "2. Importa la Guía del mes",
    puntos: ["En «Reunión › Importar» elige «Tengo el PDF de la Guía» (o búscala en jw.org).",
      "Se ponen solas todas las semanas: lectura, canciones, partes y minutos. En castellano o en valenciano.",
      "Si vuelves a importar un mes, los nombres que ya habías puesto se conservan."] },
  { id: "nombres", desde: "1.0.0", icono: "persona", color: "#2e6b78", titulo: "3. Elige quién hace cada parte",
    puntos: ["Toca una casilla y elige de la lista: solo salen los que pueden hacer esa parte.",
      "El punto de color te ayuda: verde libre, naranja tiene parte 1 o 2 semanas antes o después, rojo ya tiene algo esa semana.",
      "Debajo de cada nombre ves su última parte y la próxima."] },
  { id: "rellenar", desde: "1.0.0", icono: "varita", color: "#a8770f", titulo: "O deja que la app lo rellene",
    puntos: ["«Rellenar automáticamente» pone primero a quien lleva más tiempo sin parte.",
      "No repite la misma asignación ni la misma pareja y respeta quién puede hacer cada cosa. No toca lo que ya pusiste.",
      "Si no te convence, pulsa «Deshacer»."] },
  { id: "revisa", desde: "1.0.0", icono: "error", color: "#a86b00", titulo: "Revisa esta semana",
    puntos: ["Arriba de cada semana te avisa si alguien tiene dos cosas, repite parte, va muy seguido o no tiene marcada esa parte en su ficha.",
      "Cuando todo está bien, sale «Esta semana está todo en orden»."] },
  { id: "pdf", desde: "1.0.0", icono: "pdf", color: "#8b2824", titulo: "4. El PDF del programa",
    puntos: ["«PDF del programa»: elige 1 o 2 semanas por hoja y mira la vista previa.",
      "Descárgalo, imprímelo o compártelo por WhatsApp desde el móvil.",
      "En castellano sale el diseño de siempre y en valenciano, el de la Guía."] },
  { id: "hojitas", desde: "1.0.1", icono: "hojitas", color: "#8b2824", titulo: "5. Hojitas y recordatorios",
    puntos: ["En «Hojitas» salen los estudiantes del mes. Las hojitas S-89 en castellano y valenciano ya vienen incluidas.",
      "«Hojita»: manda a cada uno la imagen de su hojita. «Recordar»: abre WhatsApp con el mensaje ya escrito.",
      "Si en su ficha está su teléfono, va directo a su chat."] },
  { id: "instalar", desde: "1.0.0", icono: "movil", color: "#2c5aa0", titulo: "Instálala en el móvil",
    puntos: ["iPhone o iPad: en Safari, Compartir › «Añadir a pantalla de inicio».",
      "Android: en Chrome, menú ⋮ › «Instalar aplicación».",
      "Cuando haya una versión nueva, saldrá arriba «Actualizar». No se pierde nada."] },
  { id: "ayuda", desde: "1.0.0", icono: "error", color: "#6b6a66", titulo: "¿Algo no funciona?",
    puntos: ["En «Más › Avisar de un error o sugerencia» me lo cuentas y lo arreglo.",
      "Este tutorial está siempre en «Más › Tutorial»."], final: true },
];

const cmp = (a, b) => {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};
/** ¿Qué hay que enseñar al abrir? Todo la primera vez; si ya lo vio, solo los pasos nuevos. */
export function pendiente() {
  const visto = S.datos.cfg.tutorial_visto;
  if (!visto) return { pasos: PASOS, nuevo: true };
  const nuevos = PASOS.filter((p) => cmp(p.desde, visto) > 0);
  return nuevos.length ? { pasos: nuevos, nuevo: false } : null;
}
function ultimaVersion() {
  return PASOS.map((p) => p.desde).sort(cmp).at(-1);
}

/** Enseña el tutorial a pantalla completa. Devuelve una promesa que se cumple al terminar. */
export function mostrar(pasos = PASOS, { novedades = false } = {}) {
  return new Promise((ok) => {
    let i = 0;
    const capa = el(`<div class="tuto" role="dialog" aria-modal="true"><div class="tuto-caja">
      <button class="tuto-saltar">${esc(t("Saltar"))}</button>
      <div class="tuto-cuerpo"></div>
      <div class="tuto-pie"><div class="tuto-puntos"></div>
        <button class="btn" data-a="atras">${esc(t("Atrás"))}</button>
        <button class="btn acento" data-a="sig"></button></div></div></div>`);
    const cuerpo = $(".tuto-cuerpo", capa), puntos = $(".tuto-puntos", capa);
    const terminar = () => {
      S.datos.cfg.tutorial_visto = ultimaVersion();
      S.guardar("cfg");
      capa.remove();
      document.removeEventListener("keydown", teclas);
      ok();
    };
    const pintar = () => {
      const p = pasos[i];
      const ultimo = i === pasos.length - 1;
      cuerpo.innerHTML = `
        ${novedades && i === 0 ? `<div class="tuto-etq">${esc(t("Novedades de esta versión"))}</div>` : ""}
        <div class="tuto-ico" style="background:${p.color}">${ico(p.icono)}</div>
        <h2>${esc(t(p.titulo))}</h2>
        ${p.texto ? `<p class="tuto-texto">${esc(t(p.texto))}</p>` : ""}
        ${p.puntos ? `<ul>${p.puntos.map((x) => `<li>${esc(t(x))}</li>`).join("")}</ul>` : ""}`;
      if (p.ajustes) {
        const f = el(`<div class="tuto-ajustes">
          <div class="segmento"><button data-i="es">Castellano</button><button data-i="va">Valencià</button></div>
          <label class="campo"><span>${esc(t("Nombre de la congregación"))}</span>
            <input type="text" value="${esc(S.datos.cfg.congregacion || "")}" placeholder="${esc(t("Por ejemplo: La Torre"))}"></label></div>`);
        $$("[data-i]", f).forEach((b) => {
          b.classList.toggle("activa", b.dataset.i === idiomaActual());
          b.onclick = async () => {
            const { cambiarIdioma } = await import("./app.js");
            cambiarIdioma(b.dataset.i);
            pintar();
          };
        });
        $("input", f).oninput = (e) => {
          S.datos.cfg.congregacion = e.target.value.trim();
          S.guardar("cfg");
          window.dispatchEvent(new CustomEvent("congregacion"));
        };
        cuerpo.appendChild(f);
      }
      puntos.innerHTML = pasos.map((_, k) => `<i class="${k === i ? "activo" : ""}"></i>`).join("");
      $("[data-a=atras]", capa).style.visibility = i === 0 ? "hidden" : "visible";
      $("[data-a=sig]", capa).textContent = ultimo ? (novedades ? t("Entendido") : t("Empezar")) : (i === 0 && !novedades ? t("Ver cómo funciona") : t("Siguiente"));
      $(".tuto-saltar", capa).style.visibility = ultimo ? "hidden" : "visible";
      $(".tuto-saltar", capa).textContent = t("Saltar");
      $("[data-a=atras]", capa).textContent = t("Atrás");
    };
    const teclas = (e) => {
      if (e.key === "ArrowRight") sig();
      else if (e.key === "ArrowLeft" && i > 0) { i--; pintar(); }
      else if (e.key === "Escape") terminar();
    };
    const sig = () => { if (i < pasos.length - 1) { i++; pintar(); } else terminar(); };
    $("[data-a=sig]", capa).onclick = sig;
    $("[data-a=atras]", capa).onclick = () => { if (i > 0) { i--; pintar(); } };
    $(".tuto-saltar", capa).onclick = terminar;
    // deslizar con el dedo
    let x0 = null;
    capa.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    capa.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (dx < -60) sig();
      else if (dx > 60 && i > 0) { i--; pintar(); }
      x0 = null;
    });
    document.addEventListener("keydown", teclas);
    document.getElementById("capas").appendChild(capa);
    pintar();
  });
}

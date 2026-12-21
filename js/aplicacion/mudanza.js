// Solo en la web antigua (pac-al3.github.io/asignaciones), que ya no se actualiza: avisa de que Atril se ha mudado a
// mi-atril.github.io y ayuda a llevarse los datos. Los datos se guardan por dirección y no pasan solos.
import * as S from "../store.js";
import * as L from "../logica.js";
import * as Mapas from "../territorios/mapas.js";
import { el, esc, dialogo, compartir, toast, mensaje } from "../ui.js";
import { t } from "../i18n.js";
const NUEVA = "https://mi-atril.github.io/";
const abrir = () => { window.open(NUEVA, "_blank", "noopener"); };
function enLinea() {
    try {
        return !!JSON.parse(localStorage.getItem("asig.nube") || "{}").cong;
    }
    catch {
        return false;
    }
}
async function guardarCopia() {
    try {
        S.guardarYa();
        const datos = S.copia();
        const mapas_imagenes = await Mapas.imagenesParaCopia(Object.keys(datos.territorios.mapas || {}));
        const txt = JSON.stringify({ ...datos, mapas_imagenes });
        if (await compartir(new Blob([txt], { type: "application/json" }), `Atril copia ${L.hoyIso()}.json`, "application/json"))
            toast(t("Copia guardada."));
    }
    catch (e) {
        S.registrarError(e, "copia para la mudanza");
        mensaje(t("Copia de seguridad"), t("No se ha podido guardar la copia con los mapas. Inténtalo de nuevo."));
    }
}
function comoPasarme() {
    const pasos = enLinea()
        ? [t("Abre la web nueva y entra con tu mismo correo y tu contraseña. Tus datos aparecen solos."),
            t("Instala Atril desde la web nueva y quita el icono antiguo.")]
        : [t("Guarda aquí una copia de tus datos."),
            t("Abre la web nueva y entra con tu cuenta, o crea una."),
            t("En la nueva, ve a «Más › Copia de seguridad» y pulsa «Abrir una copia»."),
            t("Instala Atril desde la web nueva y quita el icono antiguo.")];
    const cuerpo = el(`<div><p class="suave" style="margin:0 0 10px">${esc(t("Lo que cambies aquí después de pasarte puede no verse en la nueva."))}</p>
    <ol style="margin:0;padding-left:22px;display:grid;gap:8px">${pasos.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></div>`);
    dialogo({ titulo: t("Pasarte a la web nueva"), cuerpo, pie: [
            { texto: t("Guardar una copia"), accion: () => { void guardarCopia(); } },
            { texto: t("Abrir la web nueva"), clase: "acento", accion: abrir },
        ] });
}
function poner() {
    const pagina = document.getElementById("pagina");
    if (!pagina)
        return;
    document.querySelector(".mudanza")?.remove();
    const aviso = el(`<aside class="mudanza"><div><b>${esc(t("Atril se ha mudado a mi-atril.github.io"))}</b>
    <span>${esc(t("Esta web ya no recibe versiones nuevas."))}</span></div>
    <button class="btn acento" type="button">${esc(t("Cómo pasarme"))}</button></aside>`);
    aviso.querySelector("button").onclick = comoPasarme;
    pagina.before(aviso);
}
poner();
// al cambiar de idioma cambia <html lang>: se vuelve a escribir
new MutationObserver(poner).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
